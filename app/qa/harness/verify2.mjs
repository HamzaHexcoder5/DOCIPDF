import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const { PDFDocument } = require('D:/QA/hay-pdf (3)/node_modules/pdf-lib');
const BASE = 'https://hay-pdf.ai.studio';
const out = []; const rec = (o) => { out.push(o); console.log(JSON.stringify(o).slice(0, 320)); };
const b = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });
const p = await ctx.newPage(); p.setDefaultTimeout(90000);
const writes = [];
p.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('firestore') && (r.postData() || '').includes('publicConsent')) writes.push(r.postData().slice(0, 2000)); });
let dl = [];
p.on('download', (d) => { const pp = 'D:/QA/hay-pdf (3)/qa/artifacts3/downloads/' + Date.now() + '_' + d.suggestedFilename(); const s = d.saveAs(pp).catch(() => {}); dl.push({ path: pp, saved: s }); });

// consent state + payload
await p.goto(`${BASE}/?page=reviews`, { waitUntil: 'commit', timeout: 90000 });
await p.waitForTimeout(4000);
const cb = p.locator('input[type=checkbox]').first();
const before = await cb.isChecked().catch(() => null);
await cb.uncheck({ force: true }).catch(() => {});
const afterUncheck = await cb.isChecked().catch(() => null);
await p.getByPlaceholder('e.g. Ananya S.').fill('QA Consent');
await p.getByPlaceholder('you@example.com').fill('qa.audit.test@example.com');
await p.getByPlaceholder('Brief summary of your experience').fill('QA consent audit');
await p.getByPlaceholder('Share what worked well or what we can improve...').fill('Testing publication consent handling.');
await p.locator('button[type=submit]').first().click();
await p.waitForTimeout(6000);
rec({ test: 'consent', before, afterUncheck, toast: await p.locator('[role=status]').first().textContent().catch(() => null), inline: await p.locator('text=/review has been received/i').count(), wrote: writes.map((w) => decodeURIComponent(w).match(/"publicConsent":\{[^}]+\}/)?.[0] || w.slice(0, 80)) });

// crop boxes
await p.goto(`${BASE}/?page=tool-workspace&tool=crop-pages`, { waitUntil: 'commit', timeout: 90000 });
await p.waitForTimeout(3000);
await p.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-1page.pdf');
await p.waitForTimeout(2500);
await p.locator('input[type=number]').first().fill('24');
await p.locator('button', { hasText: /^Run / }).first().click();
await p.waitForTimeout(4500);
dl = []; await p.locator('button', { hasText: /^Download / }).first().click().catch(() => {});
for (let i = 0; i < 30 && !dl.length; i++) await p.waitForTimeout(250);
let boxes = null;
if (dl[0]) { await dl[0].saved; try { const d = await PDFDocument.load(fs.readFileSync(dl[0].path)); const pg = d.getPage(0); boxes = { media: pg.getMediaBox(), crop: pg.getCropBox() }; } catch { boxes = 'bad'; } }
rec({ test: 'crop-boxes', boxes, summary: (await p.textContent('body')).match(/Cropped[\s\S]{0,50}/)?.[0] });

fs.writeFileSync('D:/QA/hay-pdf (3)/qa/artifacts3/evidence/verify2.json', JSON.stringify(out, null, 1));
await b.close(); process.exit(0);
