import { createRequire } from 'module';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');

const src = 'file:///D:/QA/Documents/HAY-PDF_TrustCheck_Evidence.html';
const out = 'D:/QA/Documents/HAY-PDF_TrustCheck_Evidence.pdf';

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const page = await browser.newPage();
await page.goto(src, { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(1000);
await page.pdf({
  path: out,
  format: 'A4',
  printBackground: true,
  displayHeaderFooter: true,
  headerTemplate: '<div></div>',
  footerTemplate: '<div style="width:100%;font-size:7px;color:#8a7a8c;padding:0 15mm;text-align:right;">HAY PDF · PDF Trust Check · Evidence of Working · page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
  margin: { top: '12mm', bottom: '14mm', left: '0mm', right: '0mm' },
});
await browser.close();
console.log('wrote', out);