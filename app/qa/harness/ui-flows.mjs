import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';

const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const JSZip = require('D:/QA/hay-pdf (3)/node_modules/jszip');

const BASE = process.env.QA_BASE || 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts';
const SHOTS = path.join(OUT, 'functional');
const DL = path.join(OUT, 'downloads');
let browser;
for (let i = 0; i < 6; i++) { try { browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); break; } catch { await new Promise((r) => setTimeout(r, 4000)); } }
const ctx = browser.contexts()[0];
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
await page.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 400)); };
const downloads = [];
page.on('download', async (d) => { const p = path.join(DL, 'ui-' + d.suggestedFilename()); downloads.push({ name: d.suggestedFilename(), path: p }); await d.saveAs(p).catch(() => {}); });

// 1. tools directory
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=tools`, { waitUntil: 'load' });
await page.waitForTimeout(2500);
rec({
  test: 'tools-directory',
  cards: await page.locator('article, [class*="rounded-2xl"] button').count(),
  categories: (await page.locator('main').textContent()).match(/Organise PDF|Convert PDF|Compress PDF|Edit PDF|PDF Security|OCR|PDF Quality/g)?.slice(0, 10),
  searchPresent: await page.locator('input[placeholder*="Search" i]').count(),
});
const search = page.locator('input[placeholder*="Search" i]').first();
if (await search.isVisible().catch(() => false)) {
  await search.fill('merge');
  await page.waitForTimeout(1000);
  rec({ test: 'tools-search', results: await page.locator('text=/Merge PDF/').count() });
  await search.fill('');
  await page.waitForTimeout(500);
}
await page.screenshot({ path: path.join(SHOTS, 'tools-directory.png'), fullPage: false });

// 2. footer/nav link sweep
const linkTargets = [
  ['Platform', 'All PDF Tools', 'tools'],
];
const pages = ['about', 'faq', 'privacy', 'terms', 'refunds', 'security', 'blog', 'how-it-works', 'reviews', 'contact', 'pricing', 'document-dna', 'privacy-radar', 'layout-memory', 'human-review'];
const linkResults = [];
for (const p of pages) {
  await page.goto(`${BASE}/?page=home`, { waitUntil: 'load' });
  await page.waitForTimeout(800);
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(600);
  const labelMap = { about: 'About HAY PDF', faq: 'Help Centre', privacy: 'Privacy Policy', terms: 'Terms and Conditions', refunds: 'Refund Policy', security: 'Security', blog: 'Blog', 'how-it-works': 'How It Works', reviews: 'Customer Reviews', contact: 'Contact & Custom Requests', pricing: 'Pricing', 'document-dna': 'Document DNA', 'privacy-radar': 'Privacy Radar', 'layout-memory': 'Layout Memory', 'human-review': 'Human Review Service' };
  const btn = page.locator('footer button', { hasText: labelMap[p] }).first();
  if (await btn.count()) {
    await btn.click({ timeout: 5000 }).catch(() => {});
    await page.waitForTimeout(1400);
    linkResults.push({ target: p, url: page.url().split('?')[1], title: (await page.title()).slice(0, 50) });
  } else linkResults.push({ target: p, missing: true });
}
rec({ test: 'footer-links', linkResults });

// 3. mobile menu
await page.setViewportSize({ width: 375, height: 667 });
await page.goto(`${BASE}/?page=home`, { waitUntil: 'load' });
await page.waitForTimeout(2000);
const menuBtn = page.locator('button[aria-label*="menu" i]').first();
await menuBtn.click().catch(() => {});
await page.waitForTimeout(900);
rec({ test: 'mobile-menu', open: await page.locator('nav').count(), links: (await page.locator('header nav button').allTextContents()).slice(0, 14) });
await page.screenshot({ path: path.join(SHOTS, 'mobile-menu.png') });
await page.keyboard.press('Escape').catch(() => {});

// 4. language switching (RTL)
const langSelect = page.locator('header select').first();
rec({ test: 'language-options', count: await langSelect.locator('option').count() });
await langSelect.selectOption({ label: 'العربية' }).catch(async () => {
  const opts = await langSelect.locator('option').allTextContents();
  rec({ test: 'language-list', opts });
});
await page.waitForTimeout(1800);
rec({ test: 'arabic-rtl', dir: await page.evaluate(() => document.documentElement.getAttribute('dir')), bodyStart: (await page.textContent('body')).slice(0, 120), overflow: await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth })) });
await page.screenshot({ path: path.join(SHOTS, 'arabic-home-mobile.png') });
const langSelect2 = page.locator('header select').first();
await langSelect2.selectOption({ index: 0 }).catch(() => {});
await page.waitForTimeout(1000);

// 5. currency on pricing
await page.setViewportSize({ width: 1440, height: 900 });
await page.goto(`${BASE}/?page=pricing`, { waitUntil: 'load' });
await page.waitForTimeout(2500);
const pricesInr = (await page.textContent('body')).match(/₹[\d,]+/g)?.slice(0, 6);
await page.locator('footer select, header select').last().selectOption({ label: 'USD' }).catch(() => {});
await page.waitForTimeout(1800);
const pricesUsd = (await page.textContent('body')).match(/₹[\d,]+|\$[\d.,]+/g)?.slice(0, 8);
rec({ test: 'currency', pricesInr, pricesUsd });

// 6. checkout click as guest
const buy = page.locator('button', { hasText: /Buy 10 Credits|Choose Business Yearly/ }).first();
if (await buy.isVisible().catch(() => false)) {
  await buy.click().catch(() => {});
  await page.waitForTimeout(2500);
  rec({ test: 'checkout-guest', toast: await page.locator('[role=status]').first().textContent().catch(() => null), alert: await page.locator('[role=alert]').first().textContent().catch(() => null), dialog: await page.locator('[role=dialog]').first().textContent().catch(() => null), url: page.url() });
  await page.screenshot({ path: path.join(SHOTS, 'checkout-guest.png') });
}

// 7. cloud provider modal
await page.goto(`${BASE}/?page=tool-workspace&tool=merge-pdf`, { waitUntil: 'load' });
await page.waitForTimeout(1800);
const cloudBtns = await page.locator('main button').allTextContents();
rec({ test: 'dropzone-buttons', buttons: cloudBtns.slice(0, 8) });
const dropbox = page.locator('button', { hasText: /Dropbox|OneDrive|Google Drive/ }).first();
if (await dropbox.count()) {
  await dropbox.click().catch(() => {});
  await page.waitForTimeout(1500);
  rec({ test: 'cloud-modal', text: (await page.textContent('body')).match(/(Dropbox|OneDrive|Google Drive)[\s\S]{0,160}/)?.[0] });
  await page.screenshot({ path: path.join(SHOTS, 'cloud-modal.png') });
  await page.keyboard.press('Escape').catch(() => {});
}

// 8. edit queue (add-text)
await page.goto(`${BASE}/?page=tool-workspace&tool=add-text`, { waitUntil: 'load' });
await page.waitForTimeout(1600);
await page.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-1page.pdf');
await page.waitForTimeout(2500);
const textInput = page.locator('input[placeholder*="Text" i], input[placeholder*="comment" i], input[placeholder*="watermark" i]').first();
if (await textInput.isVisible().catch(() => false)) {
  await textInput.fill('APPROVED-QA');
  await page.locator('button', { hasText: /^Queue / }).first().click().catch(() => {});
  await page.waitForTimeout(700);
}
rec({ test: 'edit-queue', queued: await page.locator('text=/edit action/').count() });
await page.locator('button', { hasText: /^Run / }).first().click().catch(() => {});
await page.waitForTimeout(6000);
rec({ test: 'edit-add-text', ready: await page.locator('text=Result Ready').count(), alert: await page.locator('[role=alert]').first().textContent().catch(() => null) });
await page.screenshot({ path: path.join(SHOTS, 'edit-add-text.png') });

// 9. split with invalid range -> inspect zip
await page.goto(`${BASE}/?page=tool-workspace&tool=split-pdf`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-3page.pdf');
await page.waitForTimeout(2500);
const range = page.locator('input[type=text]').first();
await range.fill('abc');
await page.locator('button', { hasText: /^Run / }).first().click().catch(() => {});
await page.waitForTimeout(4500);
rec({ test: 'split-invalid-range', ready: await page.locator('text=Result Ready').count(), alert: await page.locator('[role=alert]').first().textContent().catch(() => null), summary: (await page.textContent('body')).match(/Split[\s\S]{0,80}/)?.[0] });
const dlSplit = page.locator('button', { hasText: /^Download / }).first();
if (await dlSplit.isVisible().catch(() => false)) { await dlSplit.click().catch(() => {}); await page.waitForTimeout(2500); }
const zipEntry = downloads.find((d) => d.name.endsWith('.zip'));
if (zipEntry) {
  const zip = await JSZip.loadAsync(fs.readFileSync(zipEntry.path));
  const files = Object.keys(zip.files).filter((f) => !zip.files[f].dir);
  rec({ test: 'split-zip-contents', files });
}
await page.screenshot({ path: path.join(SHOTS, 'split-invalid.png') });

// 10. merge with single file
await page.goto(`${BASE}/?page=tool-workspace&tool=merge-pdf`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-1page.pdf');
await page.waitForTimeout(2200);
await page.locator('button', { hasText: /^Run / }).first().click().catch(() => {});
await page.waitForTimeout(5000);
rec({ test: 'merge-single', ready: await page.locator('text=Result Ready').count(), alert: await page.locator('[role=alert]').first().textContent().catch(() => null), summary: (await page.textContent('body')).match(/Merged[\s\S]{0,60}/)?.[0] });
await page.screenshot({ path: path.join(SHOTS, 'merge-single.png') });

// 11. invalid tool id
await page.goto(`${BASE}/?page=tool-workspace&tool=does-not-exist`, { waitUntil: 'load' });
await page.waitForTimeout(1800);
rec({ test: 'invalid-tool-id', h1: await page.locator('h1').first().textContent().catch(() => null), url: page.url() });

fs.writeFileSync(path.join(OUT, 'json', 'functional-ui.json'), JSON.stringify({ res, downloads }, null, 1));
await page.close();
process.exit(0);