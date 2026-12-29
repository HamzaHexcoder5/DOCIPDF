import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:3100';
const OUT = 'D:/QA/hay-pdf (3)/qa/fix-verify/after';
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
fs.mkdirSync(OUT, { recursive: true });
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 220)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(30000);
let downloads = [];
page.on('download', (d) => { const p = path.join(OUT, 'dl_' + d.suggestedFilename()); const saved = d.saveAs(p).catch(() => {}); downloads.push({ path: p, saved, name: d.suggestedFilename() }); });

const go = async (url, wait = 1500) => { await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 120000 }); await page.waitForTimeout(wait); };
const shot = async (name) => { await page.screenshot({ path: path.join(OUT, name), animations: 'disabled' }); };
const fit = async () => page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));

// home at 4 viewports
for (const [w, h] of [[1920, 1080], [1440, 900], [768, 1024], [375, 812]]) {
  await page.setViewportSize({ width: w, height: h });
  await go('/?page=home');
  await shot(`home-${w}.png`);
  rec({ test: `home-${w}`, ...(await fit()) });
}
// tools
for (const [w, h] of [[1320, 900], [375, 812]]) {
  await page.setViewportSize({ width: w, height: h });
  await go('/?page=tools');
  await shot(`tools-${w}.png`);
  rec({ test: `tools-${w}`, ...(await fit()) });
}
// pricing desktop + mobile
await page.setViewportSize({ width: 1440, height: 900 });
await go('/?page=pricing', 4500);
await shot('pricing-1440.png');
rec({ test: 'pricing-1440', ...(await fit()) });
await page.setViewportSize({ width: 375, height: 812 });
await go('/?page=pricing', 4500);
await page.evaluate(() => window.scrollTo(0, 260));
await page.waitForTimeout(500);
await shot('pricing-375-top.png');
const band = await page.evaluate(() => {
  const el = [...document.querySelectorAll('div')].find((e) => /Global Multi-Currency Billing/i.test(e.textContent || '') && e.getBoundingClientRect().height < 220 && e.getBoundingClientRect().height > 40);
  if (!el) return null;
  const p = el.querySelector('p');
  const cs = p ? getComputedStyle(p) : null;
  const r = el.getBoundingClientRect();
  return { h: Math.round(r.height), textWidth: p ? Math.round(p.getBoundingClientRect().width) : null, lineHeight: cs?.lineHeight };
});
rec({ test: 'pricing-band-375', ...(band || {}), ...(await fit()) });
await page.evaluate(() => document.querySelector('table')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(600);
await shot('pricing-375-table.png');
rec({ test: 'pricing-375-table', ...(await fit()) });
// contact 320
await page.setViewportSize({ width: 320, height: 700 });
await go('/?page=contact');
await page.evaluate(() => document.getElementById('contact-attachment')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(400);
await shot('contact-320.png');
rec({ test: 'contact-320', ...(await fit()) });
// menu open + closed
await page.setViewportSize({ width: 375, height: 667 });
await go('/?page=home');
await page.locator('header button[aria-label*="menu" i]').first().click();
await page.waitForTimeout(600);
await shot('menu-375.png');
await page.locator('div button', { hasText: /^Pricing$/ }).last().click().catch(() => {});
await page.waitForTimeout(900);
rec({ test: 'menu-close', url: page.url().split('?')[1], ...(await fit()) });
// workspace 4 options
await page.setViewportSize({ width: 1440, height: 900 });
await go('/?page=tool-workspace&tool=merge-pdf');
await shot('workspace-1440.png');
rec({ test: 'workspace-1440', ...(await fit()) });
// not found states
await go('/?page=does-not-exist');
await shot('notfound.png');
await go('/?page=tool-workspace&tool=bad-id');
await shot('tool-notfound.png');
rec({ test: 'notfound', ...(await fit()) });

// B-08 raw producer check
await go('/?page=tool-workspace&tool=remove-metadata');
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'clean.pdf'));
await page.waitForTimeout(2000);
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(3000);
downloads = [];
await page.locator('button', { hasText: /^Download / }).first().click().catch(() => {});
for (let i = 0; i < 40 && !downloads.length; i++) await page.waitForTimeout(200);
let meta = null;
if (downloads[0]) {
  await downloads[0].saved;
  const buf = fs.readFileSync(downloads[0].path);
  const txt = buf.toString('latin1');
  meta = { size: buf.length, containsPdfLib: txt.includes('pdf-lib'), containsHopding: txt.includes('Hopding') };
}
rec({ test: 'B-08 raw metadata', ...(meta || {}) });

fs.writeFileSync(path.join(OUT, 'verify.json'), JSON.stringify(res, null, 1));
await browser.close();
process.exit(0);