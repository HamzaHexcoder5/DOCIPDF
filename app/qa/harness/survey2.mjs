import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const BASE = 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts3/evidence';
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 280)); };

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });
const page = await ctx.newPage();
page.setDefaultTimeout(20000);
const logs = [];
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text().slice(0, 200)); });
const posts = [];
page.on('request', (r) => { if (r.method() === 'POST') posts.push(r.url().split('?')[0].slice(0, 120)); });

// 1) Reviews reliability x3
const reviewResults = [];
for (let i = 0; i < 3; i++) {
  await page.goto(`${BASE}/?page=reviews`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(2200);
  await page.getByPlaceholder('e.g. Ananya S.').fill('QA Audit ' + i);
  await page.getByPlaceholder('you@example.com').fill('qa.audit.test@example.com');
  await page.getByPlaceholder('Brief summary of your experience').fill('QA AUDIT TEST - ignore ' + i);
  await page.getByPlaceholder('Share what worked well or what we can improve...').fill('Automated audit run ' + i + ' for reliability check.');
  posts.length = 0;
  await page.locator('button[type=submit]').first().click();
  await page.waitForTimeout(8000);
  reviewResults.push({
    inline: await page.locator('text=/review has been received/i').count(),
    toast: await page.locator('[role=status]').first().textContent().catch(() => null),
    alert: await page.locator('[role=alert]').first().textContent().catch(() => null),
    posts: posts.slice(),
    consent: await page.locator('input[type=checkbox]').first().isChecked().catch(() => null),
  });
}
rec({ test: 'reviews-reliability', reviewResults, console: logs.slice(-3) });

// screenshot if any success
if (reviewResults.some((r) => r.inline || r.toast)) {
  await page.screenshot({ path: path.join(OUT, 'N4b-reviews-confirm.png'), animations: 'disabled' });
}

// 2) Search no-results state
await page.goto(`${BASE}/?page=tools`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2000);
const search = page.locator('input[placeholder*="Search" i]').first();
await search.fill('zzzznotatool');
await page.waitForTimeout(1200);
rec({ test: 'search-empty', body: (await page.textContent('body')).match(/(no tools|no results|nothing found|0 tools)[\s\S]{0,120}/i)?.[0] || null, cards: await page.locator('text=Launch tool').count() });
await page.screenshot({ path: path.join(OUT, 'search-empty.png'), animations: 'disabled' });
await search.fill('merge');
await page.waitForTimeout(1000);
await page.screenshot({ path: path.join(OUT, 'search-merge.png'), animations: 'disabled' });

// 3) Human review currency change effect
await page.goto(`${BASE}/?page=human-review`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2200);
const before = (await page.textContent('body')).match(/₹[\d,]+/g)?.slice(0, 4);
const hrSel = page.locator('#footer-currency');
await hrSel.selectOption('USD').catch(() => {});
await page.waitForTimeout(1500);
const after = (await page.textContent('body')).match(/₹[\d,]+|\$[\d.,]+/g)?.slice(0, 5);
rec({ test: 'human-review-currency', before, after });

// 4) Edit page out-of-range with queued action
await page.goto(`${BASE}?page=tool-workspace&tool=add-text`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(2500);
await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'hay-test-1page.pdf'));
await page.waitForTimeout(2200);
await page.locator('input[placeholder*="Text" i]').first().fill('QA STAMP');
await page.locator('button', { hasText: /^Queue / }).first().click().catch(() => {});
await page.waitForTimeout(500);
const num = page.locator('input[type=number]').first();
await num.fill('99'); await num.blur();
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(5000);
rec({ test: 'edit-page-99', ready: await page.locator('text=Result Ready').count(), alert: await page.locator('[role=alert]').first().textContent().catch(() => null), summary: (await page.textContent('body')).match(/Applied[\s\S]{0,80}/)?.[0] });

// 5) contact minlength natively blocked
await page.goto(`${BASE}/?page=contact`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(1800);
await page.fill('#contact-name', 'QA'); await page.fill('#contact-email', 'qa.audit.test@example.com');
await page.fill('#contact-country', 'India'); await page.fill('#contact-subject', 'x');
await page.fill('#contact-requirement', 'abc');
await page.locator('button[type=submit]').click();
await page.waitForTimeout(600);
const inv = await page.evaluate(() => [...document.querySelectorAll('form :invalid')].map((e) => ({ id: e.id, msg: e.validationMessage })));
rec({ test: 'contact-minlength', invalid: inv });

fs.writeFileSync(path.join(OUT, 'survey2.json'), JSON.stringify(res, null, 1));
await browser.close();
process.exit(0);