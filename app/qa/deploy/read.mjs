import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const page = ctx.pages().find((p) => /hpanel\.hostinger\.com/.test(p.url())) || ctx.pages()[0];
page.setDefaultTimeout(90000);

await page.goto('https://hpanel.hostinger.com/domains', { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForTimeout(8000);

// Click the real "Domain search" item in the left rail (client-side nav, not a 404 route)
const link = page.locator('text=Domain search').first();
await link.click({ timeout: 20000 }).catch((e) => console.log('click failed:', e.message));
await page.waitForTimeout(10000);
console.log('URL:', page.url());
const body = (await page.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== BODY ===');
console.log(body.slice(0, 2500));
const inputs = await page.$$eval('input', (els) =>
  els.map((e) => ({ type: e.type, name: e.name, id: e.id, ph: e.placeholder, vis: !!(e.offsetWidth || e.offsetHeight) }))
);
console.log('INPUTS:', JSON.stringify(inputs));
await page.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\13-domain-search.png' });
await browser.close();
