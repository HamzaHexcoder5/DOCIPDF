import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
let p = ctx.pages().find((x) => /\/websites$/.test(x.url())) || (await ctx.newPage());
p.setDefaultTimeout(120000);
await p.bringToFront().catch(() => {});

for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/docipdf\.com/i.test(b) && /Manage site/i.test(b)) break;
}
await p.waitForTimeout(5000);

// Find the site card and hover it
const card = p.locator('text=docipdf.com').first();
const box = await card.boundingBox().catch(() => null);
console.log('card box:', JSON.stringify(box));
if (box) {
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await p.waitForTimeout(4000);
}

// Try clicking with force after hover
const re = p.locator('[data-qa="websites-list-plan-website-reupload"]').first();
console.log('count:', await re.count(), 'visible:', await re.isVisible().catch(() => '?'), 'enabled:', await re.isEnabled().catch(() => '?'));
const rbox = await re.boundingBox().catch(() => null);
console.log('reupload box:', JSON.stringify(rbox));
if (rbox) {
  await p.mouse.click(rbox.x + rbox.width / 2, rbox.y + rbox.height / 2);
  await p.waitForTimeout(8000);
  console.log('URL after:', p.url());
  const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
  console.log('TAIL:', body.slice(-1200));
  console.log('file inputs:', await p.locator('input[type=file]').count());
} else {
  console.log('reupload not hittable');
}
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\106-reupload2.png', fullPage: true });
await p.close();
await browser.close();
