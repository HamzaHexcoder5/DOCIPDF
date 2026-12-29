import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts2/img';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage();
const f0 = fs.readFileSync(OUT + '/A2-frame0.png').toString('base64');
const f1 = fs.readFileSync(OUT + '/A2-frame1.png').toString('base64');
const res = await page.evaluate(async ({ f0, f1 }) => {
  const load = (b64) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + b64; });
  const [a, b] = await Promise.all([load(f0), load(f1)]);
  const pad = 14, labelH = 30;
  const c = document.createElement('canvas');
  c.width = Math.max(a.width, b.width); c.height = a.height + b.height + pad * 3 + labelH * 2;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#FAF8FB'; ctx.fillRect(0, 0, c.width, c.height);
  const draw = (img, y, label) => {
    ctx.fillStyle = '#400847'; ctx.font = '700 16px Segoe UI, Arial';
    ctx.fillText(label, pad, y + 20);
    ctx.drawImage(img, pad, y + labelH, img.width, img.height);
  };
  draw(a, pad, 'Frame 1 — bar over the card title');
  draw(b, pad + a.height + labelH + pad, 'Frame 2 — 0.7s later, bar further right');
  return c.toDataURL('image/png');
}, { f0, f1 });
fs.writeFileSync(OUT + '/A2-stack.png', Buffer.from(res.split(',')[1], 'base64'));
console.log('A2-stack written');
await browser.close();