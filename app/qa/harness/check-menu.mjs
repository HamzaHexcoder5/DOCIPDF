import { createRequire } from 'module';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const b = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:3100/?page=home', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1500);
await p.evaluate(() => {
  const btn = document.querySelector('header button[aria-label*="navigation" i]');
  if (btn) btn.click();
});
await p.waitForTimeout(800);
const t = await p.evaluate(() => document.body.innerText);
console.log('menu has Language:', /Language/i.test(t), '| has English:', /English/i.test(t), '| scrollW:', await p.evaluate(() => document.documentElement.scrollWidth));
await p.screenshot({ path: 'D:/QA/hay-pdf (3)/qa/fix-verify/ui-result/menu-390.png' });
await b.close();
process.exit(0);
