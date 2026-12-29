import React from 'react';
import { motion } from 'motion/react';
import { Sparkles, ShoppingCart, CheckCircle2, ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useExclusiveAccess } from '../hooks/useExclusiveAccess';

/**
 * Pre-run price & access bar for an Exclusive Intelligence product.
 *
 * Spec (Credit System §E): every exclusive tool shows its exact per-use price
 * before processing, never grants access from credits/subscription, and points
 * the customer at a purchase when no use is held.
 */
export const ExclusiveAccessBar: React.FC<{
  toolId: string;
  /** Noun shown on the purchase button, e.g. "Privacy Radar". */
  productName: string;
}> = ({ toolId, productName }) => {
  const { formatInrPrice, navigate, entitlement } = useApp();
  const access = useExclusiveAccess(toolId);

  if (access.isAdmin) {
    return (
      <div className="rounded-xl bg-[#400847] text-white px-4 py-3 text-xs font-semibold flex items-center gap-2">
        <ShieldAlert className="w-4 h-4 text-[#E7B0DE]" aria-hidden="true" />
        Administrator run — {productName} is not charged.
      </div>
    );
  }

  const blocked = !access.allowed;

  return (
    <div
      role={blocked ? 'alert' : undefined}
      className={`rounded-xl border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-x-4 gap-y-2 ${
        blocked
          ? 'bg-amber-50 border-amber-300 text-amber-900'
          : 'bg-[#FAF8FB] border-[#400847]/15 text-[#400847]'
      }`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <span className="inline-flex items-center gap-1.5 font-bold">
          <Sparkles className="w-3.5 h-3.5 text-[#FF5A0A]" aria-hidden="true" />
          Exclusive Intelligence · paid per use
        </span>
        <span className="inline-flex items-center gap-1 font-semibold tabular-nums">
          <ShoppingCart className="w-3.5 h-3.5 text-[#C83D00]" aria-hidden="true" />
          {formatInrPrice(access.priceInr)} per use
        </span>
        <span className="inline-flex items-center gap-1.5 font-semibold tabular-nums">
          <CheckCircle2
            className={`w-3.5 h-3.5 ${access.remaining > 0 ? 'text-emerald-600' : 'text-[#5D4B61]'}`}
            aria-hidden="true"
          />
          {access.remaining} of your use{access.remaining === 1 ? '' : 's'} remaining
        </span>
        {!blocked && (
          <span className="text-[#5D4B61]">
            Deducted only after a successful run · credits &amp; plans never cover this tool.
          </span>
        )}
      </div>

      <div className="flex items-center gap-3">
        {blocked && (
          <span className="font-semibold max-w-[26rem]">{access.message}</span>
        )}
        <motion.button
          type="button"
          whileTap={{ scale: 0.97 }}
          onClick={() => navigate('pricing')}
          className="shrink-0 px-4 py-2 rounded-lg bg-[#C83D00] hover:bg-[#A63200] text-white text-xs font-bold cursor-pointer"
        >
          {access.remaining > 0
            ? `Buy another use — ${formatInrPrice(access.priceInr)}`
            : `Unlock 1 use — ${formatInrPrice(access.priceInr)}`}
        </motion.button>
      </div>
    </div>
  );
};
