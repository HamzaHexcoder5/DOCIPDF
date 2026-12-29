import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
let p = ctx.pages().find((x) => /deployments\/settings/.test(x.url()));
if (!p) {
  p = await ctx.newPage();
  await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/node/deployments/settings', { waitUntil: 'domcontentloaded', timeout: 90000 });
}
p.setDefaultTimeout(120000);
await p.bringToFront().catch(() => {});

await p.reload({ waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
for (let i = 0; i < 30; i++) {
  await p.waitForTimeout(2000);
  const b = await p.innerText('body').catch(() => '');
  if (/Source files/i.test(b)) break;
}
await p.waitForTimeout(3000);

await p.getByText('Upload new files', { exact: true }).first().click({ timeout: 20000 });
console.log('clicked Upload new files');

// Wait for the file input to appear
let inp = p.locator('[data-qa="file-uploader-input"]').first();
for (let i = 0; i < 30; i++) {
  await p.waitForTimeout(2000);
  const vis = await inp.count();
  const ready = await p.locator('[data-qa="file-uploader-preparing"]').count();
  if (vis && !ready) break;
}
console.log('input count:', await inp.count(), 'preparing:', await p.locator('[data-qa="file-uploader-preparing"]').count());

await inp.setInputFiles('D:\\QA\\hay-pdf (3)\\docipdf-deploy.zip', { timeout: 60000 });
console.log('file set. waiting for upload to finish...');
await p.waitForTimeout(25000);

let body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const k = body.indexOf('Source files');
console.log('=== SOURCE SECTION ===');
console.log(body.slice(k >= 0 ? k : 0, (k >= 0 ? k : 0) + 500));

const btn = p.locator('[data-qa="deployment-settings-save-and-redeploy-button"]').first();
console.log('save btn enabled:', await btn.isEnabled().catch(() => '?'));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\98-uploaded.png', fullPage: true });
await browser.close();
