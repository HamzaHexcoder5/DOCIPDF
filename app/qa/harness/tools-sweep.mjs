import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.QA_BASE || 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts';
const SHOTS = path.join(OUT, 'tools');
const DL = path.join(OUT, 'downloads');
const LOG = path.join(OUT, 'json', 'tools-sweep.log');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(DL, { recursive: true });
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';

const log = (s) => fs.appendFileSync(LOG, s + '\n');
const tools = JSON.parse(fs.readFileSync(path.join(OUT, 'json', 'tools.json'), 'utf8'));
const LIMIT = Number(process.env.LIMIT || 0);
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const list = (ONLY ? tools.filter((t) => ONLY.includes(t.id)) : tools).slice(0, LIMIT || undefined);

const AI_TOOLS = new Set(['ocr-scanned-pdf', 'searchable-pdf', 'scanned-pdf-to-word', 'multilingual-ocr', 'extract-text-images', 'review-uncertain-ocr']);
const DOCX_TOOLS = new Set(['word-to-pdf', 'excel-to-pdf', 'powerpoint-to-pdf']);
const IMAGE_TOOLS = new Set(['jpg-to-pdf', 'png-to-pdf']);
const MULTI = new Set(['merge-pdf', 'compare-pdfs', 'visual-layout-diff']);

const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = browser.contexts()[0];
const results = [];

for (const tool of list) {
  const t0 = Date.now();
  const page = await ctx.newPage();
  page.setDefaultTimeout(12000);
  await page.setViewportSize({ width: 1440, height: 900 });
  const consoleMsgs = [];
  const failures = [];
  const downloads = [];
  page.on('console', (m) => { if (m.type() === 'error') consoleMsgs.push(m.text().slice(0, 400)); });
  page.on('pageerror', (e) => consoleMsgs.push('pageerror: ' + String(e).slice(0, 400)));
  page.on('response', (r) => { if (r.status() >= 400) failures.push({ status: r.status(), url: r.url().slice(0, 200) }); });
  page.on('download', (d) => { downloads.push(d.suggestedFilename()); d.cancel().catch(() => {}); });

  const rec = { id: tool.id, name: tool.name, category: tool.category, supported: tool.supported, acceptMime: tool.acceptMime };

  try {
    await page.goto(`${BASE}/?page=tool-workspace&tool=${tool.id}`, { waitUntil: 'load', timeout: 60000 });
    await page.waitForTimeout(1200);
    await page.evaluate(() => { try { localStorage.setItem('hay_pdf_guest_uses', '0'); sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });
    await page.reload({ waitUntil: 'load', timeout: 60000 });
    await page.waitForTimeout(1800);

    rec.h1 = (await page.locator('h1').first().textContent({ timeout: 5000 }).catch(() => '')) || '';

    if (!tool.supported) {
      rec.status = 'unsupported-rendered';
    } else {
      await page.screenshot({ path: path.join(SHOTS, `${tool.id}-upload.png`), fullPage: false });
      let upload = IMAGE_TOOLS.has(tool.id) ? (tool.id === 'jpg-to-pdf' ? 'tiny.jpg' : 'tiny.png') : (DOCX_TOOLS.has(tool.id) ? 'hay-test-1page.pdf' : 'hay-test-3page.pdf');
      const input = page.locator('input[type=file]').first();
      if (MULTI.has(tool.id)) await input.setInputFiles([path.join(FIX, upload), path.join(FIX, 'hay-test-2page-b.pdf')]);
      else await input.setInputFiles(path.join(FIX, upload));
      await page.waitForTimeout(2200);

      rec.uploadAlert = await page.locator('[role=alert]').first().textContent({ timeout: 1500 }).catch(() => null);
      rec.fileListed = await page.locator('text=/Selected File/').count();

      if (AI_TOOLS.has(tool.id)) {
        rec.status = 'ai-skipped';
      } else {
        const runBtn = page.locator('button', { hasText: /^Run / }).first();
        if (!(await runBtn.isVisible().catch(() => false))) {
          rec.status = 'no-run-button';
        } else {
          await runBtn.click({ timeout: 8000 });
          const deadline = Date.now() + 40000;
          let state = 'timeout';
          while (Date.now() < deadline) {
            if (await page.locator('text=Result Ready').count()) { state = 'ready'; break; }
            if (await page.locator('[role=alert]').count()) { state = 'alert'; break; }
            await page.waitForTimeout(500);
          }
          rec.resultReady = await page.locator('text=Result Ready').count();
          rec.errorText = await page.locator('[role=alert]').first().textContent({ timeout: 1000 }).catch(() => null);
          rec.state = state;
          if (state === 'ready') {
            const dlBtn = page.locator('button', { hasText: /^Download / }).first();
            if (await dlBtn.isVisible().catch(() => false)) {
              await dlBtn.click({ timeout: 5000 }).catch(() => {});
              await page.waitForTimeout(1200);
            }
          }
          rec.status = state === 'ready' ? 'processed' : (state === 'alert' ? 'error' : 'timeout');
        }
      }
    }
    rec.elapsedMs = Date.now() - t0;
    await page.screenshot({ path: path.join(SHOTS, `${tool.id}.png`), fullPage: false }).catch(() => {});
  } catch (e) {
    rec.status = 'exception';
    rec.exception = String(e).slice(0, 300);
    await page.screenshot({ path: path.join(SHOTS, `${tool.id}-exc.png`), fullPage: false }).catch(() => {});
  }
  rec.consoleErrors = consoleMsgs;
  rec.failures = failures.slice(0, 6);
  rec.downloads = downloads;
  results.push(rec);
  log(`${tool.id}: ${rec.status} | ready=${rec.resultReady ?? '-'} | err=${(rec.errorText || rec.uploadAlert || '').slice(0, 100)} | console=${consoleMsgs.length} net=${failures.length} | ${rec.elapsedMs}ms`);
  console.log(`${tool.id}: ${rec.status}`);
  await page.close().catch(() => {});
}

fs.writeFileSync(path.join(OUT, 'json', `tools-sweep${ONLY ? '-partial' : ''}.json`), JSON.stringify(results, null, 1));
const summary = results.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});
log('SUMMARY ' + JSON.stringify(summary));
console.log('SUMMARY', JSON.stringify(summary));
process.exit(0);