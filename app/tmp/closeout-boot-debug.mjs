import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from '../qa/harness/node_modules/playwright/index.mjs';

const origin = 'http://127.0.0.1:4807';
const server = spawn(process.execPath, ['server.js'], {
  env: {...process.env, PORT: '4807', NODE_ENV: 'production', APP_URL: origin, RAZORPAY_ALLOW_LIVE:'false'},
  windowsHide: true,
  stdio:'inherit'
});
let browser;
try {
  for (let attempt=0; ; attempt++) {
    if (await fetch(origin).then(r=>r.ok).catch(()=>false)) break;
    if (attempt===70) throw new Error('Local release did not start.');
    await new Promise(resolve=>setTimeout(resolve,500));
  }
  browser=await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  const pages=['/'];
  for (const path of pages) {
    const page=await browser.newPage({reducedMotion:'reduce'});
    page.on('pageerror', e=>console.log('page error',e.message)); page.on('console', m=>{if(m.type()==='error')console.log(m.text())}); page.on('requestfailed', r=>{if(r.url().startsWith(origin))console.log('failed',r.url(),r.failure())}); let release;
    const stylesheet=new Promise(resolve=>{ release=resolve; });
    await page.route('**/*', async route=>{
      const url=new URL(route.request().url());
      if(url.origin!==origin) return route.abort();
      if(/^\/assets\/index-.*\.css$/.test(url.pathname)) await stylesheet;
      return route.continue();
    });
    try {
      await page.goto(origin+path,{waitUntil:'commit'});
      await page.getByText('Loading DociPDF',{exact:true}).waitFor({state:'visible'});
      assert.equal(await page.locator('#docipdf-prerender').isVisible(),false,path);
      assert.equal(await page.locator('header').isVisible(),false,path);
      assert.equal(await page.locator('.boot-spinner').evaluate(el=>getComputedStyle(el).animationName),'none');
      release();
      await page.locator('header').waitFor({state:'visible',timeout:12000}).catch(async e=>{console.log(await page.locator('body').innerText()); throw e;});
      assert.equal(await page.locator('#docipdf-boot').count(),0,path);
      console.log('Cold CSS and React handoff passed',path);
    } finally { release(); await page.close(); }
  }
  const failure=await browser.newPage();
  await failure.route('**/*',route=>{
    const url=new URL(route.request().url());
    return url.origin!==origin || /^\/assets\/index-.*\.css$/.test(url.pathname) ? route.abort() : route.continue();
  });
  await failure.goto(origin+'/pricing',{waitUntil:'domcontentloaded'});
  await failure.locator('#docipdf-boot-error').waitFor();
  assert(await failure.locator('#docipdf-prerender').isVisible());
  assert.equal(await failure.locator('header').count(),0);
  console.log('Stylesheet failure shows styled fallback and retry message.');
} finally {
  await browser?.close();
  server.kill();
}


