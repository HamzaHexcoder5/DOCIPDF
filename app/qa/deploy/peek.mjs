import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

await p.goto('https://hpanel.hostinger.com/domain-registration/?domains=docipdf.com', { waitUntil: 'domcontentloaded', timeout: 90000 });
await p.waitForTimeout(20000);
console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== BODY ===');
console.log(body.slice(0, 3000));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\32-reg-state.png', fullPage: true });
await browser.close();
