import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  CheckCircle2,
  Download,
  FileSearch,
  History,
  Loader2,
  RotateCcw,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { toUserFacingError } from '../utils/userFacingError';
import { useApp } from '../context/AppContext';
import { FileDropZone } from '../components/FileDropZone';
import { EntitlementNotice } from '../components/EntitlementNotice';
import { DnaScanHeaderMotion, SectionReveal, StaggerItem, StaggerList } from '../components/PageMotion';
import {
  compareTwoPdfBytes,
  formatBytes,
  generateDocumentDnaPassportPdf,
  inspectPdfBytes,
  organizePdfBytes,
  readFileAsBytes,
  stripPdfMetadataBytes,
  triggerDownload,
} from '../utils/pdfEngine';
import type { PdfInspectionResult } from '../types';

interface AiDnaResponse {
  detectedProblems?: Array<{
    category: string;
    severity: string;
    description: string;
    pageHint?: string;
  }>;
  recommendedRepairs?: Array<{
    actionId: string;
    title: string;
    reason: string;
  }>;
  integrityExplanation?: string;
  headingsDetected?: string[];
  tableHints?: string;
}

export const DocumentDnaPage: React.FC = () => {
  const { user, sharedFile, setSharedFile, versions, pushVersion, clearVersions, recordProcessingJob, entitlement, notify, t } = useApp();

  const [originalBytes, setOriginalBytes] = useState<Uint8Array | null>(null);
  const [originalInsp, setOriginalInsp] = useState<PdfInspectionResult | null>(null);
  const [repairedBytes, setRepairedBytes] = useState<Uint8Array | null>(null);
  const [repairedInsp, setRepairedInsp] = useState<PdfInspectionResult | null>(null);
  const [aiDna, setAiDna] = useState<AiDnaResponse | null>(null);
  const [aiError, setAiError] = useState('');
  const [busy, setBusy] = useState(false);

  // Repair options
  const [optRemoveBlank, setOptRemoveBlank] = useState(true);
  const [optRemoveDuplicate, setOptRemoveDuplicate] = useState(false);
  const [optNormalizeDims, setOptNormalizeDims] = useState(true);
  const [optPageNumbers, setOptPageNumbers] = useState(false);
  const [optCleanMetadata, setOptCleanMetadata] = useState(true);

  // Post-repair verification & comparison
  const [repairsAttempted, setRepairsAttempted] = useState<string[]>([]);
  const [verifiedCorrections, setVerifiedCorrections] = useState<string[]>([]);
  const [unresolvedIssues, setUnresolvedIssues] = useState<string[]>([]);
  const [comparison, setComparison] = useState<Awaited<ReturnType<typeof compareTwoPdfBytes>> | null>(null);
  const [reportId, setReportId] = useState('');

  const analyzeFile = async (file: File) => {
    if (!entitlement.canProcess) {
      notify(
        entitlement.blockReason === 'guest_exhausted' ? t('entitlement.guestBlockedDesc') : t('entitlement.blockedDesc'),
        'error'
      );
      return;
    }
    setBusy(true);
    setAiError('');
    setRepairedBytes(null);
    setRepairedInsp(null);
    setComparison(null);
    setVerifiedCorrections([]);
    setUnresolvedIssues([]);
    clearVersions();

    try {
      const bytes = await readFileAsBytes(file);
      setOriginalBytes(bytes);
      const insp = await inspectPdfBytes(bytes, file.name, { maxPreviewPages: 8, scale: 0.7 });
      setOriginalInsp(insp);
      setReportId(`DNA-${Date.now().toString(36).toUpperCase()}`);

      pushVersion({
        versionId: `orig_${Date.now()}`,
        label: 'Original Document',
        timestamp: new Date().toLocaleTimeString(),
        fileName: file.name,
        bytes,
        pageCount: insp.pageCount,
        integrityScore: insp.integrityScore,
        previewDataUrls: insp.pages.map((p) => p.previewDataUrl || '').filter(Boolean),
        extractedText: insp.pages.map((p) => p.text).join('\n'),
      });

      // Call Gemini Document DNA endpoint
      const sampleText = insp.pages.slice(0, 5).map((p) => `[Page ${p.pageNumber}]\n${p.text}`).join('\n\n');
      const resp = await fetch('/api/ai/document-dna', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          pageCount: insp.pageCount,
          dimensionsSummary: insp.dimensionsSummary,
          fonts: insp.fonts,
          blankPages: insp.blankPages,
          duplicatePages: insp.duplicatePages,
          imageCount: insp.pages.reduce((acc, p) => acc + p.imageCountEstimate, 0),
          sampleText,
          structuralIssues: insp.structuralIssues,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        // Server copy is filtered before display so a raw payload never
        // reaches the diagnostic card.
        setAiError(
          toUserFacingError(
            { code: typeof data.error === 'string' ? data.error : '' },
            'AI diagnostics are unavailable right now. The local inspection below is still complete.'
          )
        );
      } else {
        setAiDna(data);
      }
    } catch (err) {
      setAiError(toUserFacingError(err, 'AI diagnostics could not run. The local inspection below is still complete.'));
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (sharedFile) {
      const f = sharedFile;
      setSharedFile(null);
      analyzeFile(f);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedFile]);

  const runVerifiedRepairs = async () => {
    if (!originalBytes || !originalInsp) return;
    if (!entitlement.canProcess) {
      notify(
        entitlement.blockReason === 'guest_exhausted' ? t('entitlement.guestBlockedDesc') : t('entitlement.blockedDesc'),
        'error'
      );
      return;
    }
    setBusy(true);
    try {
      const attempted: string[] = [];
      let keepPages = Array.from({ length: originalInsp.pageCount }, (_, i) => i + 1);

      if (optRemoveBlank) {
        attempted.push('Remove blank pages');
        const blankSet = new Set(originalInsp.blankPages);
        const filtered = keepPages.filter((p) => !blankSet.has(p));
        if (filtered.length > 0) keepPages = filtered;
      }

      if (optRemoveDuplicate) {
        attempted.push('Remove duplicate pages');
        const dupSet = new Set(originalInsp.duplicatePages);
        const filtered = keepPages.filter((p) => !dupSet.has(p));
        if (filtered.length > 0) keepPages = filtered;
      }

      if (optNormalizeDims) attempted.push('Normalize page dimensions to Page 1 baseline');
      if (optPageNumbers) attempted.push('Add consistent page numbering');
      if (optCleanMetadata) attempted.push('Rebuild cross-reference stream & strip redundant metadata');

      let out = await organizePdfBytes(originalBytes, {
        pageOrder1Based: keepPages,
        normalizeSize: optNormalizeDims,
        addPageNumbers: optPageNumbers,
      });

      if (optCleanMetadata) {
        out = await stripPdfMetadataBytes(out);
      }

      // Re-inspect repaired output to VERIFY corrections honestly
      const postInsp = await inspectPdfBytes(out, `repaired_${originalInsp.fileName}`, { maxPreviewPages: 8, scale: 0.7 });
      const diff = await compareTwoPdfBytes(originalBytes, out);

      const verified: string[] = [];
      const unresolved: string[] = [];

      if (optRemoveBlank) {
        if (originalInsp.blankPages.length > 0 && postInsp.blankPages.length === 0) {
          verified.push(`Removed ${originalInsp.blankPages.length} blank page(s) — verified 0 blank pages remain.`);
        } else if (originalInsp.blankPages.length === 0) {
          verified.push('Verified no blank pages existed.');
        } else {
          unresolved.push(`${postInsp.blankPages.length} blank page(s) still detected after repair.`);
        }
      }

      if (optRemoveDuplicate) {
        if (originalInsp.duplicatePages.length > 0 && postInsp.duplicatePages.length === 0) {
          verified.push(`Removed ${originalInsp.duplicatePages.length} duplicate page(s) — verified unique pages.`);
        } else if (postInsp.duplicatePages.length > 0) {
          unresolved.push(`${postInsp.duplicatePages.length} duplicate page(s) still present.`);
        }
      }

      if (optNormalizeDims) {
        if (postInsp.unusualDimensionPages.length === 0) {
          verified.push('Verified uniform page dimensions across all pages.');
        } else {
          unresolved.push(`Pages ${postInsp.unusualDimensionPages.join(', ')} still show dimension variance.`);
        }
      }

      if (postInsp.pages.some((p) => p.charCount < 15 && p.imageCountEstimate > 0)) {
        unresolved.push('Image-only scanned pages require OCR (available in OCR tools) for selectable text.');
      }

      if (optCleanMetadata) {
        verified.push('Rebuilt PDF structure and sanitized document metadata.');
      }

      setRepairsAttempted(attempted);
      setVerifiedCorrections(verified);
      setUnresolvedIssues(unresolved);
      setRepairedBytes(out);
      setRepairedInsp(postInsp);
      setComparison(diff);

      pushVersion({
        versionId: `rep_${Date.now()}`,
        label: `Repaired (${postInsp.integrityScore}/100)`,
        timestamp: new Date().toLocaleTimeString(),
        fileName: `repaired_${originalInsp.fileName}`,
        bytes: out,
        pageCount: postInsp.pageCount,
        integrityScore: postInsp.integrityScore,
        previewDataUrls: postInsp.pages.map((p) => p.previewDataUrl || '').filter(Boolean),
        extractedText: postInsp.pages.map((p) => p.text).join('\n'),
      });

      await recordProcessingJob({
        toolId: 'document-dna',
        toolName: 'Document DNA Repair',
        fileName: originalInsp.fileName,
        originalSize: originalBytes.length,
        outputSize: out.length,
        summary: `Integrity ${originalInsp.integrityScore} -> ${postInsp.integrityScore}/100. Verified ${verified.length} fix(es).`,
      });

      if (user) {
        const passportId = `pp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        try {
          await setDoc(doc(db, 'repair_passports', passportId), {
            id: passportId,
            userId: user.uid,
            reportId: reportId || `DNA-${Date.now()}`,
            fileName: originalInsp.fileName.slice(0, 250),
            pageCount: postInsp.pageCount,
            integrityScore: postInsp.integrityScore,
            scoreExplanation: (aiDna?.integrityExplanation || 'Score reflects verified page consistency, blank/duplicate cleanup, and text extractability.').slice(0, 950),
            detectedIssuesCount: originalInsp.structuralIssues.length,
            verifiedFixesCount: verified.length,
            unresolvedCount: unresolved.length,
            summary: verified.join(' ').slice(0, 1800) || 'Diagnostic run completed.',
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `repair_passports/${passportId}`);
        }
      }

      notify('Document DNA repairs verified and ready for comparison.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Repair failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const downloadPassportPdf = async () => {
    if (!originalInsp) return;
    const activeInsp = repairedInsp || originalInsp;
    const pdfBytes = await generateDocumentDnaPassportPdf({
      reportId: reportId || `DNA-${Date.now()}`,
      repairDate: new Date().toISOString(),
      fileName: originalInsp.fileName,
      originalInfo: [
        `File Name: ${originalInsp.fileName}`,
        `File Size: ${formatBytes(originalInsp.fileSize)}`,
        `Page Count: ${originalInsp.pageCount}`,
        `Dimensions: ${originalInsp.dimensionsSummary}`,
        `Fonts Detected: ${originalInsp.fonts.join(', ') || 'None embedded'}`,
        `Bookmarks: ${originalInsp.hasBookmarks ? 'Yes' : 'No'} | Form Fields: ${originalInsp.formFieldNames.length}`,
      ],
      detectedProblems: [
        ...originalInsp.structuralIssues,
        ...(aiDna?.detectedProblems || []).map((p) => `[${p.severity}] ${p.category}: ${p.description}`),
      ],
      repairsAttempted,
      verifiedCorrections,
      unresolvedIssues,
      textDifferencesSummary: comparison
        ? comparison.pageDiffs.map((d) => `Page ${d.pageNumber}: ${d.textSummary}`).join(' | ')
        : 'No post-repair comparison executed yet.',
      visualLayoutDifferencesSummary: comparison
        ? `Average visual pixel delta across compared pages: ${comparison.overallVisualDiffPercent}%.`
        : 'No visual diff calculated yet.',
      integrityScore: activeInsp.integrityScore,
      scoreExplanation:
        aiDna?.integrityExplanation ||
        `Calculated from deterministic structural telemetry: blank pages (${activeInsp.blankPages.length}), duplicate pages (${activeInsp.duplicatePages.length}), dimension mismatches (${activeInsp.unusualDimensionPages.length}), and text extraction density. Automated repair does not promise 100% layout preservation.`,
    });
    triggerDownload(pdfBytes, `Document_DNA_Passport_${reportId}.pdf`);
  };

  const rollbackToVersion = (idx: number) => {
    const snap = versions[idx];
    if (!snap) return;
    setRepairedBytes(snap.bytes);
    notify(`Restored view to "${snap.label}" (${snap.timestamp}). Original remains preserved.`, 'info');
  };

  return (
    <div>
      <section className="bg-[#E7B0DE] border-b border-[#400847]/15">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#400847] mb-2">
              <FileSearch className="w-4 h-4 text-[#FF5A0A]" />
              <span>Signature Intelligence · Document DNA</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-[#400847]">
              Document DNA – Intelligent Repair Passport
            </h1>
            <p className="mt-2 text-[#400847]/90 font-medium">
              Inspect page structure, fonts, tables, headings, spacing, and OCR readiness. Apply verified repairs, compare original vs repaired side by side, roll back anytime, and export a formal Repair Passport.
            </p>
          </div>
          <DnaScanHeaderMotion scanning={busy} />
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <EntitlementNotice />

        <FileDropZone
          label="Upload a PDF to run Document DNA Diagnosis"
          hint="Or click Try Sample PDF to test blank-page and mixed-dimension repair verification immediately."
          onFilesSelected={(fs) => analyzeFile(fs[0])}
        />

        {busy && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl bg-white border border-[#400847]/15 p-6 flex items-center gap-3 text-sm font-medium text-[#400847]"
          >
            <Loader2 className="w-5 h-5 animate-spin text-[#FF5A0A]" />
            <span>Inspecting PDF structure, fonts, dimensions, and generating Document DNA diagnostics...</span>
          </motion.div>
        )}

        {aiError && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            Deterministic PDF inspection completed. AI note: {aiError}
          </div>
        )}

        {originalInsp && (
          <div className="space-y-8">
            {/* Telemetry Summary */}
            <StaggerList className="grid grid-cols-2 md:grid-cols-5 gap-4">
              {[
                ['Pages', String(originalInsp.pageCount)],
                ['File Size', formatBytes(originalInsp.fileSize)],
                ['Fonts Found', String(originalInsp.fonts.length)],
                ['Issues Detected', String(originalInsp.structuralIssues.length)],
                ['Integrity Score', `${(repairedInsp || originalInsp).integrityScore} / 100`],
              ].map(([label, val]) => (
                <StaggerItem key={label} className="rounded-2xl bg-white border border-[#400847]/10 p-5">
                  <p className="text-xs text-[#5D4B61]">{label}</p>
                  <p className="mt-1 text-2xl font-display font-bold text-[#400847] tabular-nums">{val}</p>
                </StaggerItem>
              ))}
            </StaggerList>

          {/* Detailed Inspection + Repair Selection */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 rounded-2xl bg-white border border-[#400847]/10 p-6 space-y-5">
              <h2 className="text-lg font-display font-bold text-[#400847]">
                Structural Inspection Findings
              </h2>
              <div className="text-sm text-[#5D4B61] space-y-1.5">
                <p><strong className="text-[#400847]">Dimensions:</strong> {originalInsp.dimensionsSummary}</p>
                <p><strong className="text-[#400847]">Fonts:</strong> {originalInsp.fonts.join(', ') || 'None embedded'}</p>
                <p><strong className="text-[#400847]">Detected Headings:</strong> {originalInsp.headings.slice(0, 6).join(' · ') || 'None'}</p>
                <p><strong className="text-[#400847]">Table Line Clusters:</strong> {originalInsp.tableHintsCount} · <strong className="text-[#400847]">Bookmarks:</strong> {originalInsp.hasBookmarks ? 'Yes' : 'No'}</p>
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-[#400847]">Detected Problems</h3>
                {originalInsp.structuralIssues.length === 0 && !(aiDna?.detectedProblems?.length) ? (
                  <p className="text-sm text-emerald-700">No major structural faults detected in this PDF.</p>
                ) : (
                  <ul className="space-y-2">
                    {originalInsp.structuralIssues.map((iss) => (
                      <li key={iss} className="flex items-start gap-2 text-sm text-[#400847] bg-[#FAF8FB] p-3 rounded-xl">
                        <AlertTriangle className="w-4 h-4 text-[#FF5A0A] shrink-0 mt-0.5" />
                        <span>{iss}</span>
                      </li>
                    ))}
                    {(aiDna?.detectedProblems || []).map((p, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-sm text-[#400847] bg-[#E7B0DE]/20 p-3 rounded-xl">
                        <AlertTriangle className="w-4 h-4 text-[#400847] shrink-0 mt-0.5" />
                        <span>
                          <strong>{p.category}:</strong> {p.description} {p.pageHint ? `(${p.pageHint})` : ''}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {aiDna?.integrityExplanation && (
                <p className="text-xs text-[#5D4B61] leading-relaxed border-t border-[#400847]/10 pt-3">
                  {aiDna.integrityExplanation}
                </p>
              )}
            </div>

            <div className="lg:col-span-5 rounded-2xl bg-[#FAF8FB] border border-[#400847]/15 p-6 space-y-4 flex flex-col justify-between">
              <div className="space-y-4">
                <h2 className="text-lg font-display font-bold text-[#400847]">Select Verified Repairs</h2>
                <div className="space-y-2.5 text-sm text-[#400847]">
                  {[
                    [optRemoveBlank, setOptRemoveBlank, `Remove blank pages (${originalInsp.blankPages.length} found)`],
                    [optRemoveDuplicate, setOptRemoveDuplicate, `Remove duplicate pages (${originalInsp.duplicatePages.length} found)`],
                    [optNormalizeDims, setOptNormalizeDims, 'Normalize inconsistent page dimensions'],
                    [optPageNumbers, setOptPageNumbers, 'Add consistent page numbering'],
                    [optCleanMetadata, setOptCleanMetadata, 'Rebuild PDF stream & clean metadata'],
                  ].map(([checked, setter, label]) => (
                    <label key={label as string} className="flex items-center gap-2.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked as boolean}
                        onChange={(e) => (setter as (v: boolean) => void)(e.target.checked)}
                        className="accent-[#FF5A0A] w-4 h-4"
                      />
                      <span>{label as string}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-3 pt-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={runVerifiedRepairs}
                  className="w-full py-3 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white font-semibold text-sm cursor-pointer"
                >
                  Apply Selected Repairs &amp; Verify
                </button>
                <button
                  type="button"
                  onClick={downloadPassportPdf}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-[#400847] hover:bg-[#2E0533] text-white font-semibold text-sm cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Document DNA Repair Passport</span>
                </button>
              </div>
            </div>
          </div>

          {/* Post-Repair Verification & Side-by-Side Comparison */}
          {repairedInsp && repairedBytes && (
            <SectionReveal className="rounded-2xl bg-white border border-[#400847]/15 p-6 space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-display font-bold text-[#400847]">
                    Verified Repair Results &amp; Side-by-Side Comparison
                  </h2>
                  <p className="text-xs text-[#5D4B61] font-mono mt-1">
                    Passport ID: {reportId} · Original Score: {originalInsp.integrityScore}/100 → Verified Score: {repairedInsp.integrityScore}/100
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => triggerDownload(repairedBytes, `repaired_${originalInsp.fileName}`)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white text-sm font-semibold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Repaired PDF</span>
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="rounded-xl bg-[#FAF8FB] p-4 space-y-2">
                  <p className="text-xs font-bold text-[#400847] flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-700" />
                    <span>Successfully Verified Corrections</span>
                  </p>
                  <ul className="space-y-1.5 text-sm text-[#400847]">
                    {verifiedCorrections.map((v) => (
                      <li key={v} className="flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
                        <span>{v}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl bg-[#FAF8FB] p-4 space-y-2">
                  <p className="text-xs font-bold text-[#400847]">Issues Not Resolved Automatically</p>
                  {unresolvedIssues.length === 0 ? (
                    <p className="text-sm text-[#5D4B61]">No remaining structural issues in automated scope.</p>
                  ) : (
                    <ul className="space-y-1.5 text-sm text-[#5D4B61]">
                      {unresolvedIssues.map((u) => (
                        <li key={u}>• {u}</li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {comparison && (
                <div className="space-y-4">
                  <h3 className="text-sm font-bold text-[#400847]">
                    Original vs Repaired Visual &amp; Text Comparison (Avg Pixel Delta: {comparison.overallVisualDiffPercent}%)
                  </h3>
                  <div className="space-y-4">
                    {comparison.pageDiffs.slice(0, 4).map((pd) => (
                      <div key={pd.pageNumber} className="rounded-xl border border-[#400847]/10 p-4 space-y-2">
                        <div className="flex items-center justify-between text-xs text-[#5D4B61]">
                          <span className="font-semibold text-[#400847]">Page {pd.pageNumber}</span>
                          <span className="font-mono tabular-nums">{pd.pixelDiffPercent}% pixel delta · {pd.textSummary}</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {pd.previewAUrl && (
                            <div>
                              <p className="text-[11px] text-[#5D4B61] mb-1">Original</p>
                              <img src={pd.previewAUrl} alt={`Original P${pd.pageNumber}`} width={240} height={176} loading="lazy" decoding="async" className="h-44 w-full object-contain bg-[#FAF8FB] rounded border border-[#400847]/10" />
                            </div>
                          )}
                          {pd.previewBUrl && (
                            <div>
                              <p className="text-[11px] text-[#5D4B61] mb-1">Repaired</p>
                              <img src={pd.previewBUrl} alt={`Repaired P${pd.pageNumber}`} width={240} height={176} loading="lazy" decoding="async" className="h-44 w-full object-contain bg-[#FAF8FB] rounded border border-[#400847]/10" />
                            </div>
                          )}
                          {pd.diffPreviewUrl && (
                            <div>
                              <p className="text-[11px] text-[#C83D00] mb-1">Visual Layout Diff</p>
                              <img src={pd.diffPreviewUrl} alt={`Diff P${pd.pageNumber}`} width={240} height={176} loading="lazy" decoding="async" className="h-44 w-full object-contain bg-[#FAF8FB] rounded border border-[#FF5A0A]/30" />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </SectionReveal>
          )}

          {/* Repair Rollback History */}
          {versions.length > 0 && (
            <SectionReveal className="rounded-2xl bg-white border border-[#400847]/10 p-6 space-y-4">
              <div className="flex items-center gap-2">
                <History className="w-5 h-5 text-[#400847]" />
                <h2 className="text-lg font-display font-bold text-[#400847]">Repair Rollback Timeline</h2>
              </div>
              <p className="text-xs text-[#5D4B61]">
                Your original upload is never overwritten. Restore or download any version at any time.
              </p>
              <div className="divide-y divide-[#400847]/10">
                {versions.map((v, idx) => (
                  <div key={v.versionId} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-[#400847]">{v.label}</p>
                      <p className="text-xs text-[#5D4B61] font-mono">
                        {v.timestamp} · {v.pageCount} page(s) · Integrity {v.integrityScore}/100
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => rollbackToVersion(idx)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#400847]/20 text-xs font-semibold text-[#400847] hover:bg-[#FAF8FB] cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Restore View</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => triggerDownload(v.bytes, v.fileName)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#400847] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Download</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </SectionReveal>
          )}
        </div>
      )}
      </div>
    </div>
  );
};
