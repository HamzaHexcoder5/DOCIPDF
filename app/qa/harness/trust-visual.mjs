// PDF Trust Check — multi-viewport layout + accessibility evidence.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');

const BASE = 'http://127.0.0.1:3100';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts/trust';
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
const AXE = 'D:/QA/hay-pdf (3)/qa/harness/node_modules/axe-core/axe.min.js';
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const rec = (o) => { results.push(o); console.log(JSON.stringify(o)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(40000);
const pageErrors = [];
page.on('pageerror', (e) => pageErrors.push(String(e)));

const load = async (q) => {
  for (let i = 0; i < 30; i += 1) {
    try { await page.goto(BASE + q, { waitUntil: 'domcontentloaded', timeout: 20000 }); await page.waitForTimeout(500); return; }
    catch { await page.waitForTimeout(2000); }
  }
  throw new Error('server down');
};

const analyze = async (rel, want) => {
  await load('/?page=trust-check');
  await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, rel));
  await page.waitForFunction((w) => new RegExp(w).test(document.body.innerText || ''), want, { timeout: 45000 });
};

// Layout sanity: nothing paints outside the viewport, no horizontal scroll.
const layout = async () =>
  page.evaluate(() => {
    const vw = window.innerWidth;
    const offenders = [];
    const scope = document.querySelector('main') || document.body;
    const inScroller = (el) => {
      let p = el.parentElement;
      while (p) {
        const cs = getComputedStyle(p);
        if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && p.scrollWidth > p.clientWidth) return true;
        p = p.parentElement;
      }
      return false;
    };
    scope.querySelectorAll('h1,h2,h3,p,button,a,dd,dt,pre,code').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return;
      if (inScroller(el)) return; // intentionally horizontally scrollable rail
      if (r.right > vw + 1 || r.left < -1) offenders.push({ tag: el.tagName, text: (el.textContent || '').slice(0, 40), left: Math.round(r.left), right: Math.round(r.right) });
    });
    return { vw, scrollWidth: document.documentElement.scrollWidth, offenders: offenders.slice(0, 8) };
  });

for (const [w, h] of [[1920, 1080], [1440, 900], [1024, 768], [768, 1024], [375, 812], [320, 700]]) {
  await page.setViewportSize({ width: w, height: h });
  await analyze('trust/js-launch.pdf', 'UNSIGNED');
  const l = await layout();
  rec({ test: `layout ${w}x${h}`, pass: l.scrollWidth <= l.vw + 1 && l.offenders.length === 0, detail: l });
  await page.screenshot({ path: path.join(OUT, `page-${w}.png`), fullPage: true });
}

// error panel at mobile
await page.setViewportSize({ width: 375, height: 812 });
await load('/?page=trust-check');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'trust/encrypted.pdf'));
await page.waitForFunction(() => /password-protected or encrypted/i.test(document.body.innerText || ''), { timeout: 30000 });
const errLayout = await layout();
rec({ test: 'error panel mobile', pass: errLayout.scrollWidth <= errLayout.vw + 1 && errLayout.offenders.length === 0, detail: errLayout });
await page.screenshot({ path: path.join(OUT, 'mobile-encrypted.png'), fullPage: true });

// home grid after adding the 4th card
for (const [w, h] of [[1440, 900], [768, 1024], [375, 812]]) {
  await page.setViewportSize({ width: w, height: h });
  await load('/?page=home');
  const l = await layout();
  rec({ test: `home layout ${w}`, pass: l.scrollWidth <= l.vw + 1 && l.offenders.length === 0, detail: l });
  await page.screenshot({ path: path.join(OUT, `home-${w}.png`), fullPage: false });
}

// accessibility (axe) on the results view
await page.setViewportSize({ width: 1440, height: 900 });
await analyze('trust/signed-valid.pdf', 'GENUINE');
await page.addScriptTag({ path: AXE });
const axe = await page.evaluate(async () => {
  // eslint-disable-next-line no-undef
  const r = await window.axe.run(document, { resultTypes: ['violations'] });
  return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, help: v.help }));
});
const serious = axe.filter((v) => v.impact === 'critical' || v.impact === 'serious');
rec({ test: 'axe: no critical/serious violations', pass: serious.length === 0, detail: serious.length ? serious : axe.map((v) => v.id) });

rec({ test: 'no page errors', pass: pageErrors.length === 0, detail: pageErrors.slice(0, 5) });

const failed = results.filter((r) => r.pass === false);
console.log(`\n===== VISUAL QA: ${results.length - failed.length} passed, ${failed.length} failed =====`);
failed.forEach((f) => console.log('  ✗ ' + f.test + ' — ' + JSON.stringify(f.detail)));
fs.writeFileSync(path.join(OUT, 'visual-qa.json'), JSON.stringify(results, null, 1));
await browser.close();
process.exitCode = failed.length ? 1 : 0;