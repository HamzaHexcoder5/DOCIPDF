import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const page = ctx.pages().find((p) => /hpanel\.hostinger\.com/.test(p.url())) || ctx.pages()[0];
page.setDefaultTimeout(90000);

const base = 'https://hpanel.hostinger.com/websites/curly-hotpink-hedgehog-00.hostingersite.com';

await page.goto(`${base}/environment-variables`, { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(2500);
  const b = await page.innerText('body').catch(() => '');
  if (/APP_URL|Environment variables/i.test(b) && b.length > 800) break;
}
await page.waitForTimeout(6000);
const body = (await page.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('URL:', page.url());
console.log('=== ENV PAGE ===');
const i = body.indexOf('Environment');
console.log(body.slice(Math.max(0, i - 200), i + 3500));

await page.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\20-env.png', fullPage: true });
await browser.close();
