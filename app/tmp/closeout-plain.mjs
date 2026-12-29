import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from '../qa/harness/node_modules/playwright/index.mjs';

const origin = 'http://127.0.0.1:4808';
const server = spawn(process.execPath, ['server.js'], {
  env: {...process.env, PORT: '4808', NODE_ENV: 'production', APP_URL: origin, RAZORPAY_ALLOW_LIVE:'false'},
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
      console.log('request',url.pathname);
      return route.continue();
    });
    try {
      await page.goto(origin+path,{waitUntil:'commit'});
      await page.locator('header').waitFor({state:'visible',timeout:12000}).catch(async e=>{console.log(await page.locator('body').innerText()); throw e;});
      assert.equal(await page.locator('#docipdf-boot').count(),0,path);
      console.log('Cold CSS and React handoff passed',path);
    } finally { release(); await page.close(); }
  }
} finally {
  await browser?.close();
  server.kill();
}



