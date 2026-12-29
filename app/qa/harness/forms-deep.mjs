import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const BASE = 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts3/forms';
fs.mkdirSync(OUT, { recursive: true });
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 300)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
const net = [];
page.on('request', (r) => {
  if (r.method() === 'POST' && (r.url().includes('firestore') || r.url().includes('/api/'))) {
    let body = '';
    try { body = (r.postData() || '').slice(0, 700); } catch {}
    net.push({ url: r.url().split('?')[0].slice(0, 120), body });
  }
});
const shot = async (n) => { await page.waitForTimeout(300); await page.screenshot({ path: path.join(OUT, n), timeout: 20000, animations: 'disabled' }); };
const nativeInvalid = async () => page.evaluate(() => {
  const f = document.querySelector('form');
  if (!f) return null;
  const inv = [...f.querySelectorAll(':invalid')].map((e) => ({ id: e.id, name: e.name, type: e.type, msg: e.validationMessage }));
  return { valid: f.checkValidity(), invalid: inv };
});

// ---------------- REVIEWS ----------------
await page.goto(`${BASE}/?page=reviews`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);
const rv = {};
rv.consent = await page.evaluate(() => { const c = [...document.querySelectorAll('input[type=checkbox]')]; return c.map((x) => ({ id: x.id, checked: x.checked, required: x.required })); });
rv.ratingDefault = await page.evaluate(() => document.body.innerText.match(/\d \/ 5/)?.[0]);
// click 2 stars
const stars = page.locator('button[aria-label*="star" i], button[aria-label*="rating" i], button[aria-label*="out of 5" i]');
rv.starButtons = await stars.count();
if (rv.starButtons >= 2) {
  await stars.nth(1).click();
  await page.waitForTimeout(400);
  rv.ratingAfter2 = await page.evaluate(() => document.body.innerText.match(/\d \/ 5/)?.[0]);
}
// invalid email + empty
await page.getByPlaceholder('e.g. Ananya S.').fill('QA Audit');
await page.getByPlaceholder('you@example.com').fill('bad-email');
await page.getByPlaceholder('Brief summary of your experience').fill('QA AUDIT TEST - ignore');
await page.getByPlaceholder('Share what worked well or what we can improve...').fill('Automated audit demonstration.');
await page.locator('button[type=submit]').first().click();
await page.waitForTimeout(800);
rv.invalidSubmit = await nativeInvalid();
// valid submit
net.length = 0;
await page.getByPlaceholder('you@example.com').fill('qa.audit.test@example.com');
await page.locator('button[type=submit]').first().click();
await page.waitForTimeout(5000);
rv.valid = {
  inline: await page.locator('text=/review has been received|awaiting admin moderation/i').count(),
  toast: await page.locator('[role=status]').first().textContent().catch(() => null),
  alert: await page.locator('[role=alert]').first().textContent().catch(() => null),
  stillOnForm: await page.getByPlaceholder('you@example.com').inputValue().catch(() => null),
  posts: net.slice(),
};
await shot('reviews-after-valid.png');
// duplicate within 60s
await page.locator('button[type=submit]').first().click();
await page.waitForTimeout(2500);
rv.duplicate = { toast: await page.locator('[role=status]').first().textContent().catch(() => null), inline: await page.locator('text=/received/i').count() };
// sort dropdown
const sort = page.locator('#review-sort');
if (await sort.count()) {
  rv.sortOptions = await sort.locator('option').allTextContents();
  await sort.selectOption('highest');
  await page.waitForTimeout(800);
  rv.titlesHighest = await page.locator('article h2, article h3').allTextContents().catch(() => []);
}
rec({ test: 'reviews', ...rv });

// ---------------- CONTACT ----------------
await page.goto(`${BASE}/?page=contact`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
const c = {};
c.dropdowns = await page.evaluate(() => [...document.querySelectorAll('select')].map((s) => ({ id: s.id, options: s.options.length, first: s.options[0]?.text, last: s.options[s.options.length - 1]?.text })));
// field limits
await page.fill('#contact-name', 'x'.repeat(150));
c.nameLen = await page.evaluate(() => document.querySelector('#contact-name').value.length);
await page.fill('#contact-subject', 'y'.repeat(250));
c.subjLen = await page.evaluate(() => document.querySelector('#contact-subject').value.length);
// whitespace-only name
await page.fill('#contact-name', '   ');
await page.fill('#contact-email', 'qa.audit.test@example.com');
await page.fill('#contact-country', 'India');
await page.fill('#contact-subject', 'QA whitespace test');
await page.fill('#contact-requirement', 'Whitespace-only name test for audit.');
net.length = 0;
await page.locator('button[type=submit]').click();
await page.waitForTimeout(4500);
c.whitespaceSubmit = { confirmation: await page.locator('text=/stored securely/i').count(), alert: await page.locator('[role=alert]').first().textContent().catch(() => null), toast: await page.locator('[role=status]').first().textContent().catch(() => null), posts: net.slice(0, 3) };
await shot('contact-whitespace.png');
// invalid-ish email a@b
await page.fill('#contact-name', 'QA Audit');
await page.fill('#contact-email', 'a@b');
await page.fill('#contact-subject', 'QA email test');
await page.fill('#contact-requirement', 'Email without TLD test.');
net.length = 0;
await page.locator('button[type=submit]').click();
await page.waitForTimeout(4500);
c.emailNoTld = { confirmation: await page.locator('text=/stored securely/i').count(), alert: await page.locator('[role=alert]').first().textContent().catch(() => null), posts: net.slice(0, 3) };
// dropdown selections last option + submit payload
const cat = page.locator('#contact-category'); const pri = page.locator('#contact-priority'); const tool = page.locator('#contact-tool');
await cat.selectOption({ index: 7 }); await pri.selectOption('Urgent'); await tool.selectOption({ index: 5 });
await page.fill('#contact-name', 'QA Dropdown'); await page.fill('#contact-email', 'qa.audit.test@example.com');
await page.fill('#contact-subject', 'QA dropdown payload'); await page.fill('#contact-requirement', 'Checking selected values reach the request payload.');
net.length = 0;
await page.locator('button[type=submit]').click();
await page.waitForTimeout(4500);
c.dropdownPayload = net.slice(0, 2);
rec({ test: 'contact', ...c });

// ---------------- HUMAN REVIEW ----------------
await page.goto(`${BASE}/?page=human-review`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1800);
const h = {};
h.selects = await page.evaluate(() => [...document.querySelectorAll('select')].map((s) => ({ id: s.id, options: [...s.options].map((o) => o.text).slice(0, 6), count: s.options.length })));
h.buttons = (await page.locator('main button').allTextContents()).slice(0, 10);
await page.locator('#human-review-instructions').fill('Please check margins and table alignment thoroughly.');
const consent = page.locator('input[type=checkbox]').first();
if (!(await consent.isChecked().catch(() => true))) await consent.check().catch(() => {});
net.length = 0;
await page.locator('button', { hasText: /Confirm & Submit Human Review Order/i }).first().click();
await page.waitForTimeout(2500);
h.submitGuest = { toast: await page.locator('[role=status]').first().textContent().catch(() => null), alert: await page.locator('[role=alert]').first().textContent().catch(() => null), popup: false, body: (await page.textContent('body')).match(/(sign in|required|upload|please)[\s\S]{0,120}/i)?.[0]?.slice(0, 160) };
await shot('human-review-submit.png');
rec({ test: 'human-review', ...h });

fs.writeFileSync(path.join(OUT, 'forms.json'), JSON.stringify(res, null, 1));
await browser.close();
process.exit(0);