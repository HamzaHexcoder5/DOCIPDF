import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /add-domain/.test(x.url()));
if (!p) { console.log('wizard gone'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});

// Click precisely on the "Owned" chip area of the suggestion row
const owned = p.locator('text=Owned').first();
console.log('owned count:', await owned.count(), 'visible:', await owned.isVisible().catch(() => false));
const box = await owned.boundingBox().catch(() => null);
console.log('owned box:', JSON.stringify(box));

if (box) {
  // Click a bit to the left of the chip, inside the row
  await p.mouse.click(box.x - 200, box.y + box.height / 2);
  await p.waitForTimeout(4000);
} else {
  await owned.click({ force: true, timeout: 20000 }).catch((e) => console.log('err', e.message.slice(0, 120)));
  await p.waitForTimeout(4000);
}

const next = p.locator('[data-qa="onboarding-footer-primary-button"]').first();
console.log('next enabled now:', await next.isEnabled().catch(() => '?'));
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('BODY:', body.slice(-900));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\70-row-clicked.png', fullPage: true });
await browser.close();
