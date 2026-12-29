import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const { PDFDocument } = require('D:/QA/hay-pdf (3)/node_modules/pdf-lib');
const JSZip = require('D:/QA/hay-pdf (3)/node_modules/jszip');

const BASE = 'http://127.0.0.1:3100';
const OUT = 'D:/QA/hay-pdf (3)/qa/fix-verify';
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
fs.mkdirSync(OUT, { recursive: true });
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 260)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
let downloads = [];
page.on('download', (d) => { const p = path.join(OUT, Date.now() + '_' + d.suggestedFilename()); const saved = d.saveAs(p).catch(() => {}); downloads.push({ name: d.suggestedFilename(), path: p, saved }); });
const open = async (url) => { await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 120000 }); await page.waitForTimeout(1500); };

// A-01 hero gap
await page.setViewportSize({ width: 1920, height: 1080 });
await open('/?page=home');
const g1 = await page.evaluate(() => {
  const hdr = document.querySelector('header').getBoundingClientRect();
  const eb = [...document.querySelectorAll('p,span,div')].find((e) => /EVERY DOCUMENT\. PERFECTLY PREPARED/i.test(e.textContent || '') && e.children.length === 0)?.getBoundingClientRect();
  return { navBottom: Math.round(hdr.bottom), eyebrowTop: eb ? Math.round(eb.top) : null, gap: eb ? Math.round(eb.top - hdr.bottom) : null };
});
rec({ test: 'A-01 hero gap', ...g1 });
await page.screenshot({ path: path.join(OUT, 'after-home-1920.png'), fullPage: false });
await page.setViewportSize({ width: 375, height: 812 });
await open('/?page=home');
await page.screenshot({ path: path.join(OUT, 'after-home-375.png') });
const g2 = await page.evaluate(() => {
  const hdr = document.querySelector('header').getBoundingClientRect();
  const eb = [...document.querySelectorAll('p,span,div')].find((e) => /EVERY DOCUMENT\. PERFECTLY PREPARED/i.test(e.textContent || '') && e.children.length === 0)?.getBoundingClientRect();
  return eb ? Math.round(eb.top - hdr.bottom) : null;
});
rec({ test: 'A-01 mobile gap', gap: g2 });

// A-02 sheen + A-08 gap
await page.setViewportSize({ width: 1440, height: 900 });
await open('/?page=home');
const a2 = await page.evaluate(() => {
  const card = [...document.querySelectorAll('div')].find((e) => /Intelligent Studio/.test(e.textContent || '') && e.getBoundingClientRect().width > 300 && e.getBoundingClientRect().height < 200);
  if (!card) return null;
  const bar = [...card.querySelectorAll('div')].find((e) => String(e.className).includes('via-[#FF5A0A]'));
  const r = bar?.getBoundingClientRect();
  const title = [...card.querySelectorAll('p')].find((e) => /Diagnosis, Rescue/i.test(e.textContent || ''));
  const tr = title?.getBoundingClientRect();
  const hit = tr ? document.elementFromPoint(tr.left + 10, tr.top + 5) : null;
  return { barHeight: r ? Math.round(r.height) : null, hasBlur: !!card.querySelector('[class*="blur-xl"]'), titleOnTop: hit === title || title?.contains(hit) };
});
rec({ test: 'A-02 sheen', ...(a2 || {}) });
const a8 = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => /Launch Document DNA/.test(b.textContent || ''));
  if (!btn) return null;
  let card = btn.parentElement; while (card && !(card.querySelector('li') && card.querySelector('p'))) card = card.parentElement;
  const lis = card ? [...card.querySelectorAll('li')] : [];
  const last = lis[lis.length - 1];
  return last ? Math.round(btn.getBoundingClientRect().top - last.getBoundingClientRect().bottom) : null;
});
rec({ test: 'A-08 DNA gap', gap: a8 });

// A-03 tools overlap
await page.setViewportSize({ width: 1320, height: 900 });
await open('/?page=tools');
const a3 = await page.evaluate(() => {
  const p = [...document.querySelectorAll('p')].find((e) => /Search across|toolkit|83/i.test(e.textContent || '') && e.getBoundingClientRect().width > 300);
  if (!p) return null;
  const r = p.getBoundingClientRect();
  const el = document.elementFromPoint(r.left + 20, r.top + 8);
  return { textIsTop: el === p || p.contains(el), tag: el?.tagName };
});
rec({ test: 'A-03 tools copy', ...(a3 || {}) });
await page.screenshot({ path: path.join(OUT, 'after-tools-1320.png') });

// A-04 currency layout + mobile band
await page.setViewportSize({ width: 1440, height: 900 });
await open('/?page=pricing');
await page.waitForTimeout(2500);
const a4 = await page.evaluate(() => {
  const label = [...document.querySelectorAll('span')].find((e) => /Currency/i.test(e.textContent || ''));
  const card = label?.closest('div[class*="rounded-2xl"]');
  const cr = card?.getBoundingClientRect();
  const btn = card?.querySelector('button');
  const br = btn?.getBoundingClientRect();
  return cr && br ? { cardW: Math.round(cr.width), emptyRight: Math.round(cr.right - br.right), hasCustomSelect: !!btn } : null;
});
rec({ test: 'A-04 currency', ...(a4 || {}) });
await page.setViewportSize({ width: 375, height: 812 });
await open('/?page=pricing');
await page.evaluate(() => window.scrollTo(0, 300));
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(OUT, 'after-pricing-375.png') });

// A-05 table headers + keyboard
const a5 = await page.evaluate(() => {
  const wrap = document.querySelector('[role="region"][aria-label*="comparison" i]');
  const table = document.querySelector('table');
  const th = table?.querySelector('th');
  const cs = th ? getComputedStyle(th) : null;
  return { region: !!wrap, tabIndex: wrap?.getAttribute('tabindex'), thFont: cs?.fontSize, thWeight: cs?.fontWeight, hint: !!document.body.innerText.match(/Swipe sideways/i) };
});
rec({ test: 'A-05 table', ...a5 });

// A-06 contact 320
await page.setViewportSize({ width: 320, height: 700 });
await open('/?page=contact');
const a6 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
rec({ test: 'A-06 contact 320', ...a6 });

// A-07 mobile menu close
await page.setViewportSize({ width: 375, height: 667 });
await open('/?page=home');
await page.locator('header button[aria-label*="menu" i]').first().click();
await page.waitForTimeout(500);
await page.locator('div button', { hasText: /^Pricing$/ }).last().click().catch(() => {});
await page.waitForTimeout(900);
const a7 = await page.evaluate(() => ({ url: location.search, menuVisible: !!document.querySelector('header button[aria-label*="menu" i][aria-expanded="true"]') }));
rec({ test: 'A-07 menu', ...a7 });

// A-10 contrast color
await page.setViewportSize({ width: 1440, height: 900 });
await open('/?page=home');
const a10 = await page.evaluate(() => {
  const b = [...document.querySelectorAll('button')].find((x) => /Upload PDF/i.test(x.textContent || ''));
  const cs = b ? getComputedStyle(b) : null;
  return { bg: cs?.backgroundColor, color: cs?.color };
});
rec({ test: 'A-10 CTA', ...(a10 || {}) });

// B-01 split invalid
await open('/?page=tool-workspace&tool=split-pdf');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-3page.pdf'));
await page.waitForTimeout(2000);
await page.locator('input[type=text]').first().fill('abc');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(2500);
const b1 = { alert: await page.locator('[role=alert]').first().textContent().catch(() => null), ready: await page.locator('text=Result Ready').count() };
rec({ test: 'B-01 split abc', ...b1 });

// B-11 extract -1 and valid
await open('/?page=tool-workspace&tool=extract-pages');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-3page.pdf'));
await page.waitForTimeout(2000);
await page.locator('input[type=text]').first().fill('-1');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(2500);
const b11a = { alert: await page.locator('[role=alert]').first().textContent().catch(() => null), ready: await page.locator('text=Result Ready').count() };
await page.locator('input[type=text]').first().fill('1,3');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(3500);
const b11b = { ready: await page.locator('text=Result Ready').count() };
rec({ test: 'B-11 extract', negative: b11a, valid: b11b });

// B-12 crop 999 then 5
await open('/?page=tool-workspace&tool=crop-pages');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-1page.pdf'));
await page.waitForTimeout(2000);
await page.locator('input[type=number]').first().fill('999');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(2000);
const b12a = { alert: await page.locator('[role=alert]').first().textContent().catch(() => null), ready: await page.locator('text=Result Ready').count() };
await page.locator('input[type=number]').first().fill('5');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(3000);
const b12b = { ready: await page.locator('text=Result Ready').count() };
rec({ test: 'B-12 crop', invalid: b12a, valid: b12b });

// B-10 empty text
await open('/?page=tool-workspace&tool=text-to-pdf');
await page.locator('textarea').first().fill('');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(1800);
rec({ test: 'B-10 empty text', alert: await page.locator('[role=alert]').first().textContent().catch(() => null), ready: await page.locator('text=Result Ready').count() });

// B-09 word wrong file
await open('/?page=tool-workspace&tool=word-to-pdf');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-1page.pdf'));
await page.waitForTimeout(1500);
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(2500);
rec({ test: 'B-09 word', alert: (await page.locator('[role=alert]').first().textContent().catch(() => null))?.slice(0, 140) });

// B-06 human review guest submit
await open('/?page=human-review');
await page.locator('#human-review-instructions').fill('Check margins and tables thoroughly.');
const cb = page.locator('input[type=checkbox]').first();
if (await cb.count()) await cb.check().catch(() => {});
const popupP = page.waitForEvent('popup', { timeout: 12000 }).catch(() => null);
await page.locator('button', { hasText: /Confirm & Submit Human Review Order/i }).first().click();
const popup = await popupP;
if (popup) { const u = popup.url(); await popup.close().catch(() => {}); rec({ test: 'B-06 human review guest', popup: true, url: u.slice(0, 90) }); }
else rec({ test: 'B-06 human review guest', popup: false, toast: await page.locator('[role=status]').first().textContent().catch(() => null) });

// B-20 empty queue
await open('/?page=tool-workspace&tool=add-text');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-1page.pdf'));
await page.waitForTimeout(2000);
const qtxt = page.locator('input[placeholder*="Text" i]').first();
await qtxt.fill('').catch(() => {});
await page.locator('button', { hasText: /^Queue / }).first().click();
await page.waitForTimeout(600);
rec({ test: 'B-20 queue', queued: await page.locator('text=/edit action/').count(), toast: await page.locator('[role=status]').first().textContent().catch(() => null) });

// B-22 invalid tool + B-21 unknown page
await open('/?page=tool-workspace&tool=does-not-exist');
rec({ test: 'B-22 tool', h1: await page.locator('h1').first().textContent().catch(() => null) });
await open('/?page=does-not-exist');
rec({ test: 'B-21 page', h1: await page.locator('h1').first().textContent().catch(() => null) });

// B-24 titles
const titles = {};
for (const p of ['about', 'faq', 'privacy', 'terms', 'refunds', 'security', 'blog']) {
  await open(`/?page=${p}`);
  titles[p] = await page.title();
}
rec({ test: 'B-24 titles', unique: new Set(Object.values(titles)).size, titles });

// B-05/B-19 contact validation
await open('/?page=contact');
await page.fill('#contact-name', '   ');
await page.fill('#contact-email', 'qa@example.com');
await page.fill('#contact-country', 'India');
await page.fill('#contact-subject', 'QA whitespace');
await page.fill('#contact-requirement', 'Whitespace name test.');
await page.locator('button[type=submit]').click();
await page.waitForTimeout(1000);
const b5 = { error: await page.locator('[role=alert]').first().textContent().catch(() => null), confirmation: await page.locator('text=/Request Confirmed/').count() };
await page.fill('#contact-name', 'QA Audit');
await page.fill('#contact-email', 'a@b');
await page.locator('button[type=submit]').click();
await page.waitForTimeout(800);
const b19 = await page.locator('[role=alert]').first().textContent().catch(() => null);
rec({ test: 'B-05/B-19 contact', whitespace: b5, email: b19 });

// B-18 attachment accept
const accept = await page.locator('#contact-attachment').getAttribute('accept');
rec({ test: 'B-18 attachment', accept });

// B-08 metadata producer
await open('/?page=tool-workspace&tool=remove-metadata');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'clean.pdf'));
await page.waitForTimeout(2000);
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(3500);
downloads = [];
await page.locator('button', { hasText: /^Download / }).first().click().catch(() => {});
for (let i = 0; i < 40 && !downloads.length; i++) await page.waitForTimeout(200);
let meta = null;
if (downloads[0]) { await downloads[0].saved; const d = await PDFDocument.load(fs.readFileSync(downloads[0].path)); meta = { title: d.getTitle(), author: d.getAuthor(), producer: d.getProducer(), creator: d.getCreator() }; }
rec({ test: 'B-08 metadata', ...(meta || {}) });

// B-02 wrong type upload
await open('/?page=tool-workspace&tool=merge-pdf');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'not-a-pdf.txt'));
await page.waitForTimeout(900);
rec({ test: 'B-02 upload type', alert: await page.locator('[role=alert]').first().textContent().catch(() => null) });

// B-14 cloud buttons
rec({ test: 'B-14 upload options', buttons: (await page.locator('main button').allTextContents()).slice(0, 8) });

// B-13 language selector
const langInfo = await page.evaluate(() => {
  const sel = document.querySelector('#nav-language-select');
  return { exists: !!sel, options: sel ? sel.options.length : 0, value: sel ? sel.value : null };
});
rec({ test: 'B-13 language control', ...langInfo });

// B-23 beforeunload guard
await page.locator('input[type=file]').first().setInputFiles([path.join(FIX, 'hay-test-1page.pdf'), path.join(FIX, 'hay-test-2page-b.pdf')]);
await page.waitForTimeout(2000);
const b23 = await page.evaluate(() => { const e = new Event('beforeunload', { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; });
rec({ test: 'B-23 beforeunload', prevented: b23 });

// B-03 guest credit limit
await ctx.addInitScript(() => { try { localStorage.setItem('hay_pdf_guest_uses', '5'); } catch {} });
await page.goto(BASE + '/?page=tool-workspace&tool=merge-pdf', { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
const b3 = await page.evaluate(() => ({ banner: /used your 5|complimentary guest|sign in/i.test(document.body.innerText) }));
const runDisabled = await page.locator('button', { hasText: /^Run / }).first().isDisabled().catch(() => null);
rec({ test: 'B-03 guest limit', ...b3, runDisabled });

fs.writeFileSync(path.join(OUT, 'verify.json'), JSON.stringify(res, null, 1));
await browser.close();
process.exit(0);