import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /\/domain\/docipdf\.com\/dns/.test(x.url()));
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});

const combo = p.locator('[data-qa="dns-field-recordType-select"]').first();
await combo.click({ timeout: 20000 });
await p.waitForTimeout(2500);

// Use keyboard: type "TXT" then Enter
await p.keyboard.type('TXT', { delay: 120 });
await p.waitForTimeout(1500);
const visible = await p.evaluate(() => [...document.querySelectorAll('[role="option"], li')].filter((e) => e.offsetWidth && (e.innerText || '').trim()).map((e) => (e.innerText || '').trim().slice(0, 20)).slice(0, 12));
console.log('VISIBLE AFTER TYPING:', JSON.stringify(visible));
await p.keyboard.press('Enter');
await p.waitForTimeout(3000);

const t = await p.evaluate(() => document.querySelector('[data-qa="dns-field-recordType-select"]')?.innerText?.trim());
console.log('SELECTED TYPE:', t);

if (!/TXT/i.test(t || '')) {
  // fallback: click option by index from the opened list
  await combo.click({ timeout: 15000 });
  await p.waitForTimeout(2500);
  const list = p.locator('[role="option"]');
  const n = await list.count();
  console.log('option count:', n);
  for (let i = 0; i < n; i++) {
    const txt = (await list.nth(i).innerText().catch(() => '')).trim();
    if (/^TXT/.test(txt)) { await list.nth(i).click(); console.log('clicked TXT at', i); break; }
  }
  await p.waitForTimeout(2500);
}
console.log('FINAL TYPE:', await p.evaluate(() => document.querySelector('[data-qa="dns-field-recordType-select"]')?.innerText?.trim()));

// Name = @
const name = p.locator('[data-qa="dns-field-recordName-first-main-input-input"]').first();
await name.click();
await name.press('Control+A');
await name.press('Delete');
await name.type('@', { delay: 80 });
await p.waitForTimeout(1200);

// Content
const val = p.locator('[data-qa="dns-field-pointsTo-input"]').first();
await val.click();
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
await browser.close();
