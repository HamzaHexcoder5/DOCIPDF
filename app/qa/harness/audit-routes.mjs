import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.QA_BASE || 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts';
const SHOTS = path.join(OUT, 'screens');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(path.join(OUT, 'json'), { recursive: true });

const ROUTES = [
  'home', 'tools', 'document-rescue', 'document-dna', 'privacy-radar', 'layout-memory',
  'pricing', 'how-it-works', 'reviews', 'contact', 'human-review', 'about', 'faq',
  'privacy', 'terms', 'refunds', 'security', 'blog', 'login', 'register',
  'dashboard', 'history', 'admin',
];
const VIEWPORTS = [
  { name: 'desktop', width: 1920, height: 1080 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'mobile', width: 375, height: 667 },
];

const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = browser.contexts()[0];

const results = [];

async function auditPage(page, route, vp) {
  const consoleMsgs = [];
  const failures = [];
  const onConsole = (m) => {
    if (m.type() === 'error' || m.type() === 'warning') consoleMsgs.push({ type: m.type(), text: m.text().slice(0, 500) });
  };
  const onPageError = (e) => consoleMsgs.push({ type: 'pageerror', text: String(e).slice(0, 500) });
  const onResponse = (r) => {
    if (r.status() >= 400) failures.push({ status: r.status(), url: r.url().slice(0, 300), type: 'http' });
  };
  const onFailed = (r) => failures.push({ url: r.url().slice(0, 300), error: r.failure()?.errorText, type: 'requestfailed' });
  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  page.on('response', onResponse);
  page.on('requestfailed', onFailed);

  await page.setViewportSize({ width: vp.width, height: vp.height });
  await page.addInitScript(() => {
    try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {}
  });
  const url = `${BASE}/?page=${route}`;
  const started = Date.now();
  let navError = null;
  try {
    await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  } catch (e) {
    navError = String(e.message).slice(0, 300);
  }
  await page.waitForTimeout(2600);

  const data = await page.evaluate(() => {
    const vw = window.innerWidth;
    const de = document.documentElement;
    const out = {
      innerWidth: vw,
      scrollWidth: de.scrollWidth,
      scrollHeight: de.scrollHeight,
      title: document.title,
      h1s: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim().slice(0, 120)),
      headingOrder: [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => Number(h.tagName[1])),
      overflow: [],
      brokenImages: [],
      emptyAlt: 0,
      buttons: document.querySelectorAll('button').length,
      links: document.querySelectorAll('a').length,
      inputs: document.querySelectorAll('input,select,textarea').length,
      smallTargets: [],
      clippedText: [],
      bodyText: document.body.innerText.slice(0, 2500),
    };
    const all = [...document.querySelectorAll('body *')];
    for (const el of all) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if ((r.right > vw + 2 || r.left < -2) && out.overflow.length < 25) {
        const sec = el.closest('section');
        out.overflow.push({
          tag: el.tagName.toLowerCase(),
          cls: String(el.className || '').slice(0, 120),
          text: (el.textContent || '').trim().slice(0, 80),
          left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width),
          section: sec ? String(sec.className || '').slice(0, 60) : null,
        });
      }
      if (el.tagName === 'IMG') {
        if (!el.getAttribute('alt')) out.emptyAlt++;
        if (el.complete && el.naturalWidth === 0 && out.brokenImages.length < 12) out.brokenImages.push(el.currentSrc || el.src);
      }
      if (vw <= 768 && (el.tagName === 'BUTTON' || el.tagName === 'A' || el.getAttribute('role') === 'button')) {
        if ((r.width < 40 || r.height < 40) && out.smallTargets.length < 20) {
          out.smallTargets.push({ tag: el.tagName.toLowerCase(), text: (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height) });
        }
      }
      if (cs.textOverflow === 'ellipsis' || cs.overflow === 'hidden') {
        if (el.scrollWidth > el.clientWidth + 4 && el.clientWidth > 0 && out.clippedText.length < 12) {
          out.clippedText.push({ tag: el.tagName.toLowerCase(), text: (el.textContent || '').trim().slice(0, 60), scrollW: el.scrollWidth, clientW: el.clientWidth });
        }
      }
    }
    return out;
  }).catch((e) => ({ evalError: String(e).slice(0, 200) }));

  const shot = `routes_${route}_${vp.name}.png`;
  await page.screenshot({ path: path.join(SHOTS, shot), fullPage: vp.name !== 'tablet' }).catch(() => {});

  page.off('console', onConsole);
  page.off('pageerror', onPageError);
  page.off('response', onResponse);
  page.off('requestfailed', onFailed);

  return {
    route, viewport: vp.name, url, loadMs: Date.now() - started, navError,
    shot, consoleErrors: consoleMsgs, networkFailures: failures.slice(0, 20), ...data,
  };
}

for (const route of ROUTES) {
  for (const vp of VIEWPORTS) {
    const page = await ctx.newPage();
    const res = await auditPage(page, route, vp);
    results.push(res);
    console.log(`${route} @${vp.name}: h=${res.scrollHeight} sw=${res.scrollWidth}/${res.innerWidth} console=${res.consoleErrors.length} net=${res.networkFailures.length} overflow=${res.overflow?.length ?? '?'}`);
    await page.close().catch(() => {});
  }
}

fs.writeFileSync(path.join(OUT, 'json', 'routes-audit.json'), JSON.stringify(results, null, 1));
console.log('DONE', results.length);
process.exit(0);