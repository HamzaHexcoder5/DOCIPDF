import { ArrowRight, Check, Lock, ShieldCheck, Sparkles } from 'lucide-react';
import { formatInrNumber } from '../data/pricingCatalog';
import { useExclusiveAccess } from '../hooks/useExclusiveAccess';

interface ExclusiveAccessBarProps {
  toolId: string;
  productName: string;
}

export function ExclusiveAccessBar({ toolId, productName }: ExclusiveAccessBarProps) {
  const access = useExclusiveAccess(toolId);

  if (access.isAdmin) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-[#dfbddf] bg-[#F1D7EE] px-4 py-3 text-sm font-semibold text-[#400847]">
        <ShieldCheck className="size-5 shrink-0" aria-hidden="true" />
        Administrator access · {productName} is not charged
      </div>
    );
  }

  const hasUses = access.remaining > 0;
  const StatusIcon = hasUses ? Check : Lock;
  const purchaseLink = access.exclusiveId ? `/pricing#purchase-${access.exclusiveId}` : '/pricing#exclusive';

  return (
    <section aria-label={`${productName} pricing and access`}
      className="grid min-w-0 gap-4 rounded-2xl border border-[#e7d4e9] bg-[#f8eff8] p-4 sm:p-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
      <div className="flex min-w-0 items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#F1D7EE] text-[#400847]">
          <Sparkles className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-base font-extrabold leading-6 text-[#400847]">Exclusive Intelligence</h2>
          <p className="mt-0.5 text-sm leading-5 text-[#5d4761]">
            {hasUses ? 'A use is deducted after a successful run.' : 'Buy a use to run this tool. Credits and plans don’t cover it.'}
          </p>
        </div>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2.5 border-t border-[#e7d4e9] pt-3 sm:gap-3 lg:border-s lg:border-t-0 lg:ps-4 lg:pt-0">
        <p className="shrink-0 text-sm font-medium text-[#5d4761]">
          <strong className="font-display text-lg font-extrabold tabular-nums text-[#400847]">{formatInrNumber(access.priceInr)}</strong>{' '}
          <span className="whitespace-nowrap">per use</span>
        </p>
        <span role="status" className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold tabular-nums ${hasUses
          ? 'bg-emerald-100 text-emerald-900'
          : 'bg-[#ecdaee] text-[#58335d]'}`}>
          <StatusIcon className="size-3.5 shrink-0" aria-hidden="true" />
          {access.remaining} {access.remaining === 1 ? 'use' : 'uses'} left
        </span>
        <a href={purchaseLink}
          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#400847] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#592261] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#400847] sm:w-auto">
          {hasUses ? 'Buy another use' : 'Unlock 1 use'}
          <ArrowRight className="size-4 shrink-0" aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}
