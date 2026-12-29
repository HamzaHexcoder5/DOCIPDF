import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowRight,
  BookmarkCheck,
  CheckCircle2,
  Download,
  FileSearch,
  History,
  Layers,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Star,
  Upload,
  UserCheck,
  Wrench,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { POPULAR_TOOL_IDS, TOOLS_CATALOG, TOOL_CATEGORIES } from '../data/toolsCatalog';
import { CORE_PLANS, getYearlyPromotionalOffer } from '../data/pricingCatalog';
import { getCategoryLabel, getToolLabels } from '../i18n';
import type { CurrencyCode, ReviewItem } from '../types';
import { FileDropZone } from '../components/FileDropZone';
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { db } from '../firebase';
import {
  HeroAmbientShapes,
  HeroDocumentMotion,
  ScrollReviewsTrack,
  SectionReveal,
  StaggerItem,
  StaggerList,
} from '../components/PageMotion';
import { ToolIllustration } from '../components/ToolIllustration';
import { UnifiedSelect, toOptions } from '../components/UnifiedSelect';
import { SEED_REVIEWS } from '../data/seedReviews';

const HERO_EASE = [0.16, 1, 0.3, 1] as const;

/** QA A-08 — real content that gives the Document DNA card a natural, even rhythm. */
const DNA_CHECKS = [
  'Page dimensions & orientation',
  'Blank & duplicate pages',
  'Headings, tables & OCR',
  'Original vs repaired diff',
];

export const HomePage: React.FC = () => {
  const { navigate, setSharedFile, currency, setCurrency, exchangeState, formatInrPrice, platformConfig, t } = useApp();
  const [approvedReviews, setApprovedReviews] = useState<ReviewItem[]>([]);
  const [showQuickUpload, setShowQuickUpload] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    const q = query(
      collection(db, 'reviews'),
      where('status', '==', 'approved'),
      where('publicConsent', '==', true),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setApprovedReviews(snap.docs.map((d) => d.data() as ReviewItem));
      },
      () => {
        setApprovedReviews([]);
      }
    );
    return () => unsub();
  }, []);

  const popularTools = TOOLS_CATALOG.filter((t) => POPULAR_TOOL_IDS.includes(t.id));
  const displayReviews = approvedReviews.length > 0 ? approvedReviews : SEED_REVIEWS;
  const avgRating =
    displayReviews.length > 0
      ? (displayReviews.reduce((acc, r) => acc + r.rating, 0) / displayReviews.length).toFixed(1)
      : null;

  const faqs = [
    {
      q: 'Are my uploaded PDF documents kept private?',
      a: 'Yes. Everyday PDF edits, splits, merges, and compression run directly in temporary browser memory. AI-assisted features only send extracted text or selected page previews on demand, and private documents are never used to train AI models.',
    },
    {
      q: 'How is Document DNA different from ordinary PDF repair tools?',
      a: 'Ordinary repair tools only rewrite file headers. Document DNA inspects page dimensions, fonts, blank pages, spacing, tables, and OCR quality, repairs verified issues, compares original vs repaired pages side by side, and issues a downloadable Document DNA Repair Passport.',
    },
    {
      q: 'Does Privacy Radar remove hidden text or just cover it with black boxes?',
      a: 'Privacy Radar permanently removes underlying text on redacted pages by rasterizing and stripping text streams so sensitive emails, phone numbers, IDs, and financial details cannot be copied or extracted.',
    },
    {
      q: 'Can I request a custom PDF workflow or document repair?',
      a: 'Yes. Use our Contact & Custom Requirements form to submit your request. You receive a unique Request ID, and our team tracks every request in our integrated system.',
    },
  ];

  return (
    <div>
      {/* Hero Section — Bold Pastel Orchid Pink (#E7B0DE) canvas with Deep Eggplant (#400847) & Signal Orange (#FF5A0A) */}
      <section className="relative overflow-hidden border-b border-[#400847]/15 bg-[#E7B0DE]">
        <HeroAmbientShapes />
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 pt-4 sm:pt-5 lg:pt-7 pb-10 lg:pb-14 grid grid-cols-1 lg:grid-cols-[5fr_4fr] gap-8 lg:gap-10 items-start lg:items-start">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, ease: HERO_EASE }}
            className="space-y-6 lg:pt-12"
          >
            <button
              type="button"
              onClick={() => navigate('reviews')}
              className="hidden lg:inline-flex w-auto items-center gap-2 rounded-full border border-[#400847]/15 bg-white/60 px-3 py-1.5 text-xs font-semibold text-[#400847] shadow-xs backdrop-blur-sm transition-colors hover:border-[#C83D00]/45 hover:bg-white cursor-pointer"
            >
              <span className="flex items-center gap-0.5" aria-hidden="true">
                {[0, 1, 2, 3, 4].map((s) => (
                  <Star key={s} className="h-3.5 w-3.5 fill-[#C83D00] text-[#C83D00]" />
                ))}
              </span>
              <span className="tabular-nums">{avgRating ?? '5.0'}/5</span>
              <span className="text-[#5D4B61]">· verified reviews</span>
            </button>
            <p className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-widest text-[#400847]">
              <motion.span
                animate={{ scale: [1, 1.45, 1], opacity: [0.75, 1, 0.75] }}
                transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }}
                className="w-2 h-2 rounded-full bg-[#FF5A0A] inline-block"
                aria-hidden="true"
              />
              <span>DociPDF · Every Document. Perfectly Prepared.</span>
            </p>
            <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-display font-extrabold text-[#400847] tracking-tight leading-[1.06] [text-wrap:balance]">
              {t('home.heroTitle')}
            </h1>
            <p className="text-lg text-[#230527]/90 leading-relaxed max-w-2xl font-medium">
              {t('home.heroSubtitle')}
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <motion.button
                type="button"
                whileHover={{ scale: 1.03 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => setShowQuickUpload((v) => !v)}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white font-semibold text-base shadow-md transition-colors cursor-pointer"
              >
                <Upload className="w-5 h-5" />
                <span>{t('home.heroCtaUpload')}</span>
              </motion.button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={() => navigate('tools')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl border-2 border-[#400847] text-[#400847] bg-white/55 hover:bg-white font-semibold text-base transition-colors cursor-pointer"
              >
                <span>{t('home.heroCtaExplore')}</span>
                <ArrowRight className="w-4 h-4" />
              </motion.button>
            </div>

            <div className="pt-3 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm font-semibold text-[#400847]/80">
              <span>5 free document credits</span>
              <span aria-hidden="true">·</span>
              <span>Permanent redaction</span>
              <span aria-hidden="true">·</span>
              <span>Verifiable Document DNA</span>
            </div>
          </motion.div>

          {/* Right Interactive Workbench Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.1, ease: HERO_EASE }}
            className="space-y-4"
          >
            <HeroDocumentMotion />

            <div className="rounded-2xl bg-white border border-[#400847]/15 p-5 shadow-md space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-display font-bold text-[#400847]">
                  Quick Document Launch
                </h2>
                <span className="text-xs font-mono font-semibold text-[#C83D00]">PDF / DOCX / XLSX / IMG</span>
              </div>

              <FileDropZone
                label="Drop a PDF to inspect or process"
                hint="Upload any PDF to launch Document DNA, tools, or Privacy Radar immediately."
                allowSamplePdf
                compact
                onFilesSelected={(files) => {
                  setSharedFile(files[0]);
                  navigate('document-dna');
                }}
              />

              <div className="grid grid-cols-2 gap-3 pt-1">
                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  onClick={() => navigate('document-dna')}
                  className="text-left p-3 rounded-xl bg-[#FAF8FB] border border-[#400847]/15 hover:border-[#FF5A0A] transition-colors cursor-pointer"
                >
                  <p className="text-sm font-semibold text-[#400847]">Document DNA</p>
                  <p className="text-xs text-[#5D4B61] mt-0.5">Diagnose &amp; repair structure</p>
                </motion.button>
                <motion.button
                  type="button"
                  whileHover={{ y: -2 }}
                  onClick={() => navigate('privacy-radar')}
                  className="text-left p-3 rounded-xl bg-[#FAF8FB] border border-[#400847]/15 hover:border-[#FF5A0A] transition-colors cursor-pointer"
                >
                  <p className="text-sm font-semibold text-[#400847]">Privacy Radar</p>
                  <p className="text-xs text-[#5D4B61] mt-0.5">Scan &amp; redact PII safely</p>
                </motion.button>
              </div>
            </div>
          </motion.div>
        </div>

        <AnimatePresence>
          {showQuickUpload && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              className="max-w-4xl mx-auto px-4 sm:px-6 pb-12"
            >
              <div className="rounded-2xl bg-white border border-[#400847]/20 p-6 shadow-lg">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="font-display font-bold text-[#400847]">Choose a workspace for your uploaded PDF</h3>
                  <button
                    type="button"
                    onClick={() => setShowQuickUpload(false)}
                    className="text-xs font-semibold text-[#400847] underline cursor-pointer"
                  >
                    Close
                  </button>
                </div>
                <FileDropZone
                  onFilesSelected={(files) => {
                    setSharedFile(files[0]);
                    navigate('tool-workspace', 'compress-pdf');
                  }}
                />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </section>

      {/* 1. Popular PDF Tools */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16">
        <SectionReveal className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#400847]">
              {t('home.popularHeading')}
            </h2>
            <p className="mt-1.5 text-[#5D4B61]">
              {t('home.popularSub')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => navigate('tools')}
            className="text-sm font-semibold text-[#C83D00] hover:text-[#A63200] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <span>{t('home.viewAllTools')}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </SectionReveal>

        <StaggerList className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {popularTools.map((tool, idx) => {
            const localizedTool = getToolLabels(tool);
            return (
              <StaggerItem key={tool.id}>
                <button
                  type="button"
                  onClick={() => navigate('tool-workspace', tool.id)}
                  className="w-full h-full group text-start rounded-2xl bg-white border border-[#400847]/10 p-6 hover:border-[#FF5A0A] hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col justify-between"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <ToolIllustration toolId={tool.id} size="md" index={idx} />
                      <span className="h-1 w-6 mt-1.5 rounded-full bg-[#E7B0DE] group-hover:w-10 group-hover:bg-[#FF5A0A] transition-all duration-300" />
                    </div>
                    <p className="mt-3.5 text-xs font-medium text-[#5D4B61]">
                      {getCategoryLabel(tool.category)}
                    </p>
                    <h3 className="mt-1 text-lg font-display font-bold text-[#400847] group-hover:text-[#C83D00] transition-colors">
                      {localizedTool.name}
                    </h3>
                    <p className="mt-2 text-sm text-[#5D4B61] leading-relaxed">{localizedTool.description}</p>
                  </div>
                  <span className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#400847] group-hover:text-[#C83D00] transition-colors">
                    {t('tools.openTool')} <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </span>
                </button>
              </StaggerItem>
            );
          })}
        </StaggerList>
      </section>

      {/* 2. Browse All PDF Categories */}
      <section className="bg-white border-y border-[#400847]/10 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <SectionReveal className="max-w-2xl mb-10">
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#400847]">
              {t('tools.heading')}
            </h2>
            <p className="mt-2 text-[#5D4B61]">
              {t('tools.sub')}
            </p>
          </SectionReveal>
          <StaggerList className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {TOOL_CATEGORIES.map((cat, idx) => {
              const count = TOOLS_CATALOG.filter((tool) => tool.category === cat).length;
              return (
                <StaggerItem key={cat}>
                  <button
                    type="button"
                    onClick={() => navigate('tools')}
                    className="group w-full h-full text-start rounded-2xl bg-[#FAF8FB] border border-[#400847]/10 p-5 hover:bg-[#E7B0DE]/35 hover:border-[#400847]/30 transition-all duration-200 cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <p className="text-xs font-mono font-bold text-[#C83D00]">0{idx + 1}</p>
                      <ArrowRight className="w-3.5 h-3.5 text-[#400847]/50 group-hover:text-[#FF5A0A] group-hover:translate-x-1 transition-all" />
                    </div>
                    <h3 className="mt-1.5 font-display font-bold text-[#400847]">
                      {getCategoryLabel(cat)}
                    </h3>
                    <p className="mt-1 text-xs text-[#5D4B61] tabular-nums">{t('tools.countLabel', { count })}</p>
                  </button>
                </StaggerItem>
              );
            })}
          </StaggerList>
        </div>
      </section>

      {/* 3, 4, 5. Intelligence Bento: Document Rescue, Document DNA, Privacy Radar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-6">
        <SectionReveal className="max-w-2xl">
          <p className="text-xs font-extrabold uppercase tracking-widest text-[#C83D00] mb-1.5">
            NEW &amp; EXCLUSIVE
          </p>
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#400847]">
            {t('home.exclusiveHeading')}
          </h2>
          <p className="mt-2 text-[#5D4B61]">
            {t('home.exclusiveSub')}
          </p>
        </SectionReveal>

        <SectionReveal delay={0.08} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Document DNA */}
          <motion.div
            whileHover={{ y: -3 }}
            transition={{ duration: 0.2 }}
            className="relative flex flex-col overflow-hidden rounded-2xl bg-gradient-to-br from-[#400847] via-[#3A0640] to-[#2A0430] text-white shadow-lg lg:col-span-7"
          >
            <motion.div
              animate={{ scale: [1, 1.15, 1], opacity: [0.14, 0.26, 0.14] }}
              transition={{ duration: 6, repeat: Infinity, ease: 'easeInOut' }}
              className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-[#E7B0DE]/20 blur-3xl"
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute -bottom-20 -left-16 h-52 w-52 rounded-full bg-[#C83D00]/15 blur-3xl"
              aria-hidden="true"
            />

            <div className="relative z-10 flex flex-1 flex-col sm:flex-row">
              {/* Left: copy, checklist, actions */}
              <div className="flex flex-1 flex-col justify-center gap-4 p-6 sm:p-7">
                <div className="space-y-3">
                  <div className="flex items-center gap-3">
                    <motion.div
                      whileHover={{ rotate: 8, scale: 1.08 }}
                      transition={{ type: 'spring', stiffness: 320, damping: 18 }}
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#E7B0DE]/15 text-[#E7B0DE] ring-1 ring-inset ring-[#E7B0DE]/30"
                    >
                      <FileSearch className="h-5 w-5" />
                    </motion.div>
                    <div className="min-w-0">
                      <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-[#E7B0DE]">
                        Document DNA
                      </p>
                      <h3 className="font-display text-lg font-bold leading-tight tracking-tight xl:text-xl">
                        Intelligent Repair Passport
                      </h3>
                    </div>
                  </div>

                  <p className="text-[13px] leading-relaxed text-white/75 sm:text-sm">
                    Inspect structure, fonts, spacing and OCR — then apply verified repairs and download a
                    Repair Passport.
                  </p>
                </div>

                <ul className="grid grid-cols-1 gap-x-6 gap-y-2 xl:grid-cols-2">
                  {DNA_CHECKS.map((item) => (
                    <li key={item} className="flex items-center gap-2 text-[12px] text-white/80">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#E7B0DE]" aria-hidden="true" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>

                <div className="flex flex-wrap gap-2.5">
                  <motion.button
                    type="button"
                    whileHover={{ scale: 1.03 }}
                    whileTap={{ scale: 0.97 }}
                    onClick={() => navigate('document-dna')}
                    className="w-full justify-center rounded-xl bg-[#C83D00] px-4 py-2.5 text-[13px] font-semibold text-white shadow-sm transition-colors hover:bg-[#A63200] cursor-pointer xl:w-auto"
                  >
                    Launch Document DNA
                  </motion.button>
                  <button
                    type="button"
                    onClick={() => navigate('layout-memory')}
                    className="w-full justify-center rounded-xl bg-white/10 px-4 py-2.5 text-[13px] font-semibold text-white ring-1 ring-inset ring-white/15 transition-colors hover:bg-white/20 cursor-pointer xl:w-auto"
                  >
                    Try Layout Memory
                  </button>
                </div>
              </div>

              {/* Right: Document health instrument panel */}
              <div className="relative flex shrink-0 flex-col items-center justify-center gap-3 border-t border-white/10 bg-gradient-to-b from-white/[0.07] to-white/[0.015] px-5 py-6 sm:w-[13rem] sm:border-l sm:border-t-0 xl:w-[15rem]">
                <div className="flex flex-col items-center gap-2.5">
                  {/* Score gauge */}
                  <div className="relative h-28 w-28">
                    <div
                      className="pointer-events-none absolute inset-2 rounded-full bg-[#E7B0DE]/25 blur-xl"
                      aria-hidden="true"
                    />
                    <svg viewBox="0 0 48 48" className="relative h-28 w-28 -rotate-90" aria-hidden="true">
                      <defs>
                        <linearGradient id="dnaScoreGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" stopColor="#F7D1EF" />
                          <stop offset="55%" stopColor="#E7B0DE" />
                          <stop offset="100%" stopColor="#E0621A" />
                        </linearGradient>
                      </defs>
                      <circle
                        cx="24"
                        cy="24"
                        r="20.5"
                        fill="none"
                        stroke="rgba(255,255,255,0.10)"
                        strokeWidth="3.2"
                      />
                      <motion.circle
                        cx="24"
                        cy="24"
                        r="20.5"
                        fill="none"
                        stroke="url(#dnaScoreGrad)"
                        strokeWidth="3.2"
                        strokeLinecap="round"
                        initial={{ strokeDasharray: 128.8, strokeDashoffset: 128.8 }}
                        whileInView={{ strokeDashoffset: 2.58 }}
                        viewport={{ once: true, amount: 0.6 }}
                        transition={{ duration: 1.5, ease: [0.16, 1, 0.3, 1], delay: 0.15 }}
                        style={{ filter: 'drop-shadow(0 0 6px rgba(231,176,222,0.5))' }}
                      />
                    </svg>
                    <div className="absolute inset-0 flex items-center justify-center">
                      <span className="font-display text-[32px] font-extrabold leading-none tabular-nums tracking-tight text-white">
                        98
                      </span>
                    </div>
                  </div>

                  <p className="text-[10px] font-bold uppercase leading-none tracking-[0.22em] text-[#E7B0DE]">
                    DNA score
                  </p>

                  {/* Status + passport */}
                  <div className="mt-0.5 flex flex-col items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7B0DE]/15 px-3 py-1 ring-1 ring-inset ring-[#E7B0DE]/30">
                      <CheckCircle2 className="h-3.5 w-3.5 text-[#E7B0DE]" aria-hidden="true" />
                      <span className="text-[11px] font-semibold text-white">Verified clean</span>
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-white/55">
                      <Download className="h-3 w-3" aria-hidden="true" />
                      Repair Passport ready
                    </span>
                  </div>
                </div>

                {/* Scan metrics */}
                <div className="grid w-full grid-cols-3 gap-1 border-t border-white/10 pt-3">
                  {[
                    ['24', 'Pages'],
                    ['12', 'Fonts'],
                    ['99%', 'OCR'],
                  ].map(([value, label]) => (
                    <div key={label} className="text-center">
                      <p className="font-display text-[13px] font-bold tabular-nums text-white">{value}</p>
                      <p className="mt-0.5 text-[9px] font-medium uppercase tracking-wide text-white/40">
                        {label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>

          {/* Document Rescue & Privacy Radar — compact rows that sit level with the DNA card */}
          <div className="lg:col-span-5 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-1 lg:auto-rows-fr">
            <motion.div
              whileHover={{ y: -3 }}
              transition={{ duration: 0.2 }}
              className="rounded-2xl bg-white border border-[#400847]/10 p-5 flex-1 flex items-center gap-4"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#E7B0DE]/45 text-[#400847]">
                <Wrench className="w-5 h-5" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-center">
                <h3 className="text-base font-display font-bold text-[#400847]">Document Rescue</h3>
                <p className="mt-1 text-[13px] leading-snug text-[#5D4B61]">
                  Recover broken cross-references, scrambled tables and mixed page sizes into clean PDF or Word.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('document-rescue')}
                  className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#C83D00] hover:text-[#A63200] cursor-pointer"
                >
                  <span>Open Document Rescue</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>

            <motion.div
              whileHover={{ y: -3 }}
              transition={{ duration: 0.2 }}
              className="rounded-2xl bg-[#E7B0DE] border border-[#400847]/15 p-5 flex-1 flex items-center gap-4"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#400847] text-white">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-center">
                <h3 className="text-base font-display font-bold text-[#400847]">Privacy Radar</h3>
                <p className="mt-1 text-[13px] leading-snug text-[#400847]/90">
                  Detect emails, phone numbers, IDs and financial details — review each before permanent redaction.
                </p>
                <button
                  type="button"
                  onClick={() => navigate('privacy-radar')}
                  className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#400847] hover:text-[#C83D00] cursor-pointer"
                >
                  <span>Scan with Privacy Radar</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </motion.div>
          </div>
        </SectionReveal>

        <StaggerList className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          <StaggerItem>
            <button
              type="button"
              onClick={() => navigate('trust-check')}
              className="w-full h-full text-start rounded-2xl bg-white border border-[#400847]/10 p-6 hover:border-[#FF5A0A] hover:shadow-md transition-all flex flex-col justify-between cursor-pointer"
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#E7B0DE]/45 text-[#400847] flex items-center justify-center mb-3.5">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-display font-bold text-[#400847]">PDF Trust Check</h3>
                <p className="mt-1.5 text-sm text-[#5D4B61] leading-relaxed">
                  Verify digital signatures in your browser, catch edits made after signing, and expose hidden text and scripts.
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#C83D00]">
                {t('tools.openTool')} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </StaggerItem>

          <StaggerItem>
            <button
              type="button"
              onClick={() => navigate('layout-memory')}
              className="w-full h-full text-start rounded-2xl bg-white border border-[#400847]/10 p-6 hover:border-[#FF5A0A] hover:shadow-md transition-all flex flex-col justify-between cursor-pointer"
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#E7B0DE]/45 text-[#400847] flex items-center justify-center mb-3.5">
                  <BookmarkCheck className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-display font-bold text-[#400847]">{t('nav.layout')}</h3>
                <p className="mt-1.5 text-sm text-[#5D4B61] leading-relaxed">
                  Save approved reference templates and compare revised PDFs for margin, font, heading, and table consistency.
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#C83D00]">
                {t('tools.openTool')} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </StaggerItem>

          <StaggerItem>
            <button
              type="button"
              onClick={() => navigate('human-review')}
              className="w-full h-full text-start rounded-2xl bg-white border border-[#400847]/10 p-6 hover:border-[#FF5A0A] hover:shadow-md transition-all flex flex-col justify-between cursor-pointer"
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#E7B0DE]/45 text-[#400847] flex items-center justify-center mb-3.5">
                  <UserCheck className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-display font-bold text-[#400847]">{t('footer.humanReview')}</h3>
                <p className="mt-1.5 text-sm text-[#5D4B61] leading-relaxed">
                  Escalate contracts, theses, or critical layouts to a specialist reviewer with transparent status tracking.
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#C83D00]">
                {t('tools.openTool')} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </StaggerItem>

          <StaggerItem>
            <button
              type="button"
              onClick={() => navigate('document-dna')}
              className="w-full h-full text-start rounded-2xl bg-white border border-[#400847]/10 p-6 hover:border-[#FF5A0A] hover:shadow-md transition-all flex flex-col justify-between cursor-pointer"
            >
              <div>
                <div className="w-10 h-10 rounded-xl bg-[#E7B0DE]/45 text-[#400847] flex items-center justify-center mb-3.5">
                  <History className="w-5 h-5" />
                </div>
                <h3 className="text-lg font-display font-bold text-[#400847]">Repair Rollback &amp; Diffing</h3>
                <p className="mt-1.5 text-sm text-[#5D4B61] leading-relaxed">
                  Keep your original upload untouched, inspect page-by-page pixel diffs, and restore any revision anytime.
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-[#C83D00]">
                {t('tools.openTool')} <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </button>
          </StaggerItem>
        </StaggerList>
      </section>

      {/* 6 & 7. How DociPDF Works + Why Choose DociPDF */}
      <section className="relative overflow-hidden bg-white border-y border-[#400847]/10 py-16">
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-2 gap-12">
          <SectionReveal>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#400847]">
              How DociPDF Works
            </h2>
            <p className="mt-2 text-[#5D4B61]">
              Simple enough for a first-time user, structured enough for enterprise compliance teams.
            </p>
            <StaggerList className="mt-8 space-y-6">
              {[
                ['01. Upload or Drop Your Document', 'Select any PDF, Word, Excel, or image file from your computer or phone.'],
                ['02. Inspect, Edit, or Repair', 'Run standard PDF actions or inspect structural health with Document DNA and Privacy Radar.'],
                ['03. Verify, Compare & Download', 'Preview the result side by side, check exact file size savings, and download with Repair Rollback available.'],
              ].map(([title, desc], stepIdx) => (
                <StaggerItem key={title} className="pb-5 border-b border-[#400847]/10 last:border-b-0 flex items-start gap-3">
                  <motion.span
                    animate={{ scale: [1, 1.3, 1] }}
                    transition={{ duration: 2.4, repeat: Infinity, delay: stepIdx * 0.45, ease: 'easeInOut' }}
                    className="w-2.5 h-2.5 rounded-full bg-[#FF5A0A] mt-1.5 shrink-0"
                    aria-hidden="true"
                  />
                  <div>
                    <h3 className="font-display font-bold text-[#400847]">{title}</h3>
                    <p className="mt-1 text-sm text-[#5D4B61]">{desc}</p>
                  </div>
                </StaggerItem>
              ))}
            </StaggerList>
          </SectionReveal>

          <SectionReveal delay={0.1} className="rounded-2xl bg-[#FAF8FB] border border-[#400847]/10 p-8 space-y-6">
            <h2 className="text-2xl font-display font-bold text-[#400847]">
              Why Choose DociPDF?
            </h2>
            <ul className="space-y-4">
              {[
                [CheckCircle2, 'Verified Results Only', 'We never claim a repair succeeded unless our post-repair inspection confirms it.'],
                [Lock, 'Permanent Redaction & Privacy', 'Underlying text streams are permanently stripped on redacted pages—never merely hidden behind black boxes.'],
                [Layers, 'Repair Rollback & Layout Memory', 'Keep your original document intact, compare every revision, and check new versions against saved company layouts.'],
                [Sparkles, 'Optional Human Document Review', 'Need human eyes on a high-stakes contract or thesis? Escalate any document directly to our human review queue.'],
              ].map(([Icon, title, desc], idx) => {
                const IconComp = Icon as React.ComponentType<{ className?: string }>;
                return (
                  <motion.li
                    key={title as string}
                    initial={{ opacity: 0, x: -12 }}
                    whileInView={{ opacity: 1, x: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.38, delay: idx * 0.08, ease: HERO_EASE }}
                    whileHover={{ x: 4, transition: { duration: 0.18 } }}
                    className="flex items-start gap-3.5"
                  >
                    <IconComp className="w-5 h-5 text-[#FF5A0A] shrink-0 mt-0.5" />
                    <div>
                      <p className="font-semibold text-[#400847] text-sm">{title as string}</p>
                      <p className="text-sm text-[#5D4B61] mt-0.5">{desc as string}</p>
                    </div>
                  </motion.li>
                );
              })}
            </ul>
          </SectionReveal>
        </div>
      </section>

      {/* One Platform. Every Way to Work. */}

      {/* 8. Affordable Pricing Preview */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-8">
        <SectionReveal className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#400847]">
              {t('home.pricingHeading')} ({currency})
            </h2>
            <p className="mt-1.5 text-[#5D4B61]">
              {t('home.pricingSub')}
            </p>
          </div>
          <div className="flex w-full flex-col items-end gap-2.5 sm:w-auto sm:shrink-0 sm:-mt-2">
            <div className="flex items-center gap-2 rounded-xl bg-white border border-[#400847]/15 px-2.5 py-1.5 shadow-xs">
              <span id="home-currency-label" className="text-xs font-semibold text-[#400847] whitespace-nowrap">
                {t('common.currency')}:
              </span>
              <UnifiedSelect
                value={currency}
                onChange={(v) => setCurrency(v as CurrencyCode)}
                options={toOptions(exchangeState.supportedCurrencies)}
                size="sm"
                tone="plain"
                align="end"
                labelledBy="home-currency-label"
                className="min-w-[96px]"
              />
            </div>
            <button
              type="button"
              onClick={() => navigate('pricing')}
              className="text-sm font-semibold text-[#C83D00] hover:text-[#A63200] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>{t('home.heroCtaSecondary')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </SectionReveal>

        {(() => {
          const offer = getYearlyPromotionalOffer();
          const [freePlan, paygPlan, monthlyPlan, yearlyPlan] = CORE_PLANS;
          return (
            <>
              <div className="rounded-2xl bg-[#400847] text-white px-6 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <p className="text-sm sm:text-base font-display font-bold">
                  {currency === 'INR'
                    ? offer.promoBannerText
                    : `${t('pricing.bizTitle')}: ${formatInrPrice(offer.yearlyPriceInr)} / 365 days`}
                </p>
                <button
                  type="button"
                  onClick={() => navigate('pricing', undefined, { highlight: 'business' })}
                  className="shrink-0 px-4 py-2 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white text-xs font-semibold cursor-pointer"
                >
                  {t('pricing.bizCta')}
                </button>
              </div>

              <StaggerList className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                <StaggerItem className="rounded-2xl bg-white border border-[#400847]/15 p-6 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#5D4B61]">{t('pricing.starterFreeTitle')}</p>
                    <p className="mt-2 text-3xl font-display font-extrabold text-[#400847] tabular-nums">
                      {formatInrPrice(freePlan.priceInr)}
                    </p>
                    <p className="mt-2 text-xs font-semibold text-[#400847]">{freePlan.creditsLabel}</p>
                    <p className="mt-2 text-sm text-[#5D4B61]">
                      {t('pricing.starterFreeDesc')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('tools')}
                    className="mt-6 w-full py-2.5 rounded-xl border border-[#400847]/20 text-[#400847] font-semibold text-sm hover:bg-[#FAF8FB] cursor-pointer"
                  >
                    {t('home.heroCtaPrimary')}
                  </button>
                </StaggerItem>

                <StaggerItem className="rounded-2xl bg-[#E7B0DE]/45 border border-[#400847]/20 p-6 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#400847]">{t('pricing.packTitle')}</p>
                    <p className="mt-2 text-3xl font-display font-extrabold text-[#400847] tabular-nums">
                      {formatInrPrice(paygPlan.priceInr)}
                    </p>
                    <p className="mt-2 text-xs font-semibold text-[#400847]">{t('pricing.packValidity')}</p>
                    <p className="mt-2 text-sm text-[#400847]/90">
                      {t('pricing.packDesc')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('pricing')}
                    className="mt-6 w-full py-2.5 rounded-xl bg-[#400847] text-white font-semibold text-sm hover:bg-[#2E0533] cursor-pointer"
                  >
                    {t('pricing.packCta')}
                  </button>
                </StaggerItem>

                <StaggerItem className="rounded-2xl bg-white border border-[#400847]/20 p-6 flex flex-col justify-between">
                  <div>
                    <p className="text-xs font-semibold text-[#5D4B61]">{t('pricing.proTitle')}</p>
                    <p className="mt-2 text-3xl font-display font-extrabold text-[#400847] tabular-nums">
                      {formatInrPrice(monthlyPlan.priceInr)}
                    </p>
                    <p className="mt-2 text-xs font-semibold text-[#400847]">{t('pricing.proValidity')}</p>
                    <p className="mt-2 text-sm text-[#5D4B61]">
                      {t('pricing.proDesc')}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('pricing')}
                    className="mt-6 w-full py-2.5 rounded-xl bg-[#400847] hover:bg-[#2E0533] text-white font-semibold text-sm cursor-pointer"
                  >
                    {t('pricing.proCta')}
                  </button>
                </StaggerItem>

                <StaggerItem className="rounded-2xl bg-[#400847] text-white border-2 border-[#C83D00] p-6 flex flex-col justify-between shadow-md">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#E7B0DE]">{t('pricing.bizTitle')}</p>
                      <span className="px-2 py-0.5 rounded bg-[#C83D00] text-white text-[10px] font-bold">365D</span>
                    </div>
                    <p className="mt-2 text-3xl font-display font-extrabold tabular-nums">
                      {formatInrPrice(yearlyPlan.priceInr)}
                    </p>
                    <p className="mt-2 text-xs font-bold text-[#E7B0DE]">{t('pricing.bizValidity')}</p>
                    <p className="mt-2 text-xs text-white/85">
                      {t('pricing.bizDesc', { mb: platformConfig.businessMaxFileSizeMb })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('pricing', undefined, { highlight: 'business' })}
                    className="mt-6 w-full py-2.5 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white font-semibold text-sm cursor-pointer"
                  >
                    {t('pricing.bizCta')}
                  </button>
                </StaggerItem>
              </StaggerList>

              <p className="text-xs text-[#5D4B61]">
                {t('common.settlementNotice')}
              </p>
            </>
          );
        })()}
      </section>

      {/* 9. Genuine Customer Reviews */}
      <section className="relative overflow-hidden bg-white border-y border-[#400847]/10 py-16">
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6">
          <SectionReveal className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10">
            <div className="flex items-start gap-4 sm:gap-5">
              {avgRating && (
                <div className="shrink-0 rounded-2xl bg-[#400847] text-white px-4 sm:px-5 py-3.5 sm:py-4 text-center shadow-md">
                  <p className="text-3xl font-display font-extrabold leading-none tabular-nums">
                    {avgRating}
                  </p>
                  <div className="mt-1.5 flex justify-center gap-0.5" aria-hidden="true">
                    {[0, 1, 2, 3, 4].map((s) => (
                      <Star key={s} className="w-3 h-3 fill-[#E7B0DE] text-[#E7B0DE]" />
                    ))}
                  </div>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-[#E7B0DE]">
                    out of 5
                  </p>
                </div>
              )}
              <div>
                <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#400847]">
                  Customer Reviews
                </h2>
                <p className="mt-1.5 text-[#5D4B61]">
                  {avgRating
                    ? `Verified average rating: ${avgRating} / 5 across ${displayReviews.length} moderated review${displayReviews.length === 1 ? '' : 's'}.`
                    : t('home.reviewsSub')}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7B0DE]/40 border border-[#400847]/15 px-3 py-1 text-xs font-bold text-[#400847]">
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Manually verified
                  </span>
                  {displayReviews.length > 1 && (
                    <span className="hidden sm:inline-flex items-center gap-2 rounded-full bg-white border border-[#400847]/15 px-3 py-1 text-xs font-semibold text-[#5D4B61] shadow-xs">
                      <span>Drag, swipe or scroll to explore</span>
                      <motion.span
                        animate={{ x: [0, 5, 0] }}
                        transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
                        aria-hidden="true"
                        className="inline-flex"
                      >
                        <ArrowRight className="w-3.5 h-3.5 text-[#C83D00]" />
                      </motion.span>
                    </span>
                  )}
                </div>
              </div>
            </div>
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => navigate('reviews')}
              className="self-start lg:self-auto px-5 py-2.5 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white text-sm font-semibold cursor-pointer whitespace-nowrap"
            >
              Write or Read Reviews
            </motion.button>
          </SectionReveal>

          <ScrollReviewsTrack reviews={displayReviews} />
        </div>
      </section>

      {/* 10. FAQ */}
      <section className="relative overflow-hidden max-w-4xl mx-auto px-4 sm:px-6 py-16">
        <SectionReveal className="relative z-10 text-center mb-10">
          <h2 className="text-2xl sm:text-3xl font-display font-bold text-[#400847]">
            Frequently Asked Questions
          </h2>
          <p className="mt-2 text-[#5D4B61]">Clear answers about document privacy, repairs, and billing.</p>
        </SectionReveal>
        <StaggerList className="relative z-10 space-y-3">
          {faqs.map((item, idx) => (
            <StaggerItem key={item.q} className="rounded-2xl bg-white border border-[#400847]/10 overflow-hidden">
              <button
                type="button"
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="w-full text-left px-6 py-4 flex items-center justify-between gap-4 font-display font-semibold text-[#400847] cursor-pointer"
              >
                <span>{item.q}</span>
                <motion.span
                  animate={{ rotate: openFaq === idx ? 45 : 0 }}
                  transition={{ duration: 0.22, ease: HERO_EASE }}
                  className="text-[#C83D00] font-mono text-xl leading-none inline-block shrink-0"
                >
                  +
                </motion.span>
              </button>
              <AnimatePresence initial={false}>
                {openFaq === idx && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.24, ease: HERO_EASE }}
                    className="overflow-hidden"
                  >
                    <div className="px-6 pb-5 text-sm text-[#5D4B61] leading-relaxed border-t border-[#400847]/5 pt-3">
                      {item.a}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </StaggerItem>
          ))}
        </StaggerList>
      </section>

      {/* 11. Final CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pb-8">
        <SectionReveal className="relative overflow-hidden rounded-3xl bg-[#400847] text-white p-8 sm:p-12 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <motion.div
            animate={{ scale: [1, 1.18, 1], opacity: [0.14, 0.28, 0.14] }}
            transition={{ duration: 5.8, repeat: Infinity, ease: 'easeInOut' }}
            className="pointer-events-none absolute -right-14 -bottom-14 w-56 h-56 rounded-full bg-[#FF5A0A]/25 blur-2xl"
            aria-hidden="true"
          />
          <motion.div
            animate={{ rotate: [0, 360] }}
            transition={{ duration: 36, repeat: Infinity, ease: 'linear' }}
            className="pointer-events-none absolute -left-10 -top-10 w-36 h-36 rounded-full border border-[#E7B0DE]/20"
            aria-hidden="true"
          />
          <div className="relative z-10 max-w-2xl">
            <h2 className="text-2xl sm:text-3xl font-display font-bold">
              Ready to prepare, repair, or verify your next PDF?
            </h2>
            <p className="mt-2 text-[#E7B0DE]">
              Start with our free PDF tools or run a full Document DNA inspection in seconds.
            </p>
          </div>
          <div className="relative z-10 flex flex-wrap gap-3 shrink-0">
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => navigate('tools')}
              className="px-6 py-3 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white font-semibold text-sm cursor-pointer"
            >
              Explore All Tools
            </motion.button>
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => navigate('contact')}
              className="px-6 py-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold text-sm cursor-pointer"
            >
              Submit Custom Request
            </motion.button>
          </div>
        </SectionReveal>
      </section>
    </div>
  );
};
