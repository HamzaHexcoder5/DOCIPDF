import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.QA_BASE || 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts';
const SHOTS = path.join(OUT, 'functional');
fs.mkdirSync(SHOTS, { recursive: true });
const res = [];
const shot = async (page, name) => page.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: false }).catch(() => {});
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 400)); };

let browser;
for (let i = 0; i < 6; i++) {
  try { browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); break; } catch (e) { console.log('connect retry', i + 1, e.message.slice(0, 60)); await new Promise((r) => setTimeout(r, 4000)); }
}
if (!browser) throw new Error('CDP connect failed');
const ctx = browser.contexts()[0];
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
const consoleMsgs = [];
const net = [];
page.on('console', (m) => { if (m.type() === 'error') consoleMsgs.push(m.text().slice(0, 500)); });
page.on('pageerror', (e) => consoleMsgs.push('pageerror: ' + String(e).slice(0, 500)));
page.on('response', async (r) => {
  if (r.url().includes('/api/') && r.status() >= 400) {
    let body = '';
    try { body = (await r.text()).slice(0, 300); } catch {}
    net.push({ status: r.status(), url: r.url().replace(BASE, ''), body });
  }
});

// ---------- CONTACT FORM ----------
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=contact`, { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(2500);
await shot(page, 'contact-initial');

// empty submit -> native validation
await page.locator('button[type=submit]').click();
await page.waitForTimeout(700);
const emptyValidity = await page.evaluate(() => {
  const f = document.querySelector('form');
  const inv = f ? [...f.querySelectorAll(':invalid')].map((el) => el.id) : [];
  return { invalid: inv, valid: f?.checkValidity() };
});
rec({ test: 'contact-empty-submit', ...emptyValidity });

// invalid email
await page.fill('#contact-name', 'QA Test');
await page.fill('#contact-email', 'not-an-email');
await page.fill('#contact-country', 'India');
await page.fill('#contact-subject', 'QA validation');
await page.fill('#contact-requirement', 'Testing invalid email handling.');
const emailValidity = await page.evaluate(() => document.querySelector('#contact-email')?.validity?.valid);
await page.locator('button[type=submit]').click();
await page.waitForTimeout(600);
rec({ test: 'contact-invalid-email', emailValid: emailValidity, submitted: (await page.locator('text=/REQ-/').count()) });
await shot(page, 'contact-invalid-email');

// valid submit (clearly marked QA data)
await page.fill('#contact-email', 'qa.audit.test@example.com');
await page.fill('#contact-subject', 'QA AUDIT TEST - please ignore');
await page.fill('#contact-requirement', 'Automated QA audit submission. This is a test record and can be deleted.');
const beforeReq = await page.locator('text=/REQ-/').count();
await page.locator('button[type=submit]').click();
await page.waitForTimeout(6000);
const validState = {
  confirmationVisible: await page.locator('text=/stored securely in the HAY PDF database/').count(),
  reqId: (await page.locator('text=/REQ-[A-Z0-9-]+/').first().textContent().catch(() => null)),
  alertMsg: await page.locator('[role=alert]').first().textContent().catch(() => null),
  toast: await page.locator('[role=status]').first().textContent().catch(() => null),
};
rec({ test: 'contact-valid-submit', ...validState, apiCalls: net.slice(-4) });
await shot(page, 'contact-valid-submit');

// double submit check (does button disable?)
await page.fill('#contact-name', 'QA Test');
await page.fill('#contact-email', 'qa.audit.test@example.com');
await page.fill('#contact-country', 'India');
await page.fill('#contact-subject', 'QA AUDIT DOUBLE CLICK');
await page.fill('#contact-requirement', 'Double click submission test.');
const btn = page.locator('button[type=submit]');
await btn.click();
const disabledDuring = await btn.isDisabled().catch(() => null);
await page.waitForTimeout(150);
await btn.click({ force: true }).catch(() => {});
await page.waitForTimeout(6000);
rec({ test: 'contact-double-submit', disabledAfterFirstClick: disabledDuring });
await shot(page, 'contact-double-submit');

// ---------- REVIEWS ----------
await page.goto(`${BASE}/?page=reviews`, { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(2500);
await shot(page, 'reviews-initial');
const reviewBtn = page.locator('button[type=submit]').first();
await reviewBtn.click();
await page.waitForTimeout(600);
rec({ test: 'review-empty-submit', invalidFields: await page.evaluate(() => { const f = document.querySelector('form'); return f ? [...f.querySelectorAll(':invalid')].map((e) => e.id || e.name) : []; }) });
await shot(page, 'reviews-empty-submit');

// fill review
const inputs = page.locator('form input');
const count = await inputs.count();
// name, email, title, ... identify by placeholder
await page.getByPlaceholder('e.g. Ananya S.').fill('QA Audit');
await page.getByPlaceholder('you@example.com').fill('qa.audit.test@example.com');
await page.getByPlaceholder('Brief summary of your experience').fill('QA AUDIT TEST - please ignore');
await page.getByPlaceholder('Share what worked well or what we can improve...').fill('Automated QA check of the review submission flow. This record can be deleted.');
await page.locator('button[type=submit]').first().click();
await page.waitForTimeout(5000);
rec({
  test: 'review-valid-submit',
  successVisible: await page.locator('text=/awaiting admin moderation|submitted for moderation/i').count(),
  alert: await page.locator('[role=alert]').first().textContent().catch(() => null),
  toast: await page.locator('[role=status]').first().textContent().catch(() => null),
  fieldsStillOnForm: { name: await page.getByPlaceholder('e.g. Ananya S.').inputValue().catch(() => null) },
});
await shot(page, 'reviews-valid-submit');

// ---------- AUTH POPUP ----------
await page.goto(`${BASE}/?page=login`, { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(2000);
await shot(page, 'login-page');
const popupPromise = page.waitForEvent('popup', { timeout: 15000 }).catch(() => null);
await page.locator('button', { hasText: /Continue with Google/i }).first().click();
const popup = await popupPromise;
if (popup) {
  await popup.waitForTimeout(3500);
  rec({ test: 'google-signin-popup', opened: true, url: popup.url().slice(0, 160), title: await popup.title().catch(() => '') });
  await popup.screenshot({ path: path.join(SHOTS, 'google-popup.png') }).catch(() => {});
  await popup.close().catch(() => {});
  await page.waitForTimeout(2000);
  rec({ test: 'google-signin-closed', toast: await page.locator('[role=status]').first().textContent().catch(() => null), url: page.url() });
} else {
  rec({ test: 'google-signin-popup', opened: false, console: consoleMsgs.slice(-3) });
}
await shot(page, 'login-after-popup');

// ---------- PRICING ----------
await page.goto(`${BASE}/?page=pricing`, { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(3000);
await shot(page, 'pricing-initial');
const currencySelect = page.locator('select').first();
rec({ test: 'pricing-currency-options', options: await currencySelect.locator('option').allTextContents().catch(() => []) });
await currencySelect.selectOption({ label: 'USD' }).catch(() => {});
await page.waitForTimeout(1500);
await shot(page, 'pricing-usd');
const prices = await page.locator('text=/\\$|USD/').allTextContents().catch(() => []);
rec({ test: 'pricing-currency-change', sample: prices.slice(0, 6) });

const buyBtns = page.locator('button', { hasText: /Buy|Purchase|Get Started|Choose|Upgrade/i });
rec({ test: 'pricing-buttons', count: await buyBtns.count(), texts: (await buyBtns.allTextContents()).slice(0, 10) });

fs.writeFileSync(path.join(OUT, 'json', 'functional-forms.json'), JSON.stringify({ res, consoleMsgs, net }, null, 1));
process.exit(0);