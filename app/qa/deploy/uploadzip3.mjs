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
await p.waitForTimeout(14000);

await p.getByText('Upload new files', { exact: true }).first().click({ timeout: 20000 }).catch((e) => console.log('click err', e.message.slice(0, 100)));
await p.waitForTimeout(9000);

const inp = p.locator('[data-qa="file-uploader-input"]');
console.log('input count:', await inp.count());

if (await inp.count()) {
  await inp.first().setInputFiles('D:\\QA\\hay-pdf (3)\\docipdf-deploy.zip', { timeout: 90000 });
  console.log('SET OK — waiting for upload...');
  await p.waitForTimeout(30000);

  const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
  const k = body.indexOf('Source files');
  console.log('=== SOURCE SECTION ===');
  console.log(body.slice(k >= 0 ? k : 0, (k >= 0 ? k : 0) + 600));

  const btn = p.locator('[data-qa="deployment-settings-save-and-redeploy-button"]').first();
  console.log('save enabled:', await btn.isEnabled().catch(() => '?'));
} else {
  console.log('input still missing');
}
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\99-uploaded.png', fullPage: true });
await browser.close();
