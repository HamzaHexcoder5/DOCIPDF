import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const { PDFDocument } = require('D:/QA/hay-pdf (3)/node_modules/pdf-lib');
const BASE = 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts2/func';
const DL = 'D:/QA/hay-pdf (3)/qa/artifacts2/downloads';
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 240)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
let downloads = [];
page.on('download', (d) => { const p = path.join(DL, Date.now() + '_' + d.suggestedFilename()); const saved = d.saveAs(p).catch(() => {}); downloads.push({ name: d.suggestedFilename(), path: p, saved }); });

// DNA passport
await page.goto(`${BASE}/?page=document-dna`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-3page.pdf'));
await page.waitForTimeout(9000);
downloads = [];
await page.locator('button', { hasText: /Passport/i }).first().click().catch(() => {});
for (let i = 0; i < 60 && !downloads.length; i++) await page.waitForTimeout(250);
let dna = { downloads: downloads.length };
if (downloads[0]) { await downloads[0].saved; try { const d = await PDFDocument.load(fs.readFileSync(downloads[0].path)); dna.pages = d.getPageCount(); dna.name = downloads[0].name; dna.size = fs.statSync(downloads[0].path).size; } catch (e) { dna.err = String(e).slice(0, 80); } }
rec({ test: 'dna-passport', ...dna });

// Layout memory
await page.goto(`${BASE}/?page=layout-memory`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
const lm = { buttons: (await page.locator('main button').allTextContents()).slice(0, 12), inputs: await page.locator('main input[type=file]').count() };
await page.locator('main input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-3page.pdf')).catch(() => {});
await page.waitForTimeout(4000);
lm.afterUploadText = (await page.textContent('body')).match(/(layout|signature|sign in|login|save)[\s\S]{0,140}/i)?.[0]?.slice(0, 180);
await page.screenshot({ path: path.join(OUT, 'layout-memory.png') });
rec({ test: 'layout-memory', ...lm });

// Human review
await page.goto(`${BASE}/?page=human-review`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
await page.locator('button', { hasText: /Confirm & Submit Human Review Order/i }).first().click().catch(() => {});
await page.waitForTimeout(1600);
rec({ test: 'human-review', toast: await page.locator('[role=status]').first().textContent().catch(() => null), alert: await page.locator('[role=alert]').first().textContent().catch(() => null), body: (await page.textContent('body')).match(/(sign in|required|instruction)[\s\S]{0,120}/i)?.[0]?.slice(0, 160) });
await page.screenshot({ path: path.join(OUT, 'human-review-submit.png') });

// Long filename
const longName = 'q'.repeat(140) + '-' + 'x'.repeat(90) + '.pdf';
fs.copyFileSync(path.join(FIX, 'hay-test-1page.pdf'), path.join(FIX, longName));
await page.goto(`${BASE}/?page=tool-workspace&tool=merge-pdf`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1600);
await page.locator('input[type=file]').first().setInputFiles([path.join(FIX, longName), path.join(FIX, 'hay-test-2page-b.pdf')]);
await page.waitForTimeout(1200);
const lf = await page.evaluate(() => {
  const spans = [...document.querySelectorAll('main span')].filter((s) => (s.textContent || '').length > 120);
  const el = spans[0]; const b = el?.getBoundingClientRect();
  return { found: !!el, w: b ? Math.round(b.width) : null, sw: document.documentElement.scrollWidth, iw: innerWidth, overflowHidden: el ? getComputedStyle(el).overflow : null };
});
await page.screenshot({ path: path.join(OUT, 'long-filename.png') });
rec({ test: 'long-filename', ...lf });

// Toast dismiss
await page.locator('button', { hasText: /Try Sample PDF/ }).first().click().catch(() => {});
await page.waitForTimeout(1200);
const runBtn = page.locator('button', { hasText: /^Run / }).first();
await runBtn.click().catch(() => {});
await page.waitForTimeout(6000);
const before = await page.locator('[role=status]').count();
await page.locator('[role=status] button', { hasText: /Dismiss/ }).first().click().catch(() => {});
await page.waitForTimeout(900);
rec({ test: 'toast-dismiss', before, after: await page.locator('[role=status]').count(), text: await page.locator('[role=status]').first().textContent().catch(() => null) });

// Checkout guest dialog
await page.goto(`${BASE}/?page=pricing`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);
await page.locator('button', { hasText: /Buy 10 Credits/i }).first().click().catch(() => {});
await page.waitForTimeout(1800);
const pay = await page.evaluate(() => {
  const dlg = [...document.querySelectorAll('div')].find((d) => /Verify & Confirm Checkout/.test(d.textContent || '') && d.getBoundingClientRect().width < 900 && d.getBoundingClientRect().width > 300);
  if (!dlg) return null;
  return { btns: [...dlg.querySelectorAll('button')].map((b) => ({ t: (b.textContent || '').trim().slice(0, 40), disabled: b.disabled, visible: b.getBoundingClientRect().height > 0 })), text: (dlg.textContent || '').slice(0, 300) };
});
await page.screenshot({ path: path.join(OUT, 'checkout-dialog.png') });
rec({ test: 'checkout-guest', ...(pay || {}) });

fs.writeFileSync(path.join(OUT, 'tail.json'), JSON.stringify(res, null, 1));
await browser.close();
process.exit(0);