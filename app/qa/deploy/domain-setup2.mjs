import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const page = ctx.pages().find((p) => /hpanel\.hostinger\.com/.test(p.url())) || ctx.pages()[0];
page.setDefaultTimeout(90000);

// Open a fresh tab for the domain checker so we never disturb the persistent tab.
const p = await ctx.newPage();
await p.goto('https://hpanel.hostinger.com/domains/domain-checker?domain=docipdf.com', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2000);
  const b = await p.innerText('body').catch(() => '');
  if (/you already own docipdf\.com/i.test(b)) break;
}
await p.waitForTimeout(3000);

const setUp = p.locator('button', { hasText: /^Set up$/i }).first();
console.log('setUp count:', await setUp.count());
const [popup] = await Promise.all([
  ctx.waitForEvent('page', { timeout: 15000 }).catch(() => null),
  setUp.click({ timeout: 20000 }).catch((e) => console.log('click err', e.message)),
]);
await p.waitForTimeout(12000);
console.log('POPUP:', popup ? popup.url() : 'none');
console.log('PAGE URL:', p.url());
let body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== AFTER SETUP (main page) ===');
console.log(body.slice(0, 3000));
if (popup) {
  await popup.waitForTimeout(8000);
  body = (await popup.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
  console.log('=== POPUP BODY ===');
  console.log(body.slice(0, 3000));
  await popup.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\25-domain-popup.png', fullPage: true });
}
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\25-domain-setup-after.png', fullPage: true });
await p.close();
await browser.close();
