import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown, ArrowRight, Check, CircleAlert, Coins, CreditCard, FileCheck2, FileStack, FileText,
  Fingerprint, Layers3, Lock, Minus, Plus, ScanEye, ShieldCheck, Signature,
  Sparkles, UserRoundCheck, X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { UnifiedSelect, toOptions } from '../components/UnifiedSelect';
import {
  ADDON_SERVICES, CREDIT_LEVEL_ORDER, CREDIT_LEVELS, EXCLUSIVE_TOOLS,
  DEFAULT_PRICING_OVERRIDES, PAYG_REFERENCE_PAGES, clampPageQuantity, computePageTotal,
  formatInrNumber, type PaidItemType,
} from '../data/pricingCatalog';
import type { CurrencyCode, PageRoute } from '../types';

const inr = formatInrNumber;
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#400847] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#592261] disabled:opacity-55';
const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-[#dfd2e1] bg-white px-4 py-2.5 text-sm font-semibold text-[#400847] hover:bg-[#faf5fa] disabled:opacity-55';
const panel = 'rounded-2xl border border-[#e9dfea] bg-white';

const exclusiveIcons = {
  privacy_radar: ScanEye,
  layout_memory: Fingerprint,
  human_document_review: UserRoundCheck,
  trust_checker: FileCheck2,
  signature_checker: Signature,
};

interface Purchase {
  itemType: PaidItemType;
  name: string;
  amount: number;
  details: string;
  pageQuantity?: number;
  expectedCredits?: number;
  expectedDays?: number;
  checkoutId?: string;
  razorpayOrder?: RazorpayOrderResponse;
}

async function paymentRequest<T>(path: string, token: string, payload: object, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
    signal,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'We could not reach checkout. Please try again.');
  return data as T;
}

interface RazorpayOrderResponse {
  checkoutId: string;
  razorpayOrderId: string;
  keyId: string;
  amountPaise: number;
  currency: string;
  amountInr: number;
  itemName: string;
  validityLabel: string;
}

interface RazorpayVerifyResponse {
  status: string;
  itemName: string;
  itemType: PaidItemType;
}

interface RazorpayPayment {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  close: () => void;
  on: (event: 'render' | 'payment.failed', handler: () => void) => void;
}
interface RazorpayConstructor { new (options: Record<string, unknown>): RazorpayInstance }

const gatewayWindow = window as Window & { Razorpay?: RazorpayConstructor };
const checkoutRenderTimeoutMs = 20_000;
let razorpayLoading: Promise<RazorpayConstructor> | undefined;

function loadRazorpayCheckout(): Promise<RazorpayConstructor> {
  if (gatewayWindow.Razorpay) return Promise.resolve(gatewayWindow.Razorpay);
  if (!razorpayLoading) {
    razorpayLoading = new Promise<RazorpayConstructor>((resolve, reject) => {
      const script = document.createElement('script');
      const finish = (sdk?: RazorpayConstructor) => {
        window.clearTimeout(timeout);
        script.onload = null;
        script.onerror = null;
        if (sdk) resolve(sdk);
        else {
          script.remove();
          reject(new Error('Unable to load Razorpay Checkout. Check your connection and try again.'));
        }
      };
      script.src = 'https://checkout.razorpay.com/v1/checkout.js';
      script.async = true;
      script.onload = () => finish(gatewayWindow.Razorpay);
      script.onerror = () => finish();
      const timeout = window.setTimeout(() => finish(), 15_000);
      document.head.appendChild(script);
    }).finally(() => { razorpayLoading = undefined; });
  }
  return razorpayLoading;
}

export const PricingPage: React.FC = () => {
  const {
    user, authReady, userProfile, refreshUserProfile, signInWithGoogle, navigate, notify,
    currency, setCurrency, exchangeState, formatInrPrice, pricingOverrides, pricingHighlight, platformConfig,
  } = useApp();
  const pricing = pricingOverrides ?? DEFAULT_PRICING_OVERRIDES;
  const { paygMinPages: minimum, paygMaxPages: maximum, paygPagePrice: perPage } = pricing;
  const [quantity, setQuantity] = useState(String(PAYG_REFERENCE_PAGES));
  const [purchase, setPurchase] = useState<Purchase | null>(null);
  const [paymentStatus, setPaymentStatus] = useState<'loading' | 'off' | 'test' | 'live'>('loading');
  /** Razorpay is the primary gateway; Stripe remains as the fallback. */
  const [gateway, setGateway] = useState<'razorpay' | 'stripe' | 'off'>('off');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [checkoutStalled, setCheckoutStalled] = useState(false);
  const [pendingPayment, setPendingPayment] = useState<{ uid: string; response: RazorpayPayment } | null>(null);
  const [returnError, setReturnError] = useState('');
  const [returnAttempt, setReturnAttempt] = useState(0);
  const [returnBusy, setReturnBusy] = useState(false);
  const [returnInfo, setReturnInfo] = useState(() => new URLSearchParams(window.location.search));
  const dialog = useRef<HTMLDialogElement>(null);
  const recoveryDialog = useRef<HTMLDialogElement>(null);
  const checkoutRenderTimer = useRef<number | undefined>(undefined);
  const annualCard = useRef<HTMLElement>(null);
  const pages = Number(quantity);
  const validQuantity = Number.isInteger(pages) && pages >= minimum && pages <= maximum;
  const total = validQuantity ? computePageTotal(pages, perPage) : null;
  const hasEstimate = currency !== 'INR' && Boolean(exchangeState.rates?.INR && exchangeState.rates?.[currency]);

  useEffect(() => {
    setQuantity((value) => String(clampPageQuantity(Number(value), minimum, maximum)));
  }, [minimum, maximum]);

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/integrations/status', { signal: controller.signal })
      .then((response) => response.json())
      .then((data) => {
        if (data.razorpayConfigured) {
          setGateway('razorpay');
          setPaymentStatus(data.razorpayTestMode ? 'test' : 'live');
        } else if (data.stripeConfigured) {
          setGateway('stripe');
          setPaymentStatus(data.stripeTestMode ? 'test' : 'live');
        } else {
          setGateway('off');
          setPaymentStatus('off');
        }
      })
      .catch(() => { if (!controller.signal.aborted) { setGateway('off'); setPaymentStatus('off'); } });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (pricingHighlight === 'business') annualCard.current?.scrollIntoView({ block: 'center' });
    const target = location.hash.slice(1);
    if (target === 'exclusive' || target === 'repairs' || target.startsWith('purchase-')) {
      document.getElementById(target)?.scrollIntoView({ block: 'start' });
    }
  }, [pricingHighlight]);

  useEffect(() => {
    if (purchase && !dialog.current?.open) dialog.current?.showModal();
    if (!purchase && dialog.current?.open) dialog.current.close();
  }, [purchase]);

  useEffect(() => {
    if (checkoutStalled) recoveryDialog.current?.showModal();
    else recoveryDialog.current?.close();
  }, [checkoutStalled]);

  useEffect(() => () => window.clearTimeout(checkoutRenderTimer.current), []);

  useEffect(() => {
    const sessionId = returnInfo.get('session_id');
    if (!authReady || !user || returnInfo.get('checkout') !== 'success' || !sessionId) return;
    let active = true;
    setReturnBusy(true);
    setReturnError('');
    (async () => {
      try {
        const receipt = await paymentRequest<{ status: string; itemName: string; itemType: PaidItemType }>(
          '/api/payments/stripe/resume', await user.getIdToken(), { sessionId },
        );
        if (!active) return;
        if (receipt.status !== 'Confirmed') {
          setReturnError(receipt.status === 'Refunded' ? 'This payment has been refunded.' : receipt.status === 'Failed' ? 'Stripe could not complete this payment.' : 'This checkout expired.');
          return;
        }
        await refreshUserProfile().catch(() => {});
        if (!active) return;
        window.history.replaceState(window.history.state, '', '/pricing');
        setReturnInfo(new URLSearchParams());
        notify(`Payment confirmed for ${receipt.itemName}.`, 'success');
        const route: PageRoute =
          receipt.itemType === 'human_review' ? 'human-review' :
          receipt.itemType === 'document_rescue' ? 'document-rescue' :
          EXCLUSIVE_TOOLS.find((tool) => tool.id === receipt.itemType)?.route as PageRoute || 'dashboard';
        navigate(route);
      } catch (error) {
        if (active) setReturnError(error instanceof Error ? error.message : 'Unable to verify payment.');
      } finally {
        if (active) setReturnBusy(false);
      }
    })();
    return () => { active = false; };
  }, [authReady, user, returnInfo, returnAttempt, refreshUserProfile, navigate, notify]);

  const openCheckout = (next: Purchase) => {
    if (busyRef.current) return;
    if (pendingPayment?.uid === user?.uid && pendingPayment) {
      notify('Check your previous Razorpay payment before opening a new checkout.', 'info');
      return;
    }
    setCheckoutError('');
    setPurchase(next);
  };

  const startCheckout = async () => {
    if (!purchase || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setCheckoutError('');
    let handedToGateway = false;
    try {
      if (!user) {
        await signInWithGoogle();
        return;
      }
      const buyer = user;
      const token = await buyer.getIdToken();
      const quote = purchase;

      // Razorpay is the primary gateway; Stripe stays as a fallback.
      if (gateway === 'razorpay') {
        const Razorpay = await loadRazorpayCheckout();
        const order = quote.razorpayOrder ?? await paymentRequest<RazorpayOrderResponse>(
          '/api/payments/razorpay/order', token, {
            itemType: quote.itemType, pageQuantity: quote.pageQuantity, expectedAmountInr: quote.amount,
            expectedCredits: quote.expectedCredits, expectedDays: quote.expectedDays,
          }, AbortSignal.timeout(25_000),
        );
        try {
          openRazorpay(Razorpay, order, buyer);
          handedToGateway = true;
        } catch {
          setPurchase({ ...quote, razorpayOrder: order });
          throw new Error('Unable to open Razorpay Checkout. Please try again.');
        }
        return;
      }

      let stripeQuote = purchase;
      if (!stripeQuote.checkoutId) {
        const result = await paymentRequest<{ checkoutId: string; amountInr: number; validityLabel: string }>(
          '/api/payments/create-checkout', token, {
            itemType: stripeQuote.itemType, pageQuantity: stripeQuote.pageQuantity, expectedAmountInr: stripeQuote.amount,
            expectedCredits: stripeQuote.expectedCredits, expectedDays: stripeQuote.expectedDays,
          },
        );
        stripeQuote = { ...stripeQuote, checkoutId: result.checkoutId, amount: result.amountInr, details: result.validityLabel };
        setPurchase(stripeQuote);
      }
      const { url } = await paymentRequest<{ url: string }>('/api/payments/stripe/create-session', token, {
        checkoutId: stripeQuote.checkoutId,
      });
      window.location.assign(url);
    } catch (error) {
      setCheckoutError(error instanceof Error ? error.message : 'Unable to open checkout.');
    } finally {
      // Busy stays on while the Razorpay modal owns the screen; it is released
      // by the verify or dismiss handler so a second order can never be opened.
      if (!handedToGateway) {
        busyRef.current = false;
        setBusy(false);
      }
    }
  };

  const releaseCheckout = () => {
    busyRef.current = false;
    setBusy(false);
  };

  const verifyRazorpay = async (buyer: NonNullable<typeof user>, response: RazorpayPayment) => {
    try {
      const receipt = await paymentRequest<RazorpayVerifyResponse>(
        '/api/payments/razorpay/verify', await buyer.getIdToken(), response, AbortSignal.timeout(25_000),
      );
      if (receipt.status !== 'Confirmed') {
        if (receipt.status === 'Refunded' || receipt.status === 'Failed' || receipt.status === 'Cancelled') {
          setPendingPayment(null);
          notify(`Razorpay payment status: ${receipt.status.toLowerCase()}.`, 'info');
        } else {
          notify('Payment confirmation is pending. Check again before paying a second time.', 'info');
        }
        return;
      }
      setPendingPayment(null);
      await refreshUserProfile().catch(() => {});
      notify(`Payment confirmed for ${receipt.itemName}.`, 'success');
      const route: PageRoute =
        receipt.itemType === 'human_review' ? 'human-review' :
        receipt.itemType === 'document_rescue' ? 'document-rescue' :
        EXCLUSIVE_TOOLS.find((tool) => tool.id === receipt.itemType)?.route as PageRoute || 'dashboard';
      navigate(route);
    } catch {
      notify('Payment could not be confirmed yet. Check the same payment before trying again.', 'error');
    } finally {
      releaseCheckout();
    }
  };

  const openRazorpay = (Razorpay: RazorpayConstructor, order: RazorpayOrderResponse, buyer: NonNullable<typeof user>) => {
    let completed = false;
    let failed = false;
    let stalled = false;
    let renderTimer: number | undefined;
    const stopRenderTimer = () => window.clearTimeout(renderTimer);
    const checkout = new Razorpay({
      key: order.keyId,
      amount: order.amountPaise,
      currency: order.currency,
      name: 'DociPDF',
      description: `${order.itemName} — ${order.validityLabel}`,
      order_id: order.razorpayOrderId,
      prefill: { email: buyer.email || '', name: buyer.displayName || '' },
      notes: { checkoutId: order.checkoutId },
      theme: { color: '#400847' },
      handler: (response: RazorpayPayment) => {
        if (completed) return;
        completed = true;
        stopRenderTimer();
        setCheckoutStalled(false);
        setPendingPayment({ uid: buyer.uid, response });
        void verifyRazorpay(buyer, response);
      },
      modal: {
        ondismiss: () => {
          if (completed) return;
          completed = true;
          stopRenderTimer();
          if (stalled) return;
          releaseCheckout();
          notify(failed
            ? 'Payment failed. You can try again from Pricing.'
            : 'Checkout closed. Your existing balance is unchanged.', failed ? 'error' : 'info');
        },
      },
    });
    // The SDK emits render when its iframe replaces the parent-page spinner.
    checkout.on('render', stopRenderTimer);
    checkout.on('payment.failed', () => { failed = true; });

    // Native modal dialogs occupy the browser top layer and make the rest of
    // the document inert. Release that layer synchronously before SDK open().
    dialog.current?.close();
    setPurchase(null);
    renderTimer = window.setTimeout(() => {
      stalled = true;
      // If the iframe is unreachable, it cannot respond to close(). A native
      // dialog still works above the SDK overlay and its inert page content.
      setCheckoutStalled(true);
      checkout.close();
    }, checkoutRenderTimeoutMs);
    checkoutRenderTimer.current = renderTimer;
    try {
      checkout.open();
    } catch (error) {
      stopRenderTimer();
      throw error;
    }
  };

  const annualBetterValue = pricing.businessYearlyPrice / pricing.annualCredits <
    pricing.businessMonthlyPrice / pricing.monthlyCredits;
  const plans = [
    { name: 'Free Starter', price: 0, unit: 'to start', intro: 'For occasional PDF tasks', perks: [`${platformConfig.freeStarterCredits} welcome credits`, 'Selected basic PDF tools'], cta: 'Start free' },
    { name: 'Pay as you go', price: perPage, unit: 'per page', intro: 'For a one-time project', perks: ['Choose your page quantity', 'Pages stay available until used'], cta: 'Calculate total' },
    {
      name: 'Monthly', price: pricing.businessMonthlyPrice, unit: `for ${platformConfig.monthlyValidityDays} days`, intro: 'For everyday PDF work',
      perks: [`${pricing.monthlyCredits} processing credits`, 'Standard PDF tools'], cta: 'Choose Monthly',
      itemType: 'business_monthly' as const, expectedCredits: pricing.monthlyCredits, expectedDays: platformConfig.monthlyValidityDays,
    },
    {
      name: 'Annual', price: pricing.businessYearlyPrice, unit: `for ${platformConfig.yearlyValidityDays} days`, intro: 'For frequent or advanced work',
      perks: [`${pricing.annualCredits} processing credits`, 'Standard tools and advanced suites'], cta: 'Choose Annual',
      itemType: 'business_yearly' as const, expectedCredits: pricing.annualCredits, expectedDays: platformConfig.yearlyValidityDays,
    },
  ];

  return (
    <div className="bg-[#fcfafc] text-[#400847]">
      <header className="border-b border-[#eadfeb] bg-[#f6ecf6]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-5 px-4 py-7 sm:px-7 sm:py-9">
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-5xl">DociPDF pricing</h1>
            <p className="mt-2 max-w-xl text-sm leading-6 text-[#604d63] sm:text-base">
              Start free, buy pages as needed, or choose a fixed-term plan. Every purchase is one-time.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-xs font-semibold text-[#604d63]">Display currency</span>
            <UnifiedSelect value={currency} onChange={(value) => setCurrency(value as CurrencyCode)}
              options={toOptions(exchangeState.supportedCurrencies)} aria-label="Display currency" className="min-w-24" />
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-7xl space-y-7 px-4 py-6 sm:px-7 sm:py-8">
        {pendingPayment && user?.uid === pendingPayment.uid && (
          <div role="status" className={`${panel} flex flex-wrap items-center justify-between gap-3 p-4 text-sm`}>
            <p>{busy ? 'Checking your Razorpay payment…' : 'Your previous Razorpay payment still needs confirmation.'}</p>
            <button type="button" className={secondary} disabled={busy} onClick={() => {
              if (busyRef.current) return;
              busyRef.current = true;
              setBusy(true);
              void verifyRazorpay(user, pendingPayment.response);
            }}>Check payment again</button>
          </div>
        )}

        {returnInfo.has('checkout') && (
          <div className={`${panel} flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm`}>
            <p role={returnError ? 'alert' : 'status'}>{returnError || (returnInfo.get('checkout') === 'cancelled'
              ? 'Checkout closed. Your existing balance is unchanged.'
              : returnBusy || !authReady ? 'Checking your Stripe payment…' : 'Sign in with the account used during checkout.')}</p>
            {returnInfo.get('checkout') === 'success' && authReady && !user && (
              <button className={secondary} onClick={signInWithGoogle}>Sign in</button>
            )}
            {returnError && user && <button className={secondary} onClick={() => setReturnAttempt((attempt) => attempt + 1)}>Check payment again</button>}
            {returnInfo.get('checkout') === 'cancelled' && <button className="px-2 py-2 font-semibold" onClick={() => {
              window.history.replaceState(window.history.state, '', '/pricing');
              setReturnInfo(new URLSearchParams());
            }}>Dismiss</button>}
          </div>
        )}

        {userProfile && (
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-[#eadfeb] bg-white px-4 py-3 text-sm">
            <strong>Your balance</strong>
            <span className="text-[#604d63]">{Math.max(0, (userProfile.freeCreditsTotal ?? platformConfig.freeStarterCredits) - userProfile.freeJobsUsed)} welcome credits</span>
            <span className="text-[#604d63]">{userProfile.subscriptionCredits ?? 0} plan credits</span>
            <span className="text-[#604d63]">{userProfile.pageAllowance ?? userProfile.paidCreditsBalance ?? 0} purchased pages</span>
            <button className="font-semibold underline underline-offset-4 sm:ml-auto" onClick={() => navigate('dashboard')}>Account overview</button>
          </div>
        )}

        <section aria-label="Plans" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {plans.map((plan, index) => {
            const payAsYouGo = index === 1;
            const annual = index === 3;
            const cardTone = annual ? 'border-[#400847] bg-[#400847] text-white'
              : payAsYouGo ? 'border-[#dfbde0] bg-[#F1D7EE]'
                : 'border-[#e9dfea] bg-white';
            const detailTone = annual ? 'text-[#f2dfee]' : 'text-[#604d63]';

            return (
              <article key={plan.name} ref={annual ? annualCard : undefined}
                className={`flex min-w-0 flex-col rounded-2xl border p-5 ${cardTone}`}>
                <div className="flex min-h-7 flex-wrap items-center justify-between gap-x-2 gap-y-1">
                  <h2 className="font-display text-lg font-bold">{plan.name}</h2>
                  {annual && <span className="rounded-md bg-[#C83D00] px-2 py-1 text-xs font-bold text-white">{annualBetterValue ? 'Best price per credit' : 'Advanced access'}</span>}
                </div>
                <p className={`mt-1 text-sm ${detailTone}`}>{plan.intro}</p>
                <p className="mt-4 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <span className="font-display text-3xl font-extrabold tracking-tight tabular-nums">{inr(plan.price)}</span>{' '}
                  <span className={`text-xs font-medium ${detailTone}`}>{plan.unit}</span>
                </p>
                {hasEstimate && <p className={`text-xs ${detailTone}`}>≈ {formatInrPrice(plan.price)} {currency}</p>}
                <ul className={`mb-5 mt-4 flex-1 space-y-2 border-t pt-4 text-sm ${annual ? 'border-[#6b3671] text-[#fff6fd]' : payAsYouGo ? 'border-[#dfbde0] text-[#513a55]' : 'border-[#eee5ee] text-[#513a55]'}`}>
                  {plan.perks.map((perk) => (
                    <li key={perk} className="flex items-start gap-2">
                      <Check size={16} className={`mt-0.5 shrink-0 ${annual ? 'text-[#F1D7EE]' : 'text-[#79357f]'}`} aria-hidden="true" />{perk}
                    </li>
                  ))}
                </ul>
                {payAsYouGo ? (
                  <a href="#page-calculator" onClick={(event) => {
                    event.preventDefault();
                    document.getElementById('page-quantity')?.focus();
                    document.getElementById('page-calculator')?.scrollIntoView({ block: 'center' });
                  }} className={primary}>{plan.cta}<ArrowDown size={15} aria-hidden="true" /></a>
                ) : (
                  <button className={annual
                    ? 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#C83D00] px-4 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#A63200] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white'
                    : secondary} onClick={() => {
                    const itemType = plan.itemType;
                    if (itemType) {
                      openCheckout({
                        itemType, name: plan.name, amount: plan.price, details: plan.perks[0] + ' · ' + plan.unit,
                        expectedCredits: plan.expectedCredits, expectedDays: plan.expectedDays,
                      });
                    } else if (user) navigate('tools');
                    else void signInWithGoogle();
                  }}>{index === 0 && user ? 'Explore tools' : plan.cta}<ArrowRight size={15} aria-hidden="true" /></button>
                )}
              </article>
            );
          })}
        </section>

        <section id="page-calculator" aria-labelledby="page-calculator-title"
          className="scroll-mt-24 overflow-hidden rounded-2xl border border-[#e5d5e8] bg-[#f3eaf5]">
          <div className="grid gap-5 p-4 sm:p-6 lg:grid-cols-[0.9fr_1.2fr_1fr] lg:items-center lg:gap-8">
            <div>
              <span className="mb-3 grid size-11 place-items-center rounded-xl bg-[#e7d6ed] text-[#663c70]" aria-hidden="true"><FileStack size={21} /></span>
              <h2 id="page-calculator-title" className="font-display text-2xl font-extrabold tracking-tight">Buy PDF pages</h2>
              <p className="mt-2 max-w-sm text-sm leading-6 text-[#58445e]">Only input PDF pages processed successfully count against this balance.</p>
            </div>
            <div className="min-w-0">
              <label htmlFor="page-quantity" className="text-sm font-bold">Page quantity</label>
              <div className="mt-2 flex min-h-12 rounded-xl border border-[#d9c6dc] bg-[#fffcff]">
                <button type="button" className="grid w-12 shrink-0 place-items-center rounded-s-xl text-[#512057] hover:bg-[#e9dbed] disabled:opacity-35" aria-label="Remove one page"
                  disabled={pages <= minimum} onClick={() => setQuantity(String(clampPageQuantity(pages - 1, minimum, maximum)))}><Minus size={18} /></button>
                <input id="page-quantity" className="w-full min-w-0 border-x border-[#e6d9e8] bg-transparent text-center text-lg font-extrabold tabular-nums"
                  type="text" inputMode="numeric" value={quantity} maxLength={7} aria-invalid={!validQuantity}
                  aria-describedby="page-quantity-range" onChange={(event) => {
                    if (/^\d*$/.test(event.target.value)) setQuantity(event.target.value);
                  }} />
                <button type="button" className="grid w-12 shrink-0 place-items-center rounded-e-xl text-[#512057] hover:bg-[#e9dbed] disabled:opacity-35" aria-label="Add one page"
                  disabled={pages >= maximum} onClick={() => setQuantity(String(clampPageQuantity(pages + 1, minimum, maximum)))}><Plus size={18} /></button>
              </div>
              <p id="page-quantity-range" className={`mt-2 text-xs ${validQuantity ? 'text-[#58445e]' : 'font-semibold text-red-800'}`}>
                Enter {minimum.toLocaleString()}–{maximum.toLocaleString()} pages.
              </p>
              <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Page quantity presets">
                {[10, 20, 50, 100].filter((value) => value >= minimum && value <= maximum).map((value) => (
                  <button type="button" key={value} aria-pressed={pages === value} onClick={() => setQuantity(String(value))}
                    className="min-h-10 rounded-lg border border-[#d9c6dc] px-3 text-xs font-bold tabular-nums hover:bg-[#e9dbed] aria-pressed:border-[#6d4475] aria-pressed:bg-[#56315d] aria-pressed:text-white">{value}</button>
                ))}
              </div>
            </div>
            <div className="rounded-xl bg-[#38243e] p-4 text-[#fff7ff] sm:p-5">
              <p className="text-sm font-semibold text-[#ead9ed]">One-time total</p>
              <p className="mt-1 break-words font-display text-3xl font-extrabold tracking-tight tabular-nums" aria-live="polite">{total === null ? '—' : inr(total)}</p>
              <p className="mt-1 text-xs leading-5 text-[#ead9ed]">{validQuantity ? `${pages.toLocaleString()} × ${inr(perPage)} per page` : `${inr(perPage)} per page`}</p>
              <button type="button" className="mt-4 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#f3dbef] px-3 py-2 text-sm font-bold text-[#402346] hover:bg-[#fff0fb] disabled:opacity-45" disabled={total === null} onClick={() => {
                if (total !== null) openCheckout({ itemType: 'pay_as_you_go', name: `${pages.toLocaleString()} PDF pages`, amount: total, details: `${inr(perPage)} per input page`, pageQuantity: pages });
              }}>Review page purchase <ArrowRight className="size-4 shrink-0" aria-hidden="true" /></button>
            </div>
          </div>
        </section>

        <section className={`${panel} overflow-hidden`} aria-labelledby="plan-access-title">
          <div className="flex items-center gap-3 border-b border-[#eadddf] bg-[#f8efed] px-4 py-4 sm:px-6">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#f0ded9] text-[#783d44]" aria-hidden="true"><Layers3 size={20} /></span>
            <h2 id="plan-access-title" className="font-display text-xl font-extrabold tracking-tight">Compare plan access</h2>
          </div>
          <dl className="grid grid-cols-1 gap-px bg-[#eee3ef] sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'Free Starter', details: 'Selected basic PDF tools with welcome credits.', icon: Sparkles },
              { label: 'Pay as you go', details: 'Eligible tools use purchased input pages.', icon: FileStack },
              { label: 'Monthly', details: pricing.monthlyRestrictionEnabled ? 'Standard tools, ordinary OCR and basic diagnostics.' : 'Standard tools, advanced OCR and advanced diagnostics.', icon: FileText },
              { label: 'Annual', details: 'Standard tools, advanced OCR and advanced diagnostics.', icon: Check },
            ].map(({ label, details, icon: Icon }) => (
              <div className={`p-4 sm:p-5 ${label === 'Annual' ? 'bg-[#f7edf8]' : 'bg-[#fffdfd]'}`} key={label}>
                <dt className="flex items-center gap-2 text-sm font-extrabold"><Icon size={16} className="shrink-0 text-[#743e7d]" aria-hidden="true" />{label}</dt>
                <dd className="mt-2 text-sm leading-6 text-[#58445e]">{details}</dd>
                {label === 'Monthly' && pricing.monthlyRestrictionEnabled && (
                  <dd className="mt-2 flex items-start gap-1.5 text-xs font-semibold leading-5 text-[#72446f]"><Lock size={13} className="mt-0.5 shrink-0" aria-hidden="true" />Advanced OCR and diagnostics are locked</dd>
                )}
              </div>
            ))}
          </dl>
          <p className="flex items-start gap-2 border-t border-[#eee5ee] bg-[#f9f4fa] px-4 py-3 text-sm text-[#58445e] sm:px-6">
            <Lock size={15} className="mt-0.5 shrink-0" aria-hidden="true" />Exclusive tools and repair services are purchased separately on every plan.
          </p>
        </section>

        <section className="rounded-2xl border border-[#e6dce9] bg-[#f9f4fa] p-4 sm:p-6" aria-labelledby="credit-level-title">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#eee1f1] text-[#6a3974]" aria-hidden="true"><Coins size={20} /></span>
            <div>
              <h2 id="credit-level-title" className="font-display text-xl font-extrabold tracking-tight">Processing credit costs</h2>
              <p className="mt-1 text-sm text-[#58445e]">Credit-based tools show the cost before you run them.</p>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
            {CREDIT_LEVEL_ORDER.map((level, index) => (
              <div key={level} className={`min-w-0 rounded-xl border border-[#eadfec] px-3 py-3 sm:px-4 ${['bg-[#fffdfd]', 'bg-[#f7edf8]', 'bg-[#f0e4f3]', 'bg-[#e9daee]'][index]}`}>
                <dt className="text-sm font-bold">{CREDIT_LEVELS[level].label}</dt>
                <dd className="mt-1 font-display text-xl font-extrabold tabular-nums">{pricing.creditLevelCosts[level]} <span className="font-body text-xs font-semibold text-[#58445e]">cr</span></dd>
              </div>
            ))}
          </dl>
        </section>

        <section id="exclusive" className="scroll-mt-24 rounded-2xl border border-[#ded2e5] bg-[#ede3f1] p-4 sm:p-6" aria-labelledby="exclusive-title">
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-[#55315f] text-[#fff5ff]" aria-hidden="true"><Sparkles size={19} /></span>
            <div>
              <h2 id="exclusive-title" className="font-display text-xl font-extrabold tracking-tight">Exclusive Intelligence tools</h2>
              <p className="mt-1 text-sm leading-6 text-[#58445e]">One purchase per use. These tools use neither credits nor purchased pages.</p>
            </div>
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            {EXCLUSIVE_TOOLS.map((tool) => {
              const Icon = exclusiveIcons[tool.id];
              const amount = pricing.exclusivePrices[tool.id] ?? tool.priceInr;
              const itemType = tool.id === 'human_document_review' ? 'human_review' : tool.id;
              return (
                <article key={tool.id} id={`purchase-${tool.id}`} className="flex min-w-0 scroll-mt-24 flex-col rounded-xl border border-[#e1d2e6] bg-[#fffaff] p-4">
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#efe2f2] text-[#6c3c76]" aria-hidden="true"><Icon size={18} /></span>
                    <strong className="min-w-0 break-words text-end font-display text-sm font-extrabold tabular-nums">{inr(amount)}</strong>
                  </div>
                  <h3 className="mt-3 font-display text-sm font-extrabold leading-5">{tool.itemName}</h3>
                  <p className="mb-4 mt-2 flex-1 text-sm leading-5 text-[#58445e]">{tool.description}</p>
                  <button type="button" className="flex min-h-11 w-full items-center justify-between gap-2 rounded-lg border border-[#e1d2e6] bg-[#f6edf7] px-2.5 text-start text-xs font-bold text-[#51265a] hover:bg-[#eddef0]"
                    aria-label={`Review purchase for ${tool.itemName}`}
                    onClick={() => openCheckout({ itemType, name: tool.itemName, amount, details: tool.unitLabel })}>
                    Review purchase <ArrowRight size={14} className="shrink-0" aria-hidden="true" />
                  </button>
                </article>
              );
            })}
          </div>
        </section>

        <section id="repairs" className="scroll-mt-24" aria-labelledby="repairs-title">
          <h2 id="repairs-title" className="font-display text-xl font-bold">Document repair services</h2>
          <p className="mt-1 text-sm text-[#604d63]">Choose a one-time repair service for your document.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {ADDON_SERVICES.filter((item) => item.itemType !== 'human_review').map((item) => {
              const amount = pricing.addonPrices[item.itemType] ?? item.priceInr;
              return (
                <article key={item.itemType} className={`${panel} flex min-w-0 flex-col p-4`}>
                  <div className="flex items-start justify-between gap-3">
                    <h3 className="font-display font-bold">{item.itemName}</h3>
                    <strong className="shrink-0 tabular-nums">{inr(amount)}</strong>
                  </div>
                  <p className="mb-3 mt-2 flex-1 text-sm leading-5 text-[#604d63]">{item.description}</p>
                  {item.itemType !== 'document_rescue' ? (
                    <a href="/contact" className={`${secondary} self-start`}>Request service <ArrowRight size={14} aria-hidden="true" /></a>
                  ) : (
                    <button className={`${secondary} self-start`} onClick={() => openCheckout({
                      itemType: item.itemType, name: item.itemName, amount, details: 'One-time service',
                    })}>Review purchase <ArrowRight size={14} aria-hidden="true" /></button>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        <p className="flex items-start gap-2 text-sm text-[#604d63]"><ShieldCheck size={17} className="shrink-0" aria-hidden="true" />
          Checkout charges are in INR. Monthly and Annual plans are renewed manually.
        </p>
      </div>

      <dialog ref={dialog} aria-labelledby="pricing-checkout-title"
        className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-white p-0 text-[#400847] shadow-xl backdrop:bg-[#251128]/65"
        onCancel={(event) => { event.preventDefault(); if (!busy) setPurchase(null); }}>
        {purchase && (
          <div className="p-5 sm:p-6">
            <header className="flex items-start justify-between gap-3">
              <div>
                <h2 id="pricing-checkout-title" className="font-display text-xl font-bold">Review your purchase</h2>
                <p className="mt-1 text-sm text-[#604d63]">One-time payment in INR</p>
              </div>
              <button type="button" className="grid size-10 shrink-0 place-items-center rounded-lg hover:bg-[#f7eff7]" disabled={busy}
                onClick={() => setPurchase(null)} aria-label="Close checkout"><X size={20} /></button>
            </header>
            <div className="my-4 space-y-1 rounded-xl bg-[#f7eff7] p-4">
              <p className="font-bold">{purchase.name}</p>
              <p className="text-sm text-[#604d63]">{purchase.details}</p>
              <div className="mt-3 flex justify-between border-t border-[#dfd2e1] pt-3 text-sm">
                <span>Total due</span><strong className="tabular-nums">{inr(purchase.amount)}</strong>
              </div>
            </div>
            {checkoutError && <p role="alert" className="mb-3 flex items-start gap-2 rounded-lg bg-red-50 p-3 text-sm text-red-900"><CircleAlert size={17} className="shrink-0" />{checkoutError}</p>}
            {paymentStatus === 'test' && <p className="mb-3 text-sm text-[#604d63]">{gateway === 'razorpay' ? 'Razorpay' : 'Stripe'} test mode. No real payment will be collected.</p>}
            {(paymentStatus === 'off' || purchase.amount <= 0) && <p role="status" className="mb-3 text-sm text-[#604d63]">Online checkout is currently unavailable. Please try again later.</p>}
            <button className={`${primary} w-full`} disabled={busy || !authReady || paymentStatus === 'off' || paymentStatus === 'loading' || purchase.amount <= 0} onClick={startCheckout}>
              <CreditCard size={16} aria-hidden="true" />{busy || !authReady || paymentStatus === 'loading' ? 'Please wait…' : paymentStatus === 'off' ? 'Checkout unavailable' : !user ? 'Sign in to continue' : gateway === 'razorpay' ? 'Continue to Razorpay' : 'Continue to Stripe'}
            </button>
          </div>
        )}
      </dialog>
      {checkoutStalled && createPortal(<dialog
        ref={recoveryDialog}
        aria-labelledby="pricing-checkout-recovery-title"
        aria-describedby="pricing-checkout-recovery-detail"
        className="fixed inset-0 m-auto w-[calc(100%-2rem)] max-w-md rounded-2xl bg-white p-5 text-[#400847] shadow-xl backdrop:bg-[#251128]/65 sm:p-6"
        onCancel={(event) => event.preventDefault()}
      >
        <CircleAlert size={24} className="mb-3 text-[#a34310]" aria-hidden="true" />
        <h2 id="pricing-checkout-recovery-title" className="font-display text-xl font-bold">Razorpay checkout didn’t load</h2>
        <p id="pricing-checkout-recovery-detail" className="my-3 text-sm leading-relaxed text-[#604d63]">
          The payment form didn’t respond. Reload Pricing to try again. If it still doesn’t open, try a different connection.
        </p>
        <a href={new URL('/pricing', window.location.origin).href} className={`${primary} w-full`}>
          Reload Pricing
        </a>
      </dialog>, document.body)}
    </div>
  );
};
