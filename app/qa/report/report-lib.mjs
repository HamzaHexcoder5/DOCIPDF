import fs from 'fs';
import path from 'path';

export const EV = 'D:/QA/hay-pdf (3)/qa/artifacts';

export const color = {
  eggplant: '#400847',
  plum: '#230527',
  orchid: '#E7B0DE',
  orange: '#FF5A0A',
  cream: '#FAF8FB',
  ink: '#5D4B61',
  green: '#1F7A4D',
  red: '#B3261E',
};

export const img = (rel) => {
  const p = path.join(EV, rel);
  if (!fs.existsSync(p)) return null;
  return 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
};

const severityStyle = {
  Critical: { bg: '#7F1D1D', label: 'CRITICAL' },
  High: { bg: '#B3261E', label: 'HIGH' },
  Medium: { bg: '#B45309', label: 'MEDIUM' },
  Low: { bg: '#3F6B7D', label: 'LOW' },
};

export const css = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: 'DM Sans', 'Segoe UI', Arial, sans-serif; color: ${color.plum}; background: #fff; font-size: 11pt; line-height: 1.38; }
  h1, h2, h3, h4, .display { font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif; }
  .page { width: 210mm; height: 297mm; position: relative; overflow: hidden; page-break-after: always; background: #fff; }
  .page:last-child { page-break-after: auto; }
  .content { position: absolute; top: 17mm; left: 14mm; right: 14mm; bottom: 14mm; }
  .hdr { position: absolute; top: 0; left: 0; right: 0; height: 12mm; padding: 0 14mm; display: flex; align-items: center; justify-content: space-between; border-bottom: 0.4mm solid rgba(64,8,71,.14); font-size: 7.5pt; color: ${color.ink}; letter-spacing: .02em; }
  .hdr .brand { font-family: 'Plus Jakarta Sans', 'Segoe UI'; font-weight: 800; color: ${color.eggplant}; font-size: 9pt; letter-spacing: .04em; }
  .ftr { position: absolute; bottom: 0; left: 0; right: 0; height: 10mm; padding: 0 14mm; display: flex; align-items: center; justify-content: space-between; border-top: 0.3mm solid rgba(64,8,71,.14); font-size: 7pt; color: ${color.ink}; }
  .ftr .dot { display: inline-block; width: 1.6mm; height: 1.6mm; border-radius: 50%; background: ${color.orange}; margin-right: 2mm; vertical-align: middle; }
  .kicker { font-size: 8pt; font-weight: 700; letter-spacing: .18em; text-transform: uppercase; color: ${color.orange}; }
  h1 { font-size: 16pt; color: ${color.eggplant}; font-weight: 800; letter-spacing: -.01em; }
  h2 { font-size: 14pt; color: ${color.eggplant}; font-weight: 800; line-height: 1.2; }
  h3 { font-size: 12pt; color: ${color.eggplant}; font-weight: 700; }
  .muted { color: ${color.ink}; }
  .small { font-size: 8.5pt; }
  .mono { font-family: 'JetBrains Mono', Consolas, monospace; }
  .rule { height: 1.2mm; width: 26mm; background: ${color.orange}; border-radius: 1mm; margin: 3mm 0 5mm; }
  table { width: 100%; border-collapse: collapse; font-size: 8.6pt; }
  th { text-align: left; font-family: 'Plus Jakarta Sans'; font-weight: 700; font-size: 8pt; letter-spacing: .04em; text-transform: uppercase; color: ${color.eggplant}; background: ${color.orchid}66; padding: 2.4mm 3mm; border: 0.25mm solid rgba(64,8,71,.18); }
  td { padding: 1.9mm 3mm; border: 0.25mm solid rgba(64,8,71,.14); vertical-align: top; }
  tr:nth-child(even) td { background: ${color.cream}; }
  .tag { display: inline-block; padding: 0.9mm 2.6mm; border-radius: 1.6mm; font-size: 7.4pt; font-weight: 800; letter-spacing: .08em; color: #fff; }
  .chip { display: inline-block; padding: 0.8mm 2.4mm; border-radius: 1.6mm; font-size: 7.6pt; font-weight: 700; color: ${color.eggplant}; background: ${color.orchid}55; border: 0.25mm solid rgba(64,8,71,.14); }
  .card { border: 0.25mm solid rgba(64,8,71,.14); border-radius: 3mm; background: #fff; }
  .banner { background: linear-gradient(120deg, ${color.eggplant}, ${color.plum}); color: #fff; border-radius: 3mm; padding: 4mm 5mm; }
  .banner .small { color: rgba(255,255,255,.78); }
  .numlist { list-style: none; counter-reset: s; }
  .numlist li { position: relative; padding-left: 7mm; margin-bottom: 1.6mm; font-size: 9.4pt; }
  .numlist li::before { counter-increment: s; content: counter(s); position: absolute; left: 0; top: 0.2mm; width: 4.6mm; height: 4.6mm; border-radius: 50%; background: ${color.eggplant}; color: #fff; font: 800 7.6pt/4.6mm 'Plus Jakarta Sans'; text-align: center; }
  .exp, .act { border-left: 1.4mm solid; padding: 2.4mm 3mm; border-radius: 0 2mm 2mm 0; font-size: 9pt; }
  .exp { border-color: ${color.green}; background: #EFF7F1; }
  .act { border-color: ${color.red}; background: #FBEEED; }
  .label { font-size: 7.2pt; font-weight: 800; letter-spacing: .12em; text-transform: uppercase; color: ${color.ink}; }
  .grid2 { display: grid; grid-template-columns: 1fr 88mm; gap: 6mm; }
  .shotframe { border: 0.3mm solid rgba(64,8,71,.2); border-radius: 2.5mm; overflow: hidden; background: ${color.cream}; }
  .shotframe img { width: 100%; max-height: 78mm; object-fit: contain; display: block; background: #fff; }
  .caption { font-size: 7.4pt; color: ${color.ink}; padding: 1.6mm 2mm; background: ${color.cream}; border-top: 0.25mm solid rgba(64,8,71,.12); }
  .metatiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 3mm; }
  .tile { border: 0.25mm solid rgba(64,8,71,.14); border-radius: 2.5mm; padding: 3mm; background: ${color.cream}; }
  .tile .v { font-family: 'Plus Jakarta Sans'; font-weight: 800; font-size: 15pt; color: ${color.eggplant}; }
  .tile .k { font-size: 7.4pt; color: ${color.ink}; letter-spacing: .04em; text-transform: uppercase; font-weight: 700; }
  .bullet { padding-left: 4mm; position: relative; font-size: 9pt; margin-bottom: 1.2mm; }
  .bullet::before { content: ''; position: absolute; left: 0; top: 1.9mm; width: 1.5mm; height: 1.5mm; border-radius: 50%; background: ${color.orange}; }
  .cover { position: relative; width: 210mm; height: 297mm; overflow: hidden; background: radial-gradient(120mm 120mm at 108% 4%, rgba(231,176,222,.4), transparent 60%), radial-gradient(90mm 90mm at 0% 100%, rgba(255,90,10,.18), transparent 60%), linear-gradient(150deg, #4B0A54 0%, #2B0430 58%, #1D0222 100%); color: #fff; }
  .cover .inner { position: absolute; inset: 0; padding: 26mm 20mm 20mm; display: flex; flex-direction: column; }
  .cover .ring { position: absolute; border-radius: 50%; border: 0.5mm solid rgba(231,176,222,.28); }
  .scorebadge { display: inline-flex; align-items: center; gap: 4mm; }
  .grade { width: 17mm; height: 17mm; border-radius: 4mm; background: ${color.eggplant}; color: #fff; font-family: 'Plus Jakarta Sans'; font-weight: 800; font-size: 22pt; display: flex; align-items: center; justify-content: center; }
  .sevtile { border-radius: 2.5mm; padding: 3.2mm 3.6mm; color: #fff; }
  .sevtile .n { font-family: 'Plus Jakarta Sans'; font-weight: 800; font-size: 18pt; line-height: 1; }
  .sevtile .l { font-size: 7.4pt; letter-spacing: .1em; text-transform: uppercase; opacity: .9; font-weight: 700; margin-top: 1.2mm; }
  .issuehead { display: flex; align-items: center; gap: 2.5mm; margin-bottom: 2.5mm; }
  .metarow { display: grid; grid-template-columns: 1.3fr 1fr .7fr; gap: 3mm; border: 0.25mm solid rgba(64,8,71,.14); border-radius: 2.5mm; padding: 3mm 3.5mm; background: ${color.cream}; margin-bottom: 4mm; }
  .metarow .k { font-size: 6.9pt; letter-spacing: .1em; text-transform: uppercase; color: ${color.ink}; font-weight: 800; margin-bottom: .6mm; }
  .metarow .v { font-size: 8.2pt; color: ${color.eggplant}; word-break: break-word; }
  .footerline { position: absolute; bottom: 14mm; left: 14mm; right: 14mm; }
`;

export const logo = (h = 9, light = false) => `
<svg width="${h * 4.1}mm" height="${h}mm" viewBox="0 0 164 40" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="6" width="30" height="30" rx="7" fill="#E7B0DE"/>
  <path d="M8 10h10l6 6v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V12a2 2 0 0 1 2-2Z" fill="#fff" stroke="#400847" stroke-width="2.2" stroke-linejoin="round"/>
  <path d="M18 10v6h6Z" fill="#FF5A0A" stroke="#400847" stroke-width="1.8" stroke-linejoin="round"/>
  <path d="M10.5 28 14 19l3.5 9M11.7 25.2h4.6" fill="none" stroke="#400847" stroke-width="2" stroke-linecap="round"/>
  <text x="40" y="29" font-family="'Plus Jakarta Sans','Segoe UI',Arial" font-weight="800" font-size="22" letter-spacing="1.5" fill="${light ? '#fff' : '#400847'}">HAY PDF</text>
</svg>`;

export function pageShell({ title, pageNo, total, body, footerLeft = 'HAY PDF — Confidential QA Report' }) {
  return `<section class="page">
    <div class="hdr"><span class="brand">${title}</span><span>Prepared by Qoder AI QA Agency</span></div>
    <div class="content">${body}</div>
    <div class="ftr"><span><span class="dot"></span>${footerLeft}</span><span>Page ${pageNo} of ${total}</span></div>
  </section>`;
}

export function coverPage({ docTitle, subtitle, docNumber, date, version, tagline }) {
  return `<section class="cover">
    <div class="ring" style="width:150mm;height:150mm;right:-55mm;top:-45mm;"></div>
    <div class="ring" style="width:95mm;height:95mm;right:-20mm;top:20mm;border-color:rgba(255,90,10,.35);"></div>
    <div class="ring" style="width:60mm;height:60mm;left:-25mm;bottom:35mm;border-color:rgba(231,176,222,.22);"></div>
    <div class="inner">
      <div style="display:flex;align-items:center;justify-content:space-between;">
        ${logo(10, true)}
        <span style="font:700 8pt 'DM Sans';letter-spacing:.22em;color:rgba(255,255,255,.65)">CONFIDENTIAL QA AUDIT</span>
      </div>
      <div style="margin-top:34mm;">
        <div style="display:inline-flex;align-items:center;gap:3mm;background:rgba(255,255,255,.09);border:0.3mm solid rgba(231,176,222,.35);border-radius:2mm;padding:2.4mm 4mm;">
          <span style="width:2.2mm;height:2.2mm;border-radius:50%;background:#FF5A0A;"></span>
          <span style="font:700 8pt 'DM Sans';letter-spacing:.2em;text-transform:uppercase;color:#F4D9EF">Report ${docNumber} · HAY PDF Professional QA Audit</span>
        </div>
        <h1 style="font-family:'Plus Jakarta Sans';font-size:31pt;line-height:1.08;font-weight:800;color:#fff;margin-top:7mm;max-width:150mm;letter-spacing:-.02em;">${docTitle}</h1>
        <div style="width:36mm;height:1.6mm;background:#FF5A0A;border-radius:1mm;margin:7mm 0 5mm;"></div>
        <p style="font-size:13pt;color:rgba(255,255,255,.86);max-width:130mm;font-weight:500;">${subtitle}</p>
        <p style="font-size:10pt;color:rgba(231,176,222,.9);margin-top:5mm;max-width:135mm;">${tagline}</p>
      </div>
      <div style="margin-top:auto;">
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:5mm;border-top:0.3mm solid rgba(231,176,222,.3);padding-top:6mm;">
          <div><div style="font:700 7pt 'DM Sans';letter-spacing:.16em;color:rgba(231,176,222,.75);text-transform:uppercase;">Date</div><div style="font:700 10pt 'Plus Jakarta Sans';margin-top:1.6mm;">${date}</div></div>
          <div><div style="font:700 7pt 'DM Sans';letter-spacing:.16em;color:rgba(231,176,222,.75);text-transform:uppercase;">Version</div><div style="font:700 10pt 'Plus Jakarta Sans';margin-top:1.6mm;">${version}</div></div>
          <div><div style="font:700 7pt 'DM Sans';letter-spacing:.16em;color:rgba(231,176,222,.75);text-transform:uppercase;">Target</div><div style="font:700 10pt 'Plus Jakarta Sans';margin-top:1.6mm;">hay-pdf.ai.studio</div></div>
          <div><div style="font:700 7pt 'DM Sans';letter-spacing:.16em;color:rgba(231,176,222,.75);text-transform:uppercase;">Prepared by</div><div style="font:700 10pt 'Plus Jakarta Sans';margin-top:1.6mm;">Qoder AI QA Agency</div></div>
        </div>
      </div>
    </div>
  </section>`;
}

export function summaryTable(issues, groups) {
  const rows = [];
  for (const [g, ids] of Object.entries(groups)) {
    const groupIssues = issues.filter((i) => ids.includes(i.id));
    if (!groupIssues.length) continue;
    rows.push(`<tr><td colspan="4" style="background:${color.eggplant};color:#fff;font:800 7.6pt 'Plus Jakarta Sans';letter-spacing:.1em;text-transform:uppercase;padding:2mm 3mm;">${g}</td></tr>`);
    for (const i of groupIssues) {
      const s = severityStyle[i.severity];
      rows.push(`<tr><td class="mono" style="font-size:8pt;white-space:nowrap;">${i.id}</td><td style="font-size:8.4pt;">${i.title}</td><td><span class="tag" style="background:${s.bg}">${s.label}</span></td><td style="font-size:8.4pt;white-space:nowrap;">${i.status || 'Open'}</td></tr>`);
    }
  }
  return `<table><thead><tr><th style="width:20mm">ID</th><th>Title</th><th style="width:22mm">Severity</th><th style="width:22mm">Status</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

export function issuePage(issue, pageNo, total, reportTitle) {
  const s = severityStyle[issue.severity];
  const images = (issue.images || []).map((im) => {
    const src = img(im.file);
    if (!src) return '';
    return `<div style="margin-bottom:2.5mm;"><div class="shotframe"><img src="${src}" alt=""><div class="caption">${im.caption}</div></div></div>`;
  }).join('');

  const metrics = issue.metrics ? `<div class="metatiles" style="margin:3mm 0;">${issue.metrics.map((m) => `<div class="tile"><div class="v">${m.v}</div><div class="k">${m.k}</div></div>`).join('')}</div>` : '';

  const body = `
    <div class="issuehead">
      <span class="chip mono" style="font-size:8pt;letter-spacing:.06em;">${issue.id}</span>
      <span class="tag" style="background:${s.bg}">${s.label}</span>
      <span class="chip">${issue.category}</span>
    </div>
    <h2>${issue.title}</h2>
    <div class="metarow">
      <div><div class="k">Page / URL</div><div class="v mono">${issue.url}</div></div>
      <div><div class="k">Device / Browser</div><div class="v">${issue.device}</div></div>
      <div><div class="k">Found</div><div class="v">${issue.date || '30 Nov 2026'}</div></div>
    </div>
    <div class="grid2">
      <div>
        <div class="label" style="margin-bottom:1.6mm;">Steps to reproduce</div>
        <ol class="numlist">${issue.steps.map((st) => `<li>${st}</li>`).join('')}</ol>
        <div style="margin-top:3.2mm;" class="exp"><span class="label" style="color:${color.green}">Expected</span><div style="margin-top:.8mm;">${issue.expected}</div></div>
        <div style="margin-top:2.2mm;" class="act"><span class="label" style="color:${color.red}">Actual</span><div style="margin-top:.8mm;">${issue.actual}</div></div>
        ${metrics}
      </div>
      <div>
        <div class="label" style="margin-bottom:1.6mm;">Visual proof</div>
        ${images || `<div class="shotframe" style="padding:6mm;font-size:8.5pt;color:${color.ink};">Evidence captured during automated audit; see summary table and methodology for measurement sources.</div>`}
      </div>
    </div>
    ${issue.technical ? `<div class="card" style="padding:3mm 3.4mm;margin-top:3mm;background:${color.cream};"><div class="label">Console / network / measured data</div><div class="mono" style="font-size:7.8pt;margin-top:1.2mm;color:${color.eggplant};word-break:break-word;">${issue.technical}</div></div>` : ''}
    <div class="grid2" style="margin-top:3mm;">
      <div><div class="label">Root cause (from source)</div><div style="font-size:8.8pt;margin-top:1.2mm;">${issue.rootCause}</div></div>
      <div><div class="label">Suggested fix</div><div style="font-size:8.8pt;margin-top:1.2mm;">${issue.fix}</div></div>
    </div>
  `;
  return pageShell({ title: reportTitle, pageNo, total, body });
}

export function writeHtmlAndPdf(html, baseName) {
  const outDir = 'D:/QA/hay-pdf (3)/qa/reports';
  fs.mkdirSync(outDir, { recursive: true });
  const htmlPath = path.join(outDir, baseName + '.html');
  fs.writeFileSync(htmlPath, html);
  return htmlPath;
}