import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(60000);

async function check(url, name) {
  try {
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForTimeout(7000);
    const u = p.url();
    const t = await p.title();
    const b = (await p.innerText('body').catch(() => '')).replace(/\s+/g, ' ').slice(0, 220);
    console.log(`\n[${name}] url=${u}\n  title=${t}\n  body=${b}`);
  } catch (e) {
    console.log(`\n[${name}] ERR ${String(e).slice(0, 140)}`);
  }
}

await check('https://dash.cloudflare.com/', 'CLOUDFLARE');
await check('https://mail.google.com/', 'GMAIL');
await p.close();
await browser.close();
