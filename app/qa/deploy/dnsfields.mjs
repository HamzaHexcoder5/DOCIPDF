import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /\/domain\/docipdf\.com\/dns/.test(x.url()));
if (!p) { console.log('dns tab missing'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(90000);

const info = await p.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('input, select, [role="combobox"]')) {
    if (!(el.offsetWidth || el.offsetHeight)) continue;
    out.push({
      tag: el.tagName,
      role: el.getAttribute('role') || '',
      id: el.id || '',
      name: el.name || '',
      ph: el.placeholder || '',
      dqa: el.getAttribute('data-qa') || '',
      val: el.value || '',
      opts: el.tagName === 'SELECT' ? [...el.options].map((o) => o.value) : undefined,
    });
  }
  return out;
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
