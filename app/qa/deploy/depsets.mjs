import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
console.log('pages:', ctx.pages().map((x) => x.url()));

const p = ctx.pages()[0];
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});
await p.waitForTimeout(4000);

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const k = body.indexOf('Deployment');
console.log('=== PAGE:', p.url());
console.log(body.slice(k >= 0 ? k : 0, (k >= 0 ? k : 0) + 1800));

const inputs = await p.$$eval('input, textarea, button', (els) =>
  els.filter((e) => e.offsetWidth)
     .map((e) => ({ tag: e.tagName, type: e.type || '', t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 35), dqa: e.getAttribute('data-qa') || '', ph: e.placeholder || '' }))
     .filter((x) => x.tag !== 'INPUT' || x.dqa)
);
console.log('CONTROLS:', JSON.stringify(inputs.slice(0, 25), null, 1));
console.log('file inputs:', await p.locator('input[type=file]').count());
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\94-dep-settings.png', fullPage: true });
await browser.close();
