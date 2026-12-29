import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(120000);

const net = [];
p.on('requestfailed', (r) => {
  const u = r.url();
  if (!/pinterest|facebook|doubleclick|amplitude|google|metrics|braze|cloudflareinsights|\.png|\.svg|\.woff|\.css/i.test(u)) net.push({ FAILED: u.slice(0, 140), err: r.failure()?.errorText });
});
p.on('request', (r) => {
  const u = r.url();
  if (/srv2102|hstgr|files|upload|presign|multipart|storage|6443/i.test(u)) net.push({ REQ: r.method() + ' ' + u.slice(0, 140) });
});

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/node/deployments/settings', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  if (/Source files/i.test(await p.innerText('body').catch(() => ''))) break;
}
await p.waitForTimeout(4000);
await p.getByText('Upload new files', { exact: true }).first().click({ timeout: 25000 });
const inp = p.locator('[data-qa="file-uploader-input"]');
await inp.waitFor({ state: 'attached', timeout: 60000 });
await inp.first().setInputFiles('D:\\QA\\hay-pdf (3)\\docipdf-deploy.zip');
console.log('set, waiting 40s...');
await p.waitForTimeout(40000);

console.log(JSON.stringify(net.slice(0, 30), null, 1));
const body = await p.innerText('body').catch(() => '');
console.log('failed in UI:', /Failed to prepare service/i.test(body));
await browser.close();
