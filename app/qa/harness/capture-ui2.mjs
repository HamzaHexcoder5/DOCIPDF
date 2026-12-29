import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');

const BASE = 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts2/ui';
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const rec = (o) => { log.push(o); console.log(JSON.stringify(o).slice(0, 220)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
await page.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });

const mark = async (boxes, label) => page.evaluate(({ boxes, label }) => {
  document.querySelectorAll('[data-qa]').forEach((n) => n.remove());
  for (const b of boxes) {
    const box = document.createElement('div');
    box.setAttribute('data-qa', '1');
    box.style.cssText = `position:fixed;left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;border:3px solid #FF1A1A;border-radius:4px;z-index:999999;pointer-events:none;box-shadow:0 0 0 2px rgba(255,255,255,.85)`;
    document.body.append(box);
    if (b.label) {
      const t = document.createElement('div');
      t.setAttribute('data-qa', '1');
      t.style.cssText = `position:fixed;left:${Math.max(4, b.x)}px;top:${Math.max(4, b.y - 26)}px;background:#FF1A1A;color:#fff;font:700 12px/1.4 Segoe UI,Arial;padding:2px 7px;border-radius:3px;z-index:1000000;pointer-events:none;white-space:nowrap`;
      t.textContent = b.label;
      document.body.append(t);
    }
  }
}, { boxes, label });

const shot = async (name, opts = {}) => { await page.waitForTimeout(350); await page.screenshot({ path: path.join(OUT, name), timeout: 20000, animations: 'disabled', ...opts }); };

// ---------- U1 hero gap desktop + mobile ----------
await page.setViewportSize({ width: 1920, height: 1080 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2600);
const g1 = await page.evaluate(() => {
  const hdr = document.querySelector('header').getBoundingClientRect();
  const eb = [...document.querySelectorAll('p,span,div')].find((e) => /EVERY DOCUMENT\. PERFECTLY PREPARED/i.test(e.textContent || '') && e.children.length === 0).getBoundingClientRect();
  return { top: Math.round(hdr.bottom), gapH: Math.round(eb.top - hdr.bottom), right: Math.round(document.querySelector('section').getBoundingClientRect().width) };
});
await mark([{ x: 0, y: g1.top, w: 1920, h: g1.gapH, label: `Empty hero band: ${g1.gapH}px` }]);
await shot('U1-hero-gap-1920.png');
rec({ case: 'hero-gap-desktop', px: g1.gapH });

await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2200);
const g2 = await page.evaluate(() => {
  const hdr = document.querySelector('header').getBoundingClientRect();
  const eb = [...document.querySelectorAll('p,span,div')].find((e) => /EVERY DOCUMENT\. PERFECTLY PREPARED/i.test(e.textContent || '') && e.children.length === 0).getBoundingClientRect();
  return { top: Math.round(hdr.bottom), h: Math.round(eb.top - hdr.bottom) };
});
await mark([{ x: 0, y: g2.top, w: 375, h: g2.h, label: `Gap ${g2.h}px` }]);
await shot('U1-hero-gap-375.png');
rec({ case: 'hero-gap-mobile', px: g2.h });

// ---------- U2 studio card orange bar frames ----------
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
const card = page.locator('div', { hasText: 'Intelligent Studio' }).filter({ hasNotText: 'Quick Document Launch' }).first();
const cardBox = await card.boundingBox();
const barPositions = [];
for (let f = 0; f < 4; f++) {
  const p = await page.evaluate(() => {
    const bar = [...document.querySelectorAll('div')].find((e) => String(e.className).includes('via-[#FF5A0A]') && e.getBoundingClientRect().width < 120);
    if (!bar) return null;
    const r = bar.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
  });
  barPositions.push(p);
  await page.screenshot({ path: path.join(OUT, `U2-studio-frame${f}.png`), clip: { x: Math.max(0, cardBox.x - 10), y: Math.max(0, cardBox.y - 10), width: cardBox.width + 20, height: cardBox.height + 20 } });
  await page.waitForTimeout(400);
}
rec({ case: 'studio-bar', positions: barPositions });
// marked full width
const b2 = barPositions.find((p) => p) || { x: cardBox.x + cardBox.width - 120, y: cardBox.y, w: 80, h: cardBox.height };
await mark([{ x: b2.x, y: b2.y, w: b2.w, h: b2.h, label: 'Stray orange sheen over card' }]);
await shot('U2-studio-marked-1440.png');

// mobile version
await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
await page.evaluate(() => { const el = [...document.querySelectorAll('div')].find((e) => /Intelligent Studio/.test(e.textContent || '') && e.getBoundingClientRect().width > 200 && e.getBoundingClientRect().height < 160); el?.scrollIntoView({ block: 'center' }); });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, 'U2-studio-375.png') });

// ---------- U3 DNA card gap ----------
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2200);
const dna = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => /Launch Document DNA/.test(b.textContent || ''));
  let card = btn.parentElement; while (card && !(card.querySelector('p') && card.getBoundingClientRect().height > 200)) card = card.parentElement;
  const ps = [...card.querySelectorAll('p')]; const last = ps[ps.length - 1];
  const pr = last.getBoundingClientRect(); const br = btn.getBoundingClientRect();
  return { btnTop: Math.round(br.top), pBottom: Math.round(pr.bottom), gap: Math.round(br.top - pr.bottom) };
});
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Launch Document DNA/.test(x.textContent || '')); b.scrollIntoView({ block: 'center' }); });
await page.waitForTimeout(600);
const dg = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => /Launch Document DNA/.test(b.textContent || ''));
  let card = btn.parentElement; while (card && !(card.querySelector('p') && card.getBoundingClientRect().height > 200)) card = card.parentElement; const ps = [...card.querySelectorAll('p')]; const last = ps[ps.length - 1];
  const pr = last.getBoundingClientRect(); const br = btn.getBoundingClientRect();
  return { x: Math.round(pr.left), y: Math.round(pr.bottom + 6), w: Math.round(pr.width), h: Math.round(br.top - pr.bottom - 12) };
});
await mark([{ x: dg.x, y: dg.y, w: dg.w, h: dg.h, label: `Empty gap ${dna.gap}px` }]);
await shot('U3-dna-gap-1440.png');
rec({ case: 'dna-gap', px: dna.gap });

await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Launch Document DNA/.test(x.textContent || '')); b?.scrollIntoView({ block: 'center' }); });
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(OUT, 'U3-dna-375.png') });

// ---------- U4 tools hero blobs ----------
for (const w of [1320, 1920, 768]) {
  await page.setViewportSize({ width: w, height: 900 });
  await page.goto(`${BASE}/?page=tools`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(2000);
  const boxes = await page.evaluate(() => {
    const p = [...document.querySelectorAll('p')].find((e) => /Search across 83 PDF/.test(e.textContent || ''));
    const pr = p.getBoundingClientRect();
    const hits = [...document.querySelectorAll('section *')].filter((e) => {
      const cs = getComputedStyle(e); const r = e.getBoundingClientRect();
      return cs.position === 'absolute' && r.width > 15 && r.height > 15 && (parseFloat(cs.opacity) < 1 || cs.backgroundImage.includes('gradient') || cs.borderRadius !== '0px');
    }).map((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), cls: String(e.className).slice(0, 40) }; })
      .filter((r) => r.x < pr.right && r.x + r.w > pr.left && r.y < pr.bottom + 30 && r.y + r.h > pr.top - 30)
      .slice(0, 4).map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h, label: 'Shape crosses copy' }));
    return { boxes: hits, text: { x: Math.round(pr.x), y: Math.round(pr.y), w: Math.round(pr.width), h: Math.round(pr.height) } };
  });
  await mark(boxes.boxes);
  await shot(`U4-tools-blobs-${w}.png`);
  rec({ case: 'tools-blobs', w, count: boxes.boxes.length, text: boxes.text });
}

// ---------- U5 loading placeholder ----------
await page.setViewportSize({ width: 1440, height: 900 });
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 400, downloadThroughput: 120 * 1024, uploadThroughput: 60 * 1024 });
await page.goto(`${BASE}/?page=document-rescue`, { waitUntil: 'commit' }).catch(() => {});
await page.waitForSelector('text=Loading workspace', { timeout: 20000 }).catch(() => {});
const ph = await page.evaluate(() => {
  const el = [...document.querySelectorAll('div')].find((e) => /Loading workspace\.\.\./.test(e.textContent || '') && e.children.length === 0);
  if (!el) return null;
  const card = el.parentElement; const r = card.getBoundingClientRect();
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), hasSpinner: !!card.querySelector('svg,[class*=animate-spin]') };
});
if (ph) { await mark([{ x: ph.x, y: ph.y, w: ph.w, h: ph.h, label: 'Static “Loading…” card, no spinner' }]); }
await shot('U5-loading-placeholder.png');
rec({ case: 'loading-placeholder', ph });
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await page.waitForTimeout(2000);

// ---------- U6 pricing currency bar ----------
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=pricing`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2200);
const cur = await page.evaluate(() => {
  const sel = document.querySelector('#pricing-currency');
  const card = sel.closest('div[class*="rounded"]');
  const cr = card.getBoundingClientRect(); const sr = sel.getBoundingClientRect();
  return { card: { x: Math.round(cr.x), y: Math.round(cr.y), w: Math.round(cr.width), h: Math.round(cr.height) }, sel: { x: Math.round(sr.x), y: Math.round(sr.y), w: Math.round(sr.width), h: Math.round(sr.height) }, emptyRight: Math.round(cr.right - sr.right), cardPad: getComputedStyle(card).padding };
});
await mark([{ x: cur.sel.x + cur.sel.w, y: cur.sel.y, w: Math.max(0, cur.emptyRight), h: cur.sel.h, label: `${cur.emptyRight}px empty` }, { x: cur.sel.x, y: cur.sel.y, w: cur.sel.w, h: cur.sel.h, label: 'Native select (33px)' }]);
await shot('U6-currency-bar-1440.png');
rec({ case: 'currency-bar', ...cur });

await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${BASE}/?page=pricing`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
await page.screenshot({ path: path.join(OUT, 'U6-currency-375.png') });

// ---------- U7 table headers ----------
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=pricing`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
await page.evaluate(() => document.querySelector('table')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(700);
const th = await page.evaluate(() => {
  const t = document.querySelector('table'); const row = t.querySelector('thead tr');
  const r = row.getBoundingClientRect(); const cells = [...row.querySelectorAll('th')].map((c) => ({ t: c.textContent.trim(), fs: getComputedStyle(c).fontSize, fw: getComputedStyle(c).fontWeight, color: getComputedStyle(c).color }));
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), cells };
});
await mark([{ x: th.x, y: th.y, w: th.w, h: th.h, label: `Headers: ${th.cells[0].fs} / ${th.cells[0].fw} / grey` }]);
await shot('U7-table-headers-1440.png');
rec({ case: 'table-headers', ...th });

fs.writeFileSync('D:/QA/hay-pdf (3)/qa/artifacts2/ui/ui-log.json', JSON.stringify(log, null, 1));
await page.close();
await browser.close();
process.exit(0);