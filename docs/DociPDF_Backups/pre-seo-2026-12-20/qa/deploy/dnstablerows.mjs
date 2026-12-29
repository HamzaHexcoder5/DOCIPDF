import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

await p.goto('https://hpanel.hostinger.com/domain/docipdf.com/dns', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 45; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/dns_records/i.test(b) && /TXT|CNAME/.test(b)) break;
}
await p.waitForTimeout(8000);

const rows = await p.evaluate(() => {
  const out = [];
  for (const tr of document.querySelectorAll('tr')) {
    const tds = [...tr.querySelectorAll('td')].map((td) => (td.innerText || '').trim().replace(/\s+/g, ' ')).filter(Boolean);
    if (tds.length) out.push(tds.join(' | '));
  }
  return out;
});
console.log('=== DNS TABLE ROWS ===');
console.log(rows.join('\n'));
await p.close();
await browser.close();
