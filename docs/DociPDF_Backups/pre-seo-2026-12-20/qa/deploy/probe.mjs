import { chromium } from 'playwright';

const ctx = await chromium.launchPersistentContext(
  'C:\\Users\\Hamza\\AppData\\Local\\Temp\\opencode\\edge-live',
  {
    channel: 'msedge',
    headless: true,
    viewport: { width: 1440, height: 900 },
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
  }
);
const page = ctx.pages()[0] || (await ctx.newPage());
await page.goto('https://hpanel.hostinger.com/', { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(4000);
console.log('URL:', page.url());
console.log('TITLE:', await page.title());
const body = (await page.innerText('body').catch(() => '')).slice(0, 800);
console.log('BODY:', body.replace(/\n{2,}/g, '\n'));
await ctx.close();
