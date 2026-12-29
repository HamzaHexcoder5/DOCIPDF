import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /deployments\/settings/.test(x.url()));
if (!p) { console.log('settings tab missing'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});
await p.waitForTimeout(2000);

// Full body text (tail) to see upload area
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const k = body.indexOf('Source files');
console.log('=== FROM SOURCE FILES ===');
console.log(body.slice(k >= 0 ? k : 0, (k >= 0 ? k : 0) + 1600));

const all = await p.evaluate(() => {
  const out = { files: [], buttons: [], texts: [] };
  for (const el of document.querySelectorAll('input[type=file]')) {
    out.files.push({ dqa: el.getAttribute('data-qa') || '', id: el.id || '', accept: el.accept || '', display: window.getComputedStyle(el).display });
  }
  for (const el of document.querySelectorAll('button')) {
    if (!(el.offsetWidth || el.offsetHeight)) continue;
    const t = (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 45);
    if (t && /save|redeploy|upload|browse|choose|select|drop/i.test(t + (el.getAttribute('data-qa') || ''))) out.buttons.push({ t, dqa: el.getAttribute('data-qa') || '', disabled: el.disabled });
  }
  for (const el of document.querySelectorAll('[data-qa]')) {
    const d = el.getAttribute('data-qa') || '';
    if (/upload|file|drop|browse/i.test(d) && (el.offsetWidth || el.offsetHeight)) out.texts.push({ dqa: d, tag: el.tagName, t: (el.innerText || '').trim().slice(0, 40) });
  }
  return out;
});
console.log('FILES:', JSON.stringify(all.files, null, 1));
console.log('BUTTONS:', JSON.stringify(all.buttons, null, 1));
console.log('DATA-QA:', JSON.stringify([...new Set(all.texts.map((x) => JSON.stringify(x)))].map((s) => JSON.parse(s)).slice(0, 20), null, 1));
await browser.close();
