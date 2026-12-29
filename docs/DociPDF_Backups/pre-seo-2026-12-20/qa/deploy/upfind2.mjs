import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /deployments\/settings/.test(x.url()));
if (!p) { console.log('settings tab missing'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});

await p.reload({ waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
await p.waitForTimeout(14000);

// click "Upload new files"
const opt = p.getByText('Upload new files', { exact: true }).first();
if (await opt.count()) {
  await opt.click({ timeout: 20000 }).catch((e) => console.log('click err', e.message.slice(0, 120)));
  await p.waitForTimeout(9000);
}

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const k = body.indexOf('Source files');
console.log('=== FROM SOURCE FILES ===');
console.log(body.slice(k >= 0 ? k : 0, (k >= 0 ? k : 0) + 700));

const state = await p.evaluate(() => {
  const out = { files: [], drops: [], btns: [] };
  for (const el of document.querySelectorAll('input[type=file]')) out.files.push({ dqa: el.getAttribute('data-qa') || '', hidden: window.getComputedStyle(el).display === 'none' });
  for (const el of document.querySelectorAll('[class*="drop"], [data-qa*="drop"], [data-qa*="upload"], [class*="upload"]')) {
    if (el.offsetWidth || el.offsetHeight) out.drops.push({ tag: el.tagName, cls: (el.className || '').toString().slice(0, 60), dqa: el.getAttribute('data-qa') || '', t: (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 50) });
  }
  for (const el of document.querySelectorAll('button')) {
    if (!(el.offsetWidth || el.offsetHeight)) continue;
    const t = (el.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 45);
    if (t && /save|redeploy|upload|browse|choose|select/i.test(t)) out.btns.push({ t, dqa: el.getAttribute('data-qa') || '', disabled: el.disabled });
  }
  return out;
});
console.log('FILES:', JSON.stringify(state.files));
console.log('DROPS:', JSON.stringify(state.drops.slice(0, 10), null, 1));
console.log('BTNS:', JSON.stringify(state.btns, null, 1));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\97-settings-reload.png', fullPage: true });
await browser.close();
