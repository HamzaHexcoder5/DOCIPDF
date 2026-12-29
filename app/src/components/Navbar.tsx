import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, Menu, X, User as UserIcon, ShieldCheck, LogOut } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { BalanceChip } from './BalanceChip';
import { ScrollProgressBar } from './PageMotion';
import { useApp } from '../context/AppContext';
import type { PageRoute } from '../types';

/**
 * Layout note (signed-in header overflow fix)
 *
 * The header used to switch to the full desktop layout at `lg` (1024 px) and
 * keep every item `shrink-0`. Signed in, the balance chip + account controls +
 * PDF Tools need far more room than 1024 px (and even more than the 1280 px
 * container), so the right-hand side was pushed past the viewport and the page
 * gained a horizontal scrollbar.
 *
 * The row now measures the real width of the brand, the full navigation and
 * the account controls and only uses the full layout while all three fit. If
 * they do not, the compact (hamburger) navigation replaces them *before*
 * anything is clipped — at any width, zoom level, balance size or name length.
 * Display names are truncated locally (max 110 px); the account menu always
 * shows the complete name and e-mail, and the compact drawer does too.
 */

/** Classes for the hidden measurement copy of the full navigation + account zone. */
const HIDDEN_MEASURE_HOST = 'pointer-events-none invisible absolute left-0 top-0 h-0 w-0 overflow-hidden';

export const Navbar: React.FC = () => {
  const { page, navigate, user, isAdmin, logout, t } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  // Compact first: the layout effect below measures before the first paint and
  // switches to the full navigation only when it provably fits.
  const [compactNav, setCompactNav] = useState(true);

  const rowRef = useRef<HTMLDivElement>(null);
  const logoRef = useRef<HTMLButtonElement>(null);
  const navZoneRef = useRef<HTMLDivElement>(null);
  const authZoneRef = useRef<HTMLDivElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);

  const displayName = user?.displayName || t('nav.dashboard');

  // QA A-07 — tapping a link changed the URL but left the drawer open.
  // Any route change (and any resize into desktop layout) collapses it.
  useEffect(() => {
    setMobileOpen(false);
    setMoreOpen(false);
    setAccountOpen(false);
  }, [page]);

  /** True only when brand + full nav + account controls all fit inside the row. */
  const measureHeader = useCallback(() => {
    const row = rowRef.current;
    const logo = logoRef.current;
    const navZone = navZoneRef.current;
    const authZone = authZoneRef.current;
    if (!row || !logo || !navZone || !authZone) return;
    const style = window.getComputedStyle(row);
    const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const gap = parseFloat(style.columnGap) || parseFloat(style.gap) || 16;
    const available = row.clientWidth - padding;
    const needed =
      logo.getBoundingClientRect().width +
      navZone.getBoundingClientRect().width +
      authZone.getBoundingClientRect().width +
      gap * 2;
    // 1 px tolerance for sub-pixel font metrics; anything wider switches to
    // the compact navigation instead of clipping a control.
    setCompactNav(needed > available + 1);
  }, []);

  useLayoutEffect(() => {
    measureHeader();
    const row = rowRef.current;
    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measureHeader);
    };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    if (row && observer) observer.observe(row);
    window.addEventListener('resize', schedule);
    if (document.fonts?.ready) document.fonts.ready.then(schedule).catch(() => {});
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [measureHeader, compactNav, user, isAdmin, displayName, t]);

  // Leaving compact mode means the hamburger (and its drawer) is gone.
  useEffect(() => {
    if (!compactNav) {
      setMobileOpen(false);
      setMoreOpen(false);
      setAccountOpen(false);
    }
  }, [compactNav]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  // Account / Exclusive menus close on outside click or Escape; Escape returns
  // focus to the control that opened the menu.
  useEffect(() => {
    if (!accountOpen && !moreOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (accountOpen && accountRef.current && target && !accountRef.current.contains(target)) {
        setAccountOpen(false);
      }
      if (moreOpen && target instanceof Element && !target.closest('[data-nav-more]')) {
        setMoreOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (accountOpen) {
        setAccountOpen(false);
        accountButtonRef.current?.focus();
      }
      if (moreOpen) setMoreOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [accountOpen, moreOpen]);

  const linkClass = (active: boolean) =>
    `relative text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1.5 ${
      active ? 'text-[#400847]' : 'text-[#400847]/75 hover:text-[#400847]'
    }`;

  const go = (p: PageRoute) => {
    setMoreOpen(false);
    setAccountOpen(false);
    setMobileOpen(false);
    navigate(p);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#E7B0DE]/95 backdrop-blur-md border-b border-[#400847]/15">
      <div ref={rowRef} className="relative max-w-7xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Unified Leaf-A Brand Wordmark */}
        <motion.button
          ref={logoRef}
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => go('home')}
          className="flex shrink-0 items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C83D00] rounded-lg cursor-pointer"
          aria-label="DociPDF Home"
        >
          <BrandLogo variant="horizontal" theme="light" />
        </motion.button>

        {/* Zone 2 + 3: full desktop navigation and account controls.
            While compact, they stay in the DOM inside a zero-size clipped host so
            their natural widths can be measured; `inert` + `visibility:hidden`
            keep them out of the tab order and the accessibility tree. */}
        <div
          className={compactNav ? HIDDEN_MEASURE_HOST : 'contents'}
          aria-hidden={compactNav ? true : undefined}
          inert={compactNav ? true : undefined}
        >
          {/* Zone 2: Primary Single-Line Navigation */}
          <div ref={navZoneRef} className={compactNav ? 'flex w-max items-center' : 'flex shrink-0 items-center'}>
            <nav className="flex items-center gap-2.5" aria-label="Primary Navigation">
              {(
                [
                  ['home', t('nav.home'), page === 'home'],
                  ['tools', t('nav.tools'), page === 'tools' || page === 'tool-workspace'],
                  ['document-rescue', t('nav.rescue'), page === 'document-rescue'],
                  ['document-dna', t('nav.dna'), page === 'document-dna'],
                  ['pricing', t('nav.pricing'), page === 'pricing'],
                ] as const
              ).map(([route, label, active]) => (
                <button
                  key={route}
                  type="button"
                  onClick={() => go(route as PageRoute)}
                  className={linkClass(Boolean(active))}
                >
                  <span>{label}</span>
                  {active && (
                    <motion.span
                      layoutId="navActiveUnderline"
                      className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#C83D00]"
                    />
                  )}
                </button>
              ))}

              <div className="relative" data-nav-more>
                <button
                  type="button"
                  onClick={() => setMoreOpen((v) => !v)}
                  className="inline-flex items-center gap-1 text-sm font-semibold text-[#400847]/75 hover:text-[#400847] whitespace-nowrap shrink-0 cursor-pointer py-1"
                  aria-expanded={moreOpen}
                  aria-haspopup="true"
                >
                  <span>{t('nav.exclusive')}</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${moreOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                <AnimatePresence>
                  {moreOpen && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.98 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.98 }}
                      transition={{ duration: 0.16 }}
                      className="absolute right-0 mt-2 w-56 rounded-xl bg-white border border-[#400847]/15 shadow-xl py-2 z-50"
                      onMouseLeave={() => setMoreOpen(false)}
                    >
                      <button type="button" onClick={() => go('privacy-radar')} className="w-full text-start px-4 py-2 text-sm text-[#400847] hover:bg-[#E7B0DE]/30 cursor-pointer">
                        {t('nav.privacy')}
                      </button>
                      <button type="button" onClick={() => go('trust-check')} className="w-full text-start px-4 py-2 text-sm text-[#400847] hover:bg-[#E7B0DE]/30 cursor-pointer">
                        {t('nav.trust')}
                      </button>
                      <button type="button" onClick={() => go('layout-memory')} className="w-full text-start px-4 py-2 text-sm text-[#400847] hover:bg-[#E7B0DE]/30 cursor-pointer">
                        {t('nav.layout')}
                      </button>
                      <button type="button" onClick={() => go('human-review')} className="w-full text-start px-4 py-2 text-sm text-[#400847] hover:bg-[#E7B0DE]/30 cursor-pointer">
                        {t('footer.humanReview')}
                      </button>
                      <button type="button" onClick={() => go('how-it-works')} className="w-full text-start px-4 py-2 text-sm text-[#400847] hover:bg-[#E7B0DE]/30 cursor-pointer">
                        {t('footer.about')} / How It Works
                      </button>
                      <button type="button" onClick={() => go('reviews')} className="w-full text-start px-4 py-2 text-sm text-[#400847] hover:bg-[#E7B0DE]/30 cursor-pointer">
                        {t('nav.reviews')}
                      </button>
                      <button type="button" onClick={() => go('faq')} className="w-full text-start px-4 py-2 text-sm text-[#400847] hover:bg-[#E7B0DE]/30 cursor-pointer">
                        {t('footer.faq')}
                      </button>
                      <button type="button" onClick={() => go('contact')} className="w-full text-start px-4 py-2 text-sm text-[#400847] hover:bg-[#E7B0DE]/30 cursor-pointer">
                        {t('nav.contact')}
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </nav>
          </div>

          {/* Zone 3: Auth & Primary Action */}
          <div ref={authZoneRef} className={compactNav ? 'flex w-max items-center gap-1.5' : 'flex shrink-0 items-center gap-1.5'}>
            {user ? (
              <>
                <BalanceChip />
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => go('admin')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#400847] hover:bg-[#2E0533] rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                  >
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                    <span>{t('nav.admin')}</span>
                  </button>
                )}
                <div className="relative" ref={accountRef}>
                  <button
                    ref={accountButtonRef}
                    type="button"
                    onClick={() => setAccountOpen((v) => !v)}
                    className="inline-flex min-w-0 items-center gap-1 rounded-lg px-2 py-2 text-sm font-semibold text-[#400847] hover:bg-white/50 transition-colors cursor-pointer"
                    aria-haspopup="menu"
                    aria-expanded={accountOpen}
                    aria-label={`Account menu: ${displayName}`}
                    title={displayName}
                  >
                    <UserIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span className="max-w-[110px] truncate">{displayName}</span>
                    <ChevronDown className={`w-3.5 h-3.5 shrink-0 transition-transform ${accountOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>
                  <AnimatePresence>
                    {accountOpen && (
                      <motion.div
                        role="menu"
                        aria-label="Account menu"
                        initial={{ opacity: 0, y: 6, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 4, scale: 0.98 }}
                        transition={{ duration: 0.16 }}
                        className="absolute right-0 mt-2 w-64 rounded-xl bg-white border border-[#400847]/15 shadow-xl py-2 z-50"
                      >
                        <div className="px-4 pb-2 pt-1">
                          <p className="break-words text-sm font-semibold text-[#400847]">{displayName}</p>
                          {user.email && (
                            <p className="mt-0.5 break-all text-xs text-[#400847]/65">{user.email}</p>
                          )}
                        </div>
                        <div className="my-1 border-t border-[#400847]/10" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => go('dashboard')}
                          className="w-full text-start px-4 py-2 text-sm text-[#400847] hover:bg-[#E7B0DE]/30 cursor-pointer"
                        >
                          {t('nav.dashboard')}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => { setAccountOpen(false); void logout(); }}
                          className="w-full text-start px-4 py-2 text-sm text-[#400847] hover:bg-[#E7B0DE]/30 cursor-pointer"
                        >
                          {t('common.signOut')}
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                <button
                  type="button"
                  onClick={logout}
                  className="p-2 text-[#400847]/75 hover:text-[#400847] rounded-lg hover:bg-white/50 transition-colors cursor-pointer"
                  title={t('common.signOut')}
                  aria-label={t('common.signOut')}
                >
                  <LogOut className="w-4 h-4" aria-hidden="true" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => go('login')}
                className="px-3 py-2 text-sm font-semibold text-[#400847] hover:bg-white/50 rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                Sign In
              </button>
            )}
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => go(user ? 'tools' : 'register')}
              className="px-3 py-2 text-sm font-semibold text-white bg-[#C83D00] hover:bg-[#A63200] rounded-lg shadow-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              {t('nav.tools')}
            </motion.button>
          </div>
        </div>

        {/* Compact navigation: balance, optional admin shortcut, menu trigger */}
        {compactNav && (
          <div className="flex items-center gap-2 shrink-0">
            {user && <BalanceChip compact />}
            {user && isAdmin && (
              <button
                type="button"
                onClick={() => go('admin')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#400847] hover:bg-[#2E0533] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t('nav.admin')}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              className="p-2 rounded-lg text-[#400847] hover:bg-white/40 cursor-pointer"
              aria-expanded={mobileOpen}
              aria-label={t('nav.menuToggle')}
            >
              {mobileOpen ? <X className="w-6 h-6" aria-hidden="true" /> : <Menu className="w-6 h-6" aria-hidden="true" />}
            </button>
          </div>
        )}
      </div>

      {/* Mobile / compact Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && compactNav && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="bg-white border-b border-[#400847]/15 px-4 py-4 space-y-2 shadow-lg max-h-[82vh] overflow-y-auto"
          >
            {user && (
              <div className="px-3 pb-1">
                <p className="break-words text-sm font-semibold text-[#400847]">{displayName}</p>
                {user.email && <p className="mt-0.5 break-all text-xs text-[#400847]/65">{user.email}</p>}
              </div>
            )}
            {(
              [
                ['home', t('nav.home')],
                ['tools', t('nav.tools')],
                ['document-rescue', t('nav.rescue')],
                ['document-dna', t('nav.dna')],
                ['privacy-radar', t('nav.privacy')],
                ['trust-check', t('nav.trust')],
                ['layout-memory', t('nav.layout')],
                ['pricing', t('nav.pricing')],
                ['reviews', t('nav.reviews')],
                ['faq', t('footer.faq')],
                ['contact', t('nav.contact')],
                ['human-review', t('footer.humanReview')],
              ] as const
            ).map(([route, label]) => (
              <button
                key={route}
                type="button"
                onClick={() => go(route as PageRoute)}
                className={`block w-full text-start px-3 py-2.5 rounded-lg text-sm font-medium ${
                  page === route ? 'bg-[#E7B0DE]/45 text-[#400847] font-semibold' : 'text-[#400847] hover:bg-[#FAF8FB]'
                }`}
              >
                {label}
              </button>
            ))}
            <div className="pt-3 border-t border-[#400847]/10 flex flex-wrap gap-2">
              {user ? (
                <>
                  <button
                    type="button"
                    onClick={() => go('dashboard')}
                    className="flex-1 px-4 py-2.5 text-sm font-semibold text-[#400847] bg-[#F4EFF5] rounded-lg"
                  >
                    {t('nav.dashboard')}
                  </button>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => go('admin')}
                      className="flex-1 px-4 py-2.5 text-sm font-semibold text-[#400847] bg-[#E7B0DE]/40 rounded-lg"
                    >
                      {t('nav.admin')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => { setMobileOpen(false); void logout(); }}
                    className="flex-1 px-4 py-2.5 text-sm font-semibold text-[#400847] border border-[#400847]/20 rounded-lg"
                  >
                    {t('common.signOut')}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => go('login')}
                  className="flex-1 px-4 py-2.5 text-sm font-semibold text-[#400847] border border-[#400847]/20 rounded-lg"
                >
                  {t('common.signInGoogle')}
                </button>
              )}
              <button
                type="button"
                onClick={() => go(user ? 'tools' : 'register')}
                className="flex-1 px-4 py-2.5 text-sm font-semibold text-white bg-[#C83D00] hover:bg-[#A63200] rounded-lg"
              >
                {t('nav.tools')}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="relative">
        <ScrollProgressBar />
      </div>
    </header>
  );
};
