import { chromium } from 'playwright';

const browser = await chromium.connectOverCDP('http://127.0.0.1:9334', { timeout: 120000 });
const ctx = browser.contexts()[0];
let p = ctx.pages().find((x) => /deployments\/settings/.test(x.url())) || (await ctx.newPage());
p.setDefaultTimeout(120000);

// Inspect the FileUploader chunk source for endpoints
const js = await p.evaluate(async () => {
  const res = await fetch('/assets/chunk/FileUploader.CRgUS2ko.js');
  return await res.text();
}).catch((e) => 'ERR ' + e.message);

console.log('len:', js.length);
const urls = [...new Set((js.match(/["'`][^"'`\s]{0,80}(?:upload|prepare|presign|multipart|s3|hstgr)[^"'`\s]{0,80}["'`]/gi) || []))];
console.log('URLS:', JSON.stringify(urls.slice(0, 30), null, 1));
const paths = [...new Set((js.match(/\/api\/[a-z0-9\/_-]{3,70}/gi) || []))];
console.log('API PATHS:', JSON.stringify(paths.slice(0, 30), null, 1));
await browser.close();
