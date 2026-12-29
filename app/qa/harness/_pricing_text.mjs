import { chromium } from 'playwright';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto('http://localhost:4614/pricing', { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(3000);

const text = await page.evaluate(() => document.body.innerText);
const checks = ['500 credits', '600 credits', '100 credits', '365 days', 'Save ₹', 'instead of ₹'];
for (const c of checks) {
  console.log(c, '->', text.split(c).length - 1);
}
console.log('\n--- lines mentioning credits over ---');
text.split('\n').filter((l) => /credits over/.test(l)).forEach((l) => console.log(' *', l.trim()));
console.log('\n--- lines mentioning Save ---');
text.split('\n').filter((l) => /Save|instead of/.test(l)).slice(0, 8).forEach((l) => console.log(' *', l.trim().slice(0, 160)));
console.log('\n--- annual card block ---');
const annual = await page.evaluate(() => {
  const h = Array.from(document.querySelectorAll('h3')).find((x) => /Business/.test(x.textContent || ''));
  return h ? (h.closest('div')?.parentElement?.innerText || '').slice(0, 700) : 'not found';
});
console.log(annual);
await browser.close();
