import fs from 'fs';
import { css, coverPage, pageShell, issuePage, summaryTable, color, img, logo } from './report-lib.mjs';

const docTitle = 'UI, Animation & Responsive QA Report';
const shortTitle = 'HAY PDF · UI / Responsive QA';
const total = 15;

const issues = [
  {
    id: 'UI-001', severity: 'High', category: 'Accessibility · Visual', status: 'Open', date: '30 Nov 2026',
    title: 'Primary orange buttons fail WCAG AA text contrast (3.12:1)',
    url: 'All pages — home, tool workspaces, pricing, contact',
    device: 'Desktop 1440×900 & 1920×1080 · Mobile 375×667 — Edge 158',
    steps: [
      'Open https://hay-pdf.ai.studio/ on a desktop browser.',
      'Look at any orange call-to-action — “Get Started” (top right), “Upload PDF”, “Choose Files” or “Run Merge PDF”.',
      'Run a contrast check (axe DevTools “Accessibility” panel, or any WCAG contrast tool) on those buttons.',
      'Observe the reported ratio of 3.12:1 for white text on the orange background.',
    ],
    expected: 'Normal-size text needs at least 4.5:1 contrast under WCAG 2.2 AA. Buttons should pass, or use large bold text plus a compliant colour.',
    actual: 'White (#FFFFFF) on brand orange (#FF5A0A) measures 3.12:1. The automated scan flagged 68 failing nodes across the site — every orange CTA and the “Upload PDF” label.',
    images: [
      { file: 'annot/A1-cta-contrast.png', caption: 'Home hero: “Upload PDF” and “Choose File” use white on #FF5A0A (3.12:1).' },
    ],
    technical: 'axe-core (WCAG 2.1/2.2 AA): rule color-contrast, impact “serious”, 68 nodes. Sample: button.text-white.bg-[#FF5A0A] “Get Started”; span “Upload PDF” — “insufficient color contrast of 3.12 … Expected 4.5:1”.',
    rootCause: 'The button token pairs text-white with bg-[#FF5A0A] throughout the code. The brand orange is light (relative luminance ≈ 0.30) so white text can never reach 4.5:1. There is no contrast-aware CTA token.',
    fix: 'Introduce an accessible CTA token: either darken the button to ≈ #B83B00 (white passes) or keep #FF5A0A and use #400847 text (≈ 7:1). Keep pure #FF5A0A for icons, borders and decorative fills. Add a CI contrast check in the design system.',
  },
  {
    id: 'UI-002', severity: 'High', category: 'Responsive · Layout', status: 'Open', date: '30 Nov 2026',
    title: 'Pricing hero card clips its own text on phones (375px and below)',
    url: 'https://hay-pdf.ai.studio/?page=pricing',
    device: 'Mobile 375×812 and 320×700 — Edge 158',
    steps: [
      'Open the pricing page on a phone, or set the browser viewport to 375px wide.',
      'Scroll to the dark “Global Multi-Currency Billing” card under the headline.',
      'Read the paragraph: “Live transparent currency conversion displayed in INR before confirmation.”',
      'Observe the words are cut off at the card edge (“displa…”, “befo…”, “confirmatio”).',
    ],
    expected: 'The card grows vertically and the sentence wraps cleanly on two or three lines.',
    actual: 'The card keeps a fixed inner width; the label “Global Multi-Currency Billing” and the paragraph are clipped on the right edge. Screenshot A2 shows the truncation at 375px.',
    images: [{ file: 'annot/A2-crop.png', caption: 'Pricing hero at 375px — trust card copy is clipped rather than wrapped.' }],
    technical: 'Element bounding boxes at 375px: text runs past the card’s overflow-hidden boundary; no runtime console error (pure CSS).',
    rootCause: 'The trust card is laid out with fixed/absolute inner sizing inside the hero on small screens; overflow is hidden, so text is clipped instead of reflowing.',
    fix: 'Remove the fixed inner width, allow height:auto, add flex-wrap and padding, then verify at 320/375/390px. Add a snapshot test for this card.',
  },
  {
    id: 'UI-003', severity: 'High', category: 'Responsive · Accessibility', status: 'Open', date: '30 Nov 2026',
    title: 'Plan comparison table is 623px wide inside a 375px screen — two columns hidden and not keyboard-scrollable',
    url: 'https://hay-pdf.ai.studio/?page=pricing (Plan Comparison section)',
    device: 'Mobile 375×812 — Edge 158',
    steps: [
      'Open the pricing page on a phone (375px).',
      'Scroll to “Plan Comparison: Document Credits & Subscription Validity”.',
      'Observe only PLAN, PRICE and part of DOCUMENT CREDITS are visible; two more columns sit off-screen.',
      'Try to reach them with a keyboard only (Tab, arrow keys) — the scroll region cannot receive focus.',
    ],
    expected: 'On phones the table becomes stacked cards, or a clearly scrollable region with a visible affordance and keyboard access.',
    actual: 'The table stays 623px wide (measured), two columns are off-screen, and axe reports “Scrollable region must have keyboard access” (serious). Touch users can swipe but get no cue; keyboard users cannot scroll it.',
    images: [
      { file: 'annot/A3-crop.png', caption: 'Table at 375px — measured 623px wide; right-hand columns are hidden.' },
    ],
    technical: 'getBoundingClientRect(): table width 623.17px at viewport 375px. axe-core pricing/mobile: scrollable-region-focusable, serious, target div.overflow-x-auto.',
    rootCause: 'A desktop-width &lt;table&gt; is wrapped in a plain overflow-x-auto div with no tabindex/role and no responsive alternative.',
    fix: 'Below 640px render stacked definition cards (Plan, Price, Credits, Validity, Billing) instead of a table; for tablet use overflow region with role="region", tabindex="0", aria-label and scroll hint. Raise minimum font to 12px.',
  },
  {
    id: 'UI-004', severity: 'High', category: 'Responsive · Layout', status: 'Open', date: '30 Nov 2026',
    title: 'Contact page scrolls sideways at 320px because of the attachment field',
    url: 'https://hay-pdf.ai.studio/?page=contact',
    device: 'Mobile 320×700 — Edge 158',
    steps: [
      'Set the browser to a 320px-wide viewport (small phones, or DevTools → Galaxy Fold).',
      'Open the Contact page and scroll to “Optional Reference Attachment”.',
      'Scroll the page to the right — the layout slides horizontally.',
      'Observe the page is 367px wide and the header logo is cut off.',
    ],
    expected: 'No horizontal scrolling; every field stays inside 320px.',
    actual: 'The file input renders at 326px plus padding, forcing document width 367px at a 320px viewport. A horizontal scrollbar appears and the sticky header is cut on the left.',
    images: [{ file: 'annot/A4-crop.png', caption: '320px contact page — document width 367px; content and header are cut.' }],
    technical: 'documentElement.scrollWidth 367 vs innerWidth 320. Widest element: INPUT.text-sm.text-[#5D4B61] right edge 367px, width 326px.',
    rootCause: 'Native file inputs keep their intrinsic width; the field has no width:100% / max-width:100% constraint inside the grid.',
    fix: 'Add a shared .file-input { width:100%; max-width:100%; } and min-width:0 on grid children; retest 320px.',
  },
  {
    id: 'UI-005', severity: 'High', category: 'Performance · Visual stability', status: 'Open', date: '30 Nov 2026',
    title: 'Footer jumps about 3 seconds after load — CLS 0.46–0.60 against a 0.10 target',
    url: 'https://hay-pdf.ai.studio/?page=tools and ?page=pricing',
    device: 'Mobile 375×667 and Desktop 1920×1080 — Edge 158 (Lighthouse 12)',
    steps: [
      'Open the All PDF Tools page on a phone.',
      'Watch the footer area for the first four seconds without scrolling.',
      'Observe the entire footer (and page bottom) jump upward as the lazy content replaces the loading placeholder.',
      'Repeat on Pricing — the footer jumps again; the layout-shift score stays above 0.45.',
    ],
    expected: 'Cumulative Layout Shift below 0.10 (Core Web Vitals “good”).',
    actual: 'CLS 0.465 on tools/mobile, 0.483 on pricing/desktop, replicated 0.596 by Lighthouse mobile. Every shift is attributed to FOOTER. Lighthouse performance score: 16 (desktop home) / 3 (mobile pricing); TBT 5.1–6.4s; 1.91MB of unused JavaScript.',
    images: [],
    metrics: [
      { v: '0.465', k: 'CLS · tools mobile' }, { v: '0.596', k: 'CLS · Lighthouse pricing' },
      { v: '21.7s', k: 'LCP · mobile (lab)' }, { v: '1.9MB', k: 'Unused JS' },
    ],
    technical: 'PerformanceObserver layout-shift sources: FOOTER.bg-[#400847] at t≈3.0–6.2s; tbt 5,090ms; total-byte-weight 3.2MB; Lighthouse performance 3–16 on a shared, network-constrained QA VM (absolute timings inflated; CLS direction corroborated by two independent runs).',
    rootCause: 'Lazy route chunks render a short “Loading workspace…” placeholder with no reserved height; when the real page mounts, document height changes and the footer is pushed. Scroll-reveal sections add further height after first paint.',
    fix: 'Reserve layout with route-level skeletons matching final heights (min-height per section), render the footer only after the content chunk resolves, preload the most-used route chunks, and re-measure CLS until &lt;0.1.',
  },
  {
    id: 'UI-006', severity: 'Medium', category: 'Animation · UX', status: 'Open', date: '30 Nov 2026',
    title: 'Intro animation replays for ~4.5s on every new tab',
    url: 'https://hay-pdf.ai.studio/ (first load)',
    device: 'Desktop 1440×900 and Mobile 320×700 — Edge 158',
    steps: [
      'Open https://hay-pdf.ai.studio/ in a brand-new tab.',
      'Do not touch anything — the branded “Document Ready” intro covers the site.',
      'Wait: it only auto-dismisses after roughly 4.5 seconds; a small “Skip intro” link is the only escape.',
      'Open the site in another new tab and repeat — the intro plays again every time.',
    ],
    expected: 'A short brand moment (≤1.5s), or once per user per few days, never blocking content.',
    actual: 'Measured auto-dismiss 4,517ms after the overlay appears, and it appears again in every new tab because the “seen” flag is stored in sessionStorage (per-tab). Cold load shows the overlay roughly 4.8s after DOMContentLoaded.',
    images: [{ file: 'annot/A6-crop.png', caption: 'Intro overlay captured at 320px — occupies the full first screen on every new tab.' }],
    technical: 'sessionStorage key hay_pdf_intro_seen is per-tab; timer ≈4.5s. Overlay precedes the app shell, delaying perceived load on top of LCP 4.3–6.2s lab values.',
    rootCause: 'The intro flag is written to sessionStorage instead of localStorage, and the animation duration is fixed around 4.5s with no reduced-motion fast path.',
    fix: 'Persist hay_pdf_intro_seen in localStorage with a timestamp (e.g., 7 days), cap the animation at 1.2–1.5s, skip entirely when prefers-reduced-motion is set, and never mount it over deep links such as a tool workspace.',
  },
  {
    id: 'UI-007', severity: 'Medium', category: 'Accessibility · Touch targets', status: 'Open', date: '30 Nov 2026',
    title: 'Footer links are 20px tall and the X icon is 8px wide — below the 24px minimum',
    url: 'All pages (footer)',
    device: 'Mobile 375×812 — Edge 158',
    steps: [
      'Open any page on a phone and scroll to the footer.',
      'Try tapping “Privacy Policy”, “Refund Policy” or the tiny “X” social link with a thumb.',
      'Observe the links are only 20px high and the X glyph is 8px wide, so taps easily miss.',
    ],
    expected: 'Every interactive target at least 24×24px (WCAG 2.2 SC 2.5.8); 44×44 recommended for thumbs.',
    actual: 'Measured footer link buttons: 82–185px wide but only 20px tall. “X” is 8×20px. 23 pages share the same footer, so the issue appears site-wide on mobile.',
    images: [{ file: 'annot/A5-crop.png', caption: 'Footer at 375px — 20px-high link rows and an 8px-wide X icon.' }],
    technical: 'getBoundingClientRect: “All PDF Tools” 82×20, “Document DNA” 100×20, “X” 8×20, “LinkedIn” 53×20.',
    rootCause: 'Footer links are inline text buttons with no vertical padding; the social icons inherit the text line box.',
    fix: 'Give footer links display:inline-flex; min-height:44px; padding-block:10px. Wrap social icons in a 44×44 tappable box with aria-label.',
  },
  {
    id: 'UI-008', severity: 'Medium', category: 'Accessibility · Semantics', status: 'Open', date: '30 Nov 2026',
    title: 'Heading levels skip (footer h3 with no h2) on several pages',
    url: 'document-rescue, contact, refunds, privacy-radar (mobile), document-dna (mobile)',
    device: 'Desktop and Mobile — Edge 158',
    steps: [
      'Open Document Rescue and run an accessibility scan (axe DevTools).',
      'Open the “Heading levels should only increase by one” rule.',
      'Observe the footer column headings (“Platform”, “Company”, “Legal & Security”) are H3 elements that follow an H1 with no H2 in between.',
    ],
    expected: 'A logical outline: one H1, then H2s, then H3s; footer section titles should not introduce H3s before any H2.',
    actual: 'axe-core reports heading-order (moderate) on 6 scans; the same footer markup triggers it across pages and shows up again with the mobile layouts.',
    images: [],
    technical: 'axe-core heading-order: 6 nodes (document-rescue, document-dna/mobile, privacy-radar/mobile, contact, refunds/mobile). Target: footer div > h3 “Platform”.',
    rootCause: 'Footer uses h3 tags for visual styling rather than document structure.',
    fix: 'Use h2 for footer column titles (styled smaller), or plain styled divs. Add an automated heading-order check to CI.',
  },
  {
    id: 'UI-009', severity: 'Medium', category: 'Accessibility · Keyboard', status: 'Open', date: '30 Nov 2026',
    title: 'No visible focus indicator on the logo — the very first Tab stop',
    url: 'All pages (header logo)',
    device: 'Desktop 1440×900 — Edge 158, keyboard only',
    steps: [
      'Open the home page and press Tab once.',
      'Watch the top-left HAY PDF logo (the first focusable element).',
      'Observe nothing changes visually — no ring, no outline — while the next Tab on “Home” shows a clear outline.',
    ],
    expected: 'Every focusable element shows an obvious focus indicator (WCAG 2.4.7).',
    actual: 'Computed style on focus: outline-style none, outline-width 0.67px, box-shadow 0 0 0 0 (transparent). Nav links show outline “auto”, so the inconsistency is only on the logo button.',
    images: [],
    technical: 'Tab-order probe: activeElement button “HAY PDF Home” → outline “none 0.666667px rgb(16,16,16)”, boxShadow transparent. Next stop button “Home” → outline “auto”.',
    rootCause: 'The logo motion.button uses focus:outline-none without a guaranteed focus-visible ring (the ring class does not resolve on the motion component).',
    fix: 'Apply focus-visible:ring-2 focus-visible:ring-[#FF5A0A] focus-visible:ring-offset-2 to the logo button and verify with keyboard.',
  },
  {
    id: 'UI-010', severity: 'Low', category: 'Responsive · Visual', status: 'Open', date: '30 Nov 2026',
    title: 'Decorative blur shapes bleed outside sections and the viewport',
    url: 'Home, pricing, tools, blog, reviews',
    device: 'Tablet 768×1024 and Mobile 375×667 — Edge 158',
    steps: [
      'Open the home page at tablet width (768px).',
      'Inspect the pink circular shapes behind the hero and tool sections.',
      'Observe 25 decorative elements extend beyond the layout edges (e.g., a 221px circle starting at x = −42).',
    ],
    expected: 'Decorative elements stay clipped inside their section so they never cause layout pressure or visual bleed.',
    actual: 'Measured 25 out-of-bounds decorative nodes at 768px (4 at 375px). Page scroll width stays at viewport width because parent clipping catches most, but the artwork visibly bleeds and element boundaries overlap neighbouring content.',
    images: [],
    technical: 'Element scan at 768px: 25 nodes with right > viewport+2 or left < −2, e.g. div.absolute.-top-10.-left-10.w-52.h-52 (left −42, right 179).',
    rootCause: 'Absolute-positioned blob decorations with negative offsets sit inside sections that do not consistently set overflow:hidden.',
    fix: 'Add overflow-hidden to decorative section wrappers and use inset values relative to the container rather than negative fixed pixels.',
  },
];

const sevCount = (s) => issues.filter((i) => i.severity === s).length;

const pages = [];
pages.push(coverPage({
  docTitle: 'UI, Animation & Responsive QA Report',
  subtitle: 'HAY PDF — Professional QA Audit',
  docNumber: '01',
  date: '30 November 2026',
  version: '1.0',
  tagline: 'A page-by-page visual, responsive and accessibility review of the live HAY PDF platform — every route checked at desktop, tablet and mobile widths, with screenshots and reproduction steps written for non-technical readers.',
}));

// Executive summary
pages.push(pageShell({
  title: shortTitle, pageNo: 2, total,
  body: `
  <div class="kicker">Executive summary</div>
  <h1 style="margin-top:2mm;">A polished product with a fragile mobile and accessibility edge</h1>
  <div class="rule"></div>
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4mm;margin-bottom:5mm;">
    <div class="sevtile" style="background:#7F1D1D;"><div class="n">0</div><div class="l">Critical</div></div>
    <div class="sevtile" style="background:#B3261E;"><div class="n">${sevCount('High')}</div><div class="l">High</div></div>
    <div class="sevtile" style="background:#B45309;"><div class="n">${sevCount('Medium')}</div><div class="l">Medium</div></div>
    <div class="sevtile" style="background:#3F6B7D;"><div class="n">${sevCount('Low')}</div><div class="l">Low</div></div>
  </div>
  <div style="display:grid;grid-template-columns:1.15fr .85fr;gap:6mm;">
    <div>
      <div class="label">Overall design & UI score</div>
      <div class="scorebadge" style="margin-top:2mm;">
        <div class="grade">C</div>
        <div>
          <div style="font:800 12pt 'Plus Jakarta Sans';">72 / 100</div>
          <div class="small muted">Strong identity and typography; hurt by contrast, mobile layout and layout shift.</div>
        </div>
      </div>
      <div style="margin-top:5mm;" class="label">One-paragraph assessment</div>
      <p style="font-size:9.4pt;margin-top:1.5mm;">HAY PDF looks and feels like a serious product: a distinctive orchid-and-eggplant palette, confident type, real illustrated tool cards and smooth micro-interactions. The problems are at the edges. Three phone-width regressions (a clipped pricing card, a 623px comparison table and a 367px contact page) break the “mobile-first” promise. Site-wide orange buttons land at 3.12:1 contrast, the footer links are 20px tall, and the footer jumps by half a screen about three seconds after load — a CLS of 0.46 against a 0.10 target. The intro animation also runs 4.5 seconds on every new tab. All are contained, high-leverage fixes rather than architectural problems.</p>
    </div>
    <div>
      <div class="label">Top 5 most important issues</div>
      <div class="card" style="padding:3.4mm;margin-top:2mm;">
        ${[
          ['UI-001', 'White text on #FF5A0A is 3.12:1 — 68 failing nodes'],
          ['UI-005', 'Footer jumps 3s after load — CLS 0.46–0.60'],
          ['UI-003', 'Pricing table 623px in a 375px screen, no keyboard scroll'],
          ['UI-002', 'Pricing hero card clips its own copy on phones'],
          ['UI-004', 'Contact page 367px wide at 320px viewport'],
        ].map(([id, t], i) => `<div style="display:flex;gap:3mm;padding:2.2mm 0;border-bottom:${i === 4 ? 'none' : '0.25mm solid rgba(64,8,71,.12)'};">
          <span class="mono" style="font-weight:700;font-size:7.6pt;color:${color.orange};min-width:14mm;">${id}</span>
          <span style="font-size:8.2pt;">${t}</span></div>`).join('')}
      </div>
      <div style="margin-top:4mm;background:${color.cream};border:0.25mm solid rgba(64,8,71,.14);border-radius:2.5mm;padding:3mm 3.4mm;">
        <div class="label">What is working well</div>
        <div class="bullet" style="margin-top:1.4mm;">All 23 routes render with a single, correct H1 and no console errors.</div>
        <div class="bullet">Zero horizontal overflow at 375px on 22 of 23 routes.</div>
        <div class="bullet">Consistent brand palette, spacing and card language.</div>
        <div class="bullet">Lighthouse Best Practices 100 and SEO 100 on tested pages.</div>
      </div>
    </div>
  </div>`,
}));

// Methodology
pages.push(pageShell({
  title: shortTitle, pageNo: 3, total,
  body: `
  <div class="kicker">Methodology & tools</div>
  <h1 style="margin-top:2mm;">How this audit was performed</h1>
  <div class="rule"></div>
  <p style="font-size:9.6pt;max-width:170mm;">The live site was exercised in a real Microsoft Edge 158 session (isolated profile, the user’s existing profile untouched) driven by Playwright over the DevTools protocol. The provided source ZIP was installed and run locally on port 3100 to cross-check root causes. Every route and every tool workspace was opened; interactive elements were clicked, forms filled with valid, invalid and edge-case data, and uploads tested with real PDFs, malformed PDFs, empty and 51MB files.</p>
  <table style="margin-top:5mm;">
    <thead><tr><th style="width:40mm">Tool</th><th>What it checked</th><th style="width:26mm">Coverage</th></tr></thead>
    <tbody>
      <tr><td><strong>Playwright 1.65</strong> (CDP → Edge 158)</td><td>Route sweep, clicks, forms, file uploads, downloads, console and network capture, viewport emulation, screenshots.</td><td>23 routes × 3 viewports; 83 tools</td></tr>
      <tr><td><strong>axe-core 4.10</strong></td><td>WCAG 2.0/2.1/2.2 A–AA and best-practice rules: contrast, labels, ARIA, heading order, focusable scroll regions.</td><td>21 routes × 2 viewports</td></tr>
      <tr><td><strong>Lighthouse 12</strong></td><td>Performance, Accessibility, Best Practices, SEO with Core Web Vitals.</td><td>Home desktop, Pricing mobile</td></tr>
      <tr><td><strong>Chrome DevTools Protocol</strong></td><td>Layout-shift attribution, long tasks/TBT, LCP element, network waterfall, console.</td><td>5 key routes × 2 viewports</td></tr>
      <tr><td><strong>Visual regression capture</strong></td><td>Baseline screenshots at 320/375/768/1440/1920; manual before/after comparison per viewport.</td><td>69 route shots + tool shots</td></tr>
      <tr><td><strong>Manual design-system audit</strong></td><td>Tokens (colour, type, radius, spacing), touch-target sizes, truncation and overlap inspection.</td><td>All pages</td></tr>
    </tbody>
  </table>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:5mm;margin-top:5mm;">
    <div class="card" style="padding:3.4mm;">
      <div class="label">Viewports & engines</div>
      <div class="small" style="margin-top:1.4mm;">Desktop 1920×1080 and 1440×900 · Tablet 768×1024 · Mobile 375×667 · Small mobile 320×640. Engine: Microsoft Edge 158.0.4370.45 (Chromium), Windows 10 26200, DPR 1.5 display.</div>
    </div>
    <div class="card" style="padding:3.4mm;">
      <div class="label">Tool substitutions (transparent)</div>
      <div class="small" style="margin-top:1.4mm;">BackstopJS/k6/Aligner/WAVE were not available in this environment. Equivalent coverage was produced with Playwright visual baselines, axe-core, CDP traces and a manual token audit. No finding in this report relies on a tool that was not actually run.</div>
    </div>
  </div>
  <div class="banner" style="margin-top:5mm;">
    <div style="font:800 10pt 'Plus Jakarta Sans';">Important note on live vs. provided source</div>
    <div class="small" style="margin-top:1.4mm;">The live build differs from the supplied ZIP: the live homepage headline, uploader (only “Choose Files”/“Try Sample PDF”, no cloud buttons) and pricing layout are newer than the code provided. Findings are based on the live site; the source was used only for root cause where the two match. This mismatch itself is tracked as FUNC-009 in Report 02.</div>
  </div>`,
}));

// Coverage
pages.push(pageShell({
  title: shortTitle, pageNo: 4, total,
  body: `
  <div class="kicker">Coverage</div>
  <h1 style="margin-top:2mm;">Everything that was opened and checked</h1>
  <div class="rule"></div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6mm;">
    <div>
      <div class="label">Pages (23 routes × 3 viewports = 69 checks)</div>
      <div style="display:flex;flex-wrap:wrap;gap:1.6mm;margin-top:2mm;">
        ${['Home','All PDF Tools','Document Rescue','Document DNA','Privacy Radar','Layout Memory','Pricing','How It Works','Reviews','Contact','Human Review','About','FAQ','Privacy','Terms','Refunds','Security','Blog','Sign In','Register','Dashboard','History','Admin'].map((p) => `<span class="chip">${p}</span>`).join('')}
      </div>
      <div class="label" style="margin-top:5mm;">Tool workspaces (83)</div>
      <div class="small" style="margin-top:1.4mm;">Organise (13) · Convert (14) · Compress (5) · Edit (14) · Security (8) · OCR (7) · Quality & Comparison (12) · Utilities (10). 57 processed a real PDF end-to-end; 6 are labelled “Coming Soon”; 6 AI tools were opened and exercised on Document DNA / Privacy Radar.</div>
      <div class="label" style="margin-top:5mm;">Verifications that passed</div>
      <div class="bullet" style="margin-top:1.4mm;">Empty (0 B) upload blocked with a clear message.</div>
      <div class="bullet">51MB upload blocked: “exceeds the 50 MB limit”.</div>
      <div class="bullet">Merge requires 2+ files; Compare requires 2 PDFs.</div>
      <div class="bullet">Redaction removed email + phone and stripped metadata.</div>
      <div class="bullet">Contact form validates required fields and email format; button disables on submit.</div>
      <div class="bullet">Review form validates and confirms moderation; Admin route gates non-admins.</div>
      <div class="bullet">Back/forward history and deep links work; browser titles update per route.</div>
    </div>
    <div>
      <div class="label">Route screenshot — desktop home</div>
      <div class="shotframe" style="margin-top:2mm;"><img src="${img('axe-shots/axe_home_desktop.png')}" alt=""><div class="caption">Home at 1440px: consistent palette, clear hierarchy, one H1.</div></div>
      <div class="label" style="margin-top:4mm;">Local build verification</div>
      <div class="shotframe" style="margin-top:2mm;"><img src="${img('evidence/local-home.png')}" alt=""><div class="caption">Provided ZIP installed and run on port 3100 (HMR disabled); merge completed locally, confirming the code runs.</div></div>
    </div>
  </div>`,
}));

issues.forEach((issue, i) => {
  pages.push(issuePage(issue, 5 + i, total, shortTitle));
});

const groups = {
  'Layout & Responsive': ['UI-002', 'UI-003', 'UI-004', 'UI-010'],
  'Accessibility': ['UI-001', 'UI-007', 'UI-008', 'UI-009'],
  'Animation & Performance': ['UI-005', 'UI-006'],
};
pages.push(pageShell({
  title: shortTitle, pageNo: total, total,
  body: `
  <div class="kicker">Summary</div>
  <h1 style="margin-top:2mm;">Issue register — grouped by category</h1>
  <div class="rule"></div>
  ${summaryTable(issues, groups)}
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:5mm;margin-top:6mm;">
    <div class="banner">
      <div style="font:800 10pt 'Plus Jakarta Sans';">Recommended sequence</div>
      <div class="small" style="margin-top:1.6mm;">1) CTA colour token (UI-001) · 2) Footer CLS skeletons (UI-005) · 3) Mobile pricing table + hero card (UI-002/003) · 4) Contact width (UI-004) · 5) Footer touch targets and focus (UI-007/009) · 6) Intro timing (UI-006).</div>
    </div>
    <div class="card" style="padding:4mm;">
      <div class="label">Re-test criteria</div>
      <div class="small" style="margin-top:1.4mm;">All 69 route/viewport checks re-run; axe colour-contrast count = 0; CLS &lt; 0.10 on tools and pricing; no horizontal scroll at 320px; keyboard Tab reaches every control with a visible ring; Lighthouse accessibility ≥ 98.</div>
    </div>
  </div>
  <div style="position:absolute;bottom:0;left:0;right:0;text-align:center;" class="small muted">End of Report 01 · Functionality, buttons, forms and validation are covered in Report 02.</div>`,
}));

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${docTitle} — HAY PDF</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Plus+Jakarta+Sans:wght@600;700;800&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet">
<style>${css}</style></head><body>${pages.join('')}</body></html>`;

const out = 'D:/QA/hay-pdf (3)/qa/reports/HayPDF_Report_01_UI_Animation_Responsive.html';
fs.writeFileSync(out, html);
console.log('written', out, 'issues', issues.length, 'pages', pages.length);