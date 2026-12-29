import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /docipdf\.com\/environment-variables/.test(x.url()));
if (!p) { console.log('tab gone'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});

// Modal should still be open; if not, reopen
const keyInput = p.locator('[data-qa="create-or-update-environment-variable-modal-key-input-input"]');
if (!(await keyInput.count())) {
  await p.locator('[data-qa="environment-variables-add-button"]').click();
  await p.waitForTimeout(5000);
}

await keyInput.click({ timeout: 20000 });
await keyInput.type('GEMINI_API_KEY', { delay: 50 });
const valInput = p.locator('[data-qa="create-or-update-environment-variable-modal-value-input-input"]');
await valInput.click();
await valInput.type('REDACTED_GEMINI_API_KEY', { delay: 25 });
await p.waitForTimeout(1000);

const snap = await p.evaluate(() => ({
  key: document.querySelector('[data-qa="create-or-update-environment-variable-modal-key-input-input"]')?.value,
  val: document.querySelector('[data-qa="create-or-update-environment-variable-modal-value-input-input"]')?.value,
}));
console.log('MODAL:', JSON.stringify(snap));

const submit = p.locator('[data-qa="create-or-update-environment-variable-modal-submit-button"]').first();
console.log('submit enabled:', await submit.isEnabled().catch(() => '?'));
await submit.click({ timeout: 25000 }).catch((e) => console.log('submit err', e.message.slice(0, 150)));
await p.waitForTimeout(10000);

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const i = body.indexOf('Page size');
console.log('=== ENV TABLE ===');
console.log(body.slice(Math.max(0, i - 800), i + 200));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\78-gemini-added.png', fullPage: true });
await browser.close();
