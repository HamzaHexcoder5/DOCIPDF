import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages()[ctx.pages().length - 1];
p.setDefaultTimeout(90000);

const manage = p.getByRole('button', { name: /Manage site/i }).first();
if (await manage.count()) {
  await manage.click({ force: true, timeout: 20000 }).catch((e) => console.log('err', e.message.slice(0, 120)));
  await p.waitForTimeout(12000);
}
console.log('SITE URL:', p.url());

const base = p.url().split('?')[0];
await p.goto(`${base}/environment-variables`, { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/APP_URL/i.test(b)) break;
}
await p.waitForTimeout(4000);
const show = p.getByText(/Show all values/i).first();
if (await show.count()) { await show.click({ timeout: 15000 }).catch(() => {}); await p.waitForTimeout(5000); }

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const i = body.indexOf('Environment variables');
console.log('=== ENV ===');
console.log(body.slice(i, i + 1400));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\75-env.png', fullPage: true });
await p.close();
await browser.close();
