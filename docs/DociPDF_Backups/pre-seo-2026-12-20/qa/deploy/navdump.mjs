import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(60000);

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await p.waitForTimeout(2500);
  const b = await p.innerText('body').catch(() => '');
  if (/docipdf\.com/.test(b) && b.length > 1200) break;
}
await p.waitForTimeout(6000);

console.log('URL:', p.url());
const links = await p.$$eval('a[href]', (els) =>
  els.filter((e) => e.offsetWidth).map((e) => ({ href: e.getAttribute('href'), t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40) }))
);
const uniq = [];
const seen = new Set();
for (const l of links) {
  const k = l.href + '|' + l.t;
  if (seen.has(k)) continue;
  seen.add(k);
  uniq.push(l);
}
console.log('LINKS:', JSON.stringify(uniq.filter((x) => /docipdf|cdn|performance|advanced|cloudflare/i.test(x.href + x.t)), null, 1));

// Is Cloudflare mentioned anywhere in the panel?
const cf = await p.evaluate(() => {
  const t = document.body.innerText || '';
  return { hasCF: /cloudflare/i.test(t) };
});
console.log('CF mention:', JSON.stringify(cf));

await p.close();
await browser.close();
