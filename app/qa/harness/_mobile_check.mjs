import { chromium } from 'playwright';

const BASE = 'http://localhost:4614';
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 412, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
await page.goto(BASE + '/pricing', { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(2500);

// slow scroll so in-view animations actually trigger
await page.evaluate(async () => {
  const h = document.body.scrollHeight;
  for (let y = 0; y < h; y += 250) {
    window.scrollTo(0, y);
    await new Promise((r) => setTimeout(r, 150));
  }
  await new Promise((r) => setTimeout(r, 600));
  window.scrollTo(0, 0);
  await new Promise((r) => setTimeout(r, 600));
});

const info = await page.evaluate(() => {
  const text = document.body.innerText;
  const cards = Array.from(document.querySelectorAll('h3')).map((h) => (h.textContent || '').trim().slice(0, 40));
  const hidden = [];
  for (const el of document.querySelectorAll('section, div')) {
    const cs = getComputedStyle(el);
    if (cs.opacity === '0' && (el.innerText || '').trim().length > 50) hidden.push(el.innerText.trim().slice(0, 60).replace(/\n/g, ' '));
  }
  return {
    hasFreeStarter: text.includes('Free Starter'),
    hasPayg: text.includes('₹9.90'),
    hasMonthly: text.includes('Monthly'),
    hasAnnual: text.includes('Annual'),
    h3s: cards.slice(0, 20),
    hiddenWithText: hidden.length,
    hiddenSample: hidden.slice(0, 5),
    height: document.body.scrollHeight,
  };
});
console.log(JSON.stringify(info, null, 1));
await page.screenshot({ path: 'D:/QA/hay-pdf (3)/qa/artifacts/shot-pricing-mobile-scrolled.png', fullPage: true });
await browser.close();
