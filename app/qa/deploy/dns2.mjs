import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /domain-overview/.test(x.url())) || (await ctx.newPage());
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});

await p.goto('https://hpanel.hostinger.com/domain/docipdf.com/dns', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 45; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/DNS/i.test(b) && /Add record|TXT|Type/i.test(b) && b.length > 900) break;
}
await p.waitForTimeout(5000);
console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const i = body.indexOf('DNS');
console.log('=== DNS PAGE ===');
console.log(body.slice(Math.max(0, i), i + 3000));
const btns = await p.$$eval('button', (els) => els.filter((e) => e.offsetWidth).map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), dqa: e.getAttribute('data-qa') || '' })).filter((x) => x.t));
console.log('BUTTONS:', JSON.stringify(btns.slice(-25)));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\58-dns-zone.png', fullPage: true });
await browser.close();
