import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.QA_BASE || 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts/annot';
fs.mkdirSync(OUT, { recursive: true });
let browser;
for (let i = 0; i < 6; i++) { try { browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); break; } catch { await new Promise((r) => setTimeout(r, 4000)); } }
const ctx = browser.contexts()[0];
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
await page.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });

const highlight = async (selector, label, color = '#FF1A1A') => page.evaluate(({ selector, label, color }) => {
  document.querySelectorAll('[data-qa-hl]').forEach((el) => el.remove());
  const el = document.querySelector(selector);
  if (!el) return false;
  el.scrollIntoView({ block: 'center' });
  const r = el.getBoundingClientRect();
  const box = document.createElement('div');
  box.setAttribute('data-qa-hl', '1');
  box.style.cssText = `position:fixed;left:${Math.max(0, r.left - 6)}px;top:${Math.max(0, r.top - 6)}px;width:${r.width + 12}px;height:${r.height + 12}px;border:3px solid ${color};border-radius:6px;z-index:999999;pointer-events:none;box-shadow:0 0 0 3px rgba(255,255,255,.6)`;
  const tag = document.createElement('div');
  tag.setAttribute('data-qa-hl', '1');
  const top = Math.max(4, r.top - 34);
  tag.style.cssText = `position:fixed;left:${Math.max(6, r.left - 6)}px;top:${top}px;background:${color};color:#fff;font:700 12px/1.4 'Segoe UI',Arial;padding:4px 8px;border-radius:4px;z-index:1000000;pointer-events:none;white-space:nowrap`;
  tag.textContent = label;
  document.body.append(box, tag);
  return true;
}, { selector, label, color });

const shot = async (name) => { await page.waitForTimeout(400); await page.screenshot({ path: path.join(OUT, name) }); console.log('shot', name); };

// A1 contrast CTA
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'load' });
await page.waitForTimeout(2500);
await highlight('button', 'White on #FF5A0A = 3.12:1 (needs 4.5:1)');
await shot('A1-cta-contrast.png');

// A2 pricing hero card 375
await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${BASE}/?page=pricing`, { waitUntil: 'load' });
await page.waitForTimeout(2500);
await page.evaluate(() => window.scrollTo(0, 330));
await page.waitForTimeout(600);
await highlight('section div[class*="400847"]', 'Text clipped at 375px');
await shot('A2-pricing-card-clip.png');

// A3 pricing table 375
await page.goto(`${BASE}/?page=pricing`, { waitUntil: 'load' });
await page.waitForTimeout(2200);
const tbl = await page.locator('table').first().boundingBox();
await page.evaluate(() => document.querySelector('table')?.scrollIntoView({ block: 'center' }));
await page.waitForTimeout(800);
await highlight('table', '623px table in 375px viewport — 2 columns hidden');
await shot('A3-pricing-table-375.png');

// A4 contact 320 overflow
await page.setViewportSize({ width: 320, height: 700 });
await page.goto(`${BASE}/?page=contact`, { waitUntil: 'load' });
await page.waitForTimeout(2200);
await highlight('#contact-attachment', '326px input forces 367px page width');
await shot('A4-contact-320-overflow.png');

// A5 footer targets 375
await page.setViewportSize({ width: 375, height: 812 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'load' });
await page.waitForTimeout(2200);
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight - 900));
await page.waitForTimeout(800);
await highlight('footer button', '20px-high touch targets (min 24px)');
await shot('A5-footer-targets.png');

// A7 wrong type error
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=tool-workspace&tool=rotate-pages`, { waitUntil: 'load' });
await page.waitForTimeout(1600);
await page.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/not-a-pdf.txt');
await page.waitForTimeout(1200);
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(3500);
await highlight('[role=alert]', 'Raw parser error shown to user');
await shot('A7-wrong-type-error.png');

// A8 split invalid range
await page.goto(`${BASE}/?page=tool-workspace&tool=split-pdf`, { waitUntil: 'load' });
await page.waitForTimeout(1600);
await page.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-3page.pdf');
await page.waitForTimeout(2200);
await page.locator('input[type=text]').first().fill('abc');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(4000);
await highlight('text=Result Ready', 'Success claimed for invalid range → empty ZIP');
await shot('A8-split-invalid.png');

// A10 contact config exposure
await page.goto(`${BASE}/?page=contact`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.fill('#contact-name', 'QA Audit Demonstration');
await page.fill('#contact-email', 'qa.audit.test@example.com');
await page.fill('#contact-country', 'India');
await page.fill('#contact-subject', 'QA AUDIT TEST');
await page.fill('#contact-requirement', 'Demonstration submission for audit evidence.');
await page.locator('button[type=submit]').click();
await page.waitForTimeout(6000);
await highlight('text=Excel Sync:', 'Internal integration config exposed to customer');
await shot('A10-contact-config.png');

// A13 language attempt
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?lang=ar&page=home`, { waitUntil: 'load' });
await page.waitForTimeout(2500);
await shot('A13-arabic-ignored.png');

// A14 empty text-to-pdf
await page.goto(`${BASE}/?page=tool-workspace&tool=text-to-pdf`, { waitUntil: 'load' });
await page.waitForTimeout(1600);
await page.locator('textarea').first().fill('');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(3500);
await highlight('text=Result Ready', 'Blank PDF generated from empty editor');
await shot('A14-empty-text-pdf.png');

// A6 intro overlay at 320
await page.setViewportSize({ width: 320, height: 700 });
const p2 = await ctx.newPage();
await p2.setViewportSize({ width: 320, height: 700 });
await p2.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
await p2.waitForSelector('text=Skip intro', { timeout: 20000 }).catch(() => {});
await p2.waitForTimeout(500);
await p2.screenshot({ path: path.join(OUT, 'A6-intro-320.png') });
console.log('shot A6-intro-320.png');
await p2.close();

await page.close();
process.exit(0);