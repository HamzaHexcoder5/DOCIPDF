import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const page = ctx.pages().find((p) => /hpanel\.hostinger\.com/.test(p.url())) || ctx.pages()[0];
page.setDefaultTimeout(90000);

// 1) Go to domain checker for docipdf.com and click "Set up"
await page.goto('https://hpanel.hostinger.com/domains/domain-checker?domain=docipdf.com', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 30; i++) {
  await page.waitForTimeout(2000);
  const b = await page.innerText('body').catch(() => '');
  if (/You already own docipdf\.com/i.test(b)) break;
}
const body = (await page.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const idx = body.indexOf('Taken');
console.log('=== DOMAIN STATUS ===');
console.log(body.slice(Math.max(0, idx - 100), idx + 400));

const setUp = page.getByRole('button', { name: /Set up/i }).first();
console.log('setUp btn count:', await setUp.count());
if (await setUp.count()) {
  await setUp.click({ timeout: 20000 }).catch((e) => console.log('click err', e.message));
  await page.waitForTimeout(12000);
  console.log('AFTER SETUP CLICK URL:', page.url());
  const b2 = (await page.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
  console.log('=== AFTER SETUP ===');
  console.log(b2.slice(0, 4000));
  const inputs = await page.$$eval('input, select, textarea', (els) =>
    els.map((e) => ({ tag: e.tagName, type: e.type || '', name: e.name || '', id: e.id || '', ph: e.placeholder || '', vis: !!(e.offsetWidth || e.offsetHeight) }))
  );
  console.log('FIELDS:', JSON.stringify(inputs));
  await page.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\17-domain-setup.png', fullPage: true });
}
await browser.close();
