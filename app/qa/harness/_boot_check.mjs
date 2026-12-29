import { chromium } from 'playwright';

const BASE = 'http://localhost:4614';
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1400, height: 950 } });
const page = await ctx.newPage();

const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text().slice(0, 200)); });
page.on('requestfailed', (r) => errors.push('reqfail: ' + r.url().slice(0, 120)));

await page.goto(BASE + '/merge-pdf', { waitUntil: 'load', timeout: 90000 });
await page.waitForTimeout(2500);

const state = await page.evaluate(() => ({
  rootChildren: document.getElementById('root')?.children.length ?? 0,
  prerender: Boolean(document.getElementById('docipdf-prerender')),
  h1: (document.querySelector('h1')?.textContent || '').trim().slice(0, 60),
  title: document.title,
  buttons: document.querySelectorAll('button').length,
  fileInputs: document.querySelectorAll('input[type="file"]').length,
  bodyTextLen: (document.body.innerText || '').length,
}));

console.log(JSON.stringify(state, null, 1));
console.log('errors:', errors.slice(0, 5));

// Prove the tool still works end-to-end with compressed assets.
await page.locator('input[type="file"]').first().setInputFiles([
  'D:/QA/hay-pdf (3)/qa/fixtures/hay-test-1page.pdf',
  'D:/QA/hay-pdf (3)/qa/fixtures/hay-test-2page-b.pdf',
]);
await page.waitForTimeout(800);
const run = page.locator('button', { hasText: /Merge|Run |Process/i }).last();
await run.click({ timeout: 20000 }).catch((e) => console.log('click err', e.message.slice(0, 80)));
let ok = false;
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(500);
  if (await page.locator('button[aria-label^="Download"]').count()) { ok = true; break; }
}
console.log('merge produced download button:', ok);
await browser.close();


