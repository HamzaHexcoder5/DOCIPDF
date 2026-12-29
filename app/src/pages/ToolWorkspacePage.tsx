import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  Download,
  FileText,
  Loader2,
  RotateCw,
  Sparkles,
  Trash2,
  Copy,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { TOOLS_CATALOG } from '../data/toolsCatalog';
import { CREDIT_LEVELS } from '../data/pricingCatalog';
import {
  creditCostForTool,
  creditLevelForTool,
  evaluateToolAccess,
  exclusiveToolIdFor,
} from '../data/toolAccess';
import { useApp } from '../context/AppContext';
import { getCategoryLabel, getToolLabels } from '../i18n';
import { FileDropZone } from '../components/FileDropZone';
import { EntitlementNotice } from '../components/EntitlementNotice';
import { WorkspaceHeaderMotion } from '../components/PageMotion';
import { ToolIllustration } from '../components/ToolIllustration';
import { UnifiedSelect, toOptions } from '../components/UnifiedSelect';
import { toUserFacingError } from '../utils/userFacingError';
import { aiFetch } from '../utils/aiApi';
import { ToolSeoContent } from '../components/SeoContent';

const OCR_LANGUAGE_HINTS = [
  'Auto-detect',
  'English',
  'Spanish / French / German',
  'Hindi / Devanagari',
  'Arabic',
  'Japanese / Chinese',
] as const;
import {
  addTableOfContentsBookmarkPage,
  applyEditsToPdf,
  compareTwoPdfBytes,
  compressPdfBytes,
  convertExcelXlsxToPdf,
  convertImagesToPdf,
  convertPdfToExcelXlsx,
  convertPdfToGrayscaleBytes,
  convertPdfToImagesZip,
  convertPdfToWordDocx,
  convertTextOrHtmlToPdf,
  convertWordDocxToPdf,
  createSearchablePdfFromOcr,
  flattenPdfFormsBytes,
  formatBytes,
  inspectPdfBytes,
  mergePdfFiles,
  organizePdfBytes,
  validatePageRange,
  permanentlyRedactPdf,
  readFileAsBytes,
  removePdfBookmarksBytes,
  splitPdfToZip,
  stripPdfMetadataBytes,
  triggerDownload,
  type PdfEditAction,
} from '../utils/pdfEngine';
import type { PdfInspectionResult } from '../types';

export const ToolWorkspacePage: React.FC = () => {
  const {
    selectedToolId,
    navigate,
    sharedFile,
    setSharedFile,
    recordProcessingJob,
    pushVersion,
    notify,
    entitlement,
    pricingOverrides,
    user,
    t,
  } = useApp();
  const matchedTool = TOOLS_CATALOG.find((tItem) => tItem.id === selectedToolId);
  const tool = matchedTool || TOOLS_CATALOG[0];
  const localizedTool = getToolLabels(tool);
  const localizedCategory = getCategoryLabel(tool.category);

  // ---- Pre-run cost & access preview (shown before processing) ----
  const creditCosts = pricingOverrides?.creditLevelCosts;
  const toolLevel = creditLevelForTool(tool.id, tool.category);
  const toolCreditCost = creditCostForTool(tool.id, tool.category, creditCosts);
  const exclusiveId = exclusiveToolIdFor(tool.id);
  const access = evaluateToolAccess(tool.id, tool.category, {
    isAdmin: entitlement.isAdmin,
    hasActiveSubscription: entitlement.hasActiveSubscription,
    isAnnualPlan: entitlement.isAnnualPlan,
    freeRemaining: entitlement.freeRemaining,
    subscriptionCredits: entitlement.subscriptionCredits,
    pageAllowance: entitlement.pageAllowance,
    exclusiveUses: exclusiveId ? entitlement.exclusiveUses[exclusiveId] ?? 0 : 0,
    creditCosts,
    monthlyRestrictionEnabled: pricingOverrides?.monthlyRestrictionEnabled,
  });
  const CHARGE_LABELS: Record<string, string> = {
    admin: 'Administrator (not charged)',
    subscription: 'Subscription credits',
    free: 'Free credits',
    page_allowance: 'Page allowance',
    exclusive: 'Exclusive use',
    none: 'No balance available',
  };

  const [files, setFiles] = useState<File[]>([]);
  const [inspection, setInspection] = useState<PdfInspectionResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');

  // Output state
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [resultFilename, setResultFilename] = useState('');
  const [resultSummary, setResultSummary] = useState('');
  const [resultText, setResultText] = useState('');
  const [resultPreviews, setResultPreviews] = useState<Array<{ pageNumber: number; dataUrl: string }>>([]);

  // Tool-specific controls
  const [rangeInput, setRangeInput] = useState('1');
  const [pageOrder, setPageOrder] = useState<number[]>([]);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [rotateMap, setRotateMap] = useState<Record<number, number>>({});
  const [cropMargin, setCropMargin] = useState(24);
  const [headerText, setHeaderText] = useState('Prepared with DociPDF');
  const [footerText, setFooterText] = useState('Confidential');
  const [compressLevel, setCompressLevel] = useState<'low' | 'recommended' | 'high' | 'custom'>('recommended');
  const [customQuality, setCustomQuality] = useState(65);
  const [textInput, setTextInput] = useState('Sample Document Title\n\nWrite or paste your content here to convert cleanly into a PDF.');
  const [ocrLanguage, setOcrLanguage] = useState('Auto-detect');
  const [ocrPages, setOcrPages] = useState<Array<{ pageNumber: number; extractedText: string; confidenceSummary: string; uncertainSegments: string[] }>>([]);
  const [redactTerms, setRedactTerms] = useState('');
  const [compareResult, setCompareResult] = useState<Awaited<ReturnType<typeof compareTwoPdfBytes>> | null>(null);

  // Edit PDF studio controls
  const [editPage, setEditPage] = useState(1);
  const [editText, setEditText] = useState('Reviewed & Approved');
  const [editX, setEditX] = useState(12);
  const [editY, setEditY] = useState(15);
  const [editColor, setEditColor] = useState('#400847');
  const [editActions, setEditActions] = useState<PdfEditAction[]>([]);
  const [formValues, setFormValues] = useState<Record<string, string>>({});
  const sigCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawingSig, setIsDrawingSig] = useState(false);

  // Reset when tool changes
  useEffect(() => {
    setResultBlob(null);
    setResultSummary('');
    setResultText('');
    setResultPreviews([]);
    setError('');
    setCompareResult(null);
    setOcrPages([]);
    setEditActions([]);
    if (tool.id === 'compress-low') setCompressLevel('low');
    if (tool.id === 'compress-recommended') setCompressLevel('recommended');
    if (tool.id === 'compress-high') setCompressLevel('high');
    if (tool.id === 'compress-custom') setCompressLevel('custom');
  }, [tool.id]);

  useEffect(() => {
    const guard = (event: BeforeUnloadEvent) => {
      if (files.length > 0 || resultBlob) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [files.length, resultBlob]);

  // Hydrate sharedFile if coming from Homepage quick upload
  useEffect(() => {
    if (sharedFile && files.length === 0) {
      handleFiles([sharedFile]);
      setSharedFile(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sharedFile]);

  const handleFiles = async (incoming: File[]) => {
    setFiles(incoming);
    setResultBlob(null);
    setResultSummary('');
    setResultText('');
    setResultPreviews([]);
    setError('');
    setCompareResult(null);
    setOcrPages([]);

    const first = incoming[0];
    if (first && (first.type === 'application/pdf' || first.name.toLowerCase().endsWith('.pdf'))) {
      setBusy(true);
      setProgress(25);
      try {
        const bytes = await readFileAsBytes(first);
        const insp = await inspectPdfBytes(bytes, first.name, { maxPreviewPages: 12, scale: 0.7 });
        setInspection(insp);
        const pagesArr = Array.from({ length: insp.pageCount }, (_, i) => i + 1);
        setPageOrder(pagesArr);
        setSelectedPages([1]);
        setRotateMap({});
        setRangeInput(insp.pageCount > 1 ? `1-${Math.min(2, insp.pageCount)}` : '1');
        setEditPage(1);

        pushVersion({
          versionId: `orig_${Date.now()}`,
          label: 'Original Upload',
          timestamp: new Date().toLocaleTimeString(),
          fileName: first.name,
          bytes,
          pageCount: insp.pageCount,
          integrityScore: insp.integrityScore,
          previewDataUrls: insp.pages.map((p) => p.previewDataUrl || '').filter(Boolean),
          extractedText: insp.pages.map((p) => p.text).join('\n'),
        });
      } catch (err) {
        setError(toUserFacingError(err, 'We could not read this PDF. Please try another file.'));
      } finally {
        setBusy(false);
        setProgress(0);
      }
    } else if (first && (first.name.toLowerCase().endsWith('.txt') || first.name.toLowerCase().endsWith('.html') || first.name.toLowerCase().endsWith('.htm'))) {
      const content = await first.text();
      setTextInput(content);
    }
  };

  const finishWithBytes = async (outBytes: Uint8Array, outName: string, summary: string, mime = 'application/pdf') => {
    const blob = new Blob([new Uint8Array(outBytes)], { type: mime });
    setResultBlob(blob);
    setResultFilename(outName);
    setResultSummary(summary);
    setProgress(100);

    const origSize = files.reduce((acc, f) => acc + f.size, 0);
    await recordProcessingJob({
      toolId: tool.id,
      toolName: tool.name,
      fileName: files[0]?.name || outName,
      originalSize: origSize,
      outputSize: outBytes.length,
      summary,
      // Pages actually read from the source document — drives page-based PAYG.
      inputPages: inspection?.pageCount ?? 1,
    });

    if (mime === 'application/pdf') {
      try {
        const post = await inspectPdfBytes(outBytes, outName, { maxPreviewPages: 6, scale: 0.65 });
        setResultPreviews(post.pages.map((p) => ({ pageNumber: p.pageNumber, dataUrl: p.previewDataUrl || '' })).filter((p) => p.dataUrl));
        pushVersion({
          versionId: `ver_${Date.now()}`,
          label: tool.name,
          timestamp: new Date().toLocaleTimeString(),
          fileName: outName,
          bytes: outBytes,
          pageCount: post.pageCount,
          integrityScore: post.integrityScore,
          previewDataUrls: post.pages.map((p) => p.previewDataUrl || '').filter(Boolean),
          extractedText: post.pages.map((p) => p.text).join('\n'),
        });
      } catch {
        // Preview optional
      }
    }
    notify(`${tool.name} completed successfully.`, 'success');
  };

  const finishWithBlob = async (blob: Blob, outName: string, summary: string) => {
    setResultBlob(blob);
    setResultFilename(outName);
    setResultSummary(summary);
    setProgress(100);
    const origSize = files.reduce((acc, f) => acc + f.size, 0);
    await recordProcessingJob({
      toolId: tool.id,
      toolName: tool.name,
      fileName: files[0]?.name || outName,
      originalSize: origSize,
      outputSize: blob.size,
      summary,
      inputPages: inspection?.pageCount ?? 1,
    });
    notify(`${tool.name} completed.`, 'success');
  };

  const runTool = async () => {
    if (!entitlement.canProcess) {
      const msg =
        entitlement.blockReason === 'guest_exhausted'
          ? t('entitlement.guestBlockedDesc')
          : t('entitlement.blockedDesc');
      setError(msg);
      notify(msg, 'error');
      return;
    }
    if (!access.allowed) {
      const msg = access.message || 'This tool is not available on your current plan.';
      setError(msg);
      notify(msg, 'error');
      return;
    }
    setError('');
    setBusy(true);
    setProgress(20);
    try {
      const firstFile = files[0];
      const baseName = firstFile?.name?.replace(/\.[^.]+$/, '') || 'document';

      // Text/HTML to PDF works even from pasted text
      if (tool.id === 'text-to-pdf' || tool.id === 'html-to-pdf' || tool.id === 'generate-reports') {
        if (!textInput.trim()) {
          throw new Error('Enter some text before converting.');
        }
      }
      if (tool.id === 'text-to-pdf' || tool.id === 'html-to-pdf') {
        const out = await convertTextOrHtmlToPdf(textInput, tool.id === 'html-to-pdf', baseName);
        await finishWithBytes(out, `${baseName}.pdf`, 'Converted content into a formatted PDF.');
        return;
      }

      if (tool.id === 'generate-reports') {
        const out = await convertTextOrHtmlToPdf(textInput, false, 'DociPDF Custom Report');
        await finishWithBytes(out, `DociPDF_Report_${Date.now()}.pdf`, 'Generated custom PDF report.');
        return;
      }

      if (!firstFile) {
        throw new Error('Please upload a file first.');
      }

      // Multi-file tools
      if (tool.id === 'merge-pdf') {
        if (files.length < 2) throw new Error('Please select at least 2 PDF files to merge.');
        setProgress(55);
        const merged = await mergePdfFiles(files);
        await finishWithBytes(merged, 'DociPDF_Merged.pdf', `Merged ${files.length} PDF files.`);
        return;
      }

      if (tool.id === 'jpg-to-pdf' || tool.id === 'png-to-pdf') {
        const pdfBytes = await convertImagesToPdf(files);
        await finishWithBytes(pdfBytes, `${baseName}_images.pdf`, `Converted ${files.length} image(s) into a PDF.`);
        return;
      }

      if (tool.id === 'compare-pdfs' || tool.id === 'visual-layout-diff') {
        if (files.length < 2) throw new Error('Please upload 2 PDF files (Original and Revised) to compare.');
        setProgress(50);
        const bytesA = await readFileAsBytes(files[0]);
        const bytesB = await readFileAsBytes(files[1]);
        const diff = await compareTwoPdfBytes(bytesA, bytesB);
        setCompareResult(diff);
        setResultSummary(`Compared ${diff.pageDiffs.length} page(s). Average visual difference: ${diff.overallVisualDiffPercent}%.`);
        setProgress(100);
        return;
      }

      // Image OCR
      if (tool.id === 'extract-text-images' || (tool.id === 'multilingual-ocr' && firstFile.type.startsWith('image/'))) {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.readAsDataURL(firstFile);
        });
        setProgress(55);
        const data = await aiFetch<{
          pages?: Array<{ pageNumber: number; extractedText: string; confidenceSummary: string; uncertainSegments: string[] }>;
        }>('/api/ai/ocr', { pages: [{ pageNumber: 1, imageBase64: dataUrl }], language: ocrLanguage }, user, {
          signInHint: 'Sign in with a verified account to use AI OCR.',
        });
        setOcrPages(data.pages || []);
        const combined = (data.pages || []).map((p: { extractedText: string }) => p.extractedText).join('\n\n');
        setResultText(combined);
        await finishWithBlob(new Blob([combined], { type: 'text/plain' }), `${baseName}_ocr.txt`, 'Extracted text from image via OCR.');
        return;
      }

      // Word / Excel to PDF
      if (tool.id === 'word-to-pdf') {
        try {
          const out = await convertWordDocxToPdf(firstFile);
          await finishWithBytes(out, `${baseName}.pdf`, 'Converted Word (.docx) document to PDF.');
        } catch (err) {
          const raw = err instanceof Error ? err.message : '';
          throw new Error(/central directory|zip|content types/i.test(raw)
            ? 'This does not look like a Word (.docx) file. Please upload a .docx document.'
            : 'We could not read that Word document. Please check the file and try again.');
        }
        return;
      }
      if (tool.id === 'excel-to-pdf') {
        try {
          const out = await convertExcelXlsxToPdf(firstFile);
          await finishWithBytes(out, `${baseName}.pdf`, 'Converted Excel (.xlsx) workbook to PDF.');
        } catch (err) {
          const raw = err instanceof Error ? err.message : '';
          throw new Error(/zip|central directory|xlsx|sheet/i.test(raw)
            ? 'This does not look like an Excel (.xlsx) workbook. Please upload a .xlsx file.'
            : 'We could not read that Excel workbook. Please check the file and try again.');
        }
        return;
      }

      const bytes = await readFileAsBytes(firstFile);

      // Organise PDF tools
      if (tool.id === 'split-pdf') {
        const zip = await splitPdfToZip(bytes, rangeInput, firstFile.name);
        await finishWithBlob(zip, `${baseName}_split.zip`, 'Split PDF into separate files inside ZIP.');
        return;
      }

      if (tool.id === 'extract-pages' || tool.id === 'extract-selected-pages') {
        let pages = selectedPages;
        if (tool.id === 'extract-pages') {
          const parsed = validatePageRange(rangeInput, inspection?.pageCount || 1);
          if (parsed.error) throw new Error(parsed.error);
          pages = parsed.pages;
        }
        if (pages.length === 0) throw new Error('Select at least one valid page to extract.');
        const out = await organizePdfBytes(bytes, { pageOrder1Based: pages });
        await finishWithBytes(out, `${baseName}_extracted.pdf`, `Extracted ${pages.length} page(s).`);
        return;
      }

      if (tool.id === 'delete-pages') {
        const remaining = pageOrder.filter((p) => !selectedPages.includes(p));
        if (remaining.length === 0) throw new Error('Cannot delete all pages from a PDF.');
        const out = await organizePdfBytes(bytes, { pageOrder1Based: remaining });
        await finishWithBytes(out, `${baseName}_trimmed.pdf`, `Deleted ${selectedPages.length} page(s); ${remaining.length} page(s) kept.`);
        return;
      }

      if (tool.id === 'reorder-pages') {
        const out = await organizePdfBytes(bytes, { pageOrder1Based: pageOrder });
        await finishWithBytes(out, `${baseName}_reordered.pdf`, `Reordered ${pageOrder.length} pages.`);
        return;
      }

      if (tool.id === 'duplicate-pages') {
        const duplicated: number[] = [];
        for (const p of pageOrder) {
          duplicated.push(p);
          if (selectedPages.includes(p)) duplicated.push(p);
        }
        const out = await organizePdfBytes(bytes, { pageOrder1Based: duplicated });
        await finishWithBytes(out, `${baseName}_duplicated.pdf`, `Duplicated ${selectedPages.length} selected page(s).`);
        return;
      }

      if (tool.id === 'rotate-pages') {
        const out = await organizePdfBytes(bytes, { pageOrder1Based: pageOrder, rotateDegMap: rotateMap });
        await finishWithBytes(out, `${baseName}_rotated.pdf`, 'Applied page rotations.');
        return;
      }

      if (tool.id === 'crop-pages') {
        if (!Number.isFinite(cropMargin) || cropMargin < 5 || cropMargin > 120) {
          throw new Error('Crop margin must be a number between 5 and 120 points.');
        }
        const out = await organizePdfBytes(bytes, { cropMarginPt: cropMargin });
        await finishWithBytes(out, `${baseName}_cropped.pdf`, `Cropped ${cropMargin}pt margin from all pages.`);
        return;
      }

      if (tool.id === 'add-page-numbers') {
        const out = await organizePdfBytes(bytes, { addPageNumbers: true });
        await finishWithBytes(out, `${baseName}_numbered.pdf`, 'Added page numbers to all pages.');
        return;
      }

      if (tool.id === 'add-headers-footers') {
        const out = await organizePdfBytes(bytes, { headerText, footerText, addPageNumbers: true });
        await finishWithBytes(out, `${baseName}_headers.pdf`, 'Added custom header and footer to all pages.');
        return;
      }

      if (tool.id === 'reverse-pages') {
        const rev = [...pageOrder].reverse();
        const out = await organizePdfBytes(bytes, { pageOrder1Based: rev });
        await finishWithBytes(out, `${baseName}_reversed.pdf`, 'Reversed page order.');
        return;
      }

      if (tool.id === 'remove-blank-pages') {
        const blanks = new Set(inspection?.blankPages || []);
        const nonBlank = pageOrder.filter((p) => !blanks.has(p));
        if (nonBlank.length === 0) throw new Error('Every page in this document appears blank.');
        const out = await organizePdfBytes(bytes, { pageOrder1Based: nonBlank });
        await finishWithBytes(
          out,
          `${baseName}_no_blanks.pdf`,
          blanks.size > 0 ? `Removed ${blanks.size} blank page(s).` : 'No blank pages were found; saved clean copy.'
        );
        return;
      }

      // Convert PDF tools
      if (tool.id === 'pdf-to-word') {
        const blob = await convertPdfToWordDocx(bytes, firstFile.name);
        await finishWithBlob(blob, `${baseName}.docx`, 'Converted PDF text structure into Word (.docx).');
        return;
      }

      if (tool.id === 'pdf-to-excel' || tool.id === 'extract-tables') {
        const blob = await convertPdfToExcelXlsx(bytes, firstFile.name);
        await finishWithBlob(blob, `${baseName}.xlsx`, 'Extracted rows and tables into Excel (.xlsx).');
        return;
      }

      if (tool.id === 'pdf-to-jpg' || tool.id === 'pdf-to-png' || tool.id === 'pdf-to-image' || tool.id === 'extract-images') {
        const fmt = tool.id === 'pdf-to-jpg' ? 'jpeg' : 'png';
        const { zipBlob, previews } = await convertPdfToImagesZip(bytes, fmt, firstFile.name);
        setResultPreviews(previews);
        await finishWithBlob(zipBlob, `${baseName}_images.zip`, `Exported ${previews.length} page image(s) (${fmt.toUpperCase()}).`);
        return;
      }

      if (tool.id === 'pdf-to-text' || tool.id === 'extract-text') {
        const insp = inspection || (await inspectPdfBytes(bytes, firstFile.name, { renderPreviews: false }));
        const fullText = insp.pages.map((p) => `--- Page ${p.pageNumber} ---\n${p.text}`).join('\n\n');
        setResultText(fullText);
        await finishWithBlob(new Blob([fullText], { type: 'text/plain' }), `${baseName}.txt`, `Extracted text from ${insp.pageCount} page(s).`);
        return;
      }

      // Compress PDF
      if (tool.id.startsWith('compress-')) {
        setProgress(55);
        const { bytes: compBytes, methodNote } = await compressPdfBytes(
          bytes,
          compressLevel,
          customQuality / 100,
          compressLevel === 'custom' ? 1.15 : 1.25
        );
        const savedPct = bytes.length > 0 ? Math.max(0, ((bytes.length - compBytes.length) / bytes.length) * 100).toFixed(1) : '0.0';
        await finishWithBytes(
          compBytes,
          `${baseName}_compressed.pdf`,
          `Original: ${formatBytes(bytes.length)} → Compressed: ${formatBytes(compBytes.length)} (${savedPct}% smaller). ${methodNote}`
        );
        return;
      }

      // Edit PDF suite
      if (
        ['add-text', 'edit-text', 'add-images', 'add-shapes', 'highlight-text', 'underline-text',
         'add-comments', 'add-annotations', 'add-watermarks', 'add-digital-signatures',
         'fill-pdf-forms', 'add-checkboxes', 'add-links', 'add-drawing-tools'].includes(tool.id)
      ) {
        const actionsToApply = [...editActions];
        if (actionsToApply.length === 0 && tool.id !== 'fill-pdf-forms') {
          if (tool.id === 'add-watermarks') {
            actionsToApply.push({ type: 'watermark', pageNumber: 0, text: editText || 'CONFIDENTIAL', xPercent: 20, yPercent: 50, colorHex: editColor });
          } else {
            throw new Error('Add at least one edit action to the canvas list before exporting.');
          }
        }
        const edited = await applyEditsToPdf(bytes, actionsToApply, formValues);
        await finishWithBytes(edited, `${baseName}_edited.pdf`, `Applied ${actionsToApply.length} edit(s) and form updates.`);
        return;
      }

      // Security
      if (tool.id === 'redact-pdf') {
        const terms = redactTerms.split(',').map((s) => s.trim()).filter(Boolean);
        if (terms.length === 0) throw new Error('Enter at least one sensitive term to permanently redact, or use Privacy Radar for automatic detection.');
        const findings = (inspection?.pages || []).flatMap((p) =>
          terms
            .filter((t) => p.text.toLowerCase().includes(t.toLowerCase()))
            .map((t, idx) => ({
              id: `manual_${p.pageNumber}_${idx}`,
              category: 'Identification' as const,
              value: t,
              pageNumber: p.pageNumber,
              source: 'pattern' as const,
            }))
        );
        if (findings.length === 0) throw new Error('None of those terms were found in the document text.');
        const res = await permanentlyRedactPdf(bytes, findings);
        await finishWithBytes(
          res.bytes,
          `${baseName}_redacted.pdf`,
          `Permanently redacted ${res.removedCount} match(es) across page(s) ${res.redactedPages.join(', ')} and stripped metadata.`
        );
        return;
      }

      if (tool.id === 'flatten-forms') {
        const out = await flattenPdfFormsBytes(bytes);
        await finishWithBytes(out, `${baseName}_flattened.pdf`, 'Flattened interactive form fields into static page content.');
        return;
      }

      if (tool.id === 'remove-metadata') {
        const out = await stripPdfMetadataBytes(bytes);
        await finishWithBytes(out, `${baseName}_clean_metadata.pdf`, 'Removed title, author, subject, creator, producer, and keyword metadata.');
        return;
      }

      if (tool.id === 'inspect-permissions' || tool.id.startsWith('detect-') || tool.id.startsWith('check-') || tool.id === 'broken-structure' || ['metadata-viewer', 'page-counter', 'size-checker', 'info-viewer'].includes(tool.id)) {
        const insp = inspection || (await inspectPdfBytes(bytes, firstFile.name, { renderPreviews: false }));
        const reportLines = [
          `File: ${insp.fileName} (${formatBytes(insp.fileSize)})`,
          `Pages: ${insp.pageCount}`,
          `Dimensions: ${insp.dimensionsSummary}`,
          `Fonts Detected (${insp.fonts.length}): ${insp.fonts.join(', ') || 'None embedded'}`,
          `Blank Pages: ${insp.blankPages.length ? insp.blankPages.join(', ') : 'None'}`,
          `Duplicate Pages: ${insp.duplicatePages.length ? insp.duplicatePages.join(', ') : 'None'}`,
          `Form Fields: ${insp.formFieldNames.length ? insp.formFieldNames.join(', ') : 'None'}`,
          `Bookmarks Present: ${insp.hasBookmarks ? 'Yes' : 'No'}`,
          `Structural Integrity Score: ${insp.integrityScore}/100`,
          `Findings: ${insp.structuralIssues.length ? insp.structuralIssues.join(' | ') : 'No structural issues detected.'}`,
        ];
        setResultText(reportLines.join('\n'));
        setResultSummary(`Inspection complete: ${insp.pageCount} pages, Integrity ${insp.integrityScore}/100.`);
        setProgress(100);
        return;
      }

      if (tool.id === 'quality-report') {
        const insp = inspection || (await inspectPdfBytes(bytes, firstFile.name, { renderPreviews: false }));
        const txt = [
          `DociPDF Quality Verification Report`,
          `File: ${insp.fileName}`,
          `Pages: ${insp.pageCount} | Size: ${formatBytes(insp.fileSize)}`,
          `Dimensions: ${insp.dimensionsSummary}`,
          `Integrity Score: ${insp.integrityScore}/100`,
          ``,
          `Issues Detected:`,
          ...(insp.structuralIssues.length ? insp.structuralIssues.map((s) => `- ${s}`) : ['- None detected']),
        ].join('\n');
        const out = await convertTextOrHtmlToPdf(txt, false, `Quality Report - ${firstFile.name}`);
        await finishWithBytes(out, `${baseName}_quality_report.pdf`, 'Generated PDF Quality Report.');
        return;
      }

      // OCR Suite
      if (['ocr-scanned-pdf', 'searchable-pdf', 'scanned-pdf-to-word', 'multilingual-ocr', 'review-uncertain-ocr'].includes(tool.id)) {
        const insp = inspection || (await inspectPdfBytes(bytes, firstFile.name, { maxPreviewPages: 5, scale: 1.4 }));
        const targetPages = insp.pages.slice(0, 5).filter((p) => p.previewDataUrl);
        if (targetPages.length === 0) throw new Error('Unable to render pages for OCR.');
        setProgress(50);
        const data = await aiFetch<{
          pages?: Array<{ pageNumber: number; extractedText: string; confidenceSummary: string; uncertainSegments: string[] }>;
        }>(
          '/api/ai/ocr',
          {
            pages: targetPages.map((p) => ({ pageNumber: p.pageNumber, imageBase64: p.previewDataUrl })),
            language: ocrLanguage,
          },
          user,
          { signInHint: 'Sign in with a verified account to use the OCR Suite.' }
        );
        const recognized = (data.pages || []) as typeof ocrPages;
        setOcrPages(recognized);
        const combined = recognized.map((p) => `--- Page ${p.pageNumber} ---\n${p.extractedText}`).join('\n\n');
        setResultText(combined);

        if (tool.id === 'searchable-pdf') {
          const out = await createSearchablePdfFromOcr(bytes, recognized);
          await finishWithBytes(out, `${baseName}_searchable.pdf`, `Embedded searchable OCR text layer on ${recognized.length} page(s).`);
        } else if (tool.id === 'scanned-pdf-to-word') {
          const docxBlob = await convertTextOrHtmlToPdf(combined, false, baseName).then(async () => {
            const { Document: DocxDoc, Packer: DocxPacker, Paragraph: DocxP } = await import('docx');
            const doc = new DocxDoc({
              sections: [{ children: combined.split('\n').map((line) => new DocxP(line)) }],
            });
            return DocxPacker.toBlob(doc);
          });
          await finishWithBlob(docxBlob, `${baseName}_ocr.docx`, `Converted OCR output from ${recognized.length} page(s) to Word (.docx).`);
        } else {
          await finishWithBlob(new Blob([combined], { type: 'text/plain' }), `${baseName}_ocr.txt`, `OCR completed on ${recognized.length} page(s). Review uncertain terms below.`);
        }
        return;
      }

      // Utilities
      if (tool.id === 'pdf-to-grayscale') {
        const out = await convertPdfToGrayscaleBytes(bytes);
        await finishWithBytes(out, `${baseName}_grayscale.pdf`, 'Converted all pages to monochrome grayscale.');
        return;
      }

      if (tool.id === 'add-bookmarks') {
        const out = await addTableOfContentsBookmarkPage(bytes, inspection?.headings || []);
        await finishWithBytes(out, `${baseName}_bookmarked.pdf`, 'Inserted Document Outline & Bookmarks page.');
        return;
      }

      if (tool.id === 'remove-bookmarks') {
        const out = await removePdfBookmarksBytes(bytes);
        await finishWithBytes(out, `${baseName}_no_bookmarks.pdf`, 'Removed PDF outline bookmark tree.');
        return;
      }
    } catch (err) {
      setError(toUserFacingError(err, 'That tool could not finish on this file. Please try again or use a different PDF.'));
    } finally {
      setBusy(false);
    }
  };

  const addSignatureAction = () => {
    const canvas = sigCanvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    setEditActions((prev) => [
      ...prev,
      { type: 'signature', pageNumber: editPage, xPercent: editX, yPercent: editY, widthPercent: 25, imageDataUrl: dataUrl },
    ]);
    notify('Signature added to edit queue.', 'info');
  };

  if (!matchedTool) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="rounded-2xl bg-white border border-[#400847]/15 p-8 text-center space-y-4">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#C83D00]">Tool not found</p>
          <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-[#400847]">
            This tool link is not valid
          </h1>
          <p className="text-sm text-[#5D4B61]">
            The shared link may be outdated. Choose a tool from the full PDF toolkit to continue.
          </p>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('tools')}
              className="px-4 py-2.5 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white text-sm font-semibold cursor-pointer"
            >
              Browse all tools
            </button>
            <button
              type="button"
              onClick={() => navigate('home')}
              className="px-4 py-2.5 rounded-xl border border-[#400847]/20 text-[#400847] text-sm font-semibold cursor-pointer"
            >
              Back to home
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => navigate('tools')}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#5D4B61] hover:text-[#400847] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{t('workspace.back')}</span>
        </button>
        <div className="flex items-center gap-3">
          <WorkspaceHeaderMotion active={busy} />
          <span className="text-xs font-semibold text-[#400847] bg-[#E7B0DE]/45 px-3 py-1 rounded-lg">{localizedCategory}</span>
        </div>
      </div>

      <EntitlementNotice />

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl bg-white border border-[#400847]/15 p-6 sm:p-8 shadow-sm"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 max-w-3xl">
          <ToolIllustration toolId={tool.id} size="lg" active />
          <div>
            <h1 className="text-2xl sm:text-3xl font-display font-extrabold text-[#400847]">
              {localizedTool.name}
            </h1>
            <p className="mt-2 text-[#5D4B61]">{localizedTool.description}</p>
          </div>
        </div>

        {!tool.supported ? (
          <div className="mt-8 rounded-2xl bg-[#E7B0DE]/25 border border-[#400847]/15 p-6 space-y-3">
            <h2 className="font-display font-bold text-[#400847]">{t('workspace.unsupportedTitle')}</h2>
            <p className="text-sm text-[#400847]/90">{tool.comingSoonReason || t('workspace.unsupportedDesc')}</p>
            <div className="pt-2 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate('contact')}
                className="px-4 py-2 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white text-sm font-semibold cursor-pointer"
              >
                {t('nav.contact')}
              </button>
              <button
                type="button"
                onClick={() => navigate('tools')}
                className="px-4 py-2 rounded-xl border border-[#400847]/20 text-[#400847] text-sm font-semibold cursor-pointer"
              >
                {t('workspace.back')}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-8 space-y-6">
            {/* Text / HTML direct editor or upload */}
            {['text-to-pdf', 'html-to-pdf', 'generate-reports'].includes(tool.id) ? (
              <div className="space-y-4">
                <FileDropZone
                  accept={tool.acceptMime}
                  allowSamplePdf={false}
                  label="Optional: upload a .txt or .html file, or edit text directly below"
                  onFilesSelected={handleFiles}
                />
                <textarea
                  rows={8}
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  className="w-full rounded-xl border border-[#400847]/20 p-4 text-sm text-[#400847] font-mono focus:outline-none focus:border-[#FF5A0A]"
                />
              </div>
            ) : (
              <FileDropZone
                accept={tool.acceptMime}
                multiple={Boolean(tool.acceptsMultiple)}
                allowSamplePdf={tool.acceptMime?.includes('pdf')}
                label={
                  tool.acceptsMultiple
                    ? 'Drop 2 or more files here, or browse'
                    : 'Drop your file here, or browse'
                }
                onFilesSelected={handleFiles}
              />
            )}

            {/* Uploaded file list */}
            {files.length > 0 && (
              <div className="rounded-2xl bg-white border border-[#400847]/12 overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-4 py-3 bg-[#FAF8FB] border-b border-[#400847]/10">
                  <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#5D4B61]">
                    Selected File{files.length > 1 ? 's' : ''}
                  </p>
                  <span className="inline-flex items-center justify-center min-w-6 h-6 px-2 rounded-full bg-[#400847] text-[11px] font-bold text-white tabular-nums">
                    {files.length}
                  </span>
                </div>
                <ul className="divide-y divide-[#400847]/10">
                  {files.map((f, idx) => (
                    <li key={`${f.name}_${idx}`} className="flex items-center gap-3 px-4 py-3">
                      <span className="grid place-items-center w-8 h-8 rounded-lg bg-[#E7B0DE]/40 shrink-0">
                        <FileText className="w-4 h-4 text-[#400847]" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium text-[#400847] break-all leading-snug">
                          {f.name}
                        </span>
                        <span className="block text-[11px] text-[#5D4B61] tabular-nums mt-0.5">
                          {formatBytes(f.size)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Tool-Specific Controls */}
            {inspection && ['split-pdf', 'extract-pages'].includes(tool.id) && (
              <div className="rounded-2xl bg-white border border-[#400847]/12 p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label htmlFor="page-range-input" className="text-sm font-semibold text-[#400847]">
                    Page Range
                  </label>
                  <span className="inline-flex items-center rounded-full bg-[#E7B0DE]/40 px-2.5 py-1 text-[11px] font-semibold text-[#400847] tabular-nums">
                    {inspection.pageCount} {inspection.pageCount === 1 ? 'page' : 'pages'} total
                  </span>
                </div>
                <input
                  id="page-range-input"
                  type="text"
                  inputMode="numeric"
                  value={rangeInput}
                  onChange={(e) => setRangeInput(e.target.value)}
                  placeholder="e.g. 1-2, 4 (for split: groups separated with ; like 1-2; 3-4)"
                  className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#400847]/25 focus-visible:border-[#400847]/40"
                />
                <p className="text-[11px] leading-relaxed text-[#5D4B61]">
                  Commas select pages, hyphens select ranges, and semicolons split groups into separate files.
                </p>
              </div>
            )}

            {inspection && ['delete-pages', 'duplicate-pages', 'extract-selected-pages', 'reorder-pages', 'rotate-pages'].includes(tool.id) && (
              <div className="space-y-3">
                <p className="text-sm font-semibold text-[#400847]">
                  Page Thumbnails ({pageOrder.length} pages) — click to select or adjust:
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
                  {pageOrder.map((pNum, idx) => {
                    const pageInfo = inspection.pages.find((p) => p.pageNumber === pNum);
                    const isSelected = selectedPages.includes(pNum);
                    const rot = rotateMap[pNum] || 0;
                    return (
                      <div
                        key={`${pNum}_${idx}`}
                        className={`rounded-xl border p-2 bg-white transition-all ${
                          isSelected ? 'border-[#FF5A0A] ring-2 ring-[#FF5A0A]/25' : 'border-[#400847]/15'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedPages((prev) =>
                              prev.includes(pNum) ? prev.filter((x) => x !== pNum) : [...prev, pNum]
                            )
                          }
                          className="w-full cursor-pointer"
                        >
                          {pageInfo?.previewDataUrl ? (
                            <img
                              src={pageInfo.previewDataUrl}
                              alt={`Page ${pNum}`}
                              width={160}
                              height={112}
                              loading="lazy"
                              decoding="async"
                              style={{ transform: `rotate(${rot}deg)` }}
                              className="w-full h-28 object-contain bg-[#FAF8FB] rounded"
                            />
                          ) : (
                            <div className="w-full h-28 bg-[#FAF8FB] rounded flex items-center justify-center text-xs text-[#5D4B61]">
                              Page {pNum}
                            </div>
                          )}
                        </button>
                        <div className="mt-2 flex items-center justify-between text-xs text-[#400847]">
                          <span className="font-mono">P.{pNum}</span>
                          <div className="flex items-center gap-1">
                            {tool.id === 'rotate-pages' && (
                              <button
                                type="button"
                                onClick={() => setRotateMap((m) => ({ ...m, [pNum]: ((m[pNum] || 0) + 90) % 360 }))}
                                className="p-1 hover:bg-[#E7B0DE]/30 rounded cursor-pointer"
                                title="Rotate 90°"
                              >
                                <RotateCw className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {tool.id === 'reorder-pages' && (
                              <>
                                <button
                                  type="button"
                                  disabled={idx === 0}
                                  onClick={() => {
                                    const next = [...pageOrder];
                                    [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                                    setPageOrder(next);
                                  }}
                                  className="p-1 hover:bg-[#E7B0DE]/30 rounded disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowUp className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  disabled={idx === pageOrder.length - 1}
                                  onClick={() => {
                                    const next = [...pageOrder];
                                    [next[idx + 1], next[idx]] = [next[idx], next[idx + 1]];
                                    setPageOrder(next);
                                  }}
                                  className="p-1 hover:bg-[#E7B0DE]/30 rounded disabled:opacity-30 cursor-pointer"
                                >
                                  <ArrowDown className="w-3.5 h-3.5" />
                                </button>
                              </>
                            )}
                            {tool.id === 'delete-pages' && <Trash2 className="w-3.5 h-3.5 text-[#FF5A0A]" />}
                            {tool.id === 'duplicate-pages' && <Copy className="w-3.5 h-3.5 text-[#400847]" />}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {tool.id === 'crop-pages' && (
              <div className="rounded-xl bg-[#FAF8FB] border border-[#400847]/10 p-4 flex items-center gap-4">
                <label className="text-sm font-semibold text-[#400847]">Crop Margin (pt):</label>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={cropMargin}
                  onChange={(e) => setCropMargin(Number(e.target.value))}
                  className="w-24 rounded-xl border border-[#400847]/20 px-3 py-1.5 text-sm bg-white tabular-nums outline-none transition-colors focus:border-[#C83D00] focus:ring-2 focus:ring-[#C83D00]/20"
                />
              </div>
            )}

            {tool.id === 'add-headers-footers' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="workspace-header-text" className="block text-xs font-semibold text-[#400847] mb-1">Header Text</label>
                  <input
                    id="workspace-header-text"
                    type="text"
                    value={headerText}
                    onChange={(e) => setHeaderText(e.target.value)}
                    className="hay-field py-2"
                  />
                </div>
                <div>
                  <label htmlFor="workspace-footer-text" className="block text-xs font-semibold text-[#400847] mb-1">Footer Text</label>
                  <input
                    id="workspace-footer-text"
                    type="text"
                    value={footerText}
                    onChange={(e) => setFooterText(e.target.value)}
                    className="hay-field py-2"
                  />
                </div>
              </div>
            )}

            {tool.id.startsWith('compress-') && (
              <div className="rounded-xl bg-[#FAF8FB] border border-[#400847]/10 p-4 space-y-3">
                <label className="block text-sm font-semibold text-[#400847]">Compression Preset</label>
                <div className="flex flex-wrap gap-2">
                  {(['low', 'recommended', 'high', 'custom'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setCompressLevel(lvl)}
                      className={`px-3.5 py-2 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                        compressLevel === lvl
                          ? 'bg-[#400847] text-white'
                          : 'bg-white border border-[#400847]/15 text-[#400847]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
                {compressLevel === 'custom' && (
                  <div className="flex items-center gap-4 pt-2">
                    <span className="text-xs font-medium text-[#5D4B61]">Image Quality: {customQuality}%</span>
                    <input
                      type="range"
                      min={25}
                      max={92}
                      value={customQuality}
                      onChange={(e) => setCustomQuality(Number(e.target.value))}
                      className="hay-range flex-1"
                      aria-label="Image quality"
                    />
                  </div>
                )}
              </div>
            )}

            {tool.id === 'redact-pdf' && (
              <div className="rounded-xl bg-[#FAF8FB] border border-[#400847]/10 p-4 space-y-2">
                <label className="block text-sm font-semibold text-[#400847]">
                  Sensitive Words / Phrases to Permanently Redact (comma-separated)
                </label>
                <input
                  type="text"
                  value={redactTerms}
                  onChange={(e) => setRedactTerms(e.target.value)}
                  placeholder="e.g. priya.nair@example-corp.org, +1 (415) 555-0194, DE89370400440532013000"
                  className="hay-field"
                />
                <p className="text-xs text-[#5D4B61]">
                  Tip: Use Privacy Radar to automatically detect emails, phones, names, IDs, and financial numbers before confirming redaction.
                </p>
              </div>
            )}

            {['ocr-scanned-pdf', 'searchable-pdf', 'scanned-pdf-to-word', 'extract-text-images', 'multilingual-ocr', 'review-uncertain-ocr'].includes(tool.id) && (
              <div className="rounded-xl bg-[#FAF8FB] border border-[#400847]/10 p-4 flex flex-wrap items-center gap-4">
                <label className="text-sm font-semibold text-[#400847]" htmlFor="ocr-language-hint">
                  OCR Language Hint:
                </label>
                <UnifiedSelect
                  id="ocr-language-hint"
                  value={ocrLanguage}
                  onChange={setOcrLanguage}
                  options={toOptions(OCR_LANGUAGE_HINTS)}
                  className="font-semibold"
                />
              </div>
            )}

            {/* Edit PDF Interactive Studio */}
            {['add-text', 'edit-text', 'add-shapes', 'highlight-text', 'underline-text', 'add-comments', 'add-annotations', 'add-watermarks', 'add-digital-signatures', 'fill-pdf-forms', 'add-checkboxes', 'add-links', 'add-drawing-tools', 'add-images'].includes(tool.id) && (
              <div className="rounded-2xl bg-[#FAF8FB] border border-[#400847]/15 p-5 space-y-4">
                <h2 className="font-display font-bold text-[#400847]">PDF Edit Controls</h2>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs text-[#5D4B61] mb-1">Target Page</label>
                    <input
                      type="number"
                      min={1}
                      max={inspection?.pageCount || 99}
                      value={editPage}
                      onChange={(e) => setEditPage(Number(e.target.value))}
                      className="hay-field py-1.5 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#5D4B61] mb-1">X Position (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={95}
                      value={editX}
                      onChange={(e) => setEditX(Number(e.target.value))}
                      className="hay-field py-1.5 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#5D4B61] mb-1">Y Position (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={95}
                      value={editY}
                      onChange={(e) => setEditY(Number(e.target.value))}
                      className="hay-field py-1.5 tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#5D4B61] mb-1">Ink Colour</label>
                    <input
                      type="color"
                      value={editColor}
                      onChange={(e) => setEditColor(e.target.value)}
                      className="w-full h-9 rounded-lg border border-[#400847]/20 bg-white cursor-pointer"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    placeholder="Text, comment, watermark, or URL..."
                    className="flex-1 min-w-[220px] rounded-lg border border-[#400847]/20 px-3 py-2 text-sm bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (tool.id !== 'add-watermarks' && !editText.trim()) {
                        notify('Enter text before queueing an edit.', 'error');
                        return;
                      }
                      setEditActions((prev) => [
                        ...prev,
                        {
                          type:
                            tool.id === 'add-watermarks'
                              ? 'watermark'
                              : tool.id === 'highlight-text'
                              ? 'highlight'
                              : tool.id === 'underline-text'
                              ? 'underline'
                              : tool.id === 'add-shapes'
                              ? 'shape'
                              : tool.id === 'add-comments'
                              ? 'comment'
                              : tool.id === 'add-checkboxes'
                              ? 'checkbox'
                              : tool.id === 'add-links'
                              ? 'link'
                              : 'text',
                          pageNumber: tool.id === 'add-watermarks' ? 0 : editPage,
                          text: editText,
                          url: editText.startsWith('http') ? editText : `https://${editText}`,
                          checked: true,
                          xPercent: editX,
                          yPercent: editY,
                          colorHex: editColor,
                        },
                      ]);
                    }}
                    className="px-4 py-2 rounded-lg bg-[#400847] text-white text-xs font-semibold cursor-pointer"
                  >
                    Queue {tool.name}
                  </button>
                </div>

                {['add-digital-signatures', 'add-drawing-tools'].includes(tool.id) && (
                  <div className="space-y-2 pt-2">
                    <p className="text-xs font-semibold text-[#400847]">Draw Signature / Ink Stroke:</p>
                    <canvas
                      ref={sigCanvasRef}
                      width={360}
                      height={110}
                      onMouseDown={(e) => {
                        setIsDrawingSig(true);
                        const ctx = sigCanvasRef.current?.getContext('2d');
                        const rect = sigCanvasRef.current?.getBoundingClientRect();
                        if (ctx && rect) {
                          ctx.strokeStyle = editColor;
                          ctx.lineWidth = 2.5;
                          ctx.beginPath();
                          ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
                        }
                      }}
                      onMouseMove={(e) => {
                        if (!isDrawingSig) return;
                        const ctx = sigCanvasRef.current?.getContext('2d');
                        const rect = sigCanvasRef.current?.getBoundingClientRect();
                        if (ctx && rect) {
                          ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
                          ctx.stroke();
                        }
                      }}
                      onMouseUp={() => setIsDrawingSig(false)}
                      className="rounded-lg bg-white border border-[#400847]/20 cursor-crosshair"
                    />
                    <div className="flex gap-2">
                      <button type="button" onClick={addSignatureAction} className="px-3 py-1.5 rounded-lg bg-[#C83D00] hover:bg-[#A63200] text-white text-xs font-semibold cursor-pointer">
                        Place Drawing on Page {editPage}
                      </button>
                      <button
                        type="button"
                        onClick={() => sigCanvasRef.current?.getContext('2d')?.clearRect(0, 0, 360, 110)}
                        className="px-3 py-1.5 rounded-lg border border-[#400847]/20 text-xs text-[#400847] cursor-pointer"
                      >
                        Clear Pad
                      </button>
                    </div>
                  </div>
                )}

                {inspection && inspection.formFieldNames.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <p className="text-xs font-semibold text-[#400847]">Detected AcroForm Fields:</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {inspection.formFieldNames.map((fn) => (
                        <input
                          key={fn}
                          type="text"
                          placeholder={`Value for ${fn}`}
                          value={formValues[fn] || ''}
                          onChange={(e) => setFormValues((v) => ({ ...v, [fn]: e.target.value }))}
                          className="rounded-lg border border-[#400847]/20 px-3 py-1.5 text-sm bg-white"
                        />
                      ))}
                    </div>
                  </div>
                )}

                {editActions.length > 0 && (
                  <p className="text-xs text-[#5D4B61]">
                    {editActions.length} edit action(s) queued to apply on export.
                  </p>
                )}
              </div>
            )}

            {/* Credit cost & access preview — shown before you process */}
            <div
              className={`rounded-xl border p-3 text-xs flex flex-wrap items-center gap-x-4 gap-y-1 ${
                access.allowed
                  ? 'bg-[#FAF8FB] border-[#400847]/15 text-[#400847]'
                  : 'bg-amber-50 border-amber-200 text-amber-800'
              }`}
            >
              {!exclusiveId && (
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Coins className="w-3.5 h-3.5 text-[#C83D00]" aria-hidden="true" />
                  {CREDIT_LEVELS[toolLevel].label} · {toolCreditCost} credit
                  {toolCreditCost === 1 ? '' : 's'}
                </span>
              )}
              {exclusiveId && (
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-[#FF5A0A]" aria-hidden="true" />
                  Exclusive Intelligence tool · paid per use
                </span>
              )}
              <span className="inline-flex items-center gap-1.5">
                Charged from:{' '}
                <strong>{CHARGE_LABELS[access.chargeSource] ?? access.chargeSource}</strong>
              </span>
              {access.allowed ? (
                <span className="text-[#5D4B61]">Deducted only after a successful run.</span>
              ) : (
                <span className="font-semibold">{access.message}</span>
              )}
            </div>

            {/* Action & Progress */}
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                disabled={busy || !entitlement.canProcess || !access.allowed}
                onClick={runTool}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C83D00] hover:bg-[#A63200] disabled:opacity-50 text-white font-semibold text-sm shadow-sm transition-colors cursor-pointer"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{busy ? t('common.processing') : t('workspace.runTool', { tool: localizedTool.name })}</span>
              </button>
              {busy && progress > 0 && (
                <div className="flex-1 max-w-xs">
                  <div className="h-2 rounded-full bg-[#E7B0DE]/40 overflow-hidden">
                    <div className="h-full bg-[#FF5A0A] transition-all duration-300" style={{ width: `${progress}%` }} />
                  </div>
                </div>
              )}
            </div>

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert">
                {error}
              </div>
            )}

            {/* Results Area */}
            <AnimatePresence>
              {(resultBlob || resultSummary || resultText || compareResult) && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="rounded-2xl bg-[#E7B0DE]/30 border border-[#400847]/15 p-6 space-y-5"
                >
                <div className="flex items-start gap-3">
                  <span className="grid place-items-center w-10 h-10 rounded-full bg-white border border-[#400847]/15 shrink-0">
                    <CheckCircle2 className="w-5 h-5 text-[#400847]" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-lg leading-tight text-[#400847]">Result Ready</h3>
                    <p className="text-sm text-[#400847]/85 mt-1 break-words leading-relaxed">{resultSummary}</p>
                  </div>
                </div>

                {resultBlob && (
                  <div className="rounded-xl bg-white border border-[#400847]/12 p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-[#5D4B61]">Your file</p>
                      <p className="text-sm font-semibold text-[#400847] break-all leading-snug mt-0.5" title={resultFilename}>
                        {resultFilename || 'processed-file'}
                      </p>
                      <p className="text-[11px] text-[#5D4B61] tabular-nums mt-0.5">{formatBytes(resultBlob.size)}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerDownload(resultBlob, resultFilename, resultBlob.type)}
                      aria-label={`Download ${resultFilename || 'processed file'}`}
                      className="w-full sm:w-auto sm:shrink-0 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#400847] hover:bg-[#2E0533] active:scale-[0.99] transition text-white text-sm font-semibold cursor-pointer"
                    >
                      <Download className="w-4 h-4 shrink-0" />
                      <span>Download</span>
                    </button>
                  </div>
                )}

                {/* OCR Uncertain Review */}
                {ocrPages.length > 0 && (
                  <div className="space-y-3">
                    <h4 className="text-sm font-bold text-[#400847]">OCR Transcript &amp; Uncertainty Review</h4>
                    {ocrPages.map((op) => (
                      <div key={op.pageNumber} className="rounded-xl bg-white p-4 border border-[#400847]/10 space-y-2">
                        <div className="flex items-center justify-between text-xs text-[#5D4B61]">
                          <span className="font-semibold text-[#400847]">Page {op.pageNumber}</span>
                          <span>{op.confidenceSummary}</span>
                        </div>
                        {op.uncertainSegments && op.uncertainSegments.length > 0 && (
                          <p className="text-xs text-[#C83D00]">
                            Review uncertain words: {op.uncertainSegments.join(', ')}
                          </p>
                        )}
                        <textarea
                          rows={4}
                          defaultValue={op.extractedText}
                          className="w-full rounded-lg border border-[#400847]/15 p-2.5 text-xs font-mono text-[#400847]"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {resultText && ocrPages.length === 0 && (
                  <pre className="rounded-xl bg-white border border-[#400847]/10 p-4 text-xs font-mono text-[#400847] whitespace-pre-wrap max-h-72 overflow-y-auto">
                    {resultText}
                  </pre>
                )}

                {resultPreviews.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {resultPreviews.map((pv) => (
                      <div key={pv.pageNumber} className="rounded-xl bg-white p-2 border border-[#400847]/10">
                        <img src={pv.dataUrl} alt={`Output Page ${pv.pageNumber}`} width={200} height={144} loading="lazy" decoding="async" className="w-full h-36 object-contain" />
                        <p className="text-center text-xs text-[#5D4B61] mt-1">Page {pv.pageNumber}</p>
                      </div>
                    ))}
                  </div>
                )}

                {compareResult && (
                  <div className="space-y-4">
                    {compareResult.pageDiffs.map((pd) => (
                      <div key={pd.pageNumber} className="rounded-xl bg-white border border-[#400847]/10 p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-[#400847]">Page {pd.pageNumber}</span>
                          <span className="text-xs font-mono text-[#C83D00] tabular-nums">
                            Visual Pixel Diff: {pd.pixelDiffPercent}% · {pd.textSummary}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {pd.previewAUrl && <img src={pd.previewAUrl} alt="Original" width={240} height={176} loading="lazy" decoding="async" className="rounded border border-[#400847]/10 h-44 object-contain w-full bg-[#FAF8FB]" />}
                          {pd.previewBUrl && <img src={pd.previewBUrl} alt="Revised" width={240} height={176} loading="lazy" decoding="async" className="rounded border border-[#400847]/10 h-44 object-contain w-full bg-[#FAF8FB]" />}
                          {pd.diffPreviewUrl && <img src={pd.diffPreviewUrl} alt="Visual Diff Highlight" width={240} height={176} loading="lazy" decoding="async" className="rounded border border-[#FF5A0A]/40 h-44 object-contain w-full bg-[#FAF8FB]" />}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </motion.div>

      {/* Tool guide: how-to steps, formats, limits, privacy and FAQ */}
      <section aria-label={`${tool.name} guide`} className="rounded-2xl bg-white border border-[#400847]/12 p-6 sm:p-8">
        <ToolSeoContent toolId={tool.id} />
      </section>
    </div>
  );
};
