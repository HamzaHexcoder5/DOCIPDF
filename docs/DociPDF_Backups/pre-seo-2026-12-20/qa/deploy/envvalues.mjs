import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);
const base = 'https://hpanel.hostinger.com/websites/curly-hotpink-hedgehog-00.hostingersite.com';

await p.goto(`${base}/environment-variables`, { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 45; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/Environment variables/i.test(b) && /APP_URL/i.test(b)) break;
}
await p.waitForTimeout(4000);

// Click "Show all values"
const show = p.getByText(/Show all values/i).first();
if (await show.count()) {
  await show.click({ timeout: 15000 }).catch((e) => console.log('show err', e.message.slice(0, 100)));
  await p.waitForTimeout(4000);
}

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const i = body.indexOf('Environment variables');
console.log('=== ENV VALUES ===');
console.log(body.slice(i, i + 1500));

const btns = await p.$$eval('button', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), dqa: e.getAttribute('data-qa') || '' })).filter((x) => x.t));
console.log('BUTTONS:', JSON.stringify(btns.slice(-20)));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\73-env-values.png', fullPage: true });
await p.close();
await browser.close();
