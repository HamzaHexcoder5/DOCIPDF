import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /add-domain/.test(x.url())) || ctx.pages()[0];
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});

const cont = p.getByRole('button', { name: /^Continue$/i }).first();
if (await cont.count()) {
  await cont.click({ force: true, timeout: 20000 }).catch((e) => console.log('cont err', e.message.slice(0, 100)));
  await p.waitForTimeout(12000);
}
console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== BODY TAIL ===');
console.log(body.slice(-2200));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\71-continued.png', fullPage: true });
await browser.close();
