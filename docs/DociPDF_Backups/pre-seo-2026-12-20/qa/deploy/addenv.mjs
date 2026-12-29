import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /docipdf\.com\/environment-variables/.test(x.url()));
if (!p) { console.log('env tab missing'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});

const add = p.getByRole('button', { name: /Add environment variable/i }).first();
console.log('add btn count:', await add.count());
await add.click({ timeout: 25000 }).catch((e) => console.log('click err', e.message.slice(0, 150)));
await p.waitForTimeout(6000);

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== AFTER ADD CLICK ===');
console.log(body.slice(-1800));

const inputs = await p.$$eval('input, textarea', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ type: e.type, id: e.id, ph: e.placeholder, dqa: e.getAttribute('data-qa'), val: e.type === 'password' ? '***' : e.value })));
console.log('INPUTS:', JSON.stringify(inputs, null, 1));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\77-add-env.png', fullPage: true });
await browser.close();
