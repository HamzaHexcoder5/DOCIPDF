import { createRequire } from 'module';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'en-IN' });
const page = await ctx.newPage();
const urls = [
  'https://www.hostinger.com/in/domains?query=haypdf.com',
  'https://www.hostinger.com/in/domain-name-search?domain=haypdf.com',
  'https://www.hostinger.com/in/domains',
];
for (const u of urls) {
  try {
    await page.goto(u, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(5000);
    const txt = (await page.evaluate(() => document.body.innerText || ''));
    const has = /haypdf/i.test(txt);
    console.log(u, '=> haypdf?', has, '| len', txt.length);
  } catch (e) { console.log(u, 'ERR', e.message); }
}
await browser.close();
