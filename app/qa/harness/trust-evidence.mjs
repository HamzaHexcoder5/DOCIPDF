import { createRequire } from 'module';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:3100';
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
const OUT = 'D:/QA/Documents';

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
const page = await ctx.newPage();

const verdictCard = () =>
  page.locator('div.rounded-2xl').filter({ has: page.locator('p', { hasText: /^Verdict$/ }) }).first();
const signaturesCard = () =>
  page.locator('div.rounded-2xl').filter({ has: page.getByRole('heading', { name: /Digital Signatures/ }) }).first();

async function shot(rel, want, card, file, width = 1440) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto(BASE + '/?page=trust-check', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, rel));
  await page.waitForFunction((w) => new RegExp(w).test(document.body.innerText || ''), want, { timeout: 40000 });
  await page.waitForTimeout(500);
  await page.locator('button', { hasText: /^Dismiss$/ }).first().click({ timeout: 1500 }).catch(() => {});
  await page.waitForTimeout(300);
  await card().screenshot({ path: path.join(OUT, file) });
  console.log('shot', file);
}

await shot('trust/signed-valid.pdf', 'GENUINE', verdictCard, 'evidence-verdict.png');
await shot('trust/signed-valid.pdf', 'GENUINE', signaturesCard, 'evidence-signatures.png');
await shot('trust/signed-tampered.pdf', 'MODIFIED', verdictCard, 'evidence-mobile-verdict.png', 390);

await browser.close();