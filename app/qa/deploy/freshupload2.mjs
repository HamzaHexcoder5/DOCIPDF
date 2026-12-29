import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
let p = ctx.pages().find((x) => /deployments\/settings/.test(x.url())) || (await ctx.newPage());
p.setDefaultTimeout(180000);
await p.bringToFront().catch(() => {});

const body0 = await p.innerText('body').catch(() => '');
if (!/Drag & drop or upload supported files/i.test(body0)) {
  console.log('upload zone not ready, clicking...');
  await p.getByText('Upload new files', { exact: true }).first().click({ timeout: 25000 }).catch(() => {});
  await p.waitForTimeout(12000);
}

const inp = p.locator('[data-qa="file-uploader-input"]');
console.log('input count:', await inp.count());
await inp.first().setInputFiles('D:\\QA\\hay-pdf (3)\\docipdf-deploy.zip', { timeout: 150000 });
console.log('setInputFiles OK');

for (let i = 0; i < 20; i++) {
  await p.waitForTimeout(3000);
  const b = await p.innerText('body').catch(() => '');
  const failed = /Failed to prepare service/i.test(b);
  const hasZip = /docipdf-deploy\.zip/i.test(b);
  console.log(`  t+${(i + 1) * 3}s failed=${failed} zip=${hasZip}`);
  if (hasZip || failed) break;
}

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const k = body.indexOf('Source files');
console.log('=== RESULT ===');
console.log(body.slice(k, k + 500));
const btn = p.locator('[data-qa="deployment-settings-save-and-redeploy-button"]').first();
console.log('save enabled:', await btn.isEnabled().catch(() => '?'));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\111-fresh-upload.png', fullPage: true });
await browser.close();
