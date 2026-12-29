import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.QA_BASE || 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts';
let browser;
for (let i = 0; i < 6; i++) {
  try { browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); break; } catch (e) { console.log('connect retry', i + 1, e.message.slice(0, 60)); await new Promise((r) => setTimeout(r, 4000)); }
}
if (!browser) throw new Error('CDP connect failed');
const ctx = browser.contexts()[0];
const out = [];

for (const route of ['home', 'tools', 'pricing', 'contact', 'document-dna']) {
  for (const vp of [{ n: 'mobile', w: 375, h: 667, mobile: true }, { n: 'desktop', w: 1920, h: 1080 }]) {
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: vp.w, height: vp.h, deviceScaleFactor: 1, mobile: Boolean(vp.mobile) }).catch(() => {});
    await page.addInitScript(() => {
      window.__perf = { lcp: 0, cls: 0, longTasks: [], shifts: [] };
      try {
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) { window.__perf.cls += e.value; window.__perf.shifts.push({ t: Math.round(e.startTime), v: e.value }); } }).observe({ type: 'layout-shift', buffered: true });
        new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__perf.longTasks.push({ s: Math.round(e.startTime), d: Math.round(e.duration) }); }).observe({ type: 'longtask', buffered: true });
      } catch {}
    });
    const t0 = Date.now();
    await page.goto(`${BASE}/?page=${route}`, { waitUntil: 'load', timeout: 60000 }).catch(() => {});
    const loadMs = Date.now() - t0;
    await page.waitForTimeout(4500);
    const data = await page.evaluate(() => {
      const nav = performance.getEntriesByType('navigation')[0];
      const res = performance.getEntriesByType('resource');
      let bytes = 0;
      for (const r of res) bytes += r.transferSize || 0;
      const tbt = window.__perf.longTasks.reduce((a, t) => a + Math.max(0, t.d - 50), 0);
      return {
        domContentLoaded: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
        loadEvent: nav ? Math.round(nav.loadEventEnd) : null,
        fcp: Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime || 0),
        lcp: Math.round(window.__perf.lcp),
        cls: Number(window.__perf.cls.toFixed(4)),
        tbt,
        longTasks: window.__perf.longTasks.length,
        requests: res.length,
        transferBytes: bytes,
        jsBytes: res.filter((r) => r.initiatorType === 'script').reduce((a, r) => a + (r.transferSize || 0), 0),
        imgBytes: res.filter((r) => r.initiatorType === 'img' || r.name.match(/\.(png|jpg|jpeg|webp|svg)/i)).reduce((a, r) => a + (r.transferSize || 0), 0),
        docHeight: document.documentElement.scrollHeight,
      };
    });
    out.push({ route, viewport: vp.n, loadMs, ...data });
    console.log(route, vp.n, JSON.stringify(data));
    await page.close().catch(() => {});
  }
}
fs.writeFileSync(path.join(OUT, 'json', 'performance.json'), JSON.stringify(out, null, 1));
process.exit(0);