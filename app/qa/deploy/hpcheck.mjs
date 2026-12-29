import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 40000 });
const ctx = browser.contexts()[0];

// Reuse existing tab instead of opening new ones
const pages = ctx.pages();
let p = pages.find((x) => /docipdf\.com\/node\/deployments/.test(x.url())) || pages[0];
p.setDefaultTimeout(60000);
await p.bringToFront().catch(() => {});

async function go(url, readyRe, label, wait = 20000) {
  await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 90000 });
  for (let i = 0; i < 30; i++) {
    await p.waitForTimeout(2000);
    const b = await p.innerText('body').catch(() => '');
    if (readyRe.test(b) && b.length > 800) break;
  }
  await p.waitForTimeout(5000);
  const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
  console.log(`\n===== ${label} =====\nURL: ${p.url()}\n${body.slice(0, 2000)}`);
}

await go('https://hpanel.hostinger.com/websites/docipdf.com/hosting-security/anti-ddos-events', /Anti-DDoS|events/i, 'ANTI-DDOS');
await go('https://hpanel.hostinger.com/websites/docipdf.com/hosting-security/ssl', /SSL/i, 'SSL');
await go('https://hpanel.hostinger.com/websites/docipdf.com/performance/cdn', /CDN/i, 'CDN');

await browser.close();
