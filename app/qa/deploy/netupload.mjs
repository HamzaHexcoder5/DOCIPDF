import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
let p = ctx.pages().find((x) => /deployments\/settings/.test(x.url())) || (await ctx.newPage());
p.setDefaultTimeout(120000);
await p.bringToFront().catch(() => {});

const net = [];
p.on('response', async (r) => {
  const u = r.url();
  const ct = r.headers()['content-type'] || '';
  if (r.status() >= 400 || /node|deploy|upload|service/i.test(u)) {
    let body = '';
    try { if (ct.includes('json') || ct.includes('text')) body = (await r.text()).slice(0, 300); } catch {}
    net.push({ s: r.status(), m: r.request().method(), u: u.slice(0, 120), body });
  }
});

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/node/deployments/settings', { waitUntil: 'domcontentloaded', timeout: 90000 });
await p.waitForTimeout(15000);
await p.getByText('Upload new files', { exact: true }).first().click({ timeout: 20000 }).catch(() => {});
await p.waitForTimeout(10000);

const body1 = await p.innerText('body').catch(() => '');
console.log('before upload ready:', /Drag & drop or upload supported files/i.test(body1), '| failed:', /Failed to prepare service/i.test(body1));

const inp = p.locator('[data-qa="file-uploader-input"]');
if (await inp.count()) {
  await inp.first().setInputFiles('D:\\QA\\hay-pdf (3)\\docipdf-deploy.zip', { timeout: 120000 });
  console.log('setInputFiles done');
  await p.waitForTimeout(25000);
  const body2 = await p.innerText('body').catch(() => '');
  console.log('after upload failed:', /Failed to prepare service/i.test(body2));
  console.log('NET:', JSON.stringify(net.slice(-14), null, 1));
} else {
  console.log('no input');
}
await browser.close();
