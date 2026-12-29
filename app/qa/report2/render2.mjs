import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');

const [htmlPath, pdfPath, prefix] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--allow-file-access-from-files'] });
const page = await browser.newPage();
await page.setViewportSize({ width: 1200, height: 1600 });
await page.goto('file:///' + htmlPath.replace(/\\/g, '/'), { waitUntil: 'load', timeout: 60000 });
await page.waitForFunction('window.__paginated === true', null, { timeout: 60000 }).catch((e) => console.log('paginate timeout', e.message));
await page.waitForTimeout(1200);
await page.evaluate(async () => { await document.fonts.ready; });

const info = await page.evaluate(() => {
  const pages = [...document.querySelectorAll('.page')];
  const bad = [];
  for (const p of pages) {
    const bd = p.querySelector('.bd');
    if (bd.scrollHeight > bd.clientHeight + 2) bad.push({ page: pages.indexOf(p) + 1, over: bd.scrollHeight - bd.clientHeight });
  }
  return { pages: pages.length, bad, h: document.body.scrollHeight };
});
console.log(JSON.stringify(info));

const dir = 'D:/QA/hay-pdf (3)/qa/reports2/preview';
fs.mkdirSync(dir, { recursive: true });
if (prefix) {
  const els = await page.locator('.cover, .page').all();
  for (let i = 0; i < els.length; i++) {
    await els[i].screenshot({ path: path.join(dir, `${prefix}-p${String(i + 1).padStart(2, '0')}.png`), timeout: 12000 }).catch((e) => console.log('skip', i + 1));
  }
}
await page.emulateMedia({ media: 'print' });
await page.pdf({ path: pdfPath, format: 'A4', printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
console.log('pdf', pdfPath, (fs.statSync(pdfPath).size / 1048576).toFixed(1) + 'MB');
await browser.close();