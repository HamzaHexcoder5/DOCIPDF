import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
let p = ctx.pages().find((x) => /\/websites$/.test(x.url())) || (await ctx.newPage());
p.setDefaultTimeout(120000);
await p.bringToFront().catch(() => {});

if (!/\/websites$/.test(p.url())) {
  await p.goto('https://hpanel.hostinger.com/websites', { waitUntil: 'domcontentloaded', timeout: 90000 });
}
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/docipdf\.com/i.test(b) && /Reupload|Manage site/i.test(b)) break;
}
await p.waitForTimeout(6000);

const re = p.locator('[data-qa="websites-list-plan-website-reupload"]').first();
console.log('reupload count:', await re.count(), 'visible:', await re.isVisible().catch(() => '?'));
await re.click({ timeout: 25000 }).catch((e) => console.log('click err', e.message.slice(0, 150)));
await p.waitForTimeout(9000);

console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== AFTER REUPLOAD ===');
console.log(body.slice(-1500));
console.log('file inputs:', await p.locator('input[type=file]').count());
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\105-reupload.png', fullPage: true });
await p.close();
await browser.close();
