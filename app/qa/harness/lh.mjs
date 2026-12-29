import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';

const url = process.argv[2] || 'https://hay-pdf.ai.studio/';
const formFactor = process.argv[3] || 'desktop';
const outPath = process.argv[4] || 'D:/QA/hay-pdf (3)/qa/artifacts/lighthouse/out.json';

const chrome = await chromeLauncher.launch({
  chromePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  chromeFlags: ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--user-data-dir=D:/QA/lhprofile'],
  logLevel: 'error',
});
console.log('chrome launched on', chrome.port);
const result = await lighthouse(url, { port: chrome.port, output: 'json', logLevel: 'error', onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'] }, undefined);
const lhr = result.lhr;
const scores = Object.fromEntries(Object.entries(lhr.categories).map(([k, v]) => [k, Math.round((v.score || 0) * 100)]));
const a = lhr.audits;
const metrics = {
  scores,
  fcp: a['first-contentful-paint']?.displayValue, lcp: a['largest-contentful-paint']?.displayValue,
  tbt: a['total-blocking-time']?.displayValue, cls: a['cumulative-layout-shift']?.displayValue,
  si: a['speed-index']?.displayValue, tti: a['interactive']?.displayValue,
  byteWeight: a['total-byte-weight']?.displayValue,
};
console.log(JSON.stringify(metrics, null, 1));
const fs = await import('fs');
fs.writeFileSync(outPath, JSON.stringify({ scores, metrics, audits: Object.fromEntries(Object.entries(a).map(([k, v]) => [k, { score: v.score, displayValue: v.displayValue }])) }, null, 1));
await chrome.kill();
process.exit(0);