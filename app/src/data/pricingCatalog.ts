/**
 * DociPDF pricing, credit and access catalogue.
 *
 * Single source of truth shared by the client (pricing page, dashboard,
 * entitlement) and the server (checkout quotes, payment verification).
 *
 * The model implemented here follows the client specification documents
 * "DociPDF – Final Pricing, Subscription & Tool Access Requirements" and
 * "DociPDF · Credit System / Page-Based Pricing Requirements" (13 Dec 2026):
 *
 *   Balances
 *   --------
 *   1. Processing credits  – Free Starter (5), Monthly (100), Annual (600).
 *      Consumed per tool using the four configurable processing levels.
 *   2. Page allowance      – Pay-as-you-go, bought at ₹9.90 per page.
 *      Consumed by the number of INPUT pages actually processed.
 *   3. Exclusive tools     – the five Intelligence products. Paid per use,
 *      consumed by neither balance above.
 *
 *   Deduction priority
 *   ------------------
 *   admin → active subscription credits → free credits → purchased page
 *   allowance.  A document-pack/page balance is never touched while a
 *   subscription already covers the tool (no double charging), and purchased
 *   page allowance survives subscription expiry.
 *
 *   Everything below is deliberately plain data so the Admin Dashboard can
 *   override prices and limits at runtime without a code change.
 */

import type { PricingOverrides } from '../types';

export type PlanId = 'free' | 'pay_as_you_go' | 'business_monthly' | 'business_yearly';

export type PaidItemType =
  | 'pay_as_you_go'
  | 'business_monthly'
  | 'business_yearly'
  | 'simple_repair'
  | 'advanced_repair'
  | 'document_dna_passport'
  | 'human_review'
  | 'document_rescue'
  | 'privacy_radar'
  | 'layout_memory'
  | 'trust_checker'
  | 'signature_checker';

/* ------------------------------------------------------------------ *
 * Processing levels (Credit System spec, section B)
 * ------------------------------------------------------------------ */

export type CreditLevel = 'basic' | 'standard' | 'advanced' | 'intensive';

export interface CreditLevelDefinition {
  id: CreditLevel;
  label: string;
  /** Credits charged for one run of a tool at this level. */
  cost: number;
  description: string;
}

export const CREDIT_LEVELS: Record<CreditLevel, CreditLevelDefinition> = {
  basic: {
    id: 'basic',
    label: 'Basic',
    cost: 1,
    description: 'Light, single-pass operations such as rotate, page numbers and info lookups.',
  },
  standard: {
    id: 'standard',
    label: 'Standard',
    cost: 2,
    description: 'Everyday processing: merge, split, convert, compress and edit operations.',
  },
  advanced: {
    id: 'advanced',
    label: 'Advanced',
    cost: 3,
    description: 'Heavier work: OCR, structural diagnosis, quality analysis and repair passes.',
  },
  intensive: {
    id: 'intensive',
    label: 'Intensive',
    cost: 5,
    description: 'Most demanding jobs: AI-assisted analysis, full document rebuilds and rescue runs.',
  },
};

export const CREDIT_LEVEL_ORDER: readonly CreditLevel[] = [
  'basic',
  'standard',
  'advanced',
  'intensive',
];

/** Default level for a tool when none is configured explicitly. */
export const DEFAULT_CREDIT_LEVEL: CreditLevel = 'standard';

export function creditCostForLevel(level: CreditLevel = DEFAULT_CREDIT_LEVEL): number {
  return CREDIT_LEVELS[level]?.cost ?? CREDIT_LEVELS.standard.cost;
}

/* ------------------------------------------------------------------ *
 * Credit allocations & page pricing
 * ------------------------------------------------------------------ */

export const FREE_CREDITS_ALLOWANCE = 5;
export const MONTHLY_CREDITS = 100;
export const ANNUAL_CREDITS = 600;

/** Pay-as-you-go is page based: ₹99 buys 10 pages, i.e. ₹9.90 per page. */
export const PAGE_PRICE_INR = 9.9;
export const PAYG_REFERENCE_PAGES = 10;
export const PAYG_REFERENCE_PRICE_INR = 99;

/** Admin-configurable purchase bounds for the page selector. */
export const PAYG_MIN_PAGES = 10;
export const PAYG_MAX_PAGES = 10000;

/** Kept for backwards compatibility with older call sites and rules. */
export const PAYG_CREDITS_PACK = PAYG_REFERENCE_PAGES;

export const PROFESSIONAL_VALIDITY_DAYS = 30;
export const BUSINESS_YEARLY_VALIDITY_DAYS = 365;
export const BUSINESS_MONTHLY_VALIDITY_DAYS = PROFESSIONAL_VALIDITY_DAYS;
export const BUSINESS_YEARLY_VALIDITY_MONTHS = 12;

/** Total payable for a page quantity, rounded to 2dp. */
export function computePageTotal(pages: number, pricePerPageInr: number = PAGE_PRICE_INR): number {
  const safePages = Number.isFinite(pages) && pages > 0 ? Math.floor(pages) : 0;
  return Math.round(safePages * pricePerPageInr * 100) / 100;
}

export function clampPageQuantity(
  pages: number,
  min: number = PAYG_MIN_PAGES,
  max: number = PAYG_MAX_PAGES
): number {
  if (!Number.isFinite(pages)) return min;
  return Math.min(max, Math.max(min, Math.floor(pages)));
}

export interface PageQuote {
  pages: number;
  pricePerPageInr: number;
  totalInr: number;
  withinBounds: boolean;
}

export function quotePages(
  pages: number,
  pricePerPageInr: number = PAGE_PRICE_INR,
  min: number = PAYG_MIN_PAGES,
  max: number = PAYG_MAX_PAGES
): PageQuote {
  const withinBounds = Number.isFinite(pages) && pages >= min && pages <= max;
  const usable = clampPageQuantity(pages, min, max);
  return {
    pages: usable,
    pricePerPageInr,
    totalInr: computePageTotal(usable, pricePerPageInr),
    withinBounds,
  };
}

/* ------------------------------------------------------------------ *
 * Plan catalogue
 * ------------------------------------------------------------------ */

export interface PlanCatalogEntry {
  id: PlanId;
  name: string;
  tagline: string;
  priceInr: number;
  billingCycleLabel: string;
  creditsGranted: number;
  creditsLabel: string;
  validityLabel: string;
  validityDays: number | null;
  validityMonths: number | null;
  billingKind: 'free' | 'one_time_credits' | 'manual_timed_access';
  manualOneTimeOnly: boolean;
  badge?: string;
  features: string[];
  ctaLabel: string;
}

export interface AddonServiceCatalogEntry {
  itemType:
    | 'simple_repair'
    | 'advanced_repair'
    | 'document_dna_passport'
    | 'human_review'
    | 'document_rescue';
  itemName: string;
  /** Base price. Overridden at runtime when `priceConfigurable` is true. */
  priceInr: number;
  /** True when the administrator may set this price from the Admin Dashboard. */
  priceConfigurable?: boolean;
  description: string;
}

export const CORE_PLANS: readonly PlanCatalogEntry[] = [
  {
    id: 'free',
    name: 'Free Starter',
    tagline: 'Try DociPDF with no card required',
    priceInr: 0,
    billingCycleLabel: 'Free starter allowance',
    creditsGranted: FREE_CREDITS_ALLOWANCE,
    creditsLabel: `${FREE_CREDITS_ALLOWANCE} welcome processing credits`,
    validityLabel: 'Until the 5 free uses are consumed',
    validityDays: null,
    validityMonths: null,
    billingKind: 'free',
    manualOneTimeOnly: true,
    features: [
      `${FREE_CREDITS_ALLOWANCE} welcome processing credits`,
      'Selected basic PDF tools',
      'Remaining uses shown in your dashboard',
      'Upgrade manually anytime — never auto-billed',
    ],
    ctaLabel: 'Start Free',
  },
  {
    id: 'pay_as_you_go',
    name: 'Pay as You Go',
    tagline: 'Buy pages only when you need them',
    priceInr: PAYG_REFERENCE_PRICE_INR,
    billingCycleLabel: 'One-time page purchase · no subscription',
    creditsGranted: PAYG_REFERENCE_PAGES,
    creditsLabel: `${PAYG_REFERENCE_PAGES} pages from ${formatInrNumber(PAYG_REFERENCE_PRICE_INR)}`,
    validityLabel: 'Pages remain until used (subject to admin expiry policy)',
    validityDays: null,
    validityMonths: null,
    billingKind: 'one_time_credits',
    manualOneTimeOnly: true,
    features: [
      `${formatInrNumber(PAGE_PRICE_INR)} per page — choose any quantity`,
      `${PAYG_REFERENCE_PAGES} pages for ${formatInrNumber(PAYG_REFERENCE_PRICE_INR)} (reference pack)`,
      'Buy additional pages at any time, even with a balance',
      'Pages remain until used · no subscription',
      'One-time payment · zero automatic renewal',
    ],
    ctaLabel: 'Buy Pages',
  },
  {
    id: 'business_monthly',
    name: 'Monthly',
    tagline: 'All standard tools for 30 days',
    priceInr: 199,
    billingCycleLabel: 'Manual 30-day one-time payment',
    creditsGranted: MONTHLY_CREDITS,
    creditsLabel: `${MONTHLY_CREDITS} processing credits for 30 days`,
    validityLabel: '30 days from activation · manual renewal',
    validityDays: PROFESSIONAL_VALIDITY_DAYS,
    validityMonths: null,
    billingKind: 'manual_timed_access',
    manualOneTimeOnly: true,
    features: [
      `${MONTHLY_CREDITS} processing credits over 30 days`,
      'All standard PDF tools without per-document charges',
      'Fair-use, file-size and technical limits apply',
      'Ordinary OCR and basic document diagnostics included',
      'Excludes Advanced OCR and Advanced Document Diagnostics',
      'Excludes Intelligence Suite and repair services',
      'Manual renewal — no auto-renewal',
    ],
    ctaLabel: 'Choose Monthly',
  },
  {
    id: 'business_yearly',
    name: 'Annual',
    tagline: 'Best value — 365 days, advanced tools included',
    priceInr: 899,
    billingCycleLabel: 'Manual 365-day one-time payment',
    creditsGranted: ANNUAL_CREDITS,
    creditsLabel: `${ANNUAL_CREDITS} processing credits for 365 days`,
    validityLabel: '365 days from activation · manual renewal',
    validityDays: BUSINESS_YEARLY_VALIDITY_DAYS,
    validityMonths: BUSINESS_YEARLY_VALIDITY_MONTHS,
    billingKind: 'manual_timed_access',
    manualOneTimeOnly: true,
    badge: 'BEST VALUE',
    features: [
      `${ANNUAL_CREDITS} processing credits over 365 days`,
      'All standard PDF tools without per-document charges',
      'Advanced Document Diagnostics included',
      'Advanced OCR Suite included',
      'Fair-use, file-size and technical limits apply',
      'Intelligence Suite and repair services remain separately purchasable',
      'Manual renewal — no auto-renewal',
    ],
    ctaLabel: 'Choose Annual',
  },
] as const;

export const PAID_CORE_PLANS: readonly PlanCatalogEntry[] = CORE_PLANS.slice(1);

export const PLAN_MAP: Record<PlanId, PlanCatalogEntry> = {
  free: CORE_PLANS[0],
  pay_as_you_go: CORE_PLANS[1],
  business_monthly: CORE_PLANS[2],
  business_yearly: CORE_PLANS[3],
};

/* ------------------------------------------------------------------ *
 * Exclusive Intelligence Suite (always separately purchasable, per use)
 * ------------------------------------------------------------------ */

export type ExclusiveToolId =
  | 'privacy_radar'
  | 'layout_memory'
  | 'human_document_review'
  | 'trust_checker'
  | 'signature_checker';

export interface ExclusiveToolCatalogEntry {
  id: ExclusiveToolId;
  itemName: string;
  priceInr: number;
  unitLabel: string;
  description: string;
  /** Route the product opens. */
  route: string;
}

export const EXCLUSIVE_TOOLS: readonly ExclusiveToolCatalogEntry[] = [
  {
    id: 'privacy_radar',
    itemName: 'Privacy Radar',
    priceInr: 29,
    unitLabel: 'per use',
    description:
      'Scans a document for emails, phone numbers, identifiers and financial data before you share it.',
    route: 'privacy-radar',
  },
  {
    id: 'layout_memory',
    itemName: 'Layout Memory',
    priceInr: 29,
    unitLabel: 'per use',
    description:
      'Learns a document’s layout fingerprint so later versions can be checked for visual drift.',
    route: 'layout-memory',
  },
  {
    id: 'human_document_review',
    itemName: 'Human Document Review',
    priceInr: 199,
    unitLabel: 'per review',
    description:
      'A real specialist inspects and signs off complex, legal or high-stakes documents.',
    route: 'human-review',
  },
  {
    id: 'trust_checker',
    itemName: 'Trust Checker',
    priceInr: 39,
    unitLabel: 'per use',
    description:
      'Verifies whether a signed PDF still matches what was signed, and reports tampering.',
    route: 'trust-check',
  },
  {
    id: 'signature_checker',
    itemName: 'Signature Checker',
    priceInr: 39,
    unitLabel: 'per use',
    description:
      'Identifies who signed, when they signed, and whether the certificate can be trusted.',
    route: 'trust-check',
  },
] as const;

export const EXCLUSIVE_TOOL_MAP: Record<ExclusiveToolId, ExclusiveToolCatalogEntry> =
  EXCLUSIVE_TOOLS.reduce((acc, tool) => {
    acc[tool.id] = tool;
    return acc;
  }, {} as Record<ExclusiveToolId, ExclusiveToolCatalogEntry>);

/* ------------------------------------------------------------------ *
 * Repair services (always separately purchasable)
 * ------------------------------------------------------------------ */

export const ADDON_SERVICES: readonly AddonServiceCatalogEntry[] = [
  {
    itemType: 'simple_repair',
    itemName: 'Simple Document Repair',
    priceInr: 49,
    description: 'Single-pass header rebuild, whitespace cleanup, and page orientation fix.',
  },
  {
    itemType: 'advanced_repair',
    itemName: 'Advanced Formatting Repair',
    priceInr: 69,
    description: 'Deep cross-reference repair, line-wrap recovery, and table reconstruction.',
  },
  {
    itemType: 'document_dna_passport',
    itemName: 'Document DNA Repair Passport',
    priceInr: 99,
    description: 'Full structural diagnosis with verified before/after audit passport PDF.',
  },
  {
    itemType: 'human_review',
    itemName: 'Human Document Review',
    priceInr: 199,
    description: 'Dedicated specialist inspection and sign-off for high-stakes documents.',
  },
  {
    itemType: 'document_rescue',
    itemName: 'Document Rescue',
    priceInr: 149,
    priceConfigurable: true,
    description:
      'Last-resort recovery for severely damaged files. Price and fulfilment set by the administrator.',
  },
] as const;

export const ADDON_MAP: Record<AddonServiceCatalogEntry['itemType'], AddonServiceCatalogEntry> =
  ADDON_SERVICES.reduce((acc, svc) => {
    acc[svc.itemType] = svc;
    return acc;
  }, {} as Record<AddonServiceCatalogEntry['itemType'], AddonServiceCatalogEntry>);

/* ------------------------------------------------------------------ *
 * Tool access rules
 * ------------------------------------------------------------------ */

/** Tools a Monthly subscriber cannot run (Annual only, or admin-granted). */
export const MONTHLY_RESTRICTED_DIAGNOSTICS: readonly string[] = [
  'compare-pdfs',
  'visual-layout-diff',
  'broken-structure',
];

export const MONTHLY_RESTRICTED_OCR: readonly string[] = [
  'multilingual-ocr',
  'review-uncertain-ocr',
];

/** Union of every tool locked out of the Monthly plan. */
export const MONTHLY_RESTRICTED_TOOLS: readonly string[] = [
  ...MONTHLY_RESTRICTED_DIAGNOSTICS,
  ...MONTHLY_RESTRICTED_OCR,
];

export const ADVANCED_DIAGNOSTICS_LABEL = 'Advanced Document Diagnostics';
export const ADVANCED_OCR_LABEL = 'Advanced OCR Suite';

export const RESTRICTED_TOOL_GROUPS: ReadonlyArray<{
  id: 'diagnostics' | 'ocr';
  label: string;
  description: string;
  toolIds: readonly string[];
}> = [
  {
    id: 'diagnostics',
    label: ADVANCED_DIAGNOSTICS_LABEL,
    description:
      'Version comparison, visual layout diffing and broken-structure analysis. Annual only.',
    toolIds: MONTHLY_RESTRICTED_DIAGNOSTICS,
  },
  {
    id: 'ocr',
    label: ADVANCED_OCR_LABEL,
    description: 'Multilingual OCR and uncertain-result review. Annual only.',
    toolIds: MONTHLY_RESTRICTED_OCR,
  },
];

export const MONTHLY_UPGRADE_MESSAGE =
  'Unlock Advanced Document Tools with DociPDF Annual. Upgrade to the Annual Plan to access Advanced OCR and Document Diagnostics.';

export function isMonthlyRestrictedTool(toolId: string): boolean {
  return MONTHLY_RESTRICTED_TOOLS.includes(toolId);
}

/* ------------------------------------------------------------------ *
 * Formatting & window helpers
 * ------------------------------------------------------------------ */

export function formatInrNumber(amountInr: number): string {
  const hasFraction = Math.abs(amountInr - Math.round(amountInr)) > 0.001;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: hasFraction ? 2 : 0,
  }).format(amountInr);
}

export interface YearlyPromotionalOffer {
  monthlyPriceInr: number;
  yearlyPriceInr: number;
  annualAtMonthlyRateInr: number;
  savingsInr: number;
  approxMonthlyInr: number;
  savingsHeadline: string;
  approxMonthlyHeadline: string;
  promoBannerText: string;
}

export function getYearlyPromotionalOffer(): YearlyPromotionalOffer {
  const monthlyPriceInr = PLAN_MAP.business_monthly.priceInr;
  const yearlyPriceInr = PLAN_MAP.business_yearly.priceInr;
  const annualAtMonthlyRateInr = monthlyPriceInr * 12;
  const savingsInr = annualAtMonthlyRateInr - yearlyPriceInr;
  const approxMonthlyInr = Number((yearlyPriceInr / 12).toFixed(2));

  return {
    monthlyPriceInr,
    yearlyPriceInr,
    annualAtMonthlyRateInr,
    savingsInr,
    approxMonthlyInr,
    savingsHeadline: `Save ${formatInrNumber(savingsInr)} per year`,
    approxMonthlyHeadline: `Only ${formatInrNumber(approxMonthlyInr)} per month (approximately)`,
    promoBannerText: `Get 365 days of DociPDF Annual for just ${formatInrNumber(
      yearlyPriceInr
    )} instead of ${formatInrNumber(annualAtMonthlyRateInr)}. Save ${formatInrNumber(
      savingsInr
    )} with a single manual payment!`,
  };
}

export function addDaysToDate(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 24 * 60 * 60 * 1000);
}

export function addCalendarMonths(date: Date, months: number): Date {
  const target = new Date(date.getTime());
  const originalDay = target.getUTCDate();
  target.setUTCDate(1);
  target.setUTCMonth(target.getUTCMonth() + months);
  const lastDayOfTargetMonth = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)
  ).getUTCDate();
  target.setUTCDate(Math.min(originalDay, lastDayOfTargetMonth));
  return target;
}

export function computeSubscriptionWindow(
  itemType: 'business_monthly' | 'business_yearly',
  existingExpiresAtIso?: string | null,
  now: Date = new Date(),
  configuredDays?: number
): { activatedAt: string; expiresAt: string; validityDays: number; isRenewal: boolean } {
  let startBase = now;
  let isRenewal = false;

  if (existingExpiresAtIso) {
    const parsedExisting = new Date(existingExpiresAtIso);
    if (!Number.isNaN(parsedExisting.getTime()) && parsedExisting.getTime() > now.getTime()) {
      startBase = parsedExisting;
      isRenewal = true;
    }
  }

  const validityDays =
    configuredDays ?? (itemType === 'business_monthly' ? PROFESSIONAL_VALIDITY_DAYS : BUSINESS_YEARLY_VALIDITY_DAYS);
  const expiresDate = addDaysToDate(startBase, validityDays);

  return {
    activatedAt: now.toISOString(),
    expiresAt: expiresDate.toISOString(),
    validityDays,
    isRenewal,
  };
}

export function getDisplayPlanName(plan?: string | null, paidCreditsBalance = 0): string {
  switch (plan) {
    case 'business_monthly':
      return 'Monthly (30 Days)';
    case 'business_yearly':
      return 'Annual (365 Days)';
    case 'business':
      return 'Annual Plan';
    default:
      return paidCreditsBalance > 0 ? 'Pay as You Go (Pages)' : 'Free Starter';
  }
}

export function isBusinessPlan(plan?: string | null): boolean {
  return plan === 'business' || plan === 'business_monthly' || plan === 'business_yearly';
}

export function isYearlyBusinessTier(plan?: string | null): boolean {
  return plan === 'business_yearly' || plan === 'business';
}

/** Annual tier is the only one that unlocks the two advanced tool groups. */
export function hasAdvancedTools(plan?: string | null, expiresAtIso?: string | null): boolean {
  if (!isYearlyBusinessTier(plan)) return false;
  if (!expiresAtIso) return true;
  const exp = new Date(expiresAtIso).getTime();
  return Number.isFinite(exp) && exp > Date.now();
}

export function computeRemainingDays(expiresAtIso?: string | null, nowMs: number = Date.now()): number {
  if (!expiresAtIso) return 0;
  const expMs = new Date(expiresAtIso).getTime();
  if (Number.isNaN(expMs) || expMs <= nowMs) return 0;
  return Math.max(1, Math.ceil((expMs - nowMs) / (24 * 60 * 60 * 1000)));
}

/* ------------------------------------------------------------------ *
 * Admin-managed pricing overrides
 * ------------------------------------------------------------------ */

/** Catalog defaults — the Admin Dashboard may override any of these at runtime. */
export const DEFAULT_PRICING_OVERRIDES: PricingOverrides = {
  paygPagePrice: PAGE_PRICE_INR,
  paygMinPages: PAYG_MIN_PAGES,
  paygMaxPages: PAYG_MAX_PAGES,
  businessMonthlyPrice: PLAN_MAP.business_monthly.priceInr,
  businessYearlyPrice: PLAN_MAP.business_yearly.priceInr,
  monthlyCredits: MONTHLY_CREDITS,
  annualCredits: ANNUAL_CREDITS,
  freeCredits: FREE_CREDITS_ALLOWANCE,
  creditLevelCosts: {
    basic: CREDIT_LEVELS.basic.cost,
    standard: CREDIT_LEVELS.standard.cost,
    advanced: CREDIT_LEVELS.advanced.cost,
    intensive: CREDIT_LEVELS.intensive.cost,
  },
  exclusivePrices: Object.fromEntries(EXCLUSIVE_TOOLS.map((t) => [t.id, t.priceInr])),
  addonPrices: Object.fromEntries(ADDON_SERVICES.map((s) => [s.itemType, s.priceInr])),
  monthlyRestrictionEnabled: true,
};

const clampNum = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
};

/** Coerce arbitrary stored data into a complete, safe `PricingOverrides`. */
export function normalizePricingOverrides(raw: unknown): PricingOverrides {
  const r = (raw ?? {}) as Partial<PricingOverrides>;
  const base = DEFAULT_PRICING_OVERRIDES;

  const money = (value: unknown, max: number, fallback: number) => Math.round(clampNum(value, 0, max, fallback) * 100) / 100;
  const integer = (value: unknown, min: number, max: number, fallback: number) => Math.floor(clampNum(value, min, max, fallback));

  const mergeRecord = (
    incoming: Record<string, number> | undefined,
    fallback: Record<string, number>
  ): Record<string, number> => {
    const out: Record<string, number> = { ...fallback };
    if (incoming && typeof incoming === 'object') {
      for (const key of Object.keys(fallback)) {
        if (incoming[key] !== undefined) out[key] = money(incoming[key], 1000000, fallback[key]);
      }
    }
    return out;
  };

  const out: PricingOverrides = {
    paygPagePrice: money(r.paygPagePrice, 100000, base.paygPagePrice),
    // Purchase bounds: min at least 1, max at least min, both hard-capped.
    paygMinPages: Math.max(1, Math.floor(clampNum(r.paygMinPages, 1, 100000, base.paygMinPages))),
    paygMaxPages: Math.max(1, Math.floor(clampNum(r.paygMaxPages, 1, 1000000, base.paygMaxPages))),
    businessMonthlyPrice: money(r.businessMonthlyPrice, 1000000, base.businessMonthlyPrice),
    businessYearlyPrice: money(r.businessYearlyPrice, 1000000, base.businessYearlyPrice),
    monthlyCredits: integer(r.monthlyCredits, 1, 10000, base.monthlyCredits),
    annualCredits: integer(r.annualCredits, 1, 10000, base.annualCredits),
    freeCredits: integer(r.freeCredits, 0, 10000, base.freeCredits),
    creditLevelCosts: {
      basic: integer(r.creditLevelCosts?.basic, 0, 1000, base.creditLevelCosts.basic),
      standard: integer(r.creditLevelCosts?.standard, 0, 1000, base.creditLevelCosts.standard),
      advanced: integer(r.creditLevelCosts?.advanced, 0, 1000, base.creditLevelCosts.advanced),
      intensive: integer(r.creditLevelCosts?.intensive, 0, 1000, base.creditLevelCosts.intensive),
    },
    exclusivePrices: mergeRecord(r.exclusivePrices, base.exclusivePrices),
    addonPrices: mergeRecord(r.addonPrices, base.addonPrices),
    monthlyRestrictionEnabled:
      typeof r.monthlyRestrictionEnabled === 'boolean'
        ? r.monthlyRestrictionEnabled
        : base.monthlyRestrictionEnabled,
  };

  // Keep the purchase window coherent: max can never fall below min.
  if (out.paygMaxPages < out.paygMinPages) out.paygMaxPages = out.paygMinPages;
  return out;
}
