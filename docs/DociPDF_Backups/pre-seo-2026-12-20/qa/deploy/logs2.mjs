import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const page = ctx.pages().find((p) => /hpanel\.hostinger\.com/.test(p.url())) || ctx.pages()[0];
page.setDefaultTimeout(90000);

const base = 'https://hpanel.hostinger.com/websites/curly-hotpink-hedgehog-00.hostingersite.com';

await page.goto(`${base}/runtime-logs`, { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForTimeout(18000);

// try selecting "Show last day"
const dayBtn = page.getByText(/Show last day/i).first();
if (await dayBtn.count()) {
  await dayBtn.click({ timeout: 15000 }).catch((e) => console.log('day click err', e.message));
  await page.waitForTimeout(15000);
}

const text = await page.evaluate(() => document.body.innerText);
console.log('LEN', text.length);
const i = text.indexOf('Runtime Logs');
console.log('=== LOG AREA ===');
console.log(text.slice(i, i + 5000));
await page.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\24-logs-day.png', fullPage: true });
await browser.close();
