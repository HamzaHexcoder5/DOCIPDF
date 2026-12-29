import React from 'react';
import { motion } from 'motion/react';
import { BrandLogo } from './BrandLogo';

export interface AppLoaderProps {
  /** Short status line under the mark, e.g. "Loading workspace…". */
  label?: string;
  /** `inline` = sits inside the page shell · `page` = fills the viewport. */
  variant?: 'inline' | 'page';
}

const SHIMMER_DOTS = [0, 1, 2];
const ORBIT_SPARKS = [0, 1, 2];

/** Sticky nav height (68px) + breathing room, used to centre the panel. */
const SHELL_OFFSET = 'calc(100dvh - 4.25rem)';

/**
 * Branded loading state used for every lazy route.
 *
 * A white panel that is centred horizontally and vertically in the area below
 * the sticky header (equal space above and below), holding a compact animated
 * document mark with an orbiting ring, a status line and a shimmering rail.
 * Everything inside the panel is centred with flexbox, and the whole state
 * stays fully readable with `prefers-reduced-motion`.
 */
export const AppLoader: React.FC<AppLoaderProps> = ({
  label = 'Loading workspace',
  variant = 'inline',
}) => {
  const isPage = variant === 'page';

  const stage = (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="flex w-full flex-col items-center justify-center px-4 py-6"
    >
      {/* Compact animated mark: ring (with guide dots) + arc + floating logo */}
      <div className="relative flex h-24 w-24 items-center justify-center">
        {/* Orbiting outer ring with three evenly spaced guide dots */}
        <motion.span
          aria-hidden="true"
          className="absolute h-24 w-24 rounded-full border-2 border-dashed border-[#400847]/25"
          animate={{ rotate: 360 }}
          transition={{ duration: 9, repeat: Infinity, ease: 'linear' }}
        >
          {ORBIT_SPARKS.map((i) => {
            const angle = ((i * 120 - 90) * Math.PI) / 180;
            const x = 48 * Math.cos(angle) - 3;
            const y = 48 * Math.sin(angle) - 3;
            return (
              <motion.span
                key={i}
                className="absolute h-1.5 w-1.5 rounded-full bg-[#FF5A0A]"
                style={{ left: `calc(50% + ${x.toFixed(2)}px)`, top: `calc(50% + ${y.toFixed(2)}px)` }}
                animate={{ opacity: [0.35, 1, 0.35] }}
                transition={{ duration: 2.4, repeat: Infinity, delay: i * 0.5, ease: 'easeInOut' }}
              />
            );
          })}
        </motion.span>
        {/* Sweeping arc */}
        <motion.span
          aria-hidden="true"
          className="absolute h-24 w-24 rounded-full border-2 border-transparent border-t-[#C83D00] border-r-[#E7B0DE]"
          animate={{ rotate: -360 }}
          transition={{ duration: 1.35, repeat: Infinity, ease: 'linear' }}
        />
        {/* Floating brand mark */}
        <motion.span
          aria-hidden="true"
          className="relative flex h-16 w-16 items-center justify-center rounded-2xl border border-[#400847]/15 bg-white shadow-[0_10px_30px_-14px_rgba(64,8,71,0.5)]"
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
        >
          <BrandLogo variant="compact" theme="light" />
          <span className="absolute -bottom-1 -right-1 h-3.5 w-3.5 rounded-full bg-[#C83D00] ring-2 ring-white" />
        </motion.span>
      </div>

      {/* Status line with animated ellipsis */}
      <p className="mt-5 flex items-center gap-1.5 font-display text-sm font-bold text-[#400847]">
        <span>{label}</span>
        <span className="inline-flex gap-0.5" aria-hidden="true">
          {SHIMMER_DOTS.map((i) => (
            <motion.span
              key={i}
              className="h-1 w-1 rounded-full bg-[#C83D00]"
              animate={{ opacity: [0.2, 1, 0.2], y: [0, -2, 0] }}
              transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.18, ease: 'easeInOut' }}
            />
          ))}
        </span>
      </p>

      {/* Shimmering progress rail */}
      <div
        aria-hidden="true"
        className="relative mt-4 h-1.5 w-48 max-w-[64vw] overflow-hidden rounded-full bg-[#400847]/10"
      >
        <motion.span
          className="absolute inset-y-0 w-1/2 rounded-full bg-gradient-to-r from-transparent via-[#C83D00] to-transparent"
          animate={{ x: ['-110%', '220%'] }}
          transition={{ duration: 1.35, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>
    </div>
  );

  if (isPage) {
    return (
      <div className="flex min-h-[70vh] items-center justify-center bg-[#FAF8FB] px-6 py-6">
        <div className="flex w-full max-w-3xl items-center justify-center rounded-3xl border border-[#400847]/10 bg-white/70 px-6 py-8 shadow-[0_18px_50px_-32px_rgba(64,8,71,0.5)]">
          {stage}
        </div>
      </div>
    );
  }

  // Sits a comfortable distance below the sticky header, with a modest,
  // roughly equal margin above and below — no big empty band around the panel.
  return (
    <div className="mx-auto flex w-full max-w-7xl items-center justify-center px-4 pt-10 sm:px-6 sm:pt-12">
      <div className="flex w-full items-center justify-center rounded-3xl border border-[#400847]/10 bg-white/70 px-4 py-7 shadow-[0_18px_50px_-32px_rgba(64,8,71,0.5)] sm:px-6 sm:py-8">
        {stage}
      </div>
    </div>
  );
};
