import fs from 'fs';
import { css, coverPage, pageShell, issuePage, summaryTable, color, img } from './report-lib.mjs';

const docTitle = 'Functionality & Form QA Report';
const shortTitle = 'HAY PDF · Functionality QA';
const total = 20;

const issues = [
  {
    id: 'FUNC-001', severity: 'High', category: 'Upload validation', status: 'Open', date: '30 Nov 2026',
    title: 'A .txt file is accepted into the tool queue, then fails with a raw PDF-parser error',
    url: 'https://hay-pdf.ai.studio/?page=tool-workspace&tool=rotate-pages (all PDF tools)',
    device: 'Desktop 1440×900 — Edge 158',
    steps: [
      'Open any PDF tool, for example Rotate PDF pages.',
      'Click “Choose Files” and pick a plain text file (e.g. notes.txt).',
      'Observe the file appears under “Selected File(s) (1)” — no warning is shown.',
      'Click “Run Rotate PDF pages”.',
      'Observe the red error: “Failed to parse PDF document (line:2 col:0 offset=38): No PDF header found”.',
    ],
    expected: 'A non-PDF file should be rejected at upload time with a friendly message such as “This tool only accepts PDF files”, before it enters the queue.',
    actual: 'The .txt is listed as a selected file. Only after pressing Run does an internal pdf.js parser exception surface to the user. The same flow works correctly for empty files and oversized files, so the guard exists for size but not for type.',
    images: [{ file: 'annot/A7-wrong-type-error.png', caption: 'Rotate PDF pages: notes.txt accepted, then raw parser error shown.' }],
    technical: 'Network: none (client-side). Console: pdf.js throws “InvalidPDFException: Invalid PDF structure / No PDF header found”; UI renders err.message directly.',
    rootCause: 'Validation checks size (0 B, >50 MB) but does not compare the file extension/MIME against the tool’s accept list before calling onFilesSelected; the parser error is then displayed verbatim.',
    fix: 'Reject files whose type/extension is not in accept (application/pdf) in the dropzone, show “Only PDF files are supported here”, and map parser failures to a human message. Add tests for .txt, .docx, .zip.',
  },
  {
    id: 'FUNC-002', severity: 'High', category: 'Processing logic', status: 'Open', date: '30 Nov 2026',
    title: 'Split PDF accepts an invalid range (“abc”) and reports success with an empty ZIP',
    url: 'https://hay-pdf.ai.studio/?page=tool-workspace&tool=split-pdf',
    device: 'Desktop 1440×900 — Edge 158',
    steps: [
      'Open Split PDF and upload any multi-page PDF (the 3-page test file was used).',
      'In “Page Range (3 total pages)”, type the letters abc.',
      'Click “Run Split PDF”.',
      'Observe “Result Ready” and a Download button for hay-test-3page_split.zip.',
      'Download the ZIP and open it — it contains no files at all.',
    ],
    expected: 'An invalid range should be rejected: “Enter a valid page range such as 1-2; 3-4”, with no download produced.',
    actual: 'The tool shows a success state, offers the ZIP, and the archive is empty (verified by unzipping: 0 entries). The summary line merely repeats the tool description.',
    images: [{ file: 'annot/A8-split-invalid.png', caption: '“abc” accepted; Result Ready and an empty ZIP offered.' }],
    technical: 'ZIP inspection with JSZip: files = [] (no entries). No console or network error; range parsing silently yields zero groups.',
    rootCause: 'parsePageRange returns an empty page list for non-numeric input and splitPdfToZip builds a valid but empty archive; there is no emptiness check before finishing.',
    fix: 'Validate the range against the page count (and syntax) before processing, show inline field errors, and throw if the produced archive would contain zero files. Cover 0, “abc”, “99-120”, reversed ranges.',
  },
  {
    id: 'FUNC-003', severity: 'High', category: 'Entitlements / billing', status: 'Open', date: '30 Nov 2026',
    title: '“5 free document credits” is not enforced — processing continues and the counter never moves',
    url: 'https://hay-pdf.ai.studio/ (all tools)',
    device: 'Desktop 1440×900 — Edge 158',
    steps: [
      'Open Merge PDF as a guest (not signed in).',
      'Run one merge — it completes successfully.',
      'Look for a credits counter or sign-in prompt — there is none anywhere on the workspace.',
      'Inspect localStorage: hay_pdf_guest_uses stays at its previous value (5 in the test) and never increments.',
      'Set the value to 5 (the advertised limit) and run again — processing still succeeds.',
    ],
    expected: 'Guests get 5 free document credits; the 6th run should show a clear sign-in / purchase notice, and the counter should decrement per completed job.',
    actual: 'No credit counter, no blocked state and no increment. With hay_pdf_guest_uses already at 5, a merge still completed and the value stayed 5. The homepage advertises “5 free document credits”, so behaviour and marketing disagree.',
    images: [{ file: 'functional/guest-exhausted.png', caption: 'Guest workspace with usage at the limit: no banner, Run stays enabled.' }],
    metrics: [
      { v: 'No change', k: 'Guest counter' }, { v: '0', k: 'Credit banners shown' },
      { v: 'Enabled', k: 'Run button at limit' }, { v: '“5 free”', k: 'Homepage promise' },
    ],
    technical: 'localStorage: { hay_pdf_guest_uses: "5" } after a successful merge. No /api/usage call; no entitlement banner in DOM.',
    rootCause: 'The live build reads the guest-use key but neither increments it nor wires the entitlement notice / run guard that exist in the provided source (EntitlementNotice + canProcess check).',
    fix: 'Wire the entitlement layer to the live workspace: increment on successful completion, show “X of 5 credits remaining”, block Run at 0 with sign-in and pricing actions, and sync signed-in usage server-side. Align copy if the limit is intentionally removed.',
  },
  {
    id: 'FUNC-004', severity: 'Medium', category: 'Authentication', status: 'Open', date: '30 Nov 2026',
    title: 'Cancelling Google sign-in navigates to Dashboard and shows a raw Firebase error',
    url: 'https://hay-pdf.ai.studio/?page=login',
    device: 'Desktop 1440×900 — Edge 158',
    steps: [
      'Open the Sign In page.',
      'Click “Continue with Google” — the Google account window opens.',
      'Close that window without choosing an account.',
      'Observe: the site jumps to the Dashboard URL and a toast says “Firebase: Error (auth/popup-closed-by-user).”',
    ],
    expected: 'Stay on the sign-in page and show a friendly “Sign-in cancelled — try again” message. No navigation without a session.',
    actual: 'The URL changes to ?page=dashboard even though no user signed in, and the raw Firebase SDK string is exposed in a toast. On slow loads the Dashboard briefly shows a “Loading workspace…” box before the sign-in gate appears.',
    images: [{ file: 'functional/login-after-popup.png', caption: 'After cancelling Google sign-in: Dashboard URL plus raw auth error toast.' }],
    technical: 'Toast text: “Firebase: Error (auth/popup-closed-by-user).” Location: /?page=dashboard. No console error.',
    rootCause: 'The auth button awaits signInWithGoogle() and then navigates unconditionally; the rejected promise is surfaced with err.message directly.',
    fix: 'Only navigate after a resolved user; treat auth/popup-closed-by-user as a no-op or friendly notice; never render raw Firebase messages to customers.',
  },
  {
    id: 'FUNC-005', severity: 'Medium', category: 'Forms / privacy', status: 'Open', date: '30 Nov 2026',
    title: 'Contact confirmation exposes internal integration setup to the customer',
    url: 'https://hay-pdf.ai.studio/?page=contact',
    device: 'Desktop 1440×900 — Edge 158',
    steps: [
      'Fill the Contact & Custom Requirements form with valid data.',
      'Press “Submit Customer Requirement”.',
      'Read the confirmation panel under the request ID.',
      'Observe: “Live Excel synchronisation is not configured. Configure MS_TENANT_ID, MS_CLIENT_ID, MS_CLIENT_SECRET, MS_USER_ID or MS_DRIVE_ID.” and “Transactional SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are not configured on the server.”',
    ],
    expected: 'A short confirmation: “Request REQ-… received. Our team will respond by email.” Internal sync/email status belongs in the admin console.',
    actual: 'The public confirmation displays environment variable names and integration status. It also confirms that production Excel and email notifications are not configured, so customers are told their notification pipeline is incomplete.',
    images: [{ file: 'annot/A10-contact-config.png', caption: 'Customer-facing confirmation reveals MS_* and SMTP_* configuration state.' }],
    technical: 'POST /api/customer-requests/submit returns excelSynced=false, excelDetail with env var names, emailSent=false, emailDetail naming SMTP_HOST/USER/PASS. UI renders these verbatim.',
    rootCause: 'The confirmation component prints the server’s diagnostic strings; there is no separation between admin diagnostics and customer copy.',
    fix: 'Return a generic customer message; keep detailed sync/email status in the admin dashboard only. Configure Excel/SMTP in production, or hide the rows when unconfigured.',
  },
  {
    id: 'FUNC-006', severity: 'Medium', category: 'Validation', status: 'Open', date: '30 Nov 2026',
    title: 'Text to PDF accepts an empty editor and produces a blank PDF',
    url: 'https://hay-pdf.ai.studio/?page=tool-workspace&tool=text-to-pdf',
    device: 'Desktop 1440×900 — Edge 158',
    steps: [
      'Open Text to PDF.',
      'Clear the text area completely.',
      'Click “Run Text to PDF”.',
      'Observe “Result Ready” and a Download button for an empty, one-page PDF.',
    ],
    expected: 'Empty input should be blocked with “Enter some text to convert” (or the button disabled).',
    actual: 'A blank PDF is generated and the success toast fires; no validation message appears.',
    images: [{ file: 'annot/A14-empty-text-pdf.png', caption: 'Empty editor → Result Ready with a blank PDF.' }],
    technical: 'No network call. Client-side converter produces a valid PDF with zero content; success path triggered.',
    rootCause: 'runTool does not check that textInput has non-whitespace characters for text/html tools.',
    fix: 'Trim input and require length > 0 (suggest minimum 1–2 characters); disable Run until then; add a test for whitespace-only.',
  },
  {
    id: 'FUNC-007', severity: 'Medium', category: 'Error handling', status: 'Open', date: '30 Nov 2026',
    title: 'Word to PDF shows a JSZip internals error when the file is not a DOCX',
    url: 'https://hay-pdf.ai.studio/?page=tool-workspace&tool=word-to-pdf',
    device: 'Desktop 1440×900 — Edge 158',
    steps: [
      'Open Word to PDF.',
      'Upload a PDF (or any non-.docx) file.',
      'Click “Run Word to PDF”.',
      'Observe: “Can’t find end of central directory : is this a zip file ? If it is, see https://stuk.github.io/jszip/…”.',
    ],
    expected: 'Reject the wrong format before conversion, or show “This doesn’t look like a Word (.docx) file”.',
    actual: 'A library-specific JSZip error with a documentation URL is shown; the user is told nothing actionable.',
    images: [{ file: 'annot/A17-word-error.png', caption: 'Word to PDF: raw JSZip error with a GitHub URL.' }],
    technical: 'Error text: “Can’t find end of central directory : is this a zip file ? If it is, see https://stuk.github.io/jszip/documentation/faq.html#can-t-find-end-of-central-directory”.',
    rootCause: 'The DOCX reader relies on mammoth/JSZip without a pre-flight signature check, and the catch block renders err.message.',
    fix: 'Check the file signature (PK zip + [Content_Types].xml) or extension before conversion; map failures to friendly messages; log the technical detail to console only.',
  },
  {
    id: 'FUNC-008', severity: 'Medium', category: 'Localisation', status: 'Open', date: '30 Nov 2026',
    title: 'Language switching is unavailable; ?lang=ar is ignored and RTL never applies',
    url: 'https://hay-pdf.ai.studio/?lang=ar&page=home',
    device: 'Desktop 1440×900 and Mobile 375×667 — Edge 158',
    steps: [
      'Open the site with ?lang=ar appended to the URL.',
      'Observe the page remains in English and the document direction stays left-to-right (dir is not set).',
      'Look for a language selector in the header or footer — only a currency selector is present.',
    ],
    expected: 'Either a language switcher (the platform claims 9 locales) or at minimum the ?lang parameter applied, with dir="rtl" for Arabic and 10 other translated locales available.',
    actual: 'The query parameter is ignored, the html element has no dir attribute, and there is no UI to change language. The codebase ships 9 locale files including Arabic RTL.',
    images: [{ file: 'annot/A13-arabic-ignored.png', caption: '?lang=ar: navigation and headings remain English; dir is unset.' }],
    technical: 'document.documentElement.lang = "en"; dir = null. Only one &lt;select&gt; exists (currency) in header/footer.',
    rootCause: 'The live build does not initialise i18n from the URL or persist a locale, and exposes no switcher, although translations exist.',
    fix: 'Restore the language selector (header on desktop, menu on mobile), apply dir="rtl" for ar/he, persist the choice, and set html lang per locale.',
  },
  {
    id: 'FUNC-009', severity: 'Medium', category: 'Feature parity', status: 'Open', date: '30 Nov 2026',
    title: 'Cloud import (Google Drive / Dropbox / OneDrive) is missing from the live uploader',
    url: 'https://hay-pdf.ai.studio/ — every tool workspace',
    device: 'Desktop 1440×900 — Edge 158',
    steps: [
      'Open any tool workspace and look at the upload panel.',
      'The live panel offers only “Choose Files” and “Try Sample PDF”.',
      'Compare with the supplied source: it provides four options — Upload from Device, Google Drive, Dropbox, OneDrive — plus the OAuth modal and backend cloud routes.',
    ],
    expected: 'Feature parity with the delivered code, or a clear “coming soon” label on cloud import.',
    actual: 'Cloud import controls, the provider status call and OAuth flows are absent from the live UI, while server routes (/api/cloud/status, provider auth, file listing) exist in the package.',
    images: [{ file: 'evidence/workspace-edit-1440.png', caption: 'Live workspace uploader: device upload and sample only.' }],
    technical: 'Live DOM: 2 buttons (Choose File, Try Sample PDF). Source FileDropZone: 4 provider buttons + CloudPickerModal. GET /api/cloud/status exists in server code.',
    rootCause: 'The deployed build predates or omits the cloud-import feature; the live bundle differs from the supplied source (same mismatch as the homepage headline).',
    fix: 'Decide the shipping scope: deploy the cloud-enabled build (with OAuth keys configured), or remove dead routes and document the omission. Keep code and live site in sync via a versioned release.',
  },
  {
    id: 'FUNC-010', severity: 'Medium', category: 'Forms / validation', status: 'Open', date: '30 Nov 2026',
    title: 'Contact attachment field accepts any file type with no validation',
    url: 'https://hay-pdf.ai.studio/?page=contact',
    device: 'Desktop 1440×900 — Edge 158',
    steps: [
      'Open the Contact form and scroll to “Optional Reference Attachment”.',
      'Choose any file — a .txt, .exe or 40MB archive.',
      'Observe the file name is accepted and displayed, with no type or size limit.',
    ],
    expected: 'Restrict to documents (PDF/DOCX/XLSX/PNG/JPG), cap size, and explain the limits next to the field.',
    actual: 'No accept filter, no size cap and no validation; the UI simply records the file name and always submits “attachmentName” to the backend.',
    images: [{ file: 'functional/contact-attachment-txt.png', caption: 'A .txt is accepted as a “reference attachment”.' }],
    technical: 'input#contact-attachment has no accept attribute; selection sets attachmentName and the request payload includes it. The binary is not uploaded.',
    rootCause: 'The attachment is cosmetic: only the filename is sent, so validation was never implemented.',
    fix: 'Either implement real attachments (storage upload with type/size limits) or relabel as “reference file name” and remove the file picker. At minimum add accept and a 10MB check.',
  },
  {
    id: 'FUNC-011', severity: 'Medium', category: 'Forms / feedback', status: 'Open', date: '30 Nov 2026',
    title: 'Review submission confirms twice (inline banner and toast)',
    url: 'https://hay-pdf.ai.studio/?page=reviews',
    device: 'Desktop 1440×900 — Edge 158',
    steps: [
      'Open Customer Reviews and fill the review form with a rating and text.',
      'Press Submit.',
      'Observe both messages: an inline green panel “Thank you! Your review has been received…” and a toast “Thank you! Your review was submitted for moderation.”',
    ],
    expected: 'One clear confirmation (inline, or toast), not both for the same action.',
    actual: 'Two stacked confirmations appear, with slightly different wording, which reads as a duplicate submission.',
    images: [{ file: 'annot/A15-reviews-double-success.png', caption: 'Two success messages for a single review submission.' }],
    technical: 'setSubmittedOk(true) renders the inline panel and notify(..., "success") renders the toast.',
    rootCause: 'Both feedback mechanisms are triggered in the same success path.',
    fix: 'Choose one pattern: keep the inline panel (more informative) and drop the toast, or vice versa. Standardise across Contact and Reviews.',
  },
  {
    id: 'FUNC-012', severity: 'Low', category: 'Routing / SEO', status: 'Open', date: '30 Nov 2026',
    title: 'Unknown ?page values and unknown paths return the homepage with HTTP 200',
    url: 'https://hay-pdf.ai.studio/?page=does-not-exist and /this-path-does-not-exist',
    device: 'Desktop 1440×900 — Edge 158',
    steps: [
      'Open https://hay-pdf.ai.studio/?page=does-not-exist.',
      'Observe the homepage renders with status 200 and no notice.',
      'Repeat with /this-path-does-not-exist — the homepage again, status 200.',
    ],
    expected: 'A proper 404 page (or a “page not found” state) so users and search engines know the URL is wrong.',
    actual: 'Silent fallback to Home at HTTP 200 for both cases (soft 404).',
    images: [{ file: 'functional/unknown-route.png', caption: 'Unknown route silently renders the homepage.' }],
    technical: 'HTTP 200; document.title = homepage title; H1 = “Your Documents Deserve Better.”',
    rootCause: 'The router defaults unknown page keys to “home” and the SPA fallback serves index.html for any path.',
    fix: 'Add a NotFound route/page with status semantics where possible, and a “Back to tools” action; keep unknown tool IDs on an in-page not-found state.',
  },
  {
    id: 'FUNC-013', severity: 'Low', category: 'Routing', status: 'Open', date: '30 Nov 2026',
    title: 'Invalid tool ID silently opens Merge PDF',
    url: 'https://hay-pdf.ai.studio/?page=tool-workspace&tool=does-not-exist',
    device: 'Desktop 1440×900 — Edge 158',
    steps: [
      'Open a workspace URL with a made-up tool id.',
      'Observe Merge PDF opens, with the URL still claiming tool=does-not-exist.',
    ],
    expected: 'Redirect to All PDF Tools with a notice, or show “Tool not found”.',
    actual: 'Falls back to the first tool in the catalogue without changing the URL, so a shared/broken link looks valid.',
    images: [],
    technical: 'H1 “Merge PDF”; URL retains tool=does-not-exist.',
    rootCause: 'Tool lookup uses `|| TOOLS_CATALOG[0]` with no not-found handling.',
    fix: 'Render a not-found panel (or navigate to tools and clean the URL) when the id is unknown.',
  },
  {
    id: 'FUNC-014', severity: 'Low', category: 'State management', status: 'Open', date: '30 Nov 2026',
    title: 'Refreshing the page discards the uploaded file, options and finished result without warning',
    url: 'https://hay-pdf.ai.studio/?page=tool-workspace&tool=merge-pdf',
    device: 'Desktop 1440×900 — Edge 158',
    steps: [
      'Upload two PDFs and run Merge PDF until “Result Ready”.',
      'Press F5 / reload.',
      'Observe the file list and result are gone; nothing warns that work will be lost.',
    ],
    expected: 'Either persist job state (draft/result) or warn before unload while a file/result is present.',
    actual: 'State is purely in memory; after refresh the workspace is empty with no recovery or message.',
    images: [{ file: 'functional/refresh-state.png', caption: 'After refresh: uploads and result cleared silently.' }],
    technical: 'beforeRefresh: Result Ready = 1, files = 1. afterRefresh: result 0, files 0, no alert.',
    rootCause: 'Job state lives in React useState with no persistence layer.',
    fix: 'Persist recent jobs (IndexedDB) or add a beforeunload guard while processing/result exists; restore the last result from history.',
  },
  {
    id: 'FUNC-015', severity: 'Low', category: 'SEO / metadata', status: 'Open', date: '30 Nov 2026',
    title: 'About, FAQ, legal and blog pages all share the homepage title and description',
    url: 'about, faq, privacy, terms, refunds, security, blog',
    device: 'Desktop 1440×900 — Edge 158',
    steps: [
      'Click “About HAY PDF” in the footer.',
      'Look at the browser tab title — it still reads “HAY PDF – Every Document. Perfectly Prepared.”',
      'Repeat for Help Centre, Privacy Policy, Terms, Refund Policy, Security and Blog — the same title and meta description everywhere.',
    ],
    expected: 'Each page has a unique, descriptive title and meta description (“About HAY PDF | …”, “Privacy Policy | HAY PDF”, etc.).',
    actual: 'PAGE_META covers only 10 routes; the rest fall back to the home title/description, so seven public pages are duplicates in search results and browser tabs.',
    images: [],
    technical: 'After footer navigation: document.title identical for all seven routes; meta[name=description] unchanged.',
    rootCause: 'The meta map lacks entries for about, faq, privacy, terms, refunds, security and blog.',
    fix: 'Add titles/descriptions for every route and cover them in a metadata test; add canonical URLs.',
  },
];

const sevCount = (s) => issues.filter((i) => i.severity === s).length;

const pages = [];
pages.push(coverPage({
  docTitle: 'Functionality & Form QA Report',
  subtitle: 'HAY PDF — Professional QA Audit',
  docNumber: '02',
  date: '30 November 2026',
  version: '1.0',
  tagline: 'Every tool workspace, button, form, upload and download exercised end-to-end — 57 of 83 tools processed a real PDF successfully, and every failure is documented with exact reproduction steps.',
}));

pages.push(pageShell({
  title: shortTitle, pageNo: 2, total,
  body: `
  <div class="kicker">Executive summary</div>
  <h1 style="margin-top:2mm;">The engine works; the guardrails are where it breaks</h1>
  <div class="rule"></div>
  <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:4mm;margin-bottom:5mm;">
    <div class="sevtile" style="background:#7F1D1D;"><div class="n">0</div><div class="l">Critical</div></div>
    <div class="sevtile" style="background:#B3261E;"><div class="n">${sevCount('High')}</div><div class="l">High</div></div>
    <div class="sevtile" style="background:#B45309;"><div class="n">${sevCount('Medium')}</div><div class="l">Medium</div></div>
    <div class="sevtile" style="background:#3F6B7D;"><div class="n">${sevCount('Low')}</div><div class="l">Low</div></div>
  </div>
  <div style="display:grid;grid-template-columns:1.15fr .85fr;gap:6mm;">
    <div>
      <div class="label">Overall functionality score</div>
      <div class="scorebadge" style="margin-top:2mm;">
        <div class="grade">C+</div>
        <div>
          <div style="font:800 12pt 'Plus Jakarta Sans';">76 / 100</div>
          <div class="small muted">Core processing is strong; validation, entitlements and error copy need work.</div>
        </div>
      </div>
      <div style="margin-top:5mm;" class="label">One-paragraph assessment</div>
      <p style="font-size:9.4pt;margin-top:1.5mm;">The PDF engine is genuinely good. 57 of 83 tools merged, split, rotated, reordered, compressed, converted, redacted, watermarked and inspected a real three-page PDF in a single automated pass, downloads arrived with correct names, redaction verifiably removed the target email and phone, and the AI layers (Document DNA, Privacy Radar, Rescue) responded without console errors. Empty and 51MB uploads are blocked with clear messages, the contact form validates and stores requests, checkout refuses guests, and admin routes are gated. The weaknesses sit at the boundaries: any non-PDF is accepted and later explodes with a raw parser error, Split reports success for an invalid range with an empty ZIP, the advertised 5-credit guest limit is not enforced at all, and cancelling Google sign-in still navigates to the dashboard with a raw Firebase string. These are wiring and copy issues on top of a sound core.</p>
    </div>
    <div>
      <div class="label">Top 5 most important issues</div>
      <div class="card" style="padding:3.4mm;margin-top:2mm;">
        ${[
          ['FUNC-001', 'Non-PDF accepted → raw parser error on Run'],
          ['FUNC-003', '“5 free credits” never enforced or counted'],
          ['FUNC-002', 'Invalid split range “succeeds” with an empty ZIP'],
          ['FUNC-004', 'Cancel Google sign-in → Dashboard + raw Firebase error'],
          ['FUNC-005', 'Customer sees internal MS_/SMTP_ configuration'],
        ].map(([id, t], i) => `<div style="display:flex;gap:3mm;padding:2.2mm 0;border-bottom:${i === 4 ? 'none' : '0.25mm solid rgba(64,8,71,.12)'};">
          <span class="mono" style="font-weight:700;font-size:7.6pt;color:${color.orange};min-width:16mm;">${id}</span>
          <span style="font-size:8.2pt;">${t}</span></div>`).join('')}
      </div>
      <div style="margin-top:4mm;background:${color.cream};border:0.25mm solid rgba(64,8,71,.14);border-radius:2.5mm;padding:3mm 3.4mm;">
        <div class="label">Verified working</div>
        <div class="bullet" style="margin-top:1.4mm;">57/83 tools processed the 3-page PDF end-to-end.</div>
        <div class="bullet">Redaction removed email + phone; metadata stripped.</div>
        <div class="bullet">Empty and 51MB files rejected with clear messages.</div>
        <div class="bullet">Contact + review forms validate and save; admin gated.</div>
      </div>
    </div>
  </div>`,
}));

pages.push(pageShell({
  title: shortTitle, pageNo: 3, total,
  body: `
  <div class="kicker">Methodology & tools</div>
  <h1 style="margin-top:2mm;">How the functional pass was executed</h1>
  <div class="rule"></div>
  <p style="font-size:9.6pt;max-width:170mm;">Playwright drove the live site in Microsoft Edge 158, attaching over the DevTools protocol to an isolated profile copy of the user’s Edge (the original profile was never opened or modified). Each of the 83 tool pages was opened, a real 3-page PDF (or a 1×1 PNG for image tools, two PDFs for merge/compare) was uploaded through the file input, the primary action was pressed, and the result, download, console output and any 4xx/5xx response were recorded. Forms were exercised with empty, invalid and valid data; authentication was tested to the Google popup boundary; payments were tested to the server-validated checkout dialog.</p>
  <table style="margin-top:5mm;">
    <thead><tr><th style="width:40mm">Area</th><th>What was exercised</th><th style="width:26mm">Result</th></tr></thead>
    <tbody>
      <tr><td><strong>Tool workspaces</strong></td><td>83 pages: upload, options, Run, result panel, download, reset on tool change.</td><td>57 processed · 6 Coming Soon · 6 AI · 14 validation-gated</td></tr>
      <tr><td><strong>Uploads</strong></td><td>Valid PDF, 1×1 PNG, wrong .txt, 0 B, 51 MB, malformed PDF, PDF into DOCX tool.</td><td>3 bugs (FUNC-001/002/007)</td></tr>
      <tr><td><strong>Forms</strong></td><td>Contact (required, email, submit, double-click), Review (rating, honeypot, submit), Checkout guest dialog.</td><td>2 bugs (FUNC-005/011)</td></tr>
      <tr><td><strong>Auth</strong></td><td>Sign In, Get Started, Google popup open/cancel, Dashboard/History/Admin gating.</td><td>1 bug (FUNC-004)</td></tr>
      <tr><td><strong>Navigation</strong></td><td>Every header and footer link, tool back-link, browser back/forward, refresh, deep links, unknown routes.</td><td>3 bugs (FUNC-012/013/015)</td></tr>
      <tr><td><strong>Downloads</strong></td><td>Merged PDF, split ZIP, redacted PDF, image ZIP, DOCX/XLSX outputs saved and inspected.</td><td>ZIP emptiness found (FUNC-002)</td></tr>
    </tbody>
  </table>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:5mm;margin-top:5mm;">
    <div class="banner">
      <div style="font:800 10pt 'Plus Jakarta Sans';">Test data</div>
      <div class="small" style="margin-top:1.4mm;">A hand-built 3-page PDF with real text, an email (priya.nair@example-corp.org), phone (+1 415 555 0194), IBAN and ID, plus a corrupt copy, an empty file, a 51 MB padded copy and a 1×1 PNG. All test records are labelled “QA AUDIT TEST” so they can be deleted.</div>
    </div>
    <div class="card" style="padding:3.6mm;">
      <div class="label">Honest limits</div>
      <div class="small" style="margin-top:1.4mm;">No live payment was completed (checkout requires a verified Google account and server-side verification). Password-protected PDFs could not be produced in this environment; that edge case is therefore untested, not passed. No load test (k6) was run — this report does not claim one.</div>
    </div>
  </div>`,
}));

pages.push(pageShell({
  title: shortTitle, pageNo: 4, total,
  body: `
  <div class="kicker">Coverage</div>
  <h1 style="margin-top:2mm;">Functional coverage at a glance</h1>
  <div class="rule"></div>
  <div style="display:grid;grid-template-columns:1fr 1fr;gap:6mm;">
    <div>
      <div class="label">83 tool workspaces — outcome</div>
      <table style="margin-top:2mm;">
        <thead><tr><th>Outcome</th><th style="width:16mm">Count</th></tr></thead>
        <tbody>
          <tr><td>Processed successfully end-to-end</td><td><strong>57</strong></td></tr>
          <tr><td>Labelled “Coming Soon” / unsupported</td><td>6</td></tr>
          <tr><td>AI tools (open + used via DNA / Radar pages)</td><td>6</td></tr>
          <tr><td>Blocked by design (need action/terms/2 files)</td><td>14</td></tr>
          <tr><td>Real defects raised</td><td><strong>15</strong></td></tr>
        </tbody>
      </table>
      <div class="label" style="margin-top:5mm;">What passed (highlights)</div>
      <div class="bullet" style="margin-top:1.4mm;">Merge, split, extract, delete, reorder, duplicate, rotate, crop, paginate, headers, reverse, blank removal.</div>
      <div class="bullet">Compress presets (low/recommended/high/custom) produced smaller PDFs.</div>
      <div class="bullet">PDF→Word/Excel/JPG/PNG/text, images→PDF, Word/Excel→PDF architecture present.</div>
      <div class="bullet">Redaction verified: email and phone no longer present in output text.</div>
      <div class="bullet">Document DNA: integrity 100/100, repair options and passport export offered.</div>
      <div class="bullet">Privacy Radar: API returned findings, confirm step produced a redacted download.</div>
      <div class="bullet">Admin console: “Admin Sign-In Required” gate for guests.</div>
      <div class="bullet">Checkout dialog: server-validated amount, requires verified Google account.</div>
    </div>
    <div>
      <div class="label">Document DNA — working</div>
      <div class="shotframe" style="margin-top:2mm;"><img src="${img('functional/dna-analysis.png')}" alt=""><div class="caption">Diagnosis completed with deterministic telemetry.</div></div>
      <div class="label" style="margin-top:3mm;">Privacy Radar — redaction verified</div>
      <div class="shotframe" style="margin-top:2mm;"><img src="${img('functional/privacy-radar-redacted.png')}" alt=""><div class="caption">Redacted output downloaded; pages and metadata cleaned.</div></div>
    </div>
  </div>`,
}));

issues.forEach((issue, i) => {
  pages.push(issuePage(issue, 5 + i, total, shortTitle));
});

const groups = {
  'Upload & processing': ['FUNC-001', 'FUNC-002', 'FUNC-006', 'FUNC-007'],
  'Entitlements & auth': ['FUNC-003', 'FUNC-004'],
  'Forms & privacy': ['FUNC-005', 'FUNC-010', 'FUNC-011'],
  'Feature parity & localisation': ['FUNC-008', 'FUNC-009'],
  'Routing, state & SEO': ['FUNC-012', 'FUNC-013', 'FUNC-014', 'FUNC-015'],
};
pages.push(pageShell({
  title: shortTitle, pageNo: total, total,
  body: `
  <div class="kicker">Summary</div>
  <h1 style="margin-top:2mm;">Issue register — grouped by category</h1>
  <div class="rule"></div>
  ${summaryTable(issues, groups)}
  <div style="display:grid;grid-template-columns:1fr;gap:4mm;margin-top:5mm;">
    <div class="card" style="padding:3.4mm 4mm;">
      <div class="label">Re-test criteria</div>
      <div class="small" style="margin-top:1.2mm;">All 83 tools re-run; no non-PDF enters any queue; every invalid range blocked; guest counter decrements and blocks at zero; auth cancel keeps the user on Sign In with friendly copy; no env-var names in customer UI; ZIP archives contain the expected files.</div>
    </div>
  </div>
  <div style="position:absolute;bottom:0;left:0;right:0;text-align:center;" class="small muted">End of Report 02 · Visual, responsive and accessibility findings are in Report 01.</div>`,
}));

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<title>${docTitle} — HAY PDF</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Plus+Jakarta+Sans:wght@600;700;800&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet">
<style>${css}</style></head><body>${pages.join('')}</body></html>`;

const out = 'D:/QA/hay-pdf (3)/qa/reports/HayPDF_Report_02_Functionality_Forms.html';
fs.writeFileSync(out, html);
console.log('written', out, 'issues', issues.length, 'pages', pages.length);