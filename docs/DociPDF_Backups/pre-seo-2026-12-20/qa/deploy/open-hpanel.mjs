import { chromium } from 'playwright';

const profileDir = 'D:\\QA\\hay-pdf (3)\\qa\\edge-profile\\EdgeProfile';
const ctx = await chromium.launchPersistentContext(profileDir, {
  channel: 'msedge',
  headless: false,
  viewport: { width: 1440, height: 940 },
  locale: 'en-IN',
  timezoneId: 'Asia/Kolkata',
  args: ['--disable-blink-features=AutomationControlled'],
});
await ctx.addInitScript(() => {
  try { Object.defineProperty(navigator, 'webdriver', { get: () => false }); } catch {}
});
const page = ctx.pages()[0] || (await ctx.newPage());
page.setDefaultTimeout(45000);
await page.goto('https://hpanel.hostinger.com/', { waitUntil: 'domcontentloaded', timeout: 60000 });

// Wait for Cloudflare to clear (headed browser usually passes in a few seconds).
for (let i = 0; i < 12; i++) {
  await page.waitForTimeout(2500);
  const title = await page.title();
  const txt = (await page.innerText('body').catch(() => '')).slice(0, 200);
  console.log(`[${i}] title=${title} | url=${page.url()}`);
  if (!/just a moment|security verification/i.test(title + ' ' + txt)) break;
}
console.log('FINAL URL:', page.url());
console.log('FINAL TITLE:', await page.title());
const t = (await page.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n').slice(0, 1500);
console.log('BODY:', t);
await page.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\01-hpanel.png' });
await ctx.close();
