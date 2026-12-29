import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');

const BASE = 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts2/ui';
const log = [];
const rec = (o) => { log.push(o); console.log(JSON.stringify(o).slice(0, 200)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);

const markBoxes = async (boxes) => page.evaluate((boxes) => {
  document.querySelectorAll('[data-qa]').forEach((n) => n.remove());
  for (const b of boxes) {
    const box = document.createElement('div');
    box.setAttribute('data-qa', '1');
    box.style.cssText = `position:fixed;left:${b.x}px;top:${b.y}px;width:${b.w}px;height:${b.h}px;border:3px solid #FF1A1A;border-radius:4px;z-index:999999;pointer-events:none;box-shadow:0 0 0 2px rgba(255,255,255,.85)`;
    document.body.append(box);
    if (b.label) {
      const t = document.createElement('div');
      t.setAttribute('data-qa', '1');
      t.style.cssText = `position:fixed;left:${Math.max(4, b.x)}px;top:${Math.max(4, b.y - 26)}px;background:#FF1A1A;color:#fff;font:700 12px/1.4 Segoe UI,Arial;padding:2px 7px;border-radius:3px;z-index:1000000;pointer-events:none;white-space:nowrap`;
      t.textContent = b.label;
      document.body.append(t);
    }
  }
}, boxes);
const shot = async (name, opts = {}) => { await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, name), timeout: 20000, animations: 'disabled', ...opts }); };

// ---------- loading placeholder via blocked lazy chunk ----------
await page.goto(`${BASE}/?page=document-rescue`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(4000);
const chunk = await page.evaluate(() => performance.getEntriesByType('resource').map((r) => r.name).filter((n) => /Rescue|DocumentRescue/i.test(n)));
rec({ case: 'rescue-chunks', chunk });
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
if (chunk[0]) await cdp.send('Network.setBlockedURLs', { urls: [chunk[0]] }).catch(() => {});
await page.goto(`${BASE}/?page=document-rescue`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);
const ph = await page.evaluate(() => {
  const el = [...document.querySelectorAll('div')].find((e) => /Loading workspace/.test(e.textContent || '') && e.children.length === 0);
  if (!el) return null;
  const card = el.parentElement; const r = card.getBoundingClientRect();
  const below = document.querySelector('main')?.getBoundingClientRect();
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), mainH: below ? Math.round(below.height) : null, spinner: !!card.querySelector('svg,[class*=spin]'), text: el.textContent.trim() };
});
rec({ case: 'placeholder', ph });
if (ph) await markBoxes([{ x: ph.x, y: ph.y, w: ph.w, h: ph.h, label: `Static “${ph.text}” card · no spinner` }]);
await shot('U5-loading-blocked-1440.png');
await cdp.send('Network.setBlockedURLs', { urls: [] }).catch(() => {});

// ---------- reviews desktop + mobile ----------
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=reviews`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(3000);
const rv = await page.evaluate(() => {
  const avg = document.body.innerText.match(/Verified average rating:[^\n]*/)?.[0];
  const scroller = [...document.querySelectorAll('div')].find((e) => e.scrollWidth > e.clientWidth + 20 && /Gokul|Ananya|Suba|Harini/i.test(e.textContent || ''));
  const cards = [...document.querySelectorAll('article')].map((a) => ({ w: Math.round(a.getBoundingClientRect().width), h: Math.round(a.getBoundingClientRect().height), t: (a.textContent || '').slice(0, 25) }));
  const arrows = [...document.querySelectorAll('button')].filter((b) => /scroll|prev|next|glide/i.test((b.getAttribute('aria-label') || '') + b.textContent)).map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim().slice(0, 30));
  return { avg, cards: cards.slice(0, 6), scroller: scroller ? { sw: scroller.scrollWidth, cw: scroller.clientWidth, overflowX: getComputedStyle(scroller).overflowX } : null, arrows };
});
rec({ case: 'reviews-desktop', ...rv });
await page.evaluate(() => [...document.querySelectorAll('article')][0]?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(600);
await shot('U8-reviews-1440.png');

await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${BASE}/?page=reviews`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);
const rvM = await page.evaluate(() => {
  const cards = [...document.querySelectorAll('article')].map((a) => { const r = a.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x) }; });
  const sw = document.documentElement.scrollWidth;
  return { cards: cards.slice(0, 6), sw, iw: innerWidth };
});
rec({ case: 'reviews-mobile', ...rvM });
await page.evaluate(() => [...document.querySelectorAll('article')][0]?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(600);
await shot('U8-reviews-375.png');

// ---------- mobile menu ----------
await page.goto(`${BASE}/?page=home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
await page.locator('button[aria-label*="menu" i]').first().click();
await page.waitForTimeout(800);
const menu = await page.evaluate(() => {
  const nav = [...document.querySelectorAll('nav')].map((n) => { const r = n.getBoundingClientRect(); return { h: Math.round(r.height), w: Math.round(r.width), links: n.querySelectorAll('button,a').length }; });
  return { navs: nav, bodyOverflow: getComputedStyle(document.body).overflow };
});
rec({ case: 'mobile-menu', ...menu });
await shot('U9-mobile-menu-375.png');
// click Pricing inside menu and check it closes
await page.locator('nav button', { hasText: /^Pricing$/ }).first().click().catch(() => {});
await page.waitForTimeout(1500);
const closed = await page.evaluate(() => ({ page: location.search, openMenus: [...document.querySelectorAll('nav')].filter((n) => n.getBoundingClientRect().height > 300).length }));
rec({ case: 'mobile-menu-close', ...closed });

// ---------- pricing hero mobile clip + contact 320 ----------
await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${BASE}/?page=pricing`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);
await page.evaluate(() => window.scrollTo(0, 300));
await page.waitForTimeout(500);
const clip = await page.evaluate(() => {
  const band = [...document.querySelectorAll('div')].find((e) => /Global Multi-Currency Billing/.test(e.textContent || '') && e.getBoundingClientRect().height < 200 && e.getBoundingClientRect().height > 40);
  if (!band) return null;
  const r = band.getBoundingClientRect();
  const ps = [...band.querySelectorAll('p,div')].filter((e) => e.children.length === 0 && e.scrollWidth > e.clientWidth + 2).map((e) => ({ t: (e.textContent || '').slice(0, 50), sw: e.scrollWidth, cw: e.clientWidth }));
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), clipped: ps };
});
rec({ case: 'pricing-band-mobile', clip });
if (clip) await markBoxes([{ x: clip.x, y: clip.y, w: clip.w, h: clip.h, label: 'Copy clipped at 375px' }]);
await shot('U10-pricing-band-375.png');

await page.setViewportSize({ width: 320, height: 700 });
await page.goto(`${BASE}/?page=contact`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);
const c320 = await page.evaluate(() => {
  const inp = document.querySelector('#contact-attachment');
  inp?.scrollIntoView({ block: 'center' });
  const r = inp?.getBoundingClientRect();
  return { sw: document.documentElement.scrollWidth, iw: innerWidth, input: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null };
});
await page.waitForTimeout(500);
rec({ case: 'contact-320', ...c320 });
if (c320.input) await markBoxes([{ x: c320.input.x, y: c320.input.y, w: Math.min(c320.input.w, 320 - c320.input.x), h: c320.input.h, label: `Page is ${c320.sw}px wide at 320px` }]);
await shot('U11-contact-320.png');

// ---------- tools hero mobile ----------
await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${BASE}/?page=tools`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2200);
await shot('U4-tools-375.png');

fs.writeFileSync('D:/QA/hay-pdf (3)/qa/artifacts2/ui/ui-log2.json', JSON.stringify(log, null, 1));
await browser.close();
process.exit(0);