import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(120000);

await p.goto('https://hpanel.hostinger.com/domain-registration/?domains=docipdf.com', { waitUntil: 'domcontentloaded', timeout: 120000 });
await p.locator('#phoneNumber').waitFor({ state: 'visible', timeout: 120000 });
await p.waitForTimeout(2000);
console.log('form ready');

async function typeInto(sel, value) {
  const el = p.locator(sel).first();
  await el.click({ timeout: 20000 });
  await el.press('Control+A');
  await el.press('Delete');
  await el.type(value, { delay: 45 });
  await p.waitForTimeout(300);
}

await typeInto('#phoneNumber', '7904147086');
await typeInto('#city', 'Cuddalore');
await typeInto('#address', '56-21 Sathasivam Nagar');
await typeInto('#zipIn', '607002');
await p.waitForTimeout(1500);
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\34-before-state.png', fullPage: true });

// State combobox
await p.locator('#stateIn').click({ timeout: 20000 });
await p.waitForTimeout(3000);
const optCount = await p.locator('[role="option"]').count();
console.log('option count:', optCount);
const opts = await p.$$eval('[role="option"]', (els) => els.filter((e) => e.offsetWidth).map((e) => (e.innerText || '').trim()).slice(0, 50));
console.log('OPTIONS:', JSON.stringify(opts));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\35-state-open.png', fullPage: true });

const tn = p.locator('[role="option"]', { hasText: /Tamil Nadu/i }).first();
console.log('tn count:', await tn.count());
if (await tn.count()) await tn.click({ timeout: 20000 });
await p.waitForTimeout(2500);
console.log('stateIn:', (await p.locator('#stateIn').innerText().catch(() => '?')).trim());

await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\36-ready-to-submit.png', fullPage: true });

const reg = p.locator('[data-qa="registration-next-button"], button', { hasText: /^Register$/ }).first();
console.log('reg count:', await reg.count(), 'enabled:', await reg.isEnabled().catch(() => '?'));
await reg.click({ timeout: 30000 }).catch((e) => console.log('reg click err:', e.message));
await p.waitForTimeout(12000);

console.log('URL AFTER:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== AFTER REGISTER ===');
console.log(body.slice(0, 4000));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\37-after-register.png', fullPage: true });
await browser.close();
