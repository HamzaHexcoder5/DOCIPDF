import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
let p = ctx.pages().find((x) => /deployments\/settings/.test(x.url()));
if (!p) { p = await ctx.newPage(); }
p.setDefaultTimeout(120000);
await p.bringToFront().catch(() => {});

for (let attempt = 1; attempt <= 3; attempt++) {
  console.log(`\n--- attempt ${attempt} ---`);
  await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/node/deployments/settings', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForTimeout(15000);

  await p.getByText('Upload new files', { exact: true }).first().click({ timeout: 20000 }).catch(() => {});
  await p.waitForTimeout(10000);

  const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
  const failed = /Failed to prepare service/i.test(body);
  const hasDrop = /Drag & drop or upload supported files/i.test(body);
  console.log('failed:', failed, '| dropzone ready:', hasDrop);

  if (hasDrop && !failed) {
    const inp = p.locator('[data-qa="file-uploader-input"]');
    console.log('input count:', await inp.count());
    if (await inp.count()) {
      await inp.first().setInputFiles('D:\\QA\\hay-pdf (3)\\docipdf-deploy.zip', { timeout: 120000 });
      console.log('SET OK');
      await p.waitForTimeout(35000);
      const b2 = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
      const k = b2.indexOf('Source files');
      console.log(b2.slice(k, k + 420));
      const btn = p.locator('[data-qa="deployment-settings-save-and-redeploy-button"]').first();
      console.log('save enabled:', await btn.isEnabled().catch(() => '?'));
      break;
    }
  }
  await p.waitForTimeout(8000);
}
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\100-retry.png', fullPage: true });
await browser.close();
