import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:3100';
const OUT = 'D:/QA/hay-pdf (3)/qa/fix-verify/after-doc';
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
fs.mkdirSync(OUT, { recursive: true });
const log = [];
const rec = (o) => { log.push(o); console.log(JSON.stringify(o).slice(0, 160)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
let downloads = [];
page.on('download', (d) => { const p = path.join(OUT, 'dl_' + Date.now() + '_' + d.suggestedFilename()); const saved = d.saveAs(p).catch(() => {}); downloads.push({ path: p, saved }); });

const go = async (url, wait = 1600) => { await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 120000 }); await page.waitForTimeout(wait); };
const shot = async (name, clip) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, name + '.png'), clip, animations: 'disabled' }); rec({ name, clip: clip ? 'crop' : 'full' }); };
const clipOf = async (text, padding = 12, maxW = 1400) => page.evaluate(({ text, padding, maxW }) => {
  const el = [...document.querySelectorAll('div,section')].filter((e) => (e.textContent || '').includes(text) && e.getBoundingClientRect().width > 250 && e.getBoundingClientRect().height > 60)
    .sort((a, b) => a.getBoundingClientRect().height - b.getBoundingClientRect().height)[0];
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const x = Math.max(0, r.x - padding);
  const y = Math.max(0, r.y - padding);
  return { x, y, width: Math.min(maxW, r.width + padding * 2), height: Math.min(820, r.height + padding * 2) };
}, { text, padding, maxW });

// A-01 hero
await page.setViewportSize({ width: 1440, height: 900 });
await go('/?page=home');
await shot('A-01', { x: 0, y: 0, width: 1440, height: 760 });
// A-02 studio card
const a2 = await page.evaluate(() => {
  const el = [...document.querySelectorAll('div')].find((e) => /Diagnosis, Rescue & Redaction/.test(e.textContent || '') && e.getBoundingClientRect().width > 400 && e.getBoundingClientRect().height < 220);
  const r = el?.getBoundingClientRect();
  return r ? { x: Math.max(0, r.x - 6), y: Math.max(0, r.y - 6), width: Math.round(r.width + 12), height: Math.round(r.height + 12) } : null;
});
if (a2) await shot('A-02', a2);
// A-03 tools
await page.setViewportSize({ width: 1320, height: 900 });
await go('/?page=tools');
await shot('A-03', { x: 0, y: 0, width: 1320, height: 420 });
// A-04 pricing currency (desktop)
await page.setViewportSize({ width: 1440, height: 900 });
await go('/?page=pricing', 4500);
const a4 = await page.evaluate(() => {
  const label = [...document.querySelectorAll('span')].find((e) => /DISPLAY CURRENCY/i.test(e.textContent || ''));
  let el = label; while (el && !(el.className || '').toString().includes('rounded-2xl')) el = el.parentElement;
  const r = el?.getBoundingClientRect();
  return r ? { x: Math.max(0, r.x - 6), y: Math.max(0, r.y - 6), width: Math.round(r.width + 12), height: Math.round(r.height + 12) } : null;
});
if (a4) await shot('A-04', a4);
// A-04b band mobile
await page.setViewportSize({ width: 375, height: 812 });
await go('/?page=pricing', 4500);
await page.evaluate(() => window.scrollTo(0, 250));
await page.waitForTimeout(400);
const a4b = await page.evaluate(() => {
  const el = [...document.querySelectorAll('div')].find((e) => /Global Multi-Currency Billing/.test(e.textContent || '') && e.getBoundingClientRect().height < 240 && e.getBoundingClientRect().height > 40);
  const r = el?.getBoundingClientRect();
  return r ? { x: Math.max(0, r.x - 4), y: Math.max(0, r.y - 4), width: Math.round(r.width + 8), height: Math.round(r.height + 8) } : null;
});
if (a4b) await shot('A-04-mobile', a4b);
// A-05 table mobile
await go('/?page=pricing', 4000);
await page.evaluate(() => document.querySelector('table')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(600);
await shot('A-05', { x: 0, y: 150, width: 375, height: 600 });
// A-06 contact 320
await page.setViewportSize({ width: 320, height: 700 });
await go('/?page=contact');
await page.evaluate(() => document.getElementById('contact-attachment')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(400);
await shot('A-06', { x: 0, y: 80, width: 320, height: 520 });
// A-07 menu after nav
await page.setViewportSize({ width: 375, height: 667 });
await go('/?page=home');
await page.locator('header button[aria-label*="menu" i]').first().click();
await page.waitForTimeout(500);
await page.locator('div button', { hasText: /^Pricing$/ }).last().click().catch(() => {});
await page.waitForTimeout(900);
await shot('A-07', { x: 0, y: 0, width: 375, height: 667 });
// A-08 DNA card
await page.setViewportSize({ width: 1440, height: 900 });
await go('/?page=home');
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Launch Document DNA/.test(x.textContent || '')); b?.scrollIntoView({ block: 'center' }); });
await page.waitForTimeout(500);
const a8 = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => /Launch Document DNA/.test(b.textContent || ''));
  let card = btn?.parentElement; while (card && !(card.querySelector('li') && card.querySelector('p'))) card = card.parentElement;
  const r = card?.getBoundingClientRect();
  return r ? { x: Math.max(0, r.x - 6), y: Math.max(0, r.y - 6), width: Math.round(r.width + 12), height: Math.round(r.height + 12) } : null;
});
if (a8) await shot('A-08', a8);
// A-10 CTA
await go('/?page=home');
await shot('A-10', { x: 60, y: 380, width: 760, height: 300 });

// B-01 split error
await go('/?page=tool-workspace&tool=split-pdf');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-3page.pdf'));
await page.waitForTimeout(2000);
await page.locator('input[type=text]').first().fill('abc');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(2500);
await shot('B-01', { x: 80, y: 250, width: 1280, height: 620 });
// B-02 upload reject
await go('/?page=tool-workspace&tool=merge-pdf');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'not-a-pdf.txt'));
await page.waitForTimeout(900);
const b2 = await page.evaluate(() => { const a = document.querySelector('[role=alert]'); if (!a) return null; const r = a.getBoundingClientRect(); return { x: Math.max(0, r.x - 10), y: Math.max(0, r.y - 40), width: Math.round(r.width + 20), height: Math.round(r.height + 60) }; });
if (b2) await shot('B-02', b2);
// B-03 guest limit
await go('/?page=tool-workspace&tool=merge-pdf');
await page.evaluate(() => { try { localStorage.setItem('hay_pdf_guest_uses', '5'); } catch {} });
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(1800);
await shot('B-03', { x: 0, y: 60, width: 1440, height: 520 });
await page.evaluate(() => { try { localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
// B-05 contact whitespace error
await page.setViewportSize({ width: 1440, height: 900 });
await go('/?page=contact');
await page.fill('#contact-name', '   ');
await page.fill('#contact-email', 'qa@example.com');
await page.fill('#contact-country', 'India');
await page.fill('#contact-subject', 'Whitespace name');
await page.fill('#contact-requirement', 'Whitespace name test.');
await page.locator('button[type=submit]').click();
await page.waitForTimeout(900);
await shot('B-05', { x: 0, y: 300, width: 1440, height: 600 });
// B-06 HR guest
await go('/?page=human-review');
await page.locator('#human-review-instructions').fill('Check margins and tables thoroughly.');
const cb = page.locator('input[type=checkbox]').first();
if (await cb.count()) await cb.check().catch(() => {});
await page.locator('button', { hasText: /Confirm & Submit Human Review Order/i }).first().click();
await page.waitForTimeout(1600);
await shot('B-06', { x: 0, y: 0, width: 1440, height: 500 });
// B-09 word reject
await go('/?page=tool-workspace&tool=word-to-pdf');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-1page.pdf'));
await page.waitForTimeout(900);
const b9 = await page.evaluate(() => { const a = document.querySelector('[role=alert]'); if (!a) return null; const r = a.getBoundingClientRect(); return { x: Math.max(0, r.x - 10), y: Math.max(0, r.y - 40), width: Math.round(r.width + 20), height: Math.round(r.height + 60) }; });
if (b9) await shot('B-09', b9);
// B-10 empty text
await go('/?page=tool-workspace&tool=text-to-pdf');
await page.locator('textarea').first().fill('');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(1800);
await shot('B-10', { x: 60, y: 220, width: 1300, height: 560 });
// B-11 extract -1
await go('/?page=tool-workspace&tool=extract-pages');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-3page.pdf'));
await page.waitForTimeout(2000);
await page.locator('input[type=text]').first().fill('-1');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(2200);
await shot('B-11', { x: 60, y: 240, width: 1300, height: 560 });
// B-12 crop 999
await go('/?page=tool-workspace&tool=crop-pages');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-1page.pdf'));
await page.waitForTimeout(2000);
await page.locator('input[type=number]').first().fill('999');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(1800);
await shot('B-12', { x: 60, y: 260, width: 1300, height: 520 });
// B-13 arabic
await page.setViewportSize({ width: 1440, height: 900 });
await go('/?page=home&lang=ar');
await page.waitForTimeout(1200);
await shot('B-13', { x: 0, y: 0, width: 1440, height: 760 });
await go('/?page=home&lang=en', 800);
// B-19 email
await go('/?page=contact');
await page.fill('#contact-name', 'QA Audit');
await page.fill('#contact-email', 'a@b');
await page.fill('#contact-country', 'India');
await page.fill('#contact-subject', 'QA email');
await page.fill('#contact-requirement', 'Email validation test.');
await page.locator('button[type=submit]').click();
await page.waitForTimeout(900);
await shot('B-19', { x: 0, y: 300, width: 1440, height: 600 });
// B-21 404
await go('/?page=does-not-exist');
await shot('B-21', { x: 0, y: 0, width: 1440, height: 700 });
// B-22 tool 404
await go('/?page=tool-workspace&tool=bad-id');
await shot('B-22', { x: 0, y: 0, width: 1440, height: 700 });

// B-08 metadata: clean then view
await go('/?page=tool-workspace&tool=remove-metadata');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'clean.pdf'));
await page.waitForTimeout(2000);
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(3000);
downloads = [];
await page.locator('button', { hasText: /^Download / }).first().click().catch(() => {});
for (let i = 0; i < 40 && !downloads.length; i++) await page.waitForTimeout(200);
if (downloads[0]) {
  await downloads[0].saved;
  await go('/?page=tool-workspace&tool=metadata-viewer');
  await page.locator('input[type=file]').first().setInputFiles(downloads[0].path);
  await page.waitForTimeout(2500);
  await shot('B-08', { x: 60, y: 180, width: 1300, height: 700 });
  rec({ b08: 'captured' });
}

fs.writeFileSync(path.join(OUT, 'log.json'), JSON.stringify(log, null, 1));
await browser.close();
process.exit(0);