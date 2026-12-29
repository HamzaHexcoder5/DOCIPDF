import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

const base = 'https://hpanel.hostinger.com/websites/curly-hotpink-hedgehog-00.hostingersite.com';
await p.goto(`${base}/domains`, { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 45; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/Domains/i.test(b) && /Connect|Add domain|Domain/i.test(b) && b.length > 1200) break;
}
await p.waitForTimeout(6000);
console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const i = body.indexOf('Analytics');
console.log('=== WEBSITE DOMAINS TAB ===');
console.log(body.slice(Math.max(0, i - 200), i + 2500));
const btns = await p.$$eval('button, a', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), dqa: e.getAttribute('data-qa') || '' })).filter((x) => x.t));
console.log('BUTTONS:', JSON.stringify(btns.slice(0, 40)));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\50-site-domains.png', fullPage: true });
await p.close();
await browser.close();
