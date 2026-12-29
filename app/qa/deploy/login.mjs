import { chromium } from 'playwright';

const EMAIL = 'REDACTED_LOGIN_EMAIL';
const PASS = 'REDACTED_LOGIN_PASSWORD';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];

// close unrelated tab
for (const pg of ctx.pages()) {
  if (/thegoldenreindeer/.test(pg.url())) await pg.close().catch(() => {});
}

let p = ctx.pages().find((x) => /auth\.hostinger\.com/.test(x.url())) || (await ctx.newPage());
p.setDefaultTimeout(60000);

// Wait out Cloudflare
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2000);
  const t = await p.title();
  const b = await p.innerText('body').catch(() => '');
  if (!/just a moment|security verification/i.test(`${t} ${b}`)) break;
}
console.log('after CF:', p.url(), '|', await p.title());

// Is a login form present?
const hasEmail = await p.locator('#email-input').count();
console.log('email input count:', hasEmail);

if (hasEmail > 0) {
  await p.locator('#email-input').click();
  await p.locator('#email-input').press('Control+A');
  await p.locator('#email-input').press('Delete');
  await p.locator('#email-input').type(EMAIL, { delay: 50 });
  await p.locator('#password-input').click();
  await p.locator('#password-input').press('Control+A');
  await p.locator('#password-input').press('Delete');
  await p.locator('#password-input').type(PASS, { delay: 60 });
  await p.waitForTimeout(500);
  console.log('pw len:', (await p.locator('#password-input').inputValue()).length);
  await p.locator('button', { hasText: /^Log in$/ }).first().click();

  for (let i = 0; i < 40; i++) {
    await p.waitForTimeout(2500);
    const u = p.url();
    const b = await p.innerText('body').catch(() => '');
    if (/hpanel\.hostinger\.com/.test(u)) { console.log(`logged in after ${i * 2.5}s`); break; }
    if (/incorrect/i.test(b)) { console.log('CREDENTIALS REJECTED'); break; }
    if (i % 6 === 0) console.log(`[${i}] ${u.slice(0, 80)}`);
  }
}

await p.waitForTimeout(6000);
console.log('FINAL URL:', p.url());
console.log('TITLE:', await p.title());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('BODY:', body.slice(0, 900));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\53-login.png', fullPage: true });
await browser.close();
