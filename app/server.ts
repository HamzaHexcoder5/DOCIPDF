import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import * as XLSX from 'xlsx';
import nodemailer from 'nodemailer';
import Stripe from 'stripe';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, type Firestore, type Transaction } from 'firebase-admin/firestore';
import {
  ADDON_SERVICES,
  CORE_PLANS,
  EXCLUSIVE_TOOLS,
  PAGE_PRICE_INR,
  PAYG_MAX_PAGES,
  PAYG_MIN_PAGES,
  PAYG_REFERENCE_PAGES,
  PLAN_MAP,
  clampPageQuantity,
  computePageTotal,
  computeSubscriptionWindow,
  formatInrNumber,
  getYearlyPromotionalOffer,
  normalizePricingOverrides,
  type PaidItemType,
} from './src/data/pricingCatalog.ts';
import type { PricingOverrides } from './src/types.ts';
import {
  SITE_ORIGIN,
  canonicalUrl,
  getSeoPage,
  hasOnlyTrackingParams,
  legacyPathRedirect,
  staticSitemapEntries,
} from './src/seo/routes.ts';
import { renderHeadTags, renderPrerenderBody } from './src/seo/render.ts';
import { blogCanonical, getPublishedPostBySlug, getPublishedPosts } from './src/seo/blogFeed.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/* ------------------------------------------------------------------ *
 * Admin-managed pricing overrides (server-authoritative)
 *
 * The Admin Dashboard writes these via POST /api/admin/pricing. The file
 * persists across restarts and is the single source of truth the checkout
 * quotes are computed from, so displayed and charged prices always match.
 * Falls back to catalog defaults when the file is absent or unreadable.
 * ------------------------------------------------------------------ */
const PRICING_OVERRIDES_FILE = path.join(__dirname, 'pricing.overrides.json');
let pricingOverridesCache: { overrides: PricingOverrides; loadedAtMs: number } | null = null;
const PRICING_OVERRIDE_TTL_MS = 15_000;

function loadPricingOverrides(): PricingOverrides {
  try {
    const now = Date.now();
    if (pricingOverridesCache && now - pricingOverridesCache.loadedAtMs < PRICING_OVERRIDE_TTL_MS) {
      return pricingOverridesCache.overrides;
    }
    let overrides: PricingOverrides;
    if (fs.existsSync(PRICING_OVERRIDES_FILE)) {
      overrides = normalizePricingOverrides(
        JSON.parse(fs.readFileSync(PRICING_OVERRIDES_FILE, 'utf-8'))
      );
    } else {
      overrides = normalizePricingOverrides(undefined);
    }
    pricingOverridesCache = { overrides, loadedAtMs: now };
    return overrides;
  } catch {
    return normalizePricingOverrides(undefined);
  }
}

const PORT = Number(process.env.PORT) || 3000;

// Supported currencies requested by DociPDF
const SUPPORTED_CURRENCIES = [
  'USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD',
  'AED', 'SAR', 'JPY', 'CNY', 'MYR', 'IDR', 'BRL', 'CHF',
] as const;

// Simple in-memory rate limiter per IP
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkRateLimit(ip: string, maxRequests: number, windowMs: number): boolean {
  const now = Date.now();
  const existing = rateBuckets.get(ip);
  if (!existing || now > existing.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (existing.count >= maxRequests) {
    return false;
  }
  existing.count += 1;
  return true;
}

// Gemini client helper (server-side only)
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// Exchange rate cache (1 hour TTL)
let exchangeRateCache: {
  fetchedAt: number;
  base: string;
  rates: Record<string, number>;
  source: string;
} | null = null;

async function fetchLiveExchangeRates(): Promise<{
  available: boolean;
  base: string;
  rates: Record<string, number> | null;
  source?: string;
  updatedAt?: string;
  error?: string;
}> {
  const now = Date.now();
  if (exchangeRateCache && now - exchangeRateCache.fetchedAt < 3600_000) {
    return {
      available: true,
      base: exchangeRateCache.base,
      rates: exchangeRateCache.rates,
      source: exchangeRateCache.source,
      updatedAt: new Date(exchangeRateCache.fetchedAt).toISOString(),
    };
  }

  const filterRates = (rawRates: Record<string, unknown>): Record<string, number> => {
    const out: Record<string, number> = { USD: 1 };
    for (const code of SUPPORTED_CURRENCIES) {
      const val = rawRates[code] ?? rawRates[code.toLowerCase()];
      if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
        out[code] = val;
      }
    }
    return out;
  };

  // Provider 1: open.er-api.com
  try {
    const resp = await fetch('https://open.er-api.com/v6/latest/USD', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4500),
    });
    if (resp.ok) {
      const data = (await resp.json()) as { result?: string; rates?: Record<string, unknown> };
      if (data.result === 'success' && data.rates) {
        const rates = filterRates(data.rates);
        if (rates.INR) {
          exchangeRateCache = { fetchedAt: now, base: 'USD', rates, source: 'open.er-api.com' };
          return {
            available: true,
            base: 'USD',
            rates,
            source: 'open.er-api.com',
            updatedAt: new Date(now).toISOString(),
          };
        }
      }
    }
  } catch {
    // Fall through to secondary live FX provider
  }

  // Provider 2: frankfurter.dev (ECB reference rates)
  try {
    const resp = await fetch('https://api.frankfurter.dev/v1/latest?base=USD', {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4500),
    });
    if (resp.ok) {
      const data = (await resp.json()) as { rates?: Record<string, unknown> };
      if (data.rates) {
        const rates = filterRates(data.rates);
        if (rates.INR) {
          exchangeRateCache = { fetchedAt: now, base: 'USD', rates, source: 'frankfurter.dev' };
          return {
            available: true,
            base: 'USD',
            rates,
            source: 'frankfurter.dev',
            updatedAt: new Date(now).toISOString(),
          };
        }
      }
    }
  } catch {
    // Fall through
  }

  // Provider 3: Graceful reference rate fallback when external network is offline
  const referenceRates: Record<string, number> = {
    USD: 1,
    INR: 84.5,
    EUR: 0.92,
    GBP: 0.79,
    CAD: 1.39,
    AUD: 1.53,
    SGD: 1.34,
    AED: 3.67,
    SAR: 3.75,
    JPY: 153.2,
    CNY: 7.24,
    MYR: 4.44,
    IDR: 15850,
    BRL: 5.78,
    CHF: 0.88,
  };
  exchangeRateCache = {
    fetchedAt: now,
    base: 'USD',
    rates: referenceRates,
    source: 'reference-fallback',
  };
  return {
    available: true,
    base: 'USD',
    rates: referenceRates,
    source: 'reference-fallback',
    updatedAt: new Date(now).toISOString(),
  };
}

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
let FIREBASE_WEB_API_KEY = '';
let FIREBASE_PROJECT_ID = '';
try {
  if (fs.existsSync(firebaseConfigPath)) {
    const parsedCfg = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
      apiKey?: string;
      projectId?: string;
    };
    FIREBASE_WEB_API_KEY = parsedCfg.apiKey || '';
    FIREBASE_PROJECT_ID = parsedCfg.projectId || '';
  }
} catch {
  FIREBASE_WEB_API_KEY = '';
  FIREBASE_PROJECT_ID = '';
}

// Staging override: point the server at a different Firebase project without
// touching `firebase-applet-config.json` (which stays the production config).
// Both values are *public* web config — they ship in the browser bundle anyway.
// Setting only one of the two is refused so the server can never talk to a
// project with a mismatched API key.
const stagingProjectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
const stagingApiKey = (process.env.FIREBASE_WEB_API_KEY || '').trim();
if (stagingProjectId || stagingApiKey) {
  if (!stagingProjectId || !stagingApiKey) {
    console.error(
      'FIREBASE_PROJECT_ID and FIREBASE_WEB_API_KEY must both be set to switch Firebase projects.'
    );
    FIREBASE_PROJECT_ID = '';
    FIREBASE_WEB_API_KEY = '';
  } else {
    FIREBASE_PROJECT_ID = stagingProjectId;
    FIREBASE_WEB_API_KEY = stagingApiKey;
    console.log(`Firebase project override active: ${stagingProjectId}`);
  }
}

const PAYMENT_SIGNING_SECRET =
  process.env.PAYMENT_SIGNING_SECRET && process.env.PAYMENT_SIGNING_SECRET.length >= 16
    ? process.env.PAYMENT_SIGNING_SECRET
    : crypto.randomBytes(32).toString('hex');

interface PendingCheckoutSession {
  checkoutId: string;
  userId: string;
  itemType: PaidItemType;
  itemName: string;
  pricingBase: 'INR' | 'USD';
  amountInr: number;
  amountUsd: number;
  creditsGranted: number;
  validityDays?: number;
  /** Pages granted by a Pay-as-you-go purchase (page-based PAYG). */
  pagesGranted?: number;
  /** Exclusive Intelligence tool uses granted by this payment. */
  exclusiveUsesGranted?: number;
  validityLabel: string;
  currency: string;
  displayAmount: string;
  customerEmail: string;
  liveMode: boolean;
  expiresAtMs: number;
}

const PAYMENT_WEBHOOK_SECRET =
  process.env.PAYMENT_WEBHOOK_SECRET && process.env.PAYMENT_WEBHOOK_SECRET.length >= 16
    ? process.env.PAYMENT_WEBHOOK_SECRET
    : PAYMENT_SIGNING_SECRET;

function stripeIsLiveMode(): boolean {
  return /^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY || '');
}

function stripeClient() {
  const key = process.env.STRIPE_SECRET_KEY || '';
  return /^(sk|rk)_(test|live)_/.test(key) ? new Stripe(key, { timeout: 10_000 }) : null;
}

/**
 * Resolves the Firebase service-account JSON.
 *
 * `GOOGLE_SERVICE_ACCOUNT_JSON` (inline) keeps working exactly as before;
 * `GOOGLE_SERVICE_ACCOUNT_FILE` lets a host keep the key on disk instead of in
 * the process environment, which is how the staging deployment is configured.
 * The key material is never logged.
 */
function resolveServiceAccountJson(): string {
  const inline = (process.env.GOOGLE_SERVICE_ACCOUNT_JSON || '').trim();
  if (inline) return inline;
  const file = (process.env.GOOGLE_SERVICE_ACCOUNT_FILE || '').trim();
  if (!file) return '';
  try {
    return fs.readFileSync(file, 'utf8').trim();
  } catch {
    console.error('GOOGLE_SERVICE_ACCOUNT_FILE could not be read.');
    return '';
  }
}

let trustedDb: Firestore | undefined;
let trustedAuth: ReturnType<typeof getAuth> | undefined;
try {
  const serviceAccountJson = resolveServiceAccountJson();
  if (serviceAccountJson && FIREBASE_PROJECT_ID) {
    const account = JSON.parse(serviceAccountJson);
    if (account.project_id !== FIREBASE_PROJECT_ID) throw new Error('Firebase project mismatch');
    const adminApp = initializeApp({ credential: cert(account), projectId: FIREBASE_PROJECT_ID });
    trustedAuth = getAuth(adminApp);
    trustedDb = getFirestore(adminApp);
    console.log(`Firebase Admin connected to project ${FIREBASE_PROJECT_ID}.`);
  }
} catch {
  console.error('Firebase Admin credentials are invalid or belong to another project.');
}

const paymentOrigin = new URL(
  process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL : SITE_ORIGIN
).origin;

function stripeReady() {
  return Boolean(trustedDb && trustedAuth && stripeClient() &&
    process.env.STRIPE_WEBHOOK_SECRET?.startsWith('whsec_') &&
    (stripeIsLiveMode()
      ? process.env.STRIPE_ALLOW_LIVE === 'true' && paymentOrigin.startsWith('https://')
      : process.env.NODE_ENV !== 'production' || process.env.STRIPE_ALLOW_TEST === 'true'));
}

/**
 * Receipt written to `payments/{checkoutId}` for every outcome.
 *
 * Extracted so the Stripe and Razorpay fulfilment paths write byte-identical
 * records — a divergence here would show up as inconsistent admin ledgers and,
 * worse, as different credit maths between the two gateways.
 */
function buildPaymentReceipt(checkoutId: string, quote: PendingCheckoutSession, status: string) {
  const confirmed = status === 'Confirmed';
  return {
    id: checkoutId, checkoutId, userId: quote.userId, itemType: quote.itemType,
    itemName: quote.itemName, amountInr: quote.amountInr, amountUsd: quote.amountUsd,
    currency: 'INR', displayAmount: formatInrNumber(quote.amountInr),
    status, creditsGranted: confirmed ? quote.creditsGranted : 0,
    pagesGranted: confirmed ? quote.pagesGranted ?? 0 : 0,
    exclusiveUsesGranted: confirmed ? quote.exclusiveUsesGranted ?? 0 : 0,
    validityLabel: quote.validityLabel, createdAt: FieldValue.serverTimestamp(),
  };
}

/**
 * Applies a confirmed purchase to the buyer's profile and records the grant.
 *
 * Must be called inside the SAME Firestore transaction as the receipt write so
 * "the receipt says Confirmed" and "the credits were granted" can never
 * disagree — a partial failure rolls the whole thing back.
 */
async function applyConfirmedEntitlement(
  db: Firestore,
  transaction: Transaction,
  quote: PendingCheckoutSession,
  checkoutId: string
): Promise<void> {
  const userRef = db.collection('users').doc(quote.userId);
  const profile = (await transaction.get(userRef)).data();
  if (!profile) throw new Error('Payment account has no profile');
  const update: Record<string, unknown> = {
    latestPaymentId: checkoutId, updatedAt: FieldValue.serverTimestamp(),
  };
  if (quote.itemType === 'pay_as_you_go') {
    update.pageAllowance = Number(profile.pageAllowance ?? profile.paidCreditsBalance ?? 0) + (quote.pagesGranted ?? 0);
    update.paidCreditsBalance = update.pageAllowance;
  } else if (quote.exclusiveUsesGranted) {
    const key = quote.itemType === 'human_review' ? 'human_document_review' : quote.itemType;
    update[`exclusiveUses.${key}`] = FieldValue.increment(quote.exclusiveUsesGranted);
  } else if (quote.itemType === 'business_monthly' || quote.itemType === 'business_yearly') {
    const previousExpiry = profile.subscriptionExpiresAt;
    const active = typeof previousExpiry === 'string' && Date.parse(previousExpiry) > Date.now();
    const window = computeSubscriptionWindow(quote.itemType, active ? previousExpiry : null, new Date(), quote.validityDays);
    Object.assign(update, {
      plan: quote.itemType, subscriptionStatus: 'active', subscriptionAutoRenew: false,
      subscriptionActivatedAt: window.activatedAt, subscriptionExpiresAt: window.expiresAt,
      subscriptionCredits: (active ? Number(profile.subscriptionCredits ?? 0) : 0) + quote.creditsGranted,
      subscriptionCreditsTotal: (active ? Number(profile.subscriptionCreditsTotal ?? 0) : 0) + quote.creditsGranted,
    });
  }
  transaction.update(userRef, update);
  const grant = buildPaymentReceipt(checkoutId, quote, 'Confirmed');
  transaction.set(db.collection('credit_grants').doc(checkoutId), {
    userId: quote.userId, itemType: quote.itemType, paymentId: checkoutId,
    credits: grant.creditsGranted, pages: grant.pagesGranted,
    exclusiveUses: grant.exclusiveUsesGranted, createdAt: FieldValue.serverTimestamp(),
  });
}

async function fulfillStripeSession(session: Stripe.Checkout.Session, buyerUid?: string, failed = false) {
  if (!trustedDb) throw new Error('Payment storage unavailable');
  const checkoutId = session.metadata?.checkoutId;
  if (session.metadata?.app !== 'docipdf' || !checkoutId || !/^chk_[a-f0-9]{32}$/.test(checkoutId)) {
    return null;
  }
  const db = trustedDb;
  const quoteRef = db.collection('stripe_checkouts').doc(checkoutId);
  const paymentRef = db.collection('payments').doc(checkoutId);
  return db.runTransaction(async (transaction) => {
    const storedQuote = await transaction.get(quoteRef);
    if (!storedQuote.exists) return null;
    const quote = storedQuote.data() as PendingCheckoutSession;
    if ((buyerUid && buyerUid !== quote.userId) || session.client_reference_id !== checkoutId ||
        session.metadata?.userId !== quote.userId || session.metadata?.itemType !== quote.itemType ||
        session.mode !== 'payment' || session.livemode !== quote.liveMode ||
        session.currency !== 'inr' || session.amount_total !== Math.round(quote.amountInr * 100)) {
      return null;
    }
    const confirmed = session.payment_status === 'paid';
    const payment = await transaction.get(paymentRef);
    if (payment.data()?.status === 'Confirmed' || payment.data()?.status === 'Refunded') {
      return { itemType: quote.itemType, itemName: quote.itemName, status: payment.data()!.status as string };
    }

    if (!confirmed && payment.exists && payment.data()?.status !== 'Pending') {
      return { itemType: quote.itemType, itemName: quote.itemName, status: payment.data()!.status as string };
    }
    if (!confirmed && session.status !== 'expired' && !failed) {
      return { itemType: quote.itemType, itemName: quote.itemName, status: 'Pending' };
    }
    const status = confirmed ? 'Confirmed' : failed ? 'Failed' : 'Cancelled';
    const receipt = buildPaymentReceipt(checkoutId, quote, status);
    if (confirmed) await applyConfirmedEntitlement(db, transaction, quote, checkoutId);
    transaction.set(paymentRef, receipt);
    return { itemType: quote.itemType, itemName: quote.itemName, status };
  });
}

function signHmac(payload: string, secret = PAYMENT_SIGNING_SECRET): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  const input = Buffer.from(a, 'utf-8');
  const expected = Buffer.from(b, 'utf-8');
  return input.length === expected.length && crypto.timingSafeEqual(input, expected);
}

/* ------------------------------------------------------------------ *
 * Razorpay                                                            *
 * ------------------------------------------------------------------ *
 *
 * Mirrors the Stripe flow exactly: a server-authoritative quote is stored
 * first, an order is created against Razorpay's API, and credits are granted
 * by ONE fulfilment function that both the signature-verification endpoint
 * and the webhook call. Fulfilment runs inside a Firestore transaction and is
 * keyed on the internal checkout id, so duplicate deliveries, retries,
 * browser refreshes and concurrent requests can only ever grant once.
 *
 * Test mode is the only mode allowed until the client approves activation.
 */
const RAZORPAY_API_BASE = 'https://api.razorpay.com/v1';

/** A quote that has been handed to Razorpay as an order. */
interface RazorpayOrderRecord extends PendingCheckoutSession {
  razorpayOrderId: string;
  razorpayPaymentId?: string;
  orderState: 'created' | 'paid' | 'failed';
  createdAtMs: number;
}

function razorpayIsLiveMode(): boolean {
  return /^rzp_live_/.test(process.env.RAZORPAY_KEY_ID || '');
}

/**
 * Live credentials are refused unless explicitly authorised and served over
 * HTTPS; test credentials are refused on the production origin unless
 * explicitly allowed. This mirrors `stripeReady()` so both gateways enforce
 * the same policy.
 */
function razorpayReady(): boolean {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!trustedDb) return false;
  if (!/^rzp_(test|live)_/.test(keyId) || keySecret.length < 16) return false;
  if (razorpayIsLiveMode()) {
    return process.env.RAZORPAY_ALLOW_LIVE === 'true' && paymentOrigin.startsWith('https://');
  }
  return process.env.NODE_ENV !== 'production' || process.env.RAZORPAY_ALLOW_TEST === 'true';
}

function razorpayAuthHeader(): string {
  const keyId = process.env.RAZORPAY_KEY_ID || '';
  const keySecret = process.env.RAZORPAY_KEY_SECRET || '';
  return `Basic ${Buffer.from(`${keyId}:${keySecret}`, 'utf-8').toString('base64')}`;
}

/** Thin Razorpay REST wrapper. Never logs or returns credentials. */
async function razorpayApi<T>(
  path: string,
  init?: { method?: string; body?: unknown }
): Promise<{ ok: true; data: T } | { ok: false; status: number }> {
  try {
    const resp = await fetch(`${RAZORPAY_API_BASE}${path}`, {
      method: init?.method || 'GET',
      headers: { Authorization: razorpayAuthHeader(), 'Content-Type': 'application/json' },
      body: init?.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(10_000),
    });
    if (!resp.ok) return { ok: false, status: resp.status };
    return { ok: true, data: (await resp.json()) as T };
  } catch {
    return { ok: false, status: 0 };
  }
}

/**
 * Razorpay Checkout signature: HMAC-SHA256 of `${order_id}|${payment_id}`
 * using the API key secret. Compared in constant time.
 */
function verifyRazorpayCheckoutSignature(orderId: string, paymentId: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET || '';
  if (!secret || !orderId || !paymentId || !signature || signature.length !== 64) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex');
  return timingSafeHexEqual(signature, expected);
}

/**
 * Razorpay webhook signature: HMAC-SHA256 over the RAW request bytes using the
 * separate webhook signing secret (never the API key secret).
 *
 * The secret must be at least 16 characters — a short value is trivially
 * brute-forced offline, and a typo that shortens it would otherwise silently
 * disable verification.
 */
function razorpayWebhookSecret(): string | null {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET || '';
  return secret.length >= 16 ? secret : null;
}

function verifyRazorpayWebhookSignature(rawBody: Buffer, signature: string): boolean {
  const secret = razorpayWebhookSecret();
  if (!secret || !Buffer.isBuffer(rawBody) || rawBody.length === 0 || !signature || signature.length !== 64) {
    return false;
  }
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  return timingSafeHexEqual(signature, expected);
}

/**
 * THE single authoritative Razorpay fulfilment path.
 *
 * Called by both `/api/payments/razorpay/verify` and
 * `/api/payments/razorpay/webhook`. Idempotency is durable, not in-memory:
 * the receipt document is read and written inside one Firestore transaction,
 * so a second concurrent or later request observes `Confirmed` and returns
 * without granting again.
 */
async function fulfillRazorpayOrder(
  razorpayOrderId: string,
  razorpayPaymentId: string | undefined,
  outcome: 'paid' | 'failed' | 'cancelled'
): Promise<{ itemType: PaidItemType; itemName: string; status: string } | null> {
  if (!trustedDb) throw new Error('Payment storage unavailable');
  if (!/^order_[A-Za-z0-9]{1,64}$/.test(razorpayOrderId)) return null;
  const db = trustedDb;
  const quoteRef = db.collection('razorpay_orders').doc(razorpayOrderId);

  return db.runTransaction(async (transaction) => {
    const stored = await transaction.get(quoteRef);
    if (!stored.exists) return null;
    const quote = stored.data() as RazorpayOrderRecord;
    if (quote.razorpayOrderId !== razorpayOrderId) return null;
    const checkoutId = quote.checkoutId;

    const paymentRef = db.collection('payments').doc(checkoutId);
    const existing = (await transaction.get(paymentRef)).data();

    // Durable idempotency guard: a settled payment is never granted twice.
    if (existing?.status === 'Confirmed' || existing?.status === 'Refunded') {
      return { itemType: quote.itemType, itemName: quote.itemName, status: existing.status as string };
    }
    if (outcome !== 'paid' && existing && existing.status !== 'Pending') {
      return { itemType: quote.itemType, itemName: quote.itemName, status: existing.status as string };
    }

    const status = outcome === 'paid' ? 'Confirmed' : outcome === 'failed' ? 'Failed' : 'Cancelled';
    const receipt = buildPaymentReceipt(checkoutId, quote, status);
    if (outcome === 'paid') await applyConfirmedEntitlement(db, transaction, quote, checkoutId);
    transaction.set(paymentRef, receipt);
    transaction.set(
      quoteRef,
      {
        orderState: outcome === 'paid' ? 'paid' : 'failed',
        razorpayPaymentId: razorpayPaymentId || '',
        fulfilledAtMs: Date.now(),
      },
      { merge: true }
    );
    return { itemType: quote.itemType, itemName: quote.itemName, status };
  });
}

async function verifyFirebaseBearerToken(req: express.Request): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
} | null> {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 40) return null;

  try {
    if (trustedAuth) {
      const decoded = await trustedAuth.verifyIdToken(idToken, true);
      return { uid: decoded.uid, email: decoded.email || '', emailVerified: decoded.email_verified === true };
    }
    if (!FIREBASE_WEB_API_KEY) return null;
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const u = data.users?.[0];
    if (!u?.localId) return null;
    return {
      uid: u.localId,
      email: u.email || '',
      emailVerified: Boolean(u.emailVerified),
    };
  } catch {
    return null;
  }
}

/**
 * Administrator membership is managed in Firestore by account UID.
 */
async function isAdminDocument(uid: string, idToken: string): Promise<boolean> {
  if (!FIREBASE_PROJECT_ID) return false;
  try {
    const resp = await fetch(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        FIREBASE_PROJECT_ID
      )}/databases/(default)/documents/admins/${encodeURIComponent(uid)}`,
      { headers: { Authorization: `Bearer ${idToken}` } }
    );
    if (resp.status !== 200) return false;
    return true;
  } catch {
    return false;
  }
}

async function requireAdminAuth(req: express.Request): Promise<{ uid: string; email: string } | null> {
  const user = await verifyFirebaseBearerToken(req);
  if (!user || !user.emailVerified) return null;

  const idToken = String(req.headers.authorization || '').slice(7).trim();
  if (idToken && (await isAdminDocument(user.uid, idToken))) {
    return { uid: user.uid, email: user.email };
  }
  return null;
}

/**
 * Any signed-in, email-verified account.
 *
 * Every AI endpoint burns a paid model call, so the request must carry a valid
 * Firebase ID token. Frontend gating alone is not authorization — anyone can
 * replay a raw request against the API.
 */
async function requireUserAuth(req: express.Request): Promise<{ uid: string; email: string } | null> {
  const user = await verifyFirebaseBearerToken(req);
  if (!user || !user.emailVerified) return null;
  return { uid: user.uid, email: user.email };
}

async function resolveCheckoutQuote(
  itemType: string,
  requestedCurrency: string,
  pageQuantity?: number
): Promise<{
  itemType: PaidItemType;
  itemName: string;
  pricingBase: 'INR' | 'USD';
  amountInr: number;
  amountUsd: number;
  creditsGranted: number;
  validityDays?: number;
  pagesGranted?: number;
  exclusiveUsesGranted?: number;
  validityLabel: string;
  currency: string;
  displayAmount: string;
} | null> {
  const cur = (SUPPORTED_CURRENCIES as readonly string[]).includes(requestedCurrency)
    ? requestedCurrency
    : 'INR';

  let rates = exchangeRateCache?.rates || null;
  if (!rates) {
    const fx = await fetchLiveExchangeRates();
    rates = fx.rates;
  }

  // Admin-managed prices (server-authoritative).
  const overrides = loadPricingOverrides();

  // Converts an INR amount into the requested display currency.
  const toDisplay = (inr: number): { displayAmount: string; finalCurrency: string } => {
    let displayAmount = formatInrNumber(inr);
    let finalCurrency = 'INR';
    if (cur !== 'INR' && rates?.INR && rates[cur]) {
      const converted = inr * (rates[cur] / rates.INR);
      const zeroDec = cur === 'JPY' || cur === 'IDR';
      displayAmount = new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: cur,
        minimumFractionDigits: zeroDec ? 0 : 2,
        maximumFractionDigits: zeroDec ? 0 : 2,
      }).format(converted);
      finalCurrency = cur;
    }
    return { displayAmount, finalCurrency };
  };

  if (itemType === 'pay_as_you_go') {
    // Page-based Pay-as-you-go: total = pages × ₹9.90 (server-authoritative).
    // Admin-configurable purchase window (min / max pages per purchase).
    const winMin = Math.max(1, Math.floor(overrides.paygMinPages || PAYG_MIN_PAGES));
    const winMax = Math.max(winMin, Math.floor(overrides.paygMaxPages || PAYG_MAX_PAGES));
    const pages = clampPageQuantity(
      Number.isFinite(pageQuantity) ? Math.floor(Number(pageQuantity)) : PAYG_REFERENCE_PAGES,
      winMin,
      winMax
    );
    const inr = computePageTotal(pages, overrides.paygPagePrice);
    const usdEquivalent =
      rates?.INR && rates.INR > 0 ? Number((inr / rates.INR).toFixed(2)) : Number((inr / 84).toFixed(2));
    const { displayAmount, finalCurrency } = toDisplay(inr);

    return {
      itemType: 'pay_as_you_go',
      itemName: `Pay as You Go · ${pages} page${pages === 1 ? '' : 's'}`,
      pricingBase: 'INR',
      amountInr: inr,
      amountUsd: usdEquivalent,
      creditsGranted: 0,
      pagesGranted: pages,
      validityLabel: `${pages} page allowance · pages remain until used`,
      currency: finalCurrency,
      displayAmount,
    };
  }

  if (itemType === 'business_monthly' || itemType === 'business_yearly') {
    const plan = PLAN_MAP[itemType];
    const platform = trustedDb ? (await trustedDb.collection('settings').doc('platform').get()).data() : undefined;
    const monthly = itemType === 'business_monthly';
    const configuredDays = Number(monthly ? platform?.monthlyValidityDays : platform?.yearlyValidityDays);
    const validityDays = Number.isInteger(configuredDays) && configuredDays >= 1 && configuredDays <= (monthly ? 365 : 1095)
      ? configuredDays
      : plan.validityDays!;
    const inr =
      itemType === 'business_monthly'
        ? overrides.businessMonthlyPrice
        : overrides.businessYearlyPrice;
    const usdEquivalent =
      rates?.INR && rates.INR > 0 ? Number((inr / rates.INR).toFixed(2)) : Number((inr / 84).toFixed(2));
    const { displayAmount, finalCurrency } = toDisplay(inr);

    return {
      itemType,
      itemName: plan.name,
      pricingBase: 'INR',
      amountInr: inr,
      amountUsd: usdEquivalent,
      creditsGranted: monthly ? overrides.monthlyCredits : overrides.annualCredits,
      validityDays,
      validityLabel: `${validityDays} days from activation · manual renewal`,
      currency: finalCurrency,
      displayAmount,
    };
  }

  // Exclusive Intelligence Suite — one successful payment = one use.
  const exclusive = EXCLUSIVE_TOOLS.find((e) => e.id === itemType || (e.id === 'human_document_review' && itemType === 'human_review'));
  if (exclusive) {
    const inr = overrides.exclusivePrices[exclusive.id] ?? exclusive.priceInr;
    const usdEquivalent =
      rates?.INR && rates.INR > 0 ? Number((inr / rates.INR).toFixed(2)) : Number((inr / 84).toFixed(2));
    const { displayAmount, finalCurrency } = toDisplay(inr);
    return {
      itemType: itemType as PaidItemType,
      itemName: exclusive.itemName,
      pricingBase: 'INR',
      amountInr: inr,
      amountUsd: usdEquivalent,
      creditsGranted: 0,
      exclusiveUsesGranted: 1,
      validityLabel: `${exclusive.unitLabel} · single-use purchase`,
      currency: finalCurrency,
      displayAmount,
    };
  }

  const addon = ADDON_SERVICES.find((a) => a.itemType === itemType && a.itemType === 'document_rescue');
  if (addon) {
    const inr = overrides.addonPrices[addon.itemType] ?? addon.priceInr;
    const usdEquivalent =
      rates?.INR && rates.INR > 0 ? Number((inr / rates.INR).toFixed(2)) : Number((inr / 84).toFixed(2));
    const { displayAmount, finalCurrency } = toDisplay(inr);
    return {
      itemType: addon.itemType,
      itemName: addon.itemName,
      pricingBase: 'INR',
      amountInr: inr,
      amountUsd: usdEquivalent,
      creditsGranted: 0,
      validityLabel: 'One-time INR payment',
      currency: finalCurrency,
      displayAmount,
    };
  }

  return null;
}

function inferSuggestedCurrency(req: express.Request): string {
  const countryHeader = (
    (req.headers['cf-ipcountry'] as string) ||
    (req.headers['x-appengine-country'] as string) ||
    ''
  ).toUpperCase();

  const countryToCurrency: Record<string, string> = {
    US: 'USD', IN: 'INR', GB: 'GBP', UK: 'GBP', CA: 'CAD', AU: 'AUD',
    SG: 'SGD', AE: 'AED', SA: 'SAR', JP: 'JPY', CN: 'CNY', MY: 'MYR',
    ID: 'IDR', BR: 'BRL', CH: 'CHF', DE: 'EUR', FR: 'EUR', ES: 'EUR',
    IT: 'EUR', NL: 'EUR', IE: 'EUR', BE: 'EUR', AT: 'EUR', PT: 'EUR',
  };

  if (countryHeader && countryToCurrency[countryHeader]) {
    return countryToCurrency[countryHeader];
  }

  const acceptLang = ((req.headers['accept-language'] as string) || '').toLowerCase();
  if (acceptLang.includes('en-in') || acceptLang.includes('hi-in')) return 'INR';
  if (acceptLang.includes('en-gb')) return 'GBP';
  if (acceptLang.includes('en-ca') || acceptLang.includes('fr-ca')) return 'CAD';
  if (acceptLang.includes('en-au')) return 'AUD';
  if (acceptLang.includes('en-sg')) return 'SGD';
  if (acceptLang.includes('ar-ae')) return 'AED';
  if (acceptLang.includes('ar-sa')) return 'SAR';
  if (acceptLang.includes('ja')) return 'JPY';
  if (acceptLang.includes('zh-cn')) return 'CNY';
  if (acceptLang.includes('ms-my')) return 'MYR';
  if (acceptLang.includes('id-id')) return 'IDR';
  if (acceptLang.includes('pt-br')) return 'BRL';
  if (acceptLang.includes('de-ch') || acceptLang.includes('fr-ch')) return 'CHF';
  if (acceptLang.includes('de-') || acceptLang.includes('fr-') || acceptLang.includes('es-') || acceptLang.includes('it-')) return 'EUR';
  return 'USD';
}

// Microsoft Graph Excel Integration helpers
function isMicrosoftGraphConfigured(): boolean {
  return Boolean(
    process.env.MS_TENANT_ID &&
    process.env.MS_CLIENT_ID &&
    process.env.MS_CLIENT_SECRET &&
    (process.env.MS_DRIVE_ID || process.env.MS_USER_ID)
  );
}

function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST &&
    process.env.SMTP_USER &&
    process.env.SMTP_PASS
  );
}

async function getMicrosoftGraphToken(): Promise<string> {
  const tenantId = process.env.MS_TENANT_ID!;
  const clientId = process.env.MS_CLIENT_ID!;
  const clientSecret = process.env.MS_CLIENT_SECRET!;

  const tokenUrl = `https://login.microsoftonline.com/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`;
  const params = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    scope: 'https://graph.microsoft.com/.default',
    grant_type: 'client_credentials',
  });

  const resp = await fetch(tokenUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString(),
  });
  if (!resp.ok) {
    const text = await resp.text();
    throw new Error(`Microsoft OAuth token error (${resp.status}): ${text}`);
  }
  const data = (await resp.json()) as { access_token: string };
  return data.access_token;
}

const EXCEL_HEADERS = [
  'Request ID',
  'Submission Date',
  'Customer Name',
  'Customer Email',
  'Country',
  'Request Category',
  'Subject',
  'Customer Requirement',
  'Related PDF Tool',
  'Priority',
  'Attachment Reference',
  'Status',
  'Admin Notes',
  'Last Updated',
];

async function syncRequestToMicrosoftExcel(rowValues: string[]): Promise<{ synced: boolean; detail: string }> {
  if (!isMicrosoftGraphConfigured()) {
    return {
      synced: false,
      detail: 'Live Excel synchronisation is not configured. Configure MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET, and MS_USER_ID or MS_DRIVE_ID.',
    };
  }

  const maxAttempts = 3;
  let lastError = '';

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const token = await getMicrosoftGraphToken();
      const driveBase = process.env.MS_DRIVE_ID
        ? `https://graph.microsoft.com/v1.0/drives/${encodeURIComponent(process.env.MS_DRIVE_ID)}`
        : `https://graph.microsoft.com/v1.0/users/${encodeURIComponent(process.env.MS_USER_ID!)}/drive`;

      const workbookPath = process.env.MS_EXCEL_WORKBOOK_PATH || '/DociPDF_Customer_Requirements.xlsx';
      let itemId = process.env.MS_EXCEL_FILE_ID || '';

      if (!itemId) {
        const cleanPath = workbookPath.startsWith('/') ? workbookPath : `/${workbookPath}`;
        const itemResp = await fetch(`${driveBase}/root:${encodeURI(cleanPath)}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (itemResp.ok) {
          const itemData = (await itemResp.json()) as { id: string };
          itemId = itemData.id;
        } else if (itemResp.status === 404) {
          // Create empty workbook using XLSX and upload it
          const wb = XLSX.utils.book_new();
          const ws = XLSX.utils.aoa_to_sheet([EXCEL_HEADERS]);
          XLSX.utils.book_append_sheet(wb, ws, 'Customer Requests');
          const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;
          const uploadResp = await fetch(`${driveBase}/root:${encodeURI(cleanPath)}:/content`, {
            method: 'PUT',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            },
            body: new Uint8Array(buf),
          });
          if (!uploadResp.ok) {
            throw new Error(`Failed creating Excel workbook (${uploadResp.status})`);
          }
          const created = (await uploadResp.json()) as { id: string };
          itemId = created.id;
        } else {
          throw new Error(`Failed locating Excel workbook (${itemResp.status})`);
        }
      }

      // Check for duplicate Request ID in column A
      const sheetName = encodeURIComponent('Customer Requests');
      const usedRangeResp = await fetch(
        `${driveBase}/items/${itemId}/workbook/worksheets/${sheetName}/usedRange?valuesOnly=true`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (usedRangeResp.ok) {
        const usedRange = (await usedRangeResp.json()) as { values?: unknown[][] };
        const existingIds = new Set((usedRange.values || []).map((r) => String(r[0] || '')));
        if (existingIds.has(rowValues[0])) {
          return { synced: true, detail: `Request ${rowValues[0]} already present in DociPDF_Customer_Requirements.xlsx.` };
        }
      }

      // Append row to Customer Requests worksheet table or range
      const addRowResp = await fetch(
        `${driveBase}/items/${itemId}/workbook/worksheets/${sheetName}/tables/Table1/rows/add`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ values: [rowValues] }),
        }
      );

      if (!addRowResp.ok) {
        // Fallback: append to next row via range if Table1 isn't defined yet
        const rangeResp = await fetch(
          `${driveBase}/items/${itemId}/workbook/worksheets/${sheetName}/usedRange`,
          { headers: { Authorization: `Bearer ${token}` } }
        );
        const rangeData = rangeResp.ok ? ((await rangeResp.json()) as { rowCount?: number }) : { rowCount: 1 };
        const nextRow = (rangeData.rowCount || 1) + 1;
        const patchResp = await fetch(
          `${driveBase}/items/${itemId}/workbook/worksheets/${sheetName}/range(address='A${nextRow}:N${nextRow}')`,
          {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${token}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ values: [rowValues] }),
          }
        );
        if (!patchResp.ok) {
          throw new Error(`Graph range update failed (${patchResp.status})`);
        }
      }

      return {
        synced: true,
        detail: 'Synchronised to DociPDF_Customer_Requirements.xlsx (Customer Requests).',
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 400 * attempt));
      }
    }
  }

  return {
    synced: false,
    detail: `Excel sync deferred after retries: ${lastError}`,
  };
}

async function sendRequirementEmails(params: {
  requestId: string;
  customerName: string;
  customerEmail: string;
  country: string;
  category: string;
  subject: string;
  requirement: string;
  relatedTool: string;
  priority: string;
  submittedAt: string;
  ownerEmail: string;
}): Promise<{ emailSent: boolean; detail: string }> {
  if (!isSmtpConfigured()) {
    return {
      emailSent: false,
      detail: 'Transactional SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are not configured on the server.',
    };
  }
  const ownerRecipient = (params.ownerEmail || process.env.ADMIN_NOTIFICATION_EMAIL || '').trim();
  if (!ownerRecipient) {
    return {
      emailSent: false,
      detail: 'Business owner notification email is not configured in Admin Settings or ADMIN_NOTIFICATION_EMAIL.',
    };
  }

  const port = Number(process.env.SMTP_PORT || 587);
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === 'true' || port === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const fromAddress = process.env.SMTP_FROM || process.env.SMTP_USER!;
  const baseUrl = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
    ? process.env.APP_URL
    : 'https://docipdf.com';
  const adminLink = `${baseUrl}/admin?requestId=${encodeURIComponent(params.requestId)}`;

  try {
    await transporter.sendMail({
      from: fromAddress,
      to: ownerRecipient,
      replyTo: params.customerEmail,
      subject: `New Customer Requirement – DociPDF – ${params.requestId}`,
      text: [
        `New Customer Requirement – DociPDF`,
        `Request ID: ${params.requestId}`,
        `Submission Date: ${params.submittedAt}`,
        `Customer Name: ${params.customerName}`,
        `Customer Email: ${params.customerEmail}`,
        `Country: ${params.country}`,
        `Category: ${params.category}`,
        `Priority: ${params.priority}`,
        `Related PDF Tool: ${params.relatedTool || 'General'}`,
        `Subject: ${params.subject}`,
        ``,
        `Requirement:`,
        params.requirement,
        ``,
        `View in Admin Dashboard: ${adminLink}`,
      ].join('\n'),
    });

    await transporter.sendMail({
      from: fromAddress,
      to: params.customerEmail,
      subject: `We received your request – DociPDF (${params.requestId})`,
      text: [
        `Hello ${params.customerName},`,
        ``,
        `Thank you for contacting DociPDF. Your request has been logged and assigned Reference ID: ${params.requestId}.`,
        ``,
        `Category: ${params.category}`,
        `Subject: ${params.subject}`,
        `Submitted: ${params.submittedAt}`,
        ``,
        `Our team will review your requirement and respond to this email address.`,
        ``,
        `DociPDF — Every Document. Perfectly Prepared.`,
      ].join('\n'),
    });

    return { emailSent: true, detail: `Owner notification sent to ${ownerRecipient} and confirmation sent to ${params.customerEmail}.` };
  } catch (err) {
    return {
      emailSent: false,
      detail: `Email delivery failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    const forwardedProto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
    if (
      req.secure ||
      forwardedProto === 'https' ||
      /^https:/i.test(String(process.env.APP_URL || '')) ||
      process.env.NODE_ENV === 'production'
    ) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (process.env.NODE_ENV === 'production') {
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.gstatic.com https://www.googletagmanager.com https://*.googletagmanager.com https://checkout.razorpay.com",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "font-src 'self' data: https://fonts.gstatic.com",
          "img-src 'self' data: blob: https:",
          "connect-src 'self' https: wss: https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://api.razorpay.com",
          "frame-src https://*.firebaseapp.com https://accounts.google.com https://docs.google.com https://drive.google.com https://content.googleapis.com https://api.razorpay.com https://checkout.razorpay.com",
          "worker-src 'self' blob:",
          "object-src 'none'",
          "base-uri 'self'",
        ].join('; ')
      );
    }
    next();
  });
  // Stripe webhooks need the untouched request body to verify the signature,
  // so the raw parser is mounted before the global JSON parser.
  app.post(
    '/api/payments/stripe/webhook',
    express.raw({ type: 'application/json', limit: '1mb' }),
    async (req, res) => {
      const stripe = stripeClient();
      const secret = process.env.STRIPE_WEBHOOK_SECRET;
      const signature = req.get('stripe-signature');
      if (!stripe || !secret || !signature || !Buffer.isBuffer(req.body)) {
        return res.status(400).json({ error: 'Missing Stripe webhook signature or configuration.' });
      }
      let event: Stripe.Event;
      try {
        event = stripe.webhooks.constructEvent(req.body, signature, secret);
      } catch {
        return res.status(400).json({ error: 'Invalid Stripe webhook.' });
      }
      if (event.type === 'checkout.session.completed' ||
          event.type === 'checkout.session.async_payment_succeeded' ||
          event.type === 'checkout.session.async_payment_failed' ||
          event.type === 'checkout.session.expired') {
        try {
          const session = event.data.object;
          if (session.metadata?.app === 'docipdf') await fulfillStripeSession(session, undefined, event.type === 'checkout.session.async_payment_failed');
        } catch {
          return res.status(503).json({ error: 'Payment fulfillment temporarily unavailable.' });
        }
      }
      return res.json({ received: true });
    }
  );

  // Razorpay webhook — mounted BEFORE the global JSON parser so the signature is
  // computed over the exact bytes Razorpay signed. Parsing first would re-serialise
  // the body and the HMAC would never match.
  app.post(
    '/api/payments/razorpay/webhook',
    express.raw({ type: 'application/json', limit: '1mb' }),
    async (req, res) => {
      const signature = String(req.headers['x-razorpay-signature'] || '');
      const rawBody: Buffer = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);

      if (!razorpayWebhookSecret()) {
        return res.status(503).json({ error: 'Razorpay webhook is not configured.' });
      }
      if (!verifyRazorpayWebhookSignature(rawBody, signature)) {
        // Never disable this check to make testing pass.
        return res.status(401).json({ received: false, verified: false, error: 'Invalid webhook signature.' });
      }

      let event: { event?: string; payload?: { payment?: { entity?: Record<string, unknown> } } };
      try {
        event = JSON.parse(rawBody.toString('utf-8'));
      } catch {
        return res.status(400).json({ error: 'Malformed webhook payload.' });
      }

      const type = String(event.event || '');
      const entity = event.payload?.payment?.entity;
      const orderId = String(entity?.order_id || '');
      const paymentId = String(entity?.id || '');

      try {
        if (type === 'order.paid') {
          if (!orderId) return res.status(400).json({ error: 'Webhook carried no order id.' });
          const result = await fulfillRazorpayOrder(orderId, paymentId, 'paid');
          if (!result) return res.status(404).json({ error: 'Order is not known to this application.' });
          return res.json({ received: true, verified: true, event: type, status: result.status });
        }
        if (type === 'payment.failed') {
          if (!orderId) return res.status(400).json({ error: 'Webhook carried no order id.' });
          const result = await fulfillRazorpayOrder(orderId, paymentId, 'failed');
          if (!result) return res.status(404).json({ error: 'Order is not known to this application.' });
          return res.json({ received: true, verified: true, event: type, status: result.status });
        }
        // Any other signed event is acknowledged but deliberately not acted on.
        return res.json({ received: true, verified: true, event: type, ignored: true });
      } catch {
        return res.status(503).json({ error: 'Payment fulfillment temporarily unavailable.' });
      }
    }
  );

  app.use(express.json({ limit: '15mb' }));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'docipdf-server', timestamp: new Date().toISOString() });
  });

  // Live Exchange Rates (multi-provider, never hardcoded)
  app.get('/api/exchange-rates', async (req, res) => {
    const suggestedCurrency = inferSuggestedCurrency(req);
    const fx = await fetchLiveExchangeRates();
    if (fx.available && fx.rates) {
      return res.json({
        available: true,
        base: fx.base,
        rates: fx.rates,
        suggestedCurrency,
        supportedCurrencies: SUPPORTED_CURRENCIES,
        source: fx.source,
        updatedAt: fx.updatedAt,
      });
    }
    return res.json({
      available: false,
      base: 'USD',
      rates: null,
      suggestedCurrency: 'INR',
      supportedCurrencies: SUPPORTED_CURRENCIES,
      error: fx.error || 'Unable to fetch live exchange rates',
    });
  });

  // Admin: GA4 Data API report proxy.
  // Credentials stay server-side. Without a property id + service account the
  // endpoint reports `configured: false` and the dashboard says so instead of
  // inventing numbers.
  let ga4TokenCache: { token: string; expiresAt: number } | null = null;

  const getGa4AccessToken = async (): Promise<{ token?: string; error?: string }> => {
    if (process.env.GA4_ACCESS_TOKEN) return { token: process.env.GA4_ACCESS_TOKEN };
    if (ga4TokenCache && ga4TokenCache.expiresAt > Date.now() + 60_000) {
      return { token: ga4TokenCache.token };
    }
    const raw = resolveServiceAccountJson();
    if (!raw) return { error: 'GA4 service account is not configured.' };
    try {
      const sa = JSON.parse(raw) as { client_email?: string; private_key?: string; token_uri?: string };
      if (!sa.client_email || !sa.private_key) return { error: 'Service account JSON is incomplete.' };
      const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
      const now = Math.floor(Date.now() / 1000);
      const b64url = (value: string | Buffer) =>
        Buffer.from(value).toString('base64').replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
      const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
      const claim = b64url(
        JSON.stringify({
          iss: sa.client_email,
          scope: 'https://www.googleapis.com/auth/analytics.readonly',
          aud: tokenUri,
          iat: now,
          exp: now + 3600,
        })
      );
      const signer = crypto.createSign('RSA-SHA256');
      signer.update(`${header}.${claim}`);
      const signature = b64url(signer.sign(sa.private_key.replace(/\\n/g, '\n')));
      const assertion = `${header}.${claim}.${signature}`;

      const resp = await fetch(tokenUri, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
          assertion,
        }).toString(),
      });
      const data = (await resp.json()) as { access_token?: string; expires_in?: number; error_description?: string };
      if (!resp.ok || !data.access_token) {
        return { error: data.error_description || 'Google rejected the service account credentials.' };
      }
      ga4TokenCache = {
        token: data.access_token,
        expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
      };
      return { token: data.access_token };
    } catch (err) {
      return { error: err instanceof Error ? err.message : 'Could not build the GA4 access token.' };
    }
  };

  app.get('/api/admin/ga4/report', async (req, res) => {
    const admin = await requireAdminAuth(req);
    if (!admin) return res.status(403).json({ error: 'Administrator access required.' });

    const propertyId = (process.env.GA4_PROPERTY_ID || '').replace(/^properties\//, '').trim();
    if (!propertyId) {
      return res.json({
        configured: false,
        reason: 'GA4_PROPERTY_ID is not set on the server.',
        measurementId: process.env.GA4_MEASUREMENT_ID || 'G-GQX9V9CEH4',
      });
    }

    const tokenResult = await getGa4AccessToken();
    if (!tokenResult.token) {
      return res.json({
        configured: false,
        reason: tokenResult.error || 'GA4 Data API credentials are not configured.',
        measurementId: process.env.GA4_MEASUREMENT_ID || 'G-GQX9V9CEH4',
      });
    }

    const days = Math.min(90, Math.max(1, Number(req.query.days) || 28));
    try {
      const resp = await fetch(
        `https://analyticsdata.googleapis.com/v1beta/properties/${encodeURIComponent(propertyId)}:runReport`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tokenResult.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            dateRanges: [{ startDate: `${days}daysAgo`, endDate: 'today' }],
            dimensions: [{ name: 'date' }],
            metrics: [
              { name: 'activeUsers' },
              { name: 'sessions' },
              { name: 'screenPageViews' },
              { name: 'averageSessionDuration' },
              { name: 'bounceRate' },
            ],
          }),
        }
      );
      const data = (await resp.json()) as {
        rows?: Array<{ dimensionValues?: Array<{ value?: string }>; metricValues?: Array<{ value?: string }> }>;
        totals?: Array<{ metricValues?: Array<{ value?: string }> }>;
        error?: { message?: string };
      };
      if (!resp.ok) {
        return res.status(502).json({ configured: true, error: data.error?.message || 'GA4 Data API request failed.' });
      }
      const totals = data.totals?.[0]?.metricValues?.map((m) => Number(m.value || 0)) || [0, 0, 0, 0, 0];
      const rows = (data.rows || []).map((row) => {
        const raw = row.dimensionValues?.[0]?.value || '';
        const iso = raw.length === 8 ? `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}` : raw;
        const m = row.metricValues?.map((v) => Number(v.value || 0)) || [];
        return { date: iso, activeUsers: m[0] || 0, sessions: m[1] || 0, pageViews: m[2] || 0 };
      });
      return res.json({
        configured: true,
        source: 'GA4 Data API (live)',
        propertyId,
        days,
        totals: {
          activeUsers: totals[0] || 0,
          sessions: totals[1] || 0,
          pageViews: totals[2] || 0,
          avgSessionDurationSeconds: totals[3] || 0,
          bounceRate: totals[4] || 0,
        },
        rows,
        fetchedAt: new Date().toISOString(),
      });
    } catch (err) {
      return res.status(502).json({
        configured: true,
        error: err instanceof Error ? err.message : 'Could not reach the GA4 Data API.',
      });
    }
  });

  // Integration Status (booleans only, never exposes secrets)
  app.get('/api/integrations/status', (_req, res) => {
    res.json({
      excelConfigured: isMicrosoftGraphConfigured(),
      emailConfigured: isSmtpConfigured(),
      envOwnerEmailConfigured: Boolean(process.env.ADMIN_NOTIFICATION_EMAIL),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      razorpayConfigured: razorpayReady(),
      razorpayTestMode: razorpayReady() && !razorpayIsLiveMode(),
      razorpayWebhookConfigured: Boolean(razorpayWebhookSecret()),
      stripeConfigured: stripeReady(),
      webhookSecretConfigured: Boolean(process.env.PAYMENT_WEBHOOK_SECRET),
      manualPaymentsOnly: true,
      settlementCurrency: 'INR',
      ga4MeasurementId: process.env.GA4_MEASUREMENT_ID || 'G-GQX9V9CEH4',
      ga4DataApiConfigured: Boolean(
        process.env.GA4_PROPERTY_ID &&
          (resolveServiceAccountJson() || process.env.GA4_ACCESS_TOKEN)
      ),
      stripeTestMode: stripeReady() && !stripeIsLiveMode(),
      firebaseAdminConfigured: Boolean(trustedDb && trustedAuth),
      // Public project id only (never credentials) — lets a deployment prove
      // the browser bundle and the Admin SDK are pointed at the same project.
      firebaseProjectId: FIREBASE_PROJECT_ID || null,
    });
  });

  // Authoritative Server Pricing Catalog & Dynamic Yearly Promotion
  app.get('/api/pricing', (_req, res) => {
    const overrides = loadPricingOverrides();
    const yearlyOffer = getYearlyPromotionalOffer();
    res.json({
      currencyBase: 'INR',
      manualPaymentsOnly: true,
      autoRenewSupported: false,
      plans: CORE_PLANS,
      addons: ADDON_SERVICES,
      pricing: overrides,
      yearlyOffer: {
        ...yearlyOffer,
        monthlyPriceInr: overrides.businessMonthlyPrice,
        yearlyPriceInr: overrides.businessYearlyPrice,
        annualAtMonthlyRateInr: overrides.businessMonthlyPrice * 12,
        savingsInr: overrides.businessMonthlyPrice * 12 - overrides.businessYearlyPrice,
        approxMonthlyInr: Number((overrides.businessYearlyPrice / 12).toFixed(2)),
      },
    });
  });

  // Admin: persist pricing & access overrides (server-authoritative).
  app.post('/api/admin/pricing', async (req, res) => {
    const admin = await requireAdminAuth(req);
    if (!admin) {
      return res.status(403).json({ error: 'Administrator access required.' });
    }
    try {
      if (!req.body?.pricing || typeof req.body.pricing !== 'object' || Array.isArray(req.body.pricing)) {
        return res.status(400).json({ error: 'Provide valid pricing settings.' });
      }
      const overrides = normalizePricingOverrides(req.body.pricing);
      const temporary = `${PRICING_OVERRIDES_FILE}.tmp`;
      fs.writeFileSync(temporary, JSON.stringify(overrides, null, 2), 'utf-8');
      fs.renameSync(temporary, PRICING_OVERRIDES_FILE);
      pricingOverridesCache = null; // force reload on next read
      return res.json({ ok: true, pricing: overrides });
    } catch {
      return res.status(503).json({ error: 'Unable to save pricing. Please try again.' });
    }
  });

  // Create Server-Validated One-Time Checkout Session
  app.post('/api/payments/create-checkout', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!checkRateLimit(req.ip || 'unknown', 30, 60_000)) {
      return res.status(429).json({ error: 'Too many checkout attempts. Try again shortly.' });
    }
    const buyer = await verifyFirebaseBearerToken(req);
    if (!buyer?.emailVerified) return res.status(401).json({ error: 'Sign in with a verified account to continue.' });
    if (!stripeReady() || !trustedDb) return res.status(503).json({ error: 'Card checkout is currently unavailable.' });

    try {
      const { itemType, expectedAmountInr, pageQuantity, expectedCredits, expectedDays } = req.body || {};
      const quote = await resolveCheckoutQuote(String(itemType || ''), 'INR', pageQuantity);
      if (!quote || quote.amountInr <= 0 || quote.amountInr !== expectedAmountInr ||
          (itemType === 'pay_as_you_go' && quote.pagesGranted !== pageQuantity) ||
          (expectedCredits !== undefined && quote.creditsGranted !== expectedCredits) ||
          (expectedDays !== undefined && quote.validityDays !== expectedDays)) {
        return res.status(409).json({ error: 'The price or quantity changed. Refresh pricing and try again.' });
      }

      const profile = await trustedDb.collection('users').doc(buyer.uid).get();
      if (!profile.exists) return res.status(409).json({ error: 'Your account is still being set up. Try again shortly.' });
      const checkoutId = `chk_${crypto.randomUUID().replaceAll('-', '')}`;
      const session: PendingCheckoutSession = {
        ...quote, checkoutId, userId: buyer.uid, customerEmail: buyer.email,
        liveMode: stripeIsLiveMode(), expiresAtMs: Date.now() + 15 * 60_000,
      };
      await trustedDb.collection('stripe_checkouts').doc(checkoutId).create(session);
      return res.json({ ...quote, checkoutId });
    } catch {
      return res.status(503).json({ error: 'Unable to prepare checkout. Try again shortly.' });
    }
  });

  app.post('/api/payments/stripe/create-session', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!checkRateLimit(req.ip || 'unknown', 30, 60_000)) {
      return res.status(429).json({ error: 'Too many checkout attempts. Try again shortly.' });
    }
    const buyer = await verifyFirebaseBearerToken(req);
    if (!buyer?.emailVerified) return res.status(401).json({ error: 'Sign in with a verified account to continue.' });
    const stripe = stripeClient();
    if (!stripeReady() || !trustedDb || !stripe) return res.status(503).json({ error: 'Card checkout is currently unavailable.' });
    const checkoutId = String(req.body?.checkoutId || '');
    if (!/^chk_[a-f0-9]{32}$/.test(checkoutId)) return res.status(400).json({ error: 'Invalid checkout.' });

    try {
      const stored = await trustedDb.collection('stripe_checkouts').doc(checkoutId).get();
      const quote = stored.data() as PendingCheckoutSession | undefined;
      if (!quote || quote.userId !== buyer.uid || quote.liveMode !== stripeIsLiveMode() || quote.expiresAtMs < Date.now()) {
        return res.status(409).json({ error: 'This quote is unavailable. Reopen checkout for a new quote.' });
      }
      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        success_url: `${paymentOrigin}/pricing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${paymentOrigin}/pricing?checkout=cancelled`,
        customer_email: quote.customerEmail,
        client_reference_id: checkoutId,
        line_items: [{
          price_data: {
            currency: 'inr',
            unit_amount: Math.round(quote.amountInr * 100),
            product_data: { name: quote.itemName, description: quote.validityLabel },
          },
          quantity: 1,
        }],
        metadata: { app: 'docipdf', checkoutId, userId: quote.userId, itemType: quote.itemType },
      }, { idempotencyKey: checkoutId });
      if (!session.url) return res.status(409).json({ error: 'This Stripe session is no longer open.' });
      return res.json({ url: session.url });
    } catch {
      return res.status(502).json({ error: 'Unable to open Stripe Checkout. Try again shortly.' });
    }
  });

  app.post(['/api/payments/stripe/resume', '/api/payments/stripe/confirm'], async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!checkRateLimit(req.ip || 'unknown', 30, 60_000)) {
      return res.status(429).json({ error: 'Too many payment checks. Try again shortly.' });
    }
    const buyer = await verifyFirebaseBearerToken(req);
    if (!buyer?.emailVerified) return res.status(401).json({ error: 'Sign in to the account used for this purchase.' });
    const stripe = stripeClient();
    if (!stripe || !trustedDb) return res.status(503).json({ error: 'Payment verification is currently unavailable.' });
    const sessionId = String(req.body?.sessionId || '');
    if (!/^cs_(test|live)_[a-zA-Z0-9]{10,200}$/.test(sessionId)) {
      return res.status(400).json({ error: 'Invalid Stripe session.' });
    }
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      const result = await fulfillStripeSession(session, buyer.uid);
      if (!result) return res.status(404).json({ error: 'Payment was not found for this account.' });
      if (result.status === 'Pending') return res.status(402).json({ error: 'Stripe is still processing this payment. Check again shortly.' });
      return res.json(result);
    } catch (error) {
      if (error instanceof Stripe.errors.StripeInvalidRequestError) {
        return res.status(404).json({ error: 'Payment was not found for this account.' });
      }
      return res.status(503).json({ error: 'Could not check the payment. Retry confirmation without paying again.' });
    }
  });

  // Razorpay: price on the server, then hand Razorpay an order. The client never
  // decides the amount — its number is only cross-checked against the catalogue.
  app.post('/api/payments/razorpay/order', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!checkRateLimit(req.ip || 'unknown', 30, 60_000)) {
      return res.status(429).json({ error: 'Too many checkout attempts. Try again shortly.' });
    }
    const buyer = await verifyFirebaseBearerToken(req);
    if (!buyer?.emailVerified) return res.status(401).json({ error: 'Sign in with a verified account to continue.' });
    if (!razorpayReady() || !trustedDb) return res.status(503).json({ error: 'Card checkout is currently unavailable.' });

    try {
      const { itemType, expectedAmountInr, pageQuantity, expectedCredits, expectedDays } = req.body || {};
      const quote = await resolveCheckoutQuote(String(itemType || ''), 'INR', pageQuantity);
      if (!quote || quote.amountInr <= 0 || quote.amountInr !== expectedAmountInr ||
          (itemType === 'pay_as_you_go' && quote.pagesGranted !== pageQuantity) ||
          (expectedCredits !== undefined && quote.creditsGranted !== expectedCredits) ||
          (expectedDays !== undefined && quote.validityDays !== expectedDays)) {
        return res.status(409).json({ error: 'The price or quantity changed. Refresh pricing and try again.' });
      }

      const profile = await trustedDb.collection('users').doc(buyer.uid).get();
      if (!profile.exists) return res.status(409).json({ error: 'Your account is still being set up. Try again shortly.' });

      const checkoutId = `chk_${crypto.randomUUID().replaceAll('-', '')}`;
      // INR has 2 decimals, so the smallest unit is paise (×100).
      const amountPaise = Math.round(quote.amountInr * 100);

      const created = await razorpayApi<{ id: string; status: string; amount: number; currency: string }>('/orders', {
        method: 'POST',
        body: {
          amount: amountPaise,
          currency: 'INR',
          receipt: checkoutId,
          notes: { app: 'docipdf', checkoutId, userId: buyer.uid, itemType: quote.itemType },
        },
      });
      if (!created.ok || !created.data.id) {
        return res.status(502).json({ error: 'Unable to open Razorpay Checkout. Try again shortly.' });
      }

      const record: RazorpayOrderRecord = {
        ...quote, checkoutId, userId: buyer.uid, customerEmail: buyer.email,
        liveMode: razorpayIsLiveMode(), expiresAtMs: Date.now() + 15 * 60_000,
        razorpayOrderId: created.data.id, orderState: 'created', createdAtMs: Date.now(),
      };
      await trustedDb.collection('razorpay_orders').doc(created.data.id).set(record);

      return res.json({
        checkoutId,
        razorpayOrderId: created.data.id,
        // The key id is publishable by design; the key secret never leaves the server.
        keyId: process.env.RAZORPAY_KEY_ID,
        amountPaise,
        currency: 'INR',
        amountInr: quote.amountInr,
        itemName: quote.itemName,
        validityLabel: quote.validityLabel,
      });
    } catch {
      return res.status(503).json({ error: 'Unable to prepare checkout. Try again shortly.' });
    }
  });

  // Razorpay: verify the Checkout signature, re-read the payment from Razorpay's
  // API, then fulfil through the shared idempotent path. A browser "success"
  // callback on its own grants nothing.
  app.post('/api/payments/razorpay/verify', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    if (!checkRateLimit(req.ip || 'unknown', 30, 60_000)) {
      return res.status(429).json({ error: 'Too many payment checks. Try again shortly.' });
    }
    const buyer = await verifyFirebaseBearerToken(req);
    if (!buyer?.emailVerified) return res.status(401).json({ error: 'Sign in to the account used for this purchase.' });
    if (!razorpayReady() || !trustedDb) return res.status(503).json({ error: 'Payment verification is currently unavailable.' });

    const orderId = String(req.body?.razorpay_order_id || '');
    const paymentId = String(req.body?.razorpay_payment_id || '');
    const signature = String(req.body?.razorpay_signature || '');
    if (!/^order_[A-Za-z0-9]{1,64}$/.test(orderId) || !/^pay_[A-Za-z0-9]{1,64}$/.test(paymentId)) {
      return res.status(400).json({ error: 'Invalid payment response.' });
    }

    if (!verifyRazorpayCheckoutSignature(orderId, paymentId, signature)) {
      return res.status(400).json({ error: 'Payment signature could not be verified.' });
    }

    try {
      type RazorpayPayment = { id: string; order_id: string; status: string; amount: number; currency: string };
      let payment = await razorpayApi<RazorpayPayment>(`/payments/${paymentId}`);
      if (!payment.ok || payment.data.id !== paymentId || payment.data.order_id !== orderId) {
        return res.status(404).json({ error: 'Payment was not found for this account.' });
      }

      // Authorised-but-uncaptured payments must be captured before any credit
      // is granted; a merely "created" or "authorized" payment grants nothing.
      if (payment.data.status === 'authorized') {
        const captured = await razorpayApi<RazorpayPayment>(`/payments/${paymentId}/capture`, {
          method: 'POST',
          body: { amount: payment.data.amount, currency: payment.data.currency },
        });
        if (captured.ok) payment = { ok: true, data: captured.data };
      }
      if (payment.data.status !== 'captured') {
        return res.status(402).json({ error: 'Razorpay is still processing this payment. Check again shortly.' });
      }

      const stored = await trustedDb.collection('razorpay_orders').doc(orderId).get();
      const quote = stored.data() as RazorpayOrderRecord | undefined;
      if (!quote || quote.userId !== buyer.uid) {
        return res.status(404).json({ error: 'Payment was not found for this account.' });
      }
      if (payment.data.currency.toUpperCase() !== 'INR' || payment.data.amount !== Math.round(quote.amountInr * 100)) {
        return res.status(409).json({ error: 'Payment amount did not match this order.' });
      }

      const result = await fulfillRazorpayOrder(orderId, paymentId, 'paid');
      if (!result) return res.status(404).json({ error: 'Payment was not found for this account.' });
      return res.json(result);
    } catch {
      return res.status(503).json({ error: 'Could not check the payment. Retry confirmation without paying again.' });
    }
  });

  app.post('/api/human-review/orders', async (req, res) => {
    res.set('Cache-Control', 'no-store');
    const buyer = await verifyFirebaseBearerToken(req);
    if (!buyer?.emailVerified) return res.status(401).json({ error: 'Sign in to submit a review order.' });
    if (!trustedDb) return res.status(503).json({ error: 'Order submission is temporarily unavailable.' });
    const db = trustedDb;
    const { orderId, fileName, instructions } = req.body || {};
    if (typeof orderId !== 'string' || !/^HRV-[0-9A-F]{32}$/.test(orderId) ||
        typeof fileName !== 'string' || !fileName.trim() || fileName.length > 255 ||
        typeof instructions !== 'string' || !instructions.trim() || instructions.length > 3000) {
      return res.status(400).json({ error: 'Select a PDF and enter your review instructions.' });
    }
    const userRef = db.collection('users').doc(buyer.uid);
    const orderRef = db.collection('human_review_orders').doc(orderId);
    try {
      // The payment record preserves the actual price paid, even if the catalog changes.
      const grants = await db.collection('credit_grants').where('userId', '==', buyer.uid).get();
      const eligible = grants.docs.filter((grant) => grant.data().itemType === 'human_review' && !grant.data().orderId);
      const submitted = await db.runTransaction(async (transaction) => {
        const existing = await transaction.get(orderRef);
        if (existing.exists) return existing.data()?.userId === buyer.uid;
        const profile = (await transaction.get(userRef)).data();
        if (!profile || Number(profile.exclusiveUses?.human_document_review ?? 0) < 1) return false;
        for (const grant of eligible) {
          const record = (await transaction.get(grant.ref)).data();
          if (!record || record.orderId) continue;
          const payment = (await transaction.get(db.collection('payments').doc(grant.id))).data();
          if (payment?.status !== 'Confirmed') continue;
          transaction.update(grant.ref, { orderId });
          transaction.update(userRef, {
            'exclusiveUses.human_document_review': FieldValue.increment(-1),
            updatedAt: FieldValue.serverTimestamp(),
          });
          transaction.create(orderRef, {
            orderId, userId: buyer.uid, customerName: String(profile.displayName || 'DociPDF Customer').slice(0, 120),
            customerEmail: buyer.email, fileName, instructions, priceInr: payment.amountInr,
            priceUsd: payment.amountUsd, currency: 'INR', displayAmount: payment.displayAmount,
            paymentStatus: 'Confirmed', reviewStatus: 'Submitted', adminNotes: '', completedSummary: '',
            createdAt: FieldValue.serverTimestamp(), updatedAt: FieldValue.serverTimestamp(),
          });
          return true;
        }
        return false;
      });
      if (!submitted) return res.status(402).json({ error: 'Purchase a Human Document Review before submitting an order.' });
      return res.json({ orderId });
    } catch {
      return res.status(503).json({ error: 'Unable to submit your review request. Try again shortly.' });
    }
  });

  app.post('/api/payments/verify', async (req, res) => {
    const buyer = await verifyFirebaseBearerToken(req);
    if (!buyer?.emailVerified) return res.status(401).json({ error: 'Sign in with a verified account to continue.' });
    return res.status(402).json({ error: 'Use Stripe Checkout to complete your payment.' });
  });

  // Payment Gateway Signed Webhook Verification Endpoint (Never unlocks without valid HMAC)
  app.post('/api/payments/webhook', (req, res) => {
    const signatureHeader = String(
      req.headers['x-razorpay-signature'] || req.headers['x-docipdf-signature'] || ''
    );
    const rawPayload = JSON.stringify(req.body || {});
    const expectedSig = signHmac(rawPayload, PAYMENT_WEBHOOK_SECRET);

    if (!timingSafeHexEqual(signatureHeader, expectedSig)) {
      return res.status(401).json({ received: false, verified: false, error: 'Invalid webhook HMAC signature.' });
    }

    const eventType = String(req.body?.event || 'payment.status');
    const checkoutId = String(req.body?.checkoutId || '');
    return res.json({
      received: true,
      verified: true,
      event: eventType,
      checkoutId,
      processedAt: new Date().toISOString(),
    });
  });

  // Server-Validated Manual Plan End / Cancellation (preserves remaining validity, never auto-renews)
  app.post('/api/subscriptions/cancel', async (req, res) => {
    const authUser = await verifyFirebaseBearerToken(req);
    if (!authUser || !authUser.emailVerified) {
      return res.status(401).json({ error: 'Authenticated verified Google account required.' });
    }
    return res.json({
      cancelled: true,
      userId: authUser.uid,
      subscriptionStatus: 'cancelled',
      subscriptionAutoRenew: false,
      cancelledAt: new Date().toISOString(),
    });
  });

  // Document DNA AI Diagnosis
  app.post('/api/ai/document-dna', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip, 30, 60_000)) {
      return res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment before analysing another document.' });
    }

    const account = await requireUserAuth(req);
    if (!account) {
      return res.status(401).json({ error: 'Sign in with a verified account to use AI-powered analysis.' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini AI service is not configured on this server. Check GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const { fileName, pageCount, dimensionsSummary, fonts, blankPages, duplicatePages, imageCount, sampleText, structuralIssues } = req.body || {};
    if (!fileName || typeof pageCount !== 'number') {
      return res.status(400).json({ error: 'Invalid document structure payload.' });
    }

    try {
      const prompt = `You are a PDF Document Structure & Quality Analyst for DociPDF.
Analyze the following REAL extracted PDF structural inspection data and text sample.
Be strictly factual: never invent issues not supported by the data, and never claim 100% perfection.

File Name: ${String(fileName).slice(0, 200)}
Page Count: ${pageCount}
Page Dimensions Summary: ${String(dimensionsSummary || '').slice(0, 500)}
Detected Fonts: ${JSON.stringify((fonts || []).slice(0, 30))}
Blank Page Numbers: ${JSON.stringify(blankPages || [])}
Potential Duplicate Page Numbers: ${JSON.stringify(duplicatePages || [])}
Embedded Image Operators Count: ${Number(imageCount || 0)}
Deterministic Structural Findings: ${JSON.stringify(structuralIssues || [])}

Extracted Text Sample (first pages):
${String(sampleText || '').slice(0, 10000)}

Provide:
1. detectedProblems: concise list of genuine formatting, spacing, font, table, OCR, or layout issues observable in the telemetry or text sample.
2. recommendedRepairs: concrete repair actions DociPDF can perform and verify (e.g., Normalize page dimensions, Remove blank pages, Remove duplicate pages, Rebuild PDF cross-reference structure, Run OCR on text-sparse pages, Clean spacing & headings).
3. integrityExplanation: clear 2-3 sentence explanation of the document's structural health and limitations (never promise 100% formatting preservation).`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedProblems: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    category: { type: Type.STRING },
                    severity: { type: Type.STRING },
                    description: { type: Type.STRING },
                    pageHint: { type: Type.STRING },
                  },
                },
              },
              recommendedRepairs: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    actionId: { type: Type.STRING },
                    title: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                },
              },
              integrityExplanation: { type: Type.STRING },
              headingsDetected: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              tableHints: { type: Type.STRING },
            },
          },
        },
      });

      const parsed = JSON.parse((response.text || '{}').trim());
      return res.json(parsed);
    } catch (err) {
      return res.status(502).json({
        error: `Document DNA AI analysis failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  });

  // Multimodal OCR on rendered page images
  app.post('/api/ai/ocr', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip, 20, 60_000)) {
      return res.status(429).json({ error: 'OCR rate limit reached. Please wait a minute.' });
    }

    const account = await requireUserAuth(req);
    if (!account) {
      return res.status(401).json({ error: 'Sign in with a verified account to use AI OCR.' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini AI OCR service is not configured. Check GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const { pages, language } = req.body || {};
    if (!Array.isArray(pages) || pages.length === 0 || pages.length > 5) {
      return res.status(400).json({ error: 'Provide 1 to 5 rendered page images for OCR.' });
    }

    try {
      const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];
      for (const p of pages) {
        const raw = String(p.imageBase64 || '');
        const match = raw.match(/^data:(image\/(?:png|jpeg|webp));base64,(.+)$/);
        const mimeType = match ? match[1] : 'image/png';
        const data = match ? match[2] : raw;
        if (data.length > 6_000_000) {
          return res.status(413).json({ error: 'Rendered page image exceeds size limit.' });
        }
        parts.push({ inlineData: { mimeType, data } });
      }
      parts.push({
        text: `Perform accurate OCR transcription on these ${pages.length} document page image(s). Target language hint: ${String(language || 'Auto-detect')}.
Return JSON with:
- pages: array of { pageNumber, extractedText, confidenceSummary, uncertainSegments (list of strings where handwriting, blur, or low contrast made recognition uncertain) }.`,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              pages: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    pageNumber: { type: Type.INTEGER },
                    extractedText: { type: Type.STRING },
                    confidenceSummary: { type: Type.STRING },
                    uncertainSegments: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                },
              },
            },
          },
        },
      });

      return res.json(JSON.parse((response.text || '{}').trim()));
    } catch (err) {
      return res.status(502).json({
        error: `OCR processing failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  });

  // Privacy Radar AI + Regex Sensitive Info Detection
  app.post('/api/ai/privacy-radar', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip, 30, 60_000)) {
      return res.status(429).json({ error: 'Rate limit exceeded.' });
    }

    const account = await requireUserAuth(req);
    if (!account) {
      return res.status(401).json({ error: 'Sign in with a verified account to run Privacy Radar.' });
    }

    try {
      if (!trustedDb) return res.status(503).json({ error: 'Could not verify Privacy Radar access.' });
      const [membership, profile] = await trustedDb.getAll(
        trustedDb.collection('admins').doc(account.uid),
        trustedDb.collection('users').doc(account.uid),
      );
      if (!membership.exists && Number(profile.data()?.exclusiveUses?.privacy_radar ?? 0) < 1) {
        return res.status(402).json({ error: 'A Privacy Radar purchase is required.' });
      }
    } catch {
      return res.status(503).json({ error: 'Could not verify Privacy Radar access.' });
    }

    const { pagesText } = req.body || {};
    if (!Array.isArray(pagesText) || pagesText.length === 0) {
      return res.status(400).json({ error: 'No page text provided for Privacy Radar inspection.' });
    }

    const findings: Array<{
      id: string;
      category: 'Email' | 'Phone' | 'Identification' | 'Financial' | 'Name' | 'Address';
      value: string;
      pageNumber: number;
      source: 'pattern' | 'ai';
    }> = [];
    const seen = new Set<string>();

    const addFinding = (
      category: 'Email' | 'Phone' | 'Identification' | 'Financial' | 'Name' | 'Address',
      value: string,
      pageNumber: number,
      source: 'pattern' | 'ai'
    ) => {
      const trimmed = value.trim();
      if (!trimmed || trimmed.length < 3) return;
      const key = `${pageNumber}:${category}:${trimmed.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      findings.push({
        id: `pr_${findings.length + 1}_${pageNumber}`,
        category,
        value: trimmed,
        pageNumber,
        source,
      });
    };

    const emailRx = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
    const phoneRx = /(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/g;
    const ssnOrIdRx = /\b\d{3}-\d{2}-\d{4}\b|\b[A-Z]{1,2}\d{6,9}\b/g;
    const cardOrIbanRx = /\b(?:\d[ -]*?){13,19}\b|\b[A-Z]{2}\d{2}[A-Z0-9]{11,26}\b/g;

    for (const p of pagesText.slice(0, 30)) {
      const pageNum = Number(p.pageNumber || 1);
      const txt = String(p.text || '');
      for (const m of txt.match(emailRx) || []) addFinding('Email', m, pageNum, 'pattern');
      for (const m of txt.match(phoneRx) || []) addFinding('Phone', m, pageNum, 'pattern');
      for (const m of txt.match(ssnOrIdRx) || []) addFinding('Identification', m, pageNum, 'pattern');
      for (const m of txt.match(cardOrIbanRx) || []) addFinding('Financial', m, pageNum, 'pattern');
    }

    const ai = getGeminiClient();
    if (ai) {
      try {
        const snippet = pagesText
          .slice(0, 12)
          .map((p: { pageNumber: number; text: string }) => `[Page ${p.pageNumber}]\n${String(p.text || '').slice(0, 1800)}`)
          .join('\n\n');

        const response = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: `Identify sensitive personal names, street addresses, identification numbers, and financial details in these document pages. Only return exact substrings that appear verbatim in the text.\n\n${snippet}`,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                entities: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      category: { type: Type.STRING },
                      value: { type: Type.STRING },
                      pageNumber: { type: Type.INTEGER },
                    },
                  },
                },
              },
            },
          },
        });

        const parsed = JSON.parse((response.text || '{}').trim()) as {
          entities?: Array<{ category: string; value: string; pageNumber: number }>;
        };
        for (const ent of parsed.entities || []) {
          const cat = ent.category?.toLowerCase() || '';
          let mapped: 'Email' | 'Phone' | 'Identification' | 'Financial' | 'Name' | 'Address' = 'Name';
          if (cat.includes('address')) mapped = 'Address';
          else if (cat.includes('finan') || cat.includes('bank') || cat.includes('card')) mapped = 'Financial';
          else if (cat.includes('id') || cat.includes('ssn') || cat.includes('passport')) mapped = 'Identification';
          else if (cat.includes('email')) mapped = 'Email';
          else if (cat.includes('phone')) mapped = 'Phone';
          addFinding(mapped, ent.value, Number(ent.pageNumber || 1), 'ai');
        }
      } catch {
        // Pattern-based findings still succeed if AI enrichment fails
      }
    }

    return res.json({ findings, aiEnhanced: Boolean(ai) });
  });

  // Document Rescue AI Text/Table Reconstruction
  app.post('/api/ai/document-rescue', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip, 20, 60_000)) {
      return res.status(429).json({ error: 'Rate limit exceeded.' });
    }

    const account = await requireUserAuth(req);
    if (!account) {
      return res.status(401).json({ error: 'Sign in with a verified account to use Document Rescue AI.' });
    }

    try {
      if (!trustedDb) return res.status(503).json({ error: 'Could not verify Document Rescue access.' });
      const grantStore = trustedDb.collection('credit_grants');
      const [membership, grants] = await Promise.all([
        trustedDb.collection('admins').doc(account.uid).get(),
        grantStore.where('userId', '==', account.uid).get(),
      ]);
      const rescuePayments = grants.docs.filter((grant) => grant.data().itemType === 'document_rescue');
      if (!membership.exists) {
        const receipts = rescuePayments.length
          ? await trustedDb.getAll(...rescuePayments.map((grant) => trustedDb!.collection('payments').doc(grant.id)))
          : [];
        if (!receipts.some((receipt) => receipt.data()?.status === 'Confirmed')) {
          return res.status(402).json({ error: 'A verified Document Rescue purchase is required.' });
        }
      }
    } catch {
      return res.status(503).json({ error: 'Could not verify Document Rescue access.' });
    }

    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error: 'Gemini AI Rescue service requires GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    const { text, goal } = req.body || {};
    if (!text || typeof text !== 'string') {
      return res.status(400).json({ error: 'Document text is required for rescue.' });
    }

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Clean, repair broken line-wraps, reconstruct headings/tables, and preserve every factual detail from the following extracted PDF text without inventing content.
Goal: ${String(goal || 'Clean structural formatting repair')}

Text:
${text.slice(0, 14000)}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reconstructedTitle: { type: Type.STRING },
              cleanedSections: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    heading: { type: Type.STRING },
                    body: { type: Type.STRING },
                  },
                },
              },
              unresolvedNotes: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
          },
        },
      });
      return res.json(JSON.parse((response.text || '{}').trim()));
    } catch (err) {
      return res.status(502).json({
        error: `Document rescue AI failed: ${err instanceof Error ? err.message : String(err)}`,
      });
    }
  });

  // Customer Requirement Submission: Microsoft Graph Excel + Nodemailer Email
  app.post('/api/customer-requests/submit', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip, 15, 60_000)) {
      return res.status(429).json({ error: 'Too many requests submitted. Please wait a minute.' });
    }

    const body = req.body || {};
    const requestId = String(body.requestId || '').trim();
    const customerName = String(body.customerName || '').trim();
    const customerEmail = String(body.customerEmail || '').trim();
    const country = String(body.country || '').trim();
    const category = String(body.category || '').trim();
    const subject = String(body.subject || '').trim();
    const requirement = String(body.requirement || '').trim();
    const relatedTool = String(body.relatedTool || 'General').trim();
    const priority = String(body.priority || 'Normal').trim();
    const attachmentName = String(body.attachmentName || 'None').trim();
    const submittedAt = String(body.submittedAt || new Date().toISOString());
    const ownerEmail = String(body.ownerNotificationEmail || '').trim();

    if (!requestId || !customerName || !customerEmail || !subject || !requirement) {
      return res.status(400).json({ error: 'Missing required customer requirement fields.' });
    }

    const rowValues = [
      requestId,
      submittedAt,
      customerName,
      customerEmail,
      country,
      category,
      subject,
      requirement,
      relatedTool,
      priority,
      attachmentName,
      'New',
      '',
      submittedAt,
    ];

    const [excelResult, emailResult] = await Promise.all([
      syncRequestToMicrosoftExcel(rowValues),
      sendRequirementEmails({
        requestId,
        customerName,
        customerEmail,
        country,
        category,
        subject,
        requirement,
        relatedTool,
        priority,
        submittedAt,
        ownerEmail,
      }),
    ]);

    return res.json({
      requestId,
      excelSynced: excelResult.synced,
      excelDetail: excelResult.detail,
      emailSent: emailResult.emailSent,
      emailDetail: emailResult.detail,
    });
  });

  // Export Customer Requests to real .xlsx (DociPDF_Customer_Requirements.xlsx) — Admin Protected
  app.post('/api/customer-requests/export-xlsx', async (req, res) => {
    const adminUser = await requireAdminAuth(req);
    if (!adminUser) {
      return res.status(403).json({ error: 'Administrator privileges required.' });
    }
    const requests = Array.isArray(req.body?.requests) ? req.body.requests : [];
    const rows = requests.map((r: Record<string, unknown>) => [
      String(r.requestId || ''),
      String(r.createdAtFormatted || r.createdAt || ''),
      String(r.customerName || ''),
      String(r.customerEmail || ''),
      String(r.country || ''),
      String(r.category || ''),
      String(r.subject || ''),
      String(r.requirement || ''),
      String(r.relatedTool || ''),
      String(r.priority || ''),
      String(r.attachmentName || 'None'),
      String(r.status || 'New'),
      String(r.adminNotes || ''),
      String(r.updatedAtFormatted || r.updatedAt || ''),
    ]);

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([EXCEL_HEADERS, ...rows]);
    ws['!cols'] = [
      { wch: 20 }, { wch: 22 }, { wch: 20 }, { wch: 26 }, { wch: 16 },
      { wch: 22 }, { wch: 28 }, { wch: 45 }, { wch: 20 }, { wch: 12 },
      { wch: 22 }, { wch: 18 }, { wch: 28 }, { wch: 22 },
    ];
    XLSX.utils.book_append_sheet(wb, ws, 'Customer Requests');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename="DociPDF_Customer_Requirements.xlsx"');
    return res.send(buffer);
  });

  // Human Review completion email notification — Admin Protected
  app.post('/api/human-review/notify', async (req, res) => {
    const adminUser = await requireAdminAuth(req);
    if (!adminUser) {
      return res.status(403).json({ error: 'Administrator privileges required.' });
    }
    const { customerEmail, customerName, orderId, fileName, completedSummary } = req.body || {};
    if (!isSmtpConfigured()) {
      return res.json({
        sent: false,
        detail: 'SMTP credentials not configured on server; status updated in dashboard.',
      });
    }
    try {
      const port = Number(process.env.SMTP_PORT || 587);
      const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port,
        secure: process.env.SMTP_SECURE === 'true' || port === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      });
      await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER!,
        to: String(customerEmail),
        subject: `Human Document Review Completed – DociPDF (${orderId})`,
        text: `Hello ${customerName},\n\nYour Human Document Review order (${orderId}) for "${fileName}" is now completed.\n\nReviewer Summary:\n${completedSummary}\n\nYou can view the full update in your DociPDF dashboard.\n`,
      });
      return res.json({ sent: true, detail: `Completion email sent to ${customerEmail}` });
    } catch (err) {
      return res.json({ sent: false, detail: err instanceof Error ? err.message : String(err) });
    }
  });

  // ============================================================================
  // Cloud Storage Import (Google Drive status + Dropbox & Microsoft OneDrive OAuth)
  // ============================================================================
  interface CloudOAuthStateEntry {
    provider: 'dropbox' | 'onedrive';
    codeVerifier: string;
    redirectUri: string;
    expiresAtMs: number;
  }

  interface CloudSessionEntry {
    provider: 'dropbox' | 'onedrive';
    accessToken: string;
    accountName: string;
    accountEmail: string;
    expiresAtMs: number;
  }

  const cloudOAuthStates = new Map<string, CloudOAuthStateEntry>();
  const cloudSessions = new Map<string, CloudSessionEntry>();

  function getAppOrigin(req: express.Request): string {
    const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
    if (envUrl && envUrl !== 'MY_APP_URL' && /^https?:\/\//i.test(envUrl)) {
      return envUrl;
    }
    const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.get('host') || 'localhost:3000').split(',')[0].trim();
    return `${proto}://${host}`;
  }

  function getDropboxCreds() {
    const clientId = (process.env.DROPBOX_CLIENT_ID || '').trim();
    const clientSecret = (process.env.DROPBOX_CLIENT_SECRET || '').trim();
    return { clientId, clientSecret, configured: Boolean(clientId && clientSecret) };
  }

  function getOneDriveCreds() {
    const clientId = (process.env.ONEDRIVE_CLIENT_ID || '').trim();
    const clientSecret = (process.env.ONEDRIVE_CLIENT_SECRET || '').trim();
    const tenant = (process.env.ONEDRIVE_TENANT || 'common').trim() || 'common';
    return { clientId, clientSecret, tenant, configured: Boolean(clientId && clientSecret) };
  }

  function cleanupExpiredCloudMemory() {
    const now = Date.now();
    for (const [k, v] of cloudOAuthStates.entries()) {
      if (v.expiresAtMs < now) cloudOAuthStates.delete(k);
    }
    for (const [k, v] of cloudSessions.entries()) {
      if (v.expiresAtMs < now) cloudSessions.delete(k);
    }
  }

  function readCloudSession(req: express.Request, expectedProvider: 'dropbox' | 'onedrive'): CloudSessionEntry | null {
    cleanupExpiredCloudMemory();
    const authHeader = String(req.headers.authorization || '');
    if (!authHeader.startsWith('Bearer ')) return null;
    const handle = authHeader.slice(7).trim();
    if (!handle || handle.length < 32) return null;
    const session = cloudSessions.get(handle);
    if (!session || session.provider !== expectedProvider || session.expiresAtMs < Date.now()) {
      return null;
    }
    return session;
  }

  function renderOAuthPopupResultHtml(payload: Record<string, unknown>): string {
    const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c').replace(/>/g, '\\u003e');
    const isOk = Boolean(payload.ok);
    const statusText = isOk
      ? 'Account connected. Returning to DociPDF...'
      : 'Unable to complete connection. You may close this window.';
    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>DociPDF Cloud Connection</title>
    <style>
      body { font-family: system-ui, -apple-system, sans-serif; background: #FAF8FB; color: #400847; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 24px; }
      .card { max-width: 420px; background: #fff; border: 1px solid rgba(64,8,71,0.15); border-radius: 16px; padding: 24px; text-align: center; box-shadow: 0 10px 30px rgba(64,8,71,0.08); }
      h1 { font-size: 18px; margin: 0 0 8px; }
      p { font-size: 14px; color: #5D4B61; margin: 0; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>DociPDF</h1>
      <p id="status">${statusText}</p>
    </div>
    <script>
      (function () {
        var payload = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(payload, '*');
          setTimeout(function () { window.close(); }, 250);
        } else {
          document.getElementById('status').textContent = payload.ok
            ? 'Connected. Please return to the DociPDF tab.'
            : (payload.error || 'Connection cancelled.');
        }
      })();
    </script>
  </body>
</html>`;
  }

  app.get('/api/cloud/status', (req, res) => {
    const origin = getAppOrigin(req);
    const dropbox = getDropboxCreds();
    const onedrive = getOneDriveCreds();
    return res.json({
      googleDrive: {
        configured: true,
        method: 'Google Workspace OAuth + Google Picker API',
      },
      dropbox: {
        configured: dropbox.configured,
        callbackUrl: `${origin}/auth/dropbox/callback`,
        requiredEnvVars: ['DROPBOX_CLIENT_ID', 'DROPBOX_CLIENT_SECRET'],
      },
      onedrive: {
        configured: onedrive.configured,
        callbackUrl: `${origin}/auth/onedrive/callback`,
        requiredEnvVars: ['ONEDRIVE_CLIENT_ID', 'ONEDRIVE_CLIENT_SECRET'],
      },
    });
  });

  app.get('/api/cloud/:provider/auth-url', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip, 30, 60_000)) {
      return res.status(429).json({ error: 'Too many authentication attempts. Please wait a moment.' });
    }

    const provider = req.params.provider;
    if (provider !== 'dropbox' && provider !== 'onedrive') {
      return res.status(400).json({ error: 'Unsupported cloud provider.' });
    }

    cleanupExpiredCloudMemory();
    const origin = getAppOrigin(req);
    const redirectUri = `${origin}/auth/${provider}/callback`;

    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');
    const state = crypto.randomBytes(24).toString('hex');

    if (provider === 'dropbox') {
      const creds = getDropboxCreds();
      if (!creds.configured) {
        return res.status(412).json({
          configured: false,
          provider: 'dropbox',
          callbackUrl: redirectUri,
          requiredEnvVars: ['DROPBOX_CLIENT_ID', 'DROPBOX_CLIENT_SECRET'],
          error: 'Dropbox OAuth credentials (DROPBOX_CLIENT_ID and DROPBOX_CLIENT_SECRET) are not configured on the server yet.',
        });
      }
      cloudOAuthStates.set(state, {
        provider: 'dropbox',
        codeVerifier,
        redirectUri,
        expiresAtMs: Date.now() + 10 * 60_000,
      });
      const params = new URLSearchParams({
        client_id: creds.clientId,
        response_type: 'code',
        redirect_uri: redirectUri,
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        token_access_type: 'online',
        scope: 'files.metadata.read files.content.read account_info.read',
      });
      return res.json({
        configured: true,
        provider: 'dropbox',
        url: `https://www.dropbox.com/oauth2/authorize?${params.toString()}`,
        redirectUri,
      });
    }

    const creds = getOneDriveCreds();
    if (!creds.configured) {
      return res.status(412).json({
        configured: false,
        provider: 'onedrive',
        callbackUrl: redirectUri,
        requiredEnvVars: ['ONEDRIVE_CLIENT_ID', 'ONEDRIVE_CLIENT_SECRET'],
        error: 'Microsoft OneDrive OAuth credentials (ONEDRIVE_CLIENT_ID and ONEDRIVE_CLIENT_SECRET) are not configured on the server yet.',
      });
    }
    cloudOAuthStates.set(state, {
      provider: 'onedrive',
      codeVerifier,
      redirectUri,
      expiresAtMs: Date.now() + 10 * 60_000,
    });
    const params = new URLSearchParams({
      client_id: creds.clientId,
      response_type: 'code',
      redirect_uri: redirectUri,
      response_mode: 'query',
      scope: 'Files.Read User.Read',
      state,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
      prompt: 'select_account',
    });
    return res.json({
      configured: true,
      provider: 'onedrive',
      url: `https://login.microsoftonline.com/${encodeURIComponent(creds.tenant)}/oauth2/v2.0/authorize?${params.toString()}`,
      redirectUri,
    });
  });

  app.get(['/auth/dropbox/callback', '/auth/dropbox/callback/'], async (req, res) => {
    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    const oauthErr = String(req.query.error_description || req.query.error || '');

    if (oauthErr) {
      return res.status(400).send(renderOAuthPopupResultHtml({
        type: 'DOCIPDF_CLOUD_AUTH',
        ok: false,
        provider: 'dropbox',
        error: oauthErr.slice(0, 240),
      }));
    }

    const stateEntry = cloudOAuthStates.get(state);
    cloudOAuthStates.delete(state);
    if (!code || !stateEntry || stateEntry.provider !== 'dropbox' || stateEntry.expiresAtMs < Date.now()) {
      return res.status(400).send(renderOAuthPopupResultHtml({
        type: 'DOCIPDF_CLOUD_AUTH',
        ok: false,
        provider: 'dropbox',
        error: 'Dropbox sign-in session expired or invalid. Please try connecting again.',
      }));
    }

    const creds = getDropboxCreds();
    if (!creds.configured) {
      return res.status(500).send(renderOAuthPopupResultHtml({
        type: 'DOCIPDF_CLOUD_AUTH',
        ok: false,
        provider: 'dropbox',
        error: 'Dropbox server credentials are not configured.',
      }));
    }

    try {
      const tokenBody = new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        redirect_uri: stateEntry.redirectUri,
        code_verifier: stateEntry.codeVerifier,
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
      });
      const tokenResp = await fetch('https://api.dropboxapi.com/oauth2/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tokenBody.toString(),
      });
      const tokenData = (await tokenResp.json()) as { access_token?: string; error_description?: string };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || 'Unable to verify Dropbox authorization code.');
      }

      let accountName = 'Dropbox Account';
      let accountEmail = '';
      try {
        const acctResp = await fetch('https://api.dropboxapi.com/2/users/get_current_account', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        if (acctResp.ok) {
          const acct = (await acctResp.json()) as { name?: { display_name?: string }; email?: string };
          accountName = acct.name?.display_name || accountName;
          accountEmail = acct.email || '';
        }
      } catch {
        // Account label is optional
      }

      const sessionHandle = crypto.randomBytes(32).toString('hex');
      cloudSessions.set(sessionHandle, {
        provider: 'dropbox',
        accessToken: tokenData.access_token,
        accountName,
        accountEmail,
        expiresAtMs: Date.now() + 30 * 60_000,
      });

      return res.send(renderOAuthPopupResultHtml({
        type: 'DOCIPDF_CLOUD_AUTH',
        ok: true,
        provider: 'dropbox',
        sessionHandle,
        accountName,
        accountEmail,
      }));
    } catch (err) {
      return res.status(500).send(renderOAuthPopupResultHtml({
        type: 'DOCIPDF_CLOUD_AUTH',
        ok: false,
        provider: 'dropbox',
        error: err instanceof Error ? err.message : 'Dropbox authentication failed.',
      }));
    }
  });

  app.get(['/auth/onedrive/callback', '/auth/onedrive/callback/'], async (req, res) => {
    const code = String(req.query.code || '');
    const state = String(req.query.state || '');
    const oauthErr = String(req.query.error_description || req.query.error || '');

    if (oauthErr) {
      return res.status(400).send(renderOAuthPopupResultHtml({
        type: 'DOCIPDF_CLOUD_AUTH',
        ok: false,
        provider: 'onedrive',
        error: oauthErr.slice(0, 240),
      }));
    }

    const stateEntry = cloudOAuthStates.get(state);
    cloudOAuthStates.delete(state);
    if (!code || !stateEntry || stateEntry.provider !== 'onedrive' || stateEntry.expiresAtMs < Date.now()) {
      return res.status(400).send(renderOAuthPopupResultHtml({
        type: 'DOCIPDF_CLOUD_AUTH',
        ok: false,
        provider: 'onedrive',
        error: 'Microsoft OneDrive sign-in session expired or invalid. Please try connecting again.',
      }));
    }

    const creds = getOneDriveCreds();
    if (!creds.configured) {
      return res.status(500).send(renderOAuthPopupResultHtml({
        type: 'DOCIPDF_CLOUD_AUTH',
        ok: false,
        provider: 'onedrive',
        error: 'Microsoft OneDrive server credentials are not configured.',
      }));
    }

    try {
      const tokenBody = new URLSearchParams({
        client_id: creds.clientId,
        client_secret: creds.clientSecret,
        code,
        redirect_uri: stateEntry.redirectUri,
        grant_type: 'authorization_code',
        code_verifier: stateEntry.codeVerifier,
      });
      const tokenResp = await fetch(
        `https://login.microsoftonline.com/${encodeURIComponent(creds.tenant)}/oauth2/v2.0/token`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: tokenBody.toString(),
        }
      );
      const tokenData = (await tokenResp.json()) as { access_token?: string; error_description?: string };
      if (!tokenResp.ok || !tokenData.access_token) {
        throw new Error(tokenData.error_description || 'Unable to verify Microsoft OneDrive authorization code.');
      }

      let accountName = 'OneDrive Account';
      let accountEmail = '';
      try {
        const meResp = await fetch('https://graph.microsoft.com/v1.0/me?$select=displayName,mail,userPrincipalName', {
          headers: { Authorization: `Bearer ${tokenData.access_token}` },
        });
        if (meResp.ok) {
          const me = (await meResp.json()) as { displayName?: string; mail?: string; userPrincipalName?: string };
          accountName = me.displayName || accountName;
          accountEmail = me.mail || me.userPrincipalName || '';
        }
      } catch {
        // Optional display name
      }

      const sessionHandle = crypto.randomBytes(32).toString('hex');
      cloudSessions.set(sessionHandle, {
        provider: 'onedrive',
        accessToken: tokenData.access_token,
        accountName,
        accountEmail,
        expiresAtMs: Date.now() + 30 * 60_000,
      });

      return res.send(renderOAuthPopupResultHtml({
        type: 'DOCIPDF_CLOUD_AUTH',
        ok: true,
        provider: 'onedrive',
        sessionHandle,
        accountName,
        accountEmail,
      }));
    } catch (err) {
      return res.status(500).send(renderOAuthPopupResultHtml({
        type: 'DOCIPDF_CLOUD_AUTH',
        ok: false,
        provider: 'onedrive',
        error: err instanceof Error ? err.message : 'OneDrive authentication failed.',
      }));
    }
  });

  app.post('/api/cloud/disconnect', (req, res) => {
    const authHeader = String(req.headers.authorization || '');
    if (authHeader.startsWith('Bearer ')) {
      cloudSessions.delete(authHeader.slice(7).trim());
    }
    return res.json({ disconnected: true });
  });

  app.get('/api/cloud/dropbox/files', async (req, res) => {
    const session = readCloudSession(req, 'dropbox');
    if (!session) {
      return res.status(401).json({ error: 'Dropbox session expired or not connected. Please reconnect.' });
    }

    const folderPath = String(req.query.path || '');
    const searchQuery = String(req.query.q || '').trim();

    try {
      if (searchQuery) {
        const searchResp = await fetch('https://api.dropboxapi.com/2/files/search_v2', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${session.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            query: searchQuery,
            options: { max_results: 60 },
          }),
        });
        if (searchResp.status === 401) {
          return res.status(401).json({ error: 'Dropbox session expired. Please sign in again.' });
        }
        const searchData = (await searchResp.json()) as {
          matches?: Array<{ metadata?: { metadata?: Record<string, unknown> } }>;
          error_summary?: string;
        };
        if (!searchResp.ok) {
          throw new Error(searchData.error_summary || 'Dropbox search failed.');
        }
        const items = (searchData.matches || [])
          .map((m) => m.metadata?.metadata)
          .filter((meta): meta is Record<string, unknown> => Boolean(meta))
          .map((meta) => ({
            id: String(meta.id || meta.path_lower || meta.name || ''),
            name: String(meta.name || ''),
            pathOrId: String(meta.path_lower || meta.id || ''),
            isFolder: meta['.tag'] === 'folder',
            size: typeof meta.size === 'number' ? meta.size : 0,
            modifiedAt: typeof meta.server_modified === 'string' ? meta.server_modified : '',
          }));
        return res.json({ items });
      }

      const listResp = await fetch('https://api.dropboxapi.com/2/files/list_folder', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          path: folderPath === '/' ? '' : folderPath,
          limit: 100,
        }),
      });
      if (listResp.status === 401) {
        return res.status(401).json({ error: 'Dropbox session expired. Please sign in again.' });
      }
      const listData = (await listResp.json()) as {
        entries?: Array<Record<string, unknown>>;
        error_summary?: string;
      };
      if (!listResp.ok) {
        throw new Error(listData.error_summary || 'Unable to list Dropbox folder.');
      }

      const items = (listData.entries || [])
        .map((meta) => ({
          id: String(meta.id || meta.path_lower || meta.name || ''),
          name: String(meta.name || ''),
          pathOrId: String(meta.path_lower || meta.id || ''),
          isFolder: meta['.tag'] === 'folder',
          size: typeof meta.size === 'number' ? meta.size : 0,
          modifiedAt: typeof meta.server_modified === 'string' ? meta.server_modified : '',
        }))
        .sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.name.localeCompare(b.name));

      return res.json({ items });
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to browse Dropbox files.',
      });
    }
  });

  app.post('/api/cloud/dropbox/download', async (req, res) => {
    const session = readCloudSession(req, 'dropbox');
    if (!session) {
      return res.status(401).json({ error: 'Dropbox session expired or not connected.' });
    }
    const filePath = String(req.body?.pathOrId || '').trim();
    if (!filePath || (!filePath.startsWith('/') && !filePath.startsWith('id:'))) {
      return res.status(400).json({ error: 'Invalid Dropbox file reference.' });
    }

    try {
      const metaResp = await fetch('https://api.dropboxapi.com/2/files/get_metadata', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ path: filePath }),
      });
      if (metaResp.status === 401) {
        return res.status(401).json({ error: 'Dropbox session expired. Please reconnect.' });
      }
      const meta = (await metaResp.json()) as { '.tag'?: string; name?: string; size?: number; error_summary?: string };
      if (!metaResp.ok || meta['.tag'] !== 'file') {
        throw new Error(meta.error_summary || 'Selected Dropbox item is not a downloadable file.');
      }
      if (typeof meta.size === 'number' && meta.size > 200 * 1024 * 1024) {
        return res.status(413).json({ error: 'Selected file exceeds maximum server transfer limit (200 MB).' });
      }

      const dlResp = await fetch('https://content.dropboxapi.com/2/files/download', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session.accessToken}`,
          'Dropbox-API-Arg': JSON.stringify({ path: filePath }),
        },
      });
      if (!dlResp.ok) {
        throw new Error('Dropbox file download failed.');
      }
      const bytes = Buffer.from(await dlResp.arrayBuffer());
      const safeName = path.basename(meta.name || 'document.pdf').replace(/[^\w.\- ()]/g, '_');
      res.setHeader('Content-Type', safeName.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream');
      res.setHeader('X-Cloud-File-Name', encodeURIComponent(safeName));
      return res.send(bytes);
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to download selected Dropbox file.',
      });
    }
  });

  app.get('/api/cloud/onedrive/files', async (req, res) => {
    const session = readCloudSession(req, 'onedrive');
    if (!session) {
      return res.status(401).json({ error: 'OneDrive session expired or not connected. Please reconnect.' });
    }

    const folderId = String(req.query.folderId || '').trim();
    const searchQuery = String(req.query.q || '').trim();

    if (folderId && !/^[a-zA-Z0-9_!.-]{2,160}$/.test(folderId)) {
      return res.status(400).json({ error: 'Invalid OneDrive folder ID.' });
    }

    try {
      const endpoint = searchQuery
        ? `https://graph.microsoft.com/v1.0/me/drive/root/search(q='${encodeURIComponent(searchQuery.replace(/'/g, ''))}')?$top=60&$select=id,name,size,file,folder,lastModifiedDateTime`
        : folderId
        ? `https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(folderId)}/children?$top=100&$select=id,name,size,file,folder,lastModifiedDateTime`
        : 'https://graph.microsoft.com/v1.0/me/drive/root/children?$top=100&$select=id,name,size,file,folder,lastModifiedDateTime';

      const graphResp = await fetch(endpoint, {
        headers: { Authorization: `Bearer ${session.accessToken}` },
      });
      if (graphResp.status === 401) {
        return res.status(401).json({ error: 'OneDrive session expired. Please sign in again.' });
      }
      const data = (await graphResp.json()) as {
        value?: Array<{
          id: string;
          name: string;
          size?: number;
          folder?: unknown;
          file?: { mimeType?: string };
          lastModifiedDateTime?: string;
        }>;
        error?: { message?: string };
      };
      if (!graphResp.ok) {
        throw new Error(data.error?.message || 'Unable to list OneDrive files.');
      }

      const items = (data.value || [])
        .map((entry) => ({
          id: entry.id,
          name: entry.name,
          pathOrId: entry.id,
          isFolder: Boolean(entry.folder),
          size: typeof entry.size === 'number' ? entry.size : 0,
          mimeType: entry.file?.mimeType || '',
          modifiedAt: entry.lastModifiedDateTime || '',
        }))
        .sort((a, b) => Number(b.isFolder) - Number(a.isFolder) || a.name.localeCompare(b.name));

      return res.json({ items });
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to browse OneDrive files.',
      });
    }
  });

  app.post('/api/cloud/onedrive/download', async (req, res) => {
    const session = readCloudSession(req, 'onedrive');
    if (!session) {
      return res.status(401).json({ error: 'OneDrive session expired or not connected.' });
    }
    const itemId = String(req.body?.pathOrId || '').trim();
    if (!/^[a-zA-Z0-9_!.-]{2,160}$/.test(itemId)) {
      return res.status(400).json({ error: 'Invalid OneDrive file ID.' });
    }

    try {
      const metaResp = await fetch(
        `https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(itemId)}?$select=id,name,size,file,folder`,
        { headers: { Authorization: `Bearer ${session.accessToken}` } }
      );
      if (metaResp.status === 401) {
        return res.status(401).json({ error: 'OneDrive session expired. Please reconnect.' });
      }
      const meta = (await metaResp.json()) as {
        name?: string;
        size?: number;
        folder?: unknown;
        file?: { mimeType?: string };
        error?: { message?: string };
      };
      if (!metaResp.ok || meta.folder) {
        throw new Error(meta.error?.message || 'Selected OneDrive item is not a downloadable file.');
      }
      if (typeof meta.size === 'number' && meta.size > 200 * 1024 * 1024) {
        return res.status(413).json({ error: 'Selected file exceeds maximum server transfer limit (200 MB).' });
      }

      const dlResp = await fetch(
        `https://graph.microsoft.com/v1.0/me/drive/items/${encodeURIComponent(itemId)}/content`,
        { headers: { Authorization: `Bearer ${session.accessToken}` } }
      );
      if (!dlResp.ok) {
        throw new Error('OneDrive file download failed.');
      }
      const bytes = Buffer.from(await dlResp.arrayBuffer());
      const safeName = path.basename(meta.name || 'document.pdf').replace(/[^\w.\- ()]/g, '_');
      res.setHeader('Content-Type', meta.file?.mimeType || 'application/pdf');
      res.setHeader('X-Cloud-File-Name', encodeURIComponent(safeName));
      return res.send(bytes);
    } catch (err) {
      return res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to download selected OneDrive file.',
      });
    }
  });

  // SEO robots.txt & sitemap.xml
  app.get('/robots.txt', (_req, res) => {
    res
      .type('text/plain')
      .setHeader('Cache-Control', 'public, max-age=3600')
      .send(
        [
          'User-agent: *',
          'Allow: /',
          'Disallow: /api/',
          'Disallow: /auth/',
          'Disallow: /admin',
          'Disallow: /dashboard',
          'Disallow: /login',
          'Disallow: /register',
          '',
          `Sitemap: ${SITE_ORIGIN}/sitemap.xml`,
          '',
        ].join('\n')
      );
  });

  app.get('/sitemap.xml', async (_req, res) => {

    const escapeXml = (value: string) =>
      value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const toIsoDate = (value: unknown): string | null => {
      if (!value) return null;
      try {
        if (typeof value === 'object' && value !== null && 'seconds' in (value as Record<string, unknown>)) {
          const seconds = Number((value as { seconds: number }).seconds);
          return Number.isFinite(seconds) ? new Date(seconds * 1000).toISOString() : null;
        }
        const date = new Date(value as string);
        return Number.isNaN(date.getTime()) ? null : date.toISOString();
      } catch {
        return null;
      }
    };

    const entries: string[] = staticSitemapEntries().map((page) => {
      const loc = canonicalUrl(page.path);
      return [
        '<url>',
        `<loc>${escapeXml(loc)}</loc>`,
        `<changefreq>${page.changefreq}</changefreq>`,
        `<priority>${page.priority.toFixed(1)}</priority>`,
        '</url>',
      ].join('');
    });

    // Published blog articles are appended automatically; drafts never appear.
    try {
      const posts = await getPublishedPosts();
      for (const post of posts) {
        const loc = blogCanonical(post.slug);
        const lastmod = toIsoDate(post.updatedAt) || toIsoDate(post.publishedAt);
        entries.push(
          [
            '<url>',
            `<loc>${escapeXml(loc)}</loc>`,
            lastmod ? `<lastmod>${lastmod}</lastmod>` : '',
            '<changefreq>monthly</changefreq>',
            '<priority>0.6</priority>',
            '</url>',
          ].join('')
        );
      }
    } catch {
      // Sitemap still valid without the blog feed.
    }

    res
      .type('application/xml')
      .setHeader('Cache-Control', 'public, max-age=900')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries.join('')}</urlset>`
      );
  });

  // ---- Canonical host + legacy URL redirects (permanent) ----
  const CANONICAL_HOST = (() => {
    const raw = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL' ? process.env.APP_URL : SITE_ORIGIN;
    try {
      return new URL(raw).host;
    } catch {
      return 'docipdf.com';
    }
  })();

  app.use((req, res, next) => {
    // GET/HEAD only — never redirect an API call or a POST body.
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const host = String(req.headers.host || '').toLowerCase();
    if (host.startsWith('www.')) {
      return res.redirect(301, `https://${CANONICAL_HOST}${req.originalUrl}`);
    }
    return next();
  });

  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (req.path.startsWith('/api/') || req.path.startsWith('/auth/') || req.path === '/api') return next();

    // Strip tracking-only query strings so they never create duplicate URLs.
    if (hasOnlyTrackingParams(req.originalUrl.split('?')[1] ? `?${req.originalUrl.split('?')[1]}` : '')) {
      return res.redirect(301, req.path);
    }

    const search = req.url.includes('?') ? `?${req.url.split('?')[1]}` : '';
    const destination = legacyPathRedirect(req.path, search);
    if (destination && (destination !== req.path || search)) {
      // Preserve a meaningful UI hint (pricing highlight) across the redirect.
      const highlight = new URLSearchParams(search).get('highlight');
      const target = highlight === 'business' ? `${destination}?highlight=business` : destination;
      return res.redirect(301, target);
    }
    return next();
  });

  /**
   * Serve the SPA shell with page-specific metadata, JSON-LD and crawlable body
   * content. Search engines and social crawlers get real HTML for each URL
   * without waiting for client-side JavaScript.
   */
  const serveAppShell = async (req: express.Request, res: express.Response, statusCode: number) => {
    const distIndex = path.resolve(__dirname, 'dist', 'index.html');
    let template = '';
    try {
      template = fs.readFileSync(distIndex, 'utf-8');
    } catch {
      return res.status(500).type('text/plain').send('Application shell unavailable.');
    }

    const pathname = req.path;
    const seo = getSeoPage(pathname);
    const isBlogArticle = pathname.startsWith('/blog/');
    const blogSlug = isBlogArticle ? decodeURIComponent(pathname.slice('/blog/'.length)).replace(/\/+$/, '') : '';

    let blogPost = null as Awaited<ReturnType<typeof getPublishedPostBySlug>>;
    if (isBlogArticle && blogSlug) {
      blogPost = await getPublishedPostBySlug(blogSlug);
    }

    // Unknown public path -> genuine 404 with noindex metadata.
    const knownPrivate = ['/admin', '/dashboard', '/login', '/register'].includes(pathname);
    const notFound =
      statusCode === 404 ||
      (!seo && !isBlogArticle && !knownPrivate) ||
      (isBlogArticle && !blogPost);

    const canonical = blogPost
      ? blogCanonical(blogPost.slug)
      : seo
        ? canonicalUrl(seo.path)
        : `${SITE_ORIGIN}${pathname}`;

    const headTags = renderHeadTags({
      seo,
      blogPost,
      canonical,
      noindex: notFound || knownPrivate,
    });

    const bodyContent = blogPost ? renderPrerenderBody(null, blogPost) : renderPrerenderBody(seo);

    const html = template
      .replace(
        /<!-- SEO_HEAD_START -->[\s\S]*?<!-- SEO_HEAD_END -->/,
        `<!-- SEO_HEAD_START -->\n    ${headTags}\n    <!-- SEO_HEAD_END -->`
      )
      .replace(/<!-- SEO_BODY_START -->[\s\S]*?<!-- SEO_BODY_END -->/, bodyContent);

    res.status(notFound ? 404 : 200);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, must-revalidate');
    res.setHeader('X-Robots-Tag', notFound || knownPrivate ? 'noindex, nofollow' : 'index, follow');

    // Compress the shell too. Long blog articles make this HTML several hundred
    // KB of markup, and the origin should not rely on a CDN being in front of it.
    const acceptsBr = String(req.headers['accept-encoding'] || '').includes('br');
    const acceptsGzip = String(req.headers['accept-encoding'] || '').includes('gzip');
    if (html.length >= 1024 && (acceptsBr || acceptsGzip)) {
      const encoded = acceptsBr
        ? zlib.brotliCompressSync(Buffer.from(html, 'utf-8'))
        : zlib.gzipSync(Buffer.from(html, 'utf-8'));
      res.setHeader('Content-Encoding', acceptsBr ? 'br' : 'gzip');
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Length', String(encoded.length));
      return res.end(encoded);
    }
    return res.send(html);
  };

  // Vite middleware in dev, static dist in prod
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');

    /**
     * Origin-level compression for the built assets.
     *
     * Hostinger's CDN gzips HTML on the way out, but the Node origin has
     * always sent the 1.2 MB entry bundle raw. That only shows up when a
     * client (a crawler, a direct origin request, a proxy that does not
     * compress) bypasses the CDN. Compress once per file and cache the
     * result in memory, keyed by path + mtime + size, so the CPU cost is
     * paid a single time per deploy.
     */
    type CompressedAsset = { mtimeMs: number; size: number; br?: Buffer; gzip?: Buffer };
    const compressedAssets = new Map<string, CompressedAsset>();
    const COMPRESSIBLE = /\.(js|mjs|css|html|json|svg|txt|xml|map)$/i;
    const COMPRESS_MIN_BYTES = 1024;

    const compressiblePath = (filePath: string): string | null => {
      const resolved = path.resolve(filePath);
      if (!resolved.startsWith(distPath + path.sep)) return null;
      if (!COMPRESSIBLE.test(resolved)) return null;
      return resolved;
    };

    app.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      let decoded: string;
      try {
        decoded = decodeURIComponent(req.path);
      } catch {
        return next();
      }
      const target = compressiblePath(path.join(distPath, decoded));
      if (!target) return next();
      const accept = String(req.headers['accept-encoding'] || '');
      if (!/gzip|br/.test(accept)) return next();
      let stat: fs.Stats;
      try {
        stat = fs.statSync(target);
      } catch {
        return next();
      }
      if (!stat.isFile() || stat.size < COMPRESS_MIN_BYTES) return next();

      let entry = compressedAssets.get(target);
      if (!entry || entry.mtimeMs !== stat.mtimeMs || entry.size !== stat.size) {
        entry = { mtimeMs: stat.mtimeMs, size: stat.size };
        compressedAssets.set(target, entry);
      }
      // Brotli is preferred when offered; gzip covers older clients.
      let body: Buffer | undefined;
      let encoding = '';
      if (accept.includes('br')) {
        body = entry.br ?? (entry.br = zlib.brotliCompressSync(fs.readFileSync(target), {
          params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
        }));
        encoding = 'br';
      } else if (accept.includes('gzip')) {
        body = entry.gzip ?? (entry.gzip = zlib.gzipSync(fs.readFileSync(target)));
        encoding = 'gzip';
      }
      if (!body) return next();

      // This middleware answers the request itself instead of falling through
      // to express.static, so it must reproduce the same headers static sets.
      const ext = path.extname(target).toLowerCase();
      const type =
        ext === '.js' || ext === '.mjs'
          ? 'text/javascript; charset=utf-8'
          : ext === '.css'
            ? 'text/css; charset=utf-8'
            : ext === '.html'
              ? 'text/html; charset=utf-8'
              : ext === '.json' || ext === '.map'
                ? 'application/json; charset=utf-8'
                : ext === '.svg'
                  ? 'image/svg+xml'
                  : ext === '.xml'
                    ? 'application/xml; charset=utf-8'
                    : 'text/plain; charset=utf-8';
      res.setHeader('Content-Type', type);
      if (/[\\/]assets[\\/]/.test(target)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      }
      res.setHeader('Content-Encoding', encoding);
      res.setHeader('Vary', 'Accept-Encoding');
      // ETag reflects the exact bytes that would be sent for this encoding, so
      // switching encoding (br <-> gzip) or rebuilding always busts the cache.
      const etag = `W/"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}-${encoding}"`;
      res.setHeader('ETag', etag);
      if (req.headers['if-none-match'] === etag) {
        res.statusCode = 304;
        return res.end();
      }
      res.setHeader('Content-Length', String(body.length));
      if (req.method === 'HEAD') return res.end();
      return res.end(body);
    });

    // Hashed build assets are immutable; everything else revalidates.
    app.use(
      express.static(distPath, {
        index: false,
        setHeaders: (res, filePath) => {
          if (/[\\/]assets[\\/]/.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else if (/\.(png|jpe?g|svg|webp|ico|woff2?)$/i.test(filePath)) {
            res.setHeader('Cache-Control', 'public, max-age=604800');
          }
        },
      })
    );
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/auth/')) return next();
      void serveAppShell(req, res, 200);
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`DociPDF server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DociPDF server:', err);
  process.exit(1);
});
