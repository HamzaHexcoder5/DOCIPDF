import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
let p = ctx.pages().find((x) => /deployments\/settings/.test(x.url()));
if (!p) { p = await ctx.newPage(); }
p.setDefaultTimeout(120000);
await p.bringToFront().catch(() => {});

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/files/file-manager', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 45; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/File Manager|public_html|domains/i.test(b) && b.length > 1500) break;
}
await p.waitForTimeout(12000);
console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== FILE MANAGER ===');
console.log(body.slice(0, 2600));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\101-filemanager.png', fullPage: true });
await browser.close();
