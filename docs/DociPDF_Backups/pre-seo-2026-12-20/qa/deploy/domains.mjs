import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const q = await ctx.newPage();
q.setDefaultTimeout(120000);

await q.goto('https://hpanel.hostinger.com/domains', { waitUntil: 'domcontentloaded', timeout: 120000 });
let last = '';
for (let i = 0; i < 45; i++) {
  await q.waitForTimeout(2000);
  const b = await q.innerText('body').catch(() => '');
  if (b !== last && i % 5 === 0) console.log(`[${i}] len=${b.length}`);
  last = b;
  if (/docipdf\.com/i.test(b)) break;
}
await q.waitForTimeout(4000);
const b = (await q.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== DOMAINS LIST ===');
console.log(b.slice(0, 4000));
const links = await q.$$eval('a[href*="/domains"]', (els) => [...new Set(els.map((e) => e.getAttribute('href')))].slice(0, 40));
console.log('DOMAIN LINKS:', JSON.stringify(links));
await q.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\41-domains-list.png', fullPage: true });
await q.close();
await browser.close();
