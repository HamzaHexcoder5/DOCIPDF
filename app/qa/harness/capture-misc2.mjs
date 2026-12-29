import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const BASE = 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts2/ui';
const log = [];
const rec = (o) => { log.push(o); console.log(JSON.stringify(o).slice(0, 220)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
const shot = async (name, opts = {}) => { await page.waitForTimeout(250); await page.screenshot({ path: path.join(OUT, name), timeout: 20000, animations: 'disabled', ...opts }); };

// ---------- loading placeholder with throttling ----------
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 600, downloadThroughput: 90 * 1024, uploadThroughput: 40 * 1024 });
const t0 = Date.now();
await page.goto(`${BASE}/?page=document-rescue`, { waitUntil: 'commit', timeout: 60000 }).catch(() => {});
// wait until the fallback text exists
let ph = null;
for (let i = 0; i < 40; i++) {
  ph = await page.evaluate(() => {
    const el = [...document.querySelectorAll('div')].find((e) => /^Loading workspace/.test((e.textContent || '').trim()) && e.children.length === 0);
    if (!el) return null;
    const card = el.parentElement; const r = card.getBoundingClientRect();
    return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), spinner: !!card.querySelector('svg,[class*=spin]'), ms: 0 };
  }).catch(() => null);
  if (ph) break;
  await page.waitForTimeout(200);
}
rec({ case: 'placeholder-throttled', found: !!ph, ms: Date.now() - t0, ph });
if (ph) {
  await page.evaluate(({ x, y, w, h }) => {
    document.querySelectorAll('[data-qa]').forEach((n) => n.remove());
    const b = document.createElement('div'); b.setAttribute('data-qa', '1');
    b.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border:3px solid #FF1A1A;border-radius:4px;z-index:999999;pointer-events:none`;
    const t = document.createElement('div'); t.setAttribute('data-qa', '1');
    t.style.cssText = `position:fixed;left:${x}px;top:${Math.max(4, y - 24)}px;background:#FF1A1A;color:#fff;font:700 12px Segoe UI,Arial;padding:2px 7px;border-radius:3px;z-index:1000000`;
    t.textContent = 'Loading card: no spinner, empty surrounding space';
    document.body.append(b, t);
  }, ph);
  await shot('U5-loading-throttled-1440.png');
}
await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
await page.waitForTimeout(1500);

// ---------- mobile menu navigation at 375x667 ----------
await page.setViewportSize({ width: 375, height: 667 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
await page.locator('header button[aria-label*="menu" i]').first().click();
await page.waitForTimeout(700);
const panelInfo = await page.evaluate(() => {
  const panel = [...document.querySelectorAll('div')].filter((d) => { const r = d.getBoundingClientRect(); return r.height > 400 && r.height < 900 && /Human Review Service/.test(d.textContent || '') && r.width > 300; }).pop();
  if (!panel) return null;
  const r = panel.getBoundingClientRect();
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), overflowY: getComputedStyle(panel).overflowY, scrollH: panel.scrollHeight, clientH: panel.clientHeight, bottomOut: Math.round(r.bottom - innerHeight) };
});
rec({ case: 'menu-panel-667', panelInfo });
await shot('U9-mobile-menu-667.png');
// click Pricing inside the open panel
await page.locator('div:visible button', { hasText: /^Pricing$/ }).last().click({ timeout: 5000 }).catch((e) => rec({ case: 'menu-click-err', e: String(e).slice(0, 120) }));
await page.waitForTimeout(1600);
const navState = await page.evaluate(() => ({ url: location.search, h1: document.querySelector('h1')?.textContent?.slice(0, 40), menuOpen: !!document.querySelector('header button[aria-label*="menu" i]')?.getAttribute('aria-expanded') }));
rec({ case: 'menu-nav-pricing', ...navState });

// ---------- reviews desktop shot ----------
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=reviews`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);
await page.evaluate(() => window.scrollTo(0, 380));
await page.waitForTimeout(600);
await shot('U8-reviews-1440-scrolled.png');
const stars = await page.evaluate(() => {
  const card = [...document.querySelectorAll('div')].find((d) => /Verified Customer Voices/.test(d.textContent || '') && d.getBoundingClientRect().width < 600);
  const imgs = card ? [...card.querySelectorAll('svg')].length : null;
  const labels = card ? [...card.querySelectorAll('[aria-label]')].map((e) => e.getAttribute('aria-label')) : [];
  const avg = document.body.innerText.match(/Overall Average Rating:[^\n]*/)?.[0];
  return { starSvgs: imgs, labels, avg };
});
rec({ case: 'reviews-stars', ...stars });

// ---------- get started -> register ----------
await page.goto(`${BASE}/?page=home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1800);
await page.locator('header button', { hasText: /Get Started/i }).first().click();
await page.waitForTimeout(1500);
rec({ case: 'get-started', url: await page.evaluate(() => location.search), h1: await page.locator('h1').first().textContent().catch(() => null) });

// ---------- DNA mobile card ----------
await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => /Launch Document DNA/.test(x.textContent || '')); b?.scrollIntoView({ block: 'center' }); });
await page.waitForTimeout(600);
const dg = await page.evaluate(() => {
  const btn = [...document.querySelectorAll('button')].find((b) => /Launch Document DNA/.test(b.textContent || ''));
  let card = btn.parentElement; while (card && !(card.querySelector('p') && card.getBoundingClientRect().height > 150)) card = card.parentElement;
  const ps = [...card.querySelectorAll('p')]; const last = ps[ps.length - 1];
  const pr = last.getBoundingClientRect(); const br = btn.getBoundingClientRect();
  return { gap: Math.round(br.top - pr.bottom), x: Math.round(pr.x), y: Math.round(pr.bottom + 4), w: Math.round(pr.width), h: Math.max(0, Math.round(br.top - pr.bottom - 8)) };
});
rec({ case: 'dna-mobile-gap', gap: dg.gap });
await page.evaluate(({ x, y, w, h }) => {
  const b = document.createElement('div');
  b.style.cssText = `position:fixed;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border:3px solid #FF1A1A;border-radius:4px;z-index:999999;pointer-events:none`;
  const t = document.createElement('div');
  t.style.cssText = `position:fixed;left:${x}px;top:${Math.max(4, y - 22)}px;background:#FF1A1A;color:#fff;font:700 11px Segoe UI,Arial;padding:2px 6px;border-radius:3px;z-index:1000000`;
  t.textContent = `Empty gap ${JSON.parse(JSON.stringify(h))}px`;
  document.body.append(b, t);
}, dg);
await shot('U3-dna-gap-375.png');

fs.writeFileSync('D:/QA/hay-pdf (3)/qa/artifacts2/ui/ui-log3.json', JSON.stringify(log, null, 1));
await browser.close();
process.exit(0);