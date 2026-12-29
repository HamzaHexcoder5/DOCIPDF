import { createRequire } from 'module';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const OUT = 'D:/QA/hay-pdf (3)/qa/fix-verify/ui-result';
const src = path.join(OUT, 'Hamza_Nadeem_Resume_Senior_Product_Designer_Portfolio_2026_Final_Approved_Version.pdf');
const b = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await b.newContext({ viewport: { width: 1024, height: 900 } });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
const p = await ctx.newPage();
await p.goto('http://127.0.0.1:3100/?page=tool-workspace&tool=split-pdf', { waitUntil: 'domcontentloaded' });
await p.waitForTimeout(1400);
await p.locator('input[type=file]').first().setInputFiles(src);
await p.waitForTimeout(1800);
await p.locator('#page-range-input').fill('1;2;3');
await p.locator('button', { hasText: /^Run / }).first().click();
await p.waitForTimeout(3000);
for (const w of [640, 768, 1024, 1920]) {
  await p.setViewportSize({ width: w, height: 1000 });
  await p.waitForTimeout(500);
  const m = await p.evaluate(() => {
    const btn = [...document.querySelectorAll('button')].find((x) => (x.textContent || '').trim() === 'Download');
    const name = [...document.querySelectorAll('p')].find((x) => /_split\.zip/.test(x.textContent || ''));
    const r = (e) => e ? Math.round(e.getBoundingClientRect().width) : null;
    return { scrollW: document.documentElement.scrollWidth, vw: innerWidth, btnW: r(btn), nameOverflow: name ? name.scrollWidth - name.clientWidth : null };
  });
  console.log(w, JSON.stringify(m));
  if (w === 768) {
    const card = await p.locator('div', { hasText: 'Result Ready' }).last().boundingBox();
    await p.screenshot({ path: path.join(OUT, 'result-768.png'), clip: card ? { x: card.x, y: Math.max(0, card.y - 8), width: card.width, height: card.height + 16 } : undefined });
  }
}
await b.close();
process.exit(0);
