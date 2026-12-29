import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = browser.contexts()[0];
const page = await ctx.newPage();
await page.setViewportSize({ width: 375, height: 667 });
await page.goto('https://hay-pdf.ai.studio/', { waitUntil: 'load' });
await page.waitForTimeout(1500);
console.log(await page.evaluate(() => ({ w: innerWidth, sw: document.documentElement.scrollWidth, ua: navigator.userAgent })));
await page.screenshot({ path: 'D:/QA/hay-pdf (3)/qa/artifacts/screenshots/viewport-375-test.png' });
await page.close();
process.exit(0);