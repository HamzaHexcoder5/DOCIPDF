import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 40000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /docipdf\.com/.test(x.url())) || ctx.pages()[0];
p.setDefaultTimeout(60000);
await p.bringToFront().catch(() => {});

const urls = [
  'https://hpanel.hostinger.com/websites/docipdf.com/performance/cdn',
  'https://hpanel.hostinger.com/websites/docipdf.com/domains',
  'https://hpanel.hostinger.com/domain/docipdf.com/dns',
];
for (const u of urls) {
  await p.goto(u, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForTimeout(18000);
  const html = await p.content();
  const hits = [...new Set((html.match(/[^"<>]{0,60}cloudflare[^"<>]{0,60}/gi) || []))].slice(0, 12);
  console.log(`\n${u}\n  cloudflare mentions: ${JSON.stringify(hits)}`);
}
await browser.close();
