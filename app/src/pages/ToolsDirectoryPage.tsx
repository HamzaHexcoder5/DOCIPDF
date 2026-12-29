import React, { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Layers, Search } from 'lucide-react';
import { TOOLS_CATALOG, TOOL_CATEGORIES } from '../data/toolsCatalog';
import { useApp } from '../context/AppContext';
import { getCategoryLabel, getToolLabels } from '../i18n';
import { pathForRoute } from '../seo/routes';
import type { ToolCategory } from '../types';
import { StaggerItem, StaggerList, ToolsDirectoryMotion } from '../components/PageMotion';
import { ToolIllustration } from '../components/ToolIllustration';
import { EntitlementNotice } from '../components/EntitlementNotice';

export const ToolsDirectoryPage: React.FC = () => {
  const { navigate, t } = useApp();
  const [query, setQuery] = useState('');
  const [activeCategory, setActiveCategory] = useState<'All' | ToolCategory>('All');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TOOLS_CATALOG.filter((tool) => {
      const catOk = activeCategory === 'All' || tool.category === activeCategory;
      const localized = getToolLabels(tool);
      const localizedCat = getCategoryLabel(tool.category);
      const textOk =
        !q ||
        tool.name.toLowerCase().includes(q) ||
        tool.description.toLowerCase().includes(q) ||
        tool.category.toLowerCase().includes(q) ||
        localized.name.toLowerCase().includes(q) ||
        localized.description.toLowerCase().includes(q) ||
        localizedCat.toLowerCase().includes(q);
      return catOk && textOk;
    });
  }, [query, activeCategory]);

  return (
    <div>
      {/* Editorial Header Band in Pastel Orchid Pink */}
      <section className="relative overflow-hidden bg-[#E7B0DE] border-b border-[#400847]/15">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(120% 120% at 100% 0%, rgba(255,255,255,0.45), transparent 55%)' }}
        />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-[#400847]/15 bg-white/60 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#400847] shadow-xs sm:text-[11px]">
              <Layers className="h-3.5 w-3.5 text-[#FF5A0A]" aria-hidden="true" />
              PDF Toolkit
            </span>
            <span className="text-[11px] font-semibold uppercase tracking-wider text-[#400847]/55">
              83 tools · 8 categories
            </span>
          </div>
          <h1 className="mt-3 text-3xl sm:text-4xl font-display font-extrabold leading-[1.1] tracking-tight text-[#400847]">
            {t('tools.heading')}
          </h1>
          <p className="mt-2.5 max-w-3xl text-sm font-medium leading-relaxed text-[#400847]/80 sm:text-base">
            {t('tools.sub')}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#400847]/12 pt-3.5">
            <ToolsDirectoryMotion />
            <span className="hidden text-[11px] font-semibold uppercase tracking-wider text-[#400847]/55 sm:inline">
              Search, filter &amp; launch
            </span>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <EntitlementNotice />

        {/* Search & Category Controls */}
        <div className="space-y-4">
          <div className="relative max-w-xl">
            <Search className="w-5 h-5 text-[#5D4B61] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label={t('common.search')}
              placeholder={t('tools.searchPlaceholder')}
              className="w-full ps-11 pe-4 py-3 rounded-xl bg-white border border-[#400847]/15 text-sm text-[#400847] focus:outline-none focus:border-[#C83D00] focus:ring-2 focus:ring-[#C83D00]/25"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {(['All', ...TOOL_CATEGORIES] as const).map((cat) => {
              const active = activeCategory === cat;
              const label =
                cat === 'All'
                  ? `${t('tools.allCategories')} (${TOOLS_CATALOG.length})`
                  : getCategoryLabel(cat);
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  aria-pressed={active}
                  className={`relative px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer whitespace-nowrap border border-[#400847]/15 bg-white ${
                    active ? '' : 'hover:bg-[#E7B0DE]/30'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="toolCategoryIndicator"
                      className="absolute -inset-px rounded-lg bg-[#400847]"
                      transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    />
                  )}
                  <motion.span
                    className="relative z-10"
                    animate={{ color: active ? '#ffffff' : '#400847' }}
                    transition={{ duration: 0.2 }}
                  >
                    {label}
                  </motion.span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Grouped Directory (Preserves Exact Catalog Order) */}
        {filtered.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#400847]/10 p-10 text-center">
            <p className="font-display font-bold text-[#400847]">{t('tools.emptyTitle')}</p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setQuery('');
                  setActiveCategory('All');
                }}
                className="px-4 py-2 rounded-xl border border-[#400847]/20 text-[#400847] text-sm font-semibold cursor-pointer"
              >
                {t('common.resetFilters')}
              </button>
              <button
                type="button"
                onClick={() => navigate('contact')}
                className="px-4 py-2 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white text-sm font-semibold cursor-pointer"
              >
                {t('nav.contact')}
              </button>
            </div>
          </div>
        ) : (
          <StaggerList key={`${activeCategory}_${query}`} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((tool, idx) => {
              const localized = getToolLabels(tool);
              const Card = tool.supported ? 'a' : 'button';
              return (
                <StaggerItem key={tool.id}>
                  <Card
                    {...(tool.supported ? { href: pathForRoute('tool-workspace', tool.id) } : { type: 'button' as const })}
                    onClick={(event: React.MouseEvent<HTMLElement>) => {
                      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                      event.preventDefault();
                      navigate('tool-workspace', tool.id);
                    }}
                    className="w-full h-full group text-start rounded-2xl bg-white border border-[#400847]/10 p-6 hover:border-[#FF5A0A] hover:shadow-md transition-all duration-200 flex flex-col justify-between cursor-pointer"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <ToolIllustration toolId={tool.id} size="md" index={idx} />
                        {!tool.supported && (
                          <span className="text-xs font-semibold text-[#C83D00]">{t('tools.comingSoon')}</span>
                        )}
                      </div>
                      <p className="mt-3.5 text-xs text-[#5D4B61]">
                        {getCategoryLabel(tool.category)}
                      </p>
                      <h2 className="mt-1 text-lg font-display font-bold text-[#400847] group-hover:text-[#C83D00] transition-colors">
                        {localized.name}
                      </h2>
                      <p className="mt-2 text-sm text-[#5D4B61] leading-relaxed">{localized.description}</p>
                    </div>
                    <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#400847] group-hover:text-[#C83D00]">
                      {tool.supported ? t('tools.openTool') : t('tools.comingSoon')}{' '}
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </Card>
                </StaggerItem>
              );
            })}
          </StaggerList>
        )}
      </div>
    </div>
  );
};
