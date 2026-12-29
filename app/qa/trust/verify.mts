// PDF Trust Check — engine verification suite.
// Run:  npx tsx qa/trust/verify.mts
// Exits non-zero if any expectation fails.

import fs from 'node:fs';
import path from 'node:path';
import {
  PDFArray,
  PDFContentStream,
  PDFDocument,
  PDFRawStream,
  decodePDFRawStream,
} from 'pdf-lib';
import { analyzePdfTrust, generateTrustReportPdf } from '../../src/utils/trustCheck';
import type { TrustReport } from '../../src/utils/trustCheck';

const FIX = path.resolve('qa/fixtures');
const TRUST = path.join(FIX, 'trust');

/** Extract drawn text from a generated report (content streams are compressed). */
async function reportText(pdf: Uint8Array): Promise<string> {
  const doc = await PDFDocument.load(pdf, { ignoreEncryption: true });
  let out = '';
  for (const page of doc.getPages()) {
    const contents = page.node.normalizedEntries()?.Contents;
    if (!contents) continue;
    const list = contents instanceof PDFArray ? contents.asArray() : [contents];
    for (const ref of list) {
      const stream = doc.context.lookup(ref as never);
      let bytes: Uint8Array | null = null;
      try {
        if (stream instanceof PDFRawStream) bytes = decodePDFRawStream(stream).decode();
        else if (stream instanceof PDFContentStream) bytes = stream.getUnencodedContents();
      } catch {
        bytes = null;
      }
      if (bytes) out += Buffer.from(bytes).toString('latin1');
    }
  }
  // pdf-lib writes text as hex strings: <48415920...> Tj -> decode to readable text
  out = out.replace(/<([0-9A-Fa-f]+)>\s*Tj/g, (_m, hex: string) => {
    let s = '';
    for (let i = 0; i + 1 < hex.length; i += 2) {
      s += String.fromCharCode(parseInt(hex.slice(i, i + 2), 16));
    }
    return s;
  });
  return out;
}

let passed = 0;
const failures: string[] = [];

function check(label: string, ok: boolean, detail = '') {
  if (ok) {
    passed += 1;
    console.log(`  PASS  ${label}${detail ? ` — ${detail}` : ''}`);
  } else {
    failures.push(`${label}${detail ? ` — ${detail}` : ''}`);
    console.log(`  FAIL  ${label}${detail ? ` — ${detail}` : ''}`);
  }
}

async function analyze(rel: string): Promise<TrustReport> {
  const full = path.join(FIX, rel);
  const bytes = new Uint8Array(fs.readFileSync(full));
  return analyzePdfTrust(bytes, path.basename(rel));
}

async function expectError(rel: string): Promise<string> {
  const full = path.join(FIX, rel);
  const bytes = new Uint8Array(fs.readFileSync(full));
  try {
    await analyzePdfTrust(bytes, path.basename(rel));
    return '';
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  }
}

function checkById(r: TrustReport, id: string) {
  return r.checks.find((c) => c.id === id);
}

/* ------------------------------------------------------------------ */
console.log('\n=== 1. Validly signed document must be GENUINE ===');
{
  const r = await analyze(path.join('trust', 'signed-valid.pdf'));
  check('verdict GENUINE', r.verdict === 'GENUINE', `got ${r.verdict}`);
  check('one signature found', r.signatureCount === 1, `got ${r.signatureCount}`);
  const s = r.signatures[0];
  check('digest matches', s?.digestMatches === true, `got ${String(s?.digestMatches)}`);
  check('signature cryptographically valid', s?.signatureCryptographicallyValid === true, `got ${String(s?.signatureCryptographicallyValid)}`);
  check('ByteRange structurally valid', s?.byteRangeStructurallyValid === true);
  check('nothing appended after signing', s?.appendedAfterSigningBytes === 0, `got ${s?.appendedAfterSigningBytes}`);
  check('signer certificate parsed', !!s?.signer, s?.signer?.commonName ?? 'none');
  check('signer is self-signed', s?.signer?.selfSigned === true);
  check('hash reported as SHA-256', s?.hashAlgorithm === 'SHA-256', s?.hashAlgorithm ?? '');
  check('signing time read', !!s?.signedAt, s?.signedAt ?? '');
  check('signed bytes cover the document', (s?.signedBytesLength ?? 0) > 1000, String(s?.signedBytesLength));
  check('digest check passed', checkById(r, 'digest')?.status === 'pass');
  check('crypto check passed', checkById(r, 'crypto')?.status === 'pass');
  check('coverage check passed', checkById(r, 'coverage')?.status === 'pass');
  check('no fail-level checks', r.checks.every((c) => c.status !== 'fail'), r.checks.map((c) => `${c.id}:${c.status}`).join(' '));
  check('has fingerprint', (r.fingerprintSha256 ?? '').length === 64);
}

/* ------------------------------------------------------------------ */
console.log('\n=== 1b. ECDSA and PAdES/CAdES signatures must also be GENUINE ===');
{
  const ec = await analyze(path.join('trust', 'signed-ecdsa.pdf'));
  check('ECDSA verdict GENUINE', ec.verdict === 'GENUINE', `got ${ec.verdict}`);
  const s = ec.signatures[0];
  check('ECDSA digest matches', s?.digestMatches === true, String(s?.digestMatches));
  check('ECDSA crypto valid', s?.signatureCryptographicallyValid === true, String(s?.signatureCryptographicallyValid));
  check('ECDSA algorithm reported', /ECDSA/i.test(s?.signatureAlgorithm ?? ''), s?.signatureAlgorithm ?? '');
  check('ECDSA signer parsed', s?.signer?.commonName === 'HAY QA EC Signer', s?.signer?.commonName ?? 'none');

  const pades = await analyze(path.join('trust', 'signed-pades.pdf'));
  check('PAdES verdict GENUINE', pades.verdict === 'GENUINE', `got ${pades.verdict}`);
  const p = pades.signatures[0];
  check('PAdES subfilter read', p?.subFilter === 'ETSI.CAdES.detached', p?.subFilter ?? '');
  check('PAdES format labelled', /CAdES/i.test(p?.formatLabel ?? ''), p?.formatLabel ?? '');
  check('PAdES crypto valid', p?.signatureCryptographicallyValid === true, String(p?.signatureCryptographicallyValid));
}

/* ------------------------------------------------------------------ */
console.log('\n=== 1c. Two genuine signatures (countersignature) must be GENUINE ===');
{
  const multi = await analyze(path.join('trust', 'signed-multisig.pdf'));
  check('two signatures found', multi.signatureCount === 2, String(multi.signatureCount));
  check('multi-signature verdict GENUINE', multi.verdict === 'GENUINE', `got ${multi.verdict}`);
  check('both digests match', multi.signatures.every((s) => s.digestMatches === true), JSON.stringify(multi.signatures.map((s) => s.digestMatches)));
  check('both signatures crypto-valid', multi.signatures.every((s) => s.signatureCryptographicallyValid === true), JSON.stringify(multi.signatures.map((s) => s.signatureCryptographicallyValid)));
  check('earlier signer has later bytes (covered by countersignature)', (multi.signatures[0]?.appendedAfterSigningBytes ?? 0) > 0, String(multi.signatures[0]?.appendedAfterSigningBytes));
  check('final signer has nothing after it', (multi.signatures[1]?.appendedAfterSigningBytes ?? -1) === 0, String(multi.signatures[1]?.appendedAfterSigningBytes));
  check('coverage check passes for countersigned file', checkById(multi, 'coverage')?.status === 'pass', checkById(multi, 'coverage')?.detail ?? '');
}

/* ------------------------------------------------------------------ */
console.log('\n=== 2. Tampered signed document must be MODIFIED ===');
{
  const r = await analyze(path.join('trust', 'signed-tampered.pdf'));
  check('verdict MODIFIED', r.verdict === 'MODIFIED', `got ${r.verdict}`);
  const s = r.signatures[0];
  check('digest does NOT match', s?.digestMatches === false, `got ${String(s?.digestMatches)}`);
  // The PKCS#7 signature covers the signed attributes (untouched), so it stays
  // valid — the byte-range digest is what proves the content changed.
  check('PKCS#7 over attributes still valid', s?.signatureCryptographicallyValid === true, `got ${String(s?.signatureCryptographicallyValid)}`);
  check('digest check failed', checkById(r, 'digest')?.status === 'fail');
  check('headline says changed after signing', /changed after signing|altered/i.test(r.headline), r.headline);
}

/* ------------------------------------------------------------------ */
console.log('\n=== 3. Signed then appended (incremental update) must be MODIFIED ===');
{
  const r = await analyze(path.join('trust', 'signed-appended.pdf'));
  check('verdict MODIFIED', r.verdict === 'MODIFIED', `got ${r.verdict}`);
  const s = r.signatures[0];
  check('digest still matches original', s?.digestMatches === true, `got ${String(s?.digestMatches)}`);
  check('appended bytes detected', (s?.appendedAfterSigningBytes ?? 0) > 0, String(s?.appendedAfterSigningBytes));
  check('coverage check failed', checkById(r, 'coverage')?.status === 'fail');
  check('headline mentions added after signing', /added after/i.test(r.headline), r.headline);
}

/* ------------------------------------------------------------------ */
console.log('\n=== 4. Unsigned / forensic fixtures ===');
{
  const r = await analyze(path.join('trust', 'signed-empty-field.pdf'));
  check('empty sig field -> UNSIGNED', r.verdict === 'UNSIGNED', r.verdict);
  check('placeholder warning present', checkById(r, 'placeholder')?.status === 'warn');

  const hidden = await analyze(path.join('trust', 'hidden-text.pdf'));
  check('hidden text detected', hidden.invisibleTextPages.length > 0, JSON.stringify(hidden.invisibleTextPages));
  check('invisible-text check FAIL', checkById(hidden, 'invisible-text')?.status === 'fail');
  check('hidden text does not crash verdict path', ['UNSIGNED', 'MODIFIED'].includes(hidden.verdict), hidden.verdict);

  const zero = await analyze(path.join('trust', 'zero-opacity.pdf'));
  check('zero opacity detected', zero.zeroOpacityPages.length > 0, JSON.stringify(zero.zeroOpacityPages));
  check('zero-opacity check WARN', checkById(zero, 'zero-opacity')?.status === 'warn');

  const jsLaunch = await analyze(path.join('trust', 'js-launch.pdf'));
  check('javascript detected', jsLaunch.hasJavascript);
  check('launch action detected', jsLaunch.hasLaunchAction);
  check('open action detected', jsLaunch.hasOpenAction);
  check('active-content FAIL', checkById(jsLaunch, 'active-content')?.status === 'fail');

  const jsOnly = await analyze(path.join('trust', 'js-only.pdf'));
  check('js-only has no launch', !jsOnly.hasLaunchAction);
  check('active-content WARN for js-only', checkById(jsOnly, 'active-content')?.status === 'warn');

  const emb = await analyze(path.join('trust', 'embedded-files.pdf'));
  check('embedded files detected', emb.hasEmbeddedFiles);
  check('attachments INFO', checkById(emb, 'attachments')?.status === 'info');

  const blank = await analyze(path.join('trust', 'blank-page.pdf'));
  check('blank page detected', blank.blankPages.includes(1), JSON.stringify(blank.blankPages));

  const inc = await analyze(path.join('trust', 'incremental-update.pdf'));
  check('two revision layers', inc.revisionLayers >= 2, String(inc.revisionLayers));
  check('revision check present', !!checkById(inc, 'revisions'), checkById(inc, 'revisions')?.status ?? 'missing');

  const img = await analyze(path.join('trust', 'image-only.pdf'));
  check('image-only page analyzed', img.pageCount === 1 && img.verdict === 'UNSIGNED', `${img.pageCount}p ${img.verdict}`);

  const three = await analyze(path.join('trust', 'mupdf-3page.pdf'));
  check('mupdf 3-page doc analyzed', three.pageCount === 3, String(three.pageCount));
  check('mupdf doc reads metadata', Object.keys(three.metadata).length > 0, JSON.stringify(three.metadata).slice(0, 80));
}

/* ------------------------------------------------------------------ */
console.log('\n=== 5. Existing / hostile fixtures must fail friendly ===');
{
  const msgEnc = await expectError(path.join('trust', 'encrypted.pdf'));
  check('encrypted -> friendly password message', /password-protected or encrypted/i.test(msgEnc), msgEnc);

  const msgCorrupt = await expectError(path.join('corrupt.pdf'));
  check('corrupt -> friendly damage message', /damaged or is not a valid PDF/i.test(msgCorrupt), msgCorrupt);

  const msgEmpty = await expectError(path.join('empty.pdf'));
  check('empty -> friendly empty message', /empty \(0 bytes\)/i.test(msgEmpty), msgEmpty);

  const msgNotPdf = await expectError(path.join('not-a-pdf.txt'));
  check('not-a-pdf -> friendly damage message', /damaged or is not a valid PDF/i.test(msgNotPdf), msgNotPdf);

  const clean = await analyze(path.join('clean.pdf'));
  check('clean.pdf -> UNSIGNED, no fails', clean.verdict === 'UNSIGNED' && clean.checks.every((c) => c.status !== 'fail'));

  const one = await analyze(path.join('hay-test-1page.pdf'));
  check('hay-test-1page -> UNSIGNED', one.verdict === 'UNSIGNED');

  const three = await analyze(path.join('hay-test-3page.pdf'));
  check('hay-test-3page -> UNSIGNED, 3 pages', three.verdict === 'UNSIGNED' && three.pageCount === 3);
}

/* ------------------------------------------------------------------ */
console.log('\n=== 6. Report PDF generation ===');
{
  const r = await analyze(path.join('trust', 'signed-valid.pdf'));
  const pdf = await generateTrustReportPdf(r);
  const head = Buffer.from(pdf.subarray(0, 8)).toString('latin1');
  check('report has %PDF header', head.startsWith('%PDF-'), head);
  check('report has pages', pdf.length > 4000, `${pdf.length} bytes`);
  const txt = await reportText(pdf);
  check('report includes verdict text', /VERDICT/.test(txt) && /GENUINE/.test(txt), txt.slice(0, 120));
  check('report includes filename', txt.includes('signed-valid.pdf'), 'search failed');
  check('report includes signature detail', /HAY QA Signer/.test(txt), 'search failed');
  check('report includes fingerprint', /Fingerprint \(SHA-256\)/.test(txt), 'search failed');

  const r2 = await analyze(path.join('trust', 'signed-tampered.pdf'));
  const pdf2 = await generateTrustReportPdf(r2);
  const txt2 = await reportText(pdf2);
  check('tampered report includes MODIFIED', /VERDICT/.test(txt2) && /MODIFIED/.test(txt2), 'search failed');

  const r3 = await analyze(path.join('clean.pdf'));
  const pdf3 = await generateTrustReportPdf(r3);
  check('unsigned report generated', pdf3.length > 3000, `${pdf3.length} bytes`);
  const txt3 = await reportText(pdf3);
  check('unsigned report includes verdict', /VERDICT/.test(txt3) && /UNSIGNED/.test(txt3), 'search failed');

  const r4 = await analyze(path.join('trust', 'js-launch.pdf'));
  const pdf4 = await generateTrustReportPdf(r4);
  const txt4 = await reportText(pdf4);
  check('forensics report lists checks', txt4.includes('Active content'), 'search failed');
}

/* ------------------------------------------------------------------ */
console.log('\n=== 7. Idempotence & robustness ===');
{
  const rel = path.join('trust', 'signed-valid.pdf');
  const a = await analyze(rel);
  const b = await analyze(rel);
  check('repeated analysis is stable', a.verdict === b.verdict && a.fingerprintSha256 === b.fingerprintSha256);

  // truncated / garbage inputs must not throw unexpected errors
  const full = new Uint8Array(fs.readFileSync(path.join(FIX, 'trust', 'signed-valid.pdf')));
  for (const cut of [0, 1, 5, 100, 999, 8000, full.length - 1]) {
    const slice = full.slice(0, cut);
    let outcome = 'ok';
    try {
      await analyzePdfTrust(slice, 'truncated.pdf');
    } catch (err) {
      outcome = err instanceof Error ? err.message : String(err);
    }
    const friendly = outcome === 'ok' || /damaged or is not a valid PDF|empty \(0 bytes\)/.test(outcome);
    check(`truncated to ${cut} bytes stays friendly`, friendly, outcome.slice(0, 90));
  }
}

/* ------------------------------------------------------------------ */
console.log('\n=== 8. Real-world PDFs (no crash, sensible verdict, report OK) ===');
{
  const realDir = path.join(FIX, 'real');
  const realFiles = fs.existsSync(realDir)
    ? fs.readdirSync(realDir).filter((f) => f.toLowerCase().endsWith('.pdf')).sort()
    : [];
  check('real-world corpus present', realFiles.length >= 5, `${realFiles.length} files`);

  for (const name of realFiles) {
    const rel = path.join('real', name);
    const full = path.join(FIX, rel);
    const bytes = new Uint8Array(fs.readFileSync(full));
    let report: TrustReport | null = null;
    let message = '';
    try {
      report = await analyzePdfTrust(bytes, name);
    } catch (err) {
      message = err instanceof Error ? err.message : String(err);
    }
    if (report) {
      check(`${name}: valid verdict`, ['GENUINE', 'MODIFIED', 'UNSIGNED'].includes(report.verdict), report.verdict);
      check(`${name}: page count > 0`, report.pageCount > 0, String(report.pageCount));
      check(`${name}: has checks`, report.checks.length > 0, String(report.checks.length));
      const pdf = await generateTrustReportPdf(report);
      const head = Buffer.from(pdf.subarray(0, 5)).toString('latin1');
      check(`${name}: report is a PDF`, head === '%PDF-' && pdf.length > 2000, `${pdf.length} bytes`);
    } else {
      // Encrypted samples are the only acceptable non-report outcome.
      check(`${name}: only encrypted files may be refused`, /password-protected or encrypted/i.test(message), message);
    }
  }
}

/* ------------------------------------------------------------------ */
console.log(`\n===== RESULT: ${passed} passed, ${failures.length} failed =====`);
if (failures.length > 0) {
  failures.forEach((f) => console.log(`  ✗ ${f}`));
  process.exitCode = 1;
} else {
  console.log('  All Trust Check engine expectations met.');
}
