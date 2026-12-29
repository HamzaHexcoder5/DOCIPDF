import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.QA_BASE || 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts';
const SHOTS = path.join(OUT, 'functional');
const DL = path.join(OUT, 'downloads');
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(DL, { recursive: true });
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
const res = [];
const rec = (o) => { res.push(o); console.log(JSON.stringify(o).slice(0, 300)); };

let browser;
for (let i = 0; i < 6; i++) {
  try { browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); break; } catch (e) { console.log('connect retry', i + 1, e.message.slice(0, 60)); await new Promise((r) => setTimeout(r, 4000)); }
}
if (!browser) throw new Error('CDP connect failed');
const ctx = browser.contexts()[0];
const page = await ctx.newPage();
page.setDefaultTimeout(12000);
await page.setViewportSize({ width: 1440, height: 900 });
const downloads = [];
page.on('download', async (d) => {
  const p = path.join(DL, 'edge-' + d.suggestedFilename());
  downloads.push({ name: d.suggestedFilename(), path: p });
  await d.saveAs(p).catch(() => {});
});

const goto = async (url) => {
  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForTimeout(1800);
};
const alertText = async () => page.locator('[role=alert]').first().textContent({ timeout: 1500 }).catch(() => null);
const upload = async (files) => page.locator('input[type=file]').first().setInputFiles(files.map((f) => path.join(FIX, f)));

// 1. wrong type
await goto(`${BASE}/?page=tool-workspace&tool=merge-pdf`);
await upload(['not-a-pdf.txt']);
await page.waitForTimeout(800);
rec({ test: 'upload-wrong-type', alert: await alertText() });
await page.screenshot({ path: path.join(SHOTS, 'upload-wrong-type.png') });

// 2. empty file
await upload(['empty.pdf']);
await page.waitForTimeout(800);
rec({ test: 'upload-empty-file', alert: await alertText() });
await page.screenshot({ path: path.join(SHOTS, 'upload-empty-file.png') });

// 3. oversized (inject 51MB File via DataTransfer; CDP upload limit is 50MB)
await page.evaluate(() => {
  const inp = document.querySelector('input[type=file]');
  const dt = new DataTransfer();
  dt.items.add(new File([new Uint8Array(51 * 1024 * 1024)], 'huge-51mb.pdf', { type: 'application/pdf' }));
  inp.files = dt.files;
  inp.dispatchEvent(new Event('change', { bubbles: true }));
});
await page.waitForTimeout(1200);
rec({ test: 'upload-oversize-51mb', alert: await alertText() });
await page.screenshot({ path: path.join(SHOTS, 'upload-oversize.png') });

// 3b. wrong type goes through processing on a single-file tool
await goto(`${BASE}/?page=tool-workspace&tool=rotate-pages`);
await upload(['not-a-pdf.txt']);
await page.waitForTimeout(1200);
const txtListed = await page.locator('text=/Selected File/').count();
await page.locator('button', { hasText: /^Run / }).first().click().catch(() => {});
await page.waitForTimeout(3500);
rec({ test: 'wrong-type-run-rotate', txtAcceptedIntoList: txtListed, alert: await alertText(), ready: await page.locator('text=Result Ready').count() });
await page.screenshot({ path: path.join(SHOTS, 'wrong-type-run.png') });

// 4. corrupted pdf
await upload(['corrupt.pdf']);
await page.waitForTimeout(6000);
rec({
  test: 'upload-corrupt-pdf',
  alert: await alertText(),
  fileListed: await page.locator('text=/Selected File/').count(),
  bodySnippet: (await page.textContent('body')).match(/.{0,120}(invalid|corrupt|unable|cannot|error).{0,120}/i)?.[0] || null,
});
await page.screenshot({ path: path.join(SHOTS, 'upload-corrupt.png') });

// 5. merge single file -> error
await upload(['hay-test-1page.pdf']);
await page.waitForTimeout(2500);
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(3500);
rec({ test: 'merge-single-file', alert: await alertText() });
await page.screenshot({ path: path.join(SHOTS, 'merge-single-file.png') });

// 6. compare single file
await goto(`${BASE}/?page=tool-workspace&tool=compare-pdfs`);
await upload(['hay-test-3page.pdf']);
await page.waitForTimeout(2500);
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(3500);
rec({ test: 'compare-single-file', alert: await alertText() });
await page.screenshot({ path: path.join(SHOTS, 'compare-single-file.png') });

// 7. split invalid range
await goto(`${BASE}/?page=tool-workspace&tool=split-pdf`);
await upload(['hay-test-3page.pdf']);
await page.waitForTimeout(2500);
await page.locator('input[placeholder*="page range" i], input[placeholder*="1-2" i]').first().fill('abc').catch(() => {});
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(4000);
rec({ test: 'split-invalid-range', alert: await alertText(), ready: await page.locator('text=Result Ready').count() });
await page.screenshot({ path: path.join(SHOTS, 'split-invalid-range.png') });

// 8. extract out-of-range pages
await goto(`${BASE}/?page=tool-workspace&tool=extract-pages`);
await upload(['hay-test-3page.pdf']);
await page.waitForTimeout(2500);
await page.locator('input[placeholder*="1-2" i]').first().fill('99-200').catch(() => {});
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(4000);
rec({
  test: 'extract-out-of-range',
  alert: await alertText(),
  ready: await page.locator('text=Result Ready').count(),
  summary: await page.locator('text=/Extracted/').first().textContent({ timeout: 1000 }).catch(() => null),
});
await page.screenshot({ path: path.join(SHOTS, 'extract-out-of-range.png') });

// 9. redact with real data + verify output
await goto(`${BASE}/?page=tool-workspace&tool=redact-pdf`);
await upload(['hay-test-3page.pdf']);
await page.waitForTimeout(3000);
await page.locator('input[placeholder*="priya" i]').first().fill('priya.nair@example-corp.org, +1 (415) 555-0194');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(6000);
const redactSummary = await page.locator('text=/Permanently redacted/').first().textContent({ timeout: 2000 }).catch(() => null);
rec({ test: 'redact-pdf', ready: await page.locator('text=Result Ready').count(), summary: redactSummary, alert: await alertText() });
await page.screenshot({ path: path.join(SHOTS, 'redact-result.png'), fullPage: false });
const dlBtn = page.locator('button', { hasText: /^Download / }).first();
if (await dlBtn.isVisible().catch(() => false)) {
  await dlBtn.click().catch(() => {});
  await page.waitForTimeout(3000);
}
rec({ test: 'redact-downloads', downloads: downloads.slice() });

// 10. text-to-pdf empty input
await goto(`${BASE}/?page=tool-workspace&tool=text-to-pdf`);
await page.locator('textarea').first().fill('');
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(4000);
rec({ test: 'text-to-pdf-empty', ready: await page.locator('text=Result Ready').count(), alert: await alertText() });
await page.screenshot({ path: path.join(SHOTS, 'text-to-pdf-empty.png') });

// 11. png-to-pdf with 1x1 image
await goto(`${BASE}/?page=tool-workspace&tool=png-to-pdf`);
await upload(['tiny.png']);
await page.waitForTimeout(2000);
await page.locator('button', { hasText: /^Run / }).first().click();
await page.waitForTimeout(4000);
rec({ test: 'png-to-pdf-tiny', ready: await page.locator('text=Result Ready').count(), alert: await alertText() });

// 12. unsupported tool page
await goto(`${BASE}/?page=tool-workspace&tool=protect-pdf`);
rec({
  test: 'unsupported-tool',
  hasNotice: await page.locator('text=/not yet|development|unavailable/i').count(),
  buttons: await page.locator('main button').allTextContents(),
});
await page.screenshot({ path: path.join(SHOTS, 'unsupported-tool.png'), fullPage: true });

fs.writeFileSync(path.join(OUT, 'json', 'functional-uploads.json'), JSON.stringify(res, null, 1));
process.exit(0);