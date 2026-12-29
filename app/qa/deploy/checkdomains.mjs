import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);
const base = 'https://hpanel.hostinger.com/websites/curly-hotpink-hedgehog-00.hostingersite.com';

await p.goto(`${base}/domains`, { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 45; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/docipdf\.com/i.test(b)) break;
}
await p.waitForTimeout(6000);
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const i = body.indexOf('Your domains');
console.log('=== YOUR DOMAINS ===');
console.log(body.slice(i >= 0 ? i : 0, (i >= 0 ? i : 0) + 1200));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\72-site-domains-ok.png', fullPage: true });
await p.close();
await browser.close();
