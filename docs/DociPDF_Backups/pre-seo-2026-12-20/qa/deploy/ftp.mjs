import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(120000);

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/files/ftp-accounts', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/FTP|ftp/i.test(b) && b.length > 1400) break;
  const tr = p.getByText('Try again', { exact: true }).first();
  if (await tr.count()) await tr.click({ timeout: 8000 }).catch(() => {});
}
await p.waitForTimeout(8000);
console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const k = body.indexOf('FTP Accounts');
console.log(body.slice(k >= 0 ? k : 0, (k >= 0 ? k : 0) + 1600));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\107-ftp.png', fullPage: true });
await p.close();
await browser.close();
