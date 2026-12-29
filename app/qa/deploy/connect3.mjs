import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /websites\/.*\/domains/.test(x.url())) || ctx.pages()[0];
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});

const btn = p.getByRole('button', { name: /^Connect domain$/i }).first();
console.log('btn count:', await btn.count());
await btn.scrollIntoViewIfNeeded().catch(() => {});
await btn.click({ timeout: 25000 }).catch((e) => console.log('click err:', e.message.slice(0, 200)));
await p.waitForTimeout(9000);

console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== BODY (tail) ===');
console.log(body.slice(-2500));

const inputs = await p.$$eval('input', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ type: e.type, id: e.id, ph: e.placeholder, dqa: e.getAttribute('data-qa') })));
console.log('INPUTS:', JSON.stringify(inputs));
const btns = await p.$$eval('button', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), dqa: e.getAttribute('data-qa') || '' })));
console.log('BUTTONS:', JSON.stringify(btns.slice(-25)));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\54-connect.png', fullPage: true });
await browser.close();
