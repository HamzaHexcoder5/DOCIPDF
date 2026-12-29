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
await p.waitForTimeout(3000);

async function typeInto(sel, value) {
  const el = p.locator(sel).first();
  await el.click({ timeout: 15000 });
  await el.press('Control+A');
  await el.press('Delete');
  await el.type(value, { delay: 40 });
  await p.waitForTimeout(300);
}

await typeInto('#phoneNumber', '7904147086');
await typeInto('#city', 'Cuddalore');
await typeInto('#address', '56-21 Sathasivam Nagar');
await typeInto('#zipIn', '607002');
await p.waitForTimeout(2000);

const addrVal = await p.locator('#address').inputValue();
const addrOk = await p.locator('#address').evaluate((e) => e.checkValidity());
console.log('address:', JSON.stringify(addrVal), 'valid:', addrOk);

// Look for the region/state control
const allSelects = await p.$$eval('select', (els) => els.map((e) => ({ id: e.id, vis: !!(e.offsetWidth || e.offsetHeight), val: e.value, opts: [...e.options].slice(0, 8).map((o) => `${o.value}|${o.text}`) })));
console.log('SELECTS:', JSON.stringify(allSelects, null, 1));

const stateInput = await p.$$eval('input', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ id: e.id, val: e.value })));
console.log('INPUTS:', JSON.stringify(stateInput));

await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\27-filled.png', fullPage: true });

// Submit
const reg = p.locator('button', { hasText: /^Register$/ }).first();
console.log('register visible:', await reg.isVisible(), 'enabled:', await reg.isEnabled());
await reg.click({ timeout: 30000 }).catch((e) => console.log('reg click err', e.message));
await p.waitForTimeout(15000);

console.log('URL AFTER:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== AFTER REGISTER ===');
console.log(body.slice(0, 3500));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\28-after-register.png', fullPage: true });
await browser.close();
