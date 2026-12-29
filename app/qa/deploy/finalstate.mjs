import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

// Site dashboard
await p.goto('https://hpanel.hostinger.com/websites/docipdf.com', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/Last deployment|Domain/i.test(b) && b.length > 1200) break;
}
await p.waitForTimeout(5000);
let body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const i = body.indexOf('Dashboard\nUpgrade plan');
console.log('=== SITE DASHBOARD ===');
console.log(body.slice(i >= 0 ? i : 0, (i >= 0 ? i : 0) + 1800));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\80-final-dashboard.png', fullPage: true });

// SSL page
await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/security', { waitUntil: 'domcontentloaded', timeout: 90000 });
await p.waitForTimeout(18000);
body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const j = body.indexOf('Security');
console.log('=== SECURITY / SSL ===');
console.log(body.slice(j, j + 1200));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\81-ssl.png', fullPage: true });
await p.close();
await browser.close();
