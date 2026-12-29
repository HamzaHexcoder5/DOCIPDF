import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
let p = ctx.pages().find((x) => /deployments\/settings/.test(x.url())) || (await ctx.newPage());
p.setDefaultTimeout(120000);
await p.bringToFront().catch(() => {});

const reqs = [];
p.on('request', (r) => {
  const u = r.url();
  if (/upload|prepare|deploy|s3|storage|presign|multipart/i.test(u)) reqs.push({ m: r.method(), u: u.slice(0, 150) });
});
const fails = [];
p.on('requestfailed', (r) => fails.push({ u: r.url().slice(0, 150), err: r.failure()?.errorText }));
p.on('response', (r) => {
  const u = r.url();
  if (/upload|prepare|presign|multipart/i.test(u)) fails.push({ status: r.status(), u: u.slice(0, 150) });
});

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/node/deployments/settings', { waitUntil: 'domcontentloaded', timeout: 90000 });
await p.waitForTimeout(15000);
await p.getByText('Upload new files', { exact: true }).first().click({ timeout: 20000 }).catch(() => {});
await p.waitForTimeout(20000);

console.log('REQUESTS:', JSON.stringify(reqs.slice(0, 15), null, 1));
console.log('FAILS/RESPONSES:', JSON.stringify(fails.slice(0, 15), null, 1));
await browser.close();
