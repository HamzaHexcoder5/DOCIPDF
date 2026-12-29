import { chromium } from 'playwright';
import fs from 'fs';
import path from 'path';

const BASE = process.env.QA_BASE || 'https://hay-pdf.ai.studio';
const OUT = 'D:/QA/hay-pdf (3)/qa/artifacts';
const SHOTS = path.join(OUT, 'axe-shots');
fs.mkdirSync(SHOTS, { recursive: true });

const pagePath = 'D:/QA/hay-pdf (3)/qa/harness/node_modules/@axe-core/playwright/node_modules/axe-core/axe.min.js';
const altPath = 'D:/QA/hay-pdf (3)/qa/harness/node_modules/axe-core/axe.min.js';
const axeSrc = fs.existsSync(pagePath) ? fs.readFileSync(pagePath, 'utf8') : fs.readFileSync(altPath, 'utf8');

const ROUTES = ['home', 'tools', 'document-rescue', 'document-dna', 'privacy-radar', 'layout-memory', 'pricing', 'how-it-works', 'reviews', 'contact', 'human-review', 'about', 'faq', 'privacy', 'terms', 'refunds', 'security', 'blog', 'login', 'register', 'dashboard'];

let browser;
for (let i = 0; i < 6; i++) {
  try { browser = await chromium.connectOverCDP('http://127.0.0.1:9333'); break; } catch (e) { console.log('connect retry', i + 1, e.message.slice(0, 60)); await new Promise((r) => setTimeout(r, 4000)); }
}
if (!browser) throw new Error('CDP connect failed');
const ctx = browser.contexts()[0];
const out = [];

for (const route of ROUTES) {
  for (const vp of [{ n: 'desktop', w: 1920, h: 1080 }, { n: 'mobile', w: 375, h: 667 }]) {
    const page = await ctx.newPage();
    await page.setViewportSize({ width: vp.w, height: vp.h });
    await page.goto(`${BASE}/?page=${route}`, { waitUntil: 'load', timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(2500);
    await page.addScriptTag({ content: axeSrc });
    let res = { route, viewport: vp.n, violations: [] };
    try {
      const r = await page.evaluate(async () => {
        return await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } });
      });
      res.violations = r.violations.map((v) => ({
        id: v.id, impact: v.impact, help: v.help, description: v.description,
        nodes: v.nodes.length,
        targets: v.nodes.slice(0, 4).map((n) => ({ target: (n.target || []).join(' '), html: (n.html || '').slice(0, 200), failure: (n.failureSummary || '').slice(0, 300) })),
      }));
      if (r.violations.length) await page.screenshot({ path: path.join(SHOTS, `axe_${route}_${vp.n}.png`), fullPage: false });
    } catch (e) {
      res.error = String(e).slice(0, 300);
    }
    const total = res.violations.reduce((a, v) => a + v.nodes, 0);
    console.log(`${route}@${vp.n}: violations=${res.violations.length} nodes=${total}`);
    out.push(res);
    await page.close().catch(() => {});
  }
}
fs.writeFileSync(path.join(OUT, 'json', 'axe-audit.json'), JSON.stringify(out, null, 1));
process.exit(0);