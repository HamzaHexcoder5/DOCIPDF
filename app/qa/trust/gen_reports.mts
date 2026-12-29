import fs from 'node:fs';
import { analyzePdfTrust, generateTrustReportPdf } from '../../src/utils/trustCheck';

const cases: Array<[string, string]> = [
  ['qa/fixtures/trust/signed-valid.pdf', 'report-genuine.pdf'],
  ['qa/fixtures/trust/signed-tampered.pdf', 'report-modified.pdf'],
  ['qa/fixtures/trust/js-launch.pdf', 'report-unsigned.pdf'],
  ['qa/fixtures/trust/signed-multisig.pdf', 'report-multisig.pdf'],
];
fs.mkdirSync('qa/artifacts/trust', { recursive: true });
for (const [src, out] of cases) {
  const bytes = new Uint8Array(fs.readFileSync(src));
  const r = await analyzePdfTrust(bytes, src.split('/').pop()!);
  const pdf = await generateTrustReportPdf(r);
  fs.writeFileSync('qa/artifacts/trust/' + out, pdf);
  console.log('wrote', out, pdf.length, 'bytes — verdict', r.verdict);
}
