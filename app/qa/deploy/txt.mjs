import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /add-domain/.test(x.url()));
if (!p) { console.log('wizard tab missing'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(60000);

const data = await p.evaluate(() => {
  const out = { inputs: [], codes: [], texts: [] };
  for (const el of document.querySelectorAll('input, textarea')) {
    if (!(el.offsetWidth || el.offsetHeight)) continue;
    out.inputs.push({ tag: el.tagName, val: el.value, ph: el.placeholder, dqa: el.getAttribute('data-qa') });
  }
  for (const el of document.querySelectorAll('code, pre, [class*="copy"], [class*="value"]')) {
    if (!(el.offsetWidth || el.offsetHeight)) continue;
    const t = (el.innerText || '').trim();
    if (t && t.length < 300) out.codes.push(t);
  }
  return out;
});
console.log(JSON.stringify(data, null, 1));

// Dump the whole step card HTML for the TXT record
const card = await p.evaluate(() => {
  const c = document.querySelector('[data-qa*="verify"], [class*="verify"], main');
  return c ? c.outerHTML.slice(0, 7000) : 'none';
});
console.log('=== CARD HTML ===');
console.log(card);
await browser.close();
