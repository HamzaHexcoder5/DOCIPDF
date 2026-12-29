import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /add-domain/.test(x.url()));
if (!p) { console.log('wizard tab missing'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});

const input = p.locator('[data-qa="onboarding-domain-search-input"]').first();
await input.click({ timeout: 20000 });
await input.type('docipdf.com', { delay: 70 });
await p.waitForTimeout(6000);

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== AFTER TYPING ===');
console.log(body.slice(-2000));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\55-typed-domain.png', fullPage: true });

// Options / suggestions
const opts = await p.$$eval('[role="option"], li[class*="option"], [class*="suggestion"]', (els) => els.filter((e) => e.offsetWidth).map((e) => (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 60)));
console.log('OPTIONS:', JSON.stringify(opts.slice(0, 20)));
await browser.close();
