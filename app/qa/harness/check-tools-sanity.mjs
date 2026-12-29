import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const OUT = 'D:/QA/hay-pdf (3)/qa/fix-verify/ui-result';
const longPdf = path.join(OUT, 'Hamza_Nadeem_Resume_Senior_Product_Designer_Portfolio_2026_Final_Approved_Version.pdf');
const b = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await b.newContext({ viewport: { width: 1440, height: 1000 } });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
const p = await ctx.newPage();
const errs = [];
p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
const run = async (tool, files, extra) => {
  await p.goto('http://127.0.0.1:3100/?page=tool-workspace&tool=' + tool, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(1400);
  await p.locator('input[type=file]').first().setInputFiles(files);
  await p.waitForTimeout(1800);
  if (extra) await extra();
  const runBtn = p.locator('button', { hasText: /^Run / }).first();
  if (await runBtn.count()) { await runBtn.click(); await p.waitForTimeout(3000); }
  const ok = await p.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === 'Download');
    if (!btn) return { ready: false };
    const r = btn.getBoundingClientRect();
    return { ready: true, btnW: Math.round(r.width), btnBottom: Math.round(r.bottom), scrollW: document.documentElement.scrollWidth, vw: innerWidth };
  });
  console.log(tool, JSON.stringify(ok));
};
await run('compress-pdf', longPdf);
await run('merge-pdf', ['D:/QA/hay-pdf (3)/qa/fixtures/hay-test-1page.pdf', 'D:/QA/hay-pdf (3)/qa/fixtures/hay-test-2page-b.pdf']);
await run('extract-text', 'D:/QA/hay-pdf (3)/qa/fixtures/hay-test-3page.pdf');
console.log('page errors:', errs.length, errs.slice(0, 3));
await b.close();
process.exit(0);
