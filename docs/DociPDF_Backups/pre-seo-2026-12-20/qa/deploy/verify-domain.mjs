import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(120000);

await p.goto('https://hpanel.hostinger.com/domains/domain-checker?domain=docipdf.com', { waitUntil: 'domcontentloaded', timeout: 120000 });
for (let i = 0; i < 50; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/docipdf\.com/i.test(b) && /Taken|Available|own|cart|Active/i.test(b)) break;
}
await p.waitForTimeout(4000);
console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const i = body.indexOf('docipdf.com');
console.log('=== DOMAIN STATUS ===');
console.log(body.slice(Math.max(0, i - 400), i + 1400));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\39-domain-status.png', fullPage: true });
await p.close();

// Also open the Domains list page fresh to see if docipdf.com appears there
const q = await ctx.newPage();
q.setDefaultTimeout(120000);
await q.goto('https://hpanel.hostinger.com/domains', { waitUntil: 'domcontentloaded', timeout: 120000 });
await q.waitForTimeout(25000);
const b2 = (await q.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== DOMAINS PAGE ===');
console.log(b2.slice(0, 3000));
await q.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\40-domains-list.png', fullPage: true });
await q.close();
await browser.close();
