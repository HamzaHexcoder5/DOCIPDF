import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const BASE = 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts2/func';
const UI = 'D:/QA/hay-pdf (3)/qa/artifacts2/ui';
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 200)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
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
const shot = async (n, p = OUT) => { await page.waitForTimeout(300); await page.screenshot({ path: path.join(p, n), timeout: 20000, animations: 'disabled' }); };
const rect = async (sel, nth = 0) => page.evaluate(({ sel, nth }) => { const el = [...document.querySelectorAll(sel)][nth]; if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4, w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 }; }, { sel, nth });

// B6 contact attachment
await page.goto(`${BASE}/?page=contact`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1800);
await page.locator('#contact-attachment').setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/not-a-pdf.txt');
await page.waitForTimeout(700);
const att = await rect('p', 0).catch(() => null);
const attBox = await page.evaluate(() => { const el = [...document.querySelectorAll('p')].find((e) => /Attached reference/.test(e.textContent || '')); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4, w: Math.round(r.width) + 20, h: Math.round(r.height) + 8 }; });
if (attBox) await box([{ ...attBox, label: 'Any file type accepted — name only' }]);
await shot('B6-attachment.png');

// B8 word error
await page.goto(`${BASE}/?page=tool-workspace&tool=word-to-pdf`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-1page.pdf');
await page.waitForTimeout(1500);
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(3500);
const we = await page.evaluate(() => { const a = document.querySelector('[role=alert]'); if (!a) return null; const r = a.getBoundingClientRect(); return { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4, w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 }; });
if (we) await box([{ ...we, label: 'JSZip internals + GitHub URL' }]);
await shot('B8-word-error.png');

// B13 soft 404
await page.goto(`${BASE}/?page=this-does-not-exist`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
const h1 = await rect('h1');
if (h1) await box([{ ...h1, label: 'Unknown URL → Home, HTTP 200' }]);
await shot('B13-soft-404.png');

// B14 invalid tool id
await page.goto(`${BASE}/?page=tool-workspace&tool=does-not-exist`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
const h1b = await rect('h1');
if (h1b) await box([{ ...h1b, label: 'Invalid tool ID opens Merge PDF' }]);
await shot('B14-invalid-tool.png');

// B15 refresh state
await page.goto(`${BASE}/?page=tool-workspace&tool=merge-pdf`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').first().setInputFiles(['D:/QA/hay-pdf (3)/qa/fixtures/hay-test-1page.pdf', 'D:/QA/hay-pdf (3)/qa/fixtures/hay-test-2page-b.pdf']);
await page.waitForTimeout(2200);
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(5000);
await page.evaluate(() => { const el = [...document.querySelectorAll('*')].find((e) => (e.textContent || '').trim() === 'Result Ready'); el?.scrollIntoView({ block: 'center' }); });
await page.waitForTimeout(600);
const r15 = await page.evaluate(() => { const el = [...document.querySelectorAll('*')].find((e) => (e.textContent || '').trim() === 'Result Ready'); if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x) - 80, y: Math.round(r.y) - 8, w: Math.round(r.width) + 280, h: Math.round(r.height) + 16 }; });
if (r15) await box([{ ...r15, label: 'Result before refresh' }]);
await shot('B15-before-refresh.png');
await page.reload({ waitUntil: 'domcontentloaded' });
await page.waitForTimeout(2200);
await page.evaluate(() => window.scrollTo(0, 300));
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, 'B15-after-refresh.png'), animations: 'disabled' });
rec({ test: 'refresh', afterFiles: await page.locator('text=/Selected File/').count(), afterReady: await page.locator('text=Result Ready').count() });

// B21 sitemap old host
await page.goto(`${BASE}/sitemap.xml`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1200);
await shot('B21-sitemap.png');
rec({ test: 'sitemap-shot', title: await page.title() });

// A6 pricing table mobile with box
await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${BASE}/?page=pricing`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);
await page.evaluate(() => document.querySelector('table')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(800);
const tb = await page.evaluate(() => { const t = document.querySelector('table'); if (!t) return null; const r = t.getBoundingClientRect(); const wrap = t.parentElement; const wr = wrap.getBoundingClientRect(); return { table: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(Math.min(r.height, 380)) }, wrap: { x: Math.round(wr.x), y: Math.round(wr.y), w: Math.round(wr.width), h: Math.round(Math.min(wr.height, 400)) } }; });
if (tb) await box([{ ...tb.wrap, label: `Viewport 375px · table ${Math.round(tb.table.w)}px wide` }]);
await shot('A6-table-mobile.png', UI);
rec({ test: 'table-mobile', tb });

// A10 contrast sample with box on CTA
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2200);
const cta = await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Upload PDF/.test(x.textContent || '')); if (!b) return null; const r = b.getBoundingClientRect(); return { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4, w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 }; });
if (cta) await box([{ ...cta, label: 'White on #FF5A0A = 3.12:1' }]);
await shot('A10-cta-contrast.png', UI);

fs.writeFileSync(path.join(OUT, 'final2.json'), JSON.stringify(res, null, 1));
await browser.close();
process.exit(0);