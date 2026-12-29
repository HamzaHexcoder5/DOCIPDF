import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /verify-phone-number/.test(x.url()));
if (!p) { console.log('no verify page'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(30000);

const fields = await p.$$eval('input', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ id: e.id, type: e.type, dqa: e.getAttribute('data-qa'), val: e.value, max: e.maxLength, dis: e.disabled })));
console.log('FIELDS:', JSON.stringify(fields, null, 1));
const btns = await p.$$eval('button', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ t: (e.innerText || '').trim(), dqa: e.getAttribute('data-qa'), dis: e.disabled })));
console.log('BUTTONS:', JSON.stringify(btns));
const qas = await p.$$eval('[data-qa]', (els) => [...new Set(els.map((e) => e.getAttribute('data-qa')))].filter(Boolean));
console.log('DATA-QA:', JSON.stringify(qas));
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('BODY TAIL:', body.slice(-600));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\42-verify.png', fullPage: true });
await browser.close();
