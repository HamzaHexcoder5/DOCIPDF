import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const JSZip = require('D:/QA/hay-pdf (3)/node_modules/jszip');
const { PDFDocument } = require('D:/QA/hay-pdf (3)/node_modules/pdf-lib');
const BASE = 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts3/tools';
const DL = 'D:/QA/hay-pdf (3)/qa/artifacts3/downloads';
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(DL, { recursive: true });
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 260)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
let downloads = [];
page.on('download', (d) => { const p = path.join(DL, Date.now() + '_' + d.suggestedFilename()); const saved = d.saveAs(p).catch(() => {}); downloads.push({ name: d.suggestedFilename(), path: p, saved }); });

const open = async (id) => { await page.goto(`${BASE}/?page=tool-workspace&tool=${id}`, { waitUntil: 'domcontentloaded', timeout: 60000 }); await page.waitForTimeout(1500); };
const up = async (files) => { await page.locator('input[type=file]').first().setInputFiles(files.map((f) => path.join(FIX, f))); await page.waitForTimeout(1300); };
const run = async (ms = 25000) => {
  const b = page.locator('button', { hasText: /^Run / }).first();
  await b.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
  await b.click({ timeout: 8000 }).catch(() => {});
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (await page.locator('text=Result Ready').count()) return { state: 'ready' };
    if (await page.locator('[role=alert]').count()) return { state: 'alert', text: await page.locator('[role=alert]').first().textContent().catch(() => '') };
    await page.waitForTimeout(300);
  }
  return { state: 'timeout' };
};
const dl = async () => {
  const b = page.locator('button', { hasText: /^Download / }).first();
  if (!(await b.isVisible().catch(() => false))) return null;
  downloads = [];
  await b.click().catch(() => {});
  for (let i = 0; i < 40 && !downloads.length; i++) await page.waitForTimeout(250);
  const d = downloads[0] || null; if (d) await d.saved; return d;
};

// SPLIT variants
const splitCases = ['1-2;3-3', '1,2', '1 - 2', '1-1', '-1', '1-', '1--2', '2;1', '1-3;2-2', '0-1', '3-3;1-1'];
for (const range of splitCases) {
  await open('split-pdf'); await up(['hay-test-3page.pdf']);
  await page.locator('input[type=text]').first().fill(range);
  const r = await run(18000);
  let files = null;
  if (r.state === 'ready') { const f = await dl(); if (f) { try { files = Object.keys((await JSZip.loadAsync(fs.readFileSync(f.path))).files).filter((k) => !k.endsWith('/')).length; } catch { files = 'bad'; } } }
  rec({ test: `split ${JSON.stringify(range)}`, state: r.state, alert: r.text?.slice(0, 80), files });
}

// EXTRACT variants
for (const range of ['1,3', '3-1', '-1', '1-', '99', ' 2 ', '1;2']) {
  await open('extract-pages'); await up(['hay-test-3page.pdf']);
  await page.locator('input[type=text]').first().fill(range);
  const r = await run(15000);
  rec({ test: `extract ${JSON.stringify(range)}`, state: r.state, alert: r.text?.slice(0, 80) });
}

// CROP bounds
for (const v of ['-5', '0', '999']) {
  await open('crop-pages'); await up(['hay-test-1page.pdf']);
  const inp = page.locator('input[type=number]').first();
  await inp.fill(v); await inp.blur(); await page.waitForTimeout(400);
  const val = await inp.inputValue();
  const r = await run(15000);
  let box = null;
  if (r.state === 'ready') { const f = await dl(); if (f) { try { box = (await PDFDocument.load(fs.readFileSync(f.path))).getPage(0).getMediaBox(); } catch { box = 'bad'; } } }
  rec({ test: `crop ${v}`, inputValue: val, state: r.state, box });
}

// COMPRESS custom slider
await open('compress-pdf'); await up(['hay-test-3page.pdf']);
await page.locator('button', { hasText: /^custom$/i }).first().click().catch(() => {});
await page.waitForTimeout(400);
const slider = page.locator('input[type=range]').first();
const sliderInfo = await slider.evaluate((s) => ({ min: s.min, max: s.max, value: s.value })).catch(() => null);
await slider.fill('25').catch(() => {});
const r = await run(30000);
rec({ test: 'compress-custom-25', sliderInfo, state: r.state, summary: (await page.textContent('body')).match(/Original:[\s\S]{0,120}/)?.[0]?.slice(0, 160) });

// HEADERS empty + long
await open('add-headers-footers'); await up(['hay-test-1page.pdf']);
const textInputs = page.locator('input[type=text]');
await textInputs.nth(0).fill(''); await textInputs.nth(1).fill('');
let r2 = await run(15000);
rec({ test: 'headers-empty', state: r2.state, alert: r2.text?.slice(0, 80) });
await open('add-headers-footers'); await up(['hay-test-1page.pdf']);
await page.locator('input[type=text]').nth(0).fill('H'.repeat(200));
r2 = await run(15000);
rec({ test: 'headers-long', state: r2.state });

// REDACT variants
for (const term of ['', ',,,', '   ', 'priya', 'example', 'priya.nair@example-corp.org']) {
  await open('redact-pdf'); await up(['hay-test-3page.pdf']);
  await page.locator('input[type=text]').first().fill(term);
  const r = await run(15000);
  rec({ test: `redact ${JSON.stringify(term)}`, state: r.state, alert: r.text?.slice(0, 90), ready: await page.locator('text=Result Ready').count() });
}

// OCR dropdown
await open('ocr-scanned-pdf');
const ocr = page.locator('select').first();
rec({ test: 'ocr-options', options: await ocr.locator('option').allTextContents().catch(() => []) });

// EDIT studio bounds + empty queue
await open('add-text'); await up(['hay-test-1page.pdf']);
const nums = page.locator('input[type=number]');
await nums.nth(0).fill('99'); await nums.nth(1).fill('150'); await nums.nth(2).fill('-20');
const r3 = await run(12000);
rec({ test: 'add-text-outofrange', state: r3.state, alert: r3.text?.slice(0, 100) });
// empty queue
await open('add-text'); await up(['hay-test-1page.pdf']);
const q = page.locator('button', { hasText: /^Queue / }).first();
if (await q.isVisible().catch(() => false)) {
  await page.locator('input[placeholder*="Text" i]').first().fill('').catch(() => {});
  await q.click().catch(() => {});
  await page.waitForTimeout(500);
}
const r4 = await run(12000);
rec({ test: 'add-text-empty-queue', queued: await page.locator('text=/edit action/').count(), state: r4.state });

// DELETE all pages properly
await open('delete-pages'); await up(['hay-test-3page.pdf']);
await page.waitForTimeout(1200);
const thumbBtns = page.locator('main button').filter({ has: page.locator('img') });
const n = await thumbBtns.count();
for (let i = 1; i < n; i++) await thumbBtns.nth(i).click().catch(() => {});
await page.waitForTimeout(400);
const r5 = await run(12000);
rec({ test: 'delete-all', thumbs: n, state: r5.state, alert: r5.text?.slice(0, 120) });

// MERGE 6 files
await open('merge-pdf'); await up(Array(6).fill('hay-test-1page.pdf'));
const r6 = await run(25000);
let pages6 = null;
if (r6.state === 'ready') { const f = await dl(); if (f) pages6 = (await PDFDocument.load(fs.readFileSync(f.path))).getPageCount(); }
rec({ test: 'merge-6', state: r6.state, pages: pages6 });

// SEARCH cases
const searchCases = ['', 'merge', 'MERGE', '   ', '<script>alert(1)</script>', '🔥', 'x'.repeat(120)];
const searchRes = [];
for (const qtext of searchCases) {
  await page.goto(`${BASE}/?page=tools`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1800);
  const s = page.locator('input[placeholder*="Search" i]').first();
  const before = await page.locator('button', { hasText: /^Launch tool/ }).count();
  await s.fill(qtext);
  await page.waitForTimeout(900);
  const after = await page.locator('button', { hasText: /^Launch tool/ }).count();
  const bodyLen = (await page.textContent('body')).length;
  searchRes.push({ q: qtext.slice(0, 20), before, after, bodyLen });
}
rec({ test: 'tools-search', searchRes });

fs.writeFileSync(path.join(OUT, 'tools.json'), JSON.stringify(res, null, 1));
await browser.close();
process.exit(0);