import React, { createContext, useContext, useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { User, getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
import { doc, getDoc, getDocFromServer, increment, onSnapshot, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { OperationType, auth, db, googleProvider, handleFirestoreError } from '../firebase';
import { toUserFacingError } from '../utils/userFacingError';
import {
  FREE_CREDITS_ALLOWANCE,
  computeRemainingDays,
  formatInrNumber,
  isBusinessPlan,
  isYearlyBusinessTier,
} from '../data/pricingCatalog';
import {
  creditCostForTool,
  creditLevelForTool,
  evaluateToolAccess,
  exclusiveToolIdFor,
} from '../data/toolAccess';
import { TOOLS_CATALOG } from '../data/toolsCatalog';
import { formatLocaleDate, translate } from '../i18n';
import {
  getSeoPage,
  getSeoPageForTool,
  getSeoPageForRoute,
  pathForRoute,
  resolvePath,
} from '../seo/routes';
import type {
  CurrencyCode,
  CreditTransaction,
  DocumentVersionSnapshot,
  ExchangeRatesResponse,
  PageRoute,
  PlatformConfigSettings,
  PricingOverrides,
  UserProfile,
} from '../types';

interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  text: string;
}

export interface EntitlementState {
  isAdmin: boolean;
  hasUnlimitedPlan: boolean;
  isYearlyBusiness: boolean;
  isExpiredPlan: boolean;
  planId: 'admin' | 'free' | 'business' | 'business_monthly' | 'business_yearly';
  remainingDays: number;
  totalValidityDays: number;
  freeTotal: number;
  freeUsed: number;
  freeRemaining: number;
  /** Purchased Pay-as-you-go balance, measured in pages. */
  paidCreditsBalance: number;
  /** Alias of `paidCreditsBalance` — pages, never mixed with credits. */
  pageAllowance: number;
  /** Processing credits left on the active subscription. */
  subscriptionCredits: number;
  /** Processing credits granted when the subscription activated. */
  subscriptionCreditsTotal: number;
  /** Free + subscription credits (what a credit-based tool is charged from). */
  totalCreditsRemaining: number;
  /** Remaining per-use purchases for the five Exclusive Intelligence tools. */
  exclusiveUses: Record<string, number>;
  /** Annual tier is the only plan that unlocks the advanced tool groups. */
  hasAdvancedTools: boolean;
  /** True while a Monthly or Annual subscription is active. */
  hasActiveSubscription: boolean;
  isAnnualPlan: boolean;
  maxFileSizeMb: number;
  canProcess: boolean;
  blockReason: 'none' | 'guest_exhausted' | 'credits_exhausted';
}

const DEFAULT_PLATFORM_CONFIG: PlatformConfigSettings = {
  freeStarterCredits: FREE_CREDITS_ALLOWANCE,
  standardMaxFileSizeMb: 50,
  businessMaxFileSizeMb: 100,
  monthlyValidityDays: 30,
  yearlyValidityDays: 365,
  maintenanceNotice: '',
};

const GUEST_USES_STORAGE_KEY = 'docipdf_guest_uses';

interface AppContextValue {
  page: PageRoute;
  selectedToolId: string;
  pricingHighlight: 'business' | null;
  clearPricingHighlight: () => void;
  navigate: (page: PageRoute, toolId?: string, options?: { highlight?: 'business' }) => void;
  user: User | null;
  userProfile: UserProfile | null;
  refreshUserProfile: () => Promise<void>;
  authReady: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  currency: CurrencyCode;
  setCurrency: (c: CurrencyCode) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  formatDate: (
    dateInput: string | Date | { seconds: number } | null | undefined,
    options?: Intl.DateTimeFormatOptions
  ) => string;
  platformConfig: PlatformConfigSettings;
  pricingOverrides: PricingOverrides | null;
  refreshPricingOverrides: () => Promise<void>;
  entitlement: EntitlementState;
  exchangeState: ExchangeRatesResponse;
  formatPrice: (usdAmount: number) => string;
  formatInrPrice: (inrAmount: number) => string;
  convertUsd: (usdAmount: number) => number;
  recordProcessingJob: (params: {
    toolId: string;
    toolName: string;
    fileName: string;
    originalSize: number;
    outputSize: number;
    summary: string;
    /** Input pages actually processed — drives Pay-as-you-go page deduction. */
    inputPages?: number;
    /** Record history only — never deduct a balance (follow-up step of an already-charged use). */
    skipCharge?: boolean;
  }) => Promise<void>;
  sharedFile: File | null;
  setSharedFile: (f: File | null) => void;
  versions: DocumentVersionSnapshot[];
  pushVersion: (snap: DocumentVersionSnapshot) => void;
  clearVersions: () => void;
  toasts: ToastMessage[];
  notify: (text: string, type?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const CURRENCY_LOCALES: Record<CurrencyCode, string> = {
  USD: 'en-US',
  INR: 'en-IN',
  EUR: 'de-DE',
  GBP: 'en-GB',
  CAD: 'en-CA',
  AUD: 'en-AU',
  SGD: 'en-SG',
  AED: 'en-AE',
  SAR: 'en-SA',
  JPY: 'ja-JP',
  CNY: 'zh-CN',
  MYR: 'ms-MY',
  IDR: 'id-ID',
  BRL: 'pt-BR',
  CHF: 'de-CH',
};

const DEFAULT_SUPPORTED_CURRENCIES: CurrencyCode[] = [
  'USD', 'INR', 'EUR', 'GBP', 'CAD', 'AUD', 'SGD',
  'AED', 'SAR', 'JPY', 'CNY', 'MYR', 'IDR', 'BRL', 'CHF',
];

function normalizeLoadedProfile(raw: UserProfile): UserProfile {
  return {
    ...raw,
    freeCreditsTotal: typeof raw.freeCreditsTotal === 'number' ? raw.freeCreditsTotal : FREE_CREDITS_ALLOWANCE,
    freeJobsUsed: typeof raw.freeJobsUsed === 'number' ? raw.freeJobsUsed : 0,
    paidCreditsBalance: typeof raw.paidCreditsBalance === 'number' ? raw.paidCreditsBalance : 0,
    // Older records stored the page balance only in `paidCreditsBalance`.
    pageAllowance:
      typeof raw.pageAllowance === 'number'
        ? raw.pageAllowance
        : typeof raw.paidCreditsBalance === 'number'
          ? raw.paidCreditsBalance
          : 0,
    subscriptionCredits:
      typeof raw.subscriptionCredits === 'number' ? raw.subscriptionCredits : 0,
    subscriptionCreditsTotal:
      typeof raw.subscriptionCreditsTotal === 'number' ? raw.subscriptionCreditsTotal : 0,
    exclusiveUses: raw.exclusiveUses && typeof raw.exclusiveUses === 'object' ? raw.exclusiveUses : {},
    subscriptionStatus:
      raw.subscriptionStatus || (isBusinessPlan(raw.plan) ? 'active' : 'none'),
    subscriptionActivatedAt: raw.subscriptionActivatedAt || '',
    subscriptionExpiresAt: raw.subscriptionExpiresAt || '',
    subscriptionAutoRenew: false,
  };
}

function readGuestUses(): number {
  try {
    const val = Number(window.localStorage.getItem(GUEST_USES_STORAGE_KEY) || '0');
    return Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;
  } catch {
    return 0;
  }
}

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Route state is derived from the URL path so every page has a real,
  // shareable, crawlable address (e.g. /pricing, /merge-pdf).
  const initialResolution = (() => {
    try {
      return resolvePath(window.location.pathname);
    } catch {
      return { page: 'home' as PageRoute, toolId: undefined, seo: null, known: false };
    }
  })();

  const [page, setPage] = useState<PageRoute>(initialResolution.page);
  const [selectedToolId, setSelectedToolId] = useState<string>(
    initialResolution.toolId || 'merge-pdf'
  );
  const [pricingHighlight, setPricingHighlight] = useState<'business' | null>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('highlight') === 'business' ? 'business' : null;
  });

  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const [currency, setCurrencyState] = useState<CurrencyCode>('INR');

  const [guestUses, setGuestUses] = useState<number>(() => readGuestUses());
  const [platformConfig, setPlatformConfig] = useState<PlatformConfigSettings>(DEFAULT_PLATFORM_CONFIG);
  const [pricingOverrides, setPricingOverrides] = useState<PricingOverrides | null>(null);

  // Load admin-managed pricing (prices, credit costs, permissions).
  const refreshPricingOverrides = useCallback(async () => {
    try {
      const resp = await fetch('/api/pricing');
      const data = await resp.json();
      if (data?.pricing) setPricingOverrides(data.pricing as PricingOverrides);
    } catch {
      // Fall back to catalog defaults
    }
  }, []);

  useEffect(() => {
    void refreshPricingOverrides();
  }, [refreshPricingOverrides]);

  // Ref mirror so profile creation can read the admin free-credit allowance
  // without adding a dependency that would re-run the auth sync effect.

  const [exchangeState, setExchangeState] = useState<ExchangeRatesResponse>({
    available: false,
    base: 'USD',
    rates: null,
    suggestedCurrency: 'INR',
    supportedCurrencies: DEFAULT_SUPPORTED_CURRENCIES,
  });
  const ratesRef = useRef<Record<string, number> | null>(null);

  const [sharedFile, setSharedFile] = useState<File | null>(null);
  const [versions, setVersions] = useState<DocumentVersionSnapshot[]>([]);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (text: string, type: 'success' | 'error' | 'info' = 'info') => {
      // Error copy may come straight from a caught exception — always pass it
      // through the friendly filter so raw system/SDK text never reaches the UI.
      const safeText =
        type === 'error'
          ? toUserFacingError(text, 'Something did not work. Please try again in a moment.')
          : text;
      const id = `t_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.filter((toast) => toast.text !== safeText || toast.type !== type).slice(-2), { id, type, text: safeText }]);
      setTimeout(() => dismissToast(id), type === 'error' ? 9000 : 5500);
    },
    [dismissToast]
  );

  // Listen to public platform limits configuration
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'settings', 'platform'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<PlatformConfigSettings>;
          setPlatformConfig({
            freeStarterCredits:
              typeof data.freeStarterCredits === 'number'
                ? data.freeStarterCredits
                : DEFAULT_PLATFORM_CONFIG.freeStarterCredits,
            standardMaxFileSizeMb:
              typeof data.standardMaxFileSizeMb === 'number'
                ? data.standardMaxFileSizeMb
                : DEFAULT_PLATFORM_CONFIG.standardMaxFileSizeMb,
            businessMaxFileSizeMb:
              typeof data.businessMaxFileSizeMb === 'number'
                ? data.businessMaxFileSizeMb
                : DEFAULT_PLATFORM_CONFIG.businessMaxFileSizeMb,
            monthlyValidityDays:
              typeof data.monthlyValidityDays === 'number'
                ? data.monthlyValidityDays
                : DEFAULT_PLATFORM_CONFIG.monthlyValidityDays,
            yearlyValidityDays:
              typeof data.yearlyValidityDays === 'number'
                ? data.yearlyValidityDays
                : DEFAULT_PLATFORM_CONFIG.yearlyValidityDays,
            maintenanceNotice: typeof data.maintenanceNotice === 'string' ? data.maintenanceNotice : '',
          });
        }
      },
      () => {
        // Non-fatal fallback to defaults
      }
    );
    return () => unsub();
  }, []);

  const clearPricingHighlight = useCallback(() => {
    setPricingHighlight(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has('highlight')) {
      url.searchParams.delete('highlight');
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const navigate = useCallback(
    (nextPage: PageRoute, toolId?: string, options?: { highlight?: 'business' }) => {
      setPage(nextPage);
      if (toolId) setSelectedToolId(toolId);
      const nextHighlight = nextPage === 'pricing' && options?.highlight === 'business' ? 'business' : null;
      setPricingHighlight(nextHighlight);

      // Clean path routing: every public page has its own canonical URL.
      const targetPath =
        nextPage === 'blog-post' && toolId
          ? `/blog/${encodeURIComponent(toolId)}`
          : pathForRoute(nextPage, toolId);
      const params = new URLSearchParams(window.location.search);
      params.delete('page');
      params.delete('tool');
      if (nextHighlight) {
        params.set('highlight', nextHighlight);
      } else {
        params.delete('highlight');
      }
      const query = params.toString();
      const nextUrl = query ? `${targetPath}?${query}` : targetPath;

      if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
        window.history.pushState({}, '', nextUrl);
      }
      // Always jump instantly on a route change: a smooth scroll would leave
      // the page half-scrolled while the new route's loading panel mounts, so
      // the panel would slide up underneath the sticky header and be hidden
      // behind it. Instant scroll keeps the loader fully visible below the nav.
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    []
  );

  useEffect(() => {
    const onPopState = () => {
      const resolution = resolvePath(window.location.pathname);
      setPage(resolution.page);
      if (resolution.toolId) setSelectedToolId(resolution.toolId);
      const params = new URLSearchParams(window.location.search);
      setPricingHighlight(
        resolution.page === 'pricing' && params.get('highlight') === 'business' ? 'business' : null
      );
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  // Fetch live exchange rates on startup (never hardcoded)
  useEffect(() => {
    let active = true;
    fetch('/api/exchange-rates')
      .then((r) => r.json())
      .then((data: ExchangeRatesResponse) => {
        if (!active) return;
        ratesRef.current = data.rates;
        setExchangeState(data);
      })
      .catch(() => {
        if (!active) return;
        setExchangeState({
          available: false,
          base: 'USD',
          rates: null,
          suggestedCurrency: 'INR',
          supportedCurrencies: DEFAULT_SUPPORTED_CURRENCIES,
          error: 'Live currency conversion unavailable; displaying base INR prices.',
        });
      });
    return () => {
      active = false;
    };
  }, []);

  const syncProfileFromFirestore = useCallback(async (firebaseUser: User) => {
    const userRef = doc(db, 'users', firebaseUser.uid);
    const snap = await getDoc(userRef);
    const getWelcomeCredits = async () => {
      const settings = await getDocFromServer(doc(db, 'settings', 'platform'));
      return settings.data()?.freeStarterCredits ?? FREE_CREDITS_ALLOWANCE;
    };

    if (!snap.exists()) {
      const newProfile: UserProfile = {
        uid: firebaseUser.uid,
        displayName: firebaseUser.displayName || 'DociPDF User',
        email: firebaseUser.email || '',
        plan: 'free',
        freeCreditsTotal: await getWelcomeCredits(),
        freeJobsUsed: 0,
        paidCreditsBalance: 0,
        pageAllowance: 0,
        subscriptionCredits: 0,
        subscriptionCreditsTotal: 0,
        exclusiveUses: {},
        subscriptionStatus: 'none',
        subscriptionActivatedAt: '',
        subscriptionExpiresAt: '',
        subscriptionAutoRenew: false,
        preferredCurrency: 'INR',
        latestPaymentId: '',
      };
      await setDoc(userRef, {
        ...newProfile,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      if (auth.currentUser?.uid === firebaseUser.uid) setUserProfile(newProfile);
      return;
    }

    const raw = snap.data() as UserProfile;
    let normalized = normalizeLoadedProfile(raw);

    // Backfill credit & subscription fields once for legacy accounts
    if (
      typeof raw.freeCreditsTotal !== 'number' ||
      typeof raw.pageAllowance !== 'number' ||
      typeof raw.subscriptionCredits !== 'number' ||
      !raw.exclusiveUses
    ) {
      try {
        const welcomeCredits = typeof raw.freeCreditsTotal === 'number' ? raw.freeCreditsTotal : await getWelcomeCredits();
        await updateDoc(userRef, {
          freeCreditsTotal: welcomeCredits,
          paidCreditsBalance: normalized.paidCreditsBalance ?? 0,
          pageAllowance: normalized.pageAllowance ?? 0,
          subscriptionCredits: normalized.subscriptionCredits ?? 0,
          subscriptionCreditsTotal: normalized.subscriptionCreditsTotal ?? 0,
          exclusiveUses: normalized.exclusiveUses ?? {},
          subscriptionStatus: normalized.subscriptionStatus ?? 'none',
          subscriptionActivatedAt: normalized.subscriptionActivatedAt ?? '',
          subscriptionExpiresAt: normalized.subscriptionExpiresAt ?? '',
          subscriptionAutoRenew: false,
          updatedAt: serverTimestamp(),
        });
        normalized = { ...normalized, freeCreditsTotal: welcomeCredits };
      } catch {
        // Non-fatal fallback if rule rejects
      }
    }

    // Automatic timed plan expiry evaluation (manual one-time only — never renews, keeps paidCreditsBalance intact)
    if (
      isBusinessPlan(normalized.plan) &&
      normalized.subscriptionExpiresAt &&
      !Number.isNaN(new Date(normalized.subscriptionExpiresAt).getTime()) &&
      new Date(normalized.subscriptionExpiresAt).getTime() <= Date.now()
    ) {
      try {
        await updateDoc(userRef, {
          plan: 'free',
          subscriptionStatus: 'expired',
          subscriptionAutoRenew: false,
          updatedAt: serverTimestamp(),
        });
        normalized = {
          ...normalized,
          plan: 'free',
          subscriptionStatus: 'expired',
          subscriptionAutoRenew: false,
        };
      } catch {
        // Non-fatal
      }
    }

    if (auth.currentUser?.uid === firebaseUser.uid) setUserProfile(normalized);
    if (normalized.preferredCurrency && CURRENCY_LOCALES[normalized.preferredCurrency as CurrencyCode]) {
      setCurrencyState(normalized.preferredCurrency as CurrencyCode);
    }
  }, []);

  const refreshUserProfile = useCallback(async () => {
    if (!auth.currentUser) return;
    await syncProfileFromFirestore(auth.currentUser);
  }, [syncProfileFromFirestore]);

  // Firebase Auth listener
  useEffect(() => {
    let stopMembership: (() => void) | undefined;
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      stopMembership?.();
      setIsAdmin(false);
      setUser(firebaseUser);
      setUserProfile(null);
      setAuthReady(!firebaseUser?.emailVerified);

      if (!firebaseUser) return;
      if (firebaseUser.emailVerified) {
        stopMembership = onSnapshot(doc(db, 'admins', firebaseUser.uid), { includeMetadataChanges: true }, (membership) => {
          setIsAdmin(membership.exists() && !membership.metadata.fromCache);
          setAuthReady(true);
        }, () => {
          setIsAdmin(false);
          setAuthReady(true);
        });
      }
      void syncProfileFromFirestore(firebaseUser).catch(() => {
        console.error('Could not load account profile.');
      });
    });
    return () => {
      unsub();
      stopMembership?.();
    };
  }, [syncProfileFromFirestore]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify('Signed in to DociPDF.', 'success');
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      // Popup blocked → fall back to the full-window (redirect) flow so the
      // user can still sign in instead of hitting a dead end.
      if (/auth\/popup-blocked/i.test(code)) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return;
        } catch {
          /* fall through to the friendly message below */
        }
      }
      notify(toUserFacingError(err, 'Google sign-in cancelled.'), 'error');
    }
  }, [notify]);

  // Complete a sign-in that was handed off to the full-window redirect flow
  // (the fallback used when the browser blocks the Google popup).
  useEffect(() => {
    getRedirectResult(auth)
      .then((cred) => {
        if (cred?.user) notify('Signed in to DociPDF.', 'success');
      })
      .catch(() => {
        /* No pending redirect result — nothing to report. */
      });
  }, [notify]);

  const logout = useCallback(async () => {
    await signOut(auth);
    notify('Signed out safely.', 'info');
    navigate('home');
  }, [navigate, notify]);

  const setCurrency = useCallback(
    async (c: CurrencyCode) => {
      setCurrencyState(c);
      if (user) {
        try {
          await updateDoc(doc(db, 'users', user.uid), {
            preferredCurrency: c,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Non-fatal
        }
      }
    },
    [user]
  );

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => translate(key, vars),
    []
  );

  const formatDate = useCallback(
    (
      dateInput: string | Date | { seconds: number } | null | undefined,
      options?: Intl.DateTimeFormatOptions
    ) => formatLocaleDate(dateInput, options),
    []
  );

  const entitlement: EntitlementState = useMemo(() => {
    const exclusiveUses = userProfile?.exclusiveUses ?? {};

    if (isAdmin) {
      return {
        isAdmin: true,
        hasUnlimitedPlan: true,
        isYearlyBusiness: true,
        isExpiredPlan: false,
        planId: 'admin',
        remainingDays: 0,
        totalValidityDays: 0,
        freeTotal: userProfile?.freeCreditsTotal ?? platformConfig.freeStarterCredits,
        freeUsed: userProfile?.freeJobsUsed ?? 0,
        freeRemaining: 999999,
        paidCreditsBalance: 999999,
        pageAllowance: 999999,
        subscriptionCredits: 999999,
        subscriptionCreditsTotal: 999999,
        totalCreditsRemaining: 999999,
        exclusiveUses,
        hasAdvancedTools: true,
        hasActiveSubscription: true,
        isAnnualPlan: true,
        maxFileSizeMb: platformConfig.businessMaxFileSizeMb,
        canProcess: true,
        blockReason: 'none',
      };
    }

    const activeBusiness = Boolean(
      userProfile &&
        isBusinessPlan(userProfile.plan) &&
        userProfile.subscriptionStatus !== 'expired' &&
        (!userProfile.subscriptionExpiresAt ||
          new Date(userProfile.subscriptionExpiresAt).getTime() > Date.now())
    );
    const isYearly = Boolean(activeBusiness && isYearlyBusinessTier(userProfile?.plan));
    const remainingDays = activeBusiness ? computeRemainingDays(userProfile?.subscriptionExpiresAt) : 0;
    const totalValidityDays =
      userProfile?.plan === 'business_yearly'
        ? platformConfig.yearlyValidityDays
        : userProfile?.plan === 'business_monthly'
        ? platformConfig.monthlyValidityDays
        : 0;

    if (!user) {
      const freeTotal = platformConfig.freeStarterCredits;
      const freeRemaining = Math.max(0, freeTotal - guestUses);
      return {
        isAdmin: false,
        hasUnlimitedPlan: false,
        isYearlyBusiness: false,
        isExpiredPlan: false,
        planId: 'free',
        remainingDays: 0,
        totalValidityDays: 0,
        freeTotal,
        freeUsed: guestUses,
        freeRemaining,
        paidCreditsBalance: 0,
        pageAllowance: 0,
        subscriptionCredits: 0,
        subscriptionCreditsTotal: 0,
        totalCreditsRemaining: freeRemaining,
        exclusiveUses: {},
        hasAdvancedTools: false,
        hasActiveSubscription: false,
        isAnnualPlan: false,
        maxFileSizeMb: platformConfig.standardMaxFileSizeMb,
        canProcess: freeRemaining > 0,
        blockReason: freeRemaining > 0 ? 'none' : 'guest_exhausted',
      };
    }

    const freeTotal = userProfile?.freeCreditsTotal ?? platformConfig.freeStarterCredits;
    const freeUsed = userProfile?.freeJobsUsed ?? 0;
    const freeRemaining = Math.max(0, freeTotal - freeUsed);

    // Purchased page allowance (Pay-as-you-go) — a separate balance.
    const pageAllowance = Math.max(
      0,
      userProfile?.pageAllowance ?? userProfile?.paidCreditsBalance ?? 0
    );

    // Subscription credit pool — only meaningful while the subscription is live.
    const subscriptionCredits = activeBusiness
      ? Math.max(0, userProfile?.subscriptionCredits ?? 0)
      : 0;
    const subscriptionCreditsTotal = activeBusiness
      ? Math.max(0, userProfile?.subscriptionCreditsTotal ?? 0)
      : 0;

    const totalCreditsRemaining = freeRemaining + subscriptionCredits;
    const canProcess = activeBusiness || freeRemaining > 0 || pageAllowance > 0;

    return {
      isAdmin: false,
      hasUnlimitedPlan: activeBusiness,
      isYearlyBusiness: isYearly,
      isExpiredPlan: userProfile?.subscriptionStatus === 'expired',
      planId: (userProfile?.plan as EntitlementState['planId']) || 'free',
      remainingDays,
      totalValidityDays,
      freeTotal,
      freeUsed,
      freeRemaining,
      paidCreditsBalance: pageAllowance,
      pageAllowance,
      subscriptionCredits,
      subscriptionCreditsTotal,
      totalCreditsRemaining,
      exclusiveUses,
      // Only the Annual tier unlocks the advanced diagnostics / OCR groups.
      hasAdvancedTools: isYearly,
      hasActiveSubscription: activeBusiness,
      isAnnualPlan: isYearly,
      maxFileSizeMb: isYearly ? platformConfig.businessMaxFileSizeMb : platformConfig.standardMaxFileSizeMb,
      canProcess,
      blockReason: canProcess ? 'none' : 'credits_exhausted',
    };
  }, [guestUses, isAdmin, platformConfig, user, userProfile]);

  const convertUsd = useCallback(
    (usdAmount: number): number => {
      if (currency === 'USD' || !exchangeState.available || !exchangeState.rates?.[currency]) {
        return usdAmount;
      }
      return usdAmount * exchangeState.rates[currency];
    },
    [currency, exchangeState]
  );

  const formatPrice = useCallback(
    (usdAmount: number): string => {
      if (usdAmount === 0) return t('common.free');
      const activeCurrency =
        exchangeState.available && exchangeState.rates?.[currency] ? currency : 'USD';
      const amount = convertUsd(usdAmount);
      const zeroDecimal = activeCurrency === 'JPY' || activeCurrency === 'IDR';
      return new Intl.NumberFormat(CURRENCY_LOCALES[activeCurrency] || 'en-US', {
        style: 'currency',
        currency: activeCurrency,
        maximumFractionDigits: zeroDecimal ? 0 : 2,
        minimumFractionDigits: zeroDecimal ? 0 : 2,
      }).format(amount);
    },
    [convertUsd, currency, exchangeState, t]
  );

  const formatInrPrice = useCallback(
    (inrAmount: number): string => {
      if (
        currency === 'INR' ||
        !exchangeState.available ||
        !exchangeState.rates?.INR ||
        !exchangeState.rates?.[currency]
      ) {
        return formatInrNumber(inrAmount);
      }
      if (inrAmount === 0) {
        return new Intl.NumberFormat(CURRENCY_LOCALES[currency] || 'en-US', {
          style: 'currency',
          currency,
          minimumFractionDigits: 0,
          maximumFractionDigits: 0,
        }).format(0);
      }
      const converted = inrAmount * (exchangeState.rates[currency] / exchangeState.rates.INR);
      const zeroDecimal = currency === 'JPY' || currency === 'IDR';
      return new Intl.NumberFormat(CURRENCY_LOCALES[currency] || 'en-US', {
        style: 'currency',
        currency,
        minimumFractionDigits: zeroDecimal ? 0 : 2,
        maximumFractionDigits: zeroDecimal ? 0 : 2,
      }).format(converted);
    },
    [currency, exchangeState]
  );

  const recordProcessingJob = useCallback(
    async (params: {
      toolId: string;
      toolName: string;
      fileName: string;
      originalSize: number;
      outputSize: number;
      summary: string;
      inputPages?: number;
      /**
       * Record history only — never deduct a balance. Used when a follow-up
       * step (e.g. Privacy Radar redaction) is part of a use already charged
       * on the primary run, so the customer is never charged twice for one
       * purchased operation.
       */
      skipCharge?: boolean;
    }) => {
      // Guest user: track trial usage locally (never touches admin/paid state)
      if (!user) {
        // A no-charge follow-up must not consume a guest trial slot either.
        if (params.skipCharge) return;
        const nextUses = readGuestUses() + 1;
        setGuestUses(nextUses);
        try {
          window.localStorage.setItem(GUEST_USES_STORAGE_KEY, String(nextUses));
        } catch {
          // Ignore storage error
        }
        return;
      }

      const jobId = `job_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const path = `processing_jobs/${jobId}`;
      try {
        await setDoc(doc(db, 'processing_jobs', jobId), {
          id: jobId,
          userId: user.uid,
          toolId: params.toolId,
          toolName: params.toolName,
          fileName: params.fileName.slice(0, 250),
          originalSize: Math.max(0, Math.round(params.originalSize)),
          outputSize: Math.max(0, Math.round(params.outputSize)),
          status: 'completed',
          summary: params.summary.slice(0, 480),
          createdAt: serverTimestamp(),
        });

        // No-charge follow-up step: history is recorded above, but the balance
        // must not be touched (the primary run already consumed the use).
        if (params.skipCharge) {
          await writeTransaction({
            toolId: params.toolId,
            toolName: params.toolName,
            source: 'none',
            creditsCharged: 0,
            pagesCharged: 0,
            reason: 'Included with an already-charged use — not deducted again',
            status: 'skipped_included',
            jobId,
          });
          return;
        }

        // ---- Resolve the tool's processing level & charge source ----
        const toolDef = TOOLS_CATALOG.find((t) => t.id === params.toolId);
        const creditCosts = pricingOverrides?.creditLevelCosts;
        const level = creditLevelForTool(params.toolId, toolDef?.category);
        const creditCost = creditCostForTool(params.toolId, toolDef?.category, creditCosts);
        const exclusiveId = exclusiveToolIdFor(params.toolId);
        const inputPages = Math.max(1, Math.floor(params.inputPages ?? 1));

        const access = evaluateToolAccess(params.toolId, toolDef?.category, {
          isAdmin,
          hasActiveSubscription: entitlement.hasActiveSubscription,
          isAnnualPlan: entitlement.isAnnualPlan,
          freeRemaining: entitlement.freeRemaining,
          subscriptionCredits: entitlement.subscriptionCredits,
          pageAllowance: entitlement.pageAllowance,
          exclusiveUses: exclusiveId ? entitlement.exclusiveUses[exclusiveId] ?? 0 : 0,
          exclusivePools: entitlement.exclusiveUses,
          creditCosts,
          monthlyRestrictionEnabled: pricingOverrides?.monthlyRestrictionEnabled,
        });
        // Which exclusive pool to consume (Trust Check may be paid by a
        // Signature Checker use — see exclusiveKeysFor).
        const chargedExclusiveKey =
          access.chargeSource === 'exclusive' ? access.exclusiveKey ?? exclusiveId : exclusiveId;

        // Admin runs are never charged.
        if (isAdmin || access.chargeSource === 'admin') {
          await writeTransaction({
            toolId: params.toolId,
            toolName: params.toolName,
            source: 'admin',
            creditsCharged: 0,
            pagesCharged: 0,
            reason: 'Administrator run — not charged',
            status: 'skipped_admin',
            jobId,
          });
          return;
        }

        // Nothing available to charge (should be gated before running, but guard anyway).
        if (!access.allowed || access.chargeSource === 'none') {
          await writeTransaction({
            toolId: params.toolId,
            toolName: params.toolName,
            source: 'none',
            creditsCharged: 0,
            pagesCharged: 0,
            reason: access.message ?? 'No available balance',
            status: 'skipped_failed',
            jobId,
          });
          return;
        }

        const source = access.chargeSource;
        const update: Record<string, unknown> = { updatedAt: serverTimestamp() };
        let creditsCharged = 0;
        let pagesCharged = 0;

        if (source === 'subscription') {
          creditsCharged = creditCost;
          update.subscriptionCredits = increment(-creditCost);
        } else if (source === 'free') {
          creditsCharged = creditCost;
          update.freeJobsUsed = increment(creditCost);
        } else if (source === 'page_allowance') {
          pagesCharged = inputPages;
          update.pageAllowance = increment(-inputPages);
          update.paidCreditsBalance = increment(-inputPages);
        } else if (source === 'exclusive' && chargedExclusiveKey) {
          // One successful per-use payment = one operation.
          update[`exclusiveUses.${chargedExclusiveKey}`] = increment(-1);
        }

        await updateDoc(doc(db, 'users', user.uid), update);

        // Mirror the charge into local state so the UI updates instantly.
        setUserProfile((prev) => {
          if (!prev) return prev;
          const next: UserProfile = { ...prev };
          if (source === 'subscription') {
            next.subscriptionCredits = Math.max(0, (next.subscriptionCredits ?? 0) - creditCost);
          } else if (source === 'free') {
            next.freeJobsUsed = (next.freeJobsUsed ?? 0) + creditCost;
          } else if (source === 'page_allowance') {
            next.pageAllowance = Math.max(0, (next.pageAllowance ?? 0) - inputPages);
            next.paidCreditsBalance = next.pageAllowance;
          } else if (source === 'exclusive' && chargedExclusiveKey) {
            next.exclusiveUses = {
              ...(next.exclusiveUses ?? {}),
              [chargedExclusiveKey]: Math.max(0, (next.exclusiveUses?.[chargedExclusiveKey] ?? 0) - 1),
            };
          }
          return next;
        });

        await writeTransaction({
          toolId: params.toolId,
          toolName: params.toolName,
          source,
          creditsCharged,
          pagesCharged,
          reason:
            source === 'page_allowance'
              ? `Pay-as-you-go · ${pagesCharged} page(s)`
              : source === 'exclusive'
                ? 'Exclusive Intelligence tool · 1 use'
                : `${level.charAt(0).toUpperCase()}${level.slice(1)} level · ${creditsCharged} credit(s)`,
          status: 'charged',
          jobId,
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, path);
      }

      // Append a line to the credit / page transaction ledger (non-fatal).
      async function writeTransaction(entry: {
        toolId: string;
        toolName: string;
        source: CreditTransaction['source'];
        creditsCharged: number;
        pagesCharged: number;
        reason: string;
        status: CreditTransaction['status'];
        jobId: string;
      }) {
        if (!user) return;
        try {
          const txId = `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
          const tx: CreditTransaction = {
            id: txId,
            userId: user.uid,
            toolId: entry.toolId,
            toolName: entry.toolName,
            source: entry.source,
            creditsCharged: entry.creditsCharged,
            pagesCharged: entry.pagesCharged,
            reason: entry.reason,
            status: entry.status,
            jobId: entry.jobId,
            createdAt: serverTimestamp(),
          };
          await setDoc(doc(db, 'credit_transactions', txId), tx);
        } catch {
          // Ledger is best-effort; never block the user's run.
        }
      }
    },
    [entitlement, isAdmin, pricingOverrides, user]
  );

  const pushVersion = useCallback((snap: DocumentVersionSnapshot) => {
    setVersions((prev) => [...prev, snap]);
  }, []);

  const clearVersions = useCallback(() => {
    setVersions([]);
  }, []);

  return (
    <AppContext.Provider
      value={{
        page,
        selectedToolId,
        pricingHighlight,
        clearPricingHighlight,
        navigate,
        user,
        userProfile,
        refreshUserProfile,
        authReady,
        isAdmin,
        signInWithGoogle,
        logout,
        currency,
        setCurrency,
        t,
        formatDate,
        platformConfig,
        pricingOverrides,
        refreshPricingOverrides,
        entitlement,
        exchangeState,
        formatPrice,
        formatInrPrice,
        convertUsd,
        recordProcessingJob,
        sharedFile,
        setSharedFile,
        versions,
        pushVersion,
        clearVersions,
        toasts,
        notify,
        dismissToast,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
