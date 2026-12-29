import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

const results = [];
for (const url of [
  'https://docipdf.com/',
  'https://docipdf.com/api/pricing',
  'https://docipdf.com/api/health',
  'https://docipdf.com/api/integrations/status',
  'https://docipdf.com/robots.txt',
  'https://docipdf.com/sitemap.xml',
  'https://www.docipdf.com/',
]) {
  try {
    const r = await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForTimeout(2500);
    const txt = (await p.innerText('body').catch(() => '')).replace(/\s+/g, ' ').slice(0, 220);
    results.push({ url, status: r?.status(), final: p.url(), title: await p.title(), sample: txt });
  } catch (e) {
    results.push({ url, error: String(e).slice(0, 160) });
  }
}
console.log(JSON.stringify(results, null, 1));
await p.close();
await browser.close();
