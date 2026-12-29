import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
let p = ctx.pages().find((x) => /deployments\/settings/.test(x.url())) || (await ctx.newPage());
p.setDefaultTimeout(120000);
await p.bringToFront().catch(() => {});

const all = [];
p.on('request', (r) => {
  const u = r.url();
  if (u.includes('hpanel.hostinger.com') || u.includes('hstgr')) {
    if (!/\.js|\.css|\.png|\.svg|\.woff|metrics|doubleclick|pinterest|facebook|google/i.test(u)) {
      all.push({ m: r.method(), u: u.replace(/\?.*/, '').slice(-95), t: Date.now() });
    }
  }
});
p.on('requestfailed', (r) => all.push({ FAILED: r.url().replace(/\?.*/, '').slice(-95), err: r.failure()?.errorText }));

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/node/deployments/settings', { waitUntil: 'domcontentloaded', timeout: 90000 });
await p.waitForTimeout(14000);
const t0 = Date.now();
all.push({ MARK: 'clicking upload new files' });
await p.getByText('Upload new files', { exact: true }).first().click({ timeout: 20000 }).catch(() => {});
await p.waitForTimeout(15000);

console.log(JSON.stringify(all.filter((x) => !x.t || x.t >= t0 - 1000).slice(0, 25), null, 1));
await browser.close();
