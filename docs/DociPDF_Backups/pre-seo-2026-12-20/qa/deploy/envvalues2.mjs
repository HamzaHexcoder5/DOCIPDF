import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);
const base = 'https://hpanel.hostinger.com/websites/curly-hotpink-hedgehog-00.hostingersite.com';

await p.goto(`${base}/environment-variables`, { waitUntil: 'domcontentloaded', timeout: 90000 });
await p.waitForTimeout(20000);
console.log('URL:', p.url());
let body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('HEAD:', body.slice(0, 300));

if (/Environment variables/i.test(body)) {
  const show = p.getByText(/Show all values/i).first();
  if (await show.count()) {
    await show.click({ timeout: 15000 }).catch((e) => console.log('show err', e.message.slice(0, 100)));
    await p.waitForTimeout(5000);
  }
  body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
  const i = body.indexOf('Environment variables');
  console.log('=== ENV VALUES ===');
  console.log(body.slice(i, i + 1600));
  await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\73-env-values.png', fullPage: true });
}
await p.close();
await browser.close();
