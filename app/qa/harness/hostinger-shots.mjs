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
  geolocation: { latitude: 19.076, longitude: 72.8777 },
});
await ctx.addInitScript(() => {
  try { Object.defineProperty(navigator, 'webdriver', { get: () => false }); } catch {}
});
const page = await ctx.newPage();
page.setDefaultTimeout(60000);

const dismiss = async () => {
  for (const t of [/Accept all/i, /Accept All/i, /Accept cookies/i, /^Accept$/i]) {
    await page.locator('button', { hasText: t }).first().click({ timeout: 2500 }).catch(() => {});
  }
  await page.waitForTimeout(400);
};

/* 1. Web hosting pricing (Premium) */
try {
  await page.goto('https://www.hostinger.com/in/web-hosting', { waitUntil: 'domcontentloaded', timeout: 70000 });
  await page.waitForTimeout(3500);
  await dismiss();
  const prem = page.locator('h3,div,span,p').filter({ hasText: /^Premium$/ }).first();
  await prem.scrollIntoViewIfNeeded().catch(() => {});
  await page.waitForTimeout(800);
  await page.screenshot({ path: path.join(OUT, '01-pricing.png') });
  console.log('shot 01-pricing.png');
} catch (e) { console.log('01 failed', e.message); }

/* 2. Free domain page */
try {
  await page.goto('https://www.hostinger.com/in/free-domain', { waitUntil: 'domcontentloaded', timeout: 70000 });
  await page.waitForTimeout(3000);
  await dismiss();
  await page.screenshot({ path: path.join(OUT, '02-free-domain.png') });
  console.log('shot 02-free-domain.png');
} catch (e) { console.log('02 failed', e.message); }

/* 3. Domain search for haypdf.com */
try {
  await page.goto('https://www.hostinger.com/in/domain-name-search', { waitUntil: 'domcontentloaded', timeout: 70000 });
  await page.waitForTimeout(3500);
  await dismiss();
  const input = page.locator('input[type="text"], input[type="search"], input[name*="domain" i], input[placeholder*="domain" i]').first();
  await input.click({ timeout: 15000 }).catch(() => {});
  await input.fill('haypdf');
  await page.waitForTimeout(500);
  const btn = page.locator('button', { hasText: /^Search$/ }).first();
  await btn.click({ timeout: 15000 }).catch(async () => { await input.press('Enter'); });
  await page.waitForTimeout(6000);
  await dismiss();
  await page.screenshot({ path: path.join(OUT, '03-domain-search.png') });
  console.log('shot 03-domain-search.png');
} catch (e) { console.log('03 failed', e.message); }

await browser.close();
console.log('done');
