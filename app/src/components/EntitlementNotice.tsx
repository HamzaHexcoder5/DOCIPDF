import React from 'react';
import { ShieldCheck, Sparkles, Lock, Coins, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const EntitlementNotice: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { entitlement, user, signInWithGoogle, navigate, t } = useApp();

  if (entitlement.isAdmin) {
    return (
      <div className="rounded-xl bg-[#400847] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold">
        <span className="inline-flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-[#E7B0DE] shrink-0" />
          <span>{t('entitlement.adminBypass')}</span>
        </span>
      </div>
    );
  }

  if (!entitlement.canProcess) {
    return (
      <div
        role="alert"
        className="rounded-2xl bg-[#400847] text-white p-5 border-2 border-[#FF5A0A] shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E7B0DE]">
            <Lock className="w-4 h-4 text-[#FF5A0A]" />
            <span>{t('entitlement.blockedTitle')}</span>
          </div>
          <p className="text-sm text-white/90">
            {entitlement.blockReason === 'guest_exhausted'
              ? t('entitlement.guestBlockedDesc')
              : t('entitlement.blockedDesc')}
          </p>
          {entitlement.isExpiredPlan && (
            <p className="text-xs text-[#E7B0DE]">{t('entitlement.expiredNotice')}</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!user && (
            <button
              type="button"
              onClick={signInWithGoogle}
              className="px-4 py-2.5 rounded-xl bg-white text-[#400847] text-xs font-bold hover:bg-[#FAF8FB] cursor-pointer"
            >
              {t('common.signInGoogle')}
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('pricing')}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white text-xs font-bold cursor-pointer"
          >
            <span>{t('entitlement.goToPricing')}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  if (compact) return null;

  return (
    <div className="rounded-xl bg-[#FAF8FB] border border-[#400847]/15 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs text-[#400847]">
      {entitlement.hasUnlimitedPlan ? (
        <span className="inline-flex items-center gap-2 font-semibold text-emerald-800">
          <Sparkles className="w-4 h-4 text-[#FF5A0A]" />
          <span>{t('entitlement.unlimitedActive', { days: entitlement.remainingDays })}</span>
        </span>
      ) : (
        <span className="inline-flex items-center gap-2 font-semibold">
          <Coins className="w-4 h-4 text-[#FF5A0A]" />
          <span>{t('entitlement.creditsRemaining', { count: entitlement.totalCreditsRemaining })}</span>
          {entitlement.isExpiredPlan && (
            <span className="text-[#5D4B61] font-normal">· {t('entitlement.expiredNotice')}</span>
          )}
        </span>
      )}
      <button
        type="button"
        onClick={() => navigate('pricing')}
        className="font-bold text-[#C83D00] hover:text-[#A63200] cursor-pointer"
      >
        {t('nav.pricing')} →
      </button>
    </div>
  );
};
