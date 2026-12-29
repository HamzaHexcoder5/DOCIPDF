import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /add-domain/.test(x.url()));
if (!p) { console.log('wizard tab missing'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});

// Dismiss any blocking banner
for (const label of [/Reload page/i, /Close/i, /Dismiss/i]) {
  const b = p.getByRole('button', { name: label }).first();
  if (await b.count()) {
    const vis = await b.isVisible().catch(() => false);
    if (vis) { await b.click({ force: true, timeout: 10000 }).catch(() => {}); await p.waitForTimeout(3000); }
  }
}
await p.waitForTimeout(2000);

const next = p.locator('[data-qa="onboarding-footer-primary-button"]').first();
await next.scrollIntoViewIfNeeded().catch(() => {});
console.log('next enabled:', await next.isEnabled().catch(() => '?'));
await next.click({ force: true, timeout: 25000 }).catch((e) => console.log('next err:', e.message.slice(0, 150)));
await p.waitForTimeout(15000);

console.log('URL AFTER NEXT:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== BODY TAIL ===');
console.log(body.slice(-2600));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\66-after-next.png', fullPage: true });
await browser.close();
