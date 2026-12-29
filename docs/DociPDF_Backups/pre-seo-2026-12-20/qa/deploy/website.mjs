import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const page = ctx.pages().find((p) => /hpanel\.hostinger\.com/.test(p.url())) || ctx.pages()[0];
page.setDefaultTimeout(90000);

// Click the Manage site button for our web app
const btn = page.locator('[data-qa="websites-list-plan-website-manage-site"]').first();
console.log('manage btn count:', await btn.count());
await btn.scrollIntoViewIfNeeded().catch(() => {});
await btn.click({ force: true, timeout: 20000 }).catch((e) => console.log('click err', e.message));
await page.waitForTimeout(15000);
console.log('URL:', page.url());
console.log('TITLE:', await page.title());
const body = (await page.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== BODY ===');
console.log(body.slice(0, 5000));
await page.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\16-manage-site.png', fullPage: true });
await browser.close();
