import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /deployments\/settings/.test(x.url()));
if (!p) { console.log('settings tab missing'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(120000);
await p.bringToFront().catch(() => {});

const inp = p.locator('[data-qa="file-uploader-input"]').first();
console.log('input count:', await inp.count());
await inp.setInputFiles('D:\\QA\\hay-pdf (3)\\docipdf-deploy.zip');
console.log('file set. waiting for upload...');
await p.waitForTimeout(20000);

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const k = body.indexOf('Source files');
console.log('=== SOURCE FILES SECTION ===');
console.log(body.slice(k >= 0 ? k : 0, (k >= 0 ? k : 0) + 500));

const btn = p.locator('[data-qa="deployment-settings-save-and-redeploy-button"]').first();
console.log('save btn count:', await btn.count(), 'enabled:', await btn.isEnabled().catch(() => '?'));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\98-uploaded.png', fullPage: true });
await browser.close();
