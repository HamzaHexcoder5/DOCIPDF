import { createRequire } from 'module';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');

const BASE = 'https://hay-pdf.ai.studio';
let browser;
for (let i = 0; i < 5; i++) { try { browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); break; } catch { await new Promise((r) => setTimeout(r, 3000)); } }
const ctx = browser.contexts()[0];
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
await page.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });

const probe = async (url, w, h, fn) => {
  await page.setViewportSize({ width: w, height: h });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForTimeout(2500);
  const r = await page.evaluate(fn);
  console.log(JSON.stringify({ url, w, h, r }));
  return r;
};

// Hero spacing + overlap + animations
await probe(`${BASE}/?page=home`, 1920, 1080, () => {
  const hdr = document.querySelector('header');
  const hero = document.querySelector('section');
  const eyebrow = [...document.querySelectorAll('p,span,div')].find((e) => /EVERY DOCUMENT\. PERFECTLY PREPARED/i.test(e.textContent || '') && e.children.length === 0);
  const h1 = document.querySelector('h1');
  const studio = [...document.querySelectorAll('div')].find((e) => /Intelligent Studio/.test(e.textContent || '') && e.getBoundingClientRect().width < 700 && e.getBoundingClientRect().height < 200);
  const rect = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
  const styl = (el) => { if (!el) return null; const cs = getComputedStyle(el); return { pad: cs.padding, pt: cs.paddingTop, mt: cs.marginTop, h: cs.height, minH: cs.minHeight, display: cs.display, align: cs.alignItems, justify: cs.justifyContent }; };
  const animated = [...document.querySelectorAll('*')].filter((e) => { const cs = getComputedStyle(e); return cs.animationName !== 'none' || (cs.backgroundImage.includes('gradient') && cs.position === 'absolute'); }).slice(0, 12).map((e) => ({ tag: e.tagName, cls: String(e.className).slice(0, 90), anim: getComputedStyle(e).animation, rect: rect(e) }));
  return {
    navBottom: rect(hdr)?.y + rect(hdr)?.h,
    heroRect: rect(hero), heroStyle: styl(hero),
    eyebrow: rect(eyebrow), h1: rect(h1),
    gapNavToEyebrow: rect(eyebrow) && rect(hdr) ? Math.round(rect(eyebrow).y - (rect(hdr).y + rect(hdr).h)) : null,
    studio: rect(studio), animated,
  };
});

await probe(`${BASE}/?page=home`, 375, 812, () => {
  const hdr = document.querySelector('header');
  const eyebrow = [...document.querySelectorAll('p,span,div')].find((e) => /EVERY DOCUMENT\. PERFECTLY PREPARED/i.test(e.textContent || '') && e.children.length === 0);
  const hr = hdr.getBoundingClientRect(); const er = eyebrow?.getBoundingClientRect();
  const hero = document.querySelector('section'); const cs = getComputedStyle(hero);
  return { navBottom: Math.round(hr.bottom), eyebrowTop: er ? Math.round(er.top) : null, gap: er ? Math.round(er.top - hr.bottom) : null, heroPad: cs.padding, heroMinH: cs.minHeight };
});

// DNA home card gap + tools overlap
await probe(`${BASE}/?page=home`, 1440, 900, () => {
  const card = [...document.querySelectorAll('div')].find((e) => /Launch Document DNA/.test(e.textContent || '') && e.getBoundingClientRect().width < 800 && e.getBoundingClientRect().width > 300);
  if (!card) return { card: null };
  const p = [...card.querySelectorAll('p')];
  const lastP = p[p.length - 1];
  const btn = [...card.querySelectorAll('button')].find((b) => /Launch Document DNA/.test(b.textContent || ''));
  const pr = lastP?.getBoundingClientRect(); const br = btn?.getBoundingClientRect();
  return { card: { w: Math.round(card.getBoundingClientRect().width), h: Math.round(card.getBoundingClientRect().height) }, lastPBottom: pr ? Math.round(pr.bottom) : null, btnTop: br ? Math.round(br.top) : null, gap: pr && br ? Math.round(br.top - pr.bottom) : null, cardPad: getComputedStyle(card).padding };
});

// Tools hero: check if decorations cover text
const toolsProbe = await probe(`${BASE}/?page=tools`, 1320, 900, () => {
  const p = [...document.querySelectorAll('p')].find((e) => /Search across 83 PDF/.test(e.textContent || ''));
  const r = p.getBoundingClientRect();
  const pts = [[r.left + 20, r.top + 8], [r.left + r.width / 2, r.top + 8], [r.right - 20, r.top + 8], [r.left + 20, r.bottom - 8]];
  const hits = pts.map(([x, y]) => { const el = document.elementFromPoint(x, y); return el ? { tag: el.tagName, cls: String(el.className).slice(0, 70), isText: el === p || p.contains(el) } : null; });
  const shapes = [...document.querySelectorAll('section div, section svg, section span')].filter((e) => { const cs = getComputedStyle(e); const b = e.getBoundingClientRect(); return b.width > 20 && b.height > 20 && (cs.position === 'absolute') && Math.abs(parseFloat(cs.opacity) - 1) > 0.001; }).slice(0, 15).map((e) => { const b = e.getBoundingClientRect(); return { tag: e.tagName, cls: String(e.className).slice(0, 80), x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height), z: getComputedStyle(e).zIndex, op: getComputedStyle(e).opacity }; });
  return { textRect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, hits, shapes };
});

// Pricing currency bar + table headers
await probe(`${BASE}/?page=pricing`, 1440, 900, () => {
  const label = [...document.querySelectorAll('*')].find((e) => /Checkout Currency:/.test(e.textContent || '') && e.children.length === 0);
  const bar = label?.closest('div')?.parentElement;
  const barR = bar?.getBoundingClientRect();
  const selects = [...document.querySelectorAll('select')].map((s) => { const r = s.getBoundingClientRect(); const cs = getComputedStyle(s); return { id: s.id, x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), border: cs.border, bg: cs.backgroundColor, font: cs.fontSize }; });
  const table = document.querySelector('table');
  const ths = table ? [...table.querySelectorAll('th')].map((th) => { const cs = getComputedStyle(th); const r = th.getBoundingClientRect(); return { t: th.textContent.trim(), w: Math.round(r.width), fs: cs.fontSize, fw: cs.fontWeight, color: cs.color, bg: cs.backgroundColor, ls: cs.letterSpacing }; }) : [];
  return { bar: barR ? { x: Math.round(barR.x), y: Math.round(barR.y), w: Math.round(barR.width), h: Math.round(barR.height) } : null, selects, ths, barHTML: bar ? bar.outerHTML.slice(0, 500) : null };
});

// Pricing table mobile fit
await probe(`${BASE}/?page=pricing`, 375, 812, () => {
  const table = document.querySelector('table'); const r = table.getBoundingClientRect();
  const wrap = table.closest('.overflow-x-auto') || table.parentElement;
  return { tableW: Math.round(r.width), viewport: innerWidth, wrapScrollW: wrap.scrollWidth, wrapClientW: wrap.clientWidth, wrapOverflow: getComputedStyle(wrap).overflowX };
});

await page.close();
process.exit(0);