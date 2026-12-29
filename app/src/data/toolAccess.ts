/**
 * Per-tool access rules for DociPDF.
 *
 * Combines three things the specification keeps separate:
 *   1. which processing level a tool belongs to (its credit cost),
 *   2. whether a tool is one of the five Exclusive Intelligence products
 *      (always paid per use, never covered by credits or a subscription),
 *   3. whether a tool sits in one of the two Annual-only advanced groups.
 *
 * Costs are deliberately expressed as data so the Admin Dashboard can change
 * them at runtime without a deploy.
 */

import {
  CREDIT_LEVELS,
  DEFAULT_CREDIT_LEVEL,
  EXCLUSIVE_TOOLS,
  MONTHLY_RESTRICTED_DIAGNOSTICS,
  MONTHLY_RESTRICTED_OCR,
  type CreditLevel,
  type ExclusiveToolId,
} from './pricingCatalog';
import type { ToolCategory, ToolDefinition } from '../types';

/**
 * Explicit per-tool levels. Anything not listed falls back to the category
 * default below, so new tools are always priced rather than free.
 */
const TOOL_LEVEL_OVERRIDES: Record<string, CreditLevel> = {
  /* Basic — light, single-pass operations */
  'page-counter': 'basic',
  'size-checker': 'basic',
  'info-viewer': 'basic',
  'metadata-viewer': 'basic',
  'rotate-pages': 'basic',
  'add-page-numbers': 'basic',
  'reverse-pages': 'basic',
  'remove-blank-pages': 'basic',
  'crop-pages': 'basic',
  'pdf-to-grayscale': 'basic',
  'detect-blank-pages': 'basic',
  'detect-duplicate-pages': 'basic',
  'detect-orientation': 'basic',
  'detect-unusual-dimensions': 'basic',
  'check-missing-fonts': 'basic',
  'inspect-permissions': 'basic',
  'remove-metadata': 'basic',

  /* Intensive — AI-assisted and full-rebuild work */
  'ocr-scanned-pdf': 'intensive',
  'searchable-pdf': 'intensive',
  'scanned-pdf-to-word': 'intensive',
  'multilingual-ocr': 'intensive',
  'review-uncertain-ocr': 'intensive',
  'extract-text-images': 'intensive',
  'detect-damaged': 'intensive',
  'broken-structure': 'intensive',
  'compare-pdfs': 'intensive',
  'visual-layout-diff': 'intensive',
  'quality-report': 'intensive',
  'extract-tables': 'intensive',
  'generate-reports': 'intensive',

  /* Advanced — heavy but not AI */
  'check-text-quality': 'advanced',
  'check-image-quality': 'advanced',
  'redact-pdf': 'advanced',
  'flatten-forms': 'advanced',
  'remove-restrictions': 'advanced',
  'compress-high': 'advanced',
};

const CATEGORY_DEFAULT_LEVEL: Record<ToolCategory, CreditLevel> = {
  'Organise PDF': 'standard',
  'Convert PDF': 'standard',
  'Compress PDF': 'standard',
  'Edit PDF': 'standard',
  'PDF Security': 'standard',
  'OCR and Text Extraction': 'advanced',
  'PDF Quality and Comparison': 'advanced',
  'Additional PDF Utilities': 'basic',
};

/** Tool ids that belong to the Exclusive Intelligence Suite (per-use payment). */
const EXCLUSIVE_TOOL_IDS: Record<string, ExclusiveToolId> = {
  'privacy-radar': 'privacy_radar',
  'layout-memory': 'layout_memory',
  'human-review': 'human_document_review',
  'trust-check': 'trust_checker',
  'signature-check': 'signature_checker',
};

export function creditLevelForTool(
  toolId: string,
  category?: ToolCategory
): CreditLevel {
  const explicit = TOOL_LEVEL_OVERRIDES[toolId];
  if (explicit) return explicit;
  if (category && CATEGORY_DEFAULT_LEVEL[category]) return CATEGORY_DEFAULT_LEVEL[category];
  return DEFAULT_CREDIT_LEVEL;
}

export function creditCostForTool(
  toolId: string,
  category?: ToolCategory,
  costs?: Partial<Record<CreditLevel, number>>
): number {
  const level = creditLevelForTool(toolId, category);
  const override = costs?.[level];
  return typeof override === 'number' && Number.isFinite(override)
    ? override
    : CREDIT_LEVELS[level].cost;
}

export function exclusiveToolIdFor(toolId: string): ExclusiveToolId | null {
  return EXCLUSIVE_TOOL_IDS[toolId] ?? null;
}

/**
 * Exclusive pools a tool may consume, in priority order.
 *
 * Trust Check and Signature Checker are two separate products that both open
 * the same `trust-check` surface, so a purchased Signature Checker use must
 * unlock it too (otherwise the customer pays and is still locked out).
 */
export function exclusiveKeysFor(toolId: string): ExclusiveToolId[] {
  const primary = exclusiveToolIdFor(toolId);
  if (!primary) return [];
  if (primary === 'trust_checker') return ['trust_checker', 'signature_checker'];
  return [primary];
}

export function isExclusiveTool(toolId: string): boolean {
  return exclusiveToolIdFor(toolId) !== null;
}

/** Tools locked out of the Monthly plan (Annual only). */
export function isAnnualOnlyTool(toolId: string): boolean {
  return (
    MONTHLY_RESTRICTED_DIAGNOSTICS.includes(toolId) ||
    MONTHLY_RESTRICTED_OCR.includes(toolId)
  );
}

export type ToolAccessDenial =
  | 'exclusive_required'
  | 'annual_required'
  | 'no_balance'
  | 'page_balance_exhausted';

export interface ToolAccessResult {
  allowed: boolean;
  /** Which balance will be charged, once the run succeeds. */
  chargeSource: 'free' | 'subscription' | 'page_allowance' | 'exclusive' | 'admin' | 'none';
  creditCost: number;
  level: CreditLevel;
  isExclusive: boolean;
  annualOnly: boolean;
  /** Which exclusive pool will be consumed when `chargeSource === 'exclusive'`. */
  exclusiveKey: ExclusiveToolId | null;
  denial: ToolAccessDenial | null;
  /** Copy shown to the user when access is denied. */
  message: string | null;
}

export interface AccessInput {
  isAdmin: boolean;
  /** True while a Monthly or Annual subscription is active. */
  hasActiveSubscription: boolean;
  isAnnualPlan: boolean;
  freeRemaining: number;
  subscriptionCredits: number;
  pageAllowance: number;
  exclusiveUses: number;
  /**
   * Full per-product use balances. When present it wins over `exclusiveUses`
   * so a tool can consume any of the pools listed by `exclusiveKeysFor`.
   */
  exclusivePools?: Record<string, number>;
  /** Admin-managed per-level credit costs (falls back to catalog defaults). */
  creditCosts?: Partial<Record<CreditLevel, number>>;
  /** When false, the Monthly plan is NOT restricted from advanced tool groups. */
  monthlyRestrictionEnabled?: boolean;
}

/**
 * Decide whether a tool may run and which balance will pay for it.
 *
 * Order (see pricingCatalog for the rationale):
 *   admin → exclusive purchase → subscription → free credits → page allowance
 */
export function evaluateToolAccess(
  toolId: string,
  category: ToolCategory | undefined,
  input: AccessInput
): ToolAccessResult {
  const level = creditLevelForTool(toolId, category);
  const overrideCost = input.creditCosts?.[level];
  const creditCost =
    typeof overrideCost === 'number' && Number.isFinite(overrideCost)
      ? overrideCost
      : CREDIT_LEVELS[level].cost;
  const exclusive = isExclusiveTool(toolId);
  // Advanced groups are Annual-only, unless an administrator disabled the restriction.
  const annualOnly = isAnnualOnlyTool(toolId) && input.monthlyRestrictionEnabled !== false;

  const base = { creditCost, level, isExclusive: exclusive, annualOnly, exclusiveKey: null as ExclusiveToolId | null };

  if (input.isAdmin) {
    return { ...base, allowed: true, chargeSource: 'admin', denial: null, message: null };
  }

  // Exclusive Intelligence tools: a separate successful payment per operation.
  if (exclusive) {
    const keys = exclusiveKeysFor(toolId);
    const remaining = keys.reduce((sum, key) => {
      const poolValue = input.exclusivePools
        ? Number(input.exclusivePools[key] ?? 0)
        : key === keys[0]
          ? input.exclusiveUses
          : 0;
      return sum + (Number.isFinite(poolValue) ? poolValue : 0);
    }, 0);
    const consumedKey = keys.find((key) => {
      const poolValue = input.exclusivePools
        ? Number(input.exclusivePools[key] ?? 0)
        : key === keys[0]
          ? input.exclusiveUses
          : 0;
      return Number.isFinite(poolValue) && poolValue > 0;
    }) ?? keys[0];

    if (remaining > 0) {
      return {
        ...base,
        allowed: true,
        chargeSource: 'exclusive',
        exclusiveKey: consumedKey,
        denial: null,
        message: null,
      };
    }
    return {
      ...base,
      allowed: false,
      chargeSource: 'none',
      exclusiveKey: consumedKey,
      denial: 'exclusive_required',
      message:
        'This is an Exclusive Intelligence tool. Each use is purchased separately — credits and subscriptions never cover it.',
    };
  }

  // Advanced groups are Annual-only (or granted by an administrator).
  if (annualOnly && !(input.hasActiveSubscription && input.isAnnualPlan)) {
    return {
      ...base,
      allowed: false,
      chargeSource: 'none',
      denial: 'annual_required',
      message:
        'Advanced tools are included with the DociPDF Annual plan. Upgrade to Annual to unlock them.',
    };
  }

  // Priority chain: subscription credits → free credits → page allowance.
  // A purchased page balance is only reached once subscription + free credits
  // can no longer cover the run (never double-charged while a subscription
  // still covers the tool).

  // 1. Active subscription credit pool.
  if (input.hasActiveSubscription && input.subscriptionCredits >= creditCost) {
    return {
      ...base,
      allowed: true,
      chargeSource: 'subscription',
      denial: null,
      message: null,
    };
  }

  // 2. Free Starter welcome credits.
  if (input.freeRemaining >= creditCost) {
    return { ...base, allowed: true, chargeSource: 'free', denial: null, message: null };
  }

  // 3. Purchased Pay-as-you-go page allowance (measured in pages, not credits).
  if (input.pageAllowance > 0) {
    return {
      ...base,
      allowed: true,
      chargeSource: 'page_allowance',
      denial: null,
      message: null,
    };
  }

  // Nothing left anywhere.
  if (input.hasActiveSubscription && input.subscriptionCredits > 0) {
    return {
      ...base,
      allowed: false,
      chargeSource: 'none',
      denial: 'no_balance',
      message: `This tool needs ${creditCost} credits but only ${input.subscriptionCredits} subscription credits remain.`,
    };
  }
  if (input.freeRemaining > 0) {
    return {
      ...base,
      allowed: false,
      chargeSource: 'none',
      denial: 'no_balance',
      message: `This tool needs ${creditCost} credits but only ${input.freeRemaining} remain.`,
    };
  }

  return {
    ...base,
    allowed: false,
    chargeSource: 'none',
    denial: 'page_balance_exhausted',
    message: 'You are out of credits and pages. Buy a page pack or choose a plan to continue.',
  };
}

/** All Exclusive Intelligence products, for pricing and dashboard surfaces. */
export function exclusiveCatalog() {
  return EXCLUSIVE_TOOLS;
}

/** Tool lookup helper used by the workspace and directory pages. */
export function findTool(tools: ToolDefinition[], toolId: string): ToolDefinition | undefined {
  return tools.find((tool) => tool.id === toolId);
}
