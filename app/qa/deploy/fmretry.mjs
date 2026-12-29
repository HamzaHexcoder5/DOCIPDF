import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
let p = ctx.pages().find((x) => /files\/file-manager/.test(x.url()));
if (!p) { p = await ctx.newPage(); await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/files/file-manager', { waitUntil: 'domcontentloaded', timeout: 90000 }); }
p.setDefaultTimeout(120000);
await p.bringToFront().catch(() => {});

for (let attempt = 1; attempt <= 4; attempt++) {
  await p.waitForTimeout(12000);
  const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
  const slow = /server took too long|Try again/i.test(body);
  const ready = /public_html|New folder|Upload|File Manager/i.test(body) && !slow && body.length > 900;
  console.log(`attempt ${attempt}: slow=${slow} ready=${ready} len=${body.length}`);
  if (ready) break;
  const tr = p.getByText('Try again', { exact: true }).first();
  if (await tr.count()) { await tr.click({ timeout: 15000 }).catch(() => {}); }
  else { await p.reload({ waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {}); }
  await p.waitForTimeout(6000);
}

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const k = body.indexOf('File Manager');
console.log('URL:', p.url());
console.log(body.slice(k >= 0 ? k : 0, (k >= 0 ? k : 0) + 1200));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\102-fm-retry.png', fullPage: true });
await browser.close();
