import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(45000);

// 1. Is a Google account logged in on this profile?
try {
  await p.goto('https://accounts.google.com/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await p.waitForTimeout(4000);
  const u = p.url();
  const b = (await p.innerText('body').catch(() => '')).replace(/\s+/g, ' ').slice(0, 300);
  console.log('GOOGLE URL:', u);
  console.log('GOOGLE BODY:', b);
} catch (e) {
  console.log('GOOGLE ERR:', String(e).slice(0, 150));
}

// 2. Cloudflare login page via Google button presence
try {
  await p.goto('https://dash.cloudflare.com/login', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await p.waitForTimeout(5000);
  const btns = await p.$$eval('button, a', (els) =>
    els.filter((e) => e.offsetWidth).map((e) => (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30)).filter(Boolean)
  );
  console.log('CF BUTTONS:', JSON.stringify(btns.slice(0, 20)));
} catch (e) {
  console.log('CF ERR:', String(e).slice(0, 150));
}
await p.close();
await browser.close();
