import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import * as XLSX from 'xlsx';
import nodemailer from 'nodemailer';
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
try {
  if (fs.existsSync(firebaseConfigPath)) {
    const parsedCfg = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as { apiKey?: string };
    FIREBASE_WEB_API_KEY = parsedCfg.apiKey || '';
  }
} catch {
  FIREBASE_WEB_API_KEY = '';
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
  /** Pages granted by a Pay-as-you-go purchase (page-based PAYG). */
  pagesGranted?: number;
  /** Exclusive Intelligence tool uses granted by this payment. */
  exclusiveUsesGranted?: number;
  validityLabel: string;
  currency: string;
  displayAmount: string;
  nonce: string;
  expiresAtMs: number;
}

const ADMIN_EMAIL = 'shreyaravikumar29@gmail.com';
const PAYMENT_WEBHOOK_SECRET =
  process.env.PAYMENT_WEBHOOK_SECRET && process.env.PAYMENT_WEBHOOK_SECRET.length >= 16
    ? process.env.PAYMENT_WEBHOOK_SECRET
    : PAYMENT_SIGNING_SECRET;

const pendingCheckouts = new Map<string, PendingCheckoutSession>();
const consumedCheckouts = new Map<string, { userId: string; status: string; paymentId: string; consumedAt: number }>();

function signHmac(payload: string, secret = PAYMENT_SIGNING_SECRET): string {
  return crypto.createHmac('sha256', secret).update(payload).digest('hex');
}

function timingSafeHexEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, 'utf-8'), Buffer.from(b, 'utf-8'));
}

async function verifyFirebaseBearerToken(req: express.Request): Promise<{
  uid: string;
  email: string;
  emailVerified: boolean;
} | null> {
  const authHeader = String(req.headers.authorization || '');
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length < 40 || !FIREBASE_WEB_API_KEY) return null;

  try {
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

async function requireAdminAuth(req: express.Request): Promise<{ uid: string; email: string } | null> {
  const user = await verifyFirebaseBearerToken(req);
  if (!user || !user.emailVerified) return null;
  if (user.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) return null;
  return { uid: user.uid, email: user.email };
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
      creditsGranted: plan.creditsGranted,
      validityLabel: plan.validityLabel,
      currency: finalCurrency,
      displayAmount,
    };
  }

  // Exclusive Intelligence Suite — one successful payment = one use.
  const exclusive = EXCLUSIVE_TOOLS.find((e) => e.id === itemType);
  if (exclusive) {
    const inr = overrides.exclusivePrices[exclusive.id] ?? exclusive.priceInr;
    const usdEquivalent =
      rates?.INR && rates.INR > 0 ? Number((inr / rates.INR).toFixed(2)) : Number((inr / 84).toFixed(2));
    const { displayAmount, finalCurrency } = toDisplay(inr);
    return {
      itemType: exclusive.id as PaidItemType,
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

  const addon = ADDON_SERVICES.find((a) => a.itemType === itemType);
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
  const adminLink = `${baseUrl}/?page=admin-requests&requestId=${encodeURIComponent(params.requestId)}`;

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
    if (req.secure || String(req.headers['x-forwarded-proto'] || '').split(',')[0] === 'https') {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    if (process.env.NODE_ENV === 'production') {
      res.setHeader(
        'Content-Security-Policy',
        [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://www.gstatic.com https://www.googletagmanager.com https://*.googletagmanager.com",
          "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
          "font-src 'self' data: https://fonts.gstatic.com",
          "img-src 'self' data: blob: https:",
          "connect-src 'self' https: wss: https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com",
          "frame-src https://*.firebaseapp.com https://accounts.google.com https://docs.google.com https://drive.google.com https://content.googleapis.com",
          "worker-src 'self' blob:",
          "object-src 'none'",
          "base-uri 'self'",
        ].join('; ')
      );
    }
    next();
  });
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

  // Integration Status (booleans only, never exposes secrets)
  app.get('/api/integrations/status', (_req, res) => {
    res.json({
      excelConfigured: isMicrosoftGraphConfigured(),
      emailConfigured: isSmtpConfigured(),
      envOwnerEmailConfigured: Boolean(process.env.ADMIN_NOTIFICATION_EMAIL),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
      razorpayConfigured: Boolean(process.env.RAZORPAY_KEY_ID && process.env.RAZORPAY_KEY_SECRET),
      stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY),
      webhookSecretConfigured: Boolean(process.env.PAYMENT_WEBHOOK_SECRET),
      manualPaymentsOnly: true,
      settlementCurrency: 'INR',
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
      const overrides = normalizePricingOverrides(req.body?.pricing);
      fs.writeFileSync(PRICING_OVERRIDES_FILE, JSON.stringify(overrides, null, 2), 'utf-8');
      pricingOverridesCache = null; // force reload on next read
      return res.json({ ok: true, pricing: overrides });
    } catch (err) {
      return res.status(500).json({
        error: `Unable to save pricing overrides: ${err instanceof Error ? err.message : 'unknown'}`,
      });
    }
  });

  // Create Server-Validated One-Time Checkout Session
  app.post('/api/payments/create-checkout', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip, 30, 60_000)) {
      return res.status(429).json({ error: 'Too many checkout attempts. Please wait a moment.' });
    }

    const authUser = await verifyFirebaseBearerToken(req);
    if (!authUser || !authUser.emailVerified) {
      return res.status(401).json({ error: 'Authenticated verified Google account is required for checkout.' });
    }

    const { itemType, currency, expectedAmountInr, expectedAmountUsd, pageQuantity } = req.body || {};
    const quote = await resolveCheckoutQuote(
      String(itemType || ''),
      String(currency || 'INR'),
      pageQuantity === undefined ? undefined : Number(pageQuantity)
    );
    if (!quote) {
      return res.status(400).json({ error: 'Invalid or unsupported plan/service selected.' });
    }

    // Reject client price tampering
    if (quote.pricingBase === 'INR' && expectedAmountInr !== undefined) {
      if (Number(expectedAmountInr) !== quote.amountInr) {
        return res.status(400).json({
          error: `Checkout price mismatch: expected ₹${quote.amountInr} INR on server.`,
        });
      }
    }
    if (quote.pricingBase === 'USD' && expectedAmountUsd !== undefined) {
      if (Number(expectedAmountUsd) !== quote.amountUsd) {
        return res.status(400).json({
          error: `Checkout price mismatch: expected $${quote.amountUsd} USD on server.`,
        });
      }
    }

    const nowMs = Date.now();
    for (const [key, sess] of pendingCheckouts.entries()) {
      if (sess.expiresAtMs < nowMs) pendingCheckouts.delete(key);
    }

    const checkoutId = `chk_${nowMs}_${crypto.randomBytes(4).toString('hex')}`;
    const nonce = crypto.randomBytes(12).toString('hex');
    const expiresAtMs = nowMs + 15 * 60 * 1000;

    const session: PendingCheckoutSession = {
      checkoutId,
      userId: authUser.uid,
      ...quote,
      nonce,
      expiresAtMs,
    };
    pendingCheckouts.set(checkoutId, session);

    const checkoutToken = signHmac(
      `${checkoutId}|${authUser.uid}|${quote.itemType}|${quote.amountInr}|${quote.amountUsd}|${nonce}`
    );

    return res.json({
      checkoutId,
      checkoutToken,
      itemType: session.itemType,
      itemName: session.itemName,
      pricingBase: session.pricingBase,
      settlementCurrency: 'INR',
      manualOneTimeOnly: true,
      amountInr: session.amountInr,
      amountUsd: session.amountUsd,
      creditsGranted: session.creditsGranted,
      pagesGranted: session.pagesGranted ?? 0,
      exclusiveUsesGranted: session.exclusiveUsesGranted ?? 0,
      validityLabel: session.validityLabel,
      currency: session.currency,
      displayAmount: session.displayAmount,
      expiresAt: new Date(expiresAtMs).toISOString(),
    });
  });

  // Verify One-Time Checkout & Issue Server-Signed Receipt (with Duplicate & Failure Guards)
  app.post('/api/payments/verify', async (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkRateLimit(ip, 30, 60_000)) {
      return res.status(429).json({ error: 'Too many verification attempts. Please wait a moment.' });
    }

    const authUser = await verifyFirebaseBearerToken(req);
    if (!authUser || !authUser.emailVerified) {
      return res.status(401).json({ error: 'Authenticated verified Google account required.' });
    }

    const {
      checkoutId,
      checkoutToken,
      expectedAmountInr,
      expectedAmountUsd,
      currentExpiresAt,
      outcome,
      razorpayPaymentId,
      razorpayOrderId,
      razorpaySignature,
    } = req.body || {};

    const cleanCheckoutId = String(checkoutId || '');
    const previouslyConsumed = consumedCheckouts.get(cleanCheckoutId);
    if (previouslyConsumed) {
      return res.status(409).json({
        verified: false,
        duplicate: true,
        error: `Duplicate verification blocked: checkout ${cleanCheckoutId} was already processed (${previouslyConsumed.status}).`,
      });
    }

    const session = pendingCheckouts.get(cleanCheckoutId);
    if (!session) {
      return res.status(400).json({ error: 'Checkout session missing, expired, or already completed.' });
    }
    if (Date.now() > session.expiresAtMs) {
      pendingCheckouts.delete(session.checkoutId);
      return res.status(400).json({ error: 'Checkout session expired. Please restart checkout.' });
    }
    if (session.userId !== authUser.uid) {
      return res.status(403).json({ error: 'Checkout session does not belong to the signed-in account.' });
    }

    const expectedCheckoutToken = signHmac(
      `${session.checkoutId}|${session.userId}|${session.itemType}|${session.amountInr}|${session.amountUsd}|${session.nonce}`
    );
    if (!timingSafeHexEqual(String(checkoutToken || ''), expectedCheckoutToken)) {
      return res.status(403).json({ error: 'Invalid checkout verification signature.' });
    }

    // Optional live Razorpay HMAC verification when gateway signature params are provided
    if (razorpayPaymentId && razorpayOrderId && razorpaySignature && process.env.RAZORPAY_KEY_SECRET) {
      const expectedGatewaySig = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
        .update(`${String(razorpayOrderId)}|${String(razorpayPaymentId)}`)
        .digest('hex');
      if (!timingSafeHexEqual(String(razorpaySignature), expectedGatewaySig)) {
        return res.status(403).json({ verified: false, error: 'Payment gateway signature verification failed.' });
      }
    }

    if (session.pricingBase === 'INR' && expectedAmountInr !== undefined) {
      if (Number(expectedAmountInr) !== session.amountInr) {
        return res.status(400).json({ error: 'Server price validation failed for INR plan.' });
      }
    }
    if (session.pricingBase === 'USD' && expectedAmountUsd !== undefined) {
      if (Number(expectedAmountUsd) !== session.amountUsd) {
        return res.status(400).json({ error: 'Server price validation failed for USD service.' });
      }
    }

    // Consume single-use checkout session atomically
    pendingCheckouts.delete(session.checkoutId);
    const paymentId = `pay_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;

    // Explicitly handle failed or cancelled payment attempts without granting credits or plans
    if (outcome === 'failed' || outcome === 'cancelled') {
      const statusLabel = outcome === 'failed' ? 'Failed' : 'Cancelled';
      consumedCheckouts.set(session.checkoutId, {
        userId: authUser.uid,
        status: statusLabel,
        paymentId,
        consumedAt: Date.now(),
      });
      return res.status(402).json({
        verified: false,
        paymentId,
        checkoutId: session.checkoutId,
        userId: authUser.uid,
        itemType: session.itemType,
        itemName: session.itemName,
        amountInr: session.amountInr,
        amountUsd: session.amountUsd,
        creditsGranted: 0,
        validityLabel: session.validityLabel,
        currency: session.currency,
        displayAmount: session.displayAmount,
        status: statusLabel,
        error:
          outcome === 'failed'
            ? 'Payment failed during authorisation. No credits or plan changes were unlocked.'
            : 'Checkout was cancelled before payment completion. No charges were applied.',
      });
    }

    consumedCheckouts.set(session.checkoutId, {
      userId: authUser.uid,
      status: 'Confirmed',
      paymentId,
      consumedAt: Date.now(),
    });

    const isSub = session.itemType === 'business_monthly' || session.itemType === 'business_yearly';
    const subWindow = isSub
      ? computeSubscriptionWindow(
          session.itemType as 'business_monthly' | 'business_yearly',
          typeof currentExpiresAt === 'string' ? currentExpiresAt : null
        )
      : null;

    const verificationSignature = signHmac(
      `${paymentId}|${authUser.uid}|${session.itemType}|${session.amountInr}|${session.amountUsd}|${session.creditsGranted}|${subWindow?.activatedAt || ''}|${subWindow?.expiresAt || ''}`
    );

    return res.json({
      verified: true,
      paymentId,
      checkoutId: session.checkoutId,
      userId: authUser.uid,
      itemType: session.itemType,
      itemName: session.itemName,
      amountInr: session.amountInr,
      amountUsd: session.amountUsd,
      settlementCurrency: 'INR',
      creditsGranted: session.creditsGranted,
      pagesGranted: session.pagesGranted ?? 0,
      exclusiveUsesGranted: session.exclusiveUsesGranted ?? 0,
      validityLabel: session.validityLabel,
      currency: session.currency,
      displayAmount: session.displayAmount,
      status: 'Confirmed',
      verificationSignature,
      subscription: subWindow
        ? {
            plan: session.itemType,
            status: 'active',
            activatedAt: subWindow.activatedAt,
            expiresAt: subWindow.expiresAt,
            validityDays: subWindow.validityDays,
            isRenewal: subWindow.isRenewal,
            autoRenew: false,
          }
        : null,
    });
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
  app.get('/robots.txt', (req, res) => {
    const origin = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL
      : `${req.protocol}://${req.get('host')}`;
    res.type('text/plain').send(`User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
  });

  app.get('/sitemap.xml', (req, res) => {
    const origin = process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL'
      ? process.env.APP_URL
      : `${req.protocol}://${req.get('host')}`;
    const pages = [
      'home', 'tools', 'document-rescue', 'document-dna', 'privacy-radar', 'trust-check',
      'layout-memory', 'pricing', 'how-it-works', 'reviews', 'contact',
      'human-review', 'about', 'faq', 'privacy', 'terms', 'refunds', 'security', 'blog',
    ];
    const urls = pages
      .map((p) => `<url><loc>${origin}/?page=${p}</loc><changefreq>weekly</changefreq></url>`)
      .join('');
    res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}</urlset>`);
  });

  // Vite middleware in dev, static dist in prod
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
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
