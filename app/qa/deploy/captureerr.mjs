import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
let p = ctx.pages().find((x) => /deployments\/settings/.test(x.url()));
if (!p) { p = await ctx.newPage(); }
p.setDefaultTimeout(120000);
await p.bringToFront().catch(() => {});

// Capture the failing network call
const calls = [];
p.on('response', async (r) => {
  const u = r.url();
  if (/deploy|upload|prepare|service/i.test(u) && r.status() >= 400) {
    let body = '';
    try { body = (await r.text()).slice(0, 400); } catch {}
    calls.push({ status: r.status(), url: u.slice(0, 130), body });
  }
});

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/node/deployments/settings', { waitUntil: 'domcontentloaded', timeout: 90000 });
await p.waitForTimeout(15000);
await p.getByText('Upload new files', { exact: true }).first().click({ timeout: 20000 }).catch(() => {});
await p.waitForTimeout(15000);

console.log('FAILED CALLS:', JSON.stringify(calls.slice(0, 8), null, 1));
await browser.close();
