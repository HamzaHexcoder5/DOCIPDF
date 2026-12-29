// PDF Trust Check — browser UI QA.
// Run:  node trust-ui.mjs        (from qa/harness)
// Requires the dev server on http://127.0.0.1:3000.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';

const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');

const BASE = 'http://127.0.0.1:3100';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts/trust';
const FIX = 'D:/QA/hay-pdf (3)/qa/fixtures';
fs.mkdirSync(OUT, { recursive: true });

const results = [];
const rec = (o) => {
  results.push(o);
  console.log(JSON.stringify(o));
};

const browser = await chromium.launch({ channel: 'msedge', headless: true, args: ['--no-first-run'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
await ctx.addInitScript(() => {
  try {
    sessionStorage.setItem('hay_pdf_intro_seen', '1');
    localStorage.setItem('hay_pdf_guest_uses', '0');
  } catch {}
});
const page = await ctx.newPage();
page.setDefaultTimeout(40000);

let consoleErrors = [];
let pageErrors = [];
let failedRequests = [];
page.on('console', (m) => {
  if (m.type() === 'error') consoleErrors.push(m.text());
});
page.on('pageerror', (e) => pageErrors.push(String(e && e.message ? e.message : e)));
page.on('requestfailed', (r) => {
  const u = r.url();
  if (/favicon|analytics|fonts\.g/.test(u)) return;
  failedRequests.push({ url: u.slice(0, 120), err: r.failure()?.errorText });
});
page.on('response', (r) => {
  const u = r.url();
  if (r.status() >= 400 && !/favicon|analytics/.test(u)) failedRequests.push({ url: u.slice(0, 120), status: r.status() });
});

const resetLogs = () => {
  consoleErrors = [];
  pageErrors = [];
  failedRequests = [];
};

async function open(url) {
  resetLogs();
  for (let i = 0; i < 40; i += 1) {
    try {
      await page.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 15000 });
      await page.waitForTimeout(700);
      return;
    } catch {
      await page.waitForTimeout(1500);
    }
  }
  throw new Error('server never came up');
}

async function overflow() {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}

// Upload a file and wait for either a verdict banner or a toast/error panel.
async function analyze(relPath) {
  resetLogs();
  await page.goto(BASE + '/?page=trust-check', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(600);
  const input = page.locator('input[type=file]').first();
  await input.setInputFiles(path.join(FIX, relPath));
  let kind = 'timeout';
  try {
    await page.waitForFunction(
      () => {
        const t = document.body.innerText || '';
        return /GENUINE|MODIFIED|UNSIGNED/.test(t) || /password-protected or encrypted|damaged or is not a valid PDF|empty \(0 bytes\)|not an accepted file format|Enter at least|unsupported/i.test(t);
      },
      { timeout: 45000 }
    );
    const txt = await page.evaluate(() => document.body.innerText || '');
    if (/GENUINE/.test(txt)) kind = 'GENUINE';
    else if (/MODIFIED/.test(txt)) kind = 'MODIFIED';
    else if (/UNSIGNED/.test(txt)) kind = 'UNSIGNED';
    else if (/password-protected or encrypted/i.test(txt)) kind = 'ERR_ENCRYPTED';
    else if (/not an accepted file format/i.test(txt)) kind = 'ERR_TYPE';
    else kind = 'ERR_OTHER';
  } catch {
    kind = 'timeout';
  }
  const ov = await overflow();
  return { kind, overflow: ov, consoleErrors: [...consoleErrors], pageErrors: [...pageErrors] };
}

function assertPass(name, cond, detail) {
  rec({ test: name, pass: !!cond, detail });
}

/* ------------------------------------------------------------------ */
/* 0. server up                                                       */
await open('/?page=trust-check');
assertPass('route loads', true, await page.locator('h1').first().textContent().catch(() => ''));

/* ------------------------------------------------------------------ */
/* 1. fixtures — trust dir                                            */
const POSITIVE = [
  ['trust/signed-valid.pdf', 'GENUINE'],
  ['trust/signed-ecdsa.pdf', 'GENUINE'],
  ['trust/signed-pades.pdf', 'GENUINE'],
  ['trust/signed-multisig.pdf', 'GENUINE'],
  ['trust/signed-tampered.pdf', 'MODIFIED'],
  ['trust/signed-appended.pdf', 'MODIFIED'],
  ['trust/signed-empty-field.pdf', 'UNSIGNED'],
  ['trust/hidden-text.pdf', 'UNSIGNED'],
  ['trust/zero-opacity.pdf', 'UNSIGNED'],
  ['trust/js-launch.pdf', 'UNSIGNED'],
  ['trust/js-only.pdf', 'UNSIGNED'],
  ['trust/embedded-files.pdf', 'UNSIGNED'],
  ['trust/blank-page.pdf', 'UNSIGNED'],
  ['trust/incremental-update.pdf', 'UNSIGNED'],
  ['trust/image-only.pdf', 'UNSIGNED'],
  ['trust/mupdf-3page.pdf', 'UNSIGNED'],
  ['clean.pdf', 'UNSIGNED'],
  ['hay-test-1page.pdf', 'UNSIGNED'],
  ['hay-test-3page.pdf', 'UNSIGNED'],
];

for (const [file, want] of POSITIVE) {
  const r = await analyze(file);
  const noErrors = r.pageErrors.length === 0;
  assertPass(`${file} -> ${want}`, r.kind === want && noErrors && r.overflow <= 2, {
    kind: r.kind,
    overflow: r.overflow,
    pageErrors: r.pageErrors,
  });
}

/* negative / hostile */
const NEGATIVE = [
  ['trust/encrypted.pdf', 'ERR_ENCRYPTED'],
  ['corrupt.pdf', 'ERR_OTHER'],
  ['empty.pdf', 'ERR_OTHER'],
  ['not-a-pdf.txt', 'ERR_TYPE'],
];
for (const [file, want] of NEGATIVE) {
  const r = await analyze(file);
  assertPass(`${file} -> friendly error`, r.kind === want && r.pageErrors.length === 0, { kind: r.kind, pageErrors: r.pageErrors });
}

/* real-world downloads */
const REAL = fs.readdirSync(path.join(FIX, 'real')).filter((f) => f.toLowerCase().endsWith('.pdf'));
for (const f of REAL) {
  const r = await analyze('real/' + f);
  assertPass(`real/${f} -> no crash`, r.kind !== 'timeout' && r.pageErrors.length === 0, { kind: r.kind, overflow: r.overflow });
}

/* ------------------------------------------------------------------ */
/* 2. forensics content visible in UI                                 */
{
  const r = await analyze('trust/hidden-text.pdf');
  const txt = await page.evaluate(() => document.body.innerText || '');
  assertPass('hidden text check shown in UI', /Invisible text|hidden text/i.test(txt), { kind: r.kind });
  const fails = /FAIL/.test(txt);
  assertPass('hidden text marked FAIL', fails, {});
}
{
  const r = await analyze('trust/js-launch.pdf');
  const txt = await page.evaluate(() => document.body.innerText || '');
  assertPass('active content FAIL shown', /Active content/i.test(txt) && /FAIL/.test(txt), { kind: r.kind });
}
{
  const r = await analyze('trust/signed-valid.pdf');
  const txt = await page.evaluate(() => document.body.innerText || '');
  assertPass('signer shown', /HAY QA Signer/.test(txt), {});
  assertPass('digest matches shown', /Matches the signed bytes/.test(txt), {});
  assertPass('crypto valid shown', /Cryptographically valid/.test(txt), {});
  assertPass('fingerprint shown', /Fingerprint \(SHA-256\)/i.test(txt), {});
  await page.screenshot({ path: path.join(OUT, 'desktop-genuine.png'), fullPage: true });
}

/* ------------------------------------------------------------------ */
/* 3. mobile viewport                                                    */
{
  await page.setViewportSize({ width: 375, height: 812 });
  const r = await analyze('trust/signed-tampered.pdf');
  assertPass('mobile tampered -> MODIFIED', r.kind === 'MODIFIED' && r.overflow <= 2, { kind: r.kind, overflow: r.overflow, pageErrors: r.pageErrors });
  await page.screenshot({ path: path.join(OUT, 'mobile-modified.png'), fullPage: true });
  await page.setViewportSize({ width: 1440, height: 900 });
}

/* ------------------------------------------------------------------ */
/* 4. report download                                                     */
{
  await open('/?page=trust-check');
  await page.locator('input[type=file]').first().setInputFiles(path.join(FIX, 'trust/signed-valid.pdf'));
  await page.waitForFunction(() => /GENUINE/.test(document.body.innerText || ''), { timeout: 30000 });
  const dlPromise = page.waitForEvent('download', { timeout: 30000 }).catch(() => null);
  await page.locator('button', { hasText: /Download Trust Report/i }).first().click();
  const dl = await dlPromise;
  let ok = false;
  let detail = 'no download';
  if (dl) {
    const p = path.join(OUT, 'report_' + dl.suggestedFilename());
    await dl.saveAs(p).catch(() => {});
    if (fs.existsSync(p)) {
      const buf = fs.readFileSync(p);
      ok = buf.slice(0, 5).toString('latin1') === '%PDF-' && buf.length > 3000;
      detail = { name: dl.suggestedFilename(), bytes: buf.length };
    }
  }
  assertPass('report download is a valid PDF', ok, detail);
}

/* ------------------------------------------------------------------ */
/* 5. navigation registration                                             */
{
  await open('/?page=home');
  const footer = await page.locator('footer a, footer button', { hasText: /PDF Trust Check/i }).count();
  assertPass('footer link present', footer > 0, footer);

  const homeCard = await page.locator('button', { hasText: /PDF Trust Check/i }).count();
  assertPass('home exclusive card present', homeCard > 0, homeCard);

  // Exclusive dropdown (desktop)
  await page.locator('button', { hasText: /HAY PDF Exclusive/i }).first().click();
  await page.waitForTimeout(400);
  const dropItem = page.locator('button', { hasText: /PDF Trust Check/i }).first();
  await dropItem.click();
  await page.waitForTimeout(800);
  const onPage = await page.locator('h1').first().textContent().catch(() => '');
  assertPass('exclusive dropdown navigates to Trust Check', /PDF Trust Check/i.test(onPage || ''), onPage);

  // mobile drawer
  await page.setViewportSize({ width: 375, height: 812 });
  await open('/?page=home');
  await page.locator('header button[aria-label*="menu" i]').first().click();
  await page.waitForTimeout(400);
  const drawerItem = page.locator('header button', { hasText: /PDF Trust Check/i }).first();
  const drawerCount = await drawerItem.count();
  assertPass('mobile drawer link present', drawerCount > 0, drawerCount);
  if (drawerCount) {
    await drawerItem.click();
    await page.waitForTimeout(800);
    const h = await page.locator('h1').first().textContent().catch(() => '');
    assertPass('mobile drawer navigates', /PDF Trust Check/i.test(h || ''), h);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

/* ------------------------------------------------------------------ */
const failed = results.filter((r) => r.pass === false);
console.log(`\n===== UI QA: ${results.filter((r) => r.pass !== undefined).length - failed.length} passed, ${failed.length} failed =====`);
failed.forEach((f) => console.log('  ✗ ' + f.test + ' — ' + JSON.stringify(f.detail)));
fs.writeFileSync(path.join(OUT, 'ui-qa.json'), JSON.stringify(results, null, 1));
await browser.close();
process.exitCode = failed.length ? 1 : 0;
