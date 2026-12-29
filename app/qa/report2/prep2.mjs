import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const A = 'D:/QA/hay-pdf (3)/qa/artifacts2';
const OLD = 'D:/QA/hay-pdf (3)/qa/artifacts';
const OUT = A + '/img';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const crop = async (src, out, x, y, w, h) => {
  const b64 = fs.readFileSync(src).toString('base64');
  const res = await page.evaluate(async ({ b64, x, y, w, h }) => {
    const im = new Image();
    await new Promise((r) => { im.onload = r; im.src = 'data:image/png;base64,' + b64; });
    const c = document.createElement('canvas');
    const cw = Math.min(w || im.width, im.width - x); const ch = Math.min(h || im.height, im.height - y);
    c.width = cw; c.height = ch; c.getContext('2d').drawImage(im, x, y, cw, ch, 0, 0, cw, ch);
    return c.toDataURL('image/png');
  }, { b64, x, y, w, h });
  fs.writeFileSync(out, Buffer.from(res.split(',')[1], 'base64'));
  console.log('crop', out.split('/').pop());
};
await crop(A + '/func/B1-split-invalid2.png', OUT + '/B01-strip.png', 80, 380, 1300, 470);
await crop(A + '/func/B8-word-error.png', OUT + '/B07-strip.png', 80, 240, 1300, 560);
await crop(OLD + '/annot/A7-wrong-type-error.png', OUT + '/B02-strip.png', 80, 230, 1300, 600);
await crop(OUT + '/B13-sitemap.png', OUT + '/B13-strip.png', 0, 30, 760, 220);
await browser.close();