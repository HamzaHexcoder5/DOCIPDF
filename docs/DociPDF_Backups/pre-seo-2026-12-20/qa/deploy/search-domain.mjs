import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const page = ctx.pages().find((p) => /hpanel\.hostinger\.com/.test(p.url())) || ctx.pages()[0];
page.setDefaultTimeout(90000);

await page.goto('https://hpanel.hostinger.com/domains/domain-checker?domain=docipdf.com', { waitUntil: 'domcontentloaded', timeout: 90000 });

// Wait until "Checking" disappears and an availability verdict appears.
let last = '';
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(2000);
  const b = await page.innerText('body').catch(() => '');
  const verdict = /available|taken|already registered|in your cart|₹/i.test(b);
  if (b !== last && i % 3 === 0) {
    const snip = b.replace(/\n{2,}/g, '\n');
    const idx = snip.indexOf('Checking');
    console.log(`[${i}] len=${b.length} checking=${idx >= 0}`);
    last = b;
  }
  if (!/Checking, please wait/i.test(b) && /docipdf/i.test(b)) break;
}
await page.waitForTimeout(3000);
console.log('URL:', page.url());
const body = (await page.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== RESULT ===');
console.log(body.slice(0, 3500));
await page.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\14-docipdf-search.png', fullPage: true });
await browser.close();
