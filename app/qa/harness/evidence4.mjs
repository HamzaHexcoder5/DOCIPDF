import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const { PDFDocument } = require('D:/QA/hay-pdf (3)/node_modules/pdf-lib');
const JSZip = require('D:/QA/hay-pdf (3)/node_modules/jszip');
const BASE = 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts3/evidence';
const DL = 'D:/QA/hay-pdf (3)/qa/artifacts3/downloads';
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(DL, { recursive: true });
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 300)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
let downloads = [];
page.on('download', (d) => { const p = path.join(DL, Date.now() + '_' + d.suggestedFilename()); const saved = d.saveAs(p).catch(() => {}); downloads.push({ name: d.suggestedFilename(), path: p, saved }); });
const responses = [];
page.on('response', (r) => { if (r.url().includes('/api/')) responses.push({ url: r.url().replace(BASE, ''), status: r.status() }); });
const box = async (items) => page.evaluate((items) => {
  document.querySelectorAll('[data-qa]').forEach((n) => n.remove());
  for (const it of items) {
    const b = document.createElement('div'); b.setAttribute('data-qa', '1');
    b.style.cssText = `position:fixed;left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px;border:3px solid #FF1A1A;border-radius:4px;z-index:999999;pointer-events:none;box-shadow:0 0 0 2px rgba(255,255,255,.85)`;
    document.body.append(b);
    if (it.label) { const t = document.createElement('div'); t.setAttribute('data-qa', '1'); t.style.cssText = `position:fixed;left:${Math.max(4, it.x)}px;top:${Math.max(4, it.y - 25)}px;background:#FF1A1A;color:#fff;font:700 12px Segoe UI,Arial;padding:2px 7px;border-radius:3px;z-index:1000000`; t.textContent = it.label; document.body.append(t); }
  }
}, items);
const shot = async (n) => { await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, n), timeout: 20000, animations: 'disabled' }); };

// N1 whitespace contact with API response capture
await page.goto(`${BASE}/?page=contact`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
responses.length = 0;
await page.fill('#contact-name', '   ');
await page.fill('#contact-email', 'qa.audit.test@example.com');
await page.fill('#contact-country', 'India');
await page.fill('#contact-subject', 'QA whitespace audit');
await page.fill('#contact-requirement', 'Whitespace-only customer name test.');
await page.locator('button[type=submit]').click();
await page.waitForTimeout(6000);
const n1 = {
  confirmation: await page.locator('text=/stored securely/i').count(),
  alert: await page.locator('[role=alert]').first().textContent().catch(() => null),
  toast: await page.locator('[role=status]').first().textContent().catch(() => null),
  api: responses.slice(),
  nameStill: await page.inputValue('#contact-name'),
};
await shot('N1-contact-whitespace.png');
rec({ test: 'contact-whitespace', ...n1 });

// N2 email a@b accepted
responses.length = 0;
await page.fill('#contact-name', 'QA Audit');
await page.fill('#contact-email', 'a@b');
await page.locator('button[type=submit]').click();
await page.waitForTimeout(6000);
const n2 = { confirmation: await page.locator('text=/stored securely/i').count(), api: responses.slice(), req: await page.locator('text=/REQ-/').first().textContent().catch(() => null) };
await page.evaluate(() => window.scrollTo(0, 0));
await shot('N2-contact-email-notld.png');
rec({ test: 'contact-email-nottld', ...n2 });

// N3 human review guest submit
await page.goto(`${BASE}/?page=human-review`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1800);
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-1page.pdf')).catch(() => {});
await page.waitForTimeout(1500);
await page.locator('#human-review-instructions').fill('Please verify margins, fonts and table alignment.');
const cbox = page.locator('main input[type=checkbox]').first();
if (!(await cbox.isChecked().catch(() => true))) await cbox.check().catch(() => {});
responses.length = 0;
await page.locator('button', { hasText: /Confirm & Submit Human Review Order/i }).first().click();
await page.waitForTimeout(3000);
const n3 = { toast: await page.locator('[role=status]').first().textContent().catch(() => null), alert: await page.locator('[role=alert]').first().textContent().catch(() => null), api: responses.slice(), url: page.url().split('?')[1] };
await shot('N3-human-review-guest.png');
rec({ test: 'human-review-guest', ...n3 });

// N4 reviews double confirmation
await page.goto(`${BASE}/?page=reviews`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2200);
await page.getByPlaceholder('e.g. Ananya S.').fill('QA Audit');
await page.getByPlaceholder('you@example.com').fill('qa.audit.test@example.com');
await page.getByPlaceholder('Brief summary of your experience').fill('QA AUDIT TEST - ignore');
await page.getByPlaceholder('Share what worked well or what we can improve...').fill('Automated audit demonstration of duplicate confirmation.');
await page.locator('button[type=submit]').first().click();
await page.waitForTimeout(3500);
const n4 = await page.evaluate(() => {
  const inline = [...document.querySelectorAll('*')].find((e) => /review has been received/i.test(e.textContent || '') && e.children.length === 0);
  const toast = document.querySelector('[role=status]');
  const mk = (r) => r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null;
  return { inline: mk(inline?.getBoundingClientRect()), toast: mk(toast?.getBoundingClientRect()), toastText: toast?.textContent };
});
await box([...(n4.inline ? [{ ...n4.inline, label: 'Inline confirmation' }] : []), ...(n4.toast ? [{ ...n4.toast, label: 'Duplicate toast' }] : [])]);
await shot('N4-reviews-double.png');
rec({ test: 'reviews-double', ...n4 });

// N5 crop invalid bounds
const crops = [];
for (const v of ['-5', '999']) {
  await page.goto(`${BASE}/?page=tool-workspace&tool=crop-pages`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1500);
  await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-1page.pdf'));
  await page.waitForTimeout(2000);
  const inp = page.locator('input[type=number]').first();
  await inp.fill(v); await inp.blur();
  await page.locator('button', { hasText: /^Run / }).first().click();
  await page.waitForTimeout(4000);
  const summary = (await page.textContent('body')).match(/Cropped[\s\S]{0,80}/)?.[0];
  downloads = [];
  await page.locator('button', { hasText: /^Download / }).first().click().catch(() => {});
  for (let i = 0; i < 30 && !downloads.length; i++) await page.waitForTimeout(250);
  let boxdim = null;
  if (downloads[0]) { await downloads[0].saved; try { boxdim = (await PDFDocument.load(fs.readFileSync(downloads[0].path))).getPage(0).getMediaBox(); } catch { boxdim = 'bad'; } }
  crops.push({ v, summary, box: boxdim });
  if (v === '-5') {
    const r1 = await page.evaluate(() => { const el = [...document.querySelectorAll('*')].find((e) => (e.textContent || '').trim() === 'Result Ready'); el?.scrollIntoView({ block: 'center' }); const i = document.querySelector('input[type=number]'); return i ? { x: Math.round(i.getBoundingClientRect().x) - 4, y: Math.round(i.getBoundingClientRect().y) - 4, w: Math.round(i.getBoundingClientRect().width) + 8, h: Math.round(i.getBoundingClientRect().height) + 8 } : null; });
    await page.waitForTimeout(500);
    if (r1) await box([{ ...r1, label: 'Accepts −5 (min 5) and “succeeds”' }]);
    await shot('N5-crop-invalid.png');
  }
}
rec({ test: 'crop-invalid', crops });

// N7 extract -1 output
await page.goto(`${BASE}/?page=tool-workspace&tool=extract-pages`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-3page.pdf'));
await page.waitForTimeout(2000);
await page.locator('input[type=text]').first().fill('-1');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(4000);
const ready7 = await page.locator('text=Result Ready').count();
downloads = [];
await page.locator('button', { hasText: /^Download / }).first().click().catch(() => {});
for (let i = 0; i < 30 && !downloads.length; i++) await page.waitForTimeout(250);
let pages7 = null;
if (downloads[0]) { await downloads[0].saved; try { pages7 = (await PDFDocument.load(fs.readFileSync(downloads[0].path))).getPageCount(); } catch { pages7 = 'bad'; } }
await page.evaluate(() => { const el = [...document.querySelectorAll('*')].find((e) => (e.textContent || '').trim() === 'Result Ready'); el?.scrollIntoView({ block: 'center' }); });
await page.waitForTimeout(500);
const r7 = await page.evaluate(() => { const i = document.querySelector('input[type=text]'); if (!i) return null; const b = i.getBoundingClientRect(); return { x: Math.round(b.x) - 4, y: Math.round(b.y) - 4, w: Math.round(b.width) + 8, h: Math.round(b.height) + 8 }; });
if (r7) await box([{ ...r7, label: 'Negative page accepted (−1)' }]);
await shot('N7-extract-negative.png');
rec({ test: 'extract-negative', ready: ready7, pages: pages7 });

// N10 currency behaviour
await page.goto(`${BASE}/?page=pricing`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);
const cur = await page.evaluate(() => {
  const sels = [...document.querySelectorAll('select')].map((s) => ({ id: s.id, n: s.options.length }));
  return { sels };
});
const headerSel = page.locator('#pricing-currency');
const opts = await headerSel.locator('option').allTextContents().catch(() => []);
await headerSel.selectOption('USD').catch(() => {});
await page.waitForTimeout(1500);
const usd = await page.evaluate(() => ({ price: document.body.innerText.match(/₹[\d,]+|\$[\d.,]+/g)?.slice(0, 6), checkout: document.body.innerText.match(/INR base|USD base/i)?.[0] }));
// footer select on home
await page.goto(`${BASE}/?page=home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);
const footerCur = await page.evaluate(() => [...document.querySelectorAll('footer select')].map((s) => ({ n: s.options.length, opts: [...s.options].map((o) => o.text).slice(0, 5) })));
rec({ test: 'currency', ...cur, optsCount: opts.length, opts: opts.slice(0, 6), usd, footerCur });

fs.writeFileSync(path.join(OUT, 'evidence.json'), JSON.stringify(res, null, 1));
await browser.close();
process.exit(0);