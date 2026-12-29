import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.QA_BASE || 'https://hay-pdf.ai.studio';
const EV = 'D:/QA/hay-pdf (3)/qa/artifacts/evidence';
fs.mkdirSync(EV, { recursive: true });
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 200)); };

let browser;
for (let i = 0; i < 6; i++) { try { browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); break; } catch { await new Promise((r) => setTimeout(r, 4000)); } }
const ctx = browser.contexts()[0];
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
await page.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });

const scrollThrough = async (steps = 8) => {
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let i = 1; i <= steps; i++) {
    await page.evaluate((y) => window.scrollTo(0, y), Math.round((h * i) / steps));
    await page.waitForTimeout(450);
  }
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(900);
};

// HOME desktop hero + sections
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'load' });
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(EV, 'home-hero-1440.png') });
await scrollThrough(10);
await page.screenshot({ path: path.join(EV, 'home-sections-1440-full.png'), fullPage: true });
await page.evaluate(() => window.scrollTo(0, 1400));
await page.waitForTimeout(800);
await page.screenshot({ path: path.join(EV, 'home-tools-section-1440.png') });

// HOME mobile
await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'load' });
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(EV, 'home-hero-375.png') });

// CTA close-up (contrast evidence)
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'load' });
await page.waitForTimeout(2000);
const cta = page.locator('button', { hasText: /^Upload PDF$/ }).first();
if (await cta.count()) {
  await cta.scrollIntoViewIfNeeded();
  await cta.screenshot({ path: path.join(EV, 'cta-upload-orange.png') });
  const style = await cta.evaluate((el) => { const cs = getComputedStyle(el); return { bg: cs.backgroundColor, color: cs.color, fs: cs.fontSize, fw: cs.fontWeight, h: el.getBoundingClientRect().height }; });
  rec({ test: 'cta-style', ...style });
}

// Footer mobile touch targets
await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'load' });
await page.waitForTimeout(2000);
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(EV, 'footer-375.png') });
const footerMetrics = await page.evaluate(() => {
  const btns = [...document.querySelectorAll('footer button')].slice(0, 30).map((b) => { const r = b.getBoundingClientRect(); return { t: (b.textContent || '').trim().slice(0, 24), w: Math.round(r.width), h: Math.round(r.height) }; });
  return btns;
});
rec({ test: 'footer-targets', footerMetrics: footerMetrics.slice(0, 8) });

// Contact 320 attachment overflow
await page.setViewportSize({ width: 320, height: 700 });
await page.goto(`${BASE}/?page=contact`, { waitUntil: 'load' });
await page.waitForTimeout(2200);
await page.evaluate(() => document.getElementById('contact-attachment')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(EV, 'contact-320-attachment.png') });
rec({ test: 'contact-320', sw: await page.evaluate(() => document.documentElement.scrollWidth) });

// Tools directory mobile
await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${BASE}/?page=tools`, { waitUntil: 'load' });
await page.waitForTimeout(2500);
await page.screenshot({ path: path.join(EV, 'tools-375-top.png') });
await page.evaluate(() => window.scrollTo(0, 800));
await page.waitForTimeout(900);
await page.screenshot({ path: path.join(EV, 'tools-375-cards.png') });

// Pricing comparison table mobile
await page.goto(`${BASE}/?page=pricing`, { waitUntil: 'load' });
await page.waitForTimeout(2500);
const tbl = page.locator('table').first();
await tbl.scrollIntoViewIfNeeded().catch(() => {});
await page.waitForTimeout(900);
const card = page.locator('table').first().locator('xpath=ancestor::div[contains(@class,"overflow")][1]');
await card.screenshot({ path: path.join(EV, 'pricing-table-375-card.png') }).catch(() => {});
await page.screenshot({ path: path.join(EV, 'pricing-table-375.png') });

// Tool workspace desktop full
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=tool-workspace&tool=edit-text`, { waitUntil: 'load' });
await page.waitForTimeout(2200);
await page.screenshot({ path: path.join(EV, 'workspace-edit-1440.png'), fullPage: true });

fs.writeFileSync('D:/QA/hay-pdf (3)/qa/artifacts/json/evidence-log.json', JSON.stringify(res, null, 1));
await page.close();
process.exit(0);