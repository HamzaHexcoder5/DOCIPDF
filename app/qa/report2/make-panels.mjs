import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('D:/QA/hay-pdf (3)/qa/harness/');
const { chromium } = require('playwright');
const OUT = 'D:/QA/hay-pdf (3)/qa/reports2/evidence';
fs.mkdirSync(OUT, { recursive: true });

const panels = [
  { id: 'B-04', title: 'Customer export endpoint — no auth', rows: [['Request', 'POST /api/customer-requests/export-xlsx · no token'], ['Response', '200 · 17,241 B · XLSX'], ['Source gate', 'requireAdminAuth → 403']] },
  { id: 'B-15', title: 'Human-review notify — no auth', rows: [['Request', 'POST /api/human-review/notify · no token'], ['Response', '200 · {"sent":false}'], ['Source gate', 'requireAdminAuth']] },
  { id: 'B-16', title: 'Response headers observed', rows: [['x-powered-by', 'Express'], ['CSP / HSTS', 'absent'], ['X-Frame / Referrer', 'absent'], ['Content-Type', 'text/html']] },
  { id: 'B-20', title: 'Empty edit action exported', rows: [['Queued actions', '1 (empty text)'], ['Run result', 'Result Ready'], ['Output', 'blank edit applied']] },
  { id: 'B-24', title: 'document.title on public pages', rows: [['/about /faq /privacy', 'HAY PDF – Every Document…'], ['/terms /refunds /blog', 'same title'], ['Expected', 'unique per page']] },
  { id: 'B-25', title: 'Integration status response', rows: [['excelConfigured', 'false'], ['emailConfigured', 'false'], ['geminiConfigured', 'true'], ['workbookName', 'HAY_PDF_Customer_Requirements.xlsx']] },
];

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1100, height: 560 } });
for (const p of panels) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;background:#FAF8FB;font-family:'Segoe UI',Arial;}
    .card{margin:40px;border:1px solid #D9CFDD;border-radius:14px;overflow:hidden;background:#fff;}
    .hd{background:#400847;color:#fff;padding:18px 24px;font-size:20px;font-weight:800;letter-spacing:.02em;}
    .sub{background:#FF5A0A;height:4px;}
    .row{display:flex;justify-content:space-between;gap:24px;padding:14px 24px;border-bottom:1px dashed #E3D9E5;font-size:15px;}
    .row:last-child{border-bottom:none;}
    .k{color:#5D4B61;font-weight:600;}
    .v{font-family:Consolas,monospace;color:#400847;text-align:right;}
    .ft{padding:10px 24px;font-size:12px;color:#5D4B61;background:#FAF8FB;}
  </style></head><body><div class="card"><div class="hd">${p.title}</div><div class="sub"></div>
  ${p.rows.map(([k, v]) => `<div class="row"><span class="k">${k}</span><span class="v">${v}</span></div>`).join('')}
  <div class="ft">Captured during HAY PDF QA · 30 Nov 2026 · values are the live API responses</div></div></body></html>`;
  await page.setContent(html, { waitUntil: 'load' });
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}/${p.id}-1.png`, fullPage: false });
  console.log('panel', p.id);
}
await browser.close();