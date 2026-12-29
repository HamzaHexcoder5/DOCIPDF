import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const page = ctx.pages().find((p) => /hpanel\.hostinger\.com/.test(p.url())) || ctx.pages()[0];
page.setDefaultTimeout(90000);

const base = 'https://hpanel.hostinger.com/websites/curly-hotpink-hedgehog-00.hostingersite.com';

await page.goto(`${base}/deployments`, { waitUntil: 'domcontentloaded', timeout: 90000 });
await page.waitForTimeout(15000);

// Try clicking into the latest deployment
const row = page.locator('text=Completed').first();
if (await row.count()) await row.click({ timeout: 15000 }).catch(() => {});
await page.waitForTimeout(12000);

// Grab the log container's full text via DOM (pre/code or virtual list)
const logText = await page.evaluate(() => {
  const cands = [...document.querySelectorAll('pre, code, [class*="log"], [class*="Log"]')];
  let best = '';
  for (const c of cands) {
    const t = c.innerText || '';
    if (t.length > best.length) best = t;
  }
  return best;
});
console.log('LOG LENGTH:', logText.length);
const lines = logText.split('\n');
console.log('=== LAST 80 LOG LINES ===');
console.log(lines.slice(-80).join('\n'));

await page.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\23-build-logs.png', fullPage: true });
await browser.close();
