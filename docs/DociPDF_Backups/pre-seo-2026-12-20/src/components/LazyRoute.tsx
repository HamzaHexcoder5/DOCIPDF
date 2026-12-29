import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { AlertTriangle, Home, RotateCw } from 'lucide-react';
import { AppLoader } from './AppLoader';
import { toUserFacingError } from '../utils/userFacingError';

/* eslint-disable @typescript-eslint/no-explicit-any */
type RouteComponent = React.ComponentType<any>;
type RouteLoader = () => Promise<{ default: RouteComponent }>;

export interface LazyRouteProps {
  /** Stable module loader, e.g. `() => import('./pages/PricingPage').then(m => ({ default: m.PricingPage }))`. */
  loader: RouteLoader;
  /** Changing this value (the route key) remounts the route. */
  resetKey: string;
  /** Human readable status shown while the chunk streams in. */
  label?: string;
  /** Optional custom rendering for routes that need props (e.g. `<LegalPage kind="privacy" />`). */
  render?: (Component: RouteComponent) => React.ReactNode;
}

interface RouteState {
  Component: RouteComponent | null;
  error: Error | null;
}

const readError = (err: unknown): Error =>
  err instanceof Error ? err : new Error(typeof err === 'string' ? err : 'The route could not be loaded.');

/**
 * Resilient lazy route loader (QA A-09).
 *
 * A failed chunk download used to blow away the entire application shell and
 * replace it with the raw "Failed to fetch dynamically imported module"
 * message. This keeps the navbar/footer mounted, shows the branded loader
 * while streaming, and renders an in-shell retry card — which re-runs the
 * import — when a chunk fails, is blocked, or belongs to a stale deploy.
 */
export const LazyRoute: React.FC<LazyRouteProps> = ({
  loader,
  resetKey,
  label = 'Loading workspace',
  render,
}) => {
  const [state, setState] = useState<RouteState>({ Component: null, error: null });
  const [attempt, setAttempt] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let alive = true;
    setState({ Component: null, error: null });

    loaderRef
      .current()
      .then((mod) => {
        if (!alive) return;
        const Component = mod?.default;
        if (typeof Component !== 'function') {
          setState({ Component: null, error: new Error('This route did not export a valid page component.') });
          return;
        }
        setState({ Component, error: null });
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setState({ Component: null, error: readError(err) });
      });

    return () => {
      alive = false;
    };
  }, [resetKey, attempt]);

  const retry = useCallback(() => setAttempt((a) => a + 1), []);

  if (state.error) {
    return <RouteRetryCard error={state.error} onRetry={retry} />;
  }

  if (!state.Component) {
    return <AppLoader label={label} />;
  }

  const Component = state.Component;
  return render ? render(Component) : <Component />;
};

export interface RouteRetryCardProps {
  error: Error;
  onRetry: () => void;
}

/** In-shell failure card with a live retry (never unmounts the app chrome). */
export const RouteRetryCard: React.FC<RouteRetryCardProps> = ({ error, onRetry }) => {
  const [retrying, setRetrying] = useState(false);

  const handleRetry = () => {
    setRetrying(true);
    // Let the button paint its pending state before re-running the import.
    window.setTimeout(() => {
      onRetry();
      setRetrying(false);
    }, 320);
  };

  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 py-16">
      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        role="alert"
        className="relative overflow-hidden rounded-3xl border border-[#400847]/15 bg-white p-8 sm:p-10 text-center shadow-[0_24px_60px_-38px_rgba(64,8,71,0.6)]"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#E7B0DE] via-[#C83D00] to-[#E7B0DE]"
        />
        <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E7B0DE]/40 text-[#C83D00]">
          <AlertTriangle className="h-7 w-7" aria-hidden="true" />
        </span>
        <h2 className="mt-5 font-display text-xl font-bold text-[#400847]">
          This section could not finish loading
        </h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-[#5D4B61] leading-relaxed">
          The rest of DociPDF is still running. This usually means a route file was blocked, the
          connection dropped, or a fresh deploy replaced the file mid-session.
        </p>
        <p className="mx-auto mt-4 max-w-lg rounded-xl border border-[#400847]/10 bg-[#FAF8FB] px-3.5 py-2.5 text-left text-sm text-[#400847]/80">
          {toUserFacingError(
            error,
            'This section did not finish loading. Retrying normally resolves it — if it persists, reload DociPDF.'
          )}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleRetry}
            disabled={retrying}
            className="inline-flex items-center gap-2 rounded-xl bg-[#C83D00] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#A63200] cursor-pointer disabled:opacity-60"
          >
            <RotateCw className={`h-4 w-4 ${retrying ? 'animate-spin' : ''}`} aria-hidden="true" />
            <span>{retrying ? 'Retrying…' : 'Retry loading this section'}</span>
          </button>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center gap-2 rounded-xl border border-[#400847]/25 px-5 py-2.5 text-sm font-semibold text-[#400847] transition-colors hover:bg-[#FAF8FB] cursor-pointer"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            <span>Reload DociPDF</span>
          </button>
        </div>
      </motion.div>
    </div>
  );
};
