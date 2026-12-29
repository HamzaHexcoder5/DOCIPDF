import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');

const BASE = 'http://127.0.0.1:3100';
const OUT = 'D:/QA/hay-pdf (3)/qa/fix-verify/ui-result';
fs.mkdirSync(OUT, { recursive: true });

const longSrc = path.join(OUT, 'Hamza_Nadeem_Resume_Senior_Product_Designer_Portfolio_2026_Final_Approved_Version.pdf');
fs.copyFileSync('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-3page.pdf', longSrc);

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
await ctx.addInitScript(() => {
  try {
    sessionStorage.setItem('hay_pdf_intro_seen', '1');
    localStorage.setItem('hay_pdf_guest_uses', '0');
  } catch {}
});
const page = await ctx.newPage();
page.setDefaultTimeout(40000);

const go = async (url, wait = 1400) => {
  await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(wait);
};

await go('/?page=home');
const header = await page.evaluate(() => ({
  text: document.querySelector('header')?.innerText || '',
  dir: document.documentElement.dir,
  lang: document.documentElement.lang,
}));
console.log('header has English:', /English/.test(header.text), '| dir:', header.dir, '| lang:', header.lang);

await go('/?page=home&lang=ar');
const arabic = await page.evaluate(() => ({
  dir: document.documentElement.dir,
  hasArabic: /[\u0600-\u06FF]/.test(document.body.innerText),
}));
console.log('lang=ar now -> dir:', arabic.dir, '| arabic text:', arabic.hasArabic);

await go('/?page=tool-workspace&tool=split-pdf');
await page.locator('input[type=file]').first().setInputFiles(longSrc);
await page.waitForTimeout(2200);
await page.locator('#page-range-input').fill('1;2;3');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(3500);

const card = page.locator('div', { hasText: 'Result Ready' }).last();
const box = await card.boundingBox();
const metrics = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === 'Download');
  const name = [...document.querySelectorAll('p')].find((p) => /_split\.zip/.test(p.textContent || ''));
  const r = (el) => el ? el.getBoundingClientRect() : null;
  return {
    btn: r(btn),
    name: r(name),
    nameScrollW: name?.scrollWidth,
    nameClientW: name?.clientWidth,
    docScrollW: document.documentElement.scrollWidth,
    vw: window.innerWidth,
  };
});
console.log('desktop metrics', JSON.stringify(metrics));

const clip = box ? { x: Math.max(0, box.x - 20), y: Math.max(0, box.y - 20), width: Math.min(1400, box.width + 40), height: Math.min(800, box.height + 40) } : undefined;
await page.screenshot({ path: path.join(OUT, 'result-1440.png'), clip });
await page.screenshot({ path: path.join(OUT, 'page-1440.png'), fullPage: false });

for (const w of [390, 375, 320]) {
  await page.setViewportSize({ width: w, height: 900 });
  await page.waitForTimeout(700);
  const m = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === 'Download');
    const card = [...document.querySelectorAll('div')].find((d) => (d.textContent || '').includes('Result Ready') && d.getBoundingClientRect().height < 500 && d.getBoundingClientRect().height > 100);
    const name = [...document.querySelectorAll('p')].find((p) => /_split\.zip/.test(p.textContent || ''));
    const r = (el) => el ? el.getBoundingClientRect() : null;
    return {
      vw: window.innerWidth,
      scrollW: document.documentElement.scrollWidth,
      card: r(card),
      btn: r(btn),
      name: r(name),
      nameOverflow: name ? name.scrollWidth - name.clientWidth : null,
    };
  });
  console.log(`mobile ${w}`, JSON.stringify(m));
  const c = await page.locator('div', { hasText: 'Result Ready' }).last().boundingBox();
  await page.screenshot({
    path: path.join(OUT, `result-${w}.png`),
    clip: c ? { x: Math.max(0, c.x - 10), y: Math.max(0, c.y - 10), width: Math.min(w, c.width + 20), height: Math.min(880, c.height + 20) } : undefined,
  });
}

await page.setViewportSize({ width: 1440, height: 1000 });
await page.screenshot({ path: path.join(OUT, 'files-range-1440.png'), fullPage: true });
console.log('done');
process.exit(0);
