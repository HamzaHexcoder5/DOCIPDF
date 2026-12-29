import { createRequire } from 'module';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'en-IN' });
const page = await ctx.newPage();
await page.goto('https://www.hostinger.com/in/domain-name-search', { waitUntil: 'domcontentloaded', timeout: 70000 });
await page.waitForTimeout(5000);
console.log('frames:', page.frames().map(f => f.url()));
const n = await page.locator('input').count();
console.log('playwright input count:', n);
for (let i = 0; i < n; i++) {
  const el = page.locator('input').nth(i);
  const ph = await el.getAttribute('placeholder').catch(() => null);
  const vis = await el.isVisible().catch(() => false);
  console.log(i, 'ph=', JSON.stringify(ph), 'visible=', vis);
}
// look for any element containing the hero placeholder text
const found = await page.locator(':text("perfect domain")').count().catch(() => -1);
console.log('perfect-domain matches:', found);
const boxes = await page.locator('[contenteditable="true"], [role="textbox"], [role="searchbox"]').count().catch(() => -1);
console.log('editable/role textboxes:', boxes);
await browser.close();
