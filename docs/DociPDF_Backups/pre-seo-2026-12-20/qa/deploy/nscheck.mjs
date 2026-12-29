import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /hpanel\.hostinger\.com/.test(x.url())) || ctx.pages()[0];
p.setDefaultTimeout(60000);
await p.bringToFront().catch(() => {});

// Domain overview / nameservers
await p.goto('https://hpanel.hostinger.com/domain/docipdf.com/dns?tab=nameservers', { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 35; i++) {
  await p.waitForTimeout(2000);
  const b = await p.innerText('body').catch(() => '');
  if (/Nameservers/i.test(b) && /dns-parking|Change Nameservers/i.test(b)) break;
}
await p.waitForTimeout(5000);
let body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const k = body.indexOf('Nameservers handle');
console.log('=== NAMESERVER PAGE ===');
console.log('URL:', p.url());
console.log(body.slice(k >= 0 ? k : 0, (k >= 0 ? k : 0) + 900));

// Find Change Nameservers control
const btns = await p.$$eval('button, a', (els) =>
  els.filter((e) => e.offsetWidth).map((e) => ({ t: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), dqa: e.getAttribute('data-qa') || '', href: e.getAttribute('href') || '' })).filter((x) => /nameserver|Change/i.test(x.t + x.dqa))
);
console.log('NS CONTROLS:', JSON.stringify(btns));

// Hosting IP: check SSH access / plan details for server IP
await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/advanced/ssh-access', { waitUntil: 'domcontentloaded', timeout: 90000 });
await p.waitForTimeout(18000);
body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const ipm = body.match(/(\d{1,3}\.){3}\d{1,3}/g) || [];
const hostm = body.match(/[a-z0-9.-]+\.hostingersite\.com|ssh\.[a-z0-9.-]+/gi) || [];
console.log('=== SSH PAGE ===');
console.log('IPs found:', JSON.stringify([...new Set(ipm)].slice(0, 8)));
console.log('hosts found:', JSON.stringify([...new Set(hostm)].slice(0, 5)));
const si = body.indexOf('SSH');
console.log(body.slice(Math.max(0, si), Math.max(0, si) + 600));

await browser.close();
