import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /\/domain\/docipdf\.com\/dns/.test(x.url()));
p.setDefaultTimeout(60000);
await p.bringToFront().catch(() => {});

const fields = await p.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('input, textarea')) {
    if (!(el.offsetWidth || el.offsetHeight)) continue;
    out.push({ dqa: el.getAttribute('data-qa') || '', id: el.id || '', ph: el.placeholder || '', val: el.value || '', dis: !!el.disabled });
  }
  return out;
});
console.log('FIELDS:', JSON.stringify(fields, null, 1));
await browser.close();
