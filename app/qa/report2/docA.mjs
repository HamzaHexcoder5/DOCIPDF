import fs from 'fs';
import { cover, issue, register, dataPanel, html, im, C } from './lib2.mjs';

const issues = [
  { id: 'A-01', sev: 'High', area: 'Home · Hero layout', screen: 'Desktop 1920 · Mobile 375', status: 'Open',
    title: 'Hero starts with a 197px empty band and misaligned columns',
    where: 'Home → hero headline and Quick Launch card.',
    when: 'Every desktop load; right card starts 100px higher than the headline.',
    expected: 'Columns share one top line with ≤48px whitespace.',
    actual: '197px empty band at 1920px (64px at 375px); headline starts at y=260, card at y=160.',
    shots: [{ file: 'ui/U1-hero-gap-1920.png', cap: 'Desktop 1920px — red band = 197px empty space.' }],
    metrics: [{ v: '197px', k: 'Desktop gap' }, { v: '64px', k: 'Mobile gap' }] },
  { id: 'A-02', sev: 'High', area: 'Home · Animation', screen: 'Desktop 1440/1920', status: 'Open',
    title: 'Orange sheen animation sweeps across the Studio card and its title',
    where: 'Home → “Intelligent Studio · Diagnosis, Rescue & Redaction”.',
    when: 'Continuous; an 80px bar travels x≈747→1183 across the card.',
    expected: 'Highlight confined to the card edge, never over the label.',
    actual: 'A hard orange bar crosses the title on every pass (two frames, 0.7s apart).',
    shots: [{ file: 'img/A2-stack.png', cap: 'Two frames 0.7s apart — bar crosses the title.' }],
    metrics: [{ v: '80px', k: 'Bar width' }, { v: '≈436px', k: 'Travel' }] },
  { id: 'A-03', sev: 'High', area: 'Tools · Hero', screen: 'Desktop 1320 · Tablet 768 · 1920', status: 'Open',
    title: 'Decorative shapes cross the All PDF Tools heading and paragraph',
    where: 'Tools → hero heading and “Search across 83 PDF…”.',
    when: 'Widths 768–1920px.',
    expected: 'Shapes stay behind and clear of copy.',
    actual: 'Three pale blobs cross the copy at 1320px (two at 1920); 375px is clean.',
    shots: [{ file: 'ui/U4-tools-blobs-1320.png', cap: 'Desktop 1320px — boxes mark overlapping shapes.' }],
    metrics: [{ v: '3 shapes', k: '@1320' }, { v: '2', k: '@1920' }] },
  { id: 'A-04', sev: 'High', area: 'Pricing · Currency block', screen: 'Desktop 1440 · Mobile 375', status: 'Open',
    title: 'Currency panel leaves 277px empty and collapses to one word per line on phones',
    where: 'Pricing → Checkout Currency card and billing band.',
    when: 'Desktop ≥1024 and mobile 375.',
    expected: 'Balanced card; stacked band on phones.',
    actual: 'Select ends 277px before the card edge; at 375px the band wraps “Live / transparent / conversion…”.',
    shots: [{ file: 'ui/U6-currency-bar-1440.png', cap: 'Desktop 1440px — 277px empty right.' }, { file: 'img/A5-mobile.png', cap: 'Mobile 375px — one-word column.' }],
    metrics: [{ v: '277px', k: 'Empty right' }, { v: '33px', k: 'Select height' }] },
  { id: 'A-05', sev: 'High', area: 'Pricing · Comparison table', screen: 'Desktop 1440 · Mobile 375', status: 'Open',
    title: 'Comparison table is 623px wide in a 375px screen; headers too light',
    where: 'Pricing → Plan Comparison table.',
    when: 'Viewports <624px; desktop header row review.',
    expected: 'Stacked cards, or scrollable table with bold sticky headers + “Show all”.',
    actual: 'Two columns off-screen at 375px; headers 12px/600 grey; all rows always expanded.',
    shots: [{ file: 'ui/U7-table-headers-1440.png', cap: 'Desktop — 12px/600 grey headers.' }, { file: 'img/A6-mobile.png', cap: 'Mobile 375px — 623px table, 2 columns hidden.' }],
    metrics: [{ v: '623px', k: 'Table width' }, { v: '341px', k: 'Wrap' }] },
  { id: 'A-06', sev: 'High', area: 'Contact · Responsive', screen: 'Mobile 320', status: 'Open',
    title: 'Contact page scrolls sideways at 320px because of the attachment field',
    where: 'Contact → Optional Reference Attachment.',
    when: 'Viewport 320px.',
    expected: 'No horizontal scroll.',
    actual: 'Page becomes 367px wide; header and fields slide off-screen.',
    shots: [{ file: 'ui/U11-contact-320.png', cap: 'Mobile 320px — 367px page, clipped content.' }],
    metrics: [{ v: '367px', k: 'Page width' }, { v: '326px', k: 'Input width' }] },
  { id: 'A-07', sev: 'High', area: 'Mobile navigation', screen: 'Mobile 375', status: 'Open',
    title: 'Mobile menu stays open after a link is tapped, hiding the new page',
    where: 'Header hamburger menu.',
    when: 'Tap any menu item (e.g. Pricing).',
    expected: 'Menu closes; destination page visible.',
    actual: 'URL changes but the overlay remains until X is tapped.',
    shots: [{ file: 'img/A8-mobile.png', cap: 'Mobile 375px — Pricing selected, menu still open.' }] },
  { id: 'A-08', sev: 'Medium', area: 'Home · Tool card', screen: 'Desktop 1440', status: 'Open',
    title: 'Document DNA card carries a 202px empty gap before its buttons',
    where: 'Home → “Document DNA – Intelligent Repair Passport”.',
    when: 'Desktop/tablet (32px at 375).',
    expected: 'Copy and actions 16–24px apart.',
    actual: '202px of dead space between paragraph and buttons.',
    shots: [{ file: 'img/A8-desktop.png', cap: 'Desktop 1440px — 202px gap.' }],
    metrics: [{ v: '202px', k: 'Gap @1440' }, { v: '32px', k: '@375' }] },
  { id: 'A-09', sev: 'Medium', area: 'Routing · Resilience', screen: 'Desktop 1440 · Mobile', status: 'Open',
    title: 'A failed route chunk replaces the whole app with a raw module error',
    where: 'Any lazy route whose JS chunk fails.',
    when: 'Chunk request blocked/flaky/stale deploy.',
    expected: 'In-shell retry card with navigation intact.',
    actual: 'Full-screen “Failed to fetch dynamically imported module”; header and footer vanish.',
    shots: [{ file: 'img/A9-chunk-error.png', cap: 'Chunk failure — full-screen dev error.' }] },
  { id: 'A-10', sev: 'Medium', area: 'Accessibility · Colour', screen: 'All pages', status: 'Open',
    title: 'Primary orange buttons fail WCAG AA contrast (3.12:1)',
    where: 'All orange CTAs (Get Started, Upload PDF, Run…).',
    when: 'Always; 68 axe nodes site-wide.',
    expected: '≥4.5:1 normal text.',
    actual: 'White on #FF5A0A = 3.12:1.',
    shots: [{ file: 'ui/A10-cta-contrast.png', cap: 'Home 1440px — red box on a 3.12:1 CTA.' }],
    metrics: [{ v: '3.12:1', k: 'Measured' }, { v: '68', k: 'axe nodes' }] },
];

const stats = [
  { n: String(issues.length), l: 'Verified issues' },
  { n: String(issues.filter((i) => i.sev === 'High').length), l: 'High severity' },
  { n: '23', l: 'Routes re-checked' },
  { n: '83', l: 'Tools opened' },
];

const coverHtml = cover({
  kicker: 'Report 01 · HAY PDF Professional QA Audit',
  title: 'UI, Mobile & Visual QA Report',
  sub: 'Every finding below was reproduced on the live site at the stated viewport, with a red-boxed screenshot and exact trigger conditions. Desktop, tablet and mobile are covered side by side.',
  stats,
  inside: [
    'Home hero spacing & column alignment (A-01)',
    'Studio card sheen animation (A-02)',
    'Tools hero shapes over copy (A-03)',
    'Pricing currency + comparison layout (A-04, A-05)',
    'Contact 320px overflow & mobile menu (A-06, A-07)',
    'DNA card gap, chunk failure, CTA contrast (A-08–A-10)',
  ],
  strip: [
    { file: 'img/A1-desktop.png', cap: '197px hero gap' },
    { file: 'img/A6-mobile.png', cap: '623px table @375' },
    { file: 'img/A3-desktop1320.png', cap: 'Shapes over copy' },
    { file: 'img/A2-frame0.png', cap: 'Sheen over text' },
  ],
  date: '30 November 2026', version: '2.0', target: 'hay-pdf.ai.studio', docNo: '01',
  priority: [
    { t: 'Hero spacing', d: '197px empty band · A-01' },
    { t: 'Pricing layout', d: 'Currency + 623px table · A-04/05' },
    { t: 'Mobile navigation', d: 'Menu never closes · A-07' },
  ],
});

const summary = `<section>
  <div class="kicker">Executive summary</div>
  <h1 style="margin-top:1.6mm;">Ten confirmed visual defects — mobile and layout first</h1>
  <div class="rule"></div>
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;">
    <div class="stat" style="background:${C.grape};color:#fff;border-radius:2.4mm;padding:2.6mm 3mm;"><div style="font:800 17pt 'Plus Jakarta Sans';">0</div><div class="tiny" style="letter-spacing:.14em;text-transform:uppercase;opacity:.8;">Critical</div></div>
    <div class="stat" style="background:${C.red};color:#fff;border-radius:2.4mm;padding:2.6mm 3mm;"><div style="font:800 17pt 'Plus Jakarta Sans';">7</div><div class="tiny" style="letter-spacing:.14em;text-transform:uppercase;opacity:.8;">High</div></div>
    <div class="stat" style="background:${C.amber};color:#fff;border-radius:2.4mm;padding:2.6mm 3mm;"><div style="font:800 17pt 'Plus Jakarta Sans';">3</div><div class="tiny" style="letter-spacing:.14em;text-transform:uppercase;opacity:.8;">Medium</div></div>
    <div class="stat" style="background:${C.teal};color:#fff;border-radius:2.4mm;padding:2.6mm 3mm;"><div style="font:800 17pt 'Plus Jakarta Sans';">0</div><div class="tiny" style="letter-spacing:.14em;text-transform:uppercase;opacity:.8;">Low</div></div>
  </div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8mm;margin-top:5mm;">
    <div style="padding-right:2mm;">
      <div class="kicker" style="color:${C.grape};">What we found</div>
      <div style="font-size:8.8pt;margin-top:1.6mm;">
        <div class="rowline"><span>The homepage hero wastes 197px above the fold and misaligns its columns</span><span class="verdict">A-01</span></div>
        <div class="rowline"><span>An orange sheen animation cuts through the Studio card title</span><span class="verdict">A-02</span></div>
        <div class="rowline"><span>Decorative shapes cross the All PDF Tools heading at 768–1920px</span><span class="verdict">A-03</span></div>
        <div class="rowline"><span>Pricing currency block: 277px dead space, one-word column at 375px</span><span class="verdict">A-04</span></div>
        <div class="rowline"><span>623px comparison table hides two columns at 375px; headers too light</span><span class="verdict">A-05</span></div>
        <div class="rowline"><span>Contact page is 367px wide at 320px; mobile menu never closes</span><span class="verdict">A-06/A-07</span></div>
      </div>
      <div class="kicker" style="color:${C.grape};margin-top:5mm;">Verified working</div>
      <div class="small" style="margin-top:1.4mm;">All 83 tools opened · 57 processed a real PDF · empty/51MB uploads blocked · redaction removed target text · 320px clean on every route except Contact · one H1 per page · no console errors in normal flows.</div>
    </div>
    <div>
      <div class="kicker" style="color:${C.grape};">Performance snapshot</div>
      <table style="margin-top:1.6mm;">
        <thead><tr><th>Metric</th><th>Home desktop</th><th>Pricing mobile</th></tr></thead>
        <tbody>
          <tr><td>Performance score</td><td>16</td><td>3</td></tr>
          <tr><td>LCP (lab)</td><td>19.5s</td><td>21.7s</td></tr>
          <tr><td>CLS</td><td>0.191</td><td>0.596</td></tr>
          <tr><td>TBT</td><td>6,400ms</td><td>5,090ms</td></tr>
          <tr><td>Unused JS</td><td>1.9MB</td><td>—</td></tr>
        </tbody>
      </table>
      <div class="tiny muted" style="margin-top:1.2mm;">Lighthouse 12 on a shared, network-limited QA machine — absolute times inflated; CLS reproduced independently (footer shift at t≈3s).</div>
      <div class="kicker" style="color:${C.grape};margin-top:4mm;">Opportunities (not defects)</div>
      <div class="small" style="margin-top:1.2mm;">Reviews: switch carousel to a 2-card grid with pagination, surface the 4.8/5 score beside the form. Pricing: collapse long table rows behind “Show all plans”.</div>
    </div>
  </div>
</section>`;

const method = `<section>
  <div class="kicker">Method & coverage</div>
  <h1 style="margin-top:1.6mm;">How each issue was proven</h1>
  <div class="rule"></div>
  <table>
    <thead><tr><th style="width:38mm">Tool</th><th>What it proved</th><th style="width:34mm">Coverage</th></tr></thead>
    <tbody>
      <tr><td><b>Playwright 1.65 → Edge 158</b></td><td>Viewport captures, element measurements, scroll states, red-box evidence at desktop/tablet/mobile.</td><td>23 routes × 3 viewports; 320px pass</td></tr>
      <tr><td><b>axe-core 4.10</b></td><td>Contrast, labels, heading order, scroll-region focusability.</td><td>21 routes × 2 viewports</td></tr>
      <tr><td><b>Lighthouse 12</b></td><td>Performance, CLS, TBT, unused JS.</td><td>Home desktop · Pricing mobile</td></tr>
      <tr><td><b>CDP traces</b></td><td>Layout-shift sources (footer at t≈3s), long tasks, chunk failure simulation.</td><td>5 key routes</td></tr>
      <tr><td><b>Manual token audit</b></td><td>Spacing scale, header weight, native controls, touch targets.</td><td>All pages</td></tr>
    </tbody>
  </table>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:5mm;margin-top:4mm;">
    <div class="panel"><div class="label">Viewports captured</div><div class="small">Desktop 1920×1080 &amp; 1440×900 · Tablet 768×1024 · Mobile 375×812 · Small mobile 320×640. Every screenshot in this report is labelled with its viewport.</div></div>
    <div class="panel"><div class="label">Scope note</div><div class="small">Authenticated dashboard and live payment completion require the account owner’s Google session; verified up to the account chooser and the guest checkout gate. All other areas were exercised directly.</div></div>
  </div>
  <div class="panel" style="background:${C.grape};border-color:${C.grape};"><div class="label" style="color:#E7B0DE;">Live build vs delivered source</div><div class="small" style="color:#fff;">The deployed site differs from the ZIP supplied (homepage headline, uploader without cloud buttons, pricing layout). Findings describe the live site; source is used only where the two match.</div></div>
</section>`;

const registerBlocks = [
  `<section><div class="kicker">Register</div><h1 style="margin-top:1.6mm;">UI issue register</h1><div class="rule"></div>${register(issues, { 'Layout & responsive': ['A-01', 'A-04', 'A-05', 'A-06', 'A-08'], 'Animation & visuals': ['A-02', 'A-03'], 'Navigation & resilience': ['A-07', 'A-09'], 'Accessibility': ['A-10'] })}</section>`,
];

const pages = [summary, method, ...issues.map(issue), ...registerBlocks];
const out = 'D:/QA/hay-pdf (3)/qa/reports2/HayPDF_QA_Report_01_UI_Mobile_Visual.html';
fs.mkdirSync('D:/QA/hay-pdf (3)/qa/reports2', { recursive: true });
fs.writeFileSync(out, html({ title: 'UI, Mobile & Visual QA Report — HAY PDF', pages, coverHtml, hdr: 'UI, Mobile & Visual QA' }));
console.log('written', out, 'issues', issues.length, 'blocks', pages.length);