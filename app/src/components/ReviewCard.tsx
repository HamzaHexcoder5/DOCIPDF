import React from 'react';
import { motion } from 'motion/react';
import { BadgeCheck, Quote, Star } from 'lucide-react';
import type { ReviewItem } from '../types';

export interface ReviewCardProps {
  review: ReviewItem;
  /** `scroll` = glide track on the homepage · `list` = stacked column on the reviews page */
  variant?: 'scroll' | 'list';
  dateLabel?: string;
  className?: string;
}

const initialsOf = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('') || 'H';

const TINTS = [
  'bg-[#E7B0DE] text-[#400847]',
  'bg-[#400847] text-[#E7B0DE]',
  'bg-[#C83D00] text-white',
  'bg-[#E7B0DE]/70 text-[#400847]',
];

const tintFor = (seed: string) => {
  const code = seed.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  return TINTS[code % TINTS.length];
};

/**
 * Single review presentation used by the homepage glide track and the
 * reviews page list, so both surfaces share one polished design:
 * initials avatar, verified badge, star row, quote block and attribution.
 */
export const ReviewCard: React.FC<ReviewCardProps> = ({
  review,
  variant = 'list',
  dateLabel,
  className = '',
}) => {
  const isScroll = variant === 'scroll';
  const widthClass = isScroll ? 'w-[300px] sm:w-[352px] shrink-0' : 'w-full';

  return (
    <motion.article
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      whileInView={{ opacity: 1, y: 0, scale: 1 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
      whileHover={{ y: -5, transition: { duration: 0.2, ease: [0.16, 1, 0.3, 1] } }}
      className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border border-[#400847]/12 bg-white p-5 sm:p-6 shadow-[0_10px_30px_-24px_rgba(64,8,71,0.55)] transition-colors hover:border-[#C83D00]/45 ${widthClass} ${className}`}
    >
      {/* Accent ribbon */}
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#E7B0DE] via-[#C83D00] to-[#E7B0DE] opacity-70 transition-opacity group-hover:opacity-100"
      />

      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            aria-hidden="true"
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full font-display text-sm font-extrabold ring-2 ring-white shadow-sm ${tintFor(
              review.displayName || review.id
            )}`}
          >
            {initialsOf(review.displayName || 'DociPDF')}
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-1 truncate font-display text-sm font-bold text-[#400847]">
              <span className="truncate">{review.displayName}</span>
              <BadgeCheck className="h-3.5 w-3.5 shrink-0 text-[#C83D00]" aria-label="Verified review" />
            </p>
            <p className="mt-0.5 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#5D4B61]">
              {dateLabel && <span className="font-mono normal-case tracking-normal">{dateLabel}</span>}
              {dateLabel && review.toolName && <span aria-hidden="true">·</span>}
              {review.toolName && <span className="truncate">{review.toolName}</span>}
            </p>
          </div>
        </div>
        <Quote className="h-6 w-6 shrink-0 text-[#E7B0DE] transition-colors group-hover:text-[#C83D00]/60" aria-hidden="true" />
      </div>

      <div
        className="mt-4 flex items-center gap-0.5"
        role="img"
        aria-label={`${review.rating} out of 5 stars`}
      >
        {Array.from({ length: 5 }).map((_, i) => (
          <Star
            key={i}
            className={`h-4 w-4 ${
              i < review.rating ? 'fill-[#C83D00] text-[#C83D00]' : 'text-[#400847]/20'
            }`}
          />
        ))}
        <span className="ml-1.5 font-mono text-[11px] font-bold text-[#5D4B61]">
          {review.rating}.0
        </span>
      </div>

      <h3
        className={`mt-3 break-words font-display text-base font-bold leading-snug text-[#400847] ${
          isScroll ? 'line-clamp-2' : ''
        }`}
      >
        {review.title}
      </h3>
      <p
        className={`mt-1.5 break-words text-sm leading-relaxed text-[#5D4B61] ${
          isScroll ? 'line-clamp-5' : ''
        }`}
      >
        {review.comment}
      </p>

      {review.adminResponse && (
        <div className="mt-3 rounded-xl border border-[#400847]/10 bg-[#FAF8FB] p-3 text-xs text-[#400847]">
          <span className="font-bold">DociPDF Team:</span> {review.adminResponse}
        </div>
      )}

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-[#400847]/10 pt-3.5 text-[11px] font-semibold text-[#5D4B61]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-1.5 w-1.5 rounded-full bg-[#C83D00]" aria-hidden="true" />
          Moderated &amp; published
        </span>
        <span className="font-mono">{review.toolName ? 'Tool review' : 'Platform review'}</span>
      </div>
    </motion.article>
  );
};
