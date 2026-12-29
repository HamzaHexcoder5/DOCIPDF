import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/environment-variables', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 45; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/APP_URL/i.test(b)) break;
}
await p.waitForTimeout(5000);
console.log('URL:', p.url());
const show = p.getByText(/Show all values/i).first();
if (await show.count()) { await show.click({ timeout: 15000 }).catch(() => {}); await p.waitForTimeout(5000); }

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const i = body.indexOf('Environment variables');
console.log('=== ENV ===');
console.log(body.slice(i, i + 1400));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\76-env.png', fullPage: true });
await p.close();
await browser.close();
