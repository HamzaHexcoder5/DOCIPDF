import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const JSZip = require('D:/QA/hay-pdf (3)/node_modules/jszip');
const XLSX = require('D:/QA/hay-pdf (3)/node_modules/xlsx');
const { PDFDocument } = require('D:/QA/hay-pdf (3)/node_modules/pdf-lib');

const BASE = 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts2/func';
const DL = 'D:/QA/hay-pdf (3)/qa/artifacts2/downloads';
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

const openTool = async (id) => { await page.goto(`${BASE}/?page=tool-workspace&tool=${id}`, { waitUntil: 'domcontentloaded', timeout: 60000 }); await page.waitForTimeout(1600); };
const upload = async (files) => { await page.locator('input[type=file]').first().setInputFiles(files.map((f) => f.startsWith('/') ? f : path.join(FIX, f))); await page.waitForTimeout(1300); };
const run = async (ms = 30000) => {
  const btn = page.locator('button', { hasText: /^Run / }).first();
  await btn.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
  await btn.click({ timeout: 8000 }).catch(() => {});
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
  const d = downloads[0] || null;
  if (d) await d.saved;
  return d;
};
const getSummary = async () => (await page.textContent('body')).match(/Result Ready([\s\S]{0,220})/)?.[1]?.trim().slice(0, 200) || null;

// ---------- split variants ----------
for (const range of (process.env.SKIP_SPLIT ? [] : ['abc', '2-1', '0', '1;', '1-999', ''])) {
  await openTool('split-pdf');
  await upload(['hay-test-3page.pdf']);
  const box = page.locator('input[type=text]').first();
  await box.fill(range);
  const r = await run(20000);
  let zipFiles = null;
  if (r.state === 'ready') {
    const f = await dl();
    if (f && f.name.endsWith('.zip')) { try { zipFiles = Object.keys((await JSZip.loadAsync(fs.readFileSync(f.path))).files).filter((k) => !k.endsWith('/')).length; } catch { zipFiles = 'bad-zip'; } }
  }
  rec({ test: `split-range:${JSON.stringify(range)}`, state: r.state, alert: r.text?.slice(0, 120), zipFiles });
}

// ---------- extract 0 ----------
await openTool('extract-pages');
await upload(['hay-test-3page.pdf']);
await page.locator('input[type=text]').first().fill('0');
rec({ test: 'extract-0', ...(await run(20000)) });

// ---------- delete all pages ----------
await openTool('delete-pages');
await upload(['hay-test-3page.pdf']);
await page.waitForTimeout(1500);
const thumbs = await page.locator('main button').filter({ has: page.locator('img') }).count();
for (let i = 0; i < thumbs; i++) await page.locator('main button').filter({ has: page.locator('img') }).nth(i).click().catch(() => {});
rec({ test: 'delete-all', thumbs, ...(await run(15000)) });

// ---------- crop 0 ----------
await openTool('crop-pages');
await upload(['hay-test-1page.pdf']);
await page.locator('input[type=number]').first().fill('0');
const cropRun = await run(20000);
let cropOk = null;
if (cropRun.state === 'ready') { const f = await dl(); if (f) { try { const d = await PDFDocument.load(fs.readFileSync(f.path)); cropOk = { pages: d.getPageCount(), box: d.getPage(0).getMediaBox() }; } catch (e) { cropOk = 'invalid-pdf'; } } }
rec({ test: 'crop-0', state: cropRun.state, alert: cropRun.text?.slice(0, 100), cropOk });

// ---------- compress text-only ----------
await openTool('compress-pdf');
await upload(['hay-test-1page.pdf']);
const compRun = await run(25000);
let comp = null;
if (compRun.state === 'ready') {
  const summary = await getSummary();
  await page.locator('button', { hasText: /^high$/ }).first().click().catch(() => {});
  const f = await dl();
  comp = { summary, outSize: f ? fs.statSync(f.path).size : null, inSize: fs.statSync(path.join(FIX, 'hay-test-1page.pdf')).size };
}
rec({ test: 'compress-text-only', state: compRun.state, ...comp });

// ---------- word -> pdf (real docx) ----------
await openTool('word-to-pdf');
await upload(['qa-sample.docx']);
const wRun = await run(30000);
let wOut = null;
if (wRun.state === 'ready') { const f = await dl(); if (f) { try { const d = await PDFDocument.load(fs.readFileSync(f.path)); wOut = { pages: d.getPageCount() }; } catch { wOut = 'invalid'; } } }
rec({ test: 'word-to-pdf-docx', state: wRun.state, alert: wRun.text?.slice(0, 100), wOut });

// ---------- excel -> pdf (real xlsx) ----------
await openTool('excel-to-pdf');
await upload(['qa-sample.xlsx']);
const eRun = await run(30000);
let eOut = null;
if (eRun.state === 'ready') { const f = await dl(); if (f) { try { const d = await PDFDocument.load(fs.readFileSync(f.path)); eOut = { pages: d.getPageCount() }; } catch { eOut = 'invalid'; } } }
rec({ test: 'excel-to-pdf-xlsx', state: eRun.state, alert: eRun.text?.slice(0, 100), eOut });

// ---------- pdf -> excel content ----------
await openTool('pdf-to-excel');
await upload(['hay-test-3page.pdf']);
const xRun = await run(25000);
let xOut = null;
if (xRun.state === 'ready') { const f = await dl(); if (f) { try { const wb = XLSX.readFile(f.path); const sh = wb.Sheets[wb.SheetNames[0]]; xOut = { sheets: wb.SheetNames, rows: XLSX.utils.sheet_to_json(sh, { header: 1 }).slice(0, 4) }; } catch (e) { xOut = 'unreadable'; } } }
rec({ test: 'pdf-to-excel', state: xRun.state, xOut });

// ---------- pdf -> jpg zip ----------
await openTool('pdf-to-jpg');
await upload(['hay-test-3page.pdf']);
const jRun = await run(30000);
let jOut = null;
if (jRun.state === 'ready') { const f = await dl(); if (f) { try { jOut = Object.keys((await JSZip.loadAsync(fs.readFileSync(f.path))).files).filter((k) => !k.endsWith('/')).length; } catch { jOut = 'bad'; } } }
rec({ test: 'pdf-to-jpg', state: jRun.state, jOut });

// ---------- merge identical / compare same ----------
await openTool('merge-pdf');
await upload(['hay-test-3page.pdf', 'hay-test-3page.pdf']);
const mRun = await run(25000);
let mOut = null;
if (mRun.state === 'ready') { const f = await dl(); if (f) { const d = await PDFDocument.load(fs.readFileSync(f.path)); mOut = { pages: d.getPageCount() }; } }
rec({ test: 'merge-identical', state: mRun.state, mOut });

await openTool('compare-pdfs');
await upload(['hay-test-3page.pdf', 'hay-test-3page.pdf']);
const cRun = await run(25000);
rec({ test: 'compare-identical', state: cRun.state, summary: await getSummary() });

// ---------- remove metadata ----------
await openTool('remove-metadata');
await upload(['clean.pdf']);
const mdRun = await run(20000);
let md = null;
if (mdRun.state === 'ready') { const f = await dl(); if (f) { const d = await PDFDocument.load(fs.readFileSync(f.path)); md = { title: d.getTitle(), author: d.getAuthor(), creator: d.getCreator(), producer: d.getProducer() }; } }
rec({ test: 'remove-metadata', state: mdRun.state, md });

// ---------- redact not found ----------
await openTool('redact-pdf');
await upload(['hay-test-3page.pdf']);
await page.locator('input[type=text]').first().fill('zzzz-not-present');
rec({ test: 'redact-not-found', ...(await run(15000)) });

// ---------- privacy radar clean ----------
await page.goto(`${BASE}/?page=privacy-radar`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
await upload(['clean.pdf']);
await page.waitForTimeout(9000);
const pr = await page.textContent('body');
rec({ test: 'privacy-clean', noFindings: /no sensitive|no findings|0 finding/i.test(pr), snippet: pr.match(/(finding|sensitive)[\s\S]{0,120}/i)?.[0]?.slice(0, 160) });
await page.screenshot({ path: path.join(OUT, 'privacy-clean.png') });

// ---------- DNA passport ----------
await page.goto(`${BASE}/?page=document-dna`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
await upload(['hay-test-3page.pdf']);
await page.waitForTimeout(9000);
const passportBtn = page.locator('button', { hasText: /Passport/i }).first();
let dna = { passportBtn: await passportBtn.count() };
if (dna.passportBtn) {
  downloads = [];
  await passportBtn.click().catch(() => {});
  for (let i = 0; i < 40 && !downloads.length; i++) await page.waitForTimeout(250);
  if (downloads[0]) { const d = await PDFDocument.load(fs.readFileSync(downloads[0].path)); dna.passportPages = d.getPageCount(); dna.name = downloads[0].name; }
}
rec({ test: 'dna-passport', ...dna });

// ---------- layout memory ----------
await page.goto(`${BASE}/?page=layout-memory`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
const lmBtns = await page.locator('main button').allTextContents();
rec({ test: 'layout-memory', buttons: lmBtns.slice(0, 12) });

// ---------- human review submit without login ----------
await page.goto(`${BASE}/?page=human-review`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
const hrBtns = await page.locator('main button').allTextContents();
await page.locator('button', { hasText: /Confirm & Submit Human Review Order/i }).first().click().catch(() => {});
await page.waitForTimeout(1500);
rec({ test: 'human-review-submit', buttons: hrBtns.slice(0, 8), toast: await page.locator('[role=status]').first().textContent().catch(() => null), alert: await page.locator('[role=alert]').first().textContent().catch(() => null) });

// ---------- long filename ----------
const longName = 'q'.repeat(120) + '-' + 'report-' + 'x'.repeat(100) + '.pdf';
fs.copyFileSync(path.join(FIX, 'hay-test-1page.pdf'), path.join(FIX, longName));
await openTool('merge-pdf');
await upload([longName, 'hay-test-2page-b.pdf']);
await page.waitForTimeout(1000);
const lf = await page.evaluate(() => {
  const row = [...document.querySelectorAll('main span')].find((s) => s.textContent?.length > 150);
  const el = row || null; const b = el?.getBoundingClientRect();
  return { found: !!el, w: b ? Math.round(b.width) : null, sw: document.documentElement.scrollWidth, iw: innerWidth };
});
await page.screenshot({ path: path.join(OUT, 'long-filename.png') });
rec({ test: 'long-filename', ...lf });

// ---------- toast dismiss ----------
await openTool('merge-pdf');
await upload(['hay-test-1page.pdf', 'hay-test-2page-b.pdf']);
await run(20000);
const toastBefore = await page.locator('[role=status]').count();
await page.locator('[role=status] button', { hasText: /Dismiss/ }).first().click().catch(() => {});
await page.waitForTimeout(800);
rec({ test: 'toast-dismiss', toastBefore, toastAfter: await page.locator('[role=status]').count() });

// ---------- payment dialog (guest) ----------
await page.goto(`${BASE}/?page=pricing`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);
await page.locator('button', { hasText: /Buy 10 Credits/i }).first().click().catch(() => {});
await page.waitForTimeout(1800);
const pay = await page.evaluate(() => {
  const dlg = document.querySelector('[role=dialog]') || [...document.querySelectorAll('div')].find((d) => /Verify & Confirm Checkout/.test(d.textContent || '') && d.getBoundingClientRect().width < 800 && d.getBoundingClientRect().width > 300);
  if (!dlg) return null;
  const btns = [...dlg.querySelectorAll('button')].map((b) => ({ t: (b.textContent || '').trim().slice(0, 40), disabled: b.disabled }));
  const r = dlg.getBoundingClientRect();
  return { w: Math.round(r.width), h: Math.round(r.height), btns };
});
await page.screenshot({ path: path.join(OUT, 'checkout-dialog.png') });
rec({ test: 'checkout-guest-dialog', pay });

fs.writeFileSync('D:/QA/hay-pdf (3)/qa/artifacts2/func/deep.json', JSON.stringify(res, null, 1));
await browser.close();
process.exit(0);