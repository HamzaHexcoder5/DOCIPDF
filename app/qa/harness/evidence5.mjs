import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const BASE = 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts3/ev';
fs.mkdirSync(OUT, { recursive: true });
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 240)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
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
const shot = async (n) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, n), timeout: 20000, animations: 'disabled' }); };
const rectText = async (text) => page.evaluate((text) => {
  const els = [...document.querySelectorAll('button,h1,h2,p,div,span,label')].filter((e) => e.children.length === 0 && (e.textContent || '').trim().includes(text));
  const el = els.find((e) => e.getBoundingClientRect().width > 0); if (!el) return null;
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4, w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 };
}, text);
const rectSel = async (sel) => page.evaluate((sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4, w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 }; }, sel);

// pricing + footer currency
await page.goto(`${BASE}/?page=pricing`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(3000);
const pcur = await page.evaluate(() => {
  const sels = [...document.querySelectorAll('select')].map((s) => ({ id: s.id, count: s.options.length }));
  return { sels, prices: (document.body.innerText.match(/₹[\d,]+/g) || []).slice(0, 4) };
});
rec({ test: 'pricing-currency-initial', ...pcur });
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight - 500));
await page.waitForTimeout(500);
const fc = await rectSel('#footer-currency');
if (fc) await box([{ ...fc, label: `Footer currency options: ${pcur.sels.find((s) => s.id === 'footer-currency')?.count ?? '?'}` }]);
await shot('footer-currency.png');
await page.locator('#footer-currency').selectOption('USD').catch(() => {});
await page.waitForTimeout(1500);
rec({ test: 'footer-usd', body: (await page.evaluate(() => (document.body.innerText.match(/₹[\d,]+|\$[\d.,]+/g) || []).slice(0, 8))) });
await page.evaluate(() => window.scrollTo(0, 0));
await page.locator('#pricing-currency').selectOption('USD').catch(() => {});
await page.waitForTimeout(800);
await page.locator('button', { hasText: /Buy 10 Credits/i }).first().click().catch(() => {});
await page.waitForTimeout(1500);
const dlg = await page.evaluate(() => {
  const d = [...document.querySelectorAll('div')].find((x) => /Verify & Confirm Checkout/.test(x.textContent || '') && x.getBoundingClientRect().width < 900 && x.getBoundingClientRect().width > 300);
  return d ? d.innerText.replace(/\s+/g, ' ').slice(0, 240) : null;
});
rec({ test: 'checkout-usd', dlg });
await shot('checkout-usd.png');
await page.keyboard.press('Escape').catch(() => {});

// contact a@b
await page.goto(`${BASE}/?page=contact`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1800);
await page.fill('#contact-name', 'QA Email');
await page.fill('#contact-email', 'a@b');
await page.fill('#contact-country', 'India');
await page.fill('#contact-subject', 'QA email validation');
await page.fill('#contact-requirement', 'Email without TLD accepted.');
await page.locator('button[type=submit]').click();
await page.waitForTimeout(5000);
const conf = await page.locator('text=/stored securely/i').count();
if (conf) { const r = await rectText('stored securely'); if (r) await box([{ ...r, label: '“a@b” accepted as valid email' }]); }
await shot('contact-email-at-b.png');
rec({ test: 'contact-a-at-b', confirmed: conf });

// contact whitespace
await page.goto(`${BASE}/?page=contact`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1800);
await page.fill('#contact-name', '   ');
await page.fill('#contact-email', 'qa.audit.test@example.com');
await page.fill('#contact-country', 'India');
await page.fill('#contact-subject', 'QA whitespace');
await page.fill('#contact-requirement', 'Whitespace name silent test.');
await page.locator('button[type=submit]').click();
await page.waitForTimeout(5000);
await shot('contact-whitespace.png');
rec({ test: 'contact-whitespace', confirmed: await page.locator('text=/stored securely/i').count(), alert: await page.locator('[role=alert]').first().textContent().catch(() => null), toast: await page.locator('[role=status]').first().textContent().catch(() => null) });

// human review guest
await page.goto(`${BASE}/?page=human-review`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1800);
await page.locator('#human-review-instructions').fill('Check margins, tables and header alignment thoroughly.');
const cb = page.locator('input[type=checkbox]').first();
if (await cb.count()) await cb.check().catch(() => {});
await page.locator('button', { hasText: /Confirm & Submit Human Review Order/i }).first().click();
await page.waitForTimeout(2500);
await shot('human-review-guest.png');
rec({ test: 'human-review-guest', toast: await page.locator('[role=status]').first().textContent().catch(() => null), alert: await page.locator('[role=alert]').first().textContent().catch(() => null), url: page.url().split('?')[1] });

// extract -1
await page.goto(`${BASE}/?page=tool-workspace&tool=extract-pages`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1600);
await page.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-3page.pdf');
await page.waitForTimeout(2200);
await page.locator('input[type=text]').first().fill('-1');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(3500);
const rr = await page.evaluate(() => { const el = [...document.querySelectorAll('*')].find((e) => (e.textContent || '').trim() === 'Result Ready'); const r = el?.getBoundingClientRect(); return r ? { x: Math.round(r.x) - 80, y: Math.round(r.y) - 8, w: Math.round(r.width) + 260, h: Math.round(r.height) + 16 } : null; });
if (rr) await box([{ ...rr, label: 'Range “-1” accepted' }]);
await shot('extract-negative.png');
rec({ test: 'extract-negative', ready: !!rr });

// crop 999
await page.goto(`${BASE}/?page=tool-workspace&tool=crop-pages`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-1page.pdf');
await page.waitForTimeout(2000);
await page.locator('input[type=number]').first().fill('999');
await page.locator('input[type=number]').first().blur();
await page.waitForTimeout(400);
const ci = await rectSel('input[type=number]');
if (ci) await box([{ ...ci, label: '999pt accepted (UI max 120)' }]);
await shot('crop-999.png');
rec({ test: 'crop-999', value: await page.locator('input[type=number]').first().inputValue() });

// split 1--2
await page.goto(`${BASE}/?page=tool-workspace&tool=split-pdf`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-3page.pdf');
await page.waitForTimeout(2000);
await page.locator('input[type=text]').first().fill('1--2');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(3500);
const rr2 = await page.evaluate(() => { const el = [...document.querySelectorAll('*')].find((e) => (e.textContent || '').trim() === 'Result Ready'); const r = el?.getBoundingClientRect(); return r ? { x: Math.round(r.x) - 80, y: Math.round(r.y) - 8, w: Math.round(r.width) + 260, h: Math.round(r.height) + 16 } : null; });
if (rr2) await box([{ ...rr2, label: '“1--2” → empty ZIP' }]);
await shot('split-double-dash.png');
rec({ test: 'split-double-dash', ready: !!rr2 });

// reviews dual
await page.goto(`${BASE}/?page=reviews`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2200);
await page.getByPlaceholder('e.g. Ananya S.').fill('QA Audit');
await page.getByPlaceholder('you@example.com').fill('qa.audit.test@example.com');
await page.getByPlaceholder('Brief summary of your experience').fill('QA AUDIT TEST - ignore');
await page.getByPlaceholder('Share what worked well or what we can improve...').fill('Automated audit demonstration.');
await page.locator('button[type=submit]').first().click();
await page.waitForTimeout(3500);
const inlineR = await rectText('review has been received');
const toastR = await page.evaluate(() => { const t = document.querySelector('[role=status]'); if (!t) return null; const r = t.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; });
await box([...(inlineR ? [{ ...inlineR, label: 'Inline confirmation' }] : []), ...(toastR ? [{ ...toastR, label: 'Second toast' }] : [])]);
await shot('reviews-dual.png');
rec({ test: 'reviews-dual', inline: !!inlineR, toast: !!toastR });

// search merge
await page.goto(`${BASE}/?page=tools`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2200);
await page.locator('input[placeholder*="Search" i]').first().fill('merge');
await page.waitForTimeout(1000);
await shot('tools-search-merge.png');

fs.writeFileSync(path.join(OUT, 'ev.json'), JSON.stringify(res, null, 1));
await browser.close();
process.exit(0);