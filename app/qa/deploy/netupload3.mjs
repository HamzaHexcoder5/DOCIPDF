import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
let p = ctx.pages().find((x) => /deployments\/settings/.test(x.url())) || (await ctx.newPage());
p.setDefaultTimeout(120000);
await p.bringToFront().catch(() => {});

const hits = [];
p.on('response', async (r) => {
  const u = r.url();
  if (!/wh-api|hapi/i.test(u)) return;
  if (/orders\/websites|v1\/websites|builds\?page|migrations|wordpress|builds\/last-source|builds\/settings\?/i.test(u)) return;
  let body = '';
  try { body = (await r.text()).slice(0, 400); } catch {}
  hits.push({ s: r.status(), m: r.request().method(), u: u.replace(/\?.*/, '').slice(-100), body });
});

await p.goto('https://hpanel.hostinger.com/websites/docipdf.com/node/deployments/settings', { waitUntil: 'domcontentloaded', timeout: 90000 });
await p.waitForTimeout(15000);
await p.getByText('Upload new files', { exact: true }).first().click({ timeout: 20000 }).catch(() => {});
await p.waitForTimeout(8000);

const inp = p.locator('[data-qa="file-uploader-input"]');
if (await inp.count()) {
  await inp.first().setInputFiles('D:\\QA\\hay-pdf (3)\\docipdf-deploy.zip', { timeout: 120000 });
  await p.waitForTimeout(30000);
}
console.log('HITS:', JSON.stringify(hits, null, 1));
await browser.close();
