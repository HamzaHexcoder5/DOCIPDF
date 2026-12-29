import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/node/deployments', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/Deployment|Upload|Redeploy/i.test(b) && b.length > 1200) break;
}
await p.waitForTimeout(6000);
console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const k = body.indexOf('Deployments');
console.log('=== PAGE ===');
console.log(body.slice(k >= 0 ? k : 0, (k >= 0 ? k : 0) + 1400));

const btns = await p.$$eval('button, a', (els) =>
  els.filter((e) => e.offsetWidth)
     .map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), dqa: e.getAttribute('data-qa') || '' }))
     .filter((x) => x.t && /deploy|upload|redeploy|new|import|file/i.test(x.t + x.dqa))
);
console.log('ACTION BUTTONS:', JSON.stringify(btns, null, 1));
console.log('file inputs:', await p.locator('input[type=file]').count());
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\91-deployments.png', fullPage: true });
await p.close();
await browser.close();
