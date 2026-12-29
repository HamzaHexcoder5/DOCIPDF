import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];

const p = await ctx.newPage();
p.setDefaultTimeout(90000);

// Go to the domains list, then open the DNS zone for docipdf.com
await p.goto('https://hpanel.hostinger.com/domains', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 45; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/docipdf\.com/i.test(b) && /Active|Manage/i.test(b)) break;
}
await p.waitForTimeout(3000);
console.log('URL:', p.url());

const manage = p.getByRole('button', { name: /^Manage$/i }).first();
console.log('manage count:', await manage.count());
if (await manage.count()) {
  await manage.click({ timeout: 20000 }).catch((e) => console.log('click err', e.message.slice(0, 150)));
  await p.waitForTimeout(9000);
  console.log('URL AFTER MANAGE:', p.url());
  const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
  console.log('=== BODY ===');
  console.log(body.slice(0, 2200));
}
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\57-domain-manage.png', fullPage: true });
await browser.close();
