import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
const p = ctx.pages().find((x) => /add-domain/.test(x.url()));
if (!p) { console.log('wizard gone'); await browser.close(); process.exit(0); }
p.setDefaultTimeout(90000);
await p.bringToFront().catch(() => {});

// Click the docipdf.com / Owned row to select it
const clicked = await p.evaluate(() => {
  const nodes = [...document.querySelectorAll('div, li, button, [role="option"]')];
  for (const el of nodes) {
    const t = (el.innerText || '').trim();
    if (/^docipdf\.com\s*Owned$/i.test(t) || (t.includes('docipdf.com') && t.includes('Owned') && t.length < 60)) {
      const r = el.getBoundingClientRect();
      if (r.width > 50 && r.height > 20) { el.click(); return { ok: true, t: t.slice(0, 60) }; }
    }
  }
  return { ok: false };
});
console.log('row click:', JSON.stringify(clicked));
await p.waitForTimeout(4000);

const next = p.locator('[data-qa="onboarding-footer-primary-button"]').first();
console.log('next enabled:', await next.isEnabled().catch(() => '?'));
if (await next.isEnabled().catch(() => false)) {
  await next.click({ force: true, timeout: 25000 }).catch((e) => console.log('next err', e.message.slice(0, 120)));
  await p.waitForTimeout(15000);
}
console.log('URL:', p.url());
const body = (await p.innerText('body').catch(() => '')).replace(/\n{2,}/g, '\n');
console.log('=== BODY TAIL ===');
console.log(body.slice(-2200));
await p.screenshot({ path: 'D:\\QA\\hay-pdf (3)\\qa\\deploy\\69-selected.png', fullPage: true });
await browser.close();
