import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ROOT = 'D:/QA/hay-pdf (3)';
const AFTER = path.join(ROOT, 'qa/fix-verify/after-doc');
const ROOTS = [path.join(ROOT, 'qa/artifacts3'), path.join(ROOT, 'qa/artifacts2'), path.join(ROOT, 'qa/artifacts')];
const im = (rel) => {
  if (fs.existsSync(rel)) return 'data:image/png;base64,' + fs.readFileSync(rel).toString('base64');
  for (const r of ROOTS) { const p = path.join(r, rel); if (fs.existsSync(p)) return 'data:image/png;base64,' + fs.readFileSync(p).toString('base64'); }
  return null;
};

const pairs = [
  ['A-01', 'HIGH', 'Home · Hero', 'Hero had a 197px empty band and misaligned columns', 'Hero aligned — rating pill, eyebrow and Quick Launch card share one line.', 'img/A1-desktop.png', 'A-01.png'],
  ['A-02', 'HIGH', 'Home · Animation', 'Orange sheen swept across the “Intelligent Studio” title', 'Sheen confined to the card edge; the title stays clear.', 'img/A2-stack.png', 'A-02.png'],
  ['A-03', 'HIGH', 'Tools · Hero', 'Decorative shapes crossed the All PDF Tools copy', 'Shapes moved behind the copy; text is fully readable.', 'ui/U4-tools-blobs-1320.png', 'A-03.png'],
  ['A-04', 'HIGH', 'Pricing · Currency', 'Currency panel left 277px empty and collapsed on phones', 'Balanced card, custom select; band stacks full-width at 375px.', 'ui/U6-currency-bar-1440.png', 'A-04.png'],
  ['A-05', 'HIGH', 'Pricing · Table', 'Comparison table hid columns with faint 12px headers', 'Bold 13px headers, keyboard scroll region and a swipe hint.', 'ui/A6-table-mobile.png', 'A-05.png'],
  ['A-06', 'HIGH', 'Contact · 320px', 'Contact page scrolled sideways at 320px', 'All fields fit; page width equals 320px.', 'ui/U11-contact-320.png', 'A-06.png'],
  ['A-07', 'HIGH', 'Mobile navigation', 'Menu stayed open after a link was tapped', 'Menu closes and the destination page shows immediately.', 'img/A8-mobile.png', 'A-07.png'],
  ['A-08', 'MEDIUM', 'Home · DNA card', 'Document DNA card carried a 202px gap before its buttons', 'Gap reduced to 16px; the card reads as one unit.', 'img/A8-desktop.png', 'A-08.png'],
  ['A-10', 'MEDIUM', 'Accessibility', 'Orange CTA text contrast was 3.12:1', 'CTA is now #C83D00 with white text (≈5.1:1).', 'ui/A10-cta-contrast.png', 'A-10.png'],
  ['B-01', 'HIGH', 'Split · Range', 'Invalid split ranges produced empty ZIPs', 'Invalid input is blocked with a clear message.', 'img/B01-strip.png', 'B-01.png'],
  ['B-02', 'HIGH', 'Upload · Type', 'A .txt file reached the PDF parser', 'File is rejected at selection with a clear message.', 'img/B02-strip.png', 'B-02.png'],
  ['B-03', 'HIGH', 'Entitlements', 'Guest “5 free credits” were never counted', 'Banner shows and Run is disabled at the 5-credit limit.', 'func/B3-guest-limit.png', 'B-03.png'],
  ['B-05', 'HIGH', 'Contact · Validation', 'Whitespace-only name submitted silently', 'Inline validation blocks it before any record is created.', 'ev/contact-whitespace.png', 'B-05.png'],
  ['B-06', 'HIGH', 'Human Review', 'Guest submit did nothing at all', 'Submit starts Google sign-in; cancel shows a clear toast.', 'ev/human-review-guest.png', 'B-06.png'],
  ['B-08', 'MEDIUM', 'Metadata', '“Remove metadata” kept a pdf-lib fingerprint', 'Cleaned file contains no producer fingerprint.', 'img/B06-metadata.png', 'B-08.png'],
  ['B-09', 'MEDIUM', 'Convert · Errors', 'Word→PDF exposed JSZip internals', 'Wrong file rejected at selection; friendly error mapping.', 'img/B07-strip.png', 'B-09.png'],
  ['B-10', 'MEDIUM', 'Text to PDF', 'Empty editor produced a blank PDF', 'Blocked with “Enter some text before converting.”', 'func/B9-empty-text2.png', 'B-10.png'],
  ['B-11', 'MEDIUM', 'Extract · Range', 'Extract accepted “-1” but rejected “1;2”', 'Strict range parser with one clear rule.', 'ev/extract-negative.png', 'B-11.png'],
  ['B-12', 'MEDIUM', 'Crop · Bounds', 'Crop accepted -5/0/999 silently', 'Values outside 5–120 are rejected with a message.', 'ev/crop-999.png', 'B-12.png'],
  ['B-19', 'LOW', 'Contact · Email', '“a@b” was accepted as an email address', 'Inline email validation blocks it.', 'ev/contact-email-at-b.png', 'B-19.png'],
  ['B-21', 'LOW', 'Routing', 'Unknown URLs rendered the homepage', 'Dedicated “Page not found” view.', 'func/B13-soft-404.png', 'B-21.png'],
  ['B-22', 'LOW', 'Routing · unknown link', 'An unknown tool link opened Merge PDF instead of reporting an error', 'Unknown links now show a clear “Tool not found” page; Merge PDF itself is unchanged.', 'func/B14-invalid-tool.png', 'B-22.png'],
];

const textOnly = [
  ['A-09', 'Chunk-load failure replaced the whole app with a raw module error.', 'Friendly error card with “Try again” and “Back to home”.'],
  ['B-04', 'Export endpoint answered without authentication.', 'Returns 403 — administrator privileges required.'],
  ['B-07', 'Contact confirmation exposed MS_/SMTP_ configuration.', 'Generic “we will reply by email” confirmation.'],
  ['B-14', 'Cloud import was missing from the live uploader.', 'Device + Google Drive available; Dropbox/OneDrive removed on request.'],
  ['B-15', 'Notify endpoint was callable without authentication.', 'Returns 403 — administrator privileges required.'],
  ['B-16', 'No security headers on responses.', 'nosniff, frame, referrer, permissions, COOP; CSP in production.'],
  ['B-17', 'Sitemap and robots pointed to the old run.app host.', 'Both use the public request origin.'],
  ['B-18', 'Attachment accepted any file type.', 'Type list enforced plus a 10 MB cap.'],
  ['B-20', 'An empty edit action could be queued.', 'Blocked with “Enter text before queueing an edit.”'],
  ['B-23', 'Refresh discarded files and results silently.', 'Before-unload guard protects in-progress work.'],
  ['B-24', 'Seven public pages shared the homepage title.', 'Unique titles for all seven routes.'],
  ['B-25', 'Integration status revealed configured service names.', 'Workbook/worksheet names removed from the response.'],
];

const css = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: 'DM Sans','Segoe UI',Arial,sans-serif; color: #230527; font-size: 10pt; }
  h1,h2,h3,.d { font-family: 'Plus Jakarta Sans','Segoe UI',Arial,sans-serif; }
  #flow { position:absolute; left:-9999px; top:0; width:178mm; }
  .page { width:210mm; height:297mm; position:relative; overflow:hidden; page-break-after:always; background:#fff; }
  .page:last-child { page-break-after:auto; }
  .hd { position:absolute; top:0; left:0; right:0; height:12mm; padding:0 16mm; display:flex; align-items:center; justify-content:space-between; border-bottom:0.3mm solid #E3D9E5; font-size:7pt; letter-spacing:.08em; text-transform:uppercase; color:#5D4B61; }
  .hd b { font-family:'Plus Jakarta Sans'; color:#400847; letter-spacing:.05em; }
  .bd { position:absolute; top:12mm; left:16mm; right:16mm; bottom:12mm; }
  .ft { position:absolute; bottom:0; left:0; right:0; height:12mm; padding:0 16mm; display:flex; align-items:center; justify-content:space-between; border-top:0.3mm solid #E3D9E5; font-size:7pt; color:#5D4B61; }
  .ft .dot { display:inline-block; width:1.5mm; height:1.5mm; border-radius:50%; background:#FF5A0A; margin-right:2mm; vertical-align:middle; }
  .cover { width:210mm; height:297mm; position:relative; overflow:hidden; color:#fff; background: radial-gradient(110mm 110mm at 108% 0%, rgba(231,176,222,.45), transparent 60%), linear-gradient(155deg,#4C0A55,#2C0431 60%,#1B0220); page-break-after:always; }
  .cover .inner { position:absolute; inset:0; padding:22mm 18mm 16mm; display:flex; flex-direction:column; }
  .cover .ring { position:absolute; border-radius:50%; border:0.5mm solid rgba(231,176,222,.28); }
  .stat { border:0.3mm solid rgba(231,176,222,.35); background:rgba(255,255,255,.07); border-radius:3mm; padding:3.4mm 4mm; }
  .stat .n { font-family:'Plus Jakarta Sans'; font-weight:800; font-size:22pt; line-height:1; }
  .stat .l { font-size:6.8pt; letter-spacing:.14em; text-transform:uppercase; color:rgba(255,255,255,.72); margin-top:1.2mm; }
  .pair { padding:3.4mm 0 4mm; border-bottom:1px solid #E3D9E5; }
  .pair:last-child { border-bottom:none; }
  .row { display:flex; align-items:center; gap:2mm; margin-bottom:1.4mm; }
  .id { font-family:'JetBrains Mono',Consolas,monospace; font-size:7.4pt; font-weight:700; color:#400847; background:#FAF8FB; border:0.25mm solid #E3D9E5; border-radius:1.4mm; padding:.6mm 2mm; }
  .sev { font-size:6.8pt; font-weight:800; letter-spacing:.08em; color:#fff; border-radius:1.2mm; padding:.6mm 1.8mm; }
  .area { font-size:7pt; font-weight:700; color:#400847; background:#E7B0DE55; border:0.25mm solid #40084722; border-radius:1.2mm; padding:.6mm 1.8mm; }
  .pair h2 { font-size:13pt; color:#400847; font-weight:800; line-height:1.18; margin-bottom:1mm; }
  .line { font-size:8.8pt; color:#5D4B61; margin-bottom:2.2mm; }
  .ba { display:grid; grid-template-columns:1fr 1fr; gap:3mm; }
  figure { min-width:0; }
  .imgwrap { position:relative; border:0.3mm solid #D9CFDD; border-radius:2mm; background:#FAF8FB; padding:1.2mm; }
  .imgwrap img { width:100%; max-height:66mm; object-fit:contain; display:block; background:#fff; border-radius:1.4mm; }
  .cap { display:flex; align-items:center; gap:1.6mm; margin-bottom:1.2mm; font-size:6.8pt; font-weight:800; letter-spacing:.12em; }
  .cap.before { color:#B3261E; }
  .cap.after { color:#1F7A4D; }
  .cap span { display:inline-block; width:2mm; height:2mm; border-radius:50%; background:currentColor; }
  .texts h2 { font-size:14pt; color:#400847; }
  .texts .rule { width:22mm; height:1.1mm; background:#FF5A0A; border-radius:1mm; margin:2mm 0 4mm; }
  .trow { display:grid; grid-template-columns:16mm 1fr; gap:3mm; padding:2mm 0; border-bottom:0.25mm solid #EAE2EC; font-size:9pt; }
  .trow .tid { font-family:'JetBrains Mono'; font-size:7.6pt; font-weight:700; color:#400847; }
  .trow .was { color:#5D4B61; }
  .trow .now { color:#1F4D33; }
  .trow .now b { color:#1F7A4D; }
`;

const sevColor = { HIGH: '#B3261E', MEDIUM: '#B45309', LOW: '#3F6B7D' };

const cover = `<section class="cover">
  <div class="ring" style="width:150mm;height:150mm;right:-50mm;top:-40mm;"></div>
  <div class="ring" style="width:90mm;height:90mm;right:-10mm;top:24mm;border-color:rgba(255,90,10,.35);"></div>
  <div class="inner">
    <div style="display:flex;align-items:center;justify-content:space-between;">
      <span style="font-family:'Plus Jakarta Sans';font-weight:800;font-size:16pt;letter-spacing:.06em;">HAY PDF</span>
      <span style="font-size:7pt;letter-spacing:.22em;color:rgba(255,255,255,.6);">BEFORE / AFTER · FIX VERIFICATION</span>
    </div>
    <div style="margin-top:28mm;">
      <div style="display:inline-flex;align-items:center;gap:2.6mm;background:rgba(255,255,255,.08);border:0.3mm solid rgba(231,176,222,.35);border-radius:2mm;padding:1.8mm 3.4mm;">
        <span style="width:2mm;height:2mm;border-radius:50%;background:#FF5A0A;"></span>
        <span style="font-size:7.2pt;font-weight:700;letter-spacing:.18em;color:#F4D9EF;">${pairs.length + textOnly.length} QA FINDINGS · 03 DEC 2026</span>
      </div>
      <h1 style="font-size:32pt;line-height:1.05;font-weight:800;color:#fff;margin-top:6mm;letter-spacing:-.02em;max-width:158mm;">Before &amp; After — Fix Verification</h1>
      <div style="width:28mm;height:1.4mm;background:#FF5A0A;border-radius:1mm;margin:6mm 0 4mm;"></div>
      <p style="font-size:10.5pt;line-height:1.45;color:rgba(255,255,255,.86);max-width:150mm;">Every fix shown with its original evidence and a fresh capture from the corrected build. Small, visual, and easy to scan.</p>
    </div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4mm;margin-top:10mm;">
      <div class="stat"><div class="n">${pairs.length}</div><div class="l">Before / after pairs</div></div>
      <div class="stat"><div class="n">${textOnly.length}</div><div class="l">Described in two lines</div></div>
      <div class="stat"><div class="n">${pairs.length + textOnly.length}</div><div class="l">Findings verified</div></div>
    </div>
    <div style="margin-top:8mm;">
      <div style="font-size:6.6pt;font-weight:800;letter-spacing:.18em;text-transform:uppercase;color:#E7B0DE;">Sample fixes — before / after</div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:3mm;margin-top:2mm;">
        <div><div style="font-size:6.2pt;letter-spacing:.12em;color:#FFB4A0;font-weight:800;margin-bottom:1mm;">A-01 · BEFORE</div><img src="${im('img/A1-desktop.png')}" style="width:100%;max-height:40mm;object-fit:contain;background:#fff;border:0.3mm solid rgba(255,255,255,.35);border-radius:1.6mm;"></div>
        <div><div style="font-size:6.2pt;letter-spacing:.12em;color:#8FE0B0;font-weight:800;margin-bottom:1mm;">A-01 · AFTER</div><img src="${im(path.join(AFTER,'A-01.png'))}" style="width:100%;max-height:40mm;object-fit:contain;background:#fff;border:0.3mm solid rgba(255,255,255,.35);border-radius:1.6mm;"></div>
        <div><div style="font-size:6.2pt;letter-spacing:.12em;color:#FFB4A0;font-weight:800;margin-bottom:1mm;">B-01 · BEFORE</div><img src="${im('img/B01-strip.png')}" style="width:100%;max-height:34mm;object-fit:contain;background:#fff;border:0.3mm solid rgba(255,255,255,.35);border-radius:1.6mm;"></div>
        <div><div style="font-size:6.2pt;letter-spacing:.12em;color:#8FE0B0;font-weight:800;margin-bottom:1mm;">B-01 · AFTER</div><img src="${im(path.join(AFTER,'B-01.png'))}" style="width:100%;max-height:34mm;object-fit:contain;background:#fff;border:0.3mm solid rgba(255,255,255,.35);border-radius:1.6mm;"></div>
      </div>
    </div>
    <div style="margin-top:auto;border-top:0.3mm solid rgba(231,176,222,.3);padding-top:4mm;display:flex;justify-content:space-between;font-size:7pt;color:rgba(255,255,255,.7);letter-spacing:.06em;">
      <span>Prepared by HAY PDF QA · 03 December 2026</span><span>Confidential</span>
    </div>
  </div>
</section>`;

const pairHtml = ([id, sev, area, was, now, before, afterFile]) => {
  const b = im(before);
  const a = im(path.join(AFTER, afterFile));
  return `<section class="pair">
    <div class="row"><span class="id">${id}</span><span class="sev" style="background:${sevColor[sev]}">${sev}</span><span class="area">${area}</span></div>
    <h2>${was}</h2>
    <p class="line"><b style="color:#1F7A4D;">Now:</b> ${now}</p>
    <div class="ba">
      <figure><div class="cap before"><span></span>BEFORE</div><div class="imgwrap"><img src="${b}" alt=""></div></figure>
      <figure><div class="cap after"><span></span>AFTER</div><div class="imgwrap"><img src="${a}" alt=""></div></figure>
    </div>
  </section>`;
};

const textBlock = `<section class="texts">
  <div style="font-size:7.4pt;font-weight:800;letter-spacing:.2em;text-transform:uppercase;color:#FF5A0A;">Also fixed</div>
  <h2 style="margin-top:1.6mm;">Findings described in two lines</h2>
  <div class="rule"></div>
  ${textOnly.map(([id, was, now]) => `<div class="trow"><span class="tid">${id}</span><div><div class="was">${was}</div><div class="now"><b>Now:</b> ${now}</div></div></div>`).join('')}
</section>`;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>HAY PDF — Before & After Fix Verification</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Plus+Jakarta+Sans:wght@600;700;800&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet">
<style>${css}</style></head><body>
${cover}
<div id="flow">${pairs.map(pairHtml).join('')}${textBlock}</div>
<div id="pages"></div>
<script>
(async () => {
  await document.fonts.ready;
  const imgs = [...document.querySelectorAll('#flow img')];
  await Promise.all(imgs.map(i => i.complete ? Promise.resolve() : new Promise(r => { i.onload=r; i.onerror=r; })));
  const H=1123, HEAD=45, FOOT=45, PAD=6, usable=H-HEAD-FOOT-PAD*2;
  const flow=document.getElementById('flow'), host=document.getElementById('pages');
  const blocks=[...flow.children]; let page, body, y=0;
  const newPage=()=>{ page=document.createElement('section'); page.className='page';
    page.innerHTML='<div class="hd"><span><b>HAY PDF</b> · BEFORE / AFTER FIX VERIFICATION</span><span>Confidential</span></div><div class="bd"></div><div class="ft"><span><span class="dot"></span>HAY PDF — Fix Verification</span><span class="pnum"></span></div>';
    host.appendChild(page); body=page.querySelector('.bd'); y=0; };
  newPage();
  for(const b of blocks){ const h=b.getBoundingClientRect().height+4; if(y>0 && y+h>usable){ newPage(); } body.appendChild(b); y+=h; }
  const total=host.children.length;
  [...host.children].forEach((p,i)=>p.querySelector('.pnum').textContent='Page '+(i+2)+' of '+(total+1));
  window.__paginated=true;
})();
</script></body></html>`;

const outDir = path.join(ROOT, 'qa/reports2');
fs.writeFileSync(path.join(outDir, 'HAY-PDF_Before_After_Fix_Verification.html'), html);
console.log('html written', pairs.length, 'pairs', textOnly.length, 'text');

const page = await browser.newPage();
await page.setViewportSize({ width: 1200, height: 1600 });
await page.goto('file:///' + path.join(outDir, 'HAY-PDF_Before_After_Fix_Verification.html').replace(/\\/g, '/'), { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction('window.__paginated === true', null, { timeout: 60000 });
await page.waitForTimeout(800);
const info = await page.evaluate(() => {
  const pages = [...document.querySelectorAll('.page')];
  const bad = [];
  for (const p of pages) { const bd = p.querySelector('.bd'); if (bd.scrollHeight > bd.clientHeight + 2) bad.push({ page: pages.indexOf(p) + 1, over: bd.scrollHeight - bd.clientHeight }); }
  return { pages: pages.length, bad };
});
console.log(JSON.stringify(info));
await page.emulateMedia({ media: 'print' });
const pdfPath = path.join(outDir, 'HAY-PDF_Before_After_Fix_Verification.pdf');
await page.pdf({ path: pdfPath, format: 'A4', printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
console.log('pdf', pdfPath, (fs.statSync(pdfPath).size / 1048576).toFixed(1) + 'MB');
await browser.close();