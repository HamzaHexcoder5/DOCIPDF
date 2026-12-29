import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(60000);

const tests = [
  ['https://hostingersite.com/', 'Hostinger site BEHIND Cloudflare'],
  ['https://www.hostinger.com/', 'Hostinger corp site behind Cloudflare'],
  ['https://docipdf.com/', 'our site (raw Hostinger IP)'],
];

for (const [url, label] of tests) {
  try {
    const r = await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await p.waitForTimeout(5000);
    const title = await p.title();
    const body = (await p.innerText('body').catch(() => '')).replace(/\s+/g, ' ').slice(0, 180);
    console.log(`\n[${label}]\n  ${url}\n  status=${r?.status()} final=${p.url()}\n  title=${title}\n  body=${body}`);
  } catch (e) {
    console.log(`\n[${label}]\n  ${url}\n  ERR ${String(e).slice(0, 130)}`);
  }
}
await p.close();
await browser.close();
