import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(180000);

console.log('opening settings...');
await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/node/deployments/settings', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/Source files/i.test(b)) break;
}
await p.waitForTimeout(5000);
console.log('page ready');

await p.getByText('Upload new files', { exact: true }).first().click({ timeout: 25000 });
console.log('clicked');

const inp = p.locator('[data-qa="file-uploader-input"]');
await inp.waitFor({ state: 'attached', timeout: 60000 });
console.log('input attached:', await inp.count());

await inp.first().setInputFiles('D:\\QA\\hay-pdf (3)\\docipdf-deploy.zip');
console.log('file set');

for (let i = 0; i < 25; i++) {
  await p.waitForTimeout(3000);
  const b = await p.innerText('body').catch(() => '');
  const failed = /Failed to prepare service/i.test(b);
  const hasZip = /docipdf-deploy\.zip/i.test(b);
  if (failed || hasZip) { console.log(`t+${(i + 1) * 3}s failed=${failed} zip=${hasZip}`); break; }
}

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const k = body.indexOf('Source files');
console.log('=== RESULT ===');
console.log(body.slice(k, k + 480));
const btn = p.locator('[data-qa="deployment-settings-save-and-redeploy-button"]').first();
console.log('save enabled:', await btn.isEnabled().catch(() => '?'));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\112-upload-all.png', fullPage: true });
await browser.close();
