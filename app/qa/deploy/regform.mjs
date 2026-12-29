import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];

const p = await ctx.newPage();
p.setDefaultTimeout(90000);
await p.goto('https://hpanel.hostinger.com/domain-registration/?domains=docipdf.com', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2000);
  const b = await p.innerText('body').catch(() => '');
  if (/Enter owner details/i.test(b)) break;
}
await p.waitForTimeout(4000);
console.log('URL:', p.url());

const fields = await p.$$eval('input, select', (els) =>
  els.map((e) => ({
    tag: e.tagName, type: e.type || '', name: e.name || '', id: e.id || '',
    ph: e.placeholder || '', val: e.type === 'password' ? '***' : (e.value || ''),
    dis: e.disabled || e.readOnly || false, vis: !!(e.offsetWidth || e.offsetHeight),
    opts: e.tagName === 'SELECT' ? [...e.options].slice(0, 12).map((o) => `${o.value}|${o.text}`) : undefined,
  }))
);
console.log('=== FIELDS ===');
console.log(JSON.stringify(fields, null, 1));

const buttons = await p.$$eval('button', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' '), dis: e.disabled })));
console.log('=== BUTTONS ===');
console.log(JSON.stringify(buttons));

const txt = (await p.innerText('body')).replace(/\n{2,}/g, '\n');
const priced = txt.split('\n').filter((l) => /₹|price|total|fee|free|pay|cart|order/i.test(l));
console.log('=== PRICE LINES ===');
console.log(priced.slice(0, 30).join('\n'));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\26-registration-form.png', fullPage: true });
await browser.close();
