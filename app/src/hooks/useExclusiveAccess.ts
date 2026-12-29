/**
 * Shared access + pricing for the five Exclusive Intelligence products.
 *
 * Every exclusive surface (Privacy Radar, Layout Memory, Trust Check,
 * Human Review) must answer the same two questions before doing any work:
 *
 *   1. has this customer paid for a use of THIS product?
 *   2. what does the next use cost (admin-overridable)?
 *
 * Doing it in one place guarantees the run buttons, the pre-run price bar and
 * the actual deduction can never disagree with each other.
 */

import { useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { evaluateToolAccess, exclusiveKeysFor, exclusiveToolIdFor } from '../data/toolAccess';
import { EXCLUSIVE_TOOL_MAP, type ExclusiveToolId } from '../data/pricingCatalog';

export interface ExclusiveAccessState {
  exclusiveId: ExclusiveToolId | null;
  /** Pool that will be consumed on the next successful run. */
  chargeKey: ExclusiveToolId | null;
  allowed: boolean;
  isAdmin: boolean;
  /** Admin-overridden price for the next use, in INR. */
  priceInr: number;
  /** Uses already purchased and still unused. */
  remaining: number;
  message: string | null;
}

export function useExclusiveAccess(toolId: string): ExclusiveAccessState {
  const { entitlement, pricingOverrides } = useApp();

  return useMemo(() => {
    const exclusiveId = exclusiveToolIdFor(toolId);
    const pools = entitlement.exclusiveUses ?? {};
    const keys = exclusiveKeysFor(toolId);

    const access = evaluateToolAccess(toolId, undefined, {
      isAdmin: entitlement.isAdmin,
      hasActiveSubscription: entitlement.hasActiveSubscription,
      isAnnualPlan: entitlement.isAnnualPlan,
      freeRemaining: entitlement.freeRemaining,
      subscriptionCredits: entitlement.subscriptionCredits,
      pageAllowance: entitlement.pageAllowance,
      exclusiveUses: exclusiveId ? Number(pools[exclusiveId] ?? 0) : 0,
      exclusivePools: pools,
      creditCosts: pricingOverrides?.creditLevelCosts,
      monthlyRestrictionEnabled: pricingOverrides?.monthlyRestrictionEnabled,
    });

    const remaining = keys.reduce((sum, key) => sum + Math.max(0, Number(pools[key] ?? 0) || 0), 0);
    const catalogPrice = exclusiveId ? EXCLUSIVE_TOOL_MAP[exclusiveId]?.priceInr ?? 0 : 0;
    const priceInr = exclusiveId
      ? Number(pricingOverrides?.exclusivePrices?.[exclusiveId] ?? catalogPrice) || catalogPrice
      : 0;

    return {
      exclusiveId,
      chargeKey: access.exclusiveKey,
      allowed: access.allowed,
      isAdmin: entitlement.isAdmin,
      priceInr,
      remaining,
      message: access.message,
    };
  }, [toolId, entitlement, pricingOverrides]);
}
