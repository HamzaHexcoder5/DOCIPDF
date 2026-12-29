import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const { PDFDocument } = require('D:/QA/hay-pdf (3)/node_modules/pdf-lib');
const BASE = 'https://hay-pdf.ai.studio';
(async () => {
  const b = await chromium.launch({ channel: 'msedge', headless: true });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });
  const p = await ctx.newPage();
  p.setDefaultTimeout(60000);
  const out = []; const rec = (o) => { out.push(o); console.log(JSON.stringify(o).slice(0, 260)); };
  let dl = [];
  p.on('download', (d) => { const pp = 'D:/QA/hay-pdf (3)/qa/artifacts3/downloads/' + Date.now() + '_' + d.suggestedFilename(); const s = d.saveAs(pp).catch(() => {}); dl.push({ path: pp, saved: s }); });

  await p.goto(`${BASE}/?page=reviews`, { waitUntil: 'commit', timeout: 90000 });
  await p.waitForTimeout(2200);
  await p.getByPlaceholder('e.g. Ananya S.').fill('QA Consent');
  await p.getByPlaceholder('you@example.com').fill('qa.audit.test@example.com');
  await p.getByPlaceholder('Brief summary of your experience').fill('QA consent test');
  await p.getByPlaceholder('Share what worked well or what we can improve...').fill('Consent unchecked submission.');
  const cb = p.locator('input[type=checkbox]').first();
  if (await cb.isChecked().catch(() => false)) await cb.uncheck().catch(() => {});
  await p.locator('button[type=submit]').first().click();
  await p.waitForTimeout(5000);
  rec({ test: 'review-consent-unchecked', inline: await p.locator('text=/review has been received/i').count(), toast: await p.locator('[role=status]').first().textContent().catch(() => null), alert: await p.locator('[role=alert]').first().textContent().catch(() => null), invalid: await p.evaluate(() => [...document.querySelectorAll('form :invalid')].map((e) => e.id || e.type)) });

  await p.goto(`${BASE}/?page=human-review`, { waitUntil: 'commit', timeout: 90000 });
  await p.waitForTimeout(1800);
  await p.locator('#human-review-instructions').fill('Review request without any uploaded file.');
  const c2 = p.locator('main input[type=checkbox]').first();
  if (!(await c2.isChecked().catch(() => true))) await c2.check().catch(() => {});
  await p.locator('button', { hasText: /Confirm & Submit Human Review Order/i }).first().click();
  await p.waitForTimeout(2500);
  rec({ test: 'human-review-no-file', toast: await p.locator('[role=status]').first().textContent().catch(() => null), alert: await p.locator('[role=alert]').first().textContent().catch(() => null), body: (await p.textContent('body')).match(/(upload|required|select)[\s\S]{0,100}/i)?.[0]?.slice(0, 140) });

  await p.goto(`${BASE}/?page=contact`, { waitUntil: 'commit', timeout: 90000 });
  await p.waitForTimeout(1800);
  await p.fill('#contact-name', 'QA Audit'); await p.fill('#contact-email', 'qa.audit.test@example.com'); await p.fill('#contact-country', '   ');
  await p.fill('#contact-subject', 'QA country spaces'); await p.fill('#contact-requirement', 'Country only spaces test.');
  await p.locator('button[type=submit]').click(); await p.waitForTimeout(5000);
  rec({ test: 'contact-country-spaces', confirmation: await p.locator('text=/stored securely/i').count(), toast: await p.locator('[role=status]').first().textContent().catch(() => null), alert: await p.locator('[role=alert]').first().textContent().catch(() => null) });

  await p.goto(`${BASE}/?page=tool-workspace&tool=crop-pages`, { waitUntil: 'commit', timeout: 90000 });
  await p.waitForTimeout(1500);
  await p.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-1page.pdf');
  await p.waitForTimeout(2000);
  await p.locator('input[type=number]').first().fill('24');
  await p.locator('input[type=number]').first().blur();
  await p.locator('button', { hasText: /^Run / }).first().click(); await p.waitForTimeout(4000);
  dl = []; await p.locator('button', { hasText: /^Download / }).first().click().catch(() => {});
  for (let i = 0; i < 30 && !dl.length; i++) await p.waitForTimeout(250);
  let boxv = null; if (dl[0]) { await dl[0].saved; try { boxv = (await PDFDocument.load(fs.readFileSync(dl[0].path))).getPage(0).getMediaBox(); } catch { boxv = 'bad'; } }
  rec({ test: 'crop-valid-24', box: boxv, summary: (await p.textContent('body')).match(/Cropped[\s\S]{0,60}/)?.[0] });

  await p.goto(`${BASE}/?page=tool-workspace&tool=split-pdf`, { waitUntil: 'commit', timeout: 90000 });
  await p.waitForTimeout(1500);
  await p.locator('input[type=file]').first().setInputFiles('D:/QA/hay-pdf (3)/qa/fixtures/hay-test-3page.pdf');
  await p.waitForTimeout(2000);
  await p.locator('input[type=text]').first().fill('1-');
  await p.locator('button', { hasText: /^Run / }).first().click(); await p.waitForTimeout(4000);
  await p.evaluate(() => { const el = [...document.querySelectorAll('*')].find((e) => (e.textContent || '').trim() === 'Result Ready'); el?.scrollIntoView({ block: 'center' }); });
  await p.waitForTimeout(600);
  await p.screenshot({ path: 'D:/QA/hay-pdf (3)/qa/artifacts3/evidence/N6-split-dash.png', animations: 'disabled' });
  rec({ test: 'split-dash', ready: await p.locator('text=Result Ready').count() });
  fs.writeFileSync('D:/QA/hay-pdf (3)/qa/artifacts3/evidence/last.json', JSON.stringify(out, null, 1));
  await b.close(); process.exit(0);
})().catch((e) => { console.log('ERR', e.message); process.exit(1); });
