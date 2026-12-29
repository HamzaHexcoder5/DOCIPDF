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

const btn = p.locator('[data-qa="deployments-overview-redeploy-button"]').first();
console.log('count:', await btn.count(), 'enabled:', await btn.isEnabled().catch(() => '?'));
await btn.click({ timeout: 30000 }).catch((e) => console.log('click err', e.message.slice(0, 150)));
await p.waitForTimeout(8000);

console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== AFTER REDEPLOY CLICK ===');
console.log(body.slice(-1800));
console.log('file inputs:', await p.locator('input[type=file]').count());
const inputs = await p.$$eval('input, textarea', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ type: e.type, dqa: e.getAttribute('data-qa') || '', ph: e.placeholder || '', val: e.type === 'file' ? '(file)' : e.value })));
console.log('INPUTS:', JSON.stringify(inputs.slice(0, 15), null, 1));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\92-redeploy.png', fullPage: true });
await p.close();
await browser.close();
