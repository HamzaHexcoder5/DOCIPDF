import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/cdn', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/CDN/i.test(b) && b.length > 1000) break;
}
await p.waitForTimeout(8000);
console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const i = body.indexOf('CDN');
console.log('=== CDN PAGE ===');
console.log(body.slice(i, i + 2500));
const btns = await p.$$eval('button, [role="switch"]', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), dqa: e.getAttribute('data-qa') || '', role: e.getAttribute('role') || '', checked: e.getAttribute('aria-checked') || '' })).filter((x) => x.t || x.role));
console.log('CONTROLS:', JSON.stringify(btns.slice(-25)));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\83-cdn.png', fullPage: true });
await p.close();
await browser.close();
