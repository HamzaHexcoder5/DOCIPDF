import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
console.log('pages before:', ctx.pages().length);
for (const pg of ctx.pages()) console.log('  -', pg.url().slice(0, 120));

// Close every tab that is our old domain-registration attempt except a fresh one
for (const pg of ctx.pages()) {
  if (/domain-registration|domain-checker|404/.test(pg.url())) {
    await pg.close().catch(() => {});
  }
}
console.log('pages after cleanup:', ctx.pages().length);

const p = await ctx.newPage();
p.setDefaultTimeout(120000);
await p.goto('https://hpanel.hostinger.com/domain-registration/?domains=docipdf.com', { waitUntil: 'domcontentloaded', timeout: 120000 });

for (let i = 0; i < 60; i++) {
  await p.waitForTimeout(3000);
  const has = await p.locator('#phoneNumber').count();
  const body = await p.innerText('body').catch(() => '');
  if (i % 4 === 0) console.log(`[${i}] phone=${has} len=${body.length}`);
  if (has > 0) break;
}
const finalBody = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('URL:', p.url());
console.log('=== BODY ===');
console.log(finalBody.slice(0, 2500));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\33-reg-reload.png', fullPage: true });
await browser.close();
