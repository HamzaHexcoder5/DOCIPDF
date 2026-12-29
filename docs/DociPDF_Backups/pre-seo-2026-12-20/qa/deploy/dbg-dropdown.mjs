import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /\/domain\/docipdf\.com\/dns/.test(x.url()));
p.setDefaultTimeout(60000);
await p.bringToFront().catch(() => {});
await p.waitForTimeout(1000);

const combo = p.locator('[data-qa="dns-field-recordType-select"]').first();
await combo.scrollIntoViewIfNeeded();
await combo.click({ timeout: 20000 });
await p.waitForTimeout(3000);

// Where did the dropdown render? Find the element that holds options, any role.
const info = await p.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('*')) {
    if (!(el.offsetWidth || el.offsetHeight)) continue;
    const t = (el.innerText || '').trim();
    if (!t) continue;
    if (/^TXT\b/.test(t) && t.length < 200 && !t.includes('\n')) out.push({ tag: el.tagName, role: el.getAttribute('role') || '', cls: (el.className || '').toString().slice(0, 60), txt: t.slice(0, 40) });
  }
  return out.slice(0, 15);
});
console.log('TXT-LIKE ELEMENTS:', JSON.stringify(info, null, 1));

// Print all elements with role option or menuitem or listbox anywhere (even hidden)
const roles = await p.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('[role="option"], [role="listbox"], [role="menu"], [role="menuitem"], li')) {
    const t = (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    if (!t) continue;
    out.push({ role: el.getAttribute('role') || el.tagName, vis: !!(el.offsetWidth || el.offsetHeight), t });
  }
  return out.slice(0, 30);
});
console.log('ROLE ELEMENTS:', JSON.stringify(roles, null, 1));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\61-dropdown-state.png', fullPage: true });
await browser.close();
