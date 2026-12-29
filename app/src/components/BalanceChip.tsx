import React from 'react';
import { motion } from 'motion/react';
import { Coins, FileText, Sparkles } from 'lucide-react';
import { useApp } from '../context/AppContext';

/**
 * Header credit balance (spec §C: balance must be visible in the website
 * header, not only inside the dashboard).
 *
 * Shows the three balances a customer actually spends from:
 *   credits  — free Starter credits + subscription credits
 *   pages    — Pay-as-you-go page allowance
 *   uses     — purchased Exclusive Intelligence uses
 */
export const BalanceChip: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { user, entitlement, navigate } = useApp();

  if (!user) return null;

  const credits = Math.max(0, entitlement.freeRemaining) + Math.max(0, entitlement.subscriptionCredits);
  const pages = Math.max(0, entitlement.pageAllowance);
  const exclusive = Object.values(entitlement.exclusiveUses ?? {}).reduce(
    (sum, n) => sum + Math.max(0, Number(n) || 0),
    0
  );

  const empty = credits === 0 && pages === 0 && exclusive === 0;

  return (
    <motion.button
      type="button"
      whileHover={{ scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      onClick={() => navigate('dashboard')}
      title="View your credit, page and exclusive-use balances"
      aria-label={`Balance: ${credits} credits, ${pages} pages, ${exclusive} exclusive uses. Open dashboard.`}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-bold tabular-nums whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
        empty
          ? 'bg-amber-50 border-amber-300 text-amber-900'
          : 'bg-white/75 border-[#400847]/20 text-[#400847] hover:bg-white'
      }`}
    >
      <Coins className={`w-3.5 h-3.5 ${empty ? 'text-amber-600' : 'text-[#C83D00]'}`} aria-hidden="true" />
      <span className="hidden sm:inline">Balance</span>
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        {credits}
        <span className="font-medium opacity-70">cr</span>
      </span>
      {!compact && (
        <>
          <span className="inline-flex items-center gap-1" aria-hidden="true">
            <FileText className="w-3 h-3 opacity-70" />
            {pages}
            <span className="font-medium opacity-70">pg</span>
          </span>
          <span className="inline-flex items-center gap-1" aria-hidden="true">
            <Sparkles className="w-3 h-3 opacity-70" />
            {exclusive}
            <span className="font-medium opacity-70">uses</span>
          </span>
        </>
      )}
    </motion.button>
  );
};
