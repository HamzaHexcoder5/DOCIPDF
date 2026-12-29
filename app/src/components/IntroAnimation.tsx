import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { BrandLogo } from './BrandLogo';

interface IntroAnimationProps {
  onComplete: () => void;
}

export const IntroAnimation: React.FC<IntroAnimationProps> = ({ onComplete }) => {
  const [stage, setStage] = useState<'page' | 'transform' | 'ready' | 'done'>('page');

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) {
      onComplete();
      return;
    }

    const t1 = setTimeout(() => setStage('transform'), 450);
    const t2 = setTimeout(() => setStage('ready'), 1050);
    const t3 = setTimeout(() => {
      setStage('done');
      onComplete();
    }, 2000);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [onComplete]);

  return (
    <AnimatePresence>
      {stage !== 'done' && (
        <motion.div
          initial={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] } }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#E7B0DE] px-6"
          role="dialog"
          aria-label="DociPDF Introduction"
        >
          <div className="relative flex flex-col items-center max-w-md w-full">
            {/* Animated Document Transformation Scene */}
            <motion.div
              initial={{ opacity: 0, y: 14, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-40 h-48 rounded-2xl bg-white border-2 border-[#400847] shadow-xl flex flex-col justify-between p-4 overflow-hidden"
            >
              {/* Folded Corner */}
              <div className="absolute top-0 right-0 w-9 h-9 bg-[#FF5A0A] rounded-bl-xl" />

              {/* Animated PDF-A Brand Mark */}
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: stage === 'page' ? 0.92 : 1.05 }}
                transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                className="flex items-center gap-1.5"
              >
                <BrandLogo variant="compact" theme="light" />
              </motion.div>

              {/* Document Lines Organizing */}
              <div className="space-y-2.5 my-2">
                <motion.div
                  animate={{
                    x: stage === 'page' ? -8 : 0,
                    opacity: stage === 'page' ? 0.45 : 1,
                  }}
                  transition={{ duration: 0.45 }}
                  className="h-2.5 w-4/5 rounded bg-[#400847]"
                />
                <motion.div
                  animate={{
                    x: stage === 'page' ? 10 : 0,
                    opacity: stage === 'page' ? 0.4 : 0.9,
                  }}
                  transition={{ duration: 0.45, delay: 0.06 }}
                  className="h-2 w-full rounded bg-[#E7B0DE]"
                />
                <motion.div
                  animate={{
                    x: stage === 'page' ? -5 : 0,
                    opacity: stage === 'page' ? 0.35 : 0.75,
                  }}
                  transition={{ duration: 0.45, delay: 0.12 }}
                  className="h-2 w-5/6 rounded bg-[#400847]/25"
                />
              </div>

              {/* Readiness Checkmark */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-[11px] font-semibold text-[#400847]">Document Ready</span>
                <motion.div
                  initial={{ scale: 0, opacity: 0 }}
                  animate={{
                    scale: stage === 'ready' ? 1 : 0.4,
                    opacity: stage === 'ready' ? 1 : 0,
                  }}
                  transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
                  className="w-6 h-6 rounded-full bg-[#FF5A0A] text-white flex items-center justify-center"
                >
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <path d="M20 6L9 17l-5-5" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </motion.div>
              </div>
            </motion.div>

            {/* DociPDF Brand Lockup */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: stage === 'page' ? 0.65 : 1, y: 0 }}
              transition={{ duration: 0.45 }}
              className="mt-6 flex flex-col items-center text-center"
            >
              <BrandLogo variant="horizontal" theme="light" />
              <p className="mt-2 text-sm font-medium text-[#400847]/90">
                Every Document. Perfectly Prepared.
              </p>
            </motion.div>

            <button
              type="button"
              onClick={() => {
                setStage('done');
                onComplete();
              }}
              className="mt-8 text-xs font-medium text-[#400847]/70 hover:text-[#400847] underline underline-offset-4 transition-colors cursor-pointer"
            >
              Skip intro
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
