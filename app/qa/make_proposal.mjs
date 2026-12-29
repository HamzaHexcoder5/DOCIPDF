// make_proposal.mjs — build the 3-page tool proposal PDF (HTML -> CDP printToPDF)
import fs from 'fs';
import path from 'path';

const IMG_DIR = 'C:/Users/Hamza/AppData/Local/Temp/opencode';
const OUT_PDF = 'D:/QA/hay-pdf (3)/HAY-PDF_Tool_Proposal_PDF_Trust_Check.pdf';
const OUT_HTML = path.join(IMG_DIR, 'proposal.html');

const imgs = {
  security: 'crop_ilovepdf_security.png',
  blog: 'crop_ilovepdf_blog.png',
  suggest: 'crop_suggest.png',
  smallpdf: 'crop_smallpdf.png',
  pdf24: 'crop_pdf24.png',
  niche: 'crop_niche.png',
};
const b64 = {};
for (const [k, f] of Object.entries(imgs)) {
  const p = path.join(IMG_DIR, f);
  if (!fs.existsSync(p)) throw new Error('missing image: ' + p);
  b64[k] = fs.readFileSync(p).toString('base64');
}

const bullet = (t) => `<li>${t}</li>`;

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>HAY PDF — New Tool Proposal</title>
<style>
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: "Segoe UI", Arial, Helvetica, sans-serif;
    color: #241027; font-size: 12pt; line-height: 1.45;
    -webkit-font-smoothing: antialiased;
  }
  .page {
    width: 210mm; height: 297mm; padding: 13mm 15mm 12mm;
    position: relative; overflow: hidden; background: #ffffff;
    page-break-after: always;
  }
  .page:last-child { page-break-after: auto; }

  .band {
    margin: -13mm -15mm 0; padding: 9mm 15mm;
    background: #400847; color: #ffffff;
    display: flex; align-items: center; justify-content: space-between;
  }
  .band .brand { font-size: 13pt; font-weight: 700; letter-spacing: .5px; }
  .band .brand span { color: #E7B0DE; }
  .band .tag { font-size: 9pt; letter-spacing: 2.4px; color: #E7B0DE; text-transform: uppercase; }

  h1 { font-size: 16pt; line-height: 1.3; color: #400847; margin: 0 0 4mm; font-weight: 700; }
  h2 { font-size: 14pt; line-height: 1.35; color: #400847; margin: 6mm 0 2.5mm; font-weight: 700; }
  p  { font-size: 12pt; margin: 0 0 3mm; }
  ul { margin: 0 0 3mm; padding-left: 6mm; }
  li { font-size: 12pt; margin-bottom: 2mm; }
  .kicker { font-size: 12pt; color: #C83D00; font-weight: 700; letter-spacing: 1.4px; text-transform: uppercase; margin-bottom: 4mm; }
  .sub { font-size: 14pt; color: #5B2E62; font-weight: 600; margin: 0 0 5mm; }
  .rule { height: 1.2mm; width: 34mm; background: #E7B0DE; border-radius: 2mm; margin: 5mm 0; }

  table { width: 100%; border-collapse: collapse; margin: 1mm 0 3mm; }
  th, td { font-size: 12pt; text-align: left; padding: 2.4mm 3mm; border-bottom: .3mm solid #EFE3F2; }
  th { background: #F7EFF9; color: #400847; font-weight: 700; border-bottom: .5mm solid #E7B0DE; }
  td.yes { color: #1B7A3E; font-weight: 700; }
  td.no  { color: #9A2B2B; }
  tr.hay td { background: #FFF6E9; }

  .glance { background: #FBF5FC; border: .3mm solid #E7B0DE; border-radius: 3mm; padding: 5mm 6mm; margin-top: 4mm; }

  .ev { margin-bottom: 2mm; }
  .ev img { width: 100%; display: block; border: .3mm solid #DFCCE6; border-radius: 2mm; }
  .cap { font-size: 12pt; color: #4A2350; margin: 1.2mm 0 0; }
  .cap b { color: #400847; }
  .evrow { display: flex; gap: 5mm; align-items: flex-start; }
  .evrow > div { flex: 1; min-width: 0; }
  .evrow .ev { margin-bottom: 0; }
  .srcs { font-size: 12pt; color: #4A2350; }
  .srcs b { display: block; color: #400847; font-size: 14pt; margin-bottom: 1.5mm; }
  .srcs span { display: block; margin-bottom: 0.6mm; word-break: break-all; }
  #page3 { padding-top: 10mm; }
  #page3 h1 { margin-bottom: 3mm; }

  .foot {
    position: absolute; left: 15mm; right: 15mm; bottom: 7mm;
    display: flex; justify-content: space-between;
    font-size: 12pt; color: #7A5A80; border-top: .3mm solid #EFE3F2; padding-top: 2.5mm;
  }
</style>
</head>
<body>

<!-- ============ PAGE 1 — TITLE ============ -->
<section class="page" id="page1">
  <div class="band">
    <div class="brand">HAY <span>PDF</span> · Every Document. Perfectly Prepared.</div>
    <div class="tag">New Tool Proposal</div>
  </div>

  <div style="height: 49mm"></div>
  <div class="kicker">Confidential · 05 December 2026</div>
  <h1 style="font-size:16pt">New Tool Proposal —<br/>“PDF Trust Check”: verify any PDF &amp; catch tampering</h1>
  <div class="sub">A tool iLovePDF, Smallpdf, PDF24, Sejda and Adobe (web) do not offer — proven with real captures on page 3</div>
  <div class="rule"></div>

  <div class="glance">
    <h2 style="margin-top:0">At a glance</h2>
    <ul>
      ${bullet('<b>Unique:</b> none of the five biggest PDF sites has a free web tool that verifies a PDF signature or detects tampering (checked 05 Dec 2026).')}
      ${bullet('<b>In demand:</b> Google\'s own suggestions show people searching “verify pdf signature online / free / tool / android”, “check if pdf is genuine”, “how to tell if a pdf has been tampered with”.')}
      ${bullet('<b>Backbone:</b> completes the HAY PDF trust suite — Document DNA + Privacy Radar + Document Rescue + Trust Check.')}
      ${bullet('<b>Proof:</b> 6 real page captures attached on page 3, each with its source link.')}
    </ul>
  </div>

  <div class="foot"><span>HAY PDF · Confidential</span><span>Page 1 of 3</span></div>
</section>

<!-- ============ PAGE 2 — THE PROPOSAL ============ -->
<section class="page" id="page2">
  <h1>1 · The Tool, The Gap, The Demand</h1>

  <h2>What it does — upload a PDF, get a Trust Report in seconds</h2>
  <ul>
    ${bullet('<b>Signature check:</b> valid signature? who signed? certificate expired or revoked? signed when?')}
    ${bullet('<b>Tamper check:</b> was the file changed after signing — hidden edits, extra pages, revision history.')}
    ${bullet('<b>X-ray:</b> hidden text, metadata / Producer traces, injected or blank pages, form fields.')}
    ${bullet('<b>Plain-English verdict:</b> GENUINE · MODIFIED · UNSIGNED, with a shareable report.')}
    ${bullet('<b>Runs 100% in the browser</b> — the document never leaves the device (matches our privacy promise).')}
  </ul>

  <h2>Competitor gap — verified 05 December 2026</h2>
  <table>
    <tr><th style="width:34%">Player</th><th>Free web “verify + tamper” tool?</th></tr>
    <tr><td>iLovePDF</td><td class="no">No — verification only in its Windows Desktop app (Evidence 2)</td></tr>
    <tr><td>Smallpdf</td><td class="no">No — help article only, no tool (Evidence 3)</td></tr>
    <tr><td>PDF24</td><td class="no">No — full tool list has none (Evidence 4)</td></tr>
    <tr><td>Sejda · Adobe (web)</td><td class="no">No — 30+ tools / desktop-only validation</td></tr>
    <tr class="hay"><td><b>HAY PDF</b></td><td class="yes">YES — this proposal (new tool)</td></tr>
  </table>

  <h2>Why it becomes the backbone</h2>
  <ul>
    ${bullet('<b>Trust stack:</b> fingerprint (DNA) + redaction (Privacy Radar) + repair (Rescue) + verification (Trust Check) — no competitor proves a document is safe <i>and</i> genuine.')}
    ${bullet('<b>Business pull:</b> banks, lenders, HR, insurers and marketplaces all screen documents for fraud → sign-ups, premium tier, API revenue.')}
    ${bullet('<b>Options ruled out after research:</b> Compare PDF (iLovePDF &amp; PDF24 already ship it), PDF/A converter (iLovePDF has it), OCR / repair / compress (commoditised).')}
  </ul>

  <div class="foot"><span>HAY PDF · Confidential</span><span>Page 2 of 3</span></div>
</section>

<!-- ============ PAGE 3 — EVIDENCE ============ -->
<section class="page" id="page3">
  <h1>2 · Evidence Pack — real captures, 05 Dec 2026</h1>

  <div class="ev">
    <img src="data:image/png;base64,${b64.security}" alt="iLovePDF PDF Security tools" />
    <p class="cap"><b>Evidence 1 · ilovepdf.com — “PDF Security” category:</b> Sign · Unlock · Protect · Compare · Redact. There is no verify / tamper tool.</p>
  </div>

  <div class="ev">
    <img src="data:image/png;base64,${b64.blog}" alt="iLovePDF blog: desktop only" />
    <p class="cap"><b>Evidence 2 · iLovePDF\'s own blog:</b> verification exists only in the Windows Desktop app — not on the web.</p>
  </div>

  <div class="ev">
    <img src="data:image/png;base64,${b64.suggest}" alt="Google autocomplete demand" />
    <p class="cap"><b>Evidence 3 · Google autocomplete:</b> real user demand — “verify pdf signature online / free / tool / android / mobile / in chrome”.</p>
  </div>

  <div class="evrow">
    <div class="ev">
      <img src="data:image/png;base64,${b64.smallpdf}" alt="Smallpdf article only" />
      <p class="cap"><b>Evidence 4 · Smallpdf:</b> a how-to article — no tool.</p>
    </div>
    <div class="ev">
      <img src="data:image/png;base64,${b64.pdf24}" alt="PDF24 all tools" />
      <p class="cap"><b>Evidence 5 · PDF24 all-tools:</b> none verifies or tamper-checks.</p>
    </div>
  </div>

  <div class="evrow">
    <div class="ev">
      <img src="data:image/png;base64,${b64.niche}" alt="niche player only" />
      <p class="cap"><b>Evidence 6 · Only niche players exist</b> (tampercheck.ai, Nov 2026) — no major brand owns this yet.</p>
    </div>
    <div class="srcs">
      <b>Sources (all live)</b>
      <span>ilovepdf.com · ilovepdf.com/blog/revising-validity-digital-signatures-ilovepdf</span>
      <span>smallpdf.com/blog/how-to-validate-digital-signature</span>
      <span>tools.pdf24.org/en/all-tools · sejda.com</span>
      <span>suggestqueries.google.com — “verify pdf signature”, “check if pdf is genuine”, “pdf tamper check”</span>
      <span>tampercheck.ai/blog/check-pdf-for-tampering</span>
    </div>
  </div>

  <div class="foot"><span>HAY PDF · Confidential</span><span>Page 3 of 3</span></div>
</section>

</body>
</html>`;

fs.writeFileSync(OUT_HTML, html, 'utf8');
console.log('HTML written: ' + OUT_HTML + ' (' + html.length + ' chars)');

// ---- render + print to PDF via CDP ----
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const list = await (await fetch('http://127.0.0.1:9333/json/list')).json();
const pages = list.filter((x) => x.type === 'page');
const ws = new WebSocket(pages[pages.length - 1].webSocketDebuggerUrl);
await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
let id = 0; const p = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && p.has(m.id)) { p.get(m.id)(m); p.delete(m.id); } };
const send = (method, params = {}) => new Promise((r) => { id += 1; p.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
const evalJs = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value;
};

await send('Page.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 794, height: 1123, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: 'file:///' + OUT_HTML.replace(/\\/g, '/') });
await sleep(2500);

// measure: every image loaded, no page overflow
const report = await evalJs(`(() => {
  const out = { images: [], pages: [] };
  document.querySelectorAll('img').forEach((im) => out.images.push({ ok: im.complete && im.naturalWidth > 0, w: im.naturalWidth, h: im.naturalHeight, dw: Math.round(im.getBoundingClientRect().width), dh: Math.round(im.getBoundingClientRect().height) }));
  document.querySelectorAll('.page').forEach((pg) => out.pages.push({ id: pg.id, scrollH: pg.scrollHeight, clientH: pg.clientHeight, overflow: pg.scrollHeight - pg.clientHeight }));
  out.bodyW = document.documentElement.scrollWidth;
  out.bodyClientW = document.documentElement.clientWidth;
  out.fonts = Array.from(document.querySelectorAll('h1,h2,td,li,.cap')).slice(0, 6).map(e => getComputedStyle(e).fontSize);
  return out;
})()`);
console.log('MEASURE ' + JSON.stringify(report, null, 1));

const pdf = await send('Page.printToPDF', {
  printBackground: true,
  preferCSSPageSize: true,
  margin: { top: 0, bottom: 0, left: 0, right: 0 },
});
const data = pdf.result?.data;
if (!data) { console.log('PRINT FAILED ' + JSON.stringify(pdf).slice(0, 400)); process.exit(1); }
fs.writeFileSync(OUT_PDF, Buffer.from(data, 'base64'));
console.log('PDF written: ' + OUT_PDF + ' (' + Buffer.from(data, 'base64').length + ' bytes)');
ws.close();
