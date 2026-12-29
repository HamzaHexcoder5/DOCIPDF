import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts';
const URL = process.argv[2] || 'https://hay-pdf.ai.studio/';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9333');
const ctx = browser.contexts()[0];
const page = ctx.pages()[0] || (await ctx.newPage());

const consoleMsgs = [];
const failed = [];
page.on('console', (m) => {
  if (['error', 'warning'].includes(m.type())) consoleMsgs.push({ type: m.type(), text: m.text() });
});
page.on('pageerror', (e) => consoleMsgs.push({ type: 'pageerror', text: String(e) }));
page.on('requestfailed', (r) => failed.push({ url: r.url(), err: r.failure()?.errorText }));
page.on('response', (r) => {
  if (r.status() >= 400) failed.push({ url: r.url(), status: r.status() });
});

await page.goto(URL, { waitUntil: 'networkidle', timeout: 90000 }).catch((e) => console.log('goto err', e.message));
await page.waitForTimeout(5000);

const info = await page.evaluate(() => {
  const authKeys = Object.keys(localStorage).filter((k) => k.startsWith('firebase:authUser'));
  let authUser = null;
  if (authKeys[0]) {
    try { const u = JSON.parse(localStorage.getItem(authKeys[0])); authUser = { uid: u.uid, email: u.email, name: u.displayName }; } catch {}
  }
  const bodyText = document.body.innerText.slice(0, 400);
  return {
    url: location.href,
    title: document.title,
    authKeys,
    authUser,
    guestUses: localStorage.getItem('hay_pdf_guest_uses'),
    introSeen: sessionStorage.getItem('hay_pdf_intro_seen'),
    navHasSignIn: /sign in|sign up|get started/i.test(document.body.innerText),
    bodyText,
    docHeight: document.documentElement.scrollHeight,
    innerWidth: innerWidth,
    scrollWidth: document.documentElement.scrollWidth,
  };
});

fs.mkdirSync(path.join(OUT, 'screenshots'), { recursive: true });
await page.screenshot({ path: path.join(OUT, 'screenshots', 'smoke-home.png'), fullPage: false });
console.log(JSON.stringify({ info, consoleMsgs: consoleMsgs.slice(0, 30), failed: failed.slice(0, 30) }, null, 2));
await page.close().catch(() => {});
await browser.close();