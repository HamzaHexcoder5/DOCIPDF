import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /docipdf\.com\/environment-variables/.test(x.url()));
if (!p) { console.log('tab gone'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});

const apply = p.getByRole('button', { name: /Apply changes/i }).first();
console.log('apply count:', await apply.count());
await apply.click({ timeout: 25000 }).catch((e) => console.log('apply err', e.message.slice(0, 150)));
await p.waitForTimeout(10000);

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== AFTER APPLY ===');
console.log(body.slice(-1400));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\79-applied.png', fullPage: true });
await browser.close();
