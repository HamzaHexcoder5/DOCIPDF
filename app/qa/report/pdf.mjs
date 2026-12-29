import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');

const [htmlPath, pdfPath, shotPrefix] = process.argv.slice(2);
const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run', '--allow-file-access-from-files'] });
const page = await browser.newPage();
await page.setViewportSize({ width: 1200, height: 1600 });
const fileUrl = 'file:///' + htmlPath.replace(/\\/g, '/');
await page.goto(fileUrl, { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(1500);
await page.evaluate(async () => {
  await document.fonts.ready;
  const imgs = [...document.images];
  await Promise.all(imgs.map((i) => (i.complete ? Promise.resolve() : new Promise((r) => { i.onload = r; i.onerror = r; }))));
});
await page.waitForTimeout(600);

const info = await page.evaluate(() => {
  const pages = [...document.querySelectorAll('.page, .cover')];
  const overflowing = [];
  for (const p of pages) {
    if (p.scrollHeight > p.clientHeight + 2) overflowing.push({ cls: p.className, sh: p.scrollHeight, ch: p.clientHeight });
    for (const el of p.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.overflow !== 'visible' && cs.overflow !== 'hidden') continue;
      const pr = p.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      if (r.bottom > pr.bottom + 1 && el.offsetHeight > 0) overflowing.push({ tag: el.tagName, cls: String(el.className).slice(0, 60), over: Math.round(r.bottom - pr.bottom) });
    }
  }
  return { pages: pages.length, overflowing: overflowing.slice(0, 20), height: document.body.scrollHeight };
});
console.log(JSON.stringify(info));

if (shotPrefix) {
  const dir = 'D:/QA/hay-pdf (3)/qa/reports/preview';
  fs.mkdirSync(dir, { recursive: true });
  const els = await page.locator('.page, .cover').all();
  for (let i = 0; i < els.length; i++) {
    await els[i].screenshot({ path: path.join(dir, `${shotPrefix}-p${String(i + 1).padStart(2, '0')}.png`), timeout: 8000 }).catch((e) => console.log("preview skip", i + 1, e.message.slice(0, 60)));
  }
}

await page.emulateMedia({ media: 'print' });
await page.pdf({ path: pdfPath, format: 'A4', printBackground: true, preferCSSPageSize: true, margin: { top: 0, right: 0, bottom: 0, left: 0 } });
console.log('pdf', pdfPath, (fs.statSync(pdfPath).size / 1024 / 1024).toFixed(1) + 'MB');
await browser.close();