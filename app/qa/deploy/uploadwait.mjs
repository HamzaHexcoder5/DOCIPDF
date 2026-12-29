import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /deployments\/settings/.test(x.url()));
if (!p) { console.log('settings tab missing'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(120000);
await p.bringToFront().catch(() => {});

const btn = p.locator('[data-qa="deployment-settings-save-and-redeploy-button"]').first();

for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(3000);
  const enabled = await btn.isEnabled().catch(() => false);
  const body = await p.innerText('body').catch(() => '');
  const uploading = /Uploading files|Connecting to file browser/i.test(body);
  console.log(`t+${(i + 1) * 3}s uploading=${uploading} saveEnabled=${enabled}`);
  if (enabled && !uploading) break;
  if (/Failed to prepare service/i.test(body)) { console.log('FAILED AGAIN'); break; }
}

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const k = body.indexOf('Source files');
console.log('=== RESULT ===');
console.log(body.slice(k, k + 420));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\113-upload-wait.png', fullPage: true });
await browser.close();
