import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/node/deployments', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/docipdf-deploy\.zip/i.test(b)) break;
}
await p.waitForTimeout(5000);

const btns = await p.$$eval('button, a, [role="button"]', (els) =>
  els.filter((e) => e.offsetWidth)
     .map((e) => ({ tag: e.tagName, t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 50), dqa: e.getAttribute('data-qa') || '' }))
     .filter((x) => x.t)
);
console.log('ALL BUTTONS:', JSON.stringify(btns, null, 1));
console.log('file inputs:', await p.locator('input[type=file]').count());
await p.close();
await browser.close();
