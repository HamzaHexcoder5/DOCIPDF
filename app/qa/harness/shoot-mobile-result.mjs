import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:3100';
const OUT = 'D:/QA/hay-pdf (3)/qa/fix-verify/ui-result';
const src = path.join(OUT, 'Hamza_Nadeem_Resume_Senior_Product_Designer_Portfolio_2026_Final_Approved_Version.pdf');

const browser = await chromium.launch({ channel: 'msedge', headless: true });
for (const w of [390, 375, 320]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(() => {
    try {
      sessionStorage.setItem('hay_pdf_intro_seen', '1');
      localStorage.setItem('hay_pdf_guest_uses', '0');
    } catch {}
  });
  const page = await ctx.newPage();
  await page.goto(BASE + '/?page=tool-workspace&tool=split-pdf', { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForTimeout(1500);
  await page.locator('input[type=file]').first().setInputFiles(src);
  await page.waitForTimeout(1800);
  await page.locator('#page-range-input').fill('1;2;3');
  await page.locator('button', { hasText: /^Run / }).first().click();
  await page.waitForTimeout(3200);
  await page.locator('div', { hasText: 'Result Ready' }).last().scrollIntoViewIfNeeded();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(OUT, `full-${w}.png`), fullPage: true });
  const m = await page.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((b) => (b.textContent || '').trim() === 'Download');
    const bar = btn?.closest('div[class*="rounded-xl"]');
    const name = [...document.querySelectorAll('p')].find((p) => /_split\.zip/.test(p.textContent || ''));
    const r = (el) => el ? { x: Math.round(el.x), y: Math.round(el.y), w: Math.round(el.width), h: Math.round(el.height) } : null;
    const br = (el) => el ? el.getBoundingClientRect() : null;
    return {
      vw: innerWidth, scrollW: document.documentElement.scrollWidth,
      bar: br(bar) ? r(br(bar)) : null,
      btn: r(br(btn)), name: r(br(name)),
      nameOverflow: name ? name.scrollWidth - name.clientWidth : null,
    };
  });
  console.log(w, JSON.stringify(m));
  await ctx.close();
}
await browser.close();
process.exit(0);
