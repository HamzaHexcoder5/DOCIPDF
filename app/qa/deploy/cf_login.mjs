import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(60000);

await p.goto('https://dash.cloudflare.com/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
await p.waitForTimeout(6000);
console.log('URL:', p.url(), '| title:', await p.title());

// List buttons
const btns = await p.$$eval('button, a', (els) =>
  els
    .filter((e) => e.offsetWidth)
    .map((e) => ({ tag: e.tagName, t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), href: e.getAttribute('href') || '' }))
    .filter((x) => x.t)
);
console.log('BUTTONS:', JSON.stringify(btns.slice(0, 25)));

// Check Google account in this profile
const g = await ctx.newPage();
try {
  await g.goto('https://accounts.google.com/ListAccounts?gpsia=1&source=ChromiumBrowser&json=standard', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await g.waitForTimeout(3000);
  const body = (await g.innerText('body').catch(() => '')).slice(0, 300);
  console.log('GOOGLE SESSION:', body.replace(/\s+/g, ' '));
} catch (e) {
  console.log('GOOGLE SESSION ERR:', String(e).slice(0, 120));
}
await g.close();

await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\84-cf-login.png', fullPage: true });
await p.close();
await browser.close();
