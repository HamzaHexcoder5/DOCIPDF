import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.QA_BASE || 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts';
let browser;
for (let i = 0; i < 6; i++) {
  try { browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); break; } catch (e) { await new Promise((r) => setTimeout(r, 4000)); }
}
const ctx = browser.contexts()[0];
const out = [];

for (const cfg of [
  { route: 'home', vp: 'desktop', w: 1920, h: 1080, intro: true },
  { route: 'home', vp: 'desktop', w: 1920, h: 1080, intro: false },
  { route: 'tools', vp: 'mobile', w: 375, h: 667, intro: true },
  { route: 'tools', vp: 'mobile', w: 375, h: 667, intro: false },
  { route: 'pricing', vp: 'desktop', w: 1920, h: 1080, intro: false },
]) {
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await page.setViewportSize({ width: cfg.w, height: cfg.h });
  await cdp.send('Network.enable');
  let bytes = 0; let reqs = 0; const byType = {};
  cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength || 0; });
  cdp.on('Network.responseReceived', (e) => { reqs++; const t = e.type; byType[t] = (byType[t] || 0) + 1; });
  await page.addInitScript((intro) => {
    try {
      if (!intro) sessionStorage.setItem('hay_pdf_intro_seen', '1');
      window.__perf = { lcp: 0, lcpEl: '', cls: 0, shifts: [], long: [] };
      new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__perf.lcp = e.startTime; window.__perf.lcpEl = e.element ? (e.element.tagName + '|' + (e.element.className || '').toString().slice(0, 80) + '|' + (e.element.textContent || '').trim().slice(0, 60)) : e.url; } }).observe({ type: 'largest-contentful-paint', buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) { window.__perf.cls += e.value; window.__perf.shifts.push({ v: e.value, t: Math.round(e.startTime), src: (e.sources || []).map((s) => (s.node ? s.node.tagName + '.' + String(s.node.className || '').slice(0, 50) : '')).slice(0, 3) }); } }).observe({ type: 'layout-shift', buffered: true });
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.long.push({ s: Math.round(e.startTime), d: Math.round(e.duration) }); }).observe({ type: 'longtask', buffered: true });
    } catch {}
  }, cfg.intro);
  const t0 = Date.now();
  await page.goto(`${BASE}/?page=${cfg.route}`, { waitUntil: 'load', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(6000);
  const data = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const all = performance.getEntriesByType('resource');
    return {
      fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0),
      dcl: Math.round(nav?.domContentLoadedEventEnd || 0),
      load: Math.round(nav?.loadEventEnd || 0),
      lcp: Math.round(window.__perf.lcp),
      lcpEl: window.__perf.lcpEl,
      cls: Number(window.__perf.cls.toFixed(3)),
      shifts: window.__perf.shifts.sort((a, b) => b.v - a.v).slice(0, 4),
      tbt: window.__perf.long.reduce((a, t) => a + Math.max(0, t.d - 50), 0),
      long: window.__perf.long.length,
      resEntries: all.length,
      blockedByIntro: 0,
    };
  });
  out.push({ ...cfg, wallMs: Date.now() - t0, netBytes: bytes, netRequests: reqs, byType, ...data });
  console.log(cfg.route, cfg.vp, 'intro=' + cfg.intro, JSON.stringify({ fcp: data.fcp, lcp: data.lcp, cls: data.cls, tbt: data.tbt, netBytes: bytes, reqs }));
  await page.close().catch(() => {});
}
fs.writeFileSync(path.join(OUT, 'json', 'performance2.json'), JSON.stringify(out, null, 1));
process.exit(0);