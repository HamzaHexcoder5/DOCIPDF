import { createRequire } from 'module';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const OUT = 'D:/QA/Documents/Hosting_Guide_Shots';
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--disable-blink-features=AutomationControlled'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1100 }, deviceScaleFactor: 2, locale: 'en-IN', timezoneId: 'Asia/Kolkata' });
await ctx.addInitScript(() => { try { Object.defineProperty(navigator, 'webdriver', { get: () => false }); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(70000);
const dismiss = async () => { for (const t of [/Accept all/i, /Accept cookies/i, /^Accept$/i]) await page.locator('button', { hasText: t }).first().click({ timeout: 2500 }).catch(() => {}); await page.waitForTimeout(400); };

await page.goto('https://www.hostinger.com/in/web-hosting', { waitUntil: 'domcontentloaded', timeout: 70000 });
await page.waitForTimeout(4000);
await dismiss();
await Promise.all([
  page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 }).catch(() => {}),
  page.locator('a:has-text("Choose plan")').nth(1).click({ force: true, timeout: 20000 }),
]);
await page.waitForTimeout(9000);
await dismiss();

// open the Period dropdown ("48 months") and pick "12 months"
const period = page.locator('div,button').filter({ hasText: /^\s*48 months\s*$/ }).first();
await period.click({ timeout: 12000 }).catch((e) => console.log('period click failed', e.message));
await page.waitForTimeout(900);
await page.locator('text=/^12 months$/').first().click({ timeout: 8000 }).catch((e) => console.log('12m click failed', e.message));
await page.waitForTimeout(6000);
await dismiss();
console.log('url:', page.url());
const txt = await page.evaluate(() => document.body.innerText).catch(() => '');
console.log('has 12 months:', /12 month/i.test(txt), '| has 1,968:', /1,?968/.test(txt));
await page.screenshot({ path: path.join(OUT, '04-cart-12m.png'), fullPage: true });
console.log('shot 04-cart-12m.png');
await browser.close();
