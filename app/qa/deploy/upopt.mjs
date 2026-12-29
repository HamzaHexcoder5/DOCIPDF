import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /deployments\/settings/.test(x.url()));
if (!p) { console.log('settings tab missing'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});
await p.waitForTimeout(2000);

// Click "Upload new files" option
const opt = p.getByText('Upload new files', { exact: true }).first();
console.log('upload option count:', await opt.count());
await opt.click({ timeout: 20000 }).catch((e) => console.log('click err', e.message.slice(0, 120)));
await p.waitForTimeout(5000);

const state = await p.evaluate(() => {
  const out = [];
  for (const el of document.querySelectorAll('input, button')) {
    if (!(el.offsetWidth || el.offsetHeight)) continue;
    if (el.tagName === 'INPUT') out.push({ tag: 'INPUT', type: el.type, dqa: el.getAttribute('data-qa') || '', id: el.id || '', accept: el.accept || '', hidden: el.hidden || window.getComputedStyle(el).display === 'none' });
    else { const t = (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40); if (t) out.push({ tag: 'BUTTON', t, dqa: el.getAttribute('data-qa') || '' }); }
  }
  return out;
});
console.log('STATE:', JSON.stringify(state, null, 1));
console.log('file inputs:', await p.locator('input[type=file]').count());
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\96-upload-opt.png', fullPage: true });
await browser.close();
