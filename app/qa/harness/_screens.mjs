import { chromium } from 'playwright';
import fs from 'fs';

const BASE = 'http://localhost:4614';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts';
fs.mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({ headless: true });

async function shot(path, name, opts = {}) {
  const ctx = await browser.newContext({
    viewport: opts.viewport || { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message.slice(0, 120)));
  await page.goto(BASE + path, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(opts.wait ?? 3000);
  // trigger lazy content / scroll animations
  if (opts.scroll) {
    await page.evaluate(async () => {
      const h = document.body.scrollHeight;
      for (let y = 0; y < h; y += 400) {
        window.scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 60));
      }
      window.scrollTo(0, 0);
      await new Promise((r) => setTimeout(r, 400));
    });
  }
  const info = await page.evaluate(() => ({
    title: document.title,
    h1: (document.querySelector('h1')?.textContent || '').trim().slice(0, 80),
    height: document.body.scrollHeight,
    textLen: (document.body.innerText || '').length,
  }));
  const file = `${OUT}/${name}.png`;
  await page.screenshot({ path: file, fullPage: opts.fullPage !== false });
  console.log(name, JSON.stringify(info), 'errors:', errors.slice(0, 2));
  await ctx.close();
  return file;
}

await shot('/pricing', 'shot-pricing-desktop', { scroll: true, viewport: { width: 1440, height: 1000 } });
await shot('/pricing', 'shot-pricing-mobile', { scroll: true, viewport: { width: 412, height: 900 } });
await shot('/admin', 'shot-admin-desktop', { scroll: true, viewport: { width: 1440, height: 1000 } });

await browser.close();
console.log('DONE');
