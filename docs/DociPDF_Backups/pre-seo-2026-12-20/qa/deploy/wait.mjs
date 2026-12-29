import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
let page = ctx.pages().find((p) => /auth\.hostinger\.com/.test(p.url())) || ctx.pages()[0];
page.setDefaultTimeout(60000);

// Give Cloudflare plenty of time to clear on its own (headed browser).
for (let i = 0; i < 30; i++) {
  await page.waitForTimeout(2000);
  const title = await page.title();
  const body = await page.innerText('body').catch(() => '');
  if (!/security verification|just a moment/i.test(`${title} ${body}`)) {
    console.log(`cleared after ${i * 2}s`);
    break;
  }
  if (i % 5 === 0) console.log(`[${i}] waiting... ${title}`);
}

console.log('URL:', page.url());
console.log('TITLE:', await page.title());
const body = (await page.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== BODY ===');
console.log(body.slice(0, 1500));
await page.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\08-state.png' });
await browser.close();
