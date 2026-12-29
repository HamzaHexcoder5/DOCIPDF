import { createRequire } from 'module';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:3100';
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
const AXE = 'D:/QA/hay-pdf (3)/qa/harness/node_modules/axe-core/axe.min.js';

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
const page = await ctx.newPage();

const cases = [
  ['trust/signed-valid.pdf', 'GENUINE'],
  ['trust/signed-tampered.pdf', 'MODIFIED'],
  ['trust/js-launch.pdf', 'UNSIGNED'],
];
let failed = 0;
for (const [rel, want] of cases) {
  await page.goto(BASE + '/?page=trust-check', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, rel));
  await page.waitForFunction((w) => new RegExp(w).test(document.body.innerText || ''), want, { timeout: 40000 });
  await page.waitForTimeout(1600); // let the results card finish its fade/slide-in before sampling colors
  await page.addScriptTag({ path: AXE });
  const out = await page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: ['color-contrast'] });
    return r.violations.flatMap((v) => v.nodes.map((n) => ({ html: n.html, data: n.any.map((a) => a.data) })));
  });
  const bad = out.filter((n) => (n.data[0]?.contrastRatio ?? 99) < 4.5);
  console.log(want, 'contrast violations:', bad.length ? JSON.stringify(bad) : 'none');
  if (bad.length) failed += 1;
}
await browser.close();
process.exitCode = failed ? 1 : 0;