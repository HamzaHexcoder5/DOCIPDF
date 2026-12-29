import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /add-domain/.test(x.url()));
if (!p) { console.log('wizard tab missing'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});

console.log('URL:', p.url());
const next = p.locator('[data-qa="onboarding-footer-primary-button"]').first();
console.log('next enabled:', await next.isEnabled().catch(() => '?'));
await next.click({ timeout: 25000 }).catch((e) => console.log('next err', e.message.slice(0, 200)));
await p.waitForTimeout(12000);

console.log('URL AFTER NEXT:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== BODY TAIL ===');
console.log(body.slice(-2500));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\65-verify-next.png', fullPage: true });
await browser.close();
