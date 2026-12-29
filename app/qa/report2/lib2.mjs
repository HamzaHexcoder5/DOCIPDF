import fs from 'fs';
import path from 'path';

export const ROOTS = ['D:/QA/hay-pdf (3)/qa/artifacts3', 'D:/QA/hay-pdf (3)/qa/artifacts2', 'D:/QA/hay-pdf (3)/qa/artifacts'];
export const im = (rel) => {
  for (const r of ROOTS) {
    const p = path.join(r, rel);
    if (fs.existsSync(p)) return 'data:image/png;base64,' + fs.readFileSync(p).toString('base64');
  }
  return null;
};

export const C = { ink: '#230527', grape: '#400847', orchid: '#E7B0DE', orange: '#FF5A0A', cream: '#FAF8FB', grey: '#5D4B61', red: '#B3261E', amber: '#B45309', teal: '#3F6B7D' };
const SEV = { Critical: '#7F1D1D', High: '#B3261E', Medium: '#B45309', Low: '#3F6B7D' };

export const css = `
  @page { size: A4; margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  body { font-family: 'DM Sans', 'Segoe UI', Arial, sans-serif; color: ${C.ink}; font-size: 10pt; line-height: 1.34; }
  h1,h2,h3,h4,.d { font-family: 'Plus Jakarta Sans', 'Segoe UI', Arial, sans-serif; }
  #flow { position: absolute; left: -9999px; top: 0; width: 178mm; }
  .page { width: 210mm; height: 297mm; position: relative; overflow: hidden; page-break-after: always; background: #fff; }
  .page:last-child { page-break-after: auto; }
  .hd { position: absolute; top: 0; left: 0; right: 0; height: 13mm; padding: 0 16mm; display: flex; align-items: center; justify-content: space-between; border-bottom: 0.3mm solid #E3D9E5; font-size: 7.2pt; letter-spacing: .06em; color: ${C.grey}; text-transform: uppercase; }
  .hd b { font-family: 'Plus Jakarta Sans'; font-weight: 800; color: ${C.grape}; letter-spacing: .04em; }
  .bd { position: absolute; top: 13mm; left: 16mm; right: 16mm; bottom: 13mm; }
  .ft { position: absolute; bottom: 0; left: 0; right: 0; height: 13mm; padding: 0 16mm; display: flex; align-items: center; justify-content: space-between; border-top: 0.3mm solid #E3D9E5; font-size: 7pt; color: ${C.grey}; }
  .ft .dot { display: inline-block; width: 1.5mm; height: 1.5mm; border-radius: 50%; background: ${C.orange}; margin-right: 2mm; vertical-align: middle; }
  .kicker { font-size: 7.4pt; font-weight: 800; letter-spacing: .2em; text-transform: uppercase; color: ${C.orange}; }
  h1 { font-size: 16pt; color: ${C.grape}; font-weight: 800; letter-spacing: -.015em; line-height: 1.15; }
  h2 { font-size: 14pt; color: ${C.grape}; font-weight: 800; line-height: 1.2; letter-spacing: -.01em; }
  h3 { font-size: 11pt; color: ${C.grape}; font-weight: 700; }
  .rule { width: 22mm; height: 1.1mm; background: ${C.orange}; border-radius: 1mm; margin: 2.4mm 0 4mm; }
  .muted { color: ${C.grey}; }
  .small { font-size: 8.2pt; }
  .tiny { font-size: 7.2pt; }
  .mono { font-family: 'JetBrains Mono', Consolas, monospace; }
  table { width: 100%; border-collapse: collapse; font-size: 7.9pt; }
  th { text-align: left; font-family: 'Plus Jakarta Sans'; font-weight: 800; font-size: 7.2pt; letter-spacing: .07em; text-transform: uppercase; color: #fff; background: ${C.grape}; padding: 1.8mm 2.4mm; }
  td { padding: 1.22mm 2.4mm; border-bottom: 0.25mm solid #EAE2EC; vertical-align: top; }
  tr:nth-child(even) td { background: ${C.cream}; }
  .chip { display: inline-block; padding: 0.7mm 2mm; border-radius: 1.4mm; font-size: 6.9pt; font-weight: 800; letter-spacing: .08em; color: #fff; }
  .tagv { display: inline-block; padding: 0.7mm 2.2mm; border-radius: 1.4mm; font-size: 6.9pt; font-weight: 800; letter-spacing: .06em; color: ${C.grape}; background: ${C.orchid}55; border: 0.25mm solid ${C.grape}22; }
  .issue { padding: 2.6mm 0 2.8mm; border-bottom: 1px solid #D9CFDD; }
  .issue:last-child { border-bottom: none; }
  .bd > section + section { margin-top: 4mm; padding-top: 3.6mm; border-top: 1px solid #E6DEE8; }
  .ihead { display: flex; align-items: center; gap: 2mm; margin-bottom: 1.6mm; }
  .ihead .id { font-family: 'JetBrains Mono'; font-weight: 700; font-size: 7.6pt; color: ${C.grape}; background: ${C.cream}; border: 0.25mm solid #E3D9E5; padding: 0.6mm 2mm; border-radius: 1.4mm; }
  .ihead .sp { margin-left: auto; font-size: 7pt; color: ${C.grey}; letter-spacing: .04em; }
  .issue h2 { margin-bottom: 1.8mm; }
  .ishots { display: flex; justify-content: center; gap: 3mm; margin: 1.6mm 0 2.4mm; align-items: flex-start; }
  .ishots.single figure { width: 112mm; }
  .ishots.two figure { width: 50%; }
  .ishots figure { margin: 0; min-width: 0; }
  .ishots.single img { max-height: 46mm; }
  .ishots.two img { max-height: 46mm; }
  .ibody { display: none; }
  .kv { margin-bottom: 1mm; font-size: 12pt; }
  .kv b { font-family: 'Plus Jakarta Sans'; font-size: 8pt; letter-spacing: .1em; text-transform: uppercase; color: ${C.grey}; display: block; margin-bottom: .3mm; }
  .exp, .act { padding: 1.6mm 2.6mm; border-radius: 0 1.6mm 1.6mm 0; font-size: 12pt; margin-top: 1.6mm; }
  .exp { border-left: 1.2mm solid #1F7A4D; background: #F0F7F2; }
  .act { border-left: 1.2mm solid ${C.red}; background: #FBEEED; }
  .exp b, .act b { font-family: 'Plus Jakarta Sans'; font-size: 8pt; letter-spacing: .08em; text-transform: uppercase; display: inline; margin-right: 2.5mm; }
  .fix { margin-top: 1.4mm; font-size: 8pt; background: ${C.cream}; border: 0.25mm solid #E3D9E5; border-radius: 1.6mm; padding: 1.8mm 2.4mm; }
  .fix b { color: ${C.grape}; font-size: 6.8pt; letter-spacing: .1em; text-transform: uppercase; display: block; margin-bottom: .4mm; font-family: 'Plus Jakarta Sans'; }
  .metrics { display: flex; gap: 1.6mm; margin-top: 1.2mm; flex-wrap: wrap; }
  .metric { border: 0.25mm solid #E3D9E5; border-radius: 1.2mm; padding: .6mm 1.6mm; background: #fff; display: inline-flex; gap: 1.4mm; align-items: baseline; }
  .metric .v { font-family: 'Plus Jakarta Sans'; font-weight: 800; font-size: 8.4pt; color: ${C.grape}; }
  .metric .k { font-size: 6.4pt; color: ${C.grey}; letter-spacing: .04em; text-transform: uppercase; }
  figure { margin-bottom: 2mm; }
  figure:last-child { margin-bottom: 0; }
  figure img { width: 100%; max-height: 60mm; object-fit: contain; display: block; border: 0.3mm solid #D9CFDD; border-radius: 1.8mm; background: #fff; }
  .dense figure img { max-height: 44mm; }
  .shots.two { display: grid; grid-template-columns: 1fr 1fr; gap: 2mm; }
  .shots figure { min-width: 0; }
  .shots.two figure { min-width: 0; overflow: hidden; }
  
  .shots.two figcaption { min-height: 6mm; }
  figcaption { font-size: 6.6pt; line-height: 1.25; color: ${C.grey}; margin-top: .8mm; max-width: 100%; overflow-wrap: anywhere; }
  .evrow { display: grid; grid-template-columns: 1fr 1fr; gap: 2.4mm; }
  .evrow figure img { max-height: 47mm; object-fit: contain; }
  .evrow .narrow img { max-height: 47mm; }
  .panel { border: 0.3mm solid #D9CFDD; border-radius: 2mm; background: ${C.cream}; padding: 2.6mm 3mm; margin-top: 2mm; }
  .panel .label { font-size: 6.8pt; letter-spacing: .12em; text-transform: uppercase; font-weight: 800; color: ${C.grey}; margin-bottom: 1mm; }
  .code { font-family: 'JetBrains Mono'; font-size: 7.2pt; line-height: 1.5; color: ${C.grape}; white-space: pre-wrap; word-break: break-word; }
  .rowline { display: flex; gap: 4mm; justify-content: space-between; align-items: baseline; border-bottom: 0.25mm dashed #E3D9E5; padding: .8mm 0; font-size: 8pt; }
  .rowline span:first-child { flex: 1 1 auto; min-width: 0; padding-right: 3mm; }
  .rowline span:last-child { flex: 0 0 auto; text-align: right; word-break: break-word; }
  .rowline:last-child { border-bottom: none; }
  .verdict { display: inline-block; white-space: nowrap; font-size: 6.8pt; font-weight: 800; letter-spacing: .06em; padding: .6mm 1.8mm; border-radius: 1.2mm; color: #fff; background: ${C.red}; }
  .ok { background: #1F7A4D; }
  .sumtable td:first-child { font-family: 'JetBrains Mono'; font-size: 7.4pt; font-weight: 700; white-space: nowrap; }
  .grouprow td { background: ${C.grape} !important; color: #fff; font-family: 'Plus Jakarta Sans'; font-weight: 800; font-size: 7pt; letter-spacing: .12em; text-transform: uppercase; padding: 1.6mm 2.4mm; }
  .cover { width: 210mm; height: 297mm; position: relative; overflow: hidden; color: #fff; background: radial-gradient(120mm 120mm at 110% -4%, rgba(231,176,222,.42), transparent 62%), radial-gradient(80mm 80mm at -8% 102%, rgba(255,90,10,.22), transparent 60%), linear-gradient(155deg, #4C0A55 0%, #2C0431 55%, #1B0220 100%); page-break-after: always; }
  .cover .inner { position: absolute; inset: 0; padding: 20mm 18mm 16mm; display: flex; flex-direction: column; }
  .cover .ring { position: absolute; border-radius: 50%; border: 0.5mm solid rgba(231,176,222,.25); }
  .cover .stat { border: 0.3mm solid rgba(231,176,222,.32); background: rgba(255,255,255,.06); border-radius: 3mm; padding: 3mm 3.6mm; }
  .cover .stat .n { font-family: 'Plus Jakarta Sans'; font-weight: 800; font-size: 20pt; line-height: 1; }
  .cover .stat .l { font-size: 6.8pt; letter-spacing: .14em; text-transform: uppercase; color: rgba(255,255,255,.72); margin-top: 1.2mm; }
  .cover .shot { border-radius: 2.4mm; overflow: hidden; border: 0.4mm solid rgba(255,255,255,.35); }
  .cover .shot img { width: 100%; display: block; }
  .cover .shot .cap { font-size: 6.4pt; padding: 1.2mm 2mm; background: rgba(0,0,0,.25); color: rgba(255,255,255,.85); }
  .tocrow { display: flex; justify-content: space-between; font-size: 9pt; padding: 1.4mm 0; border-bottom: 0.25mm solid #EAE2EC; }
  .tocrow span:last-child { color: ${C.grey}; font-family: 'JetBrains Mono'; font-size: 8pt; }
`;

export const logo = (h = 8.4, light = true) => `<svg width="${h * 4.2}mm" height="${h}mm" viewBox="0 0 168 40" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="5" width="31" height="31" rx="7.5" fill="#E7B0DE"/>
  <path d="M8.6 10.4h9.8l6 6v13.2a2 2 0 0 1-2 2H8.6a2 2 0 0 1-2-2V12.4a2 2 0 0 1 2-2Z" fill="#fff" stroke="#400847" stroke-width="2.1" stroke-linejoin="round"/>
  <path d="M18.4 10.4v6h6Z" fill="#FF5A0A" stroke="#400847" stroke-width="1.7" stroke-linejoin="round"/>
  <path d="M10.8 28.2 14.2 19.4l3.4 8.8M12 25.4h4.4" fill="none" stroke="#400847" stroke-width="1.9" stroke-linecap="round"/>
  <text x="40" y="29" font-family="'Plus Jakarta Sans','Segoe UI',Arial" font-weight="800" font-size="22" letter-spacing="1.4" fill="${light ? '#fff' : '#400847'}">HAY PDF</text>
</svg>`;

export const cover = ({ kicker, title, sub, stats, inside, strip, date, version, target, docNo, priority }) => `
<section class="cover">
  <div class="ring" style="width:150mm;height:150mm;right:-52mm;top:-44mm;"></div>
  <div class="ring" style="width:92mm;height:92mm;right:-14mm;top:18mm;border-color:rgba(255,90,10,.35);"></div>
  <div class="ring" style="width:64mm;height:64mm;left:-24mm;bottom:40mm;border-color:rgba(231,176,222,.2);"></div>
  <div class="inner">
    <div style="display:flex;align-items:center;justify-content:space-between;">
      ${logo(8.4, true)}
      <span style="font:700 7pt 'DM Sans';letter-spacing:.22em;color:rgba(255,255,255,.6)">CONFIDENTIAL · QA AUDIT</span>
    </div>
    <div style="margin-top:16mm;">
      <div style="display:inline-flex;align-items:center;gap:2.6mm;background:rgba(255,255,255,.08);border:0.3mm solid rgba(231,176,222,.35);border-radius:2mm;padding:1.8mm 3.4mm;">
        <span style="width:2mm;height:2mm;border-radius:50%;background:#FF5A0A;"></span>
        <span style="font:700 7.2pt 'DM Sans';letter-spacing:.18em;text-transform:uppercase;color:#F4D9EF">${kicker}</span>
      </div>
      <h1 style="font-family:'Plus Jakarta Sans';font-size:33pt;line-height:1.03;font-weight:800;color:#fff;margin-top:6mm;letter-spacing:-.02em;max-width:160mm;">${title}</h1>
      <div style="width:30mm;height:1.4mm;background:#FF5A0A;border-radius:1mm;margin:6mm 0 4mm;"></div>
      <p style="font-size:11pt;line-height:1.4;color:rgba(255,255,255,.86);max-width:150mm;">${sub}</p>
    </div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:3mm;margin-top:9mm;">
      ${stats.map((s) => `<div class="stat"><div class="n">${s.n}</div><div class="l">${s.l}</div></div>`).join('')}
    </div>
    <div style="display:grid;grid-template-columns:1.05fr .95fr;gap:8mm;margin-top:8mm;">
      <div>
        <div style="font:800 7pt 'DM Sans';letter-spacing:.18em;text-transform:uppercase;color:#E7B0DE;margin-bottom:2mm;">Inside this report</div>
        ${inside.map((t) => `<div style="display:flex;gap:2.4mm;font-size:8.6pt;color:rgba(255,255,255,.9);padding:1.1mm 0;border-bottom:0.25mm solid rgba(231,176,222,.18);"><span style="color:#FF5A0A;font-weight:800;">›</span><span>${t}</span></div>`).join('')}
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:2.4mm;">
        ${strip.map((s) => `<div class="shot"><img src="${im(s.file)}" alt=""><div class="cap">${s.cap}</div></div>`).join('')}
      </div>
    </div>
    ${priority ? `<div style="margin-top:7mm;background:rgba(255,255,255,.06);border:0.3mm solid rgba(231,176,222,.28);border-radius:3mm;padding:3.2mm 4mm;">
      <div style="font:800 6.8pt 'DM Sans';letter-spacing:.18em;text-transform:uppercase;color:#E7B0DE;margin-bottom:1mm;">Fix first</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:5mm;">
        ${priority.map((p, idx) => `<div style="display:flex;gap:2.4mm;align-items:flex-start;"><span style="font:800 13pt 'Plus Jakarta Sans';color:#FF5A0A;line-height:1;">0${idx + 1}</span><div><div style="font:700 8.2pt 'Plus Jakarta Sans';">${p.t}</div><div style="font-size:6.8pt;color:rgba(255,255,255,.66);margin-top:.5mm;">${p.d}</div></div></div>`).join('')}
      </div>
    </div>` : ''}
    <div style="margin-top:auto;display:grid;grid-template-columns:repeat(4,1fr);gap:4mm;border-top:0.3mm solid rgba(231,176,222,.3);padding-top:4mm;">
      <div><div style="font:700 6.6pt 'DM Sans';letter-spacing:.16em;color:rgba(231,176,222,.7);text-transform:uppercase;">Date</div><div style="font:700 9pt 'Plus Jakarta Sans';margin-top:1mm;">${date}</div></div>
      <div><div style="font:700 6.6pt 'DM Sans';letter-spacing:.16em;color:rgba(231,176,222,.7);text-transform:uppercase;">Version</div><div style="font:700 9pt 'Plus Jakarta Sans';margin-top:1mm;">${version}</div></div>
      <div><div style="font:700 6.6pt 'DM Sans';letter-spacing:.16em;color:rgba(231,176,222,.7);text-transform:uppercase;">Target</div><div style="font:700 9pt 'Plus Jakarta Sans';margin-top:1mm;">${target}</div></div>
      <div><div style="font:700 6.6pt 'DM Sans';letter-spacing:.16em;color:rgba(231,176,222,.7);text-transform:uppercase;">Prepared by</div><div style="font:700 9pt 'Plus Jakarta Sans';margin-top:1mm;">HAY PDF QA</div></div>
    </div>
  </div>
</section>`;

export const issue = (i) => {
  const shots = i.shots || [];
  return `
<section class="issue">
  <div class="ihead">
    <span class="id">${i.id}</span>
    <span class="chip" style="background:${SEV[i.sev]}">${i.sev.toUpperCase()}</span>
    <span class="tagv">${i.area}</span>
    <span class="sp">${i.screen}</span>
  </div>
  <h2>${i.title}</h2>
  ${shots.length ? `<div class="ishots${shots.length > 1 ? ' two' : ' single'}">${shots.map((s) => `<figure><img src="${im(s.file)}" alt=""><figcaption>${s.cap}</figcaption></figure>`).join('')}</div>` : ''}
  <div class="kv"><b>Where</b>${i.where}</div>
  <div class="kv"><b>When / trigger</b>${i.when}</div>
  <div class="exp"><b>Expected</b>${i.expected}</div>
  <div class="act"><b>Actual</b>${i.actual}</div>
  ${i.metrics ? `<div class="metrics">${i.metrics.map((m) => `<div class="metric"><div class="v">${m.v}</div><div class="k">${m.k}</div></div>`).join('')}</div>` : ''}
  ${i.panel || ''}
</section>`;
};

export const dataPanel = (label, lines) => `<div class="panel"><div class="label">${label}</div>${lines.map((l) => `<div class="rowline"><span>${l.k}</span><span class="mono">${l.v}</span></div>`).join('')}</div>`;

export const register = (issues, groups) => {
  const rows = [];
  for (const [g, ids] of Object.entries(groups)) {
    rows.push(`<tr class="grouprow"><td colspan="5">${g}</td></tr>`);
    for (const id of ids) {
      const i = issues.find((x) => x.id === id);
      rows.push(`<tr><td>${i.id}</td><td>${i.title}</td><td><span class="chip" style="background:${SEV[i.sev]}">${i.sev.toUpperCase()}</span></td><td>${i.screen}</td><td>${i.status || 'Open'}</td></tr>`);
    }
  }
  return `<table class="sumtable"><thead><tr><th style="width:16mm">ID</th><th>Title</th><th style="width:18mm">Severity</th><th style="width:32mm">Screen</th><th style="width:16mm">Status</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
};

export const html = ({ title, pages, coverHtml, hdr }) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;700&family=Plus+Jakarta+Sans:wght@600;700;800&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet">
<style>${css}</style></head><body data-hdr="${hdr}">
${coverHtml}
<div id="flow">${pages.join('')}</div>
<div id="pages"></div>
<script>
(async function () {
  await document.fonts.ready;
  const imgs = [...document.querySelectorAll('#flow img')];
  await Promise.all(imgs.map((i) => i.complete ? Promise.resolve() : new Promise((r) => { i.onload = r; i.onerror = r; })));
  const H = 1123, HEAD = 49, FOOT = 49, PAD = 8;
  const usable = H - HEAD - FOOT - PAD * 2;
  const flow = document.getElementById('flow');
  const host = document.getElementById('pages');
  const blocks = [...flow.children];
  const titles = [];
  let page = null, body = null, y = 0, pageNo = 1;
  const newPage = () => {
    page = document.createElement('section'); page.className = 'page';
    page.innerHTML = '<div class="hd"><span><b>HAY PDF</b> · ' + document.body.dataset.hdr + '</span><span>Confidential · HAY PDF QA</span></div><div class="bd"></div><div class="ft"><span><span class="dot"></span>HAY PDF — Confidential QA Report</span><span class="pnum"></span></div>';
    host.appendChild(page);
    body = page.querySelector('.bd');
    y = 0;
  };
  newPage();
  for (const b of blocks) {
    const h = b.getBoundingClientRect().height + 4;
    if (y > 0 && y + h > usable) { newPage(); pageNo++; }
    body.appendChild(b);
    y += h;
  }
  const total = host.children.length + 1;
  [...host.children].forEach((p, idx) => { p.querySelector('.pnum').textContent = 'Page ' + (idx + 2) + ' of ' + total; });
  document.body.dataset.total = total;
  window.__paginated = true;
})();
</script></body></html>`;
