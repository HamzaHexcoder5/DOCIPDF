import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
console.log('contexts:', browser.contexts().length);
console.log('pages:', ctx.pages().length);
for (const pg of ctx.pages()) console.log('  -', pg.url().slice(0, 140));

// Check tabs / recent navigation
const p = await ctx.newPage();
const chain = [];
p.on('framenavigated', (f) => { if (f === p.mainFrame()) chain.push(f.url().slice(0, 140)); });
await p.goto('https://hpanel.hostinger.com/websites/curly-hotpink-hedgehog-00.hostingersite.com/domains', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch((e) => console.log('goto err', e.message));
await p.waitForTimeout(8000);
console.log('FINAL URL:', p.url());
console.log('CHAIN:', JSON.stringify(chain, null, 1));
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('BODY HEAD:', body.slice(0, 800));
await browser.close();
