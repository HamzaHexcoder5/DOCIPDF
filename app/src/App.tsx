import { CheckCircle2, CircleAlert, Info, X } from 'lucide-react';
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

import { applyPageMeta } from './seo/head';
import { getSeoPage, resolvePath } from './seo/routes';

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
  import('./pages/BlogPages').then((m) => ({ default: m.BlogPage }));
const loadBlogPost = () =>
  import('./pages/BlogPages').then((m) => ({ default: m.BlogPostPage }));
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
  const { page, selectedToolId, toasts, dismissToast, navigate } = useApp();
  const hasMountedOnceRef = useRef(false);
  useEffect(() => {
    hasMountedOnceRef.current = true;
  }, []);
  // Progressive enhancement: internal links stay real <a href> tags (crawlable,
  // middle-click friendly), but a plain left click navigates client-side.
  useEffect(() => {
    const KNOWN_PATHS = new Set(['/tools', '/pricing', '/about', '/faq', '/contact', '/blog', '/admin', '/dashboard', '/login', '/register']);
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.('a') as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== '_self') return;
      if (anchor.hasAttribute('download')) return;
      const href = anchor.getAttribute('href') || '';
      if (!href.startsWith('/') || href.startsWith('//')) return;
      const url = new URL(href, window.location.origin);
      // Preserve native section links, including fragments on another page.
      if (url.origin !== window.location.origin || url.hash) return;
      const path = url.pathname.replace(/\/+$/, '') || '/';
      if (path.startsWith('/blog/')) {
        event.preventDefault();
        navigate('blog-post', path.slice('/blog/'.length));
        return;
      }
      if (KNOWN_PATHS.has(path)) {
        event.preventDefault();
        const route = resolvePath(path);
        if (route.page === 'not-found') return;
        navigate(route.page, route.toolId);
        return;
      }
      // Tool landing page (e.g. /merge-pdf)
      const seo = getSeoPage(path);
      if (seo) {
        event.preventDefault();
        navigate(seo.page, seo.toolId);
      }
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [navigate]);

  // Keep <head> metadata, canonical, JSON-LD and GA4 page_view in sync with the URL.
  useEffect(() => {
    const path = window.location.pathname;
    if (page === 'tool-workspace') {
      const tool = TOOLS_CATALOG.find((t) => t.id === selectedToolId);
      if (tool) {
        applyPageMeta({ path, toolId: tool.id });
        return;
      }
    }
    if (page === 'blog-post') {
      // BlogPostPage applies its own metadata once the article is loaded.
      return;
    }
    const seo = getSeoPage(path);
    const privateRoutes: string[] = ['login', 'register', 'dashboard', 'history', 'admin', 'admin-requests'];
    if (privateRoutes.includes(page)) {
      applyPageMeta({ path, noindex: true });
      return;
    }
    if (seo) {
      applyPageMeta({ path });
    } else {
      applyPageMeta({
        path,
        title: PAGE_META[page]?.title || 'DociPDF — Every Document. Perfectly Prepared.',
        description: PAGE_META[page]?.description || 'Online PDF tools and document repair.',
        noindex: !PAGE_META[page],
      });
    }
  }, [page, selectedToolId]);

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
      case 'blog-post':
        return (
          <LazyRoute
            loader={loadBlogPost}
            resetKey={`blog-post:${selectedToolId}`}
            label="Loading article"
          />
        );
      default:
        return <NotFoundPage />;
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-[#FAF8FB] text-[#230527]">
        <Navbar />
        <main
          className="flex-1"
          // Reserving the first viewport for page content keeps the footer below
          // the fold while a lazy route is still loading, so the footer does not
          // jump when the real page paints (this was a 0.48 CLS on tool pages).
          style={{ minHeight: 'calc(100dvh - 4.25rem)' }}
        >
          <AnimatePresence mode="wait">
            <PageTransition key={page} pageKey={page} animateOnMount={hasMountedOnceRef.current}>
              {renderPage()}
            </PageTransition>
          </AnimatePresence>
        </main>
        <Footer />

        <div aria-label="Notifications"
          className="pointer-events-none fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-[60] space-y-2 sm:left-auto sm:right-5 sm:w-[min(24rem,calc(100vw-2rem))]">
          <AnimatePresence initial={false}>
            {toasts.map((toast) => {
              const Icon = toast.type === 'error' ? CircleAlert : toast.type === 'success' ? CheckCircle2 : Info;
              const accent = toast.type === 'error' ? 'text-red-700 bg-red-50' : toast.type === 'success'
                ? 'text-emerald-800 bg-emerald-50' : 'text-[#713578] bg-[#f4e9f4]';
              return (
                <motion.div key={toast.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 6 }} transition={{ duration: 0.16 }}
                  className="pointer-events-auto flex items-start gap-3 rounded-xl border border-[#e6dce8] bg-white p-3 text-[#400847] shadow-lg">
                  <span className={`grid size-8 shrink-0 place-items-center rounded-lg ${accent}`} aria-hidden="true"><Icon size={17} /></span>
                  <p role={toast.type === 'error' ? 'alert' : 'status'} className="min-w-0 flex-1 break-words pt-1 text-sm leading-5">{toast.text}</p>
                  <button type="button" onClick={() => dismissToast(toast.id)} aria-label="Dismiss notification"
                    className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-[#f7eff7]"><X size={16} /></button>
                </motion.div>
              );
            })}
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
