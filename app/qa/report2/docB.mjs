import fs from 'fs';
import { cover, issue, register, dataPanel, html, im, C } from './lib2.mjs';

const issues = [
  {
    id: 'B-01', sev: 'High', area: 'Split · Validation', screen: 'Desktop 1440', status: 'Open',
    title: 'Split PDF reports success for invalid ranges — with an empty or malformed ZIP',
    where: '/?page=tool-workspace&tool=split-pdf → “Page Range (3 total pages)”.',
    when: 'Enter abc, 2-1, 0, 1; or leave it empty, then press Run.',
    expected: 'Inline error “Enter a valid range such as 1-2; 3-4” and no download.',
    actual: 'Every invalid input shows “Result Ready” and offers a ZIP. abc / 2-1 / 0 produce a 22-byte empty archive; 1; and 1-999 produce partial archives. The toast says “Split PDF completed.”',
    fix: 'Validate against page count before processing and refuse to finish if the archive has zero entries.',
    shots: [{ file: 'img/B01-strip.png', cap: '“abc” → Result Ready + empty ZIP (22 bytes).' }],
    metrics: [{ v: '22 B', k: 'abc ZIP' }, { v: '0', k: 'Files inside' }, { v: '6/6', k: 'Invalid inputs accepted' }],
  },
  {
    id: 'B-02', sev: 'High', area: 'Upload · Validation', screen: 'Desktop 1440', status: 'Open',
    title: 'A .txt file enters the queue and fails later with a raw pdf.js parser error',
    where: 'Any PDF tool (example: Rotate PDF pages) → “Choose Files”.',
    when: 'Select notes.txt, then press Run.',
    expected: 'Reject the file on selection: “This tool only accepts PDF files”.',
    actual: 'The .txt is listed as “Selected File(s) (1)”. Only Run surfaces “Failed to parse PDF document (line:2 col:0 offset=38): No PDF header found”. Size limits work; type limits do not.',
    fix: 'Check extension/MIME against accept before adding to the queue and map parser errors to friendly copy.',
    shots: [{ file: 'img/B02-strip.png', cap: 'Desktop 1440 — accepted file, then raw parser exception.' }],
  },
  {
    id: 'B-03', sev: 'High', area: 'Entitlements', screen: 'All tools · Desktop/Mobile', status: 'Open',
    title: 'The advertised “5 free credits” are never counted or enforced',
    where: 'Every tool workspace as a guest; homepage promise “5 free document credits”.',
    when: 'Set hay_pdf_guest_uses = 5 (or run repeatedly) and process again.',
    expected: 'Counter decrements per job and the 6th run blocks with sign-in / pricing.',
    actual: 'No counter or banner exists. With the stored value at 5, Run stays enabled and a merge completes; localStorage stays 5. Marketing and behaviour disagree.',
    fix: 'Wire entitlement to the workspace: increment on success, show “X of 5 left”, block at 0.',
    shots: [{ file: 'func/B3-guest-limit.png', cap: 'Guest uses = 5 → Run still enabled, no credit banner.' }],
    metrics: [{ v: '5→5', k: 'Stored uses' }, { v: '0', k: 'Banners' }],
  },
  {
    id: 'B-04', sev: 'High', area: 'Security · API authorization', screen: 'API', status: 'Open',
    title: 'Customer-request export endpoint is open in the live build (admin-only in the delivered source)',
    where: 'POST /api/customer-requests/export-xlsx',
    when: 'Send the request with no token; any visitor can call it.',
    expected: '403 “Administrator privileges required.” (the source already implements requireAdminAuth).',
    actual: 'Live returns 200 with a 17,241-byte XLSX. The deployed build predates the admin gate. Impact today is limited (the client supplies the rows) but it is an auth bypass and proves deploy drift.',
    fix: 'Deploy the current server build (or add requireAdminAuth) and add an auth test to CI.',
    panel: dataPanel('API evidence', [
      { k: 'Request', v: 'POST /api/customer-requests/export-xlsx · no auth' },
      { k: 'Response', v: '200 · 17,241 B · XLSX' },
      { k: 'Source gate', v: 'requireAdminAuth → 403' },
      { k: 'Also open', v: '/api/human-review/notify → 200 (B-11)' },
    ]),
    metrics: [{ v: '200', k: 'Expected 403' }],
  },
  {
    id: 'B-05', sev: 'Medium', area: 'Contact · Copy', screen: 'Desktop 1440', status: 'Open',
    title: 'Contact confirmation exposes internal integration configuration to the customer',
    where: '/?page=contact → confirmation under the Request ID.',
    when: 'Submit any valid requirement.',
    expected: '“Request received — our team will reply by email.”',
    actual: 'The customer sees “Configure MS_TENANT_ID, MS_CLIENT_ID… MS_DRIVE_ID” and “SMTP_HOST, SMTP_USER, SMTP_PASS are not configured”. It also tells them notifications are not wired.',
    fix: 'Show a generic confirmation; keep sync/email diagnostics in the admin console only.',
    shots: [{ file: 'annot/A10-contact-config.png', cap: 'Customer-facing confirmation reveals env-var names.' }],
  },
  {
    id: 'B-06', sev: 'Medium', area: 'Security · Metadata', screen: 'Desktop 1440', status: 'Open',
    title: '“Remove metadata” leaves the Producer field behind',
    where: '/?page=tool-workspace&tool=remove-metadata',
    when: 'Process any PDF and inspect the output with a metadata viewer.',
    expected: 'Title, author, creator, producer and keywords removed, as the result text claims.',
    actual: 'Title/author/creator are blank but Producer is “pdf-lib (https://github.com/Hopding/pdf-lib)” — a software fingerprint that contradicts the success message.',
    fix: 'Set Producer to an empty/custom value after save (or post-process the info dictionary) and verify in tests.',
    shots: [{ file: 'img/B06-metadata.png', cap: 'Result claims producer removed.' }],
    panel: dataPanel('Output metadata (pdf-lib)', [
      { k: 'Title', v: '(empty)' }, { k: 'Author', v: '(empty)' },
      { k: 'Creator', v: '(empty)' }, { k: 'Producer', v: 'pdf-lib (Hopding)' },
    ]),
  },
  {
    id: 'B-07', sev: 'Medium', area: 'Convert · Error copy', screen: 'Desktop 1440', status: 'Open',
    title: 'Word to PDF shows a JSZip internals error for non-DOCX files',
    where: '/?page=tool-workspace&tool=word-to-pdf',
    when: 'Upload a PDF (or any non-zip file) and press Run.',
    expected: '“This doesn’t look like a Word (.docx) file.”',
    actual: '“Can’t find end of central directory : is this a zip file ? If it is, see https://stuk.github.io/jszip/…” — library text with a documentation link.',
    fix: 'Pre-check the DOCX signature/extension and map JSZip/mammoth failures to customer copy.',
    shots: [{ file: 'img/B07-strip.png', cap: 'Desktop 1440 — raw JSZip message.' }],
  },
  {
    id: 'B-08', sev: 'Medium', area: 'Text to PDF · Validation', screen: 'Desktop 1440', status: 'Open',
    title: 'Text to PDF accepts an empty editor and produces a blank PDF',
    where: '/?page=tool-workspace&tool=text-to-pdf',
    when: 'Clear the textarea and press Run.',
    expected: 'Blocked with “Enter some text to convert”.',
    actual: '“Result Ready” with a blank one-page PDF and a success toast.',
    fix: 'Require non-whitespace input and disable Run until then.',
    shots: [{ file: 'func/B9-empty-text2.png', cap: 'Empty editor → Result Ready.' }],
  },
  {
    id: 'B-09', sev: 'Medium', area: 'Localisation', screen: 'Desktop & Mobile', status: 'Open',
    title: 'Language switching is absent; ?lang=ar is ignored and RTL never applies',
    where: 'Header/footer on every page; /?lang=ar&page=home',
    when: 'Add ?lang=ar or look for a language control.',
    expected: 'A selector for the 9 shipped locales, with dir="rtl" for Arabic.',
    actual: 'Only a currency selector exists. ?lang=ar stays English, html lang="en", dir is unset.',
    fix: 'Restore the language menu, persist locale, set lang/dir per locale.',
    shots: [{ file: 'annot/A13-arabic-ignored.png', cap: '?lang=ar ignored — English nav, dir=ltr.' }],
  },
  {
    id: 'B-10', sev: 'Medium', area: 'Feature parity', screen: 'Desktop 1440', status: 'Open',
    title: 'Cloud import (Drive / Dropbox / OneDrive) is missing from the live uploader',
    where: 'Every tool workspace upload panel.',
    when: 'Open any tool; compare with the delivered source.',
    expected: 'Four upload options (Device, Google Drive, Dropbox, OneDrive) as implemented in the ZIP.',
    actual: 'Live offers only “Choose File” and “Try Sample PDF”; /api/cloud/status falls back to the SPA. Server cloud routes exist in the package.',
    fix: 'Deploy the cloud-enabled build with OAuth keys, or remove dead routes and document the omission.',
    shots: [{ file: 'img/B10-workspace.png', cap: 'Live uploader — device + sample only.' }],
  },
  {
    id: 'B-11', sev: 'Medium', area: 'Security · API authorization', screen: 'API', status: 'Open',
    title: 'Human-review notification endpoint is callable without authentication',
    where: 'POST /api/human-review/notify',
    when: 'No token required; returns 200 with a status object.',
    expected: '403 for non-admin callers (source uses requireAdminAuth).',
    actual: '200 { “sent”: false, “detail”: “SMTP credentials not configured…” }. With SMTP configured this would allow unauthenticated email/status triggers.',
    fix: 'Add admin auth and rate limiting; keep diagnostics server-side.',
    panel: dataPanel('API evidence', [
      { k: 'Request', v: 'POST /api/human-review/notify · no auth' },
      { k: 'Response', v: '200 · sent:false' },
      { k: 'Source gate', v: 'requireAdminAuth' },
    ]),
  },
  {
    id: 'B-12', sev: 'Medium', area: 'Security · Headers', screen: 'All pages', status: 'Open',
    title: 'No security headers on the live deployment',
    where: 'https://hay-pdf.ai.studio/ (all responses)',
    when: 'Inspect response headers with curl / DevTools.',
    expected: 'CSP, HSTS, X-Frame-Options or frame-ancestors, Referrer-Policy, X-Content-Type-Options.',
    actual: 'None present; “x-powered-by: Express” is advertised. Clickjacking and MIME-sniffing protections rely on browser defaults.',
    fix: 'Add Helmet (or equivalent) with a tailored CSP, HSTS and frame-ancestors; disable x-powered-by.',
    panel: dataPanel('Headers observed', [
      { k: 'content-type', v: 'text/html' }, { k: 'x-powered-by', v: 'Express' },
      { k: 'CSP / HSTS', v: 'absent' }, { k: 'X-Frame / Referrer', v: 'absent' },
    ]),
  },
  {
    id: 'B-13', sev: 'Medium', area: 'SEO · Hostnames', screen: 'All pages', status: 'Open',
    title: 'Sitemap and robots.txt point to the old run.app host; that host still serves the site',
    where: '/sitemap.xml and /robots.txt',
    when: 'Open either file, or search the domain.',
    expected: 'Canonical URLs on https://hay-pdf.ai.studio.',
    actual: 'Every <loc> uses https://hay-pdf-119910269092.asia-southeast1.run.app; robots.txt advertises that sitemap. The old host returns 200, creating duplicate content.',
    fix: 'Generate absolute URLs from the public origin, update robots.txt, and redirect/retire the old host.',
    shots: [{ file: 'img/B13-sitemap.png', cap: 'Sitemap XML — all URLs on the legacy host.' }],
  },
  {
    id: 'B-14', sev: 'Low', area: 'Forms · Attachment', screen: 'Desktop 1440', status: 'Open',
    title: 'Contact attachment accepts any file type and never uploads it',
    where: '/?page=contact → “Optional Reference Attachment”.',
    when: 'Choose a .txt/.exe/large archive.',
    expected: 'Restrict to PDF/DOCX/XLSX/PNG/JPG with a size cap, or remove the picker.',
    actual: 'No accept filter or size limit; only the file name is submitted (attachmentName). The UI implies the file is attached.',
    fix: 'Either implement a real upload (type/size limits) or relabel the field as a reference name.',
    shots: [{ file: 'func/B6-attachment.png', cap: 'A .txt accepted as “reference attachment”.' }],
  },
  {
    id: 'B-15', sev: 'Low', area: 'Routing', screen: 'Desktop 1440', status: 'Open',
    title: 'Unknown page keys and paths silently render the homepage',
    where: '/?page=does-not-exist and /this-path-does-not-exist',
    when: 'Open either URL.',
    expected: '404 page or “Page not found” state.',
    actual: 'HTTP 200, homepage content, no notice (soft 404).',
    fix: 'Add a NotFound route and clean the URL; return proper status where possible.',
    shots: [{ file: 'func/B13-soft-404.png', cap: 'Unknown route → homepage, HTTP 200.' }],
  },
  {
    id: 'B-16', sev: 'Low', area: 'Routing', screen: 'Desktop 1440', status: 'Open',
    title: 'Invalid tool IDs open Merge PDF without telling the user',
    where: '/?page=tool-workspace&tool=does-not-exist',
    when: 'Open a shared link with a wrong tool id.',
    expected: 'Tool not found + link back to All PDF Tools.',
    actual: 'Merge PDF renders; the URL still claims the bogus tool.',
    fix: 'Render a not-found state or redirect to tools and clean the query.',
    shots: [{ file: 'func/B14-invalid-tool.png', cap: 'Bogus tool id → Merge PDF.' }],
  },
  {
    id: 'B-17', sev: 'Low', area: 'State management', screen: 'Desktop 1440', status: 'Open',
    title: 'Refreshing discards the uploaded files and the finished result with no warning',
    where: 'Any tool workspace after processing.',
    when: 'Reload the tab while a result is on screen.',
    expected: 'Persist the job, or warn before unload.',
    actual: 'File list and result disappear silently; nothing can be recovered.',
    fix: 'Store recent jobs in IndexedDB or add a beforeunload guard while work exists.',
    shots: [{ file: 'func/B15-before-refresh.png', cap: 'Before — Result Ready.' }, { file: 'func/B15-after-refresh.png', cap: 'After refresh — empty workspace.' }],
  },
  {
    id: 'B-18', sev: 'Low', area: 'SEO · Metadata', screen: 'All pages', status: 'Open',
    title: 'Seven public pages share the homepage title and description',
    where: 'About, FAQ, Privacy, Terms, Refunds, Security, Blog.',
    when: 'Navigate from the footer; read the tab title.',
    expected: 'Unique, descriptive titles per page.',
    actual: 'Every page keeps “HAY PDF – Every Document. Perfectly Prepared.” and the same meta description.',
    fix: 'Add metadata entries for every route and a test that asserts uniqueness.',
    panel: dataPanel('document.title observed', [
      { k: '/?page=about', v: 'HAY PDF – Every Document…' },
      { k: '/?page=faq', v: 'same' }, { k: '/?page=privacy', v: 'same' },
      { k: '/?page=terms', v: 'same' }, { k: '/?page=blog', v: 'same' },
    ]),
  },
  {
    id: 'B-19', sev: 'Low', area: 'Security · Info disclosure', screen: 'API', status: 'Open',
    title: 'Integration status endpoint publicly reveals which services are configured',
    where: 'GET /api/integrations/status',
    when: 'Call without authentication.',
    expected: 'Admin-only or reduced to a generic health flag.',
    actual: 'Returns excelConfigured:false, emailConfigured:false, geminiConfigured:true, workbook and worksheet names.',
    fix: 'Restrict to admins or return only “ok”.',
    panel: dataPanel('Response', [
      { k: 'excelConfigured', v: 'false' }, { k: 'emailConfigured', v: 'false' },
      { k: 'geminiConfigured', v: 'true' }, { k: 'workbookName', v: 'HAY_PDF_Customer_Requirements.xlsx' },
    ]),
  },
];

const stats = [
  { n: String(issues.length), l: 'Verified issues' },
  { n: String(issues.filter((i) => i.sev === 'High').length), l: 'High severity' },
  { n: '83', l: 'Tools tested' },
  { n: '57', l: 'Processed a real PDF' },
];

const coverHtml = cover({
  kicker: 'Report 02 · HAY PDF Professional QA Audit',
  title: 'Functionality, Forms & Security QA',
  sub: 'Uploads, ranges, conversions, entitlements, API authorization, headers and SEO — each finding reproduced on the live site with exact inputs and evidence.',
  stats,
  inside: [
    'Split ranges accept garbage and return empty ZIPs (B-01)',
    'Non-PDF upload reaches the parser (B-02)',
    'Guest credits never enforced (B-03)',
    'Admin-only export endpoint open on live (B-04)',
    'Metadata, language, cloud-import gaps (B-06 – B-10)',
    'Security headers, sitemap host, auth checks (B-11 – B-13)',
  ],
  strip: [
    { file: 'img/B01-strip.png', cap: 'Empty ZIP on “abc”' },
    { file: 'img/B02-strip.png', cap: 'Parser error from .txt' },
    { file: 'img/B07-strip.png', cap: 'JSZip internals error' },
    { file: 'img/B13-strip.png', cap: 'Legacy sitemap host' },
  ],
  date: '30 November 2026', version: '2.0', target: 'hay-pdf.ai.studio', docNo: '02',
  priority: [
    { t: 'Validate uploads & ranges', d: 'Type, range, empty input · B-01/02' },
    { t: 'Enforce credits & auth', d: 'Guest limit + admin endpoints · B-03/04' },
    { t: 'Harden headers & SEO', d: 'CSP/HSTS + canonical host · B-12/13' },
  ],
});

const summary = `<section>
  <div class="kicker">Executive summary</div>
  <h1 style="margin-top:1.6mm;">A strong PDF engine with weak guardrails</h1>
  <div class="rule"></div>
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;">
    <div class="stat" style="background:${C.grape};color:#fff;border-radius:2.4mm;padding:2.6mm 3mm;"><div style="font:800 17pt 'Plus Jakarta Sans';">0</div><div class="tiny" style="letter-spacing:.14em;text-transform:uppercase;opacity:.8;">Critical</div></div>
    <div class="stat" style="background:${C.red};color:#fff;border-radius:2.4mm;padding:2.6mm 3mm;"><div style="font:800 17pt 'Plus Jakarta Sans';">4</div><div class="tiny" style="letter-spacing:.14em;text-transform:uppercase;opacity:.8;">High</div></div>
    <div class="stat" style="background:${C.amber};color:#fff;border-radius:2.4mm;padding:2.6mm 3mm;"><div style="font:800 17pt 'Plus Jakarta Sans';">10</div><div class="tiny" style="letter-spacing:.14em;text-transform:uppercase;opacity:.8;">Medium</div></div>
    <div class="stat" style="background:${C.teal};color:#fff;border-radius:2.4mm;padding:2.6mm 3mm;"><div style="font:800 17pt 'Plus Jakarta Sans';">5</div><div class="tiny" style="letter-spacing:.14em;text-transform:uppercase;opacity:.8;">Low</div></div>
  </div>
  <div style="display:grid;grid-template-columns:1.1fr .9fr;gap:6mm;margin-top:5mm;">
    <div>
      <div class="kicker" style="color:${C.grape};">What we found</div>
      <div style="font-size:8.8pt;margin-top:1.6mm;">
        <div class="rowline"><span>Every invalid split range reports success (empty ZIP)</span><span class="verdict">B-01</span></div>
        <div class="rowline"><span>Any file type is queued; failures expose library errors</span><span class="verdict">B-02</span></div>
        <div class="rowline"><span>Guest credits are displayed as a promise but never enforced</span><span class="verdict">B-03</span></div>
        <div class="rowline"><span>Admin export/notify endpoints answer without auth on live</span><span class="verdict">B-04</span></div>
        <div class="rowline"><span>No CSP/HSTS/frame protection; sitemap on legacy host</span><span class="verdict">B-12/13</span></div>
      </div>
      <div class="kicker" style="color:${C.grape};margin-top:5mm;">Verified secure / working</div>
      <div class="small" style="margin-top:1.4mm;">
        Firestore denies unauthenticated reads on 9 collections (403). Checkout and verify endpoints return 401 without a verified account. CORS sends no wildcard ACAO. .env/source paths return the SPA shell, not files. Word→PDF, Excel→PDF, PDF→Excel, JPG ZIP, merge, compare, redaction, DNA Passport and metadata stripping all produced valid outputs.
      </div>
    </div>
    <div>
      <div class="kicker" style="color:${C.grape};">Security posture</div>
      <table style="margin-top:1.6mm;">
        <thead><tr><th>Check</th><th>Result</th></tr></thead>
        <tbody>
          <tr><td>Firestore unauth read</td><td><span class="chip ok" style="background:#1F7A4D;">DENIED</span></td></tr>
          <tr><td>/api/payments/verify</td><td><span class="chip ok" style="background:#1F7A4D;">401</span></td></tr>
          <tr><td>Create checkout</td><td><span class="chip ok" style="background:#1F7A4D;">401</span></td></tr>
          <tr><td>Export XLSX</td><td><span class="chip" style="background:${C.red};">200 OPEN</span></td></tr>
          <tr><td>Notify endpoint</td><td><span class="chip" style="background:${C.red};">200 OPEN</span></td></tr>
          <tr><td>CSP / HSTS / XFO</td><td><span class="chip" style="background:${C.red};">MISSING</span></td></tr>
        </tbody>
      </table>
      
    </div>
  </div>
</section>`;

const method = `<section>
  <div class="kicker">Method & coverage</div>
  <h1 style="margin-top:1.6mm;">What was executed, and how</h1>
  <div class="rule"></div>
  <table>
    <thead><tr><th style="width:38mm">Channel</th><th>Exercised</th><th style="width:34mm">Result</th></tr></thead>
    <tbody>
      <tr><td><b>Playwright → Edge 158</b></td><td>83 workspaces, uploads, Run, downloads, auth popup, checkout.</td><td>57 processed · 6 coming soon · 6 AI</td></tr>
      <tr><td><b>Real fixtures</b></td><td>3-page PII PDF, clean PDF, corrupt, 0 B, 51 MB, DOCX, XLSX, PNG.</td><td>Outputs re-opened & inspected</td></tr>
      <tr><td><b>curl probes</b></td><td>Auth on APIs, CORS, headers, sitemap, sensitive paths, Firestore REST.</td><td>14 checks</td></tr>
      <tr><td><b>Firestore REST</b></td><td>Unauthenticated reads of 9 collections.</td><td>403 everywhere</td></tr>
      <tr><td><b>Static review</b></td><td>server.ts guards vs live responses; firestore.rules.</td><td>Deploy drift found</td></tr>
    </tbody>
  </table>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:5mm;margin-top:4mm;">
    <div class="panel"><div class="label">Test records</div><div class="small">One contact request and one review labelled “QA AUDIT TEST”. Payment was verified only up to the guest checkout gate; no live charge was made.</div></div>
    <div class="panel"><div class="label">Known limits</div><div class="small">Password-protected PDFs and the signed-in dashboard need owner credentials; both are marked untested, not passed. No load test was run.</div></div>
  </div>
  <div class="panel" style="background:${C.grape};border-color:${C.grape};"><div class="label" style="color:#E7B0DE;">Why live and source disagree</div><div class="small" style="color:#fff;">The deployed bundle predates the supplied server guards (export/notify auth) and drops features the ZIP implements (language switcher, cloud import). Each mismatch is logged as an issue rather than assumed fixed.</div></div>
</section>`;

const reg1 = `<section><div class="kicker">Register · part 1</div><h1 style="margin-top:1.6mm;">High and medium issues</h1><div class="rule"></div>${register(issues, { 'Upload & processing': ['B-01', 'B-02', 'B-07', 'B-08'], 'Entitlements & security': ['B-03', 'B-04', 'B-06', 'B-11', 'B-12'], 'Content & parity': ['B-05', 'B-09', 'B-10', 'B-13'] })}</section>`;
const reg2 = `<section><div class="kicker">Register · part 2</div><h1 style="margin-top:1.6mm;">Low severity and metadata</h1><div class="rule"></div>${register(issues, { 'Forms & navigation': ['B-14', 'B-15', 'B-16', 'B-17'], 'SEO & disclosure': ['B-18', 'B-19'] })}
  <div style="margin-top:5mm;display:grid;grid-template-columns:1fr 1fr;gap:4mm;">
    <div class="panel"><div class="label">Re-test checklist</div><div class="small">All range inputs blocked · no non-PDF enters a queue · credit counter decrements and blocks · export/notify return 403 without admin · security headers present · sitemap on public host · unique titles on 7 routes.</div></div>
    <div class="panel"><div class="label">Deploy note</div><div class="small">Several findings disappear by deploying the provided server (admin guards) and the current client (language + cloud import). Recommend release tagging so live and source never drift again.</div></div>
  </div>
  <div style="margin-top:4mm;" class="kicker">Verified outputs</div>
  <table style="margin-top:1.4mm;">
    <thead><tr><th>Workflow</th><th>Result</th><th>Workflow</th><th>Result</th></tr></thead>
    <tbody>
      <tr><td>Merge (2 files)</td><td>6-page PDF, correct order</td><td>Split (valid 1-2)</td><td>ZIP with pages</td></tr>
      <tr><td>Redaction</td><td>Email + phone gone, metadata stripped</td><td>Word→PDF (DOCX)</td><td>1-page PDF</td></tr>
      <tr><td>Excel→PDF (XLSX)</td><td>1-page PDF</td><td>PDF→Excel</td><td>3 sheets with text rows</td></tr>
      <tr><td>PDF→JPG</td><td>ZIP with 3 images</td><td>Compare (same file)</td><td>0% diff</td></tr>
      <tr><td>DNA Passport</td><td>1-page PDF downloaded</td><td>Privacy Radar (clean)</td><td>No findings</td></tr>
      <tr><td>Empty upload</td><td>Blocked (0 bytes)</td><td>51 MB upload</td><td>Blocked (50 MB limit)</td></tr>
    </tbody>
  </table>
</section>`;

const pages = [summary, method, ...issues.map(issue), reg1, reg2];
const out = 'D:/QA/hay-pdf (3)/qa/reports2/HayPDF_QA_Report_02_Functionality_Security.html';
fs.writeFileSync(out, html({ title: 'Functionality, Forms & Security QA — HAY PDF', pages, coverHtml, hdr: 'Functionality & Security QA' }));
console.log('written', out, 'issues', issues.length);