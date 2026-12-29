import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

const base = 'https://hpanel.hostinger.com/websites/curly-hotpink-hedgehog-00.hostingersite.com';
await p.goto(`${base}/domains`, { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 45; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/Connect domain/i.test(b) && b.length > 1000) break;
}
await p.waitForTimeout(4000);

const btn = p.getByRole('button', { name: /Connect domain/i }).first();
console.log('connect btn count:', await btn.count());
await btn.click({ timeout: 20000 }).catch((e) => console.log('click err', e.message));
await p.waitForTimeout(6000);
console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== AFTER CLICK ===');
console.log(body.slice(-2500));
const inputs = await p.$$eval('input', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ type: e.type, id: e.id, ph: e.placeholder, dqa: e.getAttribute('data-qa') })));
console.log('INPUTS:', JSON.stringify(inputs));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\51-connect-domain.png', fullPage: true });
await browser.close();
