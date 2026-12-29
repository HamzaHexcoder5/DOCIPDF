import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Download,
  Fingerprint,
  Info,
  Layers,
  Loader2,
  Lock,
  FileSearch,
  ShieldCheck,
  ShieldX,
  XCircle,
} from 'lucide-react';
import { FileDropZone } from '../components/FileDropZone';
import { EntitlementNotice } from '../components/EntitlementNotice';
import { ExclusiveAccessBar } from '../components/ExclusiveAccessBar';
import { useExclusiveAccess } from '../hooks/useExclusiveAccess';
import { StaggerItem, StaggerList, TrustCheckMotion } from '../components/PageMotion';
import { useApp } from '../context/AppContext';
import { analyzePdfTrust, generateTrustReportPdf } from '../utils/trustCheck';
import type { CheckStatus, TrustReport, TrustVerdict } from '../utils/trustCheck';
import { readFileAsBytes, triggerDownload } from '../utils/pdfEngine';

const VERDICT_STYLE: Record<
  TrustVerdict,
  { chip: string; title: string; text: string }
> = {
  GENUINE: {
    chip: 'bg-[#0F7A4C]',
    title: 'GENUINE',
    text: 'Every signature is fully verified and nothing was changed after signing.',
  },
  MODIFIED: {
    chip: 'bg-[#C83D00]',
    title: 'MODIFIED',
    text: 'The document no longer matches what was signed — treat it as altered.',
  },
  UNSIGNED: {
    chip: 'bg-[#400847]',
    title: 'UNSIGNED',
    text: 'No verified signature, so authenticity cannot be cryptographically proven.',
  },
};

const STATUS_STYLE: Record<
  CheckStatus,
  { icon: React.ReactNode; text: string; pill: string }
> = {
  pass: {
    icon: <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0F7A4C]" aria-hidden="true" />,
    text: 'text-[#0F7A4C]',
    pill: 'bg-[#0F7A4C]/10 text-[#0F7A4C]',
  },
  warn: {
    icon: <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />,
    text: 'text-[#B45309]',
    pill: 'bg-[#B45309]/10 text-[#B45309]',
  },
  fail: {
    icon: <XCircle className="h-4 w-4 shrink-0 text-[#C83D00]" aria-hidden="true" />,
    text: 'text-[#C83D00]',
    pill: 'bg-[#C83D00]/10 text-[#C83D00]',
  },
  info: {
    icon: <Info className="h-4 w-4 shrink-0 text-[#5D4B61]" aria-hidden="true" />,
    text: 'text-[#5D4B61]',
    pill: 'bg-[#400847]/8 text-[#5D4B61]',
  },
};

const STATUS_WORD: Record<CheckStatus, string> = {
  pass: 'PASS',
  warn: 'WARN',
  fail: 'FAIL',
  info: 'INFO',
};

const fmtBytes = (n: number): string =>
  n >= 1024 * 1024
    ? `${(n / (1024 * 1024)).toFixed(2)} MB`
    : n >= 1024
      ? `${(n / 1024).toFixed(1)} KB`
      : `${n} B`;

const yesNo = (v: boolean): string => (v ? 'Yes' : 'No');

export const TrustCheckPage: React.FC = () => {
  const { recordProcessingJob, notify } = useApp();
  // Trust Check and Signature Checker are both paid per use and both open this
  // surface — a purchased use of either one unlocks it (see exclusiveKeysFor).
  const exclusive = useExclusiveAccess('trust-check');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('Reading document structure...');
  const [report, setReport] = useState<TrustReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runCheck = async (f: File) => {
    if (!exclusive.isAdmin && !exclusive.allowed) {
      notify(
        exclusive.message ||
          'Trust Check is an Exclusive Intelligence tool. Each use is purchased separately.',
        'error'
      );
      return;
    }
    setFile(f);
    setReport(null);
    setError(null);
    setBusy(true);
    setStage('Reading document structure...');
    try {
      const bytes = await readFileAsBytes(f);
      const result = await analyzePdfTrust(bytes, f.name, { onStage: setStage });
      // Charge the purchased use BEFORE revealing the verdict — one check = one
      // deduction, and a failed charge never grants access (spec §E).
      await recordProcessingJob({
        toolId: 'trust-check',
        toolName: 'PDF Trust Check',
        fileName: f.name,
        originalSize: bytes.length,
        outputSize: bytes.length,
        summary: `Verdict ${result.verdict} — ${result.signatureCount} signature(s), ${result.checks.filter((c) => c.status === 'fail').length} failing check(s).`,
        inputPages: result.pageCount,
      });
      setReport(result);
      notify(
        result.verdict === 'GENUINE'
          ? 'Trust Check: signature verified, document is genuine.'
          : result.verdict === 'MODIFIED'
            ? 'Trust Check: this document shows clear signs of modification.'
            : 'Trust Check complete — no verified signature found.',
        result.verdict === 'GENUINE' ? 'success' : 'info'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'We could not read this file.';
      setError(msg);
      notify(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const downloadReport = async () => {
    if (!report || !file) return;
    // The report is an export of the check already paid for — never a second
    // charge for the same purchased use.
    setBusy(true);
    setStage('Preparing the Trust Report...');
    try {
      const pdf = await generateTrustReportPdf(report);
      triggerDownload(pdf, `trust-check_${report.fileName.replace(/\.pdf$/i, '')}.pdf`);
      await recordProcessingJob({
        toolId: 'trust-check',
        toolName: 'PDF Trust Check Report',
        fileName: report.fileName,
        originalSize: report.fileSize,
        outputSize: pdf.length,
        summary: `Trust Report exported — verdict ${report.verdict}.`,
        skipCharge: true,
      });
      notify('Trust Report downloaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not build the report.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const verdict = report ? VERDICT_STYLE[report.verdict] : null;
  const failCount = report ? report.checks.filter((c) => c.status === 'fail').length : 0;
  const warnCount = report ? report.checks.filter((c) => c.status === 'warn').length : 0;

  return (
    <div>
      <section className="relative overflow-hidden bg-[#E7B0DE] border-b border-[#400847]/15">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: 'radial-gradient(120% 120% at 100% 0%, rgba(255,255,255,0.45), transparent 55%)' }}
        />
        <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#400847]/15 bg-white/60 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-[#400847] shadow-xs sm:text-[11px]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#FF5A0A]" aria-hidden="true" />
            Signature Verification & Tamper Forensics
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-display font-extrabold leading-[1.1] tracking-tight text-[#400847]">
            PDF Trust Check
          </h1>
          <p className="mt-2.5 max-w-3xl text-sm font-medium leading-relaxed text-[#400847]/80 sm:text-base">
            Verify digital signatures cryptographically, detect edits made after signing, and expose hidden text, JavaScript, and metadata tricks — in plain English. Your document never leaves this browser.
          </p>
          <div className="mt-5">
            <TrustCheckMotion active={busy} />
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <EntitlementNotice />

        <ExclusiveAccessBar toolId="trust-check" productName="Trust Check" />

        <FileDropZone label="Upload a PDF to verify its signature and integrity" onFilesSelected={(fs) => runCheck(fs[0])} />

        {busy && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl bg-white border border-[#400847]/15 p-6 flex items-center gap-3 text-sm text-[#400847]"
            role="status"
            aria-live="polite"
          >
            <Loader2 className="w-5 h-5 animate-spin text-[#FF5A0A]" />
            <span>{stage}</span>
          </motion.div>
        )}

        {file && !busy && report && verdict && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6"
          >
            {/* ---------------- verdict banner ---------------- */}
            <div className="rounded-2xl bg-white border border-[#400847]/15 overflow-hidden">
              <div className={`${verdict.chip} px-5 py-5 sm:px-6 flex flex-wrap items-center gap-4 text-white`}>
                <div className="h-12 w-12 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
                  {report.verdict === 'GENUINE' ? (
                    <ShieldCheck className="h-6 w-6" aria-hidden="true" />
                  ) : report.verdict === 'MODIFIED' ? (
                    <ShieldX className="h-6 w-6" aria-hidden="true" />
                  ) : (
                    <FileSearch className="h-6 w-6" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-white">Verdict</p>
                  <p className="text-2xl font-display font-extrabold leading-tight sm:text-3xl">{verdict.title}</p>
                  <p className="mt-1 text-xs text-white sm:text-sm">{verdict.text}</p>
                </div>
              </div>
              <div className="p-5 sm:p-6 space-y-1.5">
                <p className="text-sm font-semibold text-[#400847]">{report.headline}</p>
                <p className="text-sm leading-relaxed text-[#5D4B61]">{report.summary}</p>

                <div className="grid grid-cols-2 gap-3 pt-4 sm:grid-cols-4">
                  <StatBox icon={<FileSearch className="h-3.5 w-3.5" />} label="File" value={report.fileName} mono truncate />
                  <StatBox icon={<Layers className="h-3.5 w-3.5" />} label="Pages / Revisions" value={`${report.pageCount} / ${report.revisionLayers}`} />
                  <StatBox icon={<Calendar className="h-3.5 w-3.5" />} label="Analyzed" value={new Date(report.analyzedAt).toLocaleString('en-GB')} />
                  <StatBox
                    icon={<AlertTriangle className="h-3.5 w-3.5" />}
                    label="Findings"
                    value={`${failCount} fail · ${warnCount} warn`}
                  />
                </div>
              </div>
            </div>

            {/* ---------------- signatures ---------------- */}
            <div className="rounded-2xl bg-white border border-[#400847]/15 p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-display font-bold text-[#400847]">Digital Signatures ({report.signatureCount})</h2>
                  <p className="text-xs text-[#5D4B61]">
                    Digest and public-key checks are recomputed in this browser from the signed byte ranges.
                  </p>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-bold uppercase tracking-wider ${
                    report.signatureCount === 0 ? 'bg-[#400847]/8 text-[#5D4B61]' : 'bg-[#E7B0DE]/60 text-[#400847]'
                  }`}
                >
                  {report.signatureCount === 0 ? 'No signature present' : 'Signature found'}
                </span>
              </div>

              {report.signatureCount === 0 ? (
                <p className="rounded-xl bg-[#FAF8FB] border border-[#400847]/10 p-4 text-sm text-[#5D4B61]">
                  This document carries no digital signature, so nothing binds it to its author. Anyone can rewrite an unsigned file and re-save it without any visible trace.
                </p>
              ) : (
                <div className="space-y-4">
                  {report.signatures.map((sig) => (
                    <div key={sig.fieldName} className="rounded-xl border border-[#400847]/12 bg-[#FAF8FB] p-4 sm:p-5 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="font-display font-bold text-[#400847] break-all">{sig.fieldName}</p>
                        <span className="text-xs font-mono text-[#5D4B61]">{sig.formatLabel}</span>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <ResultRow label="Content digest" ok={sig.digestMatches} okText="Matches the signed bytes" badText="Does not match — content changed" unknownText="Could not be checked" />
                        <ResultRow
                          label="Public-key signature"
                          ok={sig.signatureCryptographicallyValid}
                          okText="Cryptographically valid"
                          badText="Invalid — forged or broken"
                          unknownText={sig.verificationNote || 'Could not be checked'}
                        />
                      </div>

                      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 border-t border-[#400847]/10 pt-3 text-xs sm:grid-cols-2">
                        <MetaRow label="Signer" value={sig.signer?.commonName || sig.declaredSignerName || 'Not stated'} />
                        <MetaRow label="Signed at" value={sig.signedAt ? new Date(sig.signedAt).toLocaleString('en-GB') : 'Not stated'} />
                        <MetaRow label="Reason" value={sig.reason || 'Not stated'} />
                        <MetaRow label="Location" value={sig.location || 'Not stated'} />
                        <MetaRow label="Hash / algorithm" value={`${sig.hashAlgorithm} · ${sig.signatureAlgorithm}`} />
                        <MetaRow
                          label="Signed coverage"
                          value={
                            sig.byteRangeStructurallyValid
                              ? `${sig.signedBytesLength.toLocaleString('en-US')} bytes signed${
                                  sig.appendedAfterSigningBytes > 0
                                    ? ` · ${sig.appendedAfterSigningBytes.toLocaleString('en-US')} appended after signing`
                                    : ''
                                }`
                              : 'Invalid or missing byte range'
                          }
                        />
                        <MetaRow
                          label="Certificate"
                          value={
                            sig.signer
                              ? `${sig.signer.issuerCommonName || 'Unknown issuer'}${
                                  sig.signer.selfSigned ? ' · self-signed' : ''
                                } · valid ${sig.signer.validFrom ? new Date(sig.signer.validFrom).toLocaleDateString('en-GB') : '?'} → ${
                                  sig.signer.validTo ? new Date(sig.signer.validTo).toLocaleDateString('en-GB') : '?'
                                }`
                              : 'No embedded certificate'
                          }
                        />
                      </dl>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* ---------------- checks ---------------- */}
            <div className="rounded-2xl bg-white border border-[#400847]/15 p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-lg font-display font-bold text-[#400847]">Forensic Checks ({report.checks.length})</h2>
                <p className="text-xs text-[#5D4B61]">
                  Hidden text, transparency tricks, JavaScript, embedded files, revision layers and metadata trails.
                </p>
              </div>
              <StaggerList className="divide-y divide-[#400847]/10">
                {report.checks.map((c) => (
                  <StaggerItem key={c.id}>
                    <div className="py-3 flex items-start gap-3 px-1 sm:px-2">
                      <span className="mt-0.5">{STATUS_STYLE[c.status].icon}</span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-semibold text-[#400847]">{c.label}</p>
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold tracking-wider ${STATUS_STYLE[c.status].pill}`}>
                            {STATUS_WORD[c.status]}
                          </span>
                        </div>
                        <p className={`mt-0.5 text-xs leading-relaxed ${STATUS_STYLE[c.status].text}`}>{c.detail}</p>
                      </div>
                    </div>
                  </StaggerItem>
                ))}
              </StaggerList>
            </div>

            {/* ---------------- metadata / fingerprint ---------------- */}
            <div className="rounded-2xl bg-white border border-[#400847]/15 p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-lg font-display font-bold text-[#400847]">Document Metadata & Fingerprint</h2>
                <p className="text-xs text-[#5D4B61]">What the file declares about itself, plus a tamper-evident SHA-256 fingerprint.</p>
              </div>

              <div className="rounded-xl bg-[#FAF8FB] border border-[#400847]/10 p-4 space-y-1.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5D4B61]">
                  <Fingerprint className="h-3.5 w-3.5 text-[#FF5A0A]" aria-hidden="true" />
                  Fingerprint (SHA-256)
                </p>
                <p className="font-mono text-xs leading-relaxed text-[#400847] break-all">
                  {report.fingerprintSha256 || 'Not available'}
                </p>
                <p className="text-[11px] text-[#5D4B61]">
                  {fmtBytes(report.fileSize)} · PDF {report.pdfVersion || '?'} ·{' '}
                  {yesNo(report.encrypted)} encrypted · {report.formFieldCount} form field(s)
                </p>
              </div>

              {Object.keys(report.metadata).length === 0 ? (
                <p className="text-sm text-[#5D4B61]">No document information dictionary was found.</p>
              ) : (
                <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
                  {Object.entries(report.metadata).map(([k, v]) => (
                    <MetaRow key={k} label={k} value={v} />
                  ))}
                </dl>
              )}

              {report.processingNotes.length > 0 && (
                <ul className="space-y-1 border-t border-[#400847]/10 pt-3">
                  {report.processingNotes.map((n) => (
                    <li key={n} className="text-xs text-[#5D4B61]">
                      · {n}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* ---------------- download ---------------- */}
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              className="rounded-2xl bg-[#E7B0DE]/35 border border-[#400847]/15 p-5 flex flex-wrap items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <p className="font-display font-bold text-[#400847]">Keep the evidence</p>
                <p className="text-xs text-[#400847]/85 mt-0.5">
                  Export the full verdict, every check, and the fingerprint as a signed-off PDF report.
                </p>
              </div>
              <button
                type="button"
                onClick={downloadReport}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#400847] hover:bg-[#2E0533] text-white text-sm font-semibold cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download Trust Report</span>
              </button>
            </motion.div>
          </motion.div>
        )}

        {file && !busy && !report && (
          <div className="rounded-2xl bg-white border border-[#400847]/15 p-6 flex items-start gap-3">
            <Lock className="w-5 h-5 text-[#5D4B61] mt-0.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#400847]">This file could not be verified</p>
              <p className="text-xs text-[#5D4B61] mt-0.5">
                {error || 'Something went wrong while reading this file. Try again or choose a different document.'}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Small presentational helpers                                        */
/* ------------------------------------------------------------------ */

const StatBox: React.FC<{
  icon: React.ReactNode;
  label: string;
  value: string;
  mono?: boolean;
  truncate?: boolean;
}> = ({ icon, label, value, mono, truncate }) => (
  <div className="rounded-xl bg-[#FAF8FB] border border-[#400847]/10 px-3 py-2.5 min-w-0">
    <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#5D4B61]">
      <span className="text-[#FF5A0A]">{icon}</span>
      {label}
    </p>
    <p
      className={`mt-0.5 text-xs text-[#400847] ${mono ? 'font-mono' : 'font-semibold'} ${
        truncate ? 'truncate' : 'break-words'
      }`}
      title={value}
    >
      {value}
    </p>
  </div>
);

const ResultRow: React.FC<{
  label: string;
  ok: boolean | null;
  okText: string;
  badText: string;
  unknownText: string;
}> = ({ label, ok, okText, badText, unknownText }) => {
  const state = ok === true ? 'pass' : ok === false ? 'fail' : 'info';
  const copy = ok === true ? okText : ok === false ? badText : unknownText;
  return (
    <div className="rounded-lg bg-white border border-[#400847]/10 px-3 py-2.5 flex items-start gap-2.5 min-w-0">
      <span className="mt-0.5">{STATUS_STYLE[state].icon}</span>
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-wider text-[#5D4B61]">{label}</p>
        <p className={`text-xs font-semibold ${STATUS_STYLE[state].text}`}>{copy}</p>
      </div>
    </div>
  );
};

const MetaRow: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="flex min-w-0 gap-2">
    <dt className="shrink-0 text-[#5D4B61] font-medium">{label}:</dt>
    <dd className="min-w-0 break-words text-[#400847]">{value}</dd>
  </div>
);
