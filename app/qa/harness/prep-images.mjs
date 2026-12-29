import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');

const A = 'D:/QA/hay-pdf (3)/qa/artifacts2';
const OLD = 'D:/QA/hay-pdf (3)/qa/artifacts';
const OUT = A + '/img';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();

const crop = async (src, out, x, y, w, h) => {
  const b64 = fs.readFileSync(src).toString('base64');
  const res = await page.evaluate(async ({ b64, x, y, w, h }) => {
    const im = new Image();
    await new Promise((r) => { im.onload = r; im.src = 'data:image/png;base64,' + b64; });
    const c = document.createElement('canvas');
    const cw = Math.min(w || im.width, im.width - x);
    const ch = Math.min(h || im.height, im.height - y);
    c.width = cw; c.height = ch;
    c.getContext('2d').drawImage(im, x, y, cw, ch, 0, 0, cw, ch);
    return c.toDataURL('image/png');
  }, { b64, x, y, w, h });
  fs.writeFileSync(out, Buffer.from(res.split(',')[1], 'base64'));
  console.log('crop', path.basename(out));
};

const annotate = async (src, out, boxes, label) => {
  const b64 = fs.readFileSync(src).toString('base64');
  const res = await page.evaluate(async ({ b64, boxes, label }) => {
    const im = new Image();
    await new Promise((r) => { im.onload = r; im.src = 'data:image/png;base64,' + b64; });
    const c = document.createElement('canvas');
    c.width = im.width; c.height = im.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(im, 0, 0);
    ctx.strokeStyle = '#FF1A1A'; ctx.lineWidth = 4;
    ctx.fillStyle = 'rgba(255,26,26,0.06)';
    for (const b of boxes) { ctx.fillRect(b.x, b.y, b.w, b.h); ctx.strokeRect(b.x, b.y, b.w, b.h); }
    if (label) {
      ctx.font = '700 18px Segoe UI, Arial';
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = '#FF1A1A';
      ctx.fillRect(boxes[0].x, Math.max(2, boxes[0].y - 28), tw + 18, 26);
      ctx.fillStyle = '#fff';
      ctx.fillText(label, boxes[0].x + 9, Math.max(2, boxes[0].y - 28) + 19);
    }
    return c.toDataURL('image/png');
  }, { b64, boxes, label });
  fs.writeFileSync(out, Buffer.from(res.split(',')[1], 'base64'));
  console.log('annot', path.basename(out));
};

await crop(A + '/ui/U1-hero-gap-375.png', OUT + '/A1-mobile.png', 0, 0, 375, 470);
await crop(A + '/ui/U2-studio-375.png', OUT + '/A2-mobile.png', 0, 60, 375, 430);
await crop(A + '/ui/U3-dna-gap-375.png', OUT + '/A3-mobile.png', 0, 170, 375, 470);
await crop(A + '/ui/U10-pricing-band-375.png', OUT + '/A5-mobile.png', 0, 40, 375, 430);
await crop(A + '/ui/A6-table-mobile.png', OUT + '/A6-mobile.png', 0, 130, 375, 520);
await crop(A + '/ui/U9-after-menu-nav.png', OUT + '/A8-mobile.png', 0, 0, 375, 520);
await crop(OLD + '/evidence/workspace-edit-1440.png', OUT + '/B10-workspace.png', 80, 120, 1280, 430);
await crop(A + '/ui/U4-tools-blobs-1920.png', OUT + '/A3-desktop.png', 0, 0, 1920, 340);
await crop(A + '/ui/U11-contact-320.png', OUT + '/A6c-mobile.png', 0, 0, 320, 640);

await annotate(A + '/func/B21-sitemap.png', OUT + '/B13-sitemap.png', [{ x: 8, y: 78, w: 470, h: 58 }], 'All URLs → old run.app host');
await annotate(A + '/ui/U5-loading-blocked-1440.png', OUT + '/A9-chunk-error.png', [{ x: 464, y: 331, w: 512, h: 238 }], 'Raw chunk-load error replaces app');
await annotate(A + '/func/B10-metadata-claim.png', OUT + '/B06-metadata.png', [{ x: 120, y: 300, w: 1200, h: 70 }], 'Claims “producer … removed”');
await crop(A + '/ui/U6-currency-bar-1440.png', OUT + '/A4-desktop.png', 700, 100, 740, 330);
await crop(A + '/ui/U7-table-headers-1440.png', OUT + '/A5-desktop.png', 90, 170, 1260, 470);
await crop(A + '/ui/U3-dna-gap-1440.png', OUT + '/A8-desktop.png', 90, 40, 760, 470);
await crop(A + '/ui/U1-hero-gap-1920.png', OUT + '/A1-desktop.png', 0, 0, 1920, 330);
await crop(A + '/ui/U4-tools-blobs-1320.png', OUT + '/A3-desktop1320.png', 0, 0, 1320, 240);

// Studio card frames with box
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });
const p2 = await ctx.newPage();
await p2.goto('https://hay-pdf.ai.studio/?page=home', { waitUntil: 'domcontentloaded', timeout: 60000 });
await p2.waitForTimeout(2500);
for (let i = 0; i < 2; i++) {
  const g = await p2.evaluate(() => {
    const bar = [...document.querySelectorAll('div')].find((e) => String(e.className).includes('via-[#FF5A0A]') && e.getBoundingClientRect().width < 120);
    const card = [...document.querySelectorAll('div')].find((e) => /Intelligent Studio/.test(e.textContent || '') && e.getBoundingClientRect().width > 300 && e.getBoundingClientRect().height < 160);
    if (!bar || !card) return null;
    const br = bar.getBoundingClientRect(); const cr = card.getBoundingClientRect();
    document.querySelectorAll('[data-qa2]').forEach(n=>n.remove());
    const d = document.createElement('div'); d.setAttribute('data-qa2','1');
    d.style.cssText = 'position:fixed;left:'+br.x+'px;top:'+br.y+'px;width:'+br.width+'px;height:'+br.height+'px;border:3px solid #FF1A1A;border-radius:3px;z-index:999999;box-shadow:0 0 0 2px rgba(255,255,255,.7)';
    document.body.append(d);
    return { clip: { x: cr.x - 8, y: cr.y - 8, width: cr.width + 16, height: cr.height + 16 } };
  });
  if (g) { await p2.waitForTimeout(200); await p2.screenshot({ path: OUT + '/A2-frame' + i + '.png', clip: g.clip, animations: 'disabled' }); }
  await p2.waitForTimeout(700);
}
console.log('done');
await browser.close();