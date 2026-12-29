import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig } from 'motion/react';
import { AppProvider, useApp } from './context/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';
import { PageTransition } from './components/PageMotion';
import { LazyRoute } from './components/LazyRoute';
import { HomePage } from './pages/HomePage';
import { TOOLS_CATALOG } from './data/toolsCatalog';

import { IntroAnimation } from './components/IntroAnimation';

/* Route loaders — kept as stable references so LazyRoute can retry a failed
   chunk instead of letting it tear down the whole application shell (A-09). */
const loadToolsDirectory = () =>
  import('./pages/ToolsDirectoryPage').then((m) => ({ default: m.ToolsDirectoryPage }));
const loadToolWorkspace = () =>
  import('./pages/ToolWorkspacePage').then((m) => ({ default: m.ToolWorkspacePage }));
const loadDocumentDna = () =>
  import('./pages/DocumentDnaPage').then((m) => ({ default: m.DocumentDnaPage }));
const loadDocumentRescue = () =>
  import('./pages/DocumentRescuePage').then((m) => ({ default: m.DocumentRescuePage }));
const loadPrivacyRadar = () =>
  import('./pages/PrivacyRadarPage').then((m) => ({ default: m.PrivacyRadarPage }));
const loadTrustCheck = () =>
  import('./pages/TrustCheckPage').then((m) => ({ default: m.TrustCheckPage }));
const loadLayoutMemory = () =>
  import('./pages/LayoutMemoryPage').then((m) => ({ default: m.LayoutMemoryPage }));
const loadPricing = () =>
  import('./pages/PricingPage').then((m) => ({ default: m.PricingPage }));
const loadReviews = () =>
  import('./pages/ReviewsPage').then((m) => ({ default: m.ReviewsPage }));
const loadContact = () =>
  import('./pages/ContactPage').then((m) => ({ default: m.ContactPage }));
const loadHumanReview = () =>
  import('./pages/HumanReviewPage').then((m) => ({ default: m.HumanReviewPage }));
const loadDashboard = () =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage }));
const loadAdminDashboard = () =>
  import('./pages/AdminDashboardPage').then((m) => ({ default: m.AdminDashboardPage }));
const loadAbout = () =>
  import('./pages/AuthAndInfoPages').then((m) => ({ default: m.AboutPage }));
const loadAuth = () =>
  import('./pages/AuthAndInfoPages').then((m) => ({ default: m.AuthPage }));
const loadBlog = () =>
  import('./pages/AuthAndInfoPages').then((m) => ({ default: m.BlogPage }));
const loadFaq = () =>
  import('./pages/AuthAndInfoPages').then((m) => ({ default: m.FaqPage }));
const loadHowItWorks = () =>
  import('./pages/AuthAndInfoPages').then((m) => ({ default: m.HowItWorksPage }));
const loadLegal = () =>
  import('./pages/AuthAndInfoPages').then((m) => ({ default: m.LegalPage }));

const PAGE_META: Record<string, { title: string; description: string }> = {
  home: {
    title: 'DociPDF – Every Document. Perfectly Prepared.',
    description: 'Edit, convert, compress, OCR, and repair PDF documents online with Document DNA and Privacy Radar.',
  },
  tools: {
    title: 'All PDF Tools Online | DociPDF',
    description: 'Free online PDF tools to merge, split, compress, convert PDF to Word/Excel, edit, redact, OCR, and compare PDFs.',
  },
  'document-dna': {
    title: 'Document DNA – Intelligent Repair Passport | DociPDF',
    description: 'Diagnose PDF formatting, fonts, dimensions, and OCR quality. Repair verified issues and export a Repair Passport.',
  },
  'document-rescue': {
    title: 'Document Rescue – Repair Corrupted PDF Online | DociPDF',
    description: 'Recover damaged PDF structures, fix broken formatting, and reconstruct clean document sections.',
  },
  'privacy-radar': {
    title: 'Privacy Radar – Secure PDF Redaction | DociPDF',
    description: 'Detect sensitive emails, phone numbers, IDs, and financial details and permanently redact them from PDFs.',
  },
  'trust-check': {
    title: 'PDF Trust Check – Verify Signatures & Detect Tampering | DociPDF',
    description: 'Verify PDF digital signatures in your browser, detect post-signing edits, and expose hidden text, JavaScript and metadata tricks.',
  },
  'layout-memory': {
    title: 'Layout Memory – PDF Consistency Checker | DociPDF',
    description: 'Save approved document layouts and compare new PDF revisions for margin, font, heading, and table changes.',
  },
  pricing: {
    title: 'Pricing & International Currencies | DociPDF',
    description: 'Affordable Free, Pay-Per-Use, and Business plans with live multi-currency pricing.',
  },
  reviews: {
    title: 'Customer Reviews | DociPDF',
    description: 'Read genuine moderated customer reviews and submit feedback about DociPDF tools.',
  },
  contact: {
    title: 'Contact & Custom PDF Requirements | DociPDF',
    description: 'Submit custom PDF requirements, document repair requests, or support questions.',
  },
  'how-it-works': {
    title: 'How DociPDF Works | DociPDF',
    description: 'See how DociPDF diagnoses, repairs, redacts and verifies documents end to end.',
  },
  'human-review': {
    title: 'Human Document Review Service | DociPDF',
    description: 'Request a specialist human review for complex layouts, legal formatting and critical PDFs.',
  },
  about: {
    title: 'About DociPDF | DociPDF',
    description: 'The team and principles behind DociPDF document repair and privacy tools.',
  },
  faq: {
    title: 'Help Centre & FAQ | DociPDF',
    description: 'Answers about DociPDF tools, credits, repairs, redaction and account support.',
  },
  privacy: {
    title: 'Privacy Policy | DociPDF',
    description: 'How DociPDF handles documents, account data and privacy.',
  },
  terms: {
    title: 'Terms and Conditions | DociPDF',
    description: 'Terms of use for the DociPDF platform and document tools.',
  },
  refunds: {
    title: 'Refund Policy | DociPDF',
    description: 'Refund and cancellation policy for DociPDF purchases.',
  },
  security: {
    title: 'Security | DociPDF',
    description: 'Security practices for document processing, storage and payments.',
  },
  blog: {
    title: 'DociPDF Journal | DociPDF',
    description: 'Guides and notes on document quality, repair and privacy.',
  },
  login: {
    title: 'Sign In | DociPDF',
    description: 'Sign in to DociPDF with Google to manage documents and credits.',
  },
  register: {
    title: 'Create Your DociPDF Account | DociPDF',
    description: 'Create a DociPDF account and start with free document credits.',
  },
  dashboard: {
    title: 'Dashboard | DociPDF',
    description: 'Manage your DociPDF credits, plans and processing history.',
  },
  history: {
    title: 'Processing History | DociPDF',
    description: 'Review your recent DociPDF processing jobs and downloads.',
  },
  admin: {
    title: 'Admin Console | DociPDF',
    description: 'DociPDF administrator console.',
  },
};

const NotFoundPage: React.FC = () => {
  const { navigate } = useApp();
  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
      <div className="rounded-2xl bg-white border border-[#400847]/15 p-8 text-center space-y-4">
        <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#C83D00]">Page not found</p>
        <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-[#400847]">
          We could not find that page
        </h1>
        <p className="text-sm text-[#5D4B61]">
          The link may be outdated. Continue from the homepage or open the full PDF toolkit.
        </p>
        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate('home')}
            className="px-4 py-2.5 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white text-sm font-semibold cursor-pointer"
          >
            Back to home
          </button>
          <button
            type="button"
            onClick={() => navigate('tools')}
            className="px-4 py-2.5 rounded-xl border border-[#400847]/20 text-[#400847] text-sm font-semibold cursor-pointer"
          >
            Browse all tools
          </button>
        </div>
      </div>
    </div>
  );
};

const MainShell: React.FC = () => {
  const { page, selectedToolId, toasts, dismissToast } = useApp();
  const hasMountedOnceRef = useRef(false);
  useEffect(() => {
    hasMountedOnceRef.current = true;
  }, []);
  const [showIntro, setShowIntro] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('docipdf_intro_seen') !== '1';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    let meta = PAGE_META[page] || {
      title: 'DociPDF – Every Document. Perfectly Prepared.',
      description: 'Global AI-powered PDF tools and intelligent document repair platform.',
    };
    if (page === 'tool-workspace') {
      const tool = TOOLS_CATALOG.find((t) => t.id === selectedToolId);
      if (tool) {
        meta = {
          title: `${tool.name} Online | DociPDF`,
          description: tool.description,
        };
      }
    }
    document.title = meta.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) descEl.setAttribute('content', meta.description);
  }, [page, selectedToolId]);

  const handleIntroComplete = () => {
    setShowIntro(false);
    try {
      sessionStorage.setItem('docipdf_intro_seen', '1');
    } catch {
      // Ignore storage restrictions
    }
  };

  const renderPage = () => {
    switch (page) {
      case 'home':
        return <HomePage />;
      case 'tools':
        return <LazyRoute loader={loadToolsDirectory} resetKey={page} label="Loading all PDF tools" />;
      case 'tool-workspace':
        return (
          <LazyRoute
            loader={loadToolWorkspace}
            resetKey={`${page}:${selectedToolId ?? ''}`}
            label="Opening your tool workspace"
          />
        );
      case 'document-dna':
        return <LazyRoute loader={loadDocumentDna} resetKey={page} label="Loading Document DNA" />;
      case 'document-rescue':
        return <LazyRoute loader={loadDocumentRescue} resetKey={page} label="Loading Document Rescue" />;
      case 'privacy-radar':
        return <LazyRoute loader={loadPrivacyRadar} resetKey={page} label="Loading Privacy Radar" />;
      case 'trust-check':
        return <LazyRoute loader={loadTrustCheck} resetKey={page} label="Loading PDF Trust Check" />;
      case 'layout-memory':
        return <LazyRoute loader={loadLayoutMemory} resetKey={page} label="Loading Layout Memory" />;
      case 'pricing':
        return <LazyRoute loader={loadPricing} resetKey={page} label="Loading pricing & currencies" />;
      case 'how-it-works':
        return <LazyRoute loader={loadHowItWorks} resetKey={page} label="Loading how DociPDF works" />;
      case 'reviews':
        return <LazyRoute loader={loadReviews} resetKey={page} label="Loading customer reviews" />;
      case 'contact':
        return <LazyRoute loader={loadContact} resetKey={page} label="Loading contact desk" />;
      case 'login':
        return <LazyRoute loader={loadAuth} resetKey={page} label="Loading sign-in" render={(C) => <C mode="login" />} />;
      case 'register':
        return <LazyRoute loader={loadAuth} resetKey={page} label="Loading registration" render={(C) => <C mode="register" />} />;
      case 'dashboard':
        return <LazyRoute loader={loadDashboard} resetKey={page} label="Loading your dashboard" render={(C) => <C initialTab="overview" />} />;
      case 'history':
        return <LazyRoute loader={loadDashboard} resetKey={page} label="Loading your document history" render={(C) => <C initialTab="history" />} />;
      case 'human-review':
        return <LazyRoute loader={loadHumanReview} resetKey={page} label="Loading human review desk" />;
      case 'admin':
        return <LazyRoute loader={loadAdminDashboard} resetKey={page} label="Loading admin console" render={(C) => <C initialTab="requests" />} />;
      case 'admin-requests':
        return <LazyRoute loader={loadAdminDashboard} resetKey={page} label="Loading admin console" render={(C) => <C initialTab="requests" />} />;
      case 'about':
        return <LazyRoute loader={loadAbout} resetKey={page} label="Loading about DociPDF" />;
      case 'faq':
        return <LazyRoute loader={loadFaq} resetKey={page} label="Loading help centre" />;
      case 'privacy':
        return <LazyRoute loader={loadLegal} resetKey={page} label="Loading privacy policy" render={(C) => <C kind="privacy" />} />;
      case 'terms':
        return <LazyRoute loader={loadLegal} resetKey={page} label="Loading terms & conditions" render={(C) => <C kind="terms" />} />;
      case 'refunds':
        return <LazyRoute loader={loadLegal} resetKey={page} label="Loading refund policy" render={(C) => <C kind="refunds" />} />;
      case 'security':
        return <LazyRoute loader={loadLegal} resetKey={page} label="Loading security information" render={(C) => <C kind="security" />} />;
      case 'blog':
        return <LazyRoute loader={loadBlog} resetKey={page} label="Loading DociPDF Journal" />;
      default:
        return <NotFoundPage />;
    }
  };

  if (showIntro) {
    return (
      <MotionConfig reducedMotion="user">
        <div className="min-h-screen bg-[#E7B0DE]">
          <IntroAnimation onComplete={handleIntroComplete} />
        </div>
      </MotionConfig>
    );
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[#FAF8FB] text-[#230527]">
        <Navbar />
        <main className="flex-1">
          <AnimatePresence mode="wait">
            <PageTransition key={page} pageKey={page} animateOnMount={hasMountedOnceRef.current}>
              {renderPage()}
            </PageTransition>
          </AnimatePresence>
        </main>
        <Footer />

        {/* Toast Notifications */}
        <div className="fixed bottom-4 right-4 left-4 sm:left-auto z-50 space-y-2 max-w-sm sm:w-full px-0">
          <AnimatePresence>
            {toasts.map((t) => (
              <motion.div
                key={t.id}
                role="status"
                initial={{ opacity: 0, x: 24, scale: 0.96 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: 24, scale: 0.96 }}
                transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
                className={`rounded-xl px-4 py-3 shadow-lg border text-sm flex items-center justify-between gap-3 ${
                  t.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-900'
                    : t.type === 'success'
                    ? 'bg-[#400847] border-[#400847] text-white'
                    : 'bg-white border-[#400847]/20 text-[#400847]'
                }`}
              >
                <span>{t.text}</span>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  className="text-xs opacity-75 hover:opacity-100 cursor-pointer shrink-0"
                >
                  Dismiss
                </button>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </MotionConfig>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <MainShell />
      </AppProvider>
    </ErrorBoundary>
  );
}
