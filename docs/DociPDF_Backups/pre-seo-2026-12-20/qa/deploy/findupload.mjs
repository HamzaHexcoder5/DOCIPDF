import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

await p.goto('https://hpanel.hostinger.com/websites', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/docipdf\.com/i.test(b) && b.length > 1200) break;
}
await p.waitForTimeout(6000);

const btns = await p.$$eval('button, a', (els) =>
  els.filter((e) => e.offsetWidth)
     .map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 45), dqa: e.getAttribute('data-qa') || '', href: e.getAttribute('href') || '' }))
     .filter((x) => /reupload|upload|import|deploy|manage|create/i.test(x.t + x.dqa))
);
console.log('BUTTONS:', JSON.stringify(btns, null, 1));
console.log('file inputs:', await p.locator('input[type=file]').count());
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\93-sites.png', fullPage: true });
await p.close();
await browser.close();
