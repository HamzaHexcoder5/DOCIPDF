import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const page = ctx.pages().find((p) => /hpanel\.hostinger\.com/.test(p.url())) || ctx.pages()[0];
page.setDefaultTimeout(90000);

await page.goto('https://hpanel.hostinger.com/websites/curly-hotpink-hedgehog-00.hostingersite.com/deployments', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 30; i++) {
  await page.waitForTimeout(2500);
  const b = await page.innerText('body').catch(() => '');
  if (/Completed|Failed|Building|Deployment/i.test(b) && b.length > 1200) break;
}
await page.waitForTimeout(6000);
console.log('URL:', page.url());
const body = (await page.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== FULL BODY ===');
console.log(body.slice(0, 6000));
await page.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\19-deployments.png', fullPage: true });
await browser.close();
