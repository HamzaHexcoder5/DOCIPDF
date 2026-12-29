import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /\/domain\/docipdf\.com\/dns/.test(x.url()));
p.setDefaultTimeout(60000);
await p.bringToFront().catch(() => {});
await p.waitForTimeout(800);

// Ensure dropdown open
const combo = p.locator('[data-qa="dns-field-recordType-select"]').first();
const expanded = await combo.getAttribute('aria-expanded');
if (expanded !== 'true') { await combo.click(); await p.waitForTimeout(2500); }

// Click the TXT row inside the open dropdown (label chip with exact text TXT)
const clicked = await p.evaluate(() => {
  const cands = [...document.querySelectorAll('.hdns-a, [class*="label"]')];
  for (const el of cands) {
    const t = (el.innerText || '').trim();
    if (t === 'TXT' && (el.offsetWidth || el.offsetHeight)) {
      el.click();
      return { ok: true, cls: (el.className || '').toString().slice(0, 60) };
    }
  }
  return { ok: false };
});
console.log('clicked:', JSON.stringify(clicked));
await p.waitForTimeout(3000);

const snap = await p.evaluate(() => ({
  type: document.querySelector('[data-qa="dns-field-recordType-select"]')?.innerText?.trim(),
  expanded: document.querySelector('[data-qa="dns-field-recordType-select"]')?.getAttribute('aria-expanded'),
  nameDisabled: document.querySelector('[data-qa="dns-field-recordName-first-main-input-input"]')?.disabled,
  contentDisabled: document.querySelector('[data-qa="dns-field-pointsTo-input"]')?.disabled,
}));
console.log('AFTER SELECT:', JSON.stringify(snap));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\62-type-selected.png', fullPage: true });
await browser.close();
