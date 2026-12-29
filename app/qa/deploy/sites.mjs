import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

await p.goto('https://hpanel.hostinger.com/websites', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/docipdf|curly-hotpink/i.test(b)) break;
}
await p.waitForTimeout(5000);
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const i = body.indexOf('Websites');
console.log('=== WEBSITES ===');
console.log(body.slice(i, i + 2000));
const links = await p.$$eval('a[href*="/websites/"]', (els) => [...new Set(els.map((e) => e.getAttribute('href')))]);
console.log('SITE LINKS:', JSON.stringify(links));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\74-sites.png', fullPage: true });
await p.close();
await browser.close();
