// _check2.mjs — geometry + image embedding verification
import fs from 'fs';

const FILE = 'D:/QA/hay-pdf (3)/HAY-PDF_Tool_Proposal_PDF_Trust_Check.pdf';
const buf = fs.readFileSync(FILE);
const occurrences = (hay, needle) => { let c = 0, i = 0; while ((i = hay.indexOf(needle, i)) !== -1) { c += 1; i += needle.length; } return c; };
console.log('PDF /Subtype /Image count:', occurrences(buf.toString('latin1'), '/Subtype /Image'));
console.log('PDF /DCT or /Flate image streams present:', occurrences(buf.toString('latin1'), '/Width '));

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
await send('Page.navigate', { url: 'file:///C:/Users/Hamza/AppData/Local/Temp/opencode/proposal.html' });
await sleep(2500);

const geo = await evalJs(`(() => {
  const out = [];
  document.querySelectorAll('.page').forEach((pg) => {
    const pr = pg.getBoundingClientRect();
    const foot = pg.querySelector('.foot').getBoundingClientRect();
    const kids = Array.from(pg.children).filter(el => !el.classList.contains('foot'));
    const boxes = kids.map(el => { const r = el.getBoundingClientRect(); return { tag: el.tagName + (el.className ? '.' + String(el.className).split(' ')[0] : ''), top: Math.round(r.top - pr.top), bottom: Math.round(r.bottom - pr.top), left: Math.round(r.left - pr.left), right: Math.round(r.right - pr.left) }; });
    const lastBottom = Math.max(...boxes.map(b => b.bottom));
    out.push({
      id: pg.id,
      pageH: Math.round(pr.height),
      footTop: Math.round(foot.top - pr.top),
      contentBottom: lastBottom,
      gapToFooter: Math.round(foot.top - pr.top) - lastBottom,
      offPageRight: boxes.filter(b => b.right > Math.round(pr.width)).map(b => b.tag),
      offPageBottom: boxes.filter(b => b.bottom > Math.round(pr.height)).map(b => b.tag),
      boxes
    });
  });
  // image vs caption overlap check
  const overlaps = [];
  document.querySelectorAll('.ev').forEach((ev, i) => {
    const im = ev.querySelector('img').getBoundingClientRect();
    const cap = ev.querySelector('.cap').getBoundingClientRect();
    if (cap.top < im.bottom - 1) overlaps.push('ev' + i + ' caption overlaps image');
    if (cap.bottom > ev.getBoundingClientRect().bottom + 1) overlaps.push('ev' + i + ' caption spills');
  });
  return { pages: out, overlaps };
})()`);
console.log(JSON.stringify(geo, null, 1));

// capture three page screenshots for the record
for (let i = 0; i < 3; i += 1) {
  await evalJs(`window.scrollTo(0, ${i * 1123})`);
  await sleep(400);
  const shot = await send('Page.captureScreenshot', { format: 'png' });
  const d = shot.result?.data;
  if (d) fs.writeFileSync(`C:/Users/Hamza/AppData/Local/Temp/opencode/proposal_p${i + 1}.png`, Buffer.from(d, 'base64'));
}
console.log('screenshots saved: proposal_p1..3.png');
ws.close();
