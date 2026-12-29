import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, Menu, X, User as UserIcon, ShieldCheck, LogOut } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { BalanceChip } from './BalanceChip';
import { ScrollProgressBar } from './PageMotion';
import { useApp } from '../context/AppContext';
import type { PageRoute } from '../types';

export const Navbar: React.FC = () => {
  const { page, navigate, user, isAdmin, logout, t } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // QA A-07 — tapping a link changed the URL but left the drawer open.
  // Any route change (and any resize into desktop layout) collapses it.
  useEffect(() => {
    setMobileOpen(false);
    setMoreOpen(false);
  }, [page]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    const onResize = () => {
      if (window.innerWidth >= 1024) setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
    };
  }, [mobileOpen]);

  const linkClass = (active: boolean) =>
    `relative text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer py-1.5 ${
      active ? 'text-[#400847]' : 'text-[#400847]/75 hover:text-[#400847]'
    }`;

  const go = (p: PageRoute) => {
    setMoreOpen(false);
    setMobileOpen(false);
    navigate(p);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#E7B0DE]/95 backdrop-blur-md border-b border-[#400847]/15">
      <div className="max-w-7xl mx-auto h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
        {/* Zone 1: Unified Leaf-A Brand Wordmark */}
        <motion.button
          type="button"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => go('home')}
          className="flex items-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C83D00] rounded-lg cursor-pointer shrink-0"
          aria-label="DociPDF Home"
        >
          <BrandLogo variant="horizontal" theme="light" />
        </motion.button>

        {/* Zone 2: Primary Single-Line Navigation */}
        <nav className="hidden lg:flex items-center gap-5" aria-label="Primary Navigation">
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

          <button
            type="button"
            onClick={() => go('reviews')}
            className={`hidden xl:inline-block ${linkClass(page === 'reviews')}`}
          >
            <span>{t('nav.reviews')}</span>
            {page === 'reviews' && (
              <motion.span
                layoutId="navActiveUnderline"
                className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#C83D00]"
              />
            )}
          </button>
          <button
            type="button"
            onClick={() => go('faq')}
            className={`hidden xl:inline-block ${linkClass(page === 'faq')}`}
          >
            <span>{t('footer.faq')}</span>
            {page === 'faq' && (
              <motion.span
                layoutId="navActiveUnderline"
                className="absolute inset-x-0 -bottom-0.5 h-0.5 rounded-full bg-[#C83D00]"
              />
            )}
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              className="inline-flex items-center gap-1 text-sm font-semibold text-[#400847]/75 hover:text-[#400847] whitespace-nowrap shrink-0 cursor-pointer py-1"
              aria-expanded={moreOpen}
            >
              <span>{t('nav.exclusive')}</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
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
                  <button type="button" onClick={() => go('reviews')} className="xl:hidden w-full text-start px-4 py-2 text-sm text-[#400847] hover:bg-[#E7B0DE]/30 cursor-pointer">
                    {t('nav.reviews')}
                  </button>
                  <button type="button" onClick={() => go('faq')} className="xl:hidden w-full text-start px-4 py-2 text-sm text-[#400847] hover:bg-[#E7B0DE]/30 cursor-pointer">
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

        {/* Zone 3: Auth & Primary Action */}
        <div className="hidden lg:flex items-center gap-2.5 shrink-0">
          {user ? (
            <>
              <BalanceChip />
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => go('admin')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#400847] hover:bg-[#2E0533] rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{t('nav.admin')}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => go('dashboard')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-semibold text-[#400847] hover:bg-white/50 rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <UserIcon className="w-4 h-4" />
                <span className="max-w-[110px] truncate">{user.displayName || t('nav.dashboard')}</span>
              </button>
              <button
                type="button"
                onClick={logout}
                className="p-2 text-[#400847]/75 hover:text-[#400847] rounded-lg hover:bg-white/50 transition-colors cursor-pointer"
                title={t('common.signOut')}
                aria-label={t('common.signOut')}
              >
                <LogOut className="w-4 h-4" />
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
            className="px-3.5 py-2 text-sm font-semibold text-white bg-[#C83D00] hover:bg-[#A63200] rounded-lg shadow-sm whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {t('nav.tools')}
          </motion.button>
        </div>

        {/* Mobile & Tablet Quick Admin / Menu Trigger */}
        <div className="lg:hidden flex items-center gap-2 shrink-0">
          {user && <BalanceChip compact />}
          {user && isAdmin && (
            <button
              type="button"
              onClick={() => go('admin')}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#400847] hover:bg-[#2E0533] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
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
            {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
            className="lg:hidden bg-white border-b border-[#400847]/15 px-4 py-4 space-y-2 shadow-lg max-h-[82vh] overflow-y-auto"
          >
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
