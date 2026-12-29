import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /\/domain\/docipdf\.com\/dns/.test(x.url()));
p.setDefaultTimeout(60000);
await p.bringToFront().catch(() => {});

async function typeInto(sel, value) {
  const el = p.locator(sel).first();
  await el.click({ timeout: 20000 });
  await el.press('Control+A');
  await el.press('Delete');
  await el.type(value, { delay: 45 });
  await p.waitForTimeout(600);
}

await typeInto('[data-qa="dns-field-recordName-first-main-input-input"]', '@');
await typeInto('[data-qa="dns-field-txtValue-input"]', 'REDACTED_TXT_VERIFICATION_VALUE');

const snap = await p.evaluate(() => ({
  type: document.querySelector('[data-qa="dns-field-recordType-select"]')?.innerText?.trim(),
  name: document.querySelector('[data-qa="dns-field-recordName-first-main-input-input"]')?.value,
  content: document.querySelector('[data-qa="dns-field-txtValue-input"]')?.value,
  ttl: document.querySelector('[data-qa="dns-field-recordTtl-input"]')?.value,
}));
console.log('FORM:', JSON.stringify(snap));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\63-txt-ready.png', fullPage: true });

const add = p.locator('[data-qa="hdomains_dns_create_record_add"]').first();
console.log('add enabled:', await add.isEnabled().catch(() => '?'));
await add.click({ timeout: 25000 }).catch((e) => console.log('add err', e.message.slice(0, 200)));
await p.waitForTimeout(12000);

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const i = body.indexOf('Add more records');
console.log('=== RECORDS AFTER ADD ===');
console.log(body.slice(Math.max(0, i), i + 1200));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\64-txt-added.png', fullPage: true });
await browser.close();
