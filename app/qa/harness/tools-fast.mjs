import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.QA_BASE || 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts';
const SHOTS = path.join(OUT, 'tools');
const LOG = path.join(OUT, 'json', 'tools-fast.log');
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
fs.mkdirSync(SHOTS, { recursive: true });
const log = (s) => { fs.appendFileSync(LOG, s + '\n'); console.log(s); };

const tools = JSON.parse(fs.readFileSync(path.join(OUT, 'json', 'tools.json'), 'utf8'));
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
const list = ONLY ? tools.filter((t) => ONLY.includes(t.id)) : tools;

const AI_TOOLS = new Set(['ocr-scanned-pdf', 'searchable-pdf', 'scanned-pdf-to-word', 'multilingual-ocr', 'extract-text-images', 'review-uncertain-ocr']);
const DOCX_TOOLS = new Set(['word-to-pdf', 'excel-to-pdf', 'powerpoint-to-pdf']);
const IMAGE_TOOLS = new Set(['jpg-to-pdf', 'png-to-pdf']);
const MULTI = new Set(['merge-pdf', 'compare-pdfs', 'visual-layout-diff']);
const NO_FILE = new Set(['text-to-pdf', 'html-to-pdf', 'generate-reports']);

const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = browser.contexts()[0];
const page = await ctx.newPage();
page.setDefaultTimeout(10000);
await page.setViewportSize({ width: 1440, height: 900 });
await page.addInitScript(() => {
  try { localStorage.setItem('hay_pdf_guest_uses', '0'); sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {}
});

const results = [];
let current = null;
const consoleMsgs = [];
const netFails = [];
page.on('console', (m) => { if (m.type() === 'error' && current) current.console.push(m.text().slice(0, 300)); });
page.on('pageerror', (e) => { if (current) current.console.push('pageerror: ' + String(e).slice(0, 300)); });
page.on('response', (r) => { if (r.status() >= 400 && !r.url().includes('firestore')) { netFails.push({ status: r.status(), url: r.url().slice(0, 160), tool: current?.id }); if (current) current.net.push({ status: r.status(), url: r.url().replace(BASE, '').slice(0, 160) }); } });

for (const tool of list) {
  current = { id: tool.id, name: tool.name, category: tool.category, supported: tool.supported, console: [], net: [] };
  const t0 = Date.now();
  try {
    await page.goto(`${BASE}/?page=tool-workspace&tool=${tool.id}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForSelector('h1', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(700);
    current.h1 = (await page.locator('h1').first().textContent().catch(() => '')) || '';
    if (!tool.supported) {
      current.status = 'unsupported-rendered';
    } else {
      if (!NO_FILE.has(tool.id)) {
        const f = IMAGE_TOOLS.has(tool.id) ? (tool.id === 'jpg-to-pdf' ? 'tiny.jpg' : 'tiny.png') : 'hay-test-3page.pdf';
        const input = page.locator('input[type=file]').first();
        if (MULTI.has(tool.id)) await input.setInputFiles([path.join(FIX, f), path.join(FIX, 'hay-test-2page-b.pdf')]);
        else await input.setInputFiles(path.join(FIX, f));
        await page.waitForTimeout(1200);
        current.uploadAlert = await page.locator('[role=alert]').first().textContent({ timeout: 800 }).catch(() => null);
      }
      if (AI_TOOLS.has(tool.id)) {
        current.status = 'ai-skipped';
      } else {
        const runBtn = page.locator('button', { hasText: /^Run / }).first();
        await runBtn.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {});
        if (!(await runBtn.isVisible().catch(() => false))) {
          current.status = 'no-run-button';
        } else {
          await runBtn.click({ timeout: 6000 }).catch(() => {});
          const deadline = Date.now() + 25000;
          let state = 'timeout';
          while (Date.now() < deadline) {
            if (await page.locator('text=Result Ready').count()) { state = 'ready'; break; }
            if (await page.locator('[role=alert]').count()) { state = 'alert'; break; }
            await page.waitForTimeout(250);
          }
          current.state = state;
          current.error = await page.locator('[role=alert]').first().textContent({ timeout: 600 }).catch(() => null);
          current.summary = await page.locator('p', { hasText: /Merged|Split|Extracted|Deleted|Reordered|Duplicated|Applied|Cropped|Added|Reversed|Removed|Compressed|Converted|Generated|Inspection|Flattened|Cleaned|Restored/i }).first().textContent({ timeout: 600 }).catch(() => null);
          current.status = state === 'ready' ? 'processed' : state === 'alert' ? 'error' : 'timeout';
          if (state !== 'ready') await page.screenshot({ path: path.join(SHOTS, `${tool.id}-issue.png`) }).catch(() => {});
        }
      }
    }
  } catch (e) {
    current.status = 'exception';
    current.exception = String(e).slice(0, 200);
    await page.screenshot({ path: path.join(SHOTS, `${tool.id}-exc.png`) }).catch(() => {});
  }
  current.ms = Date.now() - t0;
  results.push(current);
  log(`${tool.id}: ${current.status} | ${(current.error || current.uploadAlert || current.exception || '').slice(0, 90)} | ${current.ms}ms | console=${current.console.length} net=${current.net.length}`);
}

fs.writeFileSync(path.join(OUT, 'json', 'tools-sweep.json'), JSON.stringify(results, null, 1));
const summary = results.reduce((a, r) => ((a[r.status] = (a[r.status] || 0) + 1), a), {});
log('SUMMARY ' + JSON.stringify(summary));
process.exit(0);