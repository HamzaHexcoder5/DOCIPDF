import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 30000 });
const ctx = browser.contexts()[0];
console.log('pages:', ctx.pages().length);
for (const pg of ctx.pages()) {
  console.log('\n----------------------------------------');
  console.log('URL:', pg.url());
  console.log('TITLE:', await pg.title().catch(() => '?'));
  const body = (await pg.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
  console.log(body.slice(0, 1600));
}
await browser.close();
