import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.QA_BASE || 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts';
const SHOTS = path.join(OUT, 'functional');
const DL = path.join(OUT, 'downloads');
fs.mkdirSync(SHOTS, { recursive: true });
let browser;
for (let i = 0; i < 6; i++) { try { browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); break; } catch { await new Promise((r) => setTimeout(r, 4000)); } }
const ctx = browser.contexts()[0];
const page = await ctx.newPage();
page.setDefaultTimeout(15000);
await page.setViewportSize({ width: 1440, height: 900 });
await page.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); localStorage.setItem('hay_pdf_guest_uses', '0'); } catch {} });
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 350)); };
const net = [];
page.on('response', async (r) => {
  if (r.url().includes('/api/')) { let b = ''; try { b = (await r.text()).slice(0, 200); } catch {} net.push({ status: r.status(), url: r.url().replace(BASE, ''), body: b }); }
});
const downloads = [];
page.on('download', async (d) => { const p = path.join(DL, 'ai-' + d.suggestedFilename()); downloads.push(p); await d.saveAs(p).catch(() => {}); });

// DNA
await page.goto(`${BASE}/?page=document-dna`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-3page.pdf');
await page.waitForTimeout(12000);
const dnaBody = await page.textContent('body');
rec({
  test: 'document-dna', integrity: dnaBody.match(/Integrity Score[\s\S]{0,30}/)?.[0], aiError: dnaBody.match(/AI note:[^.]{0,160}/)?.[0] || null,
  hasRepairs: await page.locator('text=/Select Verified Repairs/').count(), passportBtn: await page.locator('button', { hasText: /Passport/i }).count(),
  net: net.filter((n) => n.url.includes('/api/ai')).slice(-2),
});
await page.screenshot({ path: path.join(SHOTS, 'dna-analysis.png'), fullPage: false });

// Privacy Radar
await page.goto(`${BASE}/?page=privacy-radar`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-3page.pdf');
await page.waitForTimeout(12000);
const body = await page.textContent('body');
rec({
  test: 'privacy-radar',
  findings: (body.match(/(priya|555-0194|DE8937|Finding|sensitive|detected)[\s\S]{0,200}/i) || [''])[0].slice(0, 220),
  redactBtn: await page.locator('button', { hasText: /Redact|Remove/i }).count(),
  net: net.filter((n) => n.url.includes('/api/ai/privacy')).slice(-2),
});
await page.screenshot({ path: path.join(SHOTS, 'privacy-radar.png'), fullPage: false });
const confirm = page.locator('button', { hasText: /Confirm|Redact Selected|Apply/i }).first();
if (await confirm.isVisible().catch(() => false)) {
  await confirm.click().catch(() => {});
  await page.waitForTimeout(4000);
  const dl = page.locator('button', { hasText: /^Download / }).first();
  if (await dl.isVisible().catch(() => false)) { await dl.click().catch(() => {}); await page.waitForTimeout(2500); }
  rec({ test: 'privacy-radar-redact', downloads: downloads.slice(), bodySnippet: (await page.textContent('body')).match(/redacted[\s\S]{0,120}/i)?.[0] });
  await page.screenshot({ path: path.join(SHOTS, 'privacy-radar-redacted.png') });
}

// Document Rescue with corrupt pdf
await page.goto(`${BASE}/?page=document-rescue`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/corrupt.pdf');
await page.waitForTimeout(12000);
rec({ test: 'document-rescue-corrupt', body: (await page.textContent('body')).match(/(recover|rescue|repair|invalid|error)[\s\S]{0,180}/i)?.[0], net: net.filter((n) => n.url.includes('rescue')).slice(-2) });
await page.screenshot({ path: path.join(SHOTS, 'rescue-corrupt.png') });

// Layout Memory
await page.goto(`${BASE}/?page=layout-memory`, { waitUntil: 'load' });
await page.waitForTimeout(1200);
rec({ test: 'layout-memory-guest', buttons: (await page.locator('main button').allTextContents()).slice(0, 10), inputs: await page.locator('main input[type=file]').count() });
await page.screenshot({ path: path.join(SHOTS, 'layout-memory.png') });

// Human review
await page.goto(`${BASE}/?page=human-review`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
rec({ test: 'human-review-guest', signInPrompt: await page.locator('text=/Sign in/i').count(), buttons: (await page.locator('main button').allTextContents()).slice(0, 8), price: (await page.textContent('body')).match(/₹[\d,]+|\\$[\d.]+/g)?.slice(0, 5) });
await page.screenshot({ path: path.join(SHOTS, 'human-review.png') });

// Admin gate
await page.goto(`${BASE}/?page=admin`, { waitUntil: 'load' });
await page.waitForTimeout(2500);
rec({ test: 'admin-guest', h1: await page.locator('h1').first().textContent().catch(() => null), text: (await page.textContent('body')).match(/(admin|sign in|restricted|access)[\s\S]{0,120}/i)?.[0] });
await page.screenshot({ path: path.join(SHOTS, 'admin-guest.png') });

fs.writeFileSync(path.join(OUT, 'json', 'functional-ai.json'), JSON.stringify({ res, net }, null, 1));
await page.close();
process.exit(0);