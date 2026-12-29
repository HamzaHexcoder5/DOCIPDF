import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const BASE = 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts3/evidence';
const b = await chromium.launch({ channel: 'msedge', headless: true });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addInitScript(() => { try { sessionStorage.setItem('hay_pdf_intro_seen', '1'); } catch {} });
const p = await ctx.newPage(); p.setDefaultTimeout(90000);
const box = async (items) => p.evaluate((items) => {
  document.querySelectorAll('[data-qa]').forEach((n) => n.remove());
  for (const it of items) {
    const el = document.createElement('div'); el.setAttribute('data-qa', '1');
    el.style.cssText = 'position:fixed;left:' + it.x + 'px;top:' + it.y + 'px;width:' + it.w + 'px;height:' + it.h + 'px;border:3px solid #FF1A1A;border-radius:4px;z-index:999999;pointer-events:none;box-shadow:0 0 0 2px rgba(255,255,255,.85)';
    document.body.append(el);
    if (it.label) { const t = document.createElement('div'); t.setAttribute('data-qa', '1'); t.style.cssText = 'position:fixed;left:' + Math.max(4, it.x) + 'px;top:' + Math.max(4, it.y - 25) + 'px;background:#FF1A1A;color:#fff;font:700 12px Segoe UI,Arial;padding:2px 7px;border-radius:3px;z-index:1000000'; t.textContent = it.label; document.body.append(t); }
  }
}, items);
const out = []; const rec = (o) => { out.push(o); console.log(JSON.stringify(o).slice(0, 240)); };

// consent unchecked + wait longer
await p.goto(BASE + '/?page=reviews', { waitUntil: 'commit', timeout: 90000 });
await p.waitForTimeout(3500);
const cb = p.locator('input[type=checkbox]').first();
await cb.uncheck({ force: true }).catch(() => {});
const state = await cb.isChecked().catch(() => null);
await p.getByPlaceholder('e.g. Ananya S.').fill('QA Consent');
await p.getByPlaceholder('you@example.com').fill('qa.audit.test@example.com');
await p.getByPlaceholder('Brief summary of your experience').fill('QA consent audit');
await p.getByPlaceholder('Share what worked well or what we can improve...').fill('Testing publication consent handling.');
await p.locator('button[type=submit]').first().click();
await p.waitForTimeout(6500);
const boxState = await p.evaluate(() => {
  const t = document.querySelector('[role=status]');
  const c = document.querySelector('input[type=checkbox]');
  const ins = document.querySelector('input[type=checkbox]').closest('label') || c;
  const rt = t && t.getBoundingClientRect(); const rc = ins.getBoundingClientRect();
  const mk = (r) => r ? { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4, w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 } : null;
  return { toast: mk(rt), consent: mk(rc), checked: c.checked, toastText: t && t.textContent };
});
await box([].concat(boxState.toast ? [{ ...boxState.toast, label: 'Success toast' }] : [], [{ ...boxState.consent, label: 'Consent unchecked' }]));
await p.screenshot({ path: OUT + '/P6-reviews-consent.png', animations: 'disabled' });
rec({ test: 'consent-shot', state, ...boxState });

// dual confirmation with 6s wait
await p.goto(BASE + '/?page=reviews', { waitUntil: 'commit', timeout: 90000 });
await p.waitForTimeout(3500);
await p.getByPlaceholder('e.g. Ananya S.').fill('QA Audit');
await p.getByPlaceholder('you@example.com').fill('qa.audit.test@example.com');
await p.getByPlaceholder('Brief summary of your experience').fill('QA AUDIT TEST - ignore');
await p.getByPlaceholder('Share what worked well or what we can improve...').fill('Automated audit demonstration of duplicate confirmation.');
await p.locator('button[type=submit]').first().click();
await p.waitForTimeout(6000);
const dual = await p.evaluate(() => {
  const inlineEl = [...document.querySelectorAll('*')].find((e) => /review has been received/i.test(e.textContent || '') && e.children.length === 0);
  const toast = document.querySelector('[role=status]');
  const mk = (r) => r ? { x: Math.round(r.x) - 4, y: Math.round(r.y) - 4, w: Math.round(r.width) + 8, h: Math.round(r.height) + 8 } : null;
  return { inline: mk(inlineEl && inlineEl.getBoundingClientRect()), toast: mk(toast && toast.getBoundingClientRect()) };
});
await box([].concat(dual.inline ? [{ ...dual.inline, label: 'Inline confirmation' }] : [], dual.toast ? [{ ...dual.toast, label: 'Second toast' }] : []));
await p.screenshot({ path: OUT + '/P7-reviews-dual.png', animations: 'disabled' });
rec({ test: 'dual-shot', ...dual });

fs.writeFileSync(OUT + '/capture5.json', JSON.stringify(out, null, 1));
await b.close(); process.exit(0);