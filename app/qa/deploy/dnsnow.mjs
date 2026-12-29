import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

await p.goto('https://hpanel.hostinger.com/domain/docipdf.com/dns', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 45; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/dns_records|DNS records/i.test(b) && /TXT|CNAME|A\b/i.test(b)) break;
}
await p.waitForTimeout(6000);
console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== DNS ZONE NOW ===');
console.log(body.slice(0, 4200));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\82-dns-now.png', fullPage: true });
await p.close();
await browser.close();
