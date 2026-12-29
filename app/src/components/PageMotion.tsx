import React, { useEffect, useRef, useState } from 'react';
import { motion, useScroll, useSpring } from 'motion/react';
import { ReviewCard } from './ReviewCard';
import type { ReviewItem } from '../types';

const EASE = [0.16, 1, 0.3, 1] as const;

export const PageTransition: React.FC<{
  pageKey: string;
  animateOnMount?: boolean;
  children: React.ReactNode;
}> = ({ pageKey, animateOnMount = true, children }) => (
  <motion.div
    key={pageKey}
    initial={animateOnMount ? { opacity: 0, y: 14 } : false}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -8 }}
    transition={{ duration: 0.32, ease: EASE }}
  >
    {children}
  </motion.div>
);

export const SectionReveal: React.FC<{
  children: React.ReactNode;
  className?: string;
  delay?: number;
}> = ({ children, className = '', delay = 0 }) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true, amount: 'some' }}
    transition={{ duration: 0.5, delay, ease: EASE }}
    className={className}
  >
    {children}
  </motion.div>
);

export const StaggerList: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <motion.div
    initial="hidden"
    whileInView="visible"
    viewport={{ once: true, amount: 'some' }}
    variants={{
      hidden: {},
      visible: { transition: { staggerChildren: 0.055 } },
    }}
    className={className}
  >
    {children}
  </motion.div>
);

export const StaggerItem: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => (
  <motion.div
    variants={{
      hidden: { opacity: 0, y: 14 },
      visible: { opacity: 1, y: 0, transition: { duration: 0.4, ease: EASE } },
    }}
    whileHover={{ y: -3, transition: { duration: 0.18, ease: EASE } }}
    className={className}
  >
    {children}
  </motion.div>
);

/**
 * Home Hero Document Showcase Animation:
 * Bold #400847 + #E7B0DE + #FF5A0A editorial card with floating PDF layers and scan sweep
 */
export const HeroDocumentMotion: React.FC = () => (
  <div className="relative h-28 w-full rounded-2xl bg-[#400847] p-4 overflow-hidden flex items-center justify-between shadow-md">
    <div className="relative flex items-center gap-3.5 z-10">
      <motion.div
        animate={{ y: [0, -4, 0], rotate: [-3, 0, -3] }}
        transition={{ duration: 4.4, repeat: Infinity, ease: 'easeInOut' }}
        className="w-12 h-16 rounded-lg bg-[#E7B0DE] border border-white/40 p-2 flex flex-col justify-between shrink-0"
      >
        <div className="h-1.5 w-6 rounded bg-[#400847]" />
        <div className="space-y-1">
          <div className="h-1 w-full rounded bg-[#400847]/55" />
          <div className="h-1 w-4/5 rounded bg-[#400847]/55" />
        </div>
      </motion.div>
      <motion.div
        animate={{ y: [0, 3, 0], rotate: [3, 0, 3] }}
        transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut' }}
        className="w-12 h-16 rounded-lg bg-[#FF5A0A] p-2 flex flex-col justify-between shrink-0 shadow-md"
      >
        <div className="h-1.5 w-5 rounded bg-white" />
        <div className="space-y-1">
          <div className="h-1 w-full rounded bg-white/80" />
          <div className="h-1 w-3/4 rounded bg-white/80" />
          <div className="h-1 w-5/6 rounded bg-white/80" />
        </div>
      </motion.div>
      <div className="text-white pl-1">
        <p className="text-xs font-semibold text-[#E7B0DE]">Intelligent Studio</p>
        <p className="text-sm font-display font-bold leading-snug">Diagnosis, Rescue &amp; Redaction</p>
      </div>
    </div>

    {/*
      QA A-02 — the sheen used to sweep straight through the card title.
      It is now confined to the card edges: a hairline runner along the top
      border plus a soft glow bleeding in from the right edge, where no copy
      ever sits. Text stays pinned at z-10 above both.
    */}
    <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] overflow-hidden z-0" aria-hidden="true">
      <motion.span
        animate={{ x: ['-120%', '420%'] }}
        transition={{ duration: 2.8, repeat: Infinity, repeatDelay: 0.9, ease: 'easeInOut' }}
        className="absolute left-0 top-0 block h-full w-1/4 bg-gradient-to-r from-transparent via-[#FF5A0A] to-transparent"
      />
    </div>
    <motion.div
      aria-hidden="true"
      animate={{ opacity: [0.2, 0.5, 0.2], x: [0, -10, 0] }}
      transition={{ duration: 4.6, repeat: Infinity, ease: 'easeInOut' }}
      className="pointer-events-none absolute -right-10 inset-y-0 w-24 bg-[#FF5A0A]/30 blur-xl z-0"
    />
    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-gradient-to-r from-transparent via-[#E7B0DE]/50 to-transparent z-0" aria-hidden="true" />
  </div>
);

/**
 * Tools Directory Header Animation: Orbiting PDF utility tiles
 */
export const ToolsDirectoryMotion: React.FC = () => (
  <div className="flex flex-wrap items-center gap-2">
    {['PDF', 'OCR', 'DOCX', 'XLSX'].map((tag, idx) => (
      <motion.div
        key={tag}
        animate={{ y: [0, idx % 2 === 0 ? -4 : 4, 0] }}
        transition={{ duration: 2.6, repeat: Infinity, delay: idx * 0.25, ease: 'easeInOut' }}
        className={`rounded-lg border px-3 py-1.5 font-mono text-[11px] font-bold shadow-xs sm:text-xs ${
          idx === 1
            ? 'border-[#C83D00] bg-[#C83D00] text-white'
            : 'border-[#400847] bg-[#400847] text-[#E7B0DE]'
        }`}
      >
        {tag}
      </motion.div>
    ))}
  </div>
);

/**
 * Tool Workspace Live Engine Ribbon Animation
 */
export const WorkspaceHeaderMotion: React.FC<{ active?: boolean }> = ({ active = false }) => (
  <div className="flex items-center gap-1.5 shrink-0">
    {[0, 1, 2, 3].map((idx) => (
      <motion.span
        key={idx}
        animate={{
          scale: active ? [1, 1.35, 1] : [1, 1.15, 1],
          opacity: active ? [0.5, 1, 0.5] : [0.4, 0.85, 0.4],
        }}
        transition={{ duration: active ? 0.7 : 2.1, repeat: Infinity, delay: idx * 0.18 }}
        className={`w-2.5 h-2.5 rounded-full ${idx % 2 === 0 ? 'bg-[#FF5A0A]' : 'bg-[#400847]'}`}
      />
    ))}
  </div>
);

/**
 * Document DNA Helix & Scan Sweep Animation
 */
export const DnaScanHeaderMotion: React.FC<{ scanning?: boolean }> = ({ scanning = false }) => (
  <div className="relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl bg-[#400847] p-5 text-white sm:gap-4 sm:p-6">
    <div className="min-w-0">
      <p className="text-xs font-semibold text-[#E7B0DE]">Structural Diagnostics Engine</p>
      <p className="mt-0.5 text-sm font-medium leading-snug sm:font-display sm:text-lg sm:font-bold">
        {scanning ? 'Inspecting Pages, Fonts & Dimensions...' : 'Every Repair Verified Post-Execution'}
      </p>
    </div>
    <div className="flex shrink-0 items-center gap-1.5 sm:gap-2" aria-hidden="true">
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <motion.div
          key={i}
          animate={{
            scaleY: scanning ? [0.5, 1.45, 0.5] : [0.75, 1.18, 0.75],
            opacity: [0.65, 1, 0.65],
          }}
          transition={{
            duration: scanning ? 0.75 : 2.1,
            repeat: Infinity,
            delay: i * 0.14,
            ease: 'easeInOut',
          }}
          className={`h-6 w-1.5 rounded-full sm:h-8 sm:w-2 ${i % 2 === 0 ? 'bg-[#FF5A0A]' : 'bg-[#E7B0DE]'}`}
        />
      ))}
    </div>
  </div>
);

/**
 * Privacy Radar Sweeping Concentric Rings Animation
 */
export const PrivacyRadarMotion: React.FC<{ active?: boolean }> = ({ active = false }) => (
  <div className="relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl bg-[#400847] p-5 text-white sm:gap-4 sm:p-6">
    <div className="min-w-0">
      <p className="text-xs font-semibold text-[#E7B0DE]">Zero-Assumption PII Shield</p>
      <p className="mt-0.5 text-sm font-medium leading-snug sm:font-display sm:text-lg sm:font-bold">
        {active
          ? 'Radar sweep in progress — locating emails, IDs, phones & names...'
          : 'Review every finding before underlying PDF text streams are permanently stripped.'}
      </p>
    </div>
    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center sm:h-12 sm:w-12" aria-hidden="true">
      <motion.span
        animate={{ scale: [0.6, 1.35], opacity: [0.85, 0] }}
        transition={{ duration: active ? 1.0 : 2.5, repeat: Infinity, ease: 'easeOut' }}
        className="absolute inset-0 rounded-full border-2 border-[#FF5A0A]"
      />
      <motion.span
        animate={{ scale: [0.6, 1.2], opacity: [0.7, 0] }}
        transition={{ duration: active ? 1.0 : 2.5, repeat: Infinity, delay: 0.5, ease: 'easeOut' }}
        className="absolute inset-0 rounded-full border-2 border-[#E7B0DE]/50"
      />
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: active ? 1.8 : 6.5, repeat: Infinity, ease: 'linear' }}
        className="h-6 w-6 rounded-full border-2 border-[#E7B0DE]/50 border-t-[#FF5A0A] sm:h-7 sm:w-7"
      />
    </div>
  </div>
);

/**
 * PDF Trust Check shield scan animation.
 *
 * The shield seal pulses while the engine verifies signatures; four small
 * signal bars sweep in the background like a verifier cycling through digest,
 * cryptography, coverage and forensics.
 */
export const TrustCheckMotion: React.FC<{ active?: boolean }> = ({ active = false }) => (
  <div className="relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl bg-[#400847] p-5 text-white sm:gap-4 sm:p-6">
    <div className="min-w-0">
      <p className="text-xs font-semibold text-[#E7B0DE]">Cryptographic Verification Engine</p>
      <p className="mt-0.5 text-sm font-medium leading-snug sm:font-display sm:text-lg sm:font-bold">
        {active
          ? 'Recomputing digests, signatures, byte ranges and forensics...'
          : 'Signature, tamper, hidden-content and metadata checks — nothing is uploaded.'}
      </p>
    </div>
    <div className="relative flex h-10 w-10 shrink-0 items-center justify-center sm:h-12 sm:w-12" aria-hidden="true">
      <motion.span
        animate={active ? { scale: [0.85, 1.1, 0.85], opacity: [0.5, 1, 0.5] } : { opacity: [0.45, 0.8, 0.45] }}
        transition={{ duration: active ? 1.1 : 2.8, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute inset-0 rounded-full border-2 border-[#FF5A0A]"
      />
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: active ? 1.4 : 7, repeat: Infinity, ease: 'linear' }}
        className="h-7 w-7 rounded-full border-2 border-[#E7B0DE]/50 border-t-[#FF5A0A] sm:h-8 sm:w-8"
      />
      <motion.span
        animate={{ opacity: [0.3, 1, 0.3] }}
        transition={{ duration: active ? 0.9 : 2.4, repeat: Infinity, ease: 'easeInOut' }}
        className="absolute h-2.5 w-2.5 rounded-full bg-[#E7B0DE] sm:h-3 sm:w-3"
      />
    </div>
  </div>
);

/**
 * Document Rescue Alignment Animation
 */
export const RescueAlignMotion: React.FC<{ active?: boolean }> = ({ active = false }) => (
  <div className="relative flex items-center justify-between gap-3 overflow-hidden rounded-2xl bg-[#400847] p-5 text-white sm:gap-4 sm:p-6">
    <div className="min-w-0">
      <p className="text-xs font-semibold text-[#E7B0DE]">Structural Recovery</p>
      <p className="mt-0.5 text-sm font-medium leading-snug sm:font-display sm:text-lg sm:font-bold">
        {active ? 'Realigning broken streams and rebuilding page geometry...' : 'Realigning skewed line-wraps, dimensions, and broken streams.'}
      </p>
    </div>
    <div className="w-16 shrink-0 space-y-1.5 sm:w-20" aria-hidden="true">
      {[0, 1, 2].map((row) => (
        <motion.div
          key={row}
          animate={{ x: [row % 2 === 0 ? -8 : 8, 0, row % 2 === 0 ? -8 : 8] }}
          transition={{ duration: active ? 1.1 : 2.6, repeat: Infinity, ease: 'easeInOut', delay: row * 0.18 }}
          className={`h-1.5 rounded-full ${row === 1 ? 'bg-[#FF5A0A]' : 'bg-[#E7B0DE]'}`}
        />
      ))}
    </div>
  </div>
);

/**
 * Layout Memory Snap-Grid Animation
 */
export const LayoutGridMotion: React.FC = () => (
  <div className="rounded-2xl bg-[#400847] text-white p-5 flex items-center justify-between gap-4">
    <div>
      <p className="text-xs font-semibold text-[#E7B0DE]">Margin &amp; Typography Benchmark</p>
      <p className="text-sm font-medium mt-0.5">Comparing live page geometry, fonts, headings, and tables against your saved blueprint.</p>
    </div>
    <div className="grid grid-cols-2 gap-1.5 w-14 shrink-0">
      {[0, 1, 2, 3].map((cell) => (
        <motion.div
          key={cell}
          animate={{ opacity: [0.45, 1, 0.45], scale: [0.92, 1.02, 0.92] }}
          transition={{ duration: 2.3, repeat: Infinity, delay: cell * 0.24 }}
          className={`h-5 rounded ${cell === 1 ? 'bg-[#FF5A0A]' : 'bg-[#E7B0DE]'}`}
        />
      ))}
    </div>
  </div>
);

/**
 * Pricing Currency Pulse Ribbon
 */
export const PricingHeroMotion: React.FC<{ currency: string }> = ({ currency }) => (
  <div className="rounded-2xl bg-[#400847] text-white p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
    <div className="min-w-0">
      <p className="text-xs font-semibold text-[#E7B0DE]">Global Multi-Currency Billing</p>
      <p className="text-sm font-medium mt-1 leading-relaxed">
        Live transparent conversion displayed in{' '}
        <span className="font-mono font-bold text-[#C83D00]">{currency}</span> before confirmation.
      </p>
    </div>
    <div className="flex items-center gap-2 flex-wrap shrink-0">
      {['USD', 'EUR', 'INR', 'GBP'].map((code, i) => (
        <motion.span
          key={code}
          animate={{ y: [0, -4, 0] }}
          transition={{ duration: 2.2, repeat: Infinity, delay: i * 0.22, ease: 'easeInOut' }}
          className={`px-2.5 py-1 rounded-lg font-mono text-xs font-bold ${
            code === currency ? 'bg-[#C83D00] text-white' : 'bg-white/10 text-[#E7B0DE]'
          }`}
        >
          {code}
        </motion.span>
      ))}
    </div>
  </div>
);

/**
 * Reviews Page Floating Star Cascade
 */
export const ReviewsBannerMotion: React.FC = () => (
  <div className="flex flex-col gap-3 rounded-2xl bg-[#400847] p-5 text-white sm:flex-row sm:items-center sm:justify-between sm:gap-4">
    <div className="min-w-0">
      <p className="text-xs font-semibold text-[#E7B0DE]">Verified Customer Voices</p>
      <p className="mt-0.5 text-sm text-white/90">Every published rating is calculated strictly from genuine moderated submissions.</p>
    </div>
    <div className="flex shrink-0 items-center gap-1.5">
      {[0, 1, 2, 3, 4].map((s) => (
        <motion.span
          key={s}
          animate={{ y: [0, -5, 0], scale: [1, 1.15, 1] }}
          transition={{ duration: 2, repeat: Infinity, delay: s * 0.16, ease: 'easeInOut' }}
          className="text-[#FF5A0A] text-xl leading-none"
          aria-hidden="true"
        >
          ★
        </motion.span>
      ))}
    </div>
  </div>
);

/**
 * Contact Page Paper-Plane / Signal Dispatch Animation
 */
export const ContactDispatchMotion: React.FC = () => (
  <div className="rounded-2xl bg-[#400847] text-white p-5 flex items-center justify-between gap-4 overflow-hidden">
    <div>
      <p className="text-xs font-semibold text-[#E7B0DE]">Direct Requirement Tracking</p>
      <p className="text-sm text-white/90">Every submission generates a Request ID and syncs cleanly to our workflow ledger.</p>
    </div>
    <motion.div
      animate={{ x: [0, 8, 0], y: [0, -4, 0] }}
      transition={{ duration: 2.8, repeat: Infinity, ease: 'easeInOut' }}
      className="w-12 h-12 rounded-xl bg-[#FF5A0A] flex items-center justify-center shrink-0 shadow-md"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M22 2L11 13" />
        <path d="M22 2L15 22L11 13L2 9L22 2Z" />
      </svg>
    </motion.div>
  </div>
);

/**
 * Human Review Specialist Verification Animation
 */
export const HumanReviewMotion: React.FC = () => (
  <div className="rounded-2xl bg-[#400847] text-white p-5 flex items-center justify-between gap-4">
    <div>
      <p className="text-xs font-semibold text-[#E7B0DE]">Specialist Verification Queue</p>
      <p className="text-sm text-white/90">Real human layout and compliance review—status updates only upon genuine specialist sign-off.</p>
    </div>
    <motion.div
      animate={{ rotate: [0, 6, -6, 0], scale: [1, 1.06, 1] }}
      transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut' }}
      className="w-12 h-12 rounded-xl bg-[#E7B0DE] text-[#400847] flex items-center justify-center font-display font-extrabold text-sm shrink-0"
    >
      QA
    </motion.div>
  </div>
);

/**
 * Sticky top scroll-progress indicator
 */
export const ScrollProgressBar: React.FC = () => {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 30,
    restDelta: 0.001,
  });

  return (
    <motion.div
      style={{ scaleX }}
      className="origin-left h-[3px] w-full bg-gradient-to-r from-[#FF5A0A] via-[#400847] to-[#FF5A0A]"
      aria-hidden="true"
    />
  );
};

/**
 * Ambient corner light for hero sections (QA A-03).
 *
 * The previous version floated rings and pale tiles through the middle of the
 * band, where they crossed the headline and paragraph at 768–1920px. Every
 * light source is now anchored *outside* the canvas so it only bleeds in from
 * the corners and never enters the copy column.
 */
export const HeroAmbientShapes: React.FC = () => (
  <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
    <motion.div
      animate={{ opacity: [0.5, 0.85, 0.5], scale: [1, 1.06, 1] }}
      transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut' }}
      className="absolute -top-36 -right-32 h-80 w-80 rounded-full bg-[#FF5A0A]/18 blur-3xl"
    />
    <motion.div
      animate={{ opacity: [0.55, 0.9, 0.55], scale: [1, 1.05, 1] }}
      transition={{ duration: 11, repeat: Infinity, ease: 'easeInOut' }}
      className="absolute -bottom-40 -left-36 h-96 w-96 rounded-full bg-white/40 blur-3xl"
    />
  </div>
);

/**
 * Customer Reviews carousel.
 *
 * A clean, chrome-free rail: swipe on touch, drag with a mouse, or use a
 * trackpad. On wide screens the rail also glides horizontally as the page
 * scrolls. Edge fades hint at the remaining cards — no dots or arrows chrome.
 */
export const ScrollReviewsTrack: React.FC<{ reviews: ReviewItem[] }> = ({ reviews }) => {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const dragState = useRef<{ startX: number; startLeft: number } | null>(null);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const sync = React.useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setCanPrev(el.scrollLeft > 8);
    setCanNext(el.scrollLeft < max - 8);
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    sync();
    const raf = requestAnimationFrame(sync);
    el.addEventListener('scroll', sync, { passive: true });
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('scroll', sync);
      observer.disconnect();
    };
  }, [sync]);

  // Scroll-linked glide: on wide screens the review rail drifts horizontally
  // as the page scrolls past it. Crucially this works on the *delta* of page
  // scroll rather than an absolute mapping, so anywhere the visitor has dragged
  // or scrolled to keeps its position and simply continues from there — it
  // never snaps back to the start.
  useEffect(() => {
    const el = scrollerRef.current;
    const wrap = wrapperRef.current;
    if (!el || !wrap) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
    const wide = window.matchMedia('(min-width: 1024px)');
    let lastY = window.scrollY;
    let raf = 0;
    const glide = () => {
      raf = 0;
      const y = window.scrollY;
      const dy = y - lastY;
      lastY = y;
      if (!dy || reduce.matches || !wide.matches) return;
      const rect = wrap.getBoundingClientRect();
      const vh = window.innerHeight || document.documentElement.clientHeight;
      // Only translate page movement into rail movement while the rail is near
      // the viewport, so it never creeps while the visitor is far away.
      if (rect.bottom < -160 || rect.top > vh + 160) return;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 4) return;
      const factor = max / Math.max(1, rect.height + vh);
      const next = Math.min(max, Math.max(0, el.scrollLeft + dy * factor));
      if (Math.abs(next - el.scrollLeft) > 0.5) {
        el.scrollLeft = next;
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(glide);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reviews.length]);

  // Mouse drag-to-scroll keeps the rail navigable on desktop/laptop now that
  // the visible arrow buttons are gone. Touch devices keep native momentum.
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const el = scrollerRef.current;
    if (!el) return;
    dragState.current = { startX: e.clientX, startLeft: el.scrollLeft };
    el.setPointerCapture?.(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragState.current;
    const el = scrollerRef.current;
    if (!drag || !el) return;
    const dx = e.clientX - drag.startX;
    if (Math.abs(dx) < 3) return;
    el.scrollLeft = drag.startLeft - dx;
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollerRef.current;
    if (el && dragState.current) el.releasePointerCapture?.(e.pointerId);
    dragState.current = null;
  };

  return (
    <div className="relative" ref={wrapperRef}>
      <div
        className={`pointer-events-none absolute inset-y-0 left-0 z-10 w-8 bg-gradient-to-r from-white to-transparent transition-opacity duration-200 sm:w-10 ${
          canPrev ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden="true"
      />
      <div
        className={`pointer-events-none absolute inset-y-0 right-0 z-10 w-8 bg-gradient-to-l from-white to-transparent transition-opacity duration-200 sm:w-10 ${
          canNext ? 'opacity-100' : 'opacity-0'
        }`}
        aria-hidden="true"
      />

      <div
        ref={scrollerRef}
        className="hay-scroll-x flex cursor-grab items-stretch gap-6 overflow-x-auto overscroll-x-contain active:cursor-grabbing"
        role="list"
        aria-label="Customer reviews"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        {reviews.map((rev) => (
          <div key={rev.id} data-review className="shrink-0" role="listitem">
            <ReviewCard review={rev} variant="scroll" />
          </div>
        ))}
      </div>
    </div>
  );
};
