import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /\/domain\/docipdf\.com\/dns/.test(x.url()));
if (!p) { console.log('dns tab missing'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});

// 1) Record type -> TXT
await p.locator('[data-qa="dns-field-recordType-select"]').click({ timeout: 20000 });
await p.waitForTimeout(2500);
const opts = await p.$$eval('[role="option"]', (els) => els.filter((e) => e.offsetWidth).map((e) => (e.innerText || '').trim()));
console.log('TYPE OPTIONS:', JSON.stringify(opts));
await p.locator('[role="option"]').filter({ hasText: /^TXT\b/ }).first().click({ timeout: 20000 });
await p.waitForTimeout(2500);

// 2) Name -> @
const name = p.locator('[data-qa="dns-field-recordName-first-main-input-input"]').first();
await name.click({ timeout: 20000 });
await name.type('@', { delay: 60 });
await p.waitForTimeout(1500);

// 3) Content
const val = p.locator('[data-qa="dns-field-pointsTo-input"]').first();
await val.click({ timeout: 20000 });
await val.type('REDACTED_TXT_VERIFICATION_VALUE', { delay: 40 });
await p.waitForTimeout(1500);

const snap = await p.evaluate(() => ({
  type: document.querySelector('[data-qa="dns-field-recordType-select"]')?.innerText?.trim(),
  name: document.querySelector('[data-qa="dns-field-recordName-first-main-input-input"]')?.value,
  content: document.querySelector('[data-qa="dns-field-pointsTo-input"]')?.value,
  ttl: document.querySelector('[data-qa="dns-field-recordTtl-input"]')?.value,
}));
console.log('FORM:', JSON.stringify(snap));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\59-txt-filled.png', fullPage: true });

const add = p.locator('[data-qa="hdomains_dns_create_record_add"]').first();
console.log('add enabled:', await add.isEnabled().catch(() => '?'));
await add.click({ timeout: 25000 }).catch((e) => console.log('add err', e.message.slice(0, 200)));
await p.waitForTimeout(10000);

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const i = body.indexOf('Add more records');
console.log('=== RECORDS ===');
console.log(body.slice(Math.max(0, i), i + 1200));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\60-txt-added.png', fullPage: true });
await browser.close();
