import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/Redeploy|Last deployment/i.test(b) && b.length > 1200) break;
}
await p.waitForTimeout(4000);
console.log('URL:', p.url());

const btns = await p.$$eval('button, a', (els) =>
  els.filter((e) => e.offsetWidth)
     .map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), dqa: e.getAttribute('data-qa') || '', href: e.getAttribute('href') || '' }))
     .filter((x) => x.t)
);
console.log('BUTTONS:', JSON.stringify(btns.slice(0, 40), null, 1));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\90-dash.png', fullPage: true });
await p.close();
await browser.close();
