import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Globe, ShieldCheck, Sparkles, CheckCircle2, CalendarClock, Coins, AlertCircle, XCircle, MoveHorizontal } from 'lucide-react';
import { collection, doc, increment, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { isPermissionDenied, toUserFacingError } from '../utils/userFacingError';
import { useApp } from '../context/AppContext';
import { EntitlementNotice } from '../components/EntitlementNotice';
import { PricingHeroMotion, StaggerItem, StaggerList } from '../components/PageMotion';
import { UnifiedSelect, toOptions } from '../components/UnifiedSelect';
import {
  ADDON_SERVICES,
  CREDIT_LEVELS,
  CREDIT_LEVEL_ORDER,
  CORE_PLANS,
  EXCLUSIVE_TOOLS,
  MONTHLY_UPGRADE_MESSAGE,
  PAGE_PRICE_INR,
  PAYG_MAX_PAGES,
  PAYG_MIN_PAGES,
  PAYG_REFERENCE_PAGES,
  RESTRICTED_TOOL_GROUPS,
  clampPageQuantity,
  formatInrNumber,
  getYearlyPromotionalOffer,
  isBusinessPlan,
  quotePages,
  type PaidItemType,
} from '../data/pricingCatalog';
import type { CurrencyCode, PageRoute, PricingOverrides } from '../types';

interface CheckoutQuote {
  pricingBase: 'INR' | 'USD';
  itemType: PaidItemType;
  itemName: string;
  amountInr: number;
  amountUsd: number;
  creditsGranted: number;
  /** Pages requested for a Pay-as-you-go purchase. */
  pageQuantity?: number;
  validityLabel: string;
  currency: string;
  displayAmount: string;
  checkoutId?: string;
  checkoutToken?: string;
  expiresAt?: string;
}

export const PricingPage: React.FC = () => {
  const {
    user,
    userProfile,
    refreshUserProfile,
    signInWithGoogle,
    navigate,
    pricingHighlight,
    clearPricingHighlight,
    currency,
    setCurrency,
    exchangeState,
    formatInrPrice,
    platformConfig,
    isAdmin,
    t,
    notify,
  } = useApp();
  const plansSectionRef = useRef<HTMLElement | null>(null);

  const [pendingCheckout, setPendingCheckout] = useState<CheckoutQuote | null>(null);
  const [initializingCheckout, setInitializingCheckout] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [yearlyOffer, setYearlyOffer] = useState(() => getYearlyPromotionalOffer());
  // Admin-managed price overrides (server-authoritative).
  const [priceOverrides, setPriceOverrides] = useState<PricingOverrides | null>(null);
  // Pay-as-you-go is page based: Total = pages × ₹9.90.
  const [pageQuantity, setPageQuantity] = useState<number>(PAYG_REFERENCE_PAGES);
  const paygPerPage = priceOverrides?.paygPagePrice ?? PAGE_PRICE_INR;
  // Admin-configurable Pay-as-you-go purchase window (spec §: the operator can
  // change the minimum / maximum page quantity per purchase).
  const paygMinPages = Math.max(1, Math.floor(priceOverrides?.paygMinPages ?? PAYG_MIN_PAGES));
  const paygMaxPages = Math.max(
    paygMinPages,
    Math.floor(priceOverrides?.paygMaxPages ?? PAYG_MAX_PAGES)
  );
  const clampedPageQuantity = clampPageQuantity(pageQuantity, paygMinPages, paygMaxPages);
  const pageQuote = quotePages(clampedPageQuantity, paygPerPage);

  // Re-clamp the selector as soon as the admin's window arrives from the server.
  useEffect(() => {
    setPageQuantity((q) => clampPageQuantity(q, paygMinPages, paygMaxPages));
  }, [paygMinPages, paygMaxPages]);

  // Preset shortcuts that are legal inside the current admin window.
  const paygPresets = [10, 25, 50, 100, 500].filter(
    (n) => n >= paygMinPages && n <= paygMaxPages
  );

  useEffect(() => {
    let active = true;
    fetch('/api/pricing')
      .then((r) => r.json())
      .then((data) => {
        if (active && data?.yearlyOffer) {
          setYearlyOffer(data.yearlyOffer);
        }
        if (active && data?.pricing) {
          setPriceOverrides(data.pricing as PricingOverrides);
        }
      })
      .catch(() => {
        // Fallback to identical client-side catalog calculation
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (pricingHighlight !== 'business') return;
    const timer = window.setTimeout(() => {
      plansSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 140);
    return () => window.clearTimeout(timer);
  }, [pricingHighlight]);

  const initiateCheckout = async (quote: CheckoutQuote) => {
    setCheckoutError(null);
    if (!user) {
      setPendingCheckout(quote);
      return;
    }

    setInitializingCheckout(true);
    setPendingCheckout(quote);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/payments/create-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          itemType: quote.itemType,
          currency,
          expectedAmountInr: quote.amountInr,
          ...(quote.itemType === 'pay_as_you_go' && quote.pageQuantity !== undefined
            ? { pageQuantity: quote.pageQuantity }
            : {}),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || 'Unable to initialize checkout.');
      }
      setPendingCheckout({
        pricingBase: data.pricingBase,
        itemType: data.itemType,
        itemName: data.itemName,
        amountInr: data.amountInr,
        amountUsd: data.amountUsd,
        creditsGranted: data.creditsGranted,
        pageQuantity: quote.pageQuantity,
        validityLabel: data.validityLabel,
        currency: data.currency,
        displayAmount: data.displayAmount,
        checkoutId: data.checkoutId,
        checkoutToken: data.checkoutToken,
        expiresAt: data.expiresAt,
      });
    } catch (err) {
      setCheckoutError(toUserFacingError(err, 'Unable to start verified checkout.'));
    } finally {
      setInitializingCheckout(false);
    }
  };

  const ensureServerCheckoutSession = async (quote: CheckoutQuote, idToken: string): Promise<CheckoutQuote> => {
    if (quote.checkoutId && quote.checkoutToken) {
      return quote;
    }
    const createResp = await fetch('/api/payments/create-checkout', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        itemType: quote.itemType,
        currency,
        expectedAmountInr: quote.amountInr,
        ...(quote.itemType === 'pay_as_you_go' && quote.pageQuantity !== undefined
          ? { pageQuantity: quote.pageQuantity }
          : {}),
      }),
    });
    const created = await createResp.json();
    if (!createResp.ok) {
      throw new Error(created.error || 'Server checkout session creation failed.');
    }
    return { ...quote, ...created };
  };

  const logNonConfirmedPayment = async (
    outcome: 'failed' | 'cancelled',
    activeQuote: CheckoutQuote,
    idToken: string
  ) => {
    const verifyResp = await fetch('/api/payments/verify', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        checkoutId: activeQuote.checkoutId,
        checkoutToken: activeQuote.checkoutToken,
        expectedAmountInr: activeQuote.amountInr,
        outcome,
      }),
    });
    const data = await verifyResp.json().catch(() => ({}));
    if (user && data.paymentId) {
      const paymentId = String(data.paymentId);
      const statusLabel = outcome === 'failed' ? 'Failed' : 'Cancelled';
      const reason = String(
        data.error ||
          (outcome === 'failed'
            ? 'Payment failed during authorisation.'
            : 'Checkout cancelled by user.')
      ).slice(0, 280);

      await setDoc(doc(collection(db, 'payments'), paymentId), {
        id: paymentId,
        userId: user.uid,
        itemType: data.itemType || activeQuote.itemType,
        itemName: data.itemName || activeQuote.itemName,
        amountUsd: Number(data.amountUsd ?? activeQuote.amountUsd),
        amountInr: Number(data.amountInr ?? activeQuote.amountInr),
        creditsGranted: 0,
        validityLabel: String(data.validityLabel || activeQuote.validityLabel).slice(0, 120),
        verificationSignature: '',
        checkoutId: String(data.checkoutId || activeQuote.checkoutId || '').slice(0, 128),
        failureReason: reason,
        currency: String(data.currency || activeQuote.currency || 'INR').slice(0, 3),
        displayAmount: String(data.displayAmount || formatInrNumber(activeQuote.amountInr)).slice(0, 40),
        status: statusLabel,
        createdAt: serverTimestamp(),
      });
    }
    return data;
  };

  const confirmPurchase = async () => {
    if (!pendingCheckout) return;
    if (!user) {
      await signInWithGoogle();
      return;
    }

    setProcessing(true);
    setCheckoutError(null);
    try {
      const idToken = await user.getIdToken();
      const activeQuote = await ensureServerCheckoutSession(pendingCheckout, idToken);

      const verifyResp = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          checkoutId: activeQuote.checkoutId,
          checkoutToken: activeQuote.checkoutToken,
          expectedAmountInr: activeQuote.amountInr,
          currentExpiresAt: userProfile?.subscriptionExpiresAt || '',
        }),
      });
      const receipt = await verifyResp.json();
      if (!verifyResp.ok || !receipt.verified) {
        throw new Error(receipt.error || 'Server payment verification failed.');
      }

      const paymentId: string = receipt.paymentId;
      const batch = writeBatch(db);
      const payRef = doc(collection(db, 'payments'), paymentId);
      const grantedPages = Number(receipt.pagesGranted ?? 0);
      const grantedExclusive = Number(receipt.exclusiveUsesGranted ?? 0);
      // Which profile key each purchasable item tops up for Exclusive tools.
      const EXCLUSIVE_GRANT: Record<string, string> = {
        privacy_radar: 'privacy_radar',
        layout_memory: 'layout_memory',
        trust_checker: 'trust_checker',
        signature_checker: 'signature_checker',
        human_review: 'human_document_review',
      };

      batch.set(payRef, {
        id: paymentId,
        userId: user.uid,
        itemType: receipt.itemType,
        itemName: receipt.itemName,
        amountUsd: receipt.amountUsd,
        amountInr: receipt.amountInr,
        creditsGranted: receipt.creditsGranted,
        pagesGranted: grantedPages,
        exclusiveUsesGranted: grantedExclusive,
        validityLabel: String(receipt.validityLabel).slice(0, 120),
        verificationSignature: receipt.verificationSignature,
        checkoutId: String(receipt.checkoutId || activeQuote.checkoutId || '').slice(0, 128),
        currency: receipt.currency,
        displayAmount: String(receipt.displayAmount).slice(0, 40),
        status: 'Confirmed',
        createdAt: serverTimestamp(),
      });

      const userRef = doc(db, 'users', user.uid);
      const grantedCredits = Number(receipt.creditsGranted ?? 0);
      if (receipt.itemType === 'pay_as_you_go') {
        // Page-based PAYG: grant the purchased page allowance (a balance of its own).
        const pages = grantedPages > 0 ? grantedPages : Number(receipt.creditsGranted ?? 0);
        batch.update(userRef, {
          pageAllowance: increment(pages),
          paidCreditsBalance: increment(pages),
          subscriptionAutoRenew: false,
          latestPaymentId: paymentId,
          updatedAt: serverTimestamp(),
        });
      } else if (EXCLUSIVE_GRANT[String(receipt.itemType)]) {
        // One successful per-use payment unlocks exactly one operation.
        const key = EXCLUSIVE_GRANT[String(receipt.itemType)];
        const uses = grantedExclusive > 0 ? grantedExclusive : 1;
        batch.update(userRef, {
          [`exclusiveUses.${key}`]: increment(uses),
          subscriptionAutoRenew: false,
          latestPaymentId: paymentId,
          updatedAt: serverTimestamp(),
        });
      } else if (
        (receipt.itemType === 'business_monthly' || receipt.itemType === 'business_yearly') &&
        receipt.subscription
      ) {
        // Grant the plan's credit pool (Monthly 100 / Annual 600) on top of any
        // leftover credits — a purchase never removes value the user already paid for.
        const prevCredits = Number(userProfile?.subscriptionCredits ?? 0);
        const prevTotal = Number(userProfile?.subscriptionCreditsTotal ?? 0);
        batch.update(userRef, {
          plan: receipt.subscription.plan,
          subscriptionStatus: 'active',
          subscriptionActivatedAt: receipt.subscription.activatedAt,
          subscriptionExpiresAt: receipt.subscription.expiresAt,
          subscriptionAutoRenew: false,
          ...(grantedCredits > 0
            ? {
                subscriptionCredits: prevCredits + grantedCredits,
                subscriptionCreditsTotal: prevTotal + grantedCredits,
              }
            : {}),
          latestPaymentId: paymentId,
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();
      await refreshUserProfile();

      notify(t('checkout.successMsg', { item: `${receipt.itemName} (${receipt.displayAmount})` }), 'success');
      setPendingCheckout(null);

      if (receipt.itemType === 'human_review') {
        navigate('human-review');
      } else if (
        receipt.itemType === 'pay_as_you_go' ||
        receipt.itemType === 'business_monthly' ||
        receipt.itemType === 'business_yearly'
      ) {
        navigate('dashboard');
      } else {
        // Exclusive Intelligence purchase — open the tool that was unlocked.
        const exclusiveRoute = EXCLUSIVE_TOOLS.find((e) => e.id === receipt.itemType)?.route;
        if (exclusiveRoute) navigate(exclusiveRoute as PageRoute);
      }
    } catch (err) {
      if (isPermissionDenied(err)) {
        handleFirestoreError(err, OperationType.WRITE, 'payments');
      } else {
        const msg = toUserFacingError(err, 'Payment confirmation failed.');
        setCheckoutError(msg);
        notify(msg, 'error');
      }
    } finally {
      setProcessing(false);
    }
  };

  const simulateFailedPurchase = async () => {
    if (!pendingCheckout || !user) return;
    setProcessing(true);
    setCheckoutError(null);
    try {
      const idToken = await user.getIdToken();
      const activeQuote = await ensureServerCheckoutSession(pendingCheckout, idToken);
      const failData = await logNonConfirmedPayment('failed', activeQuote, idToken);
      const errMsg = toUserFacingError({ code: String(failData?.error || '') }, t('checkout.failedMsg'));
      setCheckoutError(errMsg);
      notify(t('checkout.failedMsg'), 'error');
      // Refresh single-use session token so user can retry if desired
      const retryResp = await fetch('/api/payments/create-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          itemType: activeQuote.itemType,
          currency,
          expectedAmountInr: activeQuote.amountInr,
          ...(activeQuote.itemType === 'pay_as_you_go' && activeQuote.pageQuantity !== undefined
            ? { pageQuantity: activeQuote.pageQuantity }
            : {}),
        }),
      });
      if (retryResp.ok) {
        const nextSession = await retryResp.json();
        setPendingCheckout((prev) => (prev ? { ...prev, ...nextSession } : null));
      }
    } catch (err) {
      const msg = toUserFacingError(err, t('checkout.failedMsg'));
      setCheckoutError(msg);
      notify(msg, 'error');
    } finally {
      setProcessing(false);
    }
  };

  const cancelPendingCheckout = async () => {
    if (pendingCheckout && user && pendingCheckout.checkoutId && pendingCheckout.checkoutToken) {
      try {
        setProcessing(true);
        const idToken = await user.getIdToken();
        await logNonConfirmedPayment('cancelled', pendingCheckout, idToken);
        notify(t('checkout.cancelledMsg'), 'info');
      } catch {
        // Non-fatal on cancel close
      } finally {
        setProcessing(false);
      }
    }
    setPendingCheckout(null);
    setCheckoutError(null);
  };

  const freePlan = CORE_PLANS[0];
  const paygPlan = CORE_PLANS[1];
  // Effective plan prices — admin overrides from /api/pricing win over the catalog.
  const monthlyPlan = {
    ...CORE_PLANS[2],
    priceInr: priceOverrides?.businessMonthlyPrice ?? CORE_PLANS[2].priceInr,
  };
  const yearlyPlan = {
    ...CORE_PLANS[3],
    priceInr: priceOverrides?.businessYearlyPrice ?? CORE_PLANS[3].priceInr,
  };

  // Effective per-use / per-service prices (admin overrides win).
  const exclusivePriceInr = (tool: (typeof EXCLUSIVE_TOOLS)[number]): number =>
    priceOverrides?.exclusivePrices?.[tool.id] ?? tool.priceInr;
  const addonPriceInr = (item: (typeof ADDON_SERVICES)[number]): number =>
    priceOverrides?.addonPrices?.[item.itemType] ?? item.priceInr;

  const hasActiveMonthly =
    userProfile?.plan === 'business_monthly' &&
    userProfile?.subscriptionStatus === 'active';
  const hasActiveYearly =
    userProfile?.plan === 'business_yearly' &&
    userProfile?.subscriptionStatus === 'active';

  const freeRemaining = Math.max(
    0,
    (userProfile?.freeCreditsTotal ?? platformConfig.freeStarterCredits) - (userProfile?.freeJobsUsed ?? 0)
  );
  const pageAllowance = Math.max(0, userProfile?.pageAllowance ?? userProfile?.paidCreditsBalance ?? 0);
  const subscriptionCredits = Math.max(0, userProfile?.subscriptionCredits ?? 0);
  const exclusiveUsesTotal = Object.values(userProfile?.exclusiveUses ?? {}).reduce(
    (sum, n) => sum + (Number(n) || 0),
    0
  );
  const isBusinessHighlighted = pricingHighlight === 'business';

  return (
    <div>
      <section className="relative overflow-hidden bg-[#E7B0DE] border-b border-[#400847]/15">
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-wider text-[#400847]/80 mb-2">
                {t('pricing.freeBadge')}
              </p>
              <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-[#400847]">
                {t('pricing.heading')}
              </h1>
              <p className="mt-2 text-[#400847]/90 font-medium">
                {t('pricing.sub')}
              </p>
            </div>

            <div className="w-full lg:flex-1 lg:max-w-[560px] rounded-2xl bg-white border border-[#400847]/15 p-4 sm:p-5 shadow-sm">
              <div className="flex flex-wrap items-center gap-2.5">
                <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#400847]/70">
                  <Globe className="w-4 h-4 text-[#C83D00]" aria-hidden="true" />
                  {t('common.currency')}
                </span>
                <UnifiedSelect
                  value={currency}
                  onChange={(v) => setCurrency(v as CurrencyCode)}
                  options={toOptions(exchangeState.supportedCurrencies)}
                  size="md"
                  tone="plain"
                  aria-label={t('common.currency')}
                  className="min-w-[128px] flex-1"
                />
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5D4B61]">
                  <span className="relative flex h-2 w-2" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#C83D00] opacity-70" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[#C83D00]" />
                  </span>
                  {exchangeState.available
                    ? `Live FX · ${exchangeState.source || 'live'}`
                    : 'INR base pricing'}
                </span>
              </div>
              <p className="mt-2.5 text-xs leading-relaxed text-[#5D4B61]">
                {exchangeState.available
                  ? `Prices settle in INR and are converted to ${currency} for display only. The exact amount is shown again before you confirm.`
                  : 'All prices settle in INR. The exact amount is shown again before you confirm.'}
              </p>
            </div>
          </div>
          <PricingHeroMotion currency={currency} />
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-12">
        <EntitlementNotice />

        {isAdmin && (
          <div className="rounded-xl bg-[#FAF8FB] border border-[#400847]/15 px-4 py-3 text-xs font-medium text-[#400847]">
            {t('pricing.adminNote')}
          </div>
        )}

        {/* Strict Manual Payment & Currency Settlement Notice */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-2xl bg-[#FAF8FB] border border-[#400847]/15 p-5 text-xs text-[#400847] leading-relaxed">
            <p className="font-bold text-sm mb-1">{t('pricing.inrNoticeTitle')}</p>
            <p className="text-[#5D4B61]">
              {currency === 'INR'
                ? t('common.settlementNotice')
                : t('pricing.inrNoticeBody', { currency })}
            </p>
          </div>
          <div className="rounded-2xl bg-[#FAF8FB] border border-[#400847]/15 p-5 text-xs text-[#400847] leading-relaxed">
            <p className="font-bold text-sm mb-1">Zero Auto-Renewal Guarantee</p>
            <p className="text-[#5D4B61]">{t('pricing.manualNotice')}</p>
          </div>
        </div>

        {/* Yearly Promotional Offer Banner (Dynamically calculated, zero auto-renewal) */}
        <section
          aria-label="Business 365-day manual offer"
          className="rounded-2xl bg-[#400847] text-white p-6 sm:p-7 border border-[#400847] shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-5"
        >
          <div className="space-y-2 max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E7B0DE]">
              <Sparkles className="w-4 h-4 text-[#FF5A0A]" />
              <span>{t('pricing.bizTitle')} · {t('pricing.bizValidity')}</span>
            </div>
            <p className="text-lg sm:text-xl font-display font-bold leading-snug">
              {currency === 'INR'
                ? yearlyOffer.promoBannerText
                : `Get 365 days of DociPDF Business for just ${formatInrPrice(yearlyOffer.yearlyPriceInr)} instead of ${formatInrPrice(yearlyOffer.annualAtMonthlyRateInr)}. Save ${formatInrPrice(yearlyOffer.savingsInr)} with a single manual payment!`}
            </p>
            <p className="text-xs sm:text-sm text-white/80">
              {currency === 'INR'
                ? yearlyOffer.approxMonthlyHeadline
                : `Only ${formatInrPrice(yearlyOffer.approxMonthlyInr)} per month (approximately)`}{' '}
              · {platformConfig.yearlyValidityDays} days validity · Settlement in {formatInrNumber(yearlyPlan.priceInr)} INR.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              initiateCheckout({
                pricingBase: 'INR',
                itemType: 'business_yearly',
                itemName: yearlyPlan.name,
                amountInr: yearlyPlan.priceInr,
                amountUsd: Number((yearlyPlan.priceInr / (exchangeState.rates?.INR || 84.5)).toFixed(2)),
                creditsGranted: 0,
                validityLabel: yearlyPlan.validityLabel,
                currency,
                displayAmount: formatInrPrice(yearlyPlan.priceInr),
              })
            }
            className="shrink-0 px-6 py-3.5 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white font-semibold text-sm cursor-pointer shadow-sm"
          >
            {hasActiveYearly
              ? `Extend +${platformConfig.yearlyValidityDays} Days — ${formatInrPrice(yearlyPlan.priceInr)}`
              : `${t('pricing.bizCta')} — ${formatInrPrice(yearlyPlan.priceInr)}`}
          </button>
        </section>

        {/* Monthly → Annual upgrade prompt (advanced tools are Annual-only) */}
        {hasActiveMonthly && (
          <section
            aria-label="Upgrade Monthly to Annual"
            className="rounded-2xl border-2 border-[#FF5A0A] bg-[#FFF7F0] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="space-y-1.5 max-w-3xl">
              <p className="text-xs font-bold uppercase tracking-wider text-[#C83D00]">
                Monthly plan · advanced tools locked
              </p>
              <p className="text-sm font-semibold text-[#400847] leading-relaxed">
                {MONTHLY_UPGRADE_MESSAGE}
              </p>
              <p className="text-xs text-[#5D4B61]">
                Locked on Monthly:{' '}
                <strong className="text-[#400847]">
                  {RESTRICTED_TOOL_GROUPS.map((g) => g.label).join(' · ')}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                initiateCheckout({
                  pricingBase: 'INR',
                  itemType: 'business_yearly',
                  itemName: yearlyPlan.name,
                  amountInr: yearlyPlan.priceInr,
                  amountUsd: Number((yearlyPlan.priceInr / (exchangeState.rates?.INR || 84.5)).toFixed(2)),
                  creditsGranted: 0,
                  validityLabel: yearlyPlan.validityLabel,
                  currency,
                  displayAmount: formatInrPrice(yearlyPlan.priceInr),
                })
              }
              className="shrink-0 px-6 py-3 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white font-semibold text-sm cursor-pointer shadow-sm"
            >
              Upgrade to Annual — {formatInrPrice(yearlyPlan.priceInr)}
            </button>
          </section>
        )}

        {/* 4 Core Plans Grid */}
        <section
          id="pricing-plans"
          ref={plansSectionRef}
          aria-label="DociPDF Plans"
          className="space-y-4 scroll-mt-24"
        >
          {isBusinessHighlighted && (
            <div
              role="status"
              className="rounded-xl bg-[#400847] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 border border-[#FF5A0A]"
            >
              <p className="text-xs sm:text-sm font-medium">
                <strong className="text-[#E7B0DE]">Business Plans Highlighted:</strong> Compare {monthlyPlan.name} ({formatInrPrice(monthlyPlan.priceInr)} / 30 days) and {yearlyPlan.name} ({formatInrPrice(yearlyPlan.priceInr)} / 365 days) below.
              </p>
              <button
                type="button"
                onClick={clearPricingHighlight}
                className="text-xs font-semibold text-[#E7B0DE] hover:text-white underline cursor-pointer"
              >
                {t('common.dismiss')}
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-2xl font-display font-bold text-[#400847]">Choose Your DociPDF Plan</h2>
              <p className="text-sm text-[#5D4B61] mt-1">
                All prices verified on the server in INR before activation. Credits and timed access unlock only after verified payment.
              </p>
            </div>
            {user && userProfile && (
              <div className="rounded-xl bg-[#FAF8FB] border border-[#400847]/15 px-4 py-2 text-xs text-[#400847] flex flex-wrap items-center gap-3">
                <span>
                  Free credits:{' '}
                  <strong className="font-mono">
                    {freeRemaining} / {userProfile.freeCreditsTotal ?? platformConfig.freeStarterCredits}
                  </strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Subscription credits: <strong className="font-mono">{subscriptionCredits}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Page allowance: <strong className="font-mono">{pageAllowance}</strong>
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  Exclusive uses: <strong className="font-mono">{exclusiveUsesTotal}</strong>
                </span>
                {isBusinessPlan(userProfile.plan) && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-emerald-700">
                      {userProfile.plan === 'business_monthly' ? 'Monthly' : 'Annual'} (
                      {userProfile.subscriptionStatus})
                    </span>
                  </>
                )}
              </div>
            )}
          </div>

          <StaggerList className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-6 items-stretch">
            {/* 1. Free Starter */}
            <StaggerItem className="rounded-2xl bg-white border border-[#400847]/15 p-7 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#5D4B61]">Starter</p>
                <h3 className="mt-1 text-2xl font-display font-bold text-[#400847]">{t('pricing.starterFreeTitle')}</h3>
                <div className="mt-4">
                  <p className="text-4xl font-display font-extrabold text-[#400847] tabular-nums">
                    {formatInrPrice(freePlan.priceInr)}
                  </p>
                </div>
                <p className="mt-2 text-xs font-semibold text-[#400847] bg-[#FAF8FB] border border-[#400847]/10 rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-[#C83D00]" />
                  <span>
                    {priceOverrides?.freeCredits ?? freePlan.creditsGranted} welcome processing
                    credits
                  </span>
                </p>
                <p className="mt-2 text-xs text-[#5D4B61]">{t('pricing.starterFreeDesc')}</p>

                <ul className="mt-5 space-y-2.5 text-sm text-[#400847]">
                  {freePlan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#C83D00] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => navigate('tools')}
                className="mt-8 w-full py-3 rounded-xl border border-[#400847]/25 text-[#400847] font-semibold text-sm hover:bg-[#FAF8FB] cursor-pointer"
              >
                {freePlan.ctaLabel}
              </button>
            </StaggerItem>

            {/* 2. Pay as You Go — page-based at ₹9.90 per page */}
            <StaggerItem className="rounded-2xl bg-[#E7B0DE]/30 border border-[#400847]/20 p-7 flex flex-col justify-between">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#400847]">
                  Page Pack · No Subscription
                </p>
                <h3 className="mt-1 text-2xl font-display font-bold text-[#400847]">
                  {t('pricing.packTitle')}
                </h3>
                <div className="mt-4">
                  <p className="text-4xl font-display font-extrabold text-[#400847] tabular-nums">
                    {formatInrPrice(paygPerPage)}
                    <span className="text-sm font-semibold text-[#5D4B61]"> / page</span>
                  </p>
                  {currency !== 'INR' && (
                    <p className="text-xs font-mono text-[#400847]/80 mt-1">
                      Settlement: {formatInrNumber(paygPerPage)} INR per page
                    </p>
                  )}
                </div>

                {/* Dynamic page quantity selector */}
                <div className="mt-4 rounded-xl bg-white border border-[#400847]/15 p-3 space-y-2.5">
                  <label
                    htmlFor="payg-page-qty"
                    className="block text-[11px] font-bold uppercase tracking-wider text-[#400847]/70"
                  >
                    How many pages?
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="payg-page-qty"
                      type="number"
                      inputMode="numeric"
                      min={paygMinPages}
                      max={paygMaxPages}
                      value={clampedPageQuantity}
                      onChange={(e) =>
                        setPageQuantity(Math.max(0, Math.floor(Number(e.target.value) || 0)))
                      }
                      onBlur={() => setPageQuantity(clampPageQuantity(pageQuantity, paygMinPages, paygMaxPages))}
                      className="w-24 px-3 py-2 rounded-lg border border-[#400847]/20 bg-[#FAF8FB] text-sm font-mono font-bold text-[#400847] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#FF5A0A]/50"
                    />
                    <span className="text-xs text-[#5D4B61] font-medium">
                      pages (min {paygMinPages} · max {paygMaxPages.toLocaleString('en-IN')})
                    </span>
                  </div>
                  {paygPresets.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {paygPresets.map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setPageQuantity(n)}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer border transition-colors ${
                            clampedPageQuantity === n
                              ? 'bg-[#400847] text-white border-[#400847]'
                              : 'bg-[#FAF8FB] text-[#400847] border-[#400847]/15 hover:border-[#400847]/40'
                          }`}
                        >
                          {n}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="pt-2 border-t border-[#400847]/10 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#400847]">
                      Total = {pageQuote.pages} × {formatInrPrice(paygPerPage)}
                    </span>
                    <span className="text-lg font-display font-extrabold text-[#400847] tabular-nums">
                      {formatInrPrice(pageQuote.totalInr)}
                    </span>
                  </div>
                  {currency !== 'INR' && (
                    <p className="text-[11px] font-mono text-[#400847]/70 text-right">
                      Settlement {formatInrNumber(pageQuote.totalInr)} INR
                    </p>
                  )}
                </div>

                <p className="mt-3 text-xs font-semibold text-[#400847] bg-white border border-[#400847]/15 rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5">
                  <Coins className="w-3.5 h-3.5 text-[#C83D00]" />
                  <span>{t('pricing.packValidity')}</span>
                </p>
                <p className="mt-2 text-xs text-[#400847]/85 font-medium">{t('pricing.packDesc')}</p>

                <ul className="mt-5 space-y-2.5 text-sm text-[#400847]">
                  {paygPlan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#C83D00] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() =>
                  initiateCheckout({
                    pricingBase: 'INR',
                    itemType: 'pay_as_you_go',
                    itemName: `Pay as You Go · ${pageQuote.pages} pages`,
                    amountInr: pageQuote.totalInr,
                    amountUsd: Number(
                      (pageQuote.totalInr / (exchangeState.rates?.INR || 84.5)).toFixed(2)
                    ),
                    creditsGranted: 0,
                    pageQuantity: pageQuote.pages,
                    validityLabel: `${pageQuote.pages} page allowance · pages remain until used`,
                    currency,
                    displayAmount: formatInrPrice(pageQuote.totalInr),
                  })
                }
                className="mt-8 w-full py-3 rounded-xl bg-[#400847] hover:bg-[#2E0533] text-white font-semibold text-sm cursor-pointer"
              >
                {t('pricing.packCta')} — {pageQuote.pages} pages · {formatInrPrice(pageQuote.totalInr)}
              </button>
            </StaggerItem>

            {/* 3. Professional — ₹199 / 30 days */}
            <StaggerItem
              className={`rounded-2xl bg-white border-2 p-7 flex flex-col justify-between transition-all duration-300 ${
                isBusinessHighlighted
                  ? 'border-[#FF5A0A] ring-4 ring-[#FF5A0A]/30 shadow-xl'
                  : 'border-[#400847]/25'
              }`}
            >
              <div data-plan-card="business_monthly" data-highlighted={isBusinessHighlighted ? 'true' : 'false'}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#5D4B61]">30-Day Manual Plan</p>
                  {hasActiveMonthly ? (
                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold uppercase">
                      {t('pricing.activePlan')}
                    </span>
                  ) : isBusinessHighlighted ? (
                    <span className="px-2 py-0.5 rounded bg-[#FF5A0A]/15 text-[#C83D00] text-[10px] font-extrabold tracking-wider uppercase">
                      FEATURED
                    </span>
                  ) : null}
                </div>
                <h3 className="mt-1 text-2xl font-display font-bold text-[#400847]">{t('pricing.proTitle')}</h3>
                <div className="mt-4">
                  <p className="text-4xl font-display font-extrabold text-[#400847] tabular-nums">
                    {formatInrPrice(monthlyPlan.priceInr)}
                    <span className="text-sm font-semibold text-[#5D4B61]"> / 30d</span>
                  </p>
                  {currency !== 'INR' && (
                    <p className="text-xs font-mono text-[#5D4B61] mt-1">
                      Settlement: {formatInrNumber(monthlyPlan.priceInr)} INR
                    </p>
                  )}
                </div>
                <p className="mt-2 text-xs font-semibold text-[#400847] bg-[#FAF8FB] border border-[#400847]/15 rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-[#C83D00]" />
                  <span>{t('pricing.proValidity')}</span>
                </p>
                <p className="mt-2 text-xs text-[#5D4B61]">{t('pricing.proDesc')}</p>

                <ul className="mt-5 space-y-2.5 text-sm text-[#400847]">
                  {monthlyPlan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#C83D00] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() =>
                  initiateCheckout({
                    pricingBase: 'INR',
                    itemType: 'business_monthly',
                    itemName: monthlyPlan.name,
                    amountInr: monthlyPlan.priceInr,
                    amountUsd: Number((monthlyPlan.priceInr / (exchangeState.rates?.INR || 84.5)).toFixed(2)),
                    creditsGranted: 0,
                    validityLabel: monthlyPlan.validityLabel,
                    currency,
                    displayAmount: formatInrPrice(monthlyPlan.priceInr),
                  })
                }
                className="mt-8 w-full py-3 rounded-xl bg-[#400847] hover:bg-[#2E0533] text-white font-semibold text-sm cursor-pointer"
              >
                {hasActiveMonthly
                  ? `Extend (+${platformConfig.monthlyValidityDays} Days) — ${formatInrPrice(monthlyPlan.priceInr)}`
                  : `${t('pricing.proCta')} — ${formatInrPrice(monthlyPlan.priceInr)}`}
              </button>
            </StaggerItem>

            {/* 4. Business — ₹899 / 365 days */}
            <StaggerItem
              className={`relative rounded-2xl bg-[#400847] text-white border-2 p-7 flex flex-col justify-between transition-all duration-300 ${
                isBusinessHighlighted
                  ? 'border-[#FF5A0A] ring-4 ring-[#FF5A0A]/45 shadow-2xl'
                  : 'border-[#C83D00] shadow-lg'
              }`}
            >
              <div data-plan-card="business_yearly" data-highlighted={isBusinessHighlighted ? 'true' : 'false'}>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#E7B0DE]">365-Day Manual Plan</p>
                  <span className="px-2.5 py-1 rounded-md bg-[#C83D00] text-white text-[11px] font-extrabold tracking-wider">
                    {hasActiveYearly ? t('pricing.activePlan') : 'BEST VALUE'}
                  </span>
                </div>
                <h3 className="mt-1 text-2xl font-display font-bold">{t('pricing.bizTitle')}</h3>
                <div className="mt-4">
                  <p className="text-4xl font-display font-extrabold tabular-nums">
                    {formatInrPrice(yearlyPlan.priceInr)}
                    <span className="text-sm font-normal text-[#E7B0DE]"> / 1 year</span>
                  </p>
                  {currency !== 'INR' && (
                    <p className="text-xs font-mono text-[#E7B0DE] mt-1">
                      Settlement: {formatInrNumber(yearlyPlan.priceInr)} INR
                    </p>
                  )}
                </div>

                <div className="mt-3 space-y-1 rounded-xl bg-white/10 p-3 text-xs">
                  <p className="font-bold text-[#E7B0DE]">
                    {currency === 'INR'
                      ? yearlyOffer.savingsHeadline
                      : `Save ${formatInrPrice(yearlyOffer.savingsInr)} per year`}
                  </p>
                  <p className="text-white/95 font-medium">
                    {currency === 'INR'
                      ? yearlyOffer.approxMonthlyHeadline
                      : `Only ${formatInrPrice(yearlyOffer.approxMonthlyInr)} per month (approximately)`}
                  </p>
                </div>

                <p className="mt-3 text-xs font-semibold text-white bg-white/10 rounded-lg px-3 py-1.5 inline-flex items-center gap-1.5">
                  <CalendarClock className="w-3.5 h-3.5 text-[#FF5A0A]" />
                  <span>{t('pricing.bizValidity')}</span>
                </p>
                <p className="mt-2 text-xs text-white/85">
                  {t('pricing.bizDesc', { mb: platformConfig.businessMaxFileSizeMb })}
                </p>

                <ul className="mt-5 space-y-2.5 text-sm text-white/95">
                  {yearlyPlan.features.map((feat) => (
                    <li key={feat} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#FF5A0A] shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() =>
                  initiateCheckout({
                    pricingBase: 'INR',
                    itemType: 'business_yearly',
                    itemName: yearlyPlan.name,
                    amountInr: yearlyPlan.priceInr,
                    amountUsd: Number((yearlyPlan.priceInr / (exchangeState.rates?.INR || 84.5)).toFixed(2)),
                    creditsGranted: 0,
                    validityLabel: yearlyPlan.validityLabel,
                    currency,
                    displayAmount: formatInrPrice(yearlyPlan.priceInr),
                  })
                }
                className="mt-8 w-full py-3 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white font-semibold text-sm cursor-pointer shadow-sm"
              >
                {hasActiveYearly
                  ? `Extend (+${platformConfig.yearlyValidityDays} Days) — ${formatInrPrice(yearlyPlan.priceInr)}`
                  : `${t('pricing.bizCta')} — ${formatInrPrice(yearlyPlan.priceInr)}`}
              </button>
            </StaggerItem>
          </StaggerList>
        </section>

        {/* Pricing Comparison Table */}
        <section aria-label="Pricing comparison" className="rounded-2xl bg-white border border-[#400847]/15 overflow-hidden shadow-sm">
          <div className="p-6 border-b border-[#400847]/10 bg-[#FAF8FB]">
            <h2 className="text-xl font-display font-bold text-[#400847]">
              {t('pricing.compareHeading')}
            </h2>
            <p className="text-sm text-[#5D4B61] mt-1">
              Free Starter grants welcome credits, Pay-as-you-go adds a page balance at ₹9.90/page, and
              Monthly/Annual grant timed credit pools with zero auto-renewal.
            </p>
          </div>

          <div className="relative">
            <div className="overflow-x-auto overscroll-x-contain" role="region" aria-label="Plan comparison table" tabIndex={0}>
              <table className="w-full min-w-[640px] text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b-2 border-[#400847]/20 text-[13px] uppercase tracking-wide text-[#400847] bg-white">
                    <th scope="col" className="py-3.5 px-5 font-bold">Plan</th>
                    <th scope="col" className="py-3.5 px-5 font-bold">Price ({currency})</th>
                    <th scope="col" className="py-3.5 px-5 font-bold">Credits / Access</th>
                    <th scope="col" className="py-3.5 px-5 font-bold">Validity</th>
                    <th scope="col" className="py-3.5 px-5 font-bold">Payment Structure</th>
                  </tr>
                </thead>
              <tbody className="divide-y divide-[#400847]/10 text-[#400847]">
                <tr>
                  <td className="py-4 px-5 font-bold">{freePlan.name}</td>
                  <td className="py-4 px-5 font-mono font-bold">{formatInrPrice(freePlan.priceInr)}</td>
                  <td className="py-4 px-5">
                    {priceOverrides?.freeCredits ?? platformConfig.freeStarterCredits} free
                    document-processing credits
                  </td>
                  <td className="py-4 px-5 text-[#5D4B61]">No expiry · Starter allowance</td>
                  <td className="py-4 px-5">Complimentary account allowance</td>
                </tr>
                <tr>
                  <td className="py-4 px-5 font-bold">{paygPlan.name}</td>
                  <td className="py-4 px-5 font-mono font-bold">
                    {formatInrPrice(paygPerPage)}
                    <span className="block text-[11px] font-sans font-normal text-[#5D4B61]">per page</span>
                  </td>
                  <td className="py-4 px-5">Page balance — choose any quantity (min {paygMinPages} · max {paygMaxPages.toLocaleString('en-IN')})</td>
                  <td className="py-4 px-5 text-[#5D4B61]">Pages remain until used</td>
                  <td className="py-4 px-5">One-time page purchase · no subscription</td>
                </tr>
                <tr>
                  <td className="py-4 px-5 font-bold">{monthlyPlan.name}</td>
                  <td className="py-4 px-5 font-mono font-bold">{formatInrPrice(monthlyPlan.priceInr)}</td>
                  <td className="py-4 px-5 font-semibold">
                    {monthlyPlan.creditsGranted} credits / 30 days
                    <span className="block text-[11px] font-normal text-[#5D4B61]">
                      Excludes Advanced OCR &amp; Diagnostics
                    </span>
                  </td>
                  <td className="py-4 px-5 font-semibold">{platformConfig.monthlyValidityDays} days from activation</td>
                  <td className="py-4 px-5">Manual 30-day one-time payment (no auto-renewal)</td>
                </tr>
                <tr className="bg-[#E7B0DE]/15">
                  <td className="py-4 px-5 font-bold">
                    {yearlyPlan.name}{' '}
                    <span className="ml-1.5 inline-block px-2 py-0.5 rounded bg-[#C83D00] text-white text-[10px] font-bold">
                      BEST VALUE
                    </span>
                  </td>
                  <td className="py-4 px-5 font-mono font-bold">
                    {formatInrPrice(yearlyPlan.priceInr)}{' '}
                    <span className="block text-[11px] font-sans font-semibold text-[#C83D00]">
                      ({currency === 'INR' ? yearlyOffer.savingsHeadline : `Save ${formatInrPrice(yearlyOffer.savingsInr)} per year`})
                    </span>
                  </td>
                  <td className="py-4 px-5 font-semibold">
                    {yearlyPlan.creditsGranted} credits / 365 days
                    <span className="block text-[11px] font-normal text-[#5D4B61]">
                      Includes Advanced OCR &amp; Diagnostics
                    </span>
                  </td>
                  <td className="py-4 px-5 font-semibold">{platformConfig.yearlyValidityDays} days (1 year) from activation</td>
                  <td className="py-4 px-5">Manual 365-day one-time payment (no auto-renewal)</td>
                </tr>
              </tbody>
              </table>
            </div>
            <div
              className="pointer-events-none absolute inset-y-0 right-0 w-12 bg-gradient-to-l from-white via-white/80 to-transparent sm:hidden"
              aria-hidden="true"
            />
            <p className="sm:hidden flex items-center gap-1.5 px-5 py-2.5 text-[11px] font-semibold text-[#5D4B61] bg-[#FAF8FB] border-t border-[#400847]/10">
              <MoveHorizontal className="w-3.5 h-3.5 text-[#C83D00]" aria-hidden="true" />
              Swipe sideways to compare every column
            </p>
          </div>
        </section>

        {/* Processing Levels — credit cost per run */}
        <section
          aria-label="Processing levels and credit cost"
          className="rounded-2xl bg-white border border-[#400847]/15 overflow-hidden shadow-sm"
        >
          <div className="p-6 border-b border-[#400847]/10 bg-[#FAF8FB]">
            <h2 className="text-xl font-display font-bold text-[#400847]">
              Processing Levels &amp; Credit Cost
            </h2>
            <p className="text-sm text-[#5D4B61] mt-1">
              Every tool runs at one of four levels. Credits are deducted by level — transparent, with
              no hidden per-document charges.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#400847]/10">
            {CREDIT_LEVEL_ORDER.map((lvl) => {
              const def = CREDIT_LEVELS[lvl];
              const cost = priceOverrides?.creditLevelCosts?.[lvl] ?? def.cost;
              return (
                <div key={lvl} className="p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-display font-bold text-[#400847]">{def.label}</span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#400847] text-white text-xs font-bold tabular-nums">
                      <Coins className="w-3 h-3 text-[#FF5A0A]" aria-hidden="true" />
                      {cost} cr
                    </span>
                  </div>
                  <p className="text-xs text-[#5D4B61] leading-relaxed">{def.description}</p>
                </div>
              );
            })}
          </div>
        </section>

        {/* Exclusive Intelligence Suite — paid per use */}
        <section
          aria-label="Exclusive Intelligence tools"
          className="rounded-2xl bg-[#400847] text-white p-6 sm:p-8 space-y-5"
        >
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E7B0DE]">
              <Sparkles className="w-4 h-4 text-[#FF5A0A]" aria-hidden="true" />
              Exclusive Intelligence Suite
            </div>
            <h2 className="mt-1 text-xl font-display font-bold">Five premium tools · paid per use</h2>
            <p className="text-sm text-white/80 mt-1 max-w-3xl">
              Never covered by credits or a subscription. Each use is a separate one-time payment — buy
              only what you need, when you need it.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {EXCLUSIVE_TOOLS.map((tool) => {
              const remaining = Number(userProfile?.exclusiveUses?.[tool.id] ?? 0);
              // Human Document Review is purchased through the shared `human_review` item type.
              const checkoutType: PaidItemType =
                tool.id === 'human_document_review' ? 'human_review' : (tool.id as PaidItemType);
              return (
                <div
                  key={tool.id}
                  className="rounded-xl bg-white/5 border border-white/15 p-5 flex flex-col justify-between space-y-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-display font-bold">{tool.itemName}</h3>
                      <span className="shrink-0 px-2 py-0.5 rounded bg-[#FF5A0A] text-white text-[11px] font-extrabold tabular-nums">
                        {formatInrPrice(exclusivePriceInr(tool))}
                      </span>
                    </div>
                    <p className="mt-1.5 text-xs text-white/75 leading-relaxed">{tool.description}</p>
                    <p className="mt-2 text-[11px] font-semibold text-[#E7B0DE]">
                      {tool.unitLabel}
                      {remaining > 0 ? ` · ${remaining} use(s) ready` : ''}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      initiateCheckout({
                        pricingBase: 'INR',
                        itemType: checkoutType,
                        itemName: tool.itemName,
                        amountInr: exclusivePriceInr(tool),
                        amountUsd: Number((exclusivePriceInr(tool) / (exchangeState.rates?.INR || 84.5)).toFixed(2)),
                        creditsGranted: 0,
                        validityLabel: `${tool.unitLabel} · single-use purchase`,
                        currency,
                        displayAmount: formatInrPrice(exclusivePriceInr(tool)),
                      })
                    }
                    className="w-full py-2 rounded-lg bg-[#C83D00] hover:bg-[#A63200] text-white text-xs font-semibold cursor-pointer"
                  >
                    {remaining > 0
                      ? `Buy another use — ${formatInrPrice(exclusivePriceInr(tool))}`
                      : `Unlock 1 use — ${formatInrPrice(exclusivePriceInr(tool))}`}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Optional One-Off Repairs, Document Rescue & Specialist Human Review */}
        <section aria-label="One-off repair and human review services" className="rounded-2xl bg-[#FAF8FB] border border-[#400847]/15 p-6 sm:p-8 space-y-5">
          <div>
            <h2 className="text-xl font-display font-bold text-[#400847]">
              {t('pricing.addonsHeading')}
            </h2>
            <p className="text-sm text-[#5D4B61] mt-1">
              {t('pricing.addonsSub')}
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {ADDON_SERVICES.map((item) => (
              <div
                key={item.itemType}
                className="rounded-xl bg-white p-5 border border-[#400847]/10 flex flex-col justify-between space-y-4"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-display font-bold text-[#400847]">{item.itemName}</h3>
                    {item.priceConfigurable && (
                      <span className="shrink-0 px-2 py-0.5 rounded bg-[#E7B0DE] text-[#400847] text-[10px] font-extrabold uppercase tracking-wide">
                        Admin-set
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-2xl font-display font-extrabold text-[#400847] tabular-nums">
                    {formatInrPrice(addonPriceInr(item))}
                  </p>
                  <p className="text-[11px] font-mono text-[#5D4B61]">
                    {currency === 'INR' ? 'One-time payment (INR)' : `One-time payment · Settlement ${formatInrNumber(addonPriceInr(item))} INR`}
                  </p>
                  <p className="mt-2 text-xs text-[#5D4B61] leading-relaxed">{item.description}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    initiateCheckout({
                      pricingBase: 'INR',
                      itemType: item.itemType,
                      itemName: item.itemName,
                      amountInr: addonPriceInr(item),
                      amountUsd: Number((addonPriceInr(item) / (exchangeState.rates?.INR || 84.5)).toFixed(2)),
                      creditsGranted: 0,
                      validityLabel: 'One-time INR payment',
                      currency,
                      displayAmount: formatInrPrice(addonPriceInr(item)),
                    })
                  }
                  className="w-full py-2 rounded-lg bg-[#400847] text-white text-xs font-semibold hover:bg-[#2E0533] cursor-pointer"
                >
                  {t('pricing.payNow')} — {formatInrPrice(addonPriceInr(item))}
                </button>
              </div>
            ))}
          </div>
        </section>

        {/* Server-Validated Manual Checkout Modal */}
        <AnimatePresence>
          {pendingCheckout && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-50 bg-[#230527]/55 flex items-center justify-center p-4"
              role="dialog"
              aria-modal="true"
              aria-labelledby="checkout-modal-title"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.22 }}
                className="max-w-md w-full rounded-2xl bg-white border border-[#400847]/15 p-6 shadow-xl space-y-4"
              >
                <div className="flex items-center gap-2 text-[#400847]">
                  <ShieldCheck className="w-5 h-5 text-[#C83D00]" />
                  <h3 id="checkout-modal-title" className="font-display font-bold text-lg">
                    {t('checkout.title')}
                  </h3>
                </div>
                <p className="text-xs text-[#5D4B61] leading-relaxed">
                  {t('checkout.manualReminder')}
                </p>

                <div className="rounded-xl bg-[#FAF8FB] border border-[#400847]/10 p-4 space-y-2 text-sm">
                  <p className="font-bold text-[#400847]">{pendingCheckout.itemName}</p>
                  <p className="text-xs text-[#5D4B61]">{pendingCheckout.validityLabel}</p>
                  {pendingCheckout.creditsGranted > 0 && (
                    <p className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Grants +{pendingCheckout.creditsGranted} processing credits</span>
                    </p>
                  )}
                  {pendingCheckout.itemType === 'pay_as_you_go' && pendingCheckout.pageQuantity ? (
                    <p className="text-xs font-semibold text-emerald-700 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Grants a {pendingCheckout.pageQuantity}-page allowance</span>
                    </p>
                  ) : null}

                  {currency !== 'INR' && (
                    <div className="pt-1 flex items-center justify-between text-xs text-[#5D4B61]">
                      <span>{t('checkout.displayPrice', { currency })}</span>
                      <span className="font-mono font-semibold text-[#400847]">
                        {formatInrPrice(pendingCheckout.amountInr)}
                      </span>
                    </div>
                  )}

                  <div className="pt-1 border-t border-[#400847]/10 flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#400847]">{t('checkout.settlementInr')}</span>
                    <span className="font-mono font-extrabold text-base text-[#400847] tabular-nums">
                      {formatInrNumber(pendingCheckout.amountInr)} INR
                    </span>
                  </div>

                  {pendingCheckout.checkoutId && (
                    <p className="text-[11px] font-mono text-[#5D4B61]">
                      Session ID: {pendingCheckout.checkoutId}
                    </p>
                  )}
                </div>

                {checkoutError && (
                  <div className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{checkoutError}</span>
                  </div>
                )}

                {!user && (
                  <p className="text-xs font-semibold text-[#C83D00]">
                    {t('checkout.signInRequired')}
                  </p>
                )}

                <div className="flex flex-col gap-2 pt-2">
                  <div className="flex items-center justify-end gap-2.5">
                    <button
                      type="button"
                      disabled={processing}
                      onClick={cancelPendingCheckout}
                      className="px-4 py-2 rounded-xl border border-[#400847]/20 text-xs sm:text-sm font-semibold text-[#400847] cursor-pointer disabled:opacity-50"
                    >
                      {t('checkout.cancelPay')}
                    </button>
                    <button
                      type="button"
                      disabled={processing || initializingCheckout}
                      onClick={confirmPurchase}
                      className="px-5 py-2 rounded-xl bg-[#C83D00] hover:bg-[#A63200] disabled:opacity-60 text-white text-xs sm:text-sm font-semibold cursor-pointer"
                    >
                      {initializingCheckout
                        ? t('checkout.processing')
                        : processing
                        ? t('checkout.processing')
                        : user
                        ? t('checkout.confirmPay', { amount: formatInrNumber(pendingCheckout.amountInr) })
                        : t('common.signInGoogle')}
                    </button>
                  </div>

                  {user && pendingCheckout.checkoutId && (
                    <button
                      type="button"
                      disabled={processing || initializingCheckout}
                      onClick={simulateFailedPurchase}
                      className="self-start inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5D4B61] hover:text-red-700 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>{t('checkout.simulateFail')}</span>
                    </button>
                  )}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
