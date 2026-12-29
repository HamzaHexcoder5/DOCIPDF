import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 90000 });
const ctx = browser.contexts()[0];
const page = ctx.pages().find((p) => /hpanel\.hostinger\.com/.test(p.url())) || ctx.pages()[0];
page.setDefaultTimeout(90000);

const base = 'https://hpanel.hostinger.com/websites/curly-hotpink-hedgehog-00.hostingersite.com';

await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 90000 });
for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(2500);
  const b = await page.innerText('body').catch(() => '');
  if (/Next steps|Last deployment|Deploy/i.test(b) && b.length > 1200) break;
}
await page.waitForTimeout(6000);
let body = (await page.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
const i = body.indexOf('Dashboard\nUpgrade plan');
console.log('=== DASHBOARD ===');
console.log(body.slice(i > 0 ? i : 0, (i > 0 ? i : 0) + 3000));
await page.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\21-dashboard.png', fullPage: true });

// click "See details" under last deployment
const see = page.getByText(/See details/i).first();
if (await see.count()) {
  await see.click({ timeout: 15000 }).catch((e) => console.log('see err', e.message));
  await page.waitForTimeout(10000);
  body = (await page.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
  console.log('\n=== DEPLOY DETAILS ===');
  const j = body.indexOf('Last deployment');
  console.log(body.slice(j > 0 ? j : 0, (j > 0 ? j : 0) + 3000));
  await page.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\22-deploy-details.png', fullPage: true });
}

await browser.close();
