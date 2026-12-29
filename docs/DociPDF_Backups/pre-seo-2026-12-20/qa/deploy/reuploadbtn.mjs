import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
let p = await ctx.newPage();
p.setDefaultTimeout(120000);

await p.goto('https://hpanel.hostinger.com/websites', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/docipdf\.com/i.test(b) && /Reupload|Manage site/i.test(b)) break;
}
await p.waitForTimeout(6000);

const btns = await p.$$eval('button', (els) =>
  els.filter((e) => e.offsetWidth)
     .map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), dqa: e.getAttribute('data-qa') || '', title: e.getAttribute('title') || '', aria: e.getAttribute('aria-label') || '' }))
     .filter((x) => x.t || x.dqa || x.title || x.aria)
);
console.log('BUTTONS:', JSON.stringify(btns, null, 1));
console.log('file inputs:', await p.locator('input[type=file]').count());
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\104-websites.png', fullPage: true });
await p.close();
await browser.close();
