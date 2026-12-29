import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.QA_BASE || 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts';
const SHOTS = path.join(OUT, 'functional');
fs.mkdirSync(SHOTS, { recursive: true });
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 350)); };

let browser;
for (let i = 0; i < 6; i++) {
  try { browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); break; } catch (e) { console.log('connect retry', i + 1, e.message.slice(0, 60)); await new Promise((r) => setTimeout(r, 4000)); }
}
if (!browser) throw new Error('CDP connect failed');
const ctx = browser.contexts()[0];
const page = await ctx.newPage();
page.setDefaultTimeout(12000);

// ---- 320px responsive overflow ----
for (const route of ['home', 'tools', 'pricing', 'contact', 'document-dna', 'reviews', 'tools']) {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto(`${BASE}/?page=${route}`, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(2000);
  const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, bodyOverflowX: getComputedStyle(document.body).overflowX }));
  rec({ test: 'viewport-320', route, ...m });
  await page.screenshot({ path: path.join(SHOTS, `w320-${route}.png`) });
}

// ---- unknown route ----
await page.setViewportSize({ width: 1440, height: 900 });
const r404 = await page.goto(`${BASE}/?page=does-not-exist`, { waitUntil: 'load' }).catch((e) => ({ status: () => 'ERR ' + e.message }));
await page.waitForTimeout(2000);
rec({ test: 'unknown-route', status: r404.status(), title: await page.title(), h1: await page.locator('h1').first().textContent().catch(() => null), url: page.url() });
await page.screenshot({ path: path.join(SHOTS, 'unknown-route.png') });

const rPath = await page.goto(`${BASE}/this-path-does-not-exist`, { waitUntil: 'load' }).catch(() => null);
rec({ test: 'unknown-path', status: rPath ? rPath.status() : 'err', title: await page.title(), h1: await page.locator('h1').first().textContent().catch(() => null) });
await page.screenshot({ path: path.join(SHOTS, 'unknown-path.png') });

// ---- browser back / forward ----
await page.goto(`${BASE}/?page=home`, { waitUntil: 'load' });
await page.waitForTimeout(1200);
await page.locator('button', { hasText: /All PDF Tools/i }).first().click();
await page.waitForTimeout(1200);
const afterNav = { url: page.url(), title: await page.title() };
await page.goBack();
await page.waitForTimeout(1500);
const afterBack = { url: page.url(), title: await page.title(), h1: await page.locator('h1').first().textContent().catch(() => null) };
await page.goForward();
await page.waitForTimeout(1500);
const afterFwd = { url: page.url(), h1: await page.locator('h1').first().textContent().catch(() => null) };
rec({ test: 'browser-history', afterNav, afterBack, afterFwd });

// ---- refresh after processing (state persistence) ----
await page.goto(`${BASE}/?page=tool-workspace&tool=merge-pdf`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.evaluate(() => localStorage.setItem('hay_pdf_guest_uses', '0'));
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1800);
await page.locator('input[type=file]').first().setInputFiles(['D:/QA/hay-pdf (3)/qa/fixtures/hay-test-1page.pdf', 'D:/QA/hay-pdf (3)/qa/fixtures/hay-test-2page-b.pdf']);
await page.waitForTimeout(2500);
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(8000);
const beforeRefresh = { ready: await page.locator('text=Result Ready').count(), files: await page.locator('text=/Selected File/').count() };
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(2500);
const afterRefresh = { ready: await page.locator('text=Result Ready').count(), files: await page.locator('text=/Selected File/').count(), alert: await page.locator('[role=alert]').first().textContent().catch(() => null) };
rec({ test: 'refresh-state', beforeRefresh, afterRefresh });
await page.screenshot({ path: path.join(SHOTS, 'refresh-state.png') });

// ---- keyboard focus visibility on home ----
await page.goto(`${BASE}/?page=home`, { waitUntil: 'load' });
await page.waitForTimeout(2000);
const outline = [];
for (let i = 0; i < 8; i++) {
  await page.keyboard.press('Tab');
  const info = await page.evaluate(() => {
    const el = document.activeElement;
    if (!el) return null;
    const cs = getComputedStyle(el);
    return { tag: el.tagName.toLowerCase(), text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40), outline: cs.outlineStyle + ' ' + cs.outlineWidth + ' ' + cs.outlineColor, boxShadow: cs.boxShadow.slice(0, 60) };
  });
  outline.push(info);
}
rec({ test: 'keyboard-focus', outline });
await page.screenshot({ path: path.join(SHOTS, 'keyboard-focus.png') });

// ---- JS disabled ----
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setScriptExecutionDisabled', { value: true }).catch((e) => rec({ test: 'js-disabled-cdp', error: String(e).slice(0, 100) }));
await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 30000 }).catch(() => {});
await page.waitForTimeout(1500);
const jsOff = await page.evaluate(() => 1).catch(() => null);
rec({ test: 'js-disabled', bodyTextLength: jsOff === null ? 'NO-JS' : 'JS-STILL-ON', visibleText: jsOff === null ? null : 'skip' });
if (jsOff === null) await page.screenshot({ path: path.join(SHOTS, 'js-disabled.png') });
await cdp.send('Emulation.setScriptExecutionDisabled', { value: false }).catch(() => {});

fs.writeFileSync(path.join(OUT, 'json', 'functional-nav.json'), JSON.stringify(res, null, 1));
process.exit(0);