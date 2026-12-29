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
await p.waitForTimeout(4000);

const add = p.getByRole('button', { name: /Add environment variable/i }).first();
console.log('add count:', await add.count());
await add.click({ timeout: 25000 }).catch((e) => console.log('click err', e.message.slice(0, 150)));
await p.waitForTimeout(7000);

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== TAIL ===');
console.log(body.slice(-1500));

const inputs = await p.$$eval('input, textarea', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ type: e.type, id: e.id, ph: e.placeholder, dqa: e.getAttribute('data-qa'), val: e.type === 'password' ? '***' : e.value })));
console.log('INPUTS:', JSON.stringify(inputs, null, 1));
const btns = await p.$$eval('button', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30), dqa: e.getAttribute('data-qa') || '' })).filter((x) => x.t));
console.log('BUTTONS:', JSON.stringify(btns.slice(-15)));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\77-add-env.png', fullPage: true });
await browser.close();
