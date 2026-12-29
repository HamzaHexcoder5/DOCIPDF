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

const qas = await p.$$eval('[data-qa]', (els) => [...new Set(els.map((e) => e.getAttribute('data-qa')))].filter(Boolean));
console.log('=== ALL data-qa ===');
console.log(JSON.stringify(qas, null, 1));

const combos = await p.$$eval('[role="combobox"]', (els) => els.map((e) => ({ id: e.id, dqa: e.getAttribute('data-qa'), txt: (e.innerText || '').trim() })));
console.log('=== COMBOBOXES ===');
console.log(JSON.stringify(combos, null, 1));
await browser.close();
