import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const page = await ctx.newPage();
page.setDefaultTimeout(90000);

for (const url of [
  'https://curly-hotpink-hedgehog-00.hostingersite.com/',
  'https://curly-hotpink-hedgehog-00.hostingersite.com/api/pricing',
  'https://docipdf.com/',
]) {
  try {
    const r = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(4000);
    const title = await page.title();
    const txt = (await page.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n').slice(0, 700);
    console.log(`\n### ${url}\nstatus=${r?.status()} final=${page.url()} title=${title}\n${txt}`);
  } catch (e) {
    console.log(`\n### ${url}\nERROR: ${String(e).slice(0, 300)}`);
  }
}
await page.close();
await browser.close();
