// Client evidence screenshots for PDF Trust Check.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');

const BASE = 'http://127.0.0.1:3100';
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
const OUT = 'D:/QA/Documents/TrustCheck_Evidence_Shots';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
await ctx.addInitScript(() => {
  try {
    sessionStorage.setItem('hay_pdf_intro_seen', '1');
    localStorage.setItem('hay_pdf_guest_uses', '0');
  } catch {}
});
const page = await ctx.newPage();
page.setDefaultTimeout(45000);

const load = async (q) => {
  await page.goto(BASE + q, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(700);
  await page.locator('button', { hasText: /^Dismiss$/ }).first().click({ timeout: 1200 }).catch(() => {});
};

const analyze = async (rel, want) => {
  await load('/?page=trust-check');
  await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, rel));
  await page.waitForFunction((w) => new RegExp(w).test(document.body.innerText || ''), want, { timeout: 45000 });
  await page.waitForTimeout(1400); // let the results card finish animating in
  await page.locator('button', { hasText: /^Dismiss$/ }).first().click({ timeout: 1200 }).catch(() => {});
  await page.waitForTimeout(7000); // let any toast fade so it does not overlap
};

const card = (contains) => page.locator('div.rounded-2xl').filter({ hasText: contains }).first();
const cardWith = (heading) =>
  page.locator('div.rounded-2xl').filter({ has: page.locator('h2', { hasText: new RegExp(`^${heading}`) }) }).first();

const shoot = async (locator, file) => {
  await locator.scrollIntoViewIfNeeded().catch(() => {});
  await page.waitForTimeout(250);
  await locator.screenshot({ path: path.join(OUT, file) });
  console.log('shot', file);
};

/* 1. upload screen */
await load('/?page=trust-check');
await page.screenshot({ path: path.join(OUT, '01-upload.png') });
console.log('shot 01-upload.png');

/* 2. genuine */
await analyze('trust/signed-valid.pdf', 'GENUINE');
await shoot(card('Every signature is fully verified'), '02-genuine-verdict.png');
await shoot(cardWith('Digital Signatures'), '03-genuine-signature.png');
await shoot(cardWith('Forensic Checks'), '04-genuine-checks.png');
await shoot(cardWith('Document Metadata'), '05-genuine-metadata.png');

/* 3. modified */
await analyze('trust/signed-tampered.pdf', 'MODIFIED');
await shoot(card('The document no longer matches what was signed'), '06-modified-verdict.png');

/* 4. unsigned + hidden content */
await analyze('trust/js-launch.pdf', 'UNSIGNED');
await shoot(cardWith('Forensic Checks'), '07-unsigned-checks.png');

/* 5. friendly error */
await load('/?page=trust-check');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'trust/encrypted.pdf'));
await page.waitForFunction(() => /password-protected or encrypted/i.test(document.body.innerText || ''), { timeout: 40000 });
await page.waitForTimeout(7000);
await shoot(card('This file could not be verified'), '08-error-encrypted.png');

/* 6. mobile view (verdict card at phone width) */
await page.setViewportSize({ width: 390, height: 844 });
await analyze('trust/signed-valid.pdf', 'GENUINE');
await shoot(card('Every signature is fully verified'), '09-mobile-verdict.png');

/* 7. homepage card + menu (desktop) */
await page.setViewportSize({ width: 1440, height: 900 });
await load('/?page=home');
await shoot(page.locator('button', { hasText: /PDF Trust Check/ }).first(), '10-home-card.png');

await page.locator('button', { hasText: /HAY PDF Exclusive/i }).first().click();
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, '11-menu.png'), clip: { x: 700, y: 0, width: 740, height: 330 } });
console.log('shot 11-menu.png');

await browser.close();
console.log('done');