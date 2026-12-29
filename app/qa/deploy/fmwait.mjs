import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
let p = ctx.pages().find((x) => /files\/file-manager/.test(x.url()));
if (!p) { p = await ctx.newPage(); await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/files/file-manager', { waitUntil: 'domcontentloaded', timeout: 90000 }); }
p.setDefaultTimeout(120000);
await p.bringToFront().catch(() => {});

for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(3000);
  const body = await p.innerText('body').catch(() => '');
  if (!/loading/i.test(body) && /public_html|domains|nodejs|\.zip|index\.html/i.test(body)) { console.log('loaded at', i); break; }
  const tr = p.getByText('Try again', { exact: true }).first();
  if (await tr.count()) { await tr.click({ timeout: 10000 }).catch(() => {}); }
}
await p.waitForTimeout(5000);
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const k = body.indexOf('File Manager');
console.log('URL:', p.url());
console.log(body.slice(k >= 0 ? k : 0, (k >= 0 ? k : 0) + 2200));
const iframes = p.frames().map((f) => f.url().slice(0, 100));
console.log('FRAMES:', JSON.stringify(iframes));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\103-fm-loaded.png', fullPage: true });
await browser.close();
