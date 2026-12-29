import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const jobsPath = process.argv[2];
const jobs = JSON.parse(fs.readFileSync(jobsPath, 'utf8'));

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const page = await browser.newPage();

for (const job of jobs) {
  const img = fs.readFileSync(job.file);
  const b64 = img.toString('base64');
  const res = await page.evaluate(async ({ b64, boxes, arrows, label }) => {
    const im = new Image();
    await new Promise((res, rej) => { im.onload = res; im.onerror = rej; im.src = `data:image/png;base64,${b64}`; });
    const c = document.createElement('canvas');
    c.width = im.naturalWidth; c.height = im.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.drawImage(im, 0, 0);
    ctx.strokeStyle = '#FF1A1A';
    ctx.lineWidth = Math.max(4, Math.round(c.width / 320));
    ctx.fillStyle = 'rgba(255,26,26,0.10)';
    for (const b of boxes || []) {
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
    }
    for (const a of arrows || []) {
      const { x1, y1, x2, y2 } = a;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      const ang = Math.atan2(y2 - y1, x2 - x1);
      const h = Math.max(14, c.width / 70);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - h * Math.cos(ang - 0.42), y2 - h * Math.sin(ang - 0.42));
      ctx.lineTo(x2 - h * Math.cos(ang + 0.42), y2 - h * Math.sin(ang + 0.42));
      ctx.closePath(); ctx.fillStyle = '#FF1A1A'; ctx.fill();
    }
    if (label) {
      const fs2 = Math.max(16, Math.round(c.width / 55));
      ctx.font = `700 ${fs2}px Segoe UI, Arial`;
      const tw = ctx.measureText(label).width;
      ctx.fillStyle = '#FF1A1A';
      ctx.fillRect(12, 12, tw + 24, fs2 + 16);
      ctx.fillStyle = '#fff';
      ctx.fillText(label, 24, 12 + fs2 + 2);
    }
    return c.toDataURL('image/png');
  }, { b64, boxes: job.boxes, arrows: job.arrows, label: job.label });
  fs.writeFileSync(job.out, Buffer.from(res.split(',')[1], 'base64'));
  console.log('annotated', job.out);
}
await browser.close();