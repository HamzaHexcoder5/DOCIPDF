import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const { PDFDocument } = require('D:/QA/hay-pdf (3)/node_modules/pdf-lib');
const BASE = 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts3/evidence';
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
const b = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });
const p = await ctx.newPage(); p.setDefaultTimeout(90000);
const box = async (items) => p.evaluate((items) => {
  document.querySelectorAll('[data-qa]').forEach((n) => n.remove());
  for (const it of items) {
    const el = document.createElement('div'); el.setAttribute('data-qa', '1');
    el.style.cssText = 'position:fixed;left:' + it.x + 'px;top:' + it.y + 'px;width:' + it.w + 'px;height:' + it.h + 'px;border:3px solid #FF1A1A;border-radius:4px;z-index:999999;pointer-events:none;box-shadow:0 0 0 2px rgba(255,255,255,.85)';
    document.body.append(el);
    if (it.label) { const t = document.createElement('div'); t.setAttribute('data-qa', '1'); t.style.cssText = 'position:fixed;left:' + Math.max(4, it.x) + 'px;top:' + Math.max(4, it.y - 25) + 'px;background:#FF1A1A;color:#fff;font:700 12px Segoe UI,Arial;padding:2px 7px;border-radius:3px;z-index:1000000'; t.textContent = it.label; document.body.append(t); }
  }
}, items);
const shot = (n) => p.screenshot({ path: OUT + '/' + n, animations: 'disabled' });
const out = []; const rec = (o) => { out.push(o); console.log(JSON.stringify(o).slice(0, 240)); };
let dl = []; p.on('download', (d) => { const pp = 'D:/QA/hay-pdf (3)/qa/artifacts3/downloads/' + Date.now() + '_' + d.suggestedFilename(); const s = d.saveAs(pp).catch(() => {}); dl.push({ path: pp, saved: s }); });

for (const v of ['-5', '999']) {
  await p.goto(BASE + '/?page=tool-workspace&tool=crop-pages', { waitUntil: 'commit', timeout: 90000 });
  await p.waitForTimeout(2500);
  await p.locator('input[type=file]').first().setInputFiles(FIX + '/hay-test-1page.pdf');
  await p.waitForTimeout(2000);
  await p.locator('input[type=number]').first().fill(v);
  await p.locator('button', { hasText: /^Run / }).first().click(); await p.waitForTimeout(4000);
  dl = []; await p.locator('button', { hasText: /^Download / }).first().click().catch(() => {});
  for (let i = 0; i < 25 && !dl.length; i++) await p.waitForTimeout(250);
  let boxes = null; if (dl[0]) { await dl[0].saved; try { const d = await PDFDocument.load(fs.readFileSync(dl[0].path)); const pg = d.getPage(0); boxes = { media: pg.getMediaBox(), crop: pg.getCropBox() }; } catch { boxes = 'bad'; } }
  rec({ test: 'crop-' + v, boxes });
}

await p.goto(BASE + '/?page=reviews', { waitUntil: 'commit', timeout: 90000 });
await p.waitForTimeout(3500);
await p.getByPlaceholder('e.g. Ananya S.').fill('QA Audit');
await p.getByPlaceholder('you@example.com').fill('qa.audit.test@example.com');
await p.getByPlaceholder('Brief summary of your experience').fill('QA AUDIT TEST - ignore');
await p.getByPlaceholder('Share what worked well or what we can improve...').fill('Automated audit demonstration of confirmation feedback.');
await p.locator('button[type=submit]').first().click();
await p.waitForTimeout(1800);
const rv = await p.evaluate(() => {
  const inlineEl = [...document.querySelectorAll('*')].find((e) => /review has been received/i.test(e.textContent || '') && e.children.length === 0);
  const toast = document.querySelector('[role=status]');
  const mk = (r) => r ? { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4, w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 } : null;
  return { inline: mk(inlineEl && inlineEl.getBoundingClientRect()), toast: mk(toast && toast.getBoundingClientRect()) };
});
await box([].concat(rv.inline ? [{ ...rv.inline, label: 'Inline confirmation' }] : [], rv.toast ? [{ ...rv.toast, label: 'Second success toast' }] : []));
await shot('P4-reviews-dual.png');
rec({ test: 'reviews-dual', rv });

await p.goto(BASE + '/?page=contact', { waitUntil: 'commit', timeout: 90000 });
await p.waitForTimeout(3000);
await p.fill('#contact-name', '   ');
await p.fill('#contact-email', 'qa.audit.test@example.com');
await p.fill('#contact-country', 'India');
await p.fill('#contact-subject', 'QA whitespace audit');
await p.fill('#contact-requirement', 'Whitespace-only customer name test.');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(4000);
await p.evaluate(() => window.scrollTo(0, 400));
await p.waitForTimeout(300);
const sb = await p.evaluate(() => { const el = document.querySelector('button[type=submit]'); const r = el.getBoundingClientRect(); return { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4, w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 }; });
await box([{ ...sb, label: 'Click → no confirmation, no error' }]);
await shot('P1-contact-whitespace.png');

await p.goto(BASE + '/?page=contact', { waitUntil: 'commit', timeout: 90000 });
await p.waitForTimeout(3000);
await p.fill('#contact-name', 'QA Audit');
await p.fill('#contact-email', 'a@b');
await p.fill('#contact-country', 'India');
await p.fill('#contact-subject', 'QA email without TLD');
await p.fill('#contact-requirement', 'Testing weak email validation.');
await p.locator('button[type=submit]').click();
await p.waitForTimeout(4500);
await p.evaluate(() => window.scrollTo(0, 0));
await p.waitForTimeout(400);
const cb = await p.evaluate(() => { const el = document.querySelector('#contact-email'); const r = el.getBoundingClientRect(); return { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4, w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 }; });
const conf = await p.evaluate(() => { const el = [...document.querySelectorAll('*')].find((e) => /Request Confirmed/i.test(e.textContent || '') && e.children.length === 0); if (!el) return null; const r = el.parentElement.getBoundingClientRect(); return { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4, w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 }; });
await box([].concat(conf ? [{ ...conf, label: '“a@b” accepted — 200 OK' }] : [], [{ ...cb, label: 'Invalid email passes' }]));
await shot('P2-contact-email.png');

await p.goto(BASE + '/?page=human-review', { waitUntil: 'commit', timeout: 90000 });
await p.waitForTimeout(3000);
await p.locator('#human-review-instructions').fill('Please verify margins and table alignment.');
await p.locator('button', { hasText: /Confirm & Submit Human Review Order/i }).first().click();
await p.waitForTimeout(1500);
const hb = await p.evaluate(() => { const el = [...document.querySelectorAll('button')].find((x) => /Confirm & Submit/.test(x.textContent || '')); const r = el.getBoundingClientRect(); return { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4, w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 }; });
await box([{ ...hb, label: 'Click → nothing happens (guest)' }]);
await shot('P3-human-review.png');

await p.goto(BASE + '?page=tool-workspace&tool=add-text', { waitUntil: 'commit', timeout: 90000 });
await p.waitForTimeout(3500);
await p.locator('input[type=file]').first().setInputFiles(FIX + '/hay-test-1page.pdf');
await p.waitForTimeout(2500);
await p.locator('input[placeholder*="Text" i]').first().fill('QA STAMP');
await p.locator('button', { hasText: /^Queue / }).first().click().catch(() => {});
await p.locator('input[type=number]').first().fill('99');
await p.locator('button', { hasText: /^Run / }).first().click(); await p.waitForTimeout(4500);
await p.evaluate(() => { const el = [...document.querySelectorAll('*')].find((e) => (e.textContent || '').trim() === 'Result Ready'); if (el) el.scrollIntoView({ block: 'center' }); });
await p.waitForTimeout(400);
const pg99 = await p.evaluate(() => { const el = document.querySelector('input[type=number]'); const r = el.getBoundingClientRect(); return { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4, w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 }; });
const rr = await p.evaluate(() => { const el = [...document.querySelectorAll('*')].find((e) => (e.textContent || '').trim() === 'Result Ready'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x) - 60, y: Math.round(r.y) - 6, w: Math.round(r.width) + 200, h: Math.round(r.height) + 12 }; });
await box([{ ...pg99, label: 'Page 99 on a 1-page PDF' }].concat(rr ? [{ ...rr, label: '“Applied 1 edit(s)”' }] : []));
await shot('P5-edit-page99.png');

await p.goto(BASE + '/?page=reviews', { waitUntil: 'commit', timeout: 90000 }); await p.waitForTimeout(3000);
const attrs = await p.evaluate(() => [...document.querySelectorAll('form input, form textarea, form select')].map((e) => ({ tag: e.tagName, id: e.id, type: e.type, max: e.maxLength, min: e.minLength, required: e.required, opts: e.options ? e.options.length : null })));
rec({ test: 'review-attrs', attrs });
await p.goto(BASE + '/?page=human-review', { waitUntil: 'commit', timeout: 90000 }); await p.waitForTimeout(3000);
const hattrs = await p.evaluate(() => [...document.querySelectorAll('main input, main textarea, main select')].map((e) => ({ tag: e.tagName, id: e.id, type: e.type, max: e.maxLength, min: e.minLength, required: e.required, opts: e.options ? e.options.length : null })));
rec({ test: 'hr-attrs', hattrs });

fs.writeFileSync(OUT + '/capture4.json', JSON.stringify(out, null, 1));
await b.close(); process.exit(0);