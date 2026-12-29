import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /deployments\/settings/.test(x.url()));
if (!p) { console.log('settings tab missing'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});
await p.reload({ waitUntil: 'domcontentloaded', timeout: 90000 }).catch(() => {});
await p.waitForTimeout(15000);

console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log(body.slice(0, 2500));

const btns = await p.$$eval('button, a, [role="button"]', (els) =>
  els.filter((e) => e.offsetWidth)
     .map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 45), dqa: e.getAttribute('data-qa') || '' }))
     .filter((x) => x.t && !/^(Home|Websites|WordPress|AI Builder|Web Apps|Headless|PHP\/HTML|Migrations|Domains|Domain search|Transfers|DNS|Contact profiles|Emails|Analytics|More services|VPS|Ecommerce|Marketing|Email & WhatsApp|Dev tools|Hostinger apps|Menu|Full page|Close|Minimize|Exit|Add|Send|Back|Try AI Builder|Join Discord)/.test(x.t))
);
console.log('CONTROLS:', JSON.stringify(btns, null, 1));
console.log('file inputs:', await p.locator('input[type=file]').count());
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\95-settings.png', fullPage: true });
await browser.close();
