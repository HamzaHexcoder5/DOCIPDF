import React, { useState } from 'react';
import { motion } from 'motion/react';
import { CheckSquare, Download, Loader2, ShieldAlert } from 'lucide-react';
import { FileDropZone } from '../components/FileDropZone';
import { EntitlementNotice } from '../components/EntitlementNotice';
import { ExclusiveAccessBar } from '../components/ExclusiveAccessBar';
import { useExclusiveAccess } from '../hooks/useExclusiveAccess';
import { aiFetch } from '../utils/aiApi';
import { PrivacyRadarMotion, StaggerItem, StaggerList } from '../components/PageMotion';
import { useApp } from '../context/AppContext';
import {
  inspectPdfBytes,
  permanentlyRedactPdf,
  readFileAsBytes,
  triggerDownload,
} from '../utils/pdfEngine';
import type { PrivacyFinding } from '../types';

export const PrivacyRadarPage: React.FC = () => {
  const { recordProcessingJob, notify, user } = useApp();
  const exclusive = useExclusiveAccess('privacy-radar');
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [findings, setFindings] = useState<PrivacyFinding[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [pageCount, setPageCount] = useState(1);
  const [redactedResult, setRedactedResult] = useState<{ bytes: Uint8Array; pages: number[]; count: number } | null>(null);

  const scanFile = async (f: File) => {
    // Exclusive Intelligence tool: a purchased use is required up-front.
    // Credits, a subscription or a free plan never unlock it (spec §E).
    if (!exclusive.isAdmin && !exclusive.allowed) {
      notify(
        exclusive.message ||
          'Privacy Radar is an Exclusive Intelligence tool. Each use is purchased separately.',
        'error'
      );
      return;
    }
    setFile(f);
    setBusy(true);
    setFindings([]);
    setSelectedIds(new Set());
    setRedactedResult(null);

    try {
      const b = await readFileAsBytes(f);
      setBytes(b);
      const insp = await inspectPdfBytes(b, f.name, { renderPreviews: false });
      setPageCount(Math.max(1, insp.pageCount));
      const data = await aiFetch<{ findings?: PrivacyFinding[] }>(
        '/api/ai/privacy-radar',
        { pagesText: insp.pages.map((p) => ({ pageNumber: p.pageNumber, text: p.text })) },
        user,
        { signInHint: 'Sign in with a verified account to run Privacy Radar.' }
      );
      const list = (data.findings || []) as PrivacyFinding[];
      // Charge the purchased use BEFORE revealing results — one scan = one
      // deduction, and a failed charge never grants access (spec §E).
      await recordProcessingJob({
        toolId: 'privacy-radar',
        toolName: 'Privacy Radar Scan',
        fileName: f.name,
        originalSize: b.length,
        outputSize: b.length,
        summary: `Scanned ${insp.pageCount} page(s); flagged ${list.length} potential sensitive item(s).`,
        inputPages: insp.pageCount,
      });
      setFindings(list);
      // Do NOT auto-redact; pre-select for user review only
      setSelectedIds(new Set(list.map((x) => x.id)));
      notify(`Privacy Radar found ${list.length} potential sensitive item(s) for your review.`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Scan failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const toggle = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const confirmAndRedact = async () => {
    if (!bytes || !file) return;
    // Redaction is part of the use already charged on the scan — it must never
    // demand a second payment, nor block a paid customer with zero free credits.
    const confirmed = findings.filter((f) => selectedIds.has(f.id));
    if (confirmed.length === 0) {
      notify('Select at least one item to confirm redaction.', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await permanentlyRedactPdf(bytes, confirmed);
      setRedactedResult({ bytes: res.bytes, pages: res.redactedPages, count: res.removedCount });
      await recordProcessingJob({
        toolId: 'privacy-radar',
        toolName: 'Privacy Radar Permanent Redaction',
        fileName: file.name,
        originalSize: bytes.length,
        outputSize: res.bytes.length,
        summary: `Permanently redacted ${confirmed.length} confirmed item(s) across page(s) ${res.redactedPages.join(', ')}.`,
        inputPages: pageCount,
        // Same purchased use as the scan — never deduct twice for one operation.
        skipCharge: true,
      });
      notify('Confirmed items permanently redacted and underlying text removed.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Redaction failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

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
            <ShieldAlert className="h-3.5 w-3.5 text-[#FF5A0A]" aria-hidden="true" />
            PII Detection &amp; Irreversible Redaction
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-display font-extrabold leading-[1.1] tracking-tight text-[#400847]">
            Privacy Radar
          </h1>
          <p className="mt-2.5 max-w-3xl text-sm font-medium leading-relaxed text-[#400847]/80 sm:text-base">
            Scan PDF documents for emails, phone numbers, addresses, identification numbers, personal names, and financial details. Nothing is ever permanently removed without your explicit confirmation.
          </p>
          <div className="mt-5">
            <PrivacyRadarMotion active={busy} />
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <EntitlementNotice />

        <ExclusiveAccessBar toolId="privacy-radar" productName="Privacy Radar" />

        <FileDropZone
          label="Upload a PDF to scan for sensitive information"
          onFilesSelected={(fs) => scanFile(fs[0])}
        />

        {busy && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl bg-white border border-[#400847]/15 p-6 flex items-center gap-3 text-sm text-[#400847]"
          >
            <Loader2 className="w-5 h-5 animate-spin text-[#FF5A0A]" />
            <span>Scanning document pages with Privacy Radar...</span>
          </motion.div>
        )}

        {file && !busy && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl bg-white border border-[#400847]/15 p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-display font-bold text-[#400847]">
                  Review Detected Items ({findings.length})
                </h2>
                <p className="text-xs text-[#5D4B61]">
                  Uncheck anything you want to keep. Redaction permanently strips underlying text on affected pages.
                </p>
              </div>
              {findings.length > 0 && (
                <motion.button
                  type="button"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={confirmAndRedact}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white text-sm font-semibold cursor-pointer"
                >
                  <CheckSquare className="w-4 h-4" />
                  <span>Confirm &amp; Permanently Redact ({selectedIds.size})</span>
                </motion.button>
              )}
            </div>

            {findings.length === 0 ? (
              <p className="text-sm text-[#5D4B61]">No sensitive personal or financial patterns detected in selectable text.</p>
            ) : (
              <StaggerList className="divide-y divide-[#400847]/10 max-h-96 overflow-y-auto">
                {findings.map((f) => (
                  <StaggerItem key={f.id}>
                    <label className="py-3 flex items-center justify-between gap-4 cursor-pointer hover:bg-[#FAF8FB] px-2 rounded-lg">
                      <div className="flex items-center gap-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={selectedIds.has(f.id)}
                          onChange={() => toggle(f.id)}
                          className="accent-[#FF5A0A] w-4 h-4 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-mono font-medium text-[#400847] truncate">{f.value}</p>
                          <p className="text-xs text-[#5D4B61]">
                            {f.category} · Page {f.pageNumber}
                          </p>
                        </div>
                      </div>
                    </label>
                  </StaggerItem>
                ))}
              </StaggerList>
            )}

            {redactedResult && (
              <motion.div
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                className="rounded-xl bg-[#E7B0DE]/35 border border-[#400847]/15 p-5 flex flex-wrap items-center justify-between gap-4"
              >
                <div>
                  <p className="font-display font-bold text-[#400847]">Permanent Redaction Complete</p>
                  <p className="text-xs text-[#400847]/85 mt-0.5">
                    Redacted page(s) {redactedResult.pages.join(', ')} and stripped hidden metadata.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => triggerDownload(redactedResult.bytes, `redacted_${file.name}`)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#400847] text-white text-sm font-semibold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Redacted PDF</span>
                </button>
              </motion.div>
            )}
          </motion.div>
        )}
      </div>
    </div>
  );
};
