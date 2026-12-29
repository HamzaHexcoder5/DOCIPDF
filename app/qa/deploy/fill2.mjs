import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

await p.goto('https://hpanel.hostinger.com/domain-registration/?domains=docipdf.com', { waitUntil: 'domcontentloaded', timeout: 90000 });

// Wait specifically for the phone input, not just text.
await p.locator('#phoneNumber').waitFor({ state: 'visible', timeout: 90000 });
await p.waitForTimeout(2500);
console.log('form ready. URL:', p.url());

async function typeInto(sel, value) {
  const el = p.locator(sel).first();
  await el.click({ timeout: 20000 });
  await el.press('Control+A');
  await el.press('Delete');
  await el.type(value, { delay: 40 });
  await p.waitForTimeout(250);
}

await typeInto('#phoneNumber', '7904147086');
await typeInto('#city', 'Cuddalore');
await typeInto('#address', '56-21 Sathasivam Nagar');
await typeInto('#zipIn', '607002');

await p.locator('#stateIn').click({ timeout: 20000 });
await p.waitForTimeout(3000);
const options = await p.$$eval('[role="option"]', (els) => els.filter((e) => e.offsetWidth).map((e) => (e.innerText || '').trim()).slice(0, 80));
console.log('OPTIONS:', JSON.stringify(options));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\30-state-open.png', fullPage: true });

const tn = p.locator('[role="option"]', { hasText: /Tamil Nadu/i }).first();
if (await tn.count()) {
  await tn.click({ timeout: 20000 });
  console.log('picked Tamil Nadu');
} else {
  console.log('Tamil Nadu option not found');
}
await p.waitForTimeout(2000);
console.log('stateIn now:', (await p.locator('#stateIn').innerText().catch(() => '?')).trim());
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\31-filled-final.png', fullPage: true });
await browser.close();
