// Engine smoke test — run with: npx tsx qa/trust/smoke.mts
import fs from 'node:fs';
import path from 'node:path';
import { analyzePdfTrust } from '../../src/utils/trustCheck';

const FIX = path.resolve('qa/fixtures');

async function run(label: string, file: string) {
  const full = path.join(FIX, file);
  if (!fs.existsSync(full)) {
    console.log(`SKIP ${label} (missing ${file})`);
    return null;
  }
  const bytes = new Uint8Array(fs.readFileSync(full));
  try {
    const stages: string[] = [];
    const report = await analyzePdfTrust(bytes, file, { onStage: (s) => stages.push(s) });
    console.log(
      `OK   ${label.padEnd(34)} verdict=${report.verdict.padEnd(9)} sigs=${report.signatureCount} checks=${report.checks.length} flags=${report.riskFlags} pages=${report.pageCount} rev=${report.revisionLayers} fp=${report.fingerprintSha256 ? report.fingerprintSha256.slice(0, 12) : 'null'}`
    );
    return report;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.log(`ERR  ${label.padEnd(34)} -> ${msg}`);
    return null;
  }
}

const results: Record<string, unknown> = {};
results.unsigned = await run('unsigned simple pdf', 'hay-test-1page.pdf');
results.multipage = await run('3-page pdf', 'hay-test-3page.pdf');
results.clean = await run('clean pdf', 'clean.pdf');
results.corrupt = await run('corrupt pdf', 'corrupt.pdf');
results.empty = await run('empty pdf', 'empty.pdf');
results.notpdf = await run('not-a-pdf txt', 'not-a-pdf.txt');

// dump one full report for inspection
const r = results.unsigned as Awaited<ReturnType<typeof analyzePdfTrust>> | null;
if (r) {
  console.log('\n--- sample report (hay-test-1page.pdf) ---');
  console.log('headline:', r.headline);
  console.log('summary:', r.summary);
  console.log('metadata:', JSON.stringify(r.metadata));
  for (const c of r.checks) console.log(`  [${c.status}] ${c.label}: ${c.detail.slice(0, 110)}`);
}
