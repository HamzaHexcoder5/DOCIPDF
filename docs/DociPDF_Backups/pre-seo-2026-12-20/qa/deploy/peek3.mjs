import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
console.log('pages:');
for (const pg of ctx.pages()) console.log('  -', pg.url().slice(0, 130));

const p = ctx.pages().find((x) => /\/domain\/docipdf\.com\/dns/.test(x.url()));
if (p) {
  const snap = await p.evaluate(() => ({
    typeText: document.querySelector('[data-qa="dns-field-recordType-select"]')?.innerText?.trim(),
    name: document.querySelector('[data-qa="dns-field-recordName-first-main-input-input"]')?.value,
    content: document.querySelector('[data-qa="dns-field-pointsTo-input"]')?.value,
    expanded: document.querySelector('[data-qa="dns-field-recordType-select"]')?.getAttribute('aria-expanded'),
    listbox: [...document.querySelectorAll('[role="listbox"], [role="option"], li[id*="option"]')].filter((e) => e.offsetWidth).map((e) => (e.innerText || '').trim().slice(0, 30)).slice(0, 10),
  }));
  console.log('SNAP:', JSON.stringify(snap, null, 1));
  const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
  console.log('PAGE HEAD:', body.slice(0, 300));
}
await browser.close();
