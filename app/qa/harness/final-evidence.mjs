import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const BASE = 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts2/func';
fs.mkdirSync(OUT, { recursive: true });
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 220)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);

const box = async (items) => page.evaluate((items) => {
  document.querySelectorAll('[data-qa]').forEach((n) => n.remove());
  for (const it of items) {
    const b = document.createElement('div'); b.setAttribute('data-qa', '1');
    b.style.cssText = `position:fixed;left:${it.x}px;top:${it.y}px;width:${it.w}px;height:${it.h}px;border:3px solid #FF1A1A;border-radius:4px;z-index:999999;pointer-events:none;box-shadow:0 0 0 2px rgba(255,255,255,.85)`;
    document.body.append(b);
    if (it.label) {
      const t = document.createElement('div'); t.setAttribute('data-qa', '1');
      t.style.cssText = `position:fixed;left:${Math.max(4, it.x)}px;top:${Math.max(4, it.y - 25)}px;background:#FF1A1A;color:#fff;font:700 12px/1.4 Segoe UI,Arial;padding:2px 7px;border-radius:3px;z-index:1000000;pointer-events:none;white-space:nowrap`;
      t.textContent = it.label; document.body.append(t);
    }
  }
}, items);
const rectOf = async (text, nth = 0) => page.evaluate(({ text, nth }) => {
  const els = [...document.querySelectorAll('button,h1,h2,h3,p,div,span')].filter((e) => e.children.length === 0 && (e.textContent || '').trim().includes(text));
  const el = els[nth]; if (!el) return null; const r = el.getBoundingClientRect();
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
}, { text, nth });
const shot = async (n) => { await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, n), timeout: 20000, animations: 'disabled' }); };

// B3 guest credits
await ctx.addInitScript(() => { try { localStorage.setItem('hay_pdf_guest_uses', '5'); } catch {} });
await page.goto(`${BASE}/?page=tool-workspace&tool=merge-pdf`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);
const runBtn = await rectOf('Run Merge PDF');
const uses = await page.evaluate(() => localStorage.getItem('hay_pdf_guest_uses'));
if (runBtn) await box([{ ...runBtn, label: 'Run enabled with guest uses = 5' }]);
await shot('B3-guest-limit.png');
rec({ test: 'guest-limit', uses, runEnabled: await page.locator('button', { hasText: /^Run / }).first().isEnabled().catch(() => null), banner: await page.locator('text=/credits remaining|trials are used/i').count() });

// B1 split abc with red box
await page.goto(`${BASE}/?page=tool-workspace&tool=split-pdf`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-3page.pdf');
await page.waitForTimeout(2200);
await page.locator('input[type=text]').first().fill('abc');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(4500);
const rr = await rectOf('Result Ready');
const dbb = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Download /.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; });
await box([...(rr ? [{ ...rr, label: '“Success” for invalid range' }] : []), ...(dbb ? [{ ...dbb, w: dbb.w + 4, h: dbb.h + 4, label: 'Empty ZIP download' }] : [])]);
await shot('B1-split-invalid.png');
rec({ test: 'split-abc', ready: !!rr, download: !!dbb });

// B9 empty text-to-pdf
await page.goto(`${BASE}/?page=tool-workspace&tool=text-to-pdf`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
await page.locator('textarea').first().fill('');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(4000);
const rr2 = await rectOf('Result Ready');
if (rr2) await box([{ ...rr2, w: rr2.w + 260, label: 'Blank PDF produced from empty input' }]);
await shot('B9-empty-text-pdf.png');
rec({ test: 'empty-text', ready: !!rr2 });

// B7 reviews duplicate
await page.goto(`${BASE}/?page=reviews`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2200);
await page.getByPlaceholder('e.g. Ananya S.').fill('QA Audit');
await page.getByPlaceholder('you@example.com').fill('qa.audit.test@example.com');
await page.getByPlaceholder('Brief summary of your experience').fill('QA AUDIT TEST - ignore');
await page.getByPlaceholder('Share what worked well or what we can improve...').fill('Automated audit demonstration.');
await page.locator('button[type=submit]').first().click();
await page.waitForTimeout(4000);
const inline = await rectOf('Thank you! Your review has been received');
const toast = await page.evaluate(() => { const t = document.querySelector('[role=status]'); if (!t) return null; const r = t.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; });
await box([...(inline ? [{ ...inline, label: 'Inline success' }] : []), ...(toast ? [{ ...toast, label: 'Second success toast' }] : [])]);
await shot('B7-reviews-double.png');
rec({ test: 'reviews-double', inline: !!inline, toast: !!toast });

// B4 auth cancel
await page.goto(`${BASE}/?page=login`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1800);
const popupP = page.waitForEvent('popup', { timeout: 12000 }).catch(() => null);
await page.locator('button', { hasText: /Continue with Google/i }).first().click();
const popup = await popupP;
if (popup) { await popup.waitForTimeout(2500); await popup.close().catch(() => {}); }
await page.waitForTimeout(2500);
const toast4 = await page.evaluate(() => { const t = document.querySelector('[role=status]'); if (!t) return null; const r = t.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), text: t.textContent }; });
const hdr = await rectOf('Sign-In');
if (toast4) await box([{ ...toast4, label: 'Raw Firebase error after cancel' }]);
await shot('B4-auth-cancel.png');
rec({ test: 'auth-cancel', popup: !!popup, url: page.url().split('?')[1], toast: toast4?.text?.slice(0, 90) });

// B10 metadata producer
await page.goto(`${BASE}/?page=tool-workspace&tool=remove-metadata`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/clean.pdf');
await page.waitForTimeout(2000);
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(3500);
const sum = await page.textContent('body');
await shot('B10-metadata-claim.png');
rec({ test: 'metadata', claim: sum.match(/Removed title[\s\S]{0,120}/)?.[0]?.slice(0, 160) });

// B16 duplicate titles
const titles = {};
for (const p of ['home', 'about', 'faq', 'privacy', 'terms', 'refunds', 'security', 'blog', 'reviews', 'contact']) {
  await page.goto(`${BASE}/?page=${p}`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(1200);
  titles[p] = await page.title();
}
rec({ test: 'titles', titles });

fs.writeFileSync(path.join(OUT, 'final-evidence.json'), JSON.stringify(res, null, 1));
await browser.close();
process.exit(0);