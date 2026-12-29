import { chromium } from 'playwright';

const EMAIL = 'REDACTED_LOGIN_EMAIL';
const PASS = 'REDACTED_LOGIN_PASSWORD';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
let page = ctx.pages().find((p) => /auth\.hostinger\.com/.test(p.url())) || ctx.pages()[0];
page.setDefaultTimeout(60000);

const email = page.locator('#email-input');
const pass = page.locator('#password-input');
await email.click();
await email.press('Control+A');
await email.press('Delete');
await email.type(EMAIL, { delay: 45 });
await pass.click();
await pass.press('Control+A');
await pass.press('Delete');
await pass.type(PASS, { delay: 60 });
await page.waitForTimeout(600);

const shown = await pass.inputValue();
console.log('password length typed:', shown.length, '| matches expected:', shown === PASS);

await page.locator('button', { hasText: /^Log in$/ }).first().click();
await page.waitForTimeout(9000);

console.log('URL:', page.url());
const body = (await page.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('BODY:', body.slice(0, 1200));
await page.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\07-login-retry.png' });
await browser.close();
