import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
// close chrome-error pages
for (const pg of ctx.pages()) {
  if (/chrome-error|about:blank/.test(pg.url())) await pg.close().catch(() => {});
}
const p = await ctx.newPage();
p.setDefaultTimeout(120000);

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/node/deployments/settings', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/Source files/i.test(b)) break;
}
await p.waitForTimeout(6000);
console.log('URL:', p.url());

await p.getByText('Upload new files', { exact: true }).first().click({ timeout: 25000 }).catch((e) => console.log('click err', e.message.slice(0, 100)));
await p.waitForTimeout(12000);

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const k = body.indexOf('Source files');
console.log(body.slice(k, k + 420));
console.log('input count:', await p.locator('[data-qa="file-uploader-input"]').count());
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\110-fresh.png', fullPage: true });
await browser.close();
