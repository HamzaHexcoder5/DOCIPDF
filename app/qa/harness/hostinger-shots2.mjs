// Capture Hostinger (India) screenshots for the client hosting guide.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');

const OUT = 'D:/QA/Documents/Hosting_Guide_Shots';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--disable-blink-features=AutomationControlled'] });
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 950 },
  deviceScaleFactor: 2,
  locale: 'en-IN',
  timezoneId: 'Asia/Kolkata',
});
await ctx.addInitScript(() => { try { Object.defineProperty(navigator, 'webdriver', { get: () => false }); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(60000);

const dismiss = async () => {
  for (const t of [/Accept all/i, /Accept All/i, /Accept cookies/i, /^Accept$/i]) {
    await page.locator('button', { hasText: t }).first().click({ timeout: 2500 }).catch(() => {});
  }
  await page.waitForTimeout(400);
};

/* 1. Web hosting pricing on a 12-month term (Premium) */
try {
  await page.goto('https://www.hostinger.com/in/web-hosting', { waitUntil: 'domcontentloaded', timeout: 70000 });
  await page.waitForTimeout(3500);
  await dismiss();
  // open the term dropdown and pick 12 months
  const dd = page.locator('button,div').filter({ hasText: /48 months plan|12 months plan/i }).first();
  await dd.click({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(600);
  await page.locator('text=/^12 months$/i').first().click({ timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(2500);
  await dismiss();
  await page.locator('text=/^Premium$/').first().scrollIntoViewIfNeeded().catch(() => {});
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, '01-pricing.png') });
  console.log('shot 01-pricing.png');
} catch (e) { console.log('01 failed', e.message); }

/* 2. Domain search for haypdf.com from the hero box */
try {
  await page.goto('https://www.hostinger.com/in/domain-name-search', { waitUntil: 'domcontentloaded', timeout: 70000 });
  await page.waitForTimeout(3500);
  await dismiss();
  const input = page.locator('input[placeholder*="perfect domain" i], input[placeholder*="domain name" i]').first();
  await input.click({ timeout: 15000 });
  await input.fill('haypdf.com');
  await page.waitForTimeout(500);
  await input.press('Enter');
  await page.waitForTimeout(7000);
  await dismiss();
  await page.screenshot({ path: path.join(OUT, '03-domain-search.png') });
  console.log('shot 03-domain-search.png');
} catch (e) { console.log('03 failed', e.message); }

await browser.close();
console.log('done');
