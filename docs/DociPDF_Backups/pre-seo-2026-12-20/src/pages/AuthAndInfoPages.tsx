import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Shield, Lock, CheckCircle2, ArrowRight, Workflow, HelpCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { ADMIN_EMAIL, auth } from '../firebase';
import { HeroAmbientShapes, SectionReveal, StaggerItem, StaggerList } from '../components/PageMotion';

export const AuthPage: React.FC<{ mode: 'login' | 'register' }> = ({ mode }) => {
  const { user, isAdmin, signInWithGoogle, navigate, t } = useApp();

  return (
    <div className="bg-[#E7B0DE] min-h-[75vh] flex items-center justify-center px-4 py-16 border-b border-[#400847]/15">
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="max-w-md w-full rounded-2xl bg-white border border-[#400847]/15 p-8 shadow-lg space-y-6 text-center"
      >
        <h1 className="text-2xl font-display font-extrabold text-[#400847]">
          {mode === 'login' ? t('auth.title') : 'Create Your DociPDF Account'}
        </h1>
        <p className="text-sm text-[#5D4B61]">
          {t('auth.subtitle')}
        </p>

        {user ? (
          <div className="space-y-3">
            <p className="text-sm font-semibold text-[#400847]">
              Signed in as {user.email}
              {isAdmin ? ' (Administrator)' : ''}
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className="w-full py-3 rounded-xl bg-[#400847] hover:bg-[#2E0533] text-white font-semibold text-sm cursor-pointer"
              >
                Open Admin Console
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="w-full py-3 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white font-semibold text-sm cursor-pointer"
            >
              Go to Dashboard
            </button>
            <button
              type="button"
              onClick={async () => {
                await signInWithGoogle();
              }}
              className="w-full py-2.5 rounded-xl border border-[#400847]/20 text-[#400847] hover:bg-[#FAF8FB] font-semibold text-xs cursor-pointer"
            >
              Switch Google Account
            </button>
          </div>
        ) : (
          <motion.button
            type="button"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={async () => {
              await signInWithGoogle();
              const signedEmail = (auth.currentUser?.email || '').trim().toLowerCase();
              if (signedEmail === ADMIN_EMAIL.toLowerCase() && auth.currentUser?.emailVerified) {
                navigate('admin');
              } else if (auth.currentUser) {
                navigate('dashboard');
              }
            }}
            className="w-full py-3 rounded-xl bg-[#400847] hover:bg-[#2E0533] text-white font-semibold text-sm cursor-pointer"
          >
            Continue with Google
          </motion.button>
        )}

        <p className="text-xs text-[#5D4B61]">
          {mode === 'login' ? 'New to DociPDF?' : 'Already have an account?'}{' '}
          <button
            type="button"
            onClick={() => navigate(mode === 'login' ? 'register' : 'login')}
            className="text-[#C83D00] font-semibold underline cursor-pointer"
          >
            {mode === 'login' ? 'Get Started' : 'Sign In'}
          </button>
        </p>
      </motion.div>
    </div>
  );
};

export const HowItWorksPage: React.FC = () => {
  const { navigate, t } = useApp();
  return (
    <div>
      <section className="relative overflow-hidden bg-[#E7B0DE] border-b border-[#400847]/15">
        <HeroAmbientShapes />
        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#400847]/15 bg-white/60 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#400847] shadow-xs sm:text-[11px]">
            <Workflow className="h-3.5 w-3.5 text-[#FF5A0A]" aria-hidden="true" />
            Workflow
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-display font-extrabold leading-[1.1] tracking-tight text-[#400847]">How DociPDF Works</h1>
          <p className="mt-2.5 max-w-3xl text-sm font-medium leading-relaxed text-[#400847]/80 sm:text-base">
            Every workflow follows a transparent, verifiable four-stage pipeline.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#400847]/12 pt-3.5">
            {[
              ['01', 'Upload'],
              ['02', 'Inspect'],
              ['03', 'Repair'],
              ['04', 'Verify'],
            ].map(([step, label]) => (
              <span
                key={step}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#400847]/15 bg-white/55 px-3 py-1 text-[11px] font-semibold text-[#400847] shadow-xs"
              >
                <span className="font-mono text-[10px] font-bold text-[#C83D00]">{step}</span>
                {label}
              </span>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <StaggerList className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {[
            ['01. Upload & Validate', 'Drag and drop PDFs, Word, Excel, or image files. Files are checked for size and format before processing.'],
            ['02. Inspect Structure & Privacy', 'Document DNA inspects dimensions, fonts, blank pages, and text density while Privacy Radar flags sensitive details for your review.'],
            ['03. Execute Verified Repairs', 'Apply edits, compression, OCR, or structural repairs. Post-repair checks verify what actually changed without fabricating scores.'],
            ['04. Compare, Roll Back & Download', 'Review side-by-side page diffs, download your Document DNA Repair Passport, or roll back to any prior version anytime.'],
          ].map(([title, body]) => (
            <StaggerItem key={title} className="rounded-2xl bg-white border border-[#400847]/10 p-6 space-y-2 shadow-xs">
              <h2 className="font-display font-bold text-lg text-[#400847]">{title}</h2>
              <p className="text-sm text-[#5D4B61] leading-relaxed">{body}</p>
            </StaggerItem>
          ))}
        </StaggerList>
        <motion.button
          type="button"
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => navigate('tools')}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white font-semibold text-sm cursor-pointer"
        >
          <span>{t('home.heroCtaPrimary')}</span>
          <ArrowRight className="w-4 h-4" />
        </motion.button>
      </div>
    </div>
  );
};

export const AboutPage: React.FC = () => (
  <div>
    <section className="bg-[#E7B0DE] border-b border-[#400847]/15">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
        <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-[#400847]">About DociPDF</h1>
        <p className="mt-2 text-[#400847]/90 font-medium">Every Document. Perfectly Prepared.</p>
      </div>
    </section>
    <SectionReveal className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-6">
      <p className="text-base text-[#5D4B61] leading-relaxed">
        DociPDF was built with a single guiding principle: <strong className="text-[#400847]">Every Document. Perfectly Prepared.</strong> Whether you are a student compiling research, a freelancer preparing client proposals, or a legal team redacting sensitive records, document tools should be honest, fast, and accessible worldwide.
      </p>
      <p className="text-base text-[#5D4B61] leading-relaxed">
        Unlike basic converters that hide errors or claim impossible perfection, DociPDF pairs everyday PDF utilities with verifiable Document DNA diagnostics, irreversible Privacy Radar redaction, Layout Memory comparisons, and optional Human Document Review.
      </p>
    </SectionReveal>
  </div>
);

export const FaqPage: React.FC = () => {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  const items = [
    ['Which file formats are supported?', 'PDF, Microsoft Word (.docx), Excel (.xlsx/.xls), PNG, JPG, HTML, and plain text (.txt).'],
    ['How does Repair Rollback keep my original file safe?', 'DociPDF never overwrites your uploaded original. Every edit or repair adds a new snapshot to your Repair Rollback timeline so you can restore or download any version.'],
    ['Do you use my private documents to train AI?', 'Never. Uploaded documents are never used for AI model training without explicit informed consent.'],
    ['What currencies are supported?', 'USD, INR, EUR, GBP, CAD, AUD, SGD, AED, SAR, JPY, CNY, MYR, IDR, BRL, and CHF using live exchange rates.'],
    ['How do I request a custom PDF tool or repair?', 'Visit the Contact & Custom Requirements page to submit your requirement and receive a tracking Request ID.'],
  ];

  return (
    <div>
      <section className="relative overflow-hidden bg-[#E7B0DE] border-b border-[#400847]/15">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(120% 120% at 100% 0%, rgba(255,255,255,0.45), transparent 55%)' }}
        />
        <div className="relative z-10 max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#400847]/15 bg-white/60 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#400847] shadow-xs sm:text-[11px]">
            <HelpCircle className="h-3.5 w-3.5 text-[#FF5A0A]" aria-hidden="true" />
            Support
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-display font-extrabold leading-[1.1] tracking-tight text-[#400847]">Help Centre &amp; FAQ</h1>
          <p className="mt-2.5 max-w-3xl text-sm font-medium leading-relaxed text-[#400847]/80 sm:text-base">
            Clear answers about formats, redaction, rollback, and currencies.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#400847]/12 pt-3.5">
            {['Formats', 'Privacy', 'Rollback', 'Billing', 'Support'].map((topic) => (
              <span
                key={topic}
                className="rounded-full border border-[#400847]/15 bg-white/55 px-3 py-1 text-[11px] font-semibold text-[#400847] shadow-xs"
              >
                {topic}
              </span>
            ))}
          </div>
        </div>
      </section>
      <StaggerList className="max-w-4xl mx-auto px-4 sm:px-6 py-12 space-y-4">
        {items.map(([q, a], idx) => (
          <StaggerItem key={q} className="rounded-2xl bg-white border border-[#400847]/10 overflow-hidden">
            <button
              type="button"
              onClick={() => setOpenIdx(openIdx === idx ? null : idx)}
              className="w-full text-left px-6 py-4 flex items-center justify-between gap-4 font-display font-bold text-[#400847] cursor-pointer"
            >
              <span>{q}</span>
              <motion.span
                animate={{ rotate: openIdx === idx ? 45 : 0 }}
                transition={{ duration: 0.22 }}
                className="text-[#C83D00] font-mono text-xl leading-none inline-block shrink-0"
              >
                +
              </motion.span>
            </button>
            <AnimatePresence initial={false}>
              {openIdx === idx && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.24 }}
                  className="overflow-hidden"
                >
                  <p className="px-6 pb-5 pt-2 border-t border-[#400847]/5 text-sm text-[#5D4B61] leading-relaxed">
                    {a}
                  </p>
                </motion.div>
              )}
            </AnimatePresence>
          </StaggerItem>
        ))}
      </StaggerList>
    </div>
  );
};

export const LegalPage: React.FC<{ kind: 'privacy' | 'terms' | 'refunds' | 'security' }> = ({ kind }) => {
  const titles = {
    privacy: 'Privacy Policy',
    terms: 'Terms and Conditions',
    refunds: 'Refund Policy',
    security: 'Security Information',
  };

  return (
    <div>
      <section className="bg-[#E7B0DE] border-b border-[#400847]/15">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
          <div className="flex items-center gap-2 text-[#400847] text-xs font-bold mb-2">
            {kind === 'security' ? <Shield className="w-4 h-4 text-[#FF5A0A]" /> : <Lock className="w-4 h-4 text-[#FF5A0A]" />}
            <span>DociPDF Trust &amp; Compliance</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-[#400847]">{titles[kind]}</h1>
        </div>
      </section>

      <SectionReveal className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        <div className="rounded-2xl bg-white border border-[#400847]/10 p-8 space-y-4 text-sm text-[#5D4B61] leading-relaxed">
          {kind === 'privacy' && (
            <>
              <p>DociPDF processes everyday PDF operations in ephemeral client memory and does not retain uploaded private documents on our servers after processing completes.</p>
              <p>When you opt into AI-assisted diagnostics (Document DNA, OCR, Privacy Radar, Document Rescue), only the required text excerpts or rendered page images are transmitted over HTTPS to our server endpoint. Private documents are never used for AI training without explicit informed consent.</p>
              <p>If you create an account, you may delete your saved job history, Repair Passports, Layout Memory records, and user profile at any time from Account Settings.</p>
            </>
          )}
          {kind === 'terms' && (
            <>
              <p>By using DociPDF, you confirm you hold lawful rights or authorisation to process, edit, redact, or convert the documents you upload.</p>
              <p>Automated repairs and conversions report verified metrics honestly. Complex layout recovery is offered on a best-effort basis without claiming 100% layout perfection.</p>
            </>
          )}
          {kind === 'refunds' && (
            <>
              <p>One-off repairs (₹49 / ₹69 / ₹99), Extra Documents 10-credit packs (₹99, non-expiring), and Human Document Review orders (₹199) are eligible for a full refund if a documented issue cannot be resolved as described or if you submit a Refund Request within 14 days via our Contact page.</p>
              <p>Professional (₹199 / 30 days) and Business (₹899 / 365 days) are strictly manual one-time payments settled in INR with zero automatic renewal or recurring deductions. Eligible refund requests within 14 days of payment are processed manually to your original payment method.</p>
            </>
          )}
          {kind === 'security' && (
            <StaggerList className="space-y-3">
              {[
                'HTTPS transport encryption for all frontend and backend API communication.',
                'Strict file size validation, safe filename sanitization, and rate limiting on upload & AI routes.',
                'Server-side secret management for Gemini AI, Microsoft Graph Excel, and SMTP email credentials.',
                'Permanent redaction that rasterizes affected pages and strips underlying PDF text streams.',
                'Role-based Firestore security rules isolating private user records and admin operations.',
              ].map((item) => (
                <StaggerItem key={item} className="flex items-start gap-2.5 text-[#400847]">
                  <CheckCircle2 className="w-4 h-4 text-[#FF5A0A] shrink-0 mt-0.5" />
                  <span>{item}</span>
                </StaggerItem>
              ))}
            </StaggerList>
          )}
        </div>
      </SectionReveal>
    </div>
  );
};

export const BlogPage: React.FC = () => (
  <div>
    <section className="relative overflow-hidden bg-[#E7B0DE] border-b border-[#400847]/15">
      <HeroAmbientShapes />
      <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-[#400847]">DociPDF Journal</h1>
        <p className="mt-2 text-[#400847]/90 font-medium">Practical guides on PDF reliability, redaction safety, and clean document engineering.</p>
      </div>
    </section>
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12">
      <StaggerList className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {[
          ['Why Black Rectangles Are Not Real PDF Redaction', 'Learn how covering text with shapes leaves sensitive strings selectable underneath, and how Privacy Radar permanently strips text layers.'],
          ['Understanding Document DNA Integrity Scores', 'How blank pages, inconsistent page dimensions, and missing font embeddings silently break enterprise printing and archiving.'],
          ['Preparing Scanned Contracts for Search & Accessibility', 'Using OCR with uncertainty review to turn flat scanned images into searchable, verifiable PDFs.'],
        ].map(([title, excerpt]) => (
          <StaggerItem key={title}>
            <article className="h-full rounded-2xl bg-white border border-[#400847]/10 p-6 space-y-3">
              <p className="text-xs text-[#C83D00] font-semibold">Document Guide</p>
              <h2 className="font-display font-bold text-lg text-[#400847]">{title}</h2>
              <p className="text-sm text-[#5D4B61] leading-relaxed">{excerpt}</p>
            </article>
          </StaggerItem>
        ))}
      </StaggerList>
    </div>
  </div>
);
