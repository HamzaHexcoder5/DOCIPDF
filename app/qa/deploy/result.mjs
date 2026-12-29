import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
console.log('pages:', ctx.pages().length);
for (const pg of ctx.pages()) console.log('  -', pg.url().slice(0, 160));

let p = ctx.pages().find((x) => /domain-registration|domain-checker|domains|cart|checkout/i.test(x.url())) || ctx.pages()[0];
p.setDefaultTimeout(90000);
await p.waitForTimeout(12000);

console.log('\nURL:', p.url());
console.log('TITLE:', await p.title());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== BODY ===');
console.log(body.slice(0, 4000));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\38-registration-result.png', fullPage: true });
await browser.close();
