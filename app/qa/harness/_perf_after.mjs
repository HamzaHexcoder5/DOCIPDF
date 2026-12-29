import { chromium } from 'playwright';

const BASE = process.env.QA_BASE || 'http://localhost:4613';
const pages = ['/', '/merge-pdf', '/tools', '/pricing', '/blog', '/document-dna'];

const browser = await chromium.launch({ headless: true });
const results = [];

for (const path of pages) {
  const ctx = await browser.newContext({ viewport: { width: 412, height: 823 } });
  const page = await ctx.newPage();
  let transfer = 0;
  let jsTransfer = 0;
  let jsRequests = 0;
  let requests = 0;
  page.on('response', async (r) => {
    requests++;
    try {
      const len = Number(r.headers()['content-length'] || 0);
      transfer += len;
      if (/\.(js|mjs)(\?|$)/.test(r.url())) { jsRequests++; jsTransfer += len; }
    } catch {}
  });

  await page.addInitScript(() => {
    window.__cls = 0;
    window.__lcp = 0;
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
    }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => {
      const es = l.getEntries();
      const last = es[es.length - 1];
      if (last) window.__lcp = last.startTime;
    }).observe({ type: 'largest-contentful-paint', buffered: true });
  });

  const t0 = Date.now();
  await page.goto(BASE + path, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(2500);
  const dur = Date.now() - t0;

  const m = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0];
    const fcp = performance.getEntriesByName('first-contentful-paint')[0];
    let tbt = 0;
    try {
      for (const e of performance.getEntriesByType('longtask')) tbt += Math.max(0, e.duration - 50);
    } catch {}
    return {
      title: document.title,
      h1: (document.querySelector('h1')?.textContent || '').trim().slice(0, 60),
      prerenderPresent: Boolean(document.getElementById('docipdf-prerender')),
      lcp: Math.round(window.__lcp),
      cls: Number(window.__cls.toFixed(4)),
      fcp: fcp ? Math.round(fcp.startTime) : null,
      tbt: Math.round(tbt),
      domContentLoaded: nav ? Math.round(nav.domContentLoadedEventEnd) : null,
    };
  });

  results.push({ path, loadMs: dur, requests, jsRequests, transfer, jsTransfer, ...m });
  console.log(path, JSON.stringify({ lcp: m.lcp, cls: m.cls, tbt: m.tbt, jsRequests, jsTransfer, transfer, title: m.title.slice(0, 50) }));
  await ctx.close();
}

await browser.close();
console.log('DONE', results.length);
