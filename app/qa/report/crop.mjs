import { createRequire } from 'module';
import fs from 'fs';

const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');

const jobs = [
  { src: 'annot/A2-pricing-card-clip.png', out: 'annot/A2-crop.png', x: 0, y: 250, w: 375, h: 520 },
  { src: 'annot/A3-pricing-table-375.png', out: 'annot/A3-crop.png', x: 0, y: 210, w: 375, h: 560 },
  { src: 'annot/A4-contact-320-overflow.png', out: 'annot/A4-crop.png', x: 0, y: 180, w: 320, h: 460 },
  { src: 'annot/A5-footer-targets.png', out: 'annot/A5-crop.png', x: 0, y: 300, w: 375, h: 512 },
  { src: 'annot/A6-intro-320.png', out: 'annot/A6-crop.png', x: 0, y: 60, w: 320, h: 560 },
];

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
for (const j of jobs) {
  const b64 = fs.readFileSync('D:/QA/hay-pdf (3)/qa/artifacts/' + j.src).toString('base64');
  const res = await page.evaluate(async ({ b64, j }) => {
    const im = new Image();
    await new Promise((r) => { im.onload = r; im.src = 'data:image/png;base64,' + b64; });
    const c = document.createElement('canvas');
    const h = Math.min(j.h, im.height - j.y);
    c.width = Math.min(j.w, im.width); c.height = h;
    c.getContext('2d').drawImage(im, j.x, j.y, c.width, h, 0, 0, c.width, h);
    return c.toDataURL('image/png');
  }, { b64, j });
  fs.writeFileSync('D:/QA/hay-pdf (3)/qa/artifacts/' + j.out, Buffer.from(res.split(',')[1], 'base64'));
  console.log('cropped', j.out);
}
await browser.close();