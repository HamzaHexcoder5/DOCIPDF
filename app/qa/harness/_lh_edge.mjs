import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';
import fs from 'fs';

const url = process.argv[2] || 'http://localhost:4611/';
const formFactor = process.argv[3] || 'mobile';
const outPath = process.argv[4] || 'D:/QA/hay-pdf (3)/qa/artifacts/lh-full.json';

const chrome = await chromeLauncher.launch({
  chromePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  chromeFlags: [
    '--headless=new',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    '--no-sandbox',
    `--user-data-dir=C:/Users/Hamza/AppData/Local/Temp/opencode/lh-${Date.now()}`,
  ],
  logLevel: 'error',
});

const settings = {
  port: chrome.port,
  output: 'json',
  logLevel: 'error',
  maxWaitForLoad: 120000,
  onlyCategories: ['performance', 'accessibility', 'best-practices', 'seo'],
  formFactor,
  screenEmulation:
    formFactor === 'mobile'
      ? { mobile: true, width: 412, height: 823, deviceScaleFactor: 1.75, disabled: false }
      : { mobile: false, width: 1350, height: 940, deviceScaleFactor: 1, disabled: false },
  throttling:
    formFactor === 'mobile'
      ? { rttMs: 150, throughputKbps: 1638.4, cpuSlowdownMultiplier: 4, requestLatencyMs: 562.5, downloadThroughputKbps: 1474.56, uploadThroughputKbps: 675 }
      : { rttMs: 40, throughputKbps: 10240, cpuSlowdownMultiplier: 1, requestLatencyMs: 0, downloadThroughputKbps: 0, uploadThroughputKbps: 0 },
};

const runnerResult = await lighthouse(url, settings);
const lhr = runnerResult.lhr;
const scores = Object.fromEntries(
  Object.entries(lhr.categories).map(([k, v]) => [k, Math.round((v.score || 0) * 100)])
);
const a = lhr.audits;
const metrics = {
  url,
  formFactor,
  scores,
  fcp: a['first-contentful-paint']?.displayValue,
  lcp: a['largest-contentful-paint']?.displayValue,
  tbt: a['total-blocking-time']?.displayValue,
  cls: a['cumulative-layout-shift']?.displayValue,
  si: a['speed-index']?.displayValue,
  tti: a['interactive']?.displayValue,
  byteWeight: a['total-byte-weight']?.displayValue,
  runtimeError: lhr.runtimeError || null,
  runWarnings: lhr.runWarnings || [],
  failing: Object.entries(a)
    .filter(([, v]) => v.score !== null && v.score < 1 && v.scoreDisplayMode !== 'informative')
    .map(([k, v]) => `${k}=${v.score}`)
    .slice(0, 20),
};
console.log(JSON.stringify(metrics, null, 1));
fs.writeFileSync(outPath, JSON.stringify(lhr, null, 1));
await chrome.kill();
process.exit(0);

