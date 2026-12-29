import { createRequire } from 'module';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'en-IN' });
const page = await ctx.newPage();
await page.goto('https://www.hostinger.com/in/web-hosting', { waitUntil: 'domcontentloaded', timeout: 70000 });
await page.waitForTimeout(5000);
const els = await page.$$eval('a,button', (list) =>
  list.filter((e) => /choose plan/i.test(e.innerText || '')).map((e) => ({ tag: e.tagName, href: e.getAttribute('href'), cls: (e.className || '').toString().slice(0, 60) })));
console.log(JSON.stringify(els, null, 0));
await browser.close();
