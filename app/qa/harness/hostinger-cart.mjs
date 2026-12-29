import { createRequire } from 'module';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const OUT = 'D:/QA/Documents/Hosting_Guide_Shots';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--disable-blink-features=AutomationControlled'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 2, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
await ctx.addInitScript(() => { try { Object.defineProperty(navigator, 'webdriver', { get: () => false }); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(70000);
const dismiss = async () => { for (const t of [/Accept all/i, /Accept cookies/i, /^Accept$/i]) await page.locator('button', { hasText: t }).first().click({ timeout: 2500 }).catch(() => {}); await page.waitForTimeout(400); };

await page.goto('https://www.hostinger.com/in/web-hosting', { waitUntil: 'domcontentloaded', timeout: 70000 });
await page.waitForTimeout(4000);
await dismiss();
const plans = page.locator('a:has-text("Choose plan")');
console.log('choose-plan anchors:', await plans.count());
await Promise.all([
  page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {}),
  plans.nth(1).click({ force: true, timeout: 20000 }),
]);
await page.waitForTimeout(9000);
await dismiss();
console.log('cart url:', page.url());
await page.screenshot({ path: path.join(OUT, '04-cart.png'), fullPage: true });
console.log('shot 04-cart.png');
await browser.close();
