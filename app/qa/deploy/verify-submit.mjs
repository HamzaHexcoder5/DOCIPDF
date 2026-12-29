import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = await ctx.newPage();
p.setDefaultTimeout(45000);

const calls = [];
p.on('response', async (r) => {
  const u = r.url();
  if (/verify|phone|registration/i.test(u) && !/\.(js|css|png|svg|woff2?|ico)(\?|$)/i.test(u)) {
    let body = '';
    try { body = (await r.text()).slice(0, 600); } catch {}
    calls.push({ status: r.status(), method: r.request().method(), url: u.slice(0, 200), body });
  }
});

await p.goto('https://hpanel.hostinger.com/register-domain-resource/docipdf.com/verify-phone-number', { waitUntil: 'domcontentloaded', timeout: 60000 }).catch((e) => console.log('goto err', e.message));

// Wait for the code boxes
for (let i = 0; i < 30; i++) {
  await p.waitForTimeout(1500);
  const c = await p.locator('[data-qa="verification-code-form-input-1-input"]').count();
  if (c > 0) break;
}
await p.waitForTimeout(2500);

const first = p.locator('[data-qa="verification-code-form-input-1-input"]').first();
console.log('input visible:', await first.isVisible().catch(() => false), 'value:', await first.inputValue().catch(() => ''));

// Type the code if empty
const cur = (await first.inputValue().catch(() => '')).trim();
if (!cur) {
  await first.click();
  await p.keyboard.type('214996', { delay: 120 });
  await p.waitForTimeout(1200);
}
const vals = await p.$$eval('[data-qa*="verification-code-form-input"][data-qa$="-input"]', (els) => els.map((e) => e.value));
console.log('code boxes:', JSON.stringify(vals));

const btn = p.locator('[data-qa="verify-code-submit-button"]').first();
console.log('verify disabled:', await btn.isDisabled().catch(() => '?'));
if (await btn.isEnabled().catch(() => false)) {
  await btn.click({ timeout: 15000 }).catch((e) => console.log('click err', e.message));
  await p.waitForTimeout(9000);
}

const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== PAGE TEXT TAIL ===');
console.log(body.slice(-800));

console.log('=== API CALLS ===');
console.log(JSON.stringify(calls, null, 1));

await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\43-verify-result.png', fullPage: true });
await p.close();
await browser.close();
