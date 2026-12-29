import fs from 'fs';
import { cover, issue, register, dataPanel, html, im, C } from './lib2.mjs';

const issues = [
  { id: 'B-01', sev: 'High', area: 'Split · Range input', screen: 'Desktop 1440', status: 'Open',
    title: 'Split reports success for invalid ranges and returns empty or partial ZIPs',
    where: '/?page=tool-workspace&tool=split-pdf → “Page Range”.',
    when: 'Enter abc, 1-, 1--2, 0, -1, 1,2 or leave it blank; press Run.',
    expected: 'Inline range error, no download.',
    actual: 'All 6 invalid inputs show Result Ready. abc/1-/1--2 → 22-byte empty ZIP; -1/0/1,2 silently change which pages are exported.',
    shots: [{ file: 'img/B01-strip.png', cap: '“abc” → Result Ready + 22-byte ZIP.' }],
    metrics: [{ v: '6/6', k: 'Invalid accepted' }, { v: '22 B', k: 'Empty ZIP' }] },
  { id: 'B-02', sev: 'High', area: 'Upload · Type check', screen: 'Desktop 1440', status: 'Open',
    title: 'A .txt file enters the queue and fails later with a raw pdf.js parser error',
    where: 'Any PDF tool → “Choose File”.',
    when: 'Select notes.txt, then Run.',
    expected: 'Reject on selection: “Only PDF files supported”.',
    actual: 'File is listed as Selected File(s); Run exposes “Failed to parse PDF document … No PDF header found”.',
    shots: [{ file: 'img/B02-strip.png', cap: 'Desktop — .txt accepted, raw parser exception.' }] },
  { id: 'B-03', sev: 'High', area: 'Entitlements', screen: 'All tools', status: 'Open',
    title: 'The advertised “5 free credits” are never counted or enforced',
    where: 'Guest tool workspaces; homepage promise.',
    when: 'Set hay_pdf_guest_uses = 5 and process again.',
    expected: 'Counter decrements; 6th run blocks with sign-in/pricing.',
    actual: 'No counter or banner; Run stays enabled and merges succeed; localStorage stays 5.',
    shots: [{ file: 'func/B3-guest-limit.png', cap: 'Guest uses = 5 → Run still enabled.' }] },
  { id: 'B-04', sev: 'High', area: 'Security · API auth', screen: 'API', status: 'Open',
    title: 'Customer export endpoint answers without authentication on live',
    where: 'POST /api/customer-requests/export-xlsx',
    when: 'Call with no token.',
    expected: '403 (source implements requireAdminAuth).',
    actual: '200 with a 17,241-byte XLSX; the deployed build predates the admin gate.',
    panel: dataPanel('API evidence', [
      { k: 'Request', v: 'POST · no auth' }, { k: 'Response', v: '200 · 17,241 B · XLSX' },
      { k: 'Source gate', v: 'requireAdminAuth → 403' }]),
    metrics: [{ v: '200', k: 'Expected 403' }] },
  { id: 'B-05', sev: 'High', area: 'Contact · Validation', screen: 'Desktop 1440', status: 'Open',
    title: 'Whitespace-only name passes the form, stores an empty record and shows no result',
    where: '/?page=contact → Your Name.',
    when: 'Type three spaces in Name, fill the rest, submit.',
    expected: 'Trim and block: “Please enter your name”.',
    actual: 'Firestore stores customerName ""; the API rejects it but the UI shows no confirmation, alert or toast — the form just sits there.',
    shots: [{ file: 'ev/contact-whitespace.png', cap: 'After submit: no confirmation, no error.' }] },
  { id: 'B-06', sev: 'High', area: 'Human Review · Submit', screen: 'Desktop 1440', status: 'Open',
    title: 'Human Review order submit does nothing for guests — no sign-in prompt, no message',
    where: '/?page=human-review → Confirm & Submit Human Review Order.',
    when: 'Fill instructions, tick the charge consent, click submit while signed out.',
    expected: 'Prompt Google sign-in or show “Sign in to place the order”.',
    actual: 'Click is accepted but nothing happens: no popup, toast, alert or navigation.',
    shots: [{ file: 'ev/human-review-guest.png', cap: 'Guest submit: silent, stays on the form.' }] },
  { id: 'B-07', sev: 'Medium', area: 'Contact · Copy', screen: 'Desktop 1440', status: 'Open',
    title: 'Contact confirmation exposes internal integration configuration',
    where: '/?page=contact → confirmation panel.',
    when: 'Submit any valid request.',
    expected: 'Generic “Request received” message.',
    actual: 'Shows MS_TENANT_ID/MS_CLIENT_ID… and SMTP_HOST/SMTP_USER/SMTP_PASS configuration state to the customer.',
    shots: [{ file: 'annot/A10-contact-config.png', cap: 'Customer sees env-var diagnostics.' }] },
  { id: 'B-08', sev: 'Medium', area: 'Metadata', screen: 'Desktop 1440', status: 'Open',
    title: '“Remove metadata” leaves the Producer field behind',
    where: '/?page=tool-workspace&tool=remove-metadata',
    when: 'Process a PDF and inspect the output.',
    expected: 'All metadata removed, as the result claims.',
    actual: 'Producer remains “pdf-lib (https://github.com/Hopding/pdf-lib)”.',
    shots: [{ file: 'img/B06-metadata.png', cap: 'Success message claims producer removed.' }],
    panel: dataPanel('Output metadata', [{ k: 'Title / Author', v: 'empty' }, { k: 'Producer', v: 'pdf-lib (Hopding)' }]) },
  { id: 'B-09', sev: 'Medium', area: 'Convert · Error copy', screen: 'Desktop 1440', status: 'Open',
    title: 'Word to PDF shows a JSZip internals error for non-DOCX files',
    where: '/?page=tool-workspace&tool=word-to-pdf',
    when: 'Upload a PDF and press Run.',
    expected: '“This doesn’t look like a .docx file.”',
    actual: '“Can’t find end of central directory : is this a zip file ? … stuk.github.io/jszip”.',
    shots: [{ file: 'img/B07-strip.png', cap: 'Raw library text with a GitHub link.' }] },
  { id: 'B-10', sev: 'Medium', area: 'Text to PDF', screen: 'Desktop 1440', status: 'Open',
    title: 'Text to PDF accepts an empty editor and outputs a blank PDF',
    where: '/?page=tool-workspace&tool=text-to-pdf',
    when: 'Clear the textarea, press Run.',
    expected: '“Enter some text to convert”.',
    actual: 'Result Ready with a blank page and success toast.',
    shots: [{ file: 'func/B9-empty-text2.png', cap: 'Empty editor → Result Ready.' }] },
  { id: 'B-11', sev: 'Medium', area: 'Extract · Range input', screen: 'Desktop 1440', status: 'Open',
    title: 'Extract pages accepts “-1” but rejects “1;2” — inconsistent range parser',
    where: '/?page=tool-workspace&tool=extract-pages',
    when: 'Try -1, 1- and 1;2 with a 3-page PDF.',
    expected: 'One validation rule for every tool: invalid → clear error; valid → output.',
    actual: '“-1” exports page 1; “1-” and “1;2” show “Select at least one valid page”. Same syntax behaves differently across split/extract.',
    shots: [{ file: 'ev/extract-negative.png', cap: '“-1” accepted.' }] },
  { id: 'B-12', sev: 'Medium', area: 'Crop · Number input', screen: 'Desktop 1440', status: 'Open',
    title: 'Crop margin accepts -5, 0 and 999 and silently ignores them',
    where: '/?page=tool-workspace&tool=crop-pages',
    when: 'Type -5, 0 or 999 in Crop Margin (UI min 5, max 120) and run.',
    expected: 'Clamp to 5–120 or show a validation message.',
    actual: 'Values persist in the field, the run succeeds, and the output page box is unchanged (612×792) — a no-op presented as success.',
    shots: [{ file: 'ev/crop-999.png', cap: '999pt accepted.' }],
    metrics: [{ v: '612×792', k: 'Output unchanged' }] },
  { id: 'B-13', sev: 'Medium', area: 'Localisation', screen: 'Desktop & Mobile', status: 'Open',
    title: 'Language switching is absent; ?lang=ar is ignored and RTL never applies',
    where: 'Header/footer; /?lang=ar',
    when: 'Add ?lang=ar or look for a selector.',
    expected: 'Selector for 9 locales with dir="rtl" for Arabic.',
    actual: 'Only currency exists; page stays English, dir unset.',
    shots: [{ file: 'annot/A13-arabic-ignored.png', cap: '?lang=ar ignored.' }] },
  { id: 'B-14', sev: 'Medium', area: 'Feature parity', screen: 'Desktop 1440', status: 'Open',
    title: 'Cloud import (Drive/Dropbox/OneDrive) is missing from the live uploader',
    where: 'Every tool upload panel.',
    when: 'Compare live uploader with the delivered source.',
    expected: 'Device + Drive + Dropbox + OneDrive.',
    actual: 'Only “Choose File” and “Try Sample PDF”; /api/cloud/status returns the SPA shell.',
    shots: [{ file: 'img/B10-workspace.png', cap: 'Live uploader — device + sample only.' }] },
  { id: 'B-15', sev: 'Medium', area: 'Security · API auth', screen: 'API', status: 'Open',
    title: 'Human-review notification endpoint is callable without authentication',
    where: 'POST /api/human-review/notify',
    when: 'No token required.',
    expected: '403 for non-admins (source gate).',
    actual: '200 { sent:false, detail:“SMTP credentials not configured…” } — with SMTP configured this would allow unauthenticated triggers.',
    panel: dataPanel('API evidence', [{ k: 'Request', v: 'POST · no auth' }, { k: 'Response', v: '200 · sent:false' }, { k: 'Source gate', v: 'requireAdminAuth' }]) },
  { id: 'B-16', sev: 'Medium', area: 'Security · Headers', screen: 'All pages', status: 'Open',
    title: 'No security headers on the live deployment',
    where: 'All responses at hay-pdf.ai.studio.',
    when: 'Inspect response headers.',
    expected: 'CSP, HSTS, frame-ancestors, Referrer-Policy, nosniff.',
    actual: 'All absent; x-powered-by: Express is present.',
    panel: dataPanel('Headers', [{ k: 'x-powered-by', v: 'Express' }, { k: 'CSP / HSTS', v: 'absent' }, { k: 'X-Frame / Referrer', v: 'absent' }]) },
  { id: 'B-17', sev: 'Medium', area: 'SEO · Hosts', screen: 'All pages', status: 'Open',
    title: 'Sitemap and robots.txt point to the old run.app host',
    where: '/sitemap.xml · /robots.txt',
    when: 'Open either file.',
    expected: 'URLs on hay-pdf.ai.studio.',
    actual: 'Every <loc> uses hay-pdf-119910269092.asia-southeast1.run.app, which still serves the site (duplicate content).',
    shots: [{ file: 'img/B13-sitemap.png', cap: 'All URLs on the legacy host.' }] },
  { id: 'B-18', sev: 'Low', area: 'Forms · Attachment', screen: 'Desktop 1440', status: 'Open',
    title: 'Contact attachment accepts any type and never uploads the file',
    where: '/?page=contact → Optional Reference Attachment.',
    when: 'Pick a .txt/.exe/archive.',
    expected: 'Type/size limits or no picker.',
    actual: 'No accept filter; only the filename is submitted.',
    shots: [{ file: 'func/B6-attachment.png', cap: '.txt accepted as “reference”.' }] },
  { id: 'B-19', sev: 'Low', area: 'Contact · Email', screen: 'Desktop 1440', status: 'Open',
    title: 'Contact accepts “a@b” as a valid email address',
    where: '/?page=contact → Email Address.',
    when: 'Enter a@b with the rest valid and submit.',
    expected: 'Require a dot/TLD or server-side format check.',
    actual: 'Native validation passes, Firestore stores a@b, and the confirmation appears.',
    shots: [{ file: 'ev/contact-email-at-b.png', cap: '“a@b” confirmed as valid.' }] },
  { id: 'B-20', sev: 'Low', area: 'Edit PDF · Queue', screen: 'Desktop 1440', status: 'Open',
    title: 'An empty text action can be queued and exported',
    where: '/?page=tool-workspace&tool=add-text',
    when: 'Leave the text field empty, click “Queue Add text”, then Run.',
    expected: 'Block empty text with a field error.',
    actual: 'Queue accepts the empty action and the export succeeds with a blank edit (1 action queued).',
    panel: dataPanel('Observed', [{ k: 'Queued actions', v: '1 (empty text)' }, { k: 'Run result', v: 'Result Ready' }]) },
  { id: 'B-21', sev: 'Low', area: 'Routing', screen: 'Desktop 1440', status: 'Open',
    title: 'Unknown pages and paths render the homepage with HTTP 200',
    where: '/?page=does-not-exist · /this-path-does-not-exist',
    when: 'Open either URL.',
    expected: '404 or “Page not found”.',
    actual: 'Homepage content, status 200, no notice.',
    shots: [{ file: 'func/B13-soft-404.png', cap: 'Soft 404.' }] },
  { id: 'B-22', sev: 'Low', area: 'Routing', screen: 'Desktop 1440', status: 'Open',
    title: 'Invalid tool IDs silently open Merge PDF',
    where: '/?page=tool-workspace&tool=does-not-exist',
    when: 'Open a broken tool link.',
    expected: 'Tool not found + link to All PDF Tools.',
    actual: 'Merge PDF opens; the URL still claims the bogus tool.',
    shots: [{ file: 'func/B14-invalid-tool.png', cap: 'Bogus id → Merge PDF.' }] },
  { id: 'B-23', sev: 'Low', area: 'State', screen: 'Desktop 1440', status: 'Open',
    title: 'Refresh discards files and results with no warning',
    where: 'Any tool after processing.',
    when: 'Reload the tab.',
    expected: 'Persist or warn.',
    actual: 'Workspace resets silently.',
    shots: [{ file: 'func/B15-before-refresh.png', cap: 'Before refresh' }, { file: 'func/B15-after-refresh.png', cap: 'After refresh' }] },
  { id: 'B-24', sev: 'Low', area: 'SEO · Metadata', screen: 'All pages', status: 'Open',
    title: 'Seven public pages share the homepage title and description',
    where: 'About, FAQ, Privacy, Terms, Refunds, Security, Blog.',
    when: 'Read the tab title after footer navigation.',
    expected: 'Unique titles/descriptions.',
    actual: 'All keep “HAY PDF – Every Document. Perfectly Prepared.”',
    panel: dataPanel('document.title', [{ k: '/about /faq /privacy', v: 'same' }, { k: '/terms /refunds /blog', v: 'same' }]) },
  { id: 'B-25', sev: 'Low', area: 'Security · Disclosure', screen: 'API', status: 'Open',
    title: 'Integration status endpoint reveals which services are configured',
    where: 'GET /api/integrations/status',
    when: 'Call without auth.',
    expected: 'Admin-only or “ok”.',
    actual: 'Returns excelConfigured:false, emailConfigured:false, geminiConfigured:true and workbook names.',
    panel: dataPanel('Response', [{ k: 'excelConfigured', v: 'false' }, { k: 'emailConfigured', v: 'false' }, { k: 'geminiConfigured', v: 'true' }]) },
];

const stats = [
  { n: '25', l: 'Verified issues' },
  { n: '6', l: 'High severity' },
  { n: '83', l: 'Tools tested' },
  { n: '57', l: 'Processed a real PDF' },
];

const coverHtml = cover({
  kicker: 'Report 02 · HAY PDF Professional QA Audit',
  title: 'Functionality, Forms & Security QA',
  sub: 'Uploads, ranges, inputs, dropdowns, forms, entitlements, API authorization and SEO — each finding reproduced with exact inputs and screenshots.',
  stats,
  inside: [
    'Split/Extract range inputs accept invalid values (B-01, B-11)',
    'Non-PDF uploads reach the parser (B-02)',
    'Guest credits never enforced (B-03)',
    'Whitespace contact + silent Human Review submit (B-05, B-06)',
    'Admin-only APIs open on live (B-04, B-15)',
    'Headers, sitemap, metadata, language gaps (B-08 – B-17)',
  ],
  strip: [
    { file: 'img/B01-strip.png', cap: 'Empty ZIP on “abc”' },
    { file: 'ev/contact-whitespace.png', cap: 'Silent contact submit' },
    { file: 'ev/human-review-guest.png', cap: 'Silent HR submit' },
    { file: 'img/B13-strip.png', cap: 'Legacy sitemap host' },
  ],
  date: '30 November 2026', version: '3.0', target: 'hay-pdf.ai.studio', docNo: '02',
  priority: [
    { t: 'Range & type guards', d: 'Split/Extract/Crop + uploads' },
    { t: 'Silent submissions', d: 'Contact + Human Review' },
    { t: 'Auth & headers', d: 'Export/Notify + CSP/HSTS' },
  ],
});

const summary = `<section>
  <div class="kicker">Executive summary</div>
  <h1 style="margin-top:1.6mm;">A strong PDF engine with weak guardrails</h1>
  <div class="rule"></div>
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;">
    <div class="stat" style="background:${C.grape};color:#fff;border-radius:2.4mm;padding:2.6mm 3mm;"><div style="font:800 17pt 'Plus Jakarta Sans';">0</div><div class="tiny" style="letter-spacing:.14em;text-transform:uppercase;opacity:.8;">Critical</div></div>
    <div class="stat" style="background:${C.red};color:#fff;border-radius:2.4mm;padding:2.6mm 3mm;"><div style="font:800 17pt 'Plus Jakarta Sans';">6</div><div class="tiny" style="letter-spacing:.14em;text-transform:uppercase;opacity:.8;">High</div></div>
    <div class="stat" style="background:${C.amber};color:#fff;border-radius:2.4mm;padding:2.6mm 3mm;"><div style="font:800 17pt 'Plus Jakarta Sans';">11</div><div class="tiny" style="letter-spacing:.14em;text-transform:uppercase;opacity:.8;">Medium</div></div>
    <div class="stat" style="background:${C.teal};color:#fff;border-radius:2.4mm;padding:2.6mm 3mm;"><div style="font:800 17pt 'Plus Jakarta Sans';">8</div><div class="tiny" style="letter-spacing:.14em;text-transform:uppercase;opacity:.8;">Low</div></div>
  </div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:8mm;margin-top:5mm;">
    <div style="padding-right:2mm;">
      <div class="kicker" style="color:${C.grape};">What we found</div>
      <div style="font-size:8.8pt;margin-top:1.6mm;">
        <div class="rowline"><span>Invalid split/extract ranges “succeed” (empty ZIP, negative accepted)</span><span class="verdict">B-01/B-11</span></div>
        <div class="rowline"><span>Any file type queued; parser errors exposed raw</span><span class="verdict">B-02</span></div>
        <div class="rowline"><span>Guest credit promise not wired</span><span class="verdict">B-03</span></div>
        <div class="rowline"><span>Whitespace contact and Human Review submit silently</span><span class="verdict">B-05/B-06</span></div>
        <div class="rowline"><span>Admin export/notify open; no CSP/HSTS</span><span class="verdict">B-04/B-15/16</span></div>
      </div>
      <div class="kicker" style="color:${C.grape};margin-top:5mm;">Verified working</div>
      <div class="small" style="margin-top:1.4mm;">Valid split (1-2;3-3), extract (1,3), merge ×6, redaction, DOCX→PDF, XLSX→PDF, PDF→Excel, JPG ZIP, DNA Passport, metadata strip, delete-all guard, review rating 1–5 + sort, contact dropdowns (8/87/4 options), 15 currencies, checkout guest gate; Firestore unauth reads 403 on 9 collections; checkout/verify 401; CORS clean.</div>
    </div>
    <div>
      <div class="kicker" style="color:${C.grape};">Security posture</div>
      <table style="margin-top:1.6mm;">
        <thead><tr><th>Check</th><th>Result</th></tr></thead>
        <tbody>
          <tr><td>Firestore unauth read</td><td><span class="chip" style="background:#1F7A4D;">DENIED</span></td></tr>
          <tr><td>/api/payments/verify</td><td><span class="chip" style="background:#1F7A4D;">401</span></td></tr>
          <tr><td>Create checkout</td><td><span class="chip" style="background:#1F7A4D;">401</span></td></tr>
          <tr><td>Export XLSX</td><td><span class="chip" style="background:${C.red};">200 OPEN</span></td></tr>
          <tr><td>Notify endpoint</td><td><span class="chip" style="background:${C.red};">200 OPEN</span></td></tr>
          <tr><td>CSP / HSTS / XFO</td><td><span class="chip" style="background:${C.red};">MISSING</span></td></tr>
        </tbody>
      </table>
      <div class="kicker" style="color:${C.grape};margin-top:4mm;">Input coverage</div>
      <div class="small" style="margin-top:1.2mm;">36 fields and controls exercised: required/format/length checks, 32 range combinations, 6 dropdown lists, 25 API probes. Full matrix on the next page range.</div>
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
      <tr><td><b>Playwright → Edge 158</b></td><td>83 workspaces, uploads, Run, range/field fuzzing, downloads, forms, auth popup, checkout.</td><td>57 processed · 6 coming soon</td></tr>
      <tr><td><b>Fixtures</b></td><td>3-page PII PDF, clean, corrupt, 0 B, 51 MB, DOCX, XLSX, PNG.</td><td>Outputs re-opened & inspected</td></tr>
      <tr><td><b>Range matrix</b></td><td>Split 11 cases, extract 7, crop bounds, compress slider, edit bounds.</td><td>32 combinations</td></tr>
      <tr><td><b>Form matrix</b></td><td>Contact 9 fields, reviews 5 + rating + sort, human review 3, pricing 2 selectors.</td><td>36 controls</td></tr>
      <tr><td><b>curl / REST</b></td><td>Auth, CORS, headers, sitemap, Firestore, endpoint probes.</td><td>25 probes</td></tr>
    </tbody>
  </table>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:5mm;margin-top:4mm;">
    <div class="panel"><div class="label">Test records</div><div class="small">Contact/review records labelled “QA AUDIT TEST”. Payment verified to the guest gate only; no charge.</div></div>
    <div class="panel"><div class="label">Known limits</div><div class="small">Signed-in dashboard and password-protected PDFs need owner credentials; marked untested, not passed.</div></div>
  </div>
  <div class="panel" style="background:${C.grape};border-color:${C.grape};"><div class="label" style="color:#E7B0DE;">Live vs source</div><div class="small" style="color:#fff;">The deployed bundle predates server guards (export/notify) and omits language + cloud import. Each mismatch is logged, not assumed fixed.</div></div>
</section>`;

const matrix1 = `<section>
  <div class="kicker">Forms, inputs & dropdowns</div>
  <h1 style="margin-top:1.6mm;">Field-by-field validation matrix (1/2)</h1>
  <div class="rule"></div>
  <table>
    <thead><tr><th style="width:38mm">Form / field</th><th>Rule tested</th><th style="width:20mm">Result</th></tr></thead>
    <tbody>

      <tr><td>Contact · Name</td><td>required · maxlength 120 · whitespace-only</td><td><span class="chip" style="background:${C.red};">FAIL (B-05)</span></td></tr>
      <tr><td>Contact · Email</td><td>required · format · a@b accepted</td><td><span class="chip" style="background:${C.amber};">WEAK (B-19)</span></td></tr>
      <tr><td>Contact · Country</td><td>required · unicode</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Contact · Category / Priority</td><td>8 options / 4 options; payload sent</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Contact · Related tool</td><td>87 options incl. specials; payload</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Contact · Subject / Requirement</td><td>required · min 2 / min 5 · max 200/4000</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Contact · Attachment</td><td>type / size</td><td><span class="chip" style="background:${C.red};">FAIL (B-18)</span></td></tr>
      <tr><td>Contact · Submit</td><td>double click · disabled during send</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
    </tbody>
  </table>
</section>`;

const matrix2 = `<section>
  <div class="kicker">Forms, inputs & dropdowns</div>
  <h1 style="margin-top:1.6mm;">Validation matrix (2/2) &amp; coverage notes</h1>
  <div class="rule"></div>
  <table>
    <thead><tr><th style="width:38mm">Form / field</th><th>Rule tested</th><th style="width:20mm">Result</th></tr></thead>
    <tbody>
      <tr><td>Reviews · Name/Email/Title/Comment</td><td>required · email format · maxlengths</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Reviews · Rating</td><td>1–5 stars · payload value</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Reviews · Sort</td><td>Newest / Highest / Lowest order</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Reviews · Consent</td><td>checked by default · required?</td><td><span class="chip" style="background:${C.amber};">NOTE</span></td></tr>
      <tr><td>Human Review · Instructions</td><td>required</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Human Review · Charge consent</td><td>required</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Human Review · Submit (guest)</td><td>sign-in prompt / feedback</td><td><span class="chip" style="background:${C.red};">FAIL (B-06)</span></td></tr>
      <tr><td>Pricing · Currency</td><td>15 options · approx display</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Pricing · Checkout</td><td>guest gate · amount lock</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Tools · Split range</td><td>11 inputs valid/invalid</td><td><span class="chip" style="background:${C.red};">FAIL (B-01)</span></td></tr>
      <tr><td>Tools · Extract range</td><td>7 inputs incl. -1 / 1;2</td><td><span class="chip" style="background:${C.red};">FAIL (B-11)</span></td></tr>
      <tr><td>Tools · Crop margin</td><td>-5 / 0 / 999 vs 5–120</td><td><span class="chip" style="background:${C.amber};">FAIL (B-12)</span></td></tr>
      <tr><td>Tools · Compress quality</td><td>25–92 slider · presets</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Tools · OCR language</td><td>6 options</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Tools · Redact terms</td><td>empty/commas/spaces blocked · case-insensitive</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Tools · Edit page/X/Y</td><td>out-of-range + empty action</td><td><span class="chip" style="background:${C.amber};">FAIL (B-20)</span></td></tr>
      <tr><td>Tools · Delete all pages</td><td>guard message</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
      <tr><td>Tools · Search</td><td>empty / case / emoji / HTML</td><td><span class="chip" style="background:#1F7A4D;">PASS</span></td></tr>
    </tbody>
  
  </table>
</section>`;

const reg = `<section><div class="kicker">Register</div><h1 style="margin-top:1.6mm;">All 25 findings</h1><div class="rule"></div>${register(issues, {
  'Upload & ranges': ['B-01', 'B-02', 'B-10', 'B-11', 'B-12', 'B-20'],
  'Forms & submissions': ['B-05', 'B-06', 'B-07', 'B-18', 'B-19', 'B-23'],
  'Entitlements & API': ['B-03', 'B-04', 'B-15', 'B-16', 'B-25'],
  'Content & parity': ['B-08', 'B-09', 'B-13', 'B-14', 'B-17'],
  'Routing & SEO': ['B-21', 'B-22', 'B-24'],
})}</section>`;

const pages = [summary, method, ...issues.map(issue), matrix1, matrix2, reg];
const out = 'D:/QA/hay-pdf (3)/qa/reports2/HayPDF_QA_Report_02_Functionality_Security.html';
fs.writeFileSync(out, html({ title: 'Functionality, Forms & Security QA — HAY PDF', pages, coverHtml, hdr: 'Functionality & Security QA' }));
console.log('written', out, 'issues', issues.length);