import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 60000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(90000);

// 1. Check Gmail login state
for (const url of ['https://mail.google.com/mail/u/0/', 'https://accounts.google.com/ListAccounts?gpsia=1&source=ChromiumBrowser&json=standard']) {
  try {
    await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await p.waitForTimeout(6000);
    console.log(`\n[${url}]\n  final=${p.url()}\n  title=${await p.title()}`);
    const b = (await p.innerText('body').catch(() => '')).replace(/\s+/g, ' ').slice(0, 400);
    console.log('  body=' + b);
    if (/accounts\.google\.com|signin|Sign in/i.test(p.url() + b)) console.log('  -> NOT logged in');
    else console.log('  -> possibly logged in');
  } catch (e) {
    console.log(`\n[${url}] ERR ${String(e).slice(0, 150)}`);
  }
}
await p.close();
await browser.close();
