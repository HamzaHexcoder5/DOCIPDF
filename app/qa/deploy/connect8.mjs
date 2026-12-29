import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];

// Close stale/unrelated tabs
for (const pg of ctx.pages()) {
  if (/thegoldenreindeer|auth\.hostinger\.com|add-domain/.test(pg.url())) await pg.close().catch(() => {});
}

const p = await ctx.newPage();
p.setDefaultTimeout(90000);
const base = 'https://hpanel.hostinger.com/websites/curly-hotpink-hedgehog-00.hostingersite.com';

await p.goto(`${base}/domains`, { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 45; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/Connect domain/i.test(b) && b.length > 900) break;
}
if (/auth\.hostinger\.com/.test(p.url())) { console.log('SESSION LOST'); await browser.close(); process.exit(0); }
console.log('1. on domains tab:', p.url());

await p.getByRole('button', { name: /^Connect domain$/i }).first().click({ timeout: 25000 });
await p.waitForTimeout(8000);
console.log('2. wizard:', p.url());

const input = p.locator('[data-qa="onboarding-domain-search-input"]').first();
await input.waitFor({ timeout: 30000 });
await input.click();
await input.type('docipdf.com', { delay: 60 });
await p.waitForTimeout(6000);

const body1 = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('3. after typing:', body1.slice(body1.indexOf('docipdf.com'), body1.indexOf('docipdf.com') + 120).replace(/\n/g, ' | '));

const next1 = p.locator('[data-qa="onboarding-footer-primary-button"]').first();
console.log('   next1 enabled:', await next1.isEnabled().catch(() => '?'));
await next1.click({ force: true, timeout: 25000 }).catch((e) => console.log('   next1 err:', e.message.slice(0, 120)));
await p.waitForTimeout(10000);

const body2 = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('4. step:', body2.includes('TXT record') ? 'TXT verification' : body2.slice(-300).replace(/\n/g, ' | '));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\67-wizard-step.png', fullPage: true });

// Now click Next again (TXT is live)
const next2 = p.locator('[data-qa="onboarding-footer-primary-button"]').first();
await next2.click({ force: true, timeout: 25000 }).catch((e) => console.log('   next2 err:', e.message.slice(0, 120)));
await p.waitForTimeout(15000);

console.log('5. URL:', p.url());
const body3 = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== AFTER VERIFY ===');
console.log(body3.slice(-2000));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\68-verify-result.png', fullPage: true });
await browser.close();
