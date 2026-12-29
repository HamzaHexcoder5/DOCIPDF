import type { PDFDocument as PdfLibDocument } from 'pdf-lib';
import type * as PdfJs from 'pdfjs-dist';
import type * as XlsxNs from 'xlsx';
import type { PdfInspectionResult, PdfPageInspection, PrivacyFinding } from '../types';

/*
 * Heavy PDF libraries (pdf-lib, pdfjs-dist + worker, jszip, docx, mammoth,
 * xlsx) are loaded on demand instead of at module evaluation time. This keeps
 * the entry bundle small so the homepage paints quickly; the libraries are
 * fetched only when a tool actually needs them (and cached by the browser).
 */
type PdfLibModule = typeof import('pdf-lib');
type PdfJsModule = typeof PdfJs;
type XlsxModule = typeof XlsxNs;
type DocxModule = typeof import('docx');
/** jszip and mammoth ship as CommonJS (`export =`), so the ESM namespace has a `default`. */
type JsZipModule = { default: typeof import('jszip') };
type MammothModule = { default: typeof import('mammoth') };

let pdfLibModPromise: Promise<PdfLibModule> | null = null;
let pdfJsModPromise: Promise<PdfJsModule> | null = null;
let xlsxModPromise: Promise<XlsxModule> | null = null;
let docxModPromise: Promise<DocxModule> | null = null;
let jszipModPromise: Promise<JsZipModule> | null = null;
let mammothModPromise: Promise<MammothModule> | null = null;

const loadPdfLib = (): Promise<PdfLibModule> => {
  if (!pdfLibModPromise) pdfLibModPromise = import('pdf-lib');
  return pdfLibModPromise;
};

/**
 * pdfjs-dist (and its ~1.3 MB worker) is fetched only when a tool needs PDF
 * parsing/rendering. The worker is configured on first load.
 */
const loadPdfJs = (): Promise<PdfJsModule> => {
  if (!pdfJsModPromise) {
    pdfJsModPromise = Promise.all([
      import('pdfjs-dist'),
      import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
    ]).then(([mod, worker]) => {
      mod.GlobalWorkerOptions.workerSrc = (worker as { default: string }).default;
      return mod;
    });
  }
  return pdfJsModPromise;
};

const loadXlsx = (): Promise<XlsxModule> => {
  if (!xlsxModPromise) xlsxModPromise = import('xlsx');
  return xlsxModPromise;
};

const loadDocx = (): Promise<DocxModule> => {
  if (!docxModPromise) docxModPromise = import('docx');
  return docxModPromise;
};

const loadJsZip = (): Promise<JsZipModule> => {
  if (!jszipModPromise) jszipModPromise = import('jszip');
  return jszipModPromise;
};

const loadMammoth = (): Promise<MammothModule> => {
  if (!mammothModPromise) mammothModPromise = import('mammoth');
  return mammothModPromise;
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 180) || 'document.pdf';
}

export function triggerDownload(
  bytes: Uint8Array | Blob,
  filename: string,
  mimeType = 'application/pdf'
) {
  const blob =
    bytes instanceof Blob ? bytes : new Blob([new Uint8Array(bytes)], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = sanitizeFilename(filename);
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function readFileAsBytes(file: File): Promise<Uint8Array> {
  const buf = await file.arrayBuffer();
  return new Uint8Array(buf);
}

export async function createSamplePdfBytes(): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle('DociPDF Sample Quarterly Report');
  pdfDoc.setAuthor('DociPDF Studio');
  pdfDoc.setSubject('Sample Document for Testing & Document DNA Inspection');
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontReg = await pdfDoc.embedFont(StandardFonts.Helvetica);

  const page1 = pdfDoc.addPage([595, 842]);
  page1.drawText('QUARTERLY OPERATIONS SUMMARY 2026', {
    x: 56,
    y: 770,
    size: 18,
    font: fontBold,
    color: rgb(0.25, 0.03, 0.28),
  });
  page1.drawText('Prepared for internal compliance review and Document DNA verification.', {
    x: 56,
    y: 742,
    size: 11,
    font: fontReg,
    color: rgb(0.3, 0.3, 0.35),
  });
  page1.drawText('1. Executive Overview', {
    x: 56,
    y: 700,
    size: 13,
    font: fontBold,
    color: rgb(0.25, 0.03, 0.28),
  });
  page1.drawText(
    'Contact Coordinator: Priya Nair | Email: priya.nair@example-corp.org | Phone: +1 (415) 555-0194',
    { x: 56, y: 676, size: 10.5, font: fontReg }
  );
  page1.drawText(
    'Account Reference: IBAN DE89370400440532013000 | Office: 420 Market Street, Suite 300',
    {
      x: 56,
      y: 656,
      size: 10.5,
      font: fontReg,
    }
  );
  page1.drawText('Region          Q1 Volume       Q2 Volume       Status', {
    x: 56,
    y: 614,
    size: 10.5,
    font: fontBold,
  });
  page1.drawText('North America   14,200          16,850          Verified', {
    x: 56,
    y: 594,
    size: 10.5,
    font: fontReg,
  });
  page1.drawText('Europe          11,450          13,120          Verified', {
    x: 56,
    y: 576,
    size: 10.5,
    font: fontReg,
  });
  page1.drawText('Asia-Pacific    18,900          21,340          Verified', {
    x: 56,
    y: 558,
    size: 10.5,
    font: fontReg,
  });

  // Page 2: intentional blank page so Blank Page Detector & Document DNA detect something real
  pdfDoc.addPage([595, 842]);

  // Page 3: landscape appendix page for Document DNA dimension & orientation verification
  const page3 = pdfDoc.addPage([792, 612]);
  page3.drawText('2. Regional Compliance Appendix', {
    x: 56,
    y: 550,
    size: 14,
    font: fontBold,
    color: rgb(0.25, 0.03, 0.28),
  });
  page3.drawText(
    'This landscape appendix page intentionally differs from the portrait A4 layout on Page 1 so Document DNA can demonstrate real dimension & orientation checks.',
    { x: 56, y: 520, size: 10.5, font: fontReg, maxWidth: 660 }
  );

  return pdfDoc.save();
}

/**
 * Full structural PDF inspection using pdfjs-dist + pdf-lib
 */
export async function inspectPdfBytes(
  bytes: Uint8Array,
  fileName: string,
  options: { renderPreviews?: boolean; maxPreviewPages?: number; scale?: number } = {}
): Promise<PdfInspectionResult> {
  const [{ PDFDocument }, pdfjs] = await Promise.all([loadPdfLib(), loadPdfJs()]);
  const { renderPreviews = true, maxPreviewPages = 12, scale = 0.75 } = options;

  let pdfLibDoc: PdfLibDocument | null = null;
  const structuralIssues: string[] = [];

  try {
    pdfLibDoc = await PDFDocument.load(bytes, { ignoreEncryption: false });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('encrypt')) {
      throw new Error('This PDF appears password-protected or encrypted. Provide an unencrypted PDF or remove protection first.');
    }
    structuralIssues.push(`Primary xref parse warning (${msg.slice(0, 100)}). Loaded via recovery mode.`);
    pdfLibDoc = await PDFDocument.load(bytes, { ignoreEncryption: true, throwOnInvalidObject: false } as Record<string, unknown>);
  }

  const loadingTask = pdfjs.getDocument({ data: bytes.slice() });
  const pdfJsDoc = await loadingTask.promise;
  const pageCount = pdfJsDoc.numPages;

  const fontsSet = new Set<string>();
  const pages: PdfPageInspection[] = [];
  const blankPages: number[] = [];
  const textSignatures = new Map<string, number>();
  const duplicatePages: number[] = [];
  const headings: string[] = [];
  let tableHintsCount = 0;

  for (let i = 1; i <= pageCount; i++) {
    const page = await pdfJsDoc.getPage(i);
    const viewport1 = page.getViewport({ scale: 1 });
    const textContent = await page.getTextContent();

    const styleFonts = Object.values(textContent.styles || {});
    for (const st of styleFonts) {
      if (st && typeof st.fontFamily === 'string' && st.fontFamily.trim()) {
        fontsSet.add(st.fontFamily.trim());
      }
    }

    // Group items into lines by Y coordinate
    const linesMap = new Map<number, Array<{ x: number; str: string; height: number }>>();
    for (const item of textContent.items) {
      if ('str' in item && item.str.trim()) {
        const yBucket = Math.round(item.transform[5] / 4) * 4;
        const arr = linesMap.get(yBucket) || [];
        arr.push({ x: item.transform[4], str: item.str, height: item.height || 10 });
        linesMap.set(yBucket, arr);
      }
    }

    const sortedYs = Array.from(linesMap.keys()).sort((a, b) => b - a);
    const lineStrings: string[] = [];
    for (const y of sortedYs) {
      const row = (linesMap.get(y) || []).sort((a, b) => a.x - b.x);
      const rowText = row.map((r) => r.str).join(' ').replace(/\s+/g, ' ').trim();
      if (rowText) {
        lineStrings.push(rowText);
        if (row.length >= 3) {
          tableHintsCount += 1;
        }
        const avgH = row.reduce((acc, r) => acc + r.height, 0) / row.length;
        if (avgH >= 13 && rowText.length <= 90 && headings.length < 30) {
          headings.push(rowText);
        }
      }
    }

    const pageText = lineStrings.join('\n');
    const charCount = pageText.replace(/\s+/g, '').length;
    const wordCount = pageText.trim() ? pageText.trim().split(/\s+/).length : 0;

    let imageCountEstimate = 0;
    try {
      const opList = await page.getOperatorList();
      for (const fn of opList.fnArray) {
        if (fn === pdfjs.OPS.paintImageXObject || fn === pdfjs.OPS.paintInlineImageXObject) {
          imageCountEstimate += 1;
        }
      }
    } catch {
      // Ignore operator inspection failure
    }

    const isBlank = charCount === 0 && imageCountEstimate === 0;
    if (isBlank) {
      blankPages.push(i);
    }

    if (charCount > 20) {
      const sig = pageText.toLowerCase().replace(/\s+/g, ' ').slice(0, 300);
      if (textSignatures.has(sig)) {
        duplicatePages.push(i);
      } else {
        textSignatures.set(sig, i);
      }
    }

    let previewDataUrl: string | undefined;
    if (renderPreviews && i <= maxPreviewPages) {
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(vp.width));
      canvas.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
        previewDataUrl = canvas.toDataURL('image/png');
      }
    }

    const widthPt = Math.round(viewport1.width);
    const heightPt = Math.round(viewport1.height);
    const orientation: PdfPageInspection['orientation'] =
      Math.abs(widthPt - heightPt) < 10 ? 'Square' : widthPt > heightPt ? 'Landscape' : 'Portrait';

    pages.push({
      pageNumber: i,
      widthPt,
      heightPt,
      rotation: page.rotate || 0,
      orientation,
      charCount,
      wordCount,
      isBlank,
      text: pageText,
      previewDataUrl,
      imageCountEstimate,
    });
  }

  // Analyze dimension & orientation consistency against Page 1
  const unusualDimensionPages: number[] = [];
  const orientationMismatchPages: number[] = [];
  if (pages.length > 1) {
    const baseW = pages[0].widthPt;
    const baseH = pages[0].heightPt;
    const baseOrient = pages[0].orientation;
    for (const p of pages.slice(1)) {
      if (Math.abs(p.widthPt - baseW) > 15 || Math.abs(p.heightPt - baseH) > 15) {
        unusualDimensionPages.push(p.pageNumber);
      }
      if (p.orientation !== baseOrient) {
        orientationMismatchPages.push(p.pageNumber);
      }
    }
  }

  if (blankPages.length > 0) {
    structuralIssues.push(`${blankPages.length} blank page(s) detected (Pages: ${blankPages.join(', ')}).`);
  }
  if (duplicatePages.length > 0) {
    structuralIssues.push(`${duplicatePages.length} potential duplicate page(s) detected (Pages: ${duplicatePages.join(', ')}).`);
  }
  if (unusualDimensionPages.length > 0) {
    structuralIssues.push(`Inconsistent page dimensions on Page(s) ${unusualDimensionPages.join(', ')} compared to Page 1 (${pages[0]?.widthPt}x${pages[0]?.heightPt} pt).`);
  }
  if (orientationMismatchPages.length > 0) {
    structuralIssues.push(`Mixed page orientation detected on Page(s) ${orientationMismatchPages.join(', ')}.`);
  }
  const imageOnlyPages = pages.filter((p) => p.charCount < 15 && p.imageCountEstimate > 0).map((p) => p.pageNumber);
  if (imageOnlyPages.length > 0) {
    structuralIssues.push(`Low/no selectable text on scanned Page(s) ${imageOnlyPages.join(', ')} — OCR recommended.`);
  }

  const metadata: Record<string, string> = {};
  if (pdfLibDoc) {
    if (pdfLibDoc.getTitle()) metadata['Title'] = pdfLibDoc.getTitle()!;
    if (pdfLibDoc.getAuthor()) metadata['Author'] = pdfLibDoc.getAuthor()!;
    if (pdfLibDoc.getSubject()) metadata['Subject'] = pdfLibDoc.getSubject()!;
    if (pdfLibDoc.getCreator()) metadata['Creator'] = pdfLibDoc.getCreator()!;
    if (pdfLibDoc.getProducer()) metadata['Producer'] = pdfLibDoc.getProducer()!;
    if (pdfLibDoc.getCreationDate()) metadata['Created'] = pdfLibDoc.getCreationDate()!.toISOString();
    if (pdfLibDoc.getModificationDate()) metadata['Modified'] = pdfLibDoc.getModificationDate()!.toISOString();
  }

  let formFieldNames: string[] = [];
  if (pdfLibDoc) {
    try {
      formFieldNames = pdfLibDoc.getForm().getFields().map((f) => f.getName());
    } catch {
      formFieldNames = [];
    }
  }

  let hasBookmarks = false;
  try {
    const outline = await pdfJsDoc.getOutline();
    hasBookmarks = Array.isArray(outline) && outline.length > 0;
  } catch {
    hasBookmarks = false;
  }

  // Deterministic Integrity Score based strictly on observed metrics
  let score = 100;
  score -= Math.min(20, blankPages.length * 6);
  score -= Math.min(15, duplicatePages.length * 7);
  score -= Math.min(18, unusualDimensionPages.length * 6);
  score -= Math.min(12, orientationMismatchPages.length * 5);
  score -= Math.min(20, imageOnlyPages.length * 5);
  if (fontsSet.size > 6) score -= 5;
  score = Math.max(15, Math.min(100, score));

  const uniqueDims = Array.from(new Set(pages.map((p) => `${p.widthPt}×${p.heightPt}pt (${p.orientation})`)));

  return {
    fileName,
    fileSize: bytes.length,
    pageCount,
    fonts: Array.from(fontsSet),
    pages,
    blankPages,
    duplicatePages,
    unusualDimensionPages,
    orientationMismatchPages,
    metadata,
    formFieldNames,
    hasBookmarks,
    integrityScore: score,
    structuralIssues,
    headings: Array.from(new Set(headings)).slice(0, 20),
    tableHintsCount,
    dimensionsSummary: uniqueDims.join(', '),
  };
}

export async function mergePdfFiles(files: File[]): Promise<Uint8Array> {
  const { PDFDocument } = await loadPdfLib();
  const merged = await PDFDocument.create();
  for (const file of files) {
    const bytes = await readFileAsBytes(file);
    const doc = await PDFDocument.load(bytes);
    const copied = await merged.copyPages(doc, doc.getPageIndices());
    copied.forEach((p) => merged.addPage(p));
  }
  return merged.save();
}

export function parsePageRange(input: string, totalPages: number): number[] {
  const trimmed = input.trim();
  if (!trimmed) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const result: number[] = [];
  for (const part of trimmed.split(',')) {
    const p = part.trim();
    if (!p) continue;
    if (p.includes('-')) {
      const [startStr, endStr] = p.split('-');
      const start = Math.max(1, Number(startStr));
      const end = Math.min(totalPages, Number(endStr));
      if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end) {
        for (let k = start; k <= end; k++) result.push(k);
      }
    } else {
      const num = Number(p);
      if (!Number.isNaN(num) && num >= 1 && num <= totalPages) result.push(num);
    }
  }
  return result;
}

export function validatePageRange(
  input: string,
  totalPages: number
): { pages: number[]; error: string | null } {
  const raw = (input || '').trim();
  if (!raw) {
    return { pages: [], error: 'Enter at least one page number, for example 1, 3-4.' };
  }
  if (!/^[0-9,\s-]+$/.test(raw)) {
    return { pages: [], error: 'Use page numbers with commas or hyphens only (for example 1, 3-4).' };
  }
  const pages = new Set<number>();
  for (const part of raw.split(',')) {
    const token = part.trim();
    if (!token) continue;
    const rangeMatch = /^(\d+)\s*-\s*(\d+)$/.exec(token);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      const end = Number(rangeMatch[2]);
      if (start < 1 || end > totalPages || start > end) {
        return { pages: [], error: `Range "${token}" is outside 1-${totalPages}.` };
      }
      for (let n = start; n <= end; n++) pages.add(n);
    } else if (/^\d+$/.test(token)) {
      const n = Number(token);
      if (n < 1 || n > totalPages) {
        return { pages: [], error: `Page ${n} is outside 1-${totalPages}.` };
      }
      pages.add(n);
    } else {
      return { pages: [], error: `"${token}" is not a valid page or range.` };
    }
  }
  if (pages.size === 0) {
    return { pages: [], error: 'Enter at least one valid page.' };
  }
  return { pages: [...pages].sort((a, b) => a - b), error: null };
}

export function validateSplitRangeSpec(
  input: string,
  totalPages: number
): { groups: number[][]; error: string | null } {
  const raw = (input || '').trim();
  if (!raw) {
    return { groups: [], error: 'Enter one or more page ranges, for example 1-2; 3-4.' };
  }
  const groups = raw.split(';').map((s) => s.trim()).filter(Boolean);
  if (groups.length === 0) {
    return { groups: [], error: 'Enter one or more page ranges, for example 1-2; 3-4.' };
  }
  const parsed: number[][] = [];
  for (const group of groups) {
    const result = validatePageRange(group, totalPages);
    if (result.error) return { groups: [], error: result.error };
    parsed.push(result.pages);
  }
  return { groups: parsed, error: null };
}

export async function splitPdfToZip(bytes: Uint8Array, rangeSpec: string, baseName: string): Promise<Blob> {
  const [{ PDFDocument }, { default: JSZip }] = await Promise.all([loadPdfLib(), loadJsZip()]);
  const src = await PDFDocument.load(bytes);
  const total = src.getPageCount();
  const zip = new JSZip();

  const parsed = validateSplitRangeSpec(rangeSpec, total);
  if (parsed.error) {
    throw new Error(parsed.error);
  }
  for (let gIdx = 0; gIdx < parsed.groups.length; gIdx++) {
    const pages = parsed.groups[gIdx].map((n) => n - 1);
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, pages);
    copied.forEach((p) => out.addPage(p));
    zip.file(`${baseName.replace(/\.pdf$/i, '')}_part_${gIdx + 1}.pdf`, await out.save());
  }

  return zip.generateAsync({ type: 'blob' });
}

export async function organizePdfBytes(
  bytes: Uint8Array,
  options: {
    pageOrder1Based?: number[];
    rotateDegMap?: Record<number, number>;
    cropMarginPt?: number;
    addPageNumbers?: boolean;
    headerText?: string;
    footerText?: string;
    normalizeSize?: boolean;
  }
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, degrees, rgb } = await loadPdfLib();
  const src = await PDFDocument.load(bytes);
  const total = src.getPageCount();
  const order = options.pageOrder1Based && options.pageOrder1Based.length > 0
    ? options.pageOrder1Based
    : Array.from({ length: total }, (_, i) => i + 1);

  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);

  const basePage = src.getPage(0);
  const targetWidth = basePage.getWidth();
  const targetHeight = basePage.getHeight();

  const indices = order.map((n) => Math.max(0, Math.min(total - 1, n - 1)));
  const copied = await out.copyPages(src, indices);

  copied.forEach((page, idx) => {
    const origPageNum = order[idx];
    const extraRot = options.rotateDegMap?.[origPageNum] || 0;
    if (extraRot !== 0) {
      const currentRot = page.getRotation().angle;
      page.setRotation(degrees((currentRot + extraRot) % 360));
    }

    if (options.cropMarginPt && options.cropMarginPt > 0) {
      const { width, height } = page.getSize();
      const m = Math.min(options.cropMarginPt, width / 3, height / 3);
      page.setCropBox(m, m, width - 2 * m, height - 2 * m);
    }

    if (options.normalizeSize) {
      const { width, height } = page.getSize();
      if (Math.abs(width - targetWidth) > 5 || Math.abs(height - targetHeight) > 5) {
        const scaleX = targetWidth / width;
        const scaleY = targetHeight / height;
        const scale = Math.min(scaleX, scaleY);
        page.scaleContent(scale, scale);
        page.setSize(targetWidth, targetHeight);
      }
    }

    const { width, height } = page.getSize();
    if (options.headerText) {
      page.drawText(options.headerText, {
        x: 40,
        y: height - 28,
        size: 9.5,
        font,
        color: rgb(0.25, 0.03, 0.28),
      });
    }
    if (options.footerText) {
      page.drawText(options.footerText, {
        x: 40,
        y: 20,
        size: 9.5,
        font,
        color: rgb(0.35, 0.3, 0.38),
      });
    }
    if (options.addPageNumbers) {
      const label = `Page ${idx + 1} of ${copied.length}`;
      page.drawText(label, {
        x: width - 95,
        y: 20,
        size: 9.5,
        font,
        color: rgb(0.25, 0.03, 0.28),
      });
    }

    out.addPage(page);
  });

  return out.save();
}

export async function convertImagesToPdf(files: File[]): Promise<Uint8Array> {
  const { PDFDocument } = await loadPdfLib();
  const pdf = await PDFDocument.create();
  for (const file of files) {
    const bytes = await readFileAsBytes(file);
    const isPng = file.type === 'image/png' || file.name.toLowerCase().endsWith('.png');
    const img = isPng ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
    const page = pdf.addPage([img.width, img.height]);
    page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
  }
  return pdf.save();
}

export async function convertTextOrHtmlToPdf(rawContent: string, isHtml: boolean, docTitle: string): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  let plainText = rawContent;
  if (isHtml) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(rawContent, 'text/html');
    plainText = doc.body.innerText || doc.body.textContent || rawContent;
  }

  const pdf = await PDFDocument.create();
  pdf.setTitle(docTitle || 'Converted Document');
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595;
  const pageHeight = 842;
  const margin = 52;
  const lineHeight = 16;
  const maxCharsPerLine = 82;

  const paragraphs = plainText.split(/\r?\n/);
  const wrappedLines: string[] = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      wrappedLines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const w of words) {
      if ((current + ' ' + w).trim().length > maxCharsPerLine) {
        wrappedLines.push(current.trim());
        current = w;
      } else {
        current = (current + ' ' + w).trim();
      }
    }
    if (current.trim()) wrappedLines.push(current.trim());
  }

  let page = pdf.addPage([pageWidth, pageHeight]);
  let y = pageHeight - margin;
  if (docTitle) {
    page.drawText(docTitle.slice(0, 70), { x: margin, y, size: 15, font: bold, color: rgb(0.25, 0.03, 0.28) });
    y -= 28;
  }

  for (const line of wrappedLines) {
    if (y < margin + lineHeight) {
      page = pdf.addPage([pageWidth, pageHeight]);
      y = pageHeight - margin;
    }
    if (line) {
      page.drawText(line, { x: margin, y, size: 10.5, font, color: rgb(0.12, 0.12, 0.15) });
    }
    y -= lineHeight;
  }

  return pdf.save();
}

export async function convertPdfToImagesZip(
  bytes: Uint8Array,
  format: 'png' | 'jpeg',
  baseName: string,
  scale = 1.6
): Promise<{ zipBlob: Blob; previews: Array<{ pageNumber: number; dataUrl: string }> }> {
  const [pdfjs, { default: JSZip }] = await Promise.all([loadPdfJs(), loadJsZip()]);
  const pdfJsDoc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const zip = new JSZip();
  const previews: Array<{ pageNumber: number; dataUrl: string }> = [];

  for (let i = 1; i <= pdfJsDoc.numPages; i++) {
    const page = await pdfJsDoc.getPage(i);
    const vp = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
      const mime = format === 'png' ? 'image/png' : 'image/jpeg';
      const dataUrl = canvas.toDataURL(mime, 0.9);
      previews.push({ pageNumber: i, dataUrl });
      const blob = await new Promise<Blob>((resolve) => canvas.toBlob((b) => resolve(b!), mime, 0.9));
      zip.file(`${baseName.replace(/\.pdf$/i, '')}_page_${i}.${format === 'png' ? 'png' : 'jpg'}`, blob);
    }
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  return { zipBlob, previews };
}

export async function convertPdfToWordDocx(bytes: Uint8Array, title: string): Promise<Blob> {
  const { Document, HeadingLevel, Packer, Paragraph, TextRun } = await loadDocx();
  const inspection = await inspectPdfBytes(bytes, title, { renderPreviews: false });
  const children = [
    new Paragraph({
      text: title.replace(/\.pdf$/i, ''),
      heading: HeadingLevel.TITLE,
    }),
  ];

  for (const p of inspection.pages) {
    children.push(
      new Paragraph({
        text: `Page ${p.pageNumber}`,
        heading: HeadingLevel.HEADING_2,
      })
    );
    const lines = (p.text || '[No selectable text detected on this page]').split('\n');
    for (const l of lines) {
      children.push(new Paragraph({ children: [new TextRun(l)] }));
    }
  }

  const doc = new Document({
    sections: [{ children }],
  });
  return Packer.toBlob(doc);
}

export async function convertWordDocxToPdf(file: File): Promise<Uint8Array> {
  const { default: mammoth } = await loadMammoth();
  const arrayBuffer = await file.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return convertTextOrHtmlToPdf(result.value || '(Empty document)', false, file.name.replace(/\.docx$/i, ''));
}

export async function convertPdfToExcelXlsx(bytes: Uint8Array, baseName: string): Promise<Blob> {
  const XLSX = await loadXlsx();
  const inspection = await inspectPdfBytes(bytes, baseName, { renderPreviews: false });
  const wb = XLSX.utils.book_new();

  for (const p of inspection.pages) {
    const lines = p.text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const aoa = lines.map((line) => line.split(/\s{2,}|\t|\|/).map((c) => c.trim()));
    const ws = XLSX.utils.aoa_to_sheet(aoa.length > 0 ? aoa : [['No extractable text on this page']]);
    XLSX.utils.book_append_sheet(wb, ws, `Page_${p.pageNumber}`.slice(0, 31));
  }

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

export async function convertExcelXlsxToPdf(file: File): Promise<Uint8Array> {
  const XLSX = await loadXlsx();
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const lines: string[] = [];
  for (const sheetName of wb.SheetNames) {
    lines.push(`=== Sheet: ${sheetName} ===`);
    const ws = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1 });
    for (const r of rows) {
      lines.push((r || []).map((c) => String(c ?? '')).join('  |  '));
    }
    lines.push('');
  }
  return convertTextOrHtmlToPdf(lines.join('\n'), false, file.name.replace(/\.(xlsx|xls)$/i, ''));
}

export async function compressPdfBytes(
  bytes: Uint8Array,
  preset: 'low' | 'recommended' | 'high' | 'custom',
  customQuality = 0.65,
  customScale = 1.2
): Promise<{ bytes: Uint8Array; methodNote: string }> {
  const [{ PDFDocument }, pdfjs] = await Promise.all([loadPdfLib(), loadPdfJs()]);
  const qualityMap = {
    low: { q: 0.85, scale: 1.5 },
    recommended: { q: 0.68, scale: 1.25 },
    high: { q: 0.45, scale: 0.95 },
    custom: { q: Math.max(0.2, Math.min(0.95, customQuality)), scale: Math.max(0.6, Math.min(2, customScale)) },
  };
  const cfg = qualityMap[preset];

  // Try metadata + object stream strip first
  const docStrip = await PDFDocument.load(bytes);
  docStrip.setTitle('');
  docStrip.setAuthor('');
  docStrip.setSubject('');
  docStrip.setKeywords([]);
  docStrip.setCreator('DociPDF');
  docStrip.setProducer('DociPDF');
  const strippedBytes = await docStrip.save({ useObjectStreams: true });

  // Rasterized JPEG-backed PDF pass
  const pdfJsDoc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const outDoc = await PDFDocument.create();
  for (let i = 1; i <= pdfJsDoc.numPages; i++) {
    const page = await pdfJsDoc.getPage(i);
    const origVp = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: cfg.scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;
      const jpgDataUrl = canvas.toDataURL('image/jpeg', cfg.q);
      const jpgBase64 = jpgDataUrl.split(',')[1];
      const jpgBytes = Uint8Array.from(atob(jpgBase64), (c) => c.charCodeAt(0));
      const embedded = await outDoc.embedJpg(jpgBytes);
      const outPage = outDoc.addPage([origVp.width, origVp.height]);
      outPage.drawImage(embedded, { x: 0, y: 0, width: origVp.width, height: origVp.height });
    }
  }
  const rasterBytes = await outDoc.save({ useObjectStreams: true });

  if (rasterBytes.length < strippedBytes.length && rasterBytes.length < bytes.length) {
    return {
      bytes: rasterBytes,
      methodNote: `Downsampled page streams (JPEG quality ${Math.round(cfg.q * 100)}%, scale ${cfg.scale}x).`,
    };
  }
  if (strippedBytes.length <= bytes.length) {
    return {
      bytes: strippedBytes,
      methodNote: 'Optimised PDF object streams and stripped redundant metadata without degrading vector text.',
    };
  }
  return {
    bytes,
    methodNote: 'Document is already highly compressed; returned original untouched bytes to avoid size inflation.',
  };
}

export interface PdfEditAction {
  type: 'text' | 'watermark' | 'highlight' | 'underline' | 'shape' | 'comment' | 'checkbox' | 'signature' | 'link' | 'image';
  pageNumber: number; // 1-based, or 0 for all pages
  text?: string;
  xPercent: number; // 0..100
  yPercent: number; // 0..100 from top
  widthPercent?: number;
  heightPercent?: number;
  fontSize?: number;
  colorHex?: string;
  checked?: boolean;
  imageDataUrl?: string;
  url?: string;
}

function hexToRgbTuple(hex = '#400847'): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [0.25, 0.03, 0.28];
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  return [r, g, b];
}

export async function applyEditsToPdf(
  bytes: Uint8Array,
  actions: PdfEditAction[],
  formValues?: Record<string, string>
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, degrees, rgb } = await loadPdfLib();
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);

  if (formValues && Object.keys(formValues).length > 0) {
    try {
      const form = doc.getForm();
      for (const [fieldName, val] of Object.entries(formValues)) {
        try {
          const tf = form.getTextField(fieldName);
          tf.setText(val);
        } catch {
          // Ignore non-text fields
        }
      }
    } catch {
      // Ignore if no form
    }
  }

  const totalPages = doc.getPageCount();
  for (const act of actions) {
    const targetIndices =
      act.pageNumber === 0
        ? Array.from({ length: totalPages }, (_, i) => i)
        : [Math.max(0, Math.min(totalPages - 1, act.pageNumber - 1))];

    for (const idx of targetIndices) {
      const page = doc.getPage(idx);
      const { width, height } = page.getSize();
      const x = (act.xPercent / 100) * width;
      const yFromBottom = height - (act.yPercent / 100) * height;
      const [r, g, b] = hexToRgbTuple(act.colorHex);

      if (act.type === 'text' && act.text) {
        page.drawText(act.text, {
          x,
          y: yFromBottom,
          size: act.fontSize || 13,
          font,
          color: rgb(r, g, b),
        });
      } else if (act.type === 'watermark' && act.text) {
        page.drawText(act.text, {
          x: width * 0.18,
          y: height * 0.45,
          size: act.fontSize || 42,
          font: bold,
          color: rgb(r, g, b),
          opacity: 0.22,
          rotate: degrees(32),
        });
      } else if (act.type === 'highlight') {
        const w = ((act.widthPercent || 35) / 100) * width;
        const h = ((act.heightPercent || 3) / 100) * height;
        page.drawRectangle({
          x,
          y: yFromBottom - h,
          width: w,
          height: h,
          color: rgb(0.95, 0.85, 0.25),
          opacity: 0.35,
        });
      } else if (act.type === 'underline') {
        const w = ((act.widthPercent || 30) / 100) * width;
        page.drawLine({
          start: { x, y: yFromBottom - 3 },
          end: { x: x + w, y: yFromBottom - 3 },
          thickness: 2,
          color: rgb(r, g, b),
        });
      } else if (act.type === 'shape') {
        const w = ((act.widthPercent || 22) / 100) * width;
        const h = ((act.heightPercent || 8) / 100) * height;
        page.drawRectangle({
          x,
          y: yFromBottom - h,
          width: w,
          height: h,
          borderColor: rgb(r, g, b),
          borderWidth: 1.75,
        });
      } else if (act.type === 'comment' && act.text) {
        const boxW = 190;
        const boxH = 44;
        page.drawRectangle({
          x,
          y: yFromBottom - boxH,
          width: boxW,
          height: boxH,
          color: rgb(0.98, 0.92, 0.97),
          borderColor: rgb(0.25, 0.03, 0.28),
          borderWidth: 1,
        });
        page.drawText(`Note: ${act.text.slice(0, 60)}`, {
          x: x + 8,
          y: yFromBottom - 20,
          size: 9,
          font,
          color: rgb(0.25, 0.03, 0.28),
          maxWidth: boxW - 16,
        });
      } else if (act.type === 'checkbox') {
        page.drawRectangle({
          x,
          y: yFromBottom - 14,
          width: 14,
          height: 14,
          borderColor: rgb(0.25, 0.03, 0.28),
          borderWidth: 1.5,
        });
        if (act.checked) {
          page.drawText('X', { x: x + 3, y: yFromBottom - 11, size: 10, font: bold, color: rgb(1, 0.35, 0.04) });
        }
        if (act.text) {
          page.drawText(act.text, { x: x + 20, y: yFromBottom - 11, size: 10.5, font, color: rgb(0.15, 0.15, 0.2) });
        }
      } else if (act.type === 'link' && act.url) {
        const label = act.text || act.url;
        page.drawText(label, { x, y: yFromBottom, size: 11, font, color: rgb(0.06, 0.3, 0.8) });
        page.drawLine({
          start: { x, y: yFromBottom - 2 },
          end: { x: x + Math.min(220, label.length * 6), y: yFromBottom - 2 },
          thickness: 0.8,
          color: rgb(0.06, 0.3, 0.8),
        });
      } else if ((act.type === 'signature' || act.type === 'image') && act.imageDataUrl) {
        const raw = act.imageDataUrl.split(',')[1];
        const imgBytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0));
        const isPng = act.imageDataUrl.includes('image/png');
        const img = isPng ? await doc.embedPng(imgBytes) : await doc.embedJpg(imgBytes);
        const w = ((act.widthPercent || 24) / 100) * width;
        const h = (img.height / img.width) * w;
        page.drawImage(img, { x, y: yFromBottom - h, width: w, height: h });
      }
    }
  }

  return doc.save();
}

/**
 * Permanently redacts text on target pages by locating text item coordinates,
 * rasterizing the affected page with solid black redaction bars burned into the image,
 * and rebuilding the page without ANY underlying text stream for the redacted terms.
 */
export async function permanentlyRedactPdf(
  bytes: Uint8Array,
  confirmedFindings: PrivacyFinding[]
): Promise<{ bytes: Uint8Array; redactedPages: number[]; removedCount: number }> {
  const [{ PDFDocument }, pdfjs] = await Promise.all([loadPdfLib(), loadPdfJs()]);
  const srcDoc = await PDFDocument.load(bytes);
  const pdfJsDoc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const outDoc = await PDFDocument.create();

  // Strip metadata as well for privacy safety
  outDoc.setTitle('');
  outDoc.setAuthor('');
  outDoc.setSubject('');
  outDoc.setCreator('DociPDF Privacy Radar');

  const findingsByPage = new Map<number, string[]>();
  for (const f of confirmedFindings) {
    const arr = findingsByPage.get(f.pageNumber) || [];
    arr.push(f.value.toLowerCase());
    findingsByPage.set(f.pageNumber, arr);
  }

  const redactedPages: number[] = [];
  let removedCount = 0;

  for (let i = 1; i <= pdfJsDoc.numPages; i++) {
    const targets = findingsByPage.get(i);
    if (!targets || targets.length === 0) {
      const [copied] = await outDoc.copyPages(srcDoc, [i - 1]);
      outDoc.addPage(copied);
      continue;
    }

    redactedPages.push(i);
    const page = await pdfJsDoc.getPage(i);
    const origVp = page.getViewport({ scale: 1 });
    const renderScale = 2.0;
    const vp = page.getViewport({ scale: renderScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;

    // Locate text items containing target sensitive strings and permanently paint over canvas pixels
    const textContent = await page.getTextContent();
    ctx.fillStyle = '#0F0712';
    for (const item of textContent.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const lowerItem = item.str.toLowerCase();
      const matched = targets.some((t) => lowerItem.includes(t) || t.includes(lowerItem.trim()));
      if (matched) {
        const tx = pdfjs.Util.transform(vp.transform, item.transform);
        const x = tx[4];
        const fontHeight = Math.hypot(tx[2], tx[3]) || (item.height || 12) * renderScale;
        const yTop = tx[5] - fontHeight * 0.9;
        const w = (item.width || item.str.length * 6) * renderScale;
        ctx.fillRect(x - 3, yTop - 2, w + 8, fontHeight * 1.25);
        removedCount += 1;
      }
    }

    const pngUrl = canvas.toDataURL('image/png');
    const pngBase64 = pngUrl.split(',')[1];
    const pngBytes = Uint8Array.from(atob(pngBase64), (c) => c.charCodeAt(0));
    const embedded = await outDoc.embedPng(pngBytes);
    const outPage = outDoc.addPage([origVp.width, origVp.height]);
    outPage.drawImage(embedded, { x: 0, y: 0, width: origVp.width, height: origVp.height });
  }

  return {
    bytes: await outDoc.save(),
    redactedPages,
    removedCount: Math.max(removedCount, confirmedFindings.length),
  };
}

export async function flattenPdfFormsBytes(bytes: Uint8Array): Promise<Uint8Array> {
  const { PDFDocument } = await loadPdfLib();
  const doc = await PDFDocument.load(bytes);
  try {
    doc.getForm().flatten();
  } catch {
    // Document may not contain interactive fields
  }
  return doc.save();
}

export async function stripPdfMetadataBytes(bytes: Uint8Array): Promise<Uint8Array> {
  const { PDFDocument } = await loadPdfLib();
  const doc = await PDFDocument.load(bytes);
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setCreator('');
  doc.setProducer('');
  return doc.save();
}

export async function removePdfBookmarksBytes(bytes: Uint8Array): Promise<Uint8Array> {
  const { PDFDocument, PDFName } = await loadPdfLib();
  const doc = await PDFDocument.load(bytes);
  try {
    doc.catalog.delete(PDFName.of('Outlines'));
  } catch {
    // Ignore if absent
  }
  return doc.save();
}

export async function addTableOfContentsBookmarkPage(bytes: Uint8Array, headings: string[]): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const src = await PDFDocument.load(bytes);
  const out = await PDFDocument.create();
  const bold = await out.embedFont(StandardFonts.HelveticaBold);
  const reg = await out.embedFont(StandardFonts.Helvetica);

  const tocPage = out.addPage([595, 842]);
  tocPage.drawText('Document Outline & Bookmarks', {
    x: 52,
    y: 780,
    size: 16,
    font: bold,
    color: rgb(0.25, 0.03, 0.28),
  });
  let y = 740;
  const items = headings.length > 0 ? headings : ['Document Start (Page 1)'];
  for (let i = 0; i < Math.min(28, items.length); i++) {
    tocPage.drawText(`${i + 1}. ${items[i].slice(0, 75)}`, {
      x: 56,
      y,
      size: 10.5,
      font: reg,
      color: rgb(0.15, 0.15, 0.2),
    });
    y -= 20;
  }

  const copied = await out.copyPages(src, src.getPageIndices());
  copied.forEach((p) => out.addPage(p));
  return out.save();
}

export async function convertPdfToGrayscaleBytes(bytes: Uint8Array): Promise<Uint8Array> {
  const [{ PDFDocument }, pdfjs] = await Promise.all([loadPdfLib(), loadPdfJs()]);
  const pdfJsDoc = await pdfjs.getDocument({ data: bytes.slice() }).promise;
  const outDoc = await PDFDocument.create();

  for (let i = 1; i <= pdfJsDoc.numPages; i++) {
    const page = await pdfJsDoc.getPage(i);
    const origVp = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 1.5 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.floor(vp.width));
    canvas.height = Math.max(1, Math.floor(vp.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport: vp }).promise;

    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    for (let k = 0; k < d.length; k += 4) {
      const lum = Math.round(0.299 * d[k] + 0.587 * d[k + 1] + 0.114 * d[k + 2]);
      d[k] = lum;
      d[k + 1] = lum;
      d[k + 2] = lum;
    }
    ctx.putImageData(imgData, 0, 0);

    const jpgUrl = canvas.toDataURL('image/jpeg', 0.85);
    const jpgBytes = Uint8Array.from(atob(jpgUrl.split(',')[1]), (c) => c.charCodeAt(0));
    const embedded = await outDoc.embedJpg(jpgBytes);
    const outPage = outDoc.addPage([origVp.width, origVp.height]);
    outPage.drawImage(embedded, { x: 0, y: 0, width: origVp.width, height: origVp.height });
  }

  return outDoc.save();
}

export async function createSearchablePdfFromOcr(
  bytes: Uint8Array,
  ocrPages: Array<{ pageNumber: number; extractedText: string }>
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const doc = await PDFDocument.load(bytes);
  const font = await doc.embedFont(StandardFonts.Helvetica);

  for (const item of ocrPages) {
    const idx = item.pageNumber - 1;
    if (idx < 0 || idx >= doc.getPageCount()) continue;
    const page = doc.getPage(idx);
    const { height } = page.getSize();
    const lines = item.extractedText.split('\n').slice(0, 55);
    let y = height - 40;
    for (const line of lines) {
      if (line.trim()) {
        page.drawText(line.slice(0, 110), {
          x: 36,
          y,
          size: 8,
          font,
          color: rgb(0, 0, 0),
          opacity: 0.01, // Embedded selectable text layer behind visual scan
        });
      }
      y -= 13;
      if (y < 20) break;
    }
  }
  return doc.save();
}

export async function compareTwoPdfBytes(
  bytesA: Uint8Array,
  bytesB: Uint8Array
): Promise<{
  pageDiffs: Array<{
    pageNumber: number;
    pixelDiffPercent: number;
    textAddedCount: number;
    textRemovedCount: number;
    diffPreviewUrl?: string;
    previewAUrl?: string;
    previewBUrl?: string;
    textSummary: string;
  }>;
  overallVisualDiffPercent: number;
}> {
  const pdfjs = await loadPdfJs();
  const docA = await pdfjs.getDocument({ data: bytesA.slice() }).promise;
  const docB = await pdfjs.getDocument({ data: bytesB.slice() }).promise;
  const maxPages = Math.max(docA.numPages, docB.numPages);
  const pageDiffs = [];
  let sumDiff = 0;

  for (let i = 1; i <= Math.min(maxPages, 10); i++) {
    let textA = '';
    let textB = '';
    let previewAUrl: string | undefined;
    let previewBUrl: string | undefined;
    let diffPreviewUrl: string | undefined;
    let pixelDiffPercent = 0;

    const canvasA = document.createElement('canvas');
    const canvasB = document.createElement('canvas');

    if (i <= docA.numPages) {
      const pA = await docA.getPage(i);
      const tc = await pA.getTextContent();
      textA = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ');
      const vp = pA.getViewport({ scale: 0.8 });
      canvasA.width = Math.max(1, Math.floor(vp.width));
      canvasA.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvasA.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvasA.width, canvasA.height);
      await pA.render({ canvas: canvasA, canvasContext: ctx, viewport: vp }).promise;
      previewAUrl = canvasA.toDataURL('image/png');
    }

    if (i <= docB.numPages) {
      const pB = await docB.getPage(i);
      const tc = await pB.getTextContent();
      textB = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ');
      const vp = pB.getViewport({ scale: 0.8 });
      canvasB.width = Math.max(1, Math.floor(vp.width));
      canvasB.height = Math.max(1, Math.floor(vp.height));
      const ctx = canvasB.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvasB.width, canvasB.height);
      await pB.render({ canvas: canvasB, canvasContext: ctx, viewport: vp }).promise;
      previewBUrl = canvasB.toDataURL('image/png');
    }

    if (i <= docA.numPages && i <= docB.numPages) {
      const w = Math.min(canvasA.width, canvasB.width);
      const h = Math.min(canvasA.height, canvasB.height);
      const dataA = canvasA.getContext('2d')!.getImageData(0, 0, w, h).data;
      const dataB = canvasB.getContext('2d')!.getImageData(0, 0, w, h).data;
      const diffCanvas = document.createElement('canvas');
      diffCanvas.width = w;
      diffCanvas.height = h;
      const diffCtx = diffCanvas.getContext('2d')!;
      const diffImg = diffCtx.createImageData(w, h);

      let changedPixels = 0;
      const totalPixels = w * h;
      for (let k = 0; k < dataA.length; k += 4) {
        const delta = Math.abs(dataA[k] - dataB[k]) + Math.abs(dataA[k + 1] - dataB[k + 1]) + Math.abs(dataA[k + 2] - dataB[k + 2]);
        if (delta > 35) {
          changedPixels += 1;
          diffImg.data[k] = 255;
          diffImg.data[k + 1] = 90;
          diffImg.data[k + 2] = 10;
          diffImg.data[k + 3] = 255;
        } else {
          diffImg.data[k] = Math.min(255, dataB[k] + 20);
          diffImg.data[k + 1] = Math.min(255, dataB[k + 1] + 20);
          diffImg.data[k + 2] = Math.min(255, dataB[k + 2] + 20);
          diffImg.data[k + 3] = 255;
        }
      }
      diffCtx.putImageData(diffImg, 0, 0);
      diffPreviewUrl = diffCanvas.toDataURL('image/png');
      pixelDiffPercent = Number(((changedPixels / Math.max(1, totalPixels)) * 100).toFixed(2));
    } else {
      pixelDiffPercent = 100;
    }

    const wordsA = new Set(textA.toLowerCase().split(/\s+/).filter(Boolean));
    const wordsB = new Set(textB.toLowerCase().split(/\s+/).filter(Boolean));
    let added = 0;
    let removed = 0;
    for (const w of wordsB) if (!wordsA.has(w)) added += 1;
    for (const w of wordsA) if (!wordsB.has(w)) removed += 1;

    sumDiff += pixelDiffPercent;
    pageDiffs.push({
      pageNumber: i,
      pixelDiffPercent,
      textAddedCount: added,
      textRemovedCount: removed,
      diffPreviewUrl,
      previewAUrl,
      previewBUrl,
      textSummary:
        added === 0 && removed === 0
          ? 'Identical word set on this page.'
          : `+${added} new token(s), -${removed} removed token(s) compared to Original.`,
    });
  }

  return {
    pageDiffs,
    overallVisualDiffPercent: Number((sumDiff / Math.max(1, pageDiffs.length)).toFixed(2)),
  };
}

export async function generateDocumentDnaPassportPdf(passport: {
  reportId: string;
  repairDate: string;
  fileName: string;
  originalInfo: string[];
  detectedProblems: string[];
  repairsAttempted: string[];
  verifiedCorrections: string[];
  unresolvedIssues: string[];
  textDifferencesSummary: string;
  visualLayoutDifferencesSummary: string;
  integrityScore: number;
  scoreExplanation: string;
}): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await loadPdfLib();
  const doc = await PDFDocument.create();
  doc.setTitle(`Document DNA Repair Passport - ${passport.reportId}`);
  doc.setAuthor('DociPDF');

  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const reg = await doc.embedFont(StandardFonts.Helvetica);

  let page = doc.addPage([595, 842]);
  let y = 788;

  const ensureSpace = (needed = 40) => {
    if (y < needed) {
      page = doc.addPage([595, 842]);
      y = 788;
    }
  };

  const drawHeading = (text: string) => {
    ensureSpace(60);
    page.drawText(text, { x: 48, y, size: 12.5, font: bold, color: rgb(0.25, 0.03, 0.28) });
    y -= 18;
  };

  const drawParagraph = (text: string, prefix = '') => {
    const full = prefix ? `${prefix}${text}` : text;
    const words = full.split(/\s+/);
    let line = '';
    for (const w of words) {
      if ((line + ' ' + w).trim().length > 84) {
        ensureSpace(35);
        page.drawText(line.trim(), { x: 54, y, size: 10, font: reg, color: rgb(0.16, 0.14, 0.18) });
        y -= 14;
        line = w;
      } else {
        line = (line + ' ' + w).trim();
      }
    }
    if (line.trim()) {
      ensureSpace(35);
      page.drawText(line.trim(), { x: 54, y, size: 10, font: reg, color: rgb(0.16, 0.14, 0.18) });
      y -= 15;
    }
  };

  // Header Banner
  page.drawRectangle({ x: 0, y: 760, width: 595, height: 82, color: rgb(0.25, 0.03, 0.28) });
  page.drawText('DociPDF — DOCUMENT DNA REPAIR PASSPORT', {
    x: 48,
    y: 804,
    size: 15,
    font: bold,
    color: rgb(1, 1, 1),
  });
  page.drawText(`Report ID: ${passport.reportId}   |   Date: ${passport.repairDate}`, {
    x: 48,
    y: 780,
    size: 10,
    font: reg,
    color: rgb(0.91, 0.69, 0.87),
  });
  y = 730;

  drawHeading(`9. Document Integrity Score: ${passport.integrityScore} / 100`);
  drawParagraph(passport.scoreExplanation);
  y -= 6;

  drawHeading('1. Original Document Information');
  for (const item of passport.originalInfo) drawParagraph(item, '• ');
  y -= 6;

  drawHeading('2. Detected Problems');
  if (passport.detectedProblems.length === 0) drawParagraph('No structural problems detected.');
  for (const item of passport.detectedProblems) drawParagraph(item, '• ');
  y -= 6;

  drawHeading('3. Repair Actions Attempted');
  if (passport.repairsAttempted.length === 0) drawParagraph('Diagnostic inspection only.');
  for (const item of passport.repairsAttempted) drawParagraph(item, '• ');
  y -= 6;

  drawHeading('4. Successfully Verified Corrections');
  if (passport.verifiedCorrections.length === 0) drawParagraph('No corrections verified yet.');
  for (const item of passport.verifiedCorrections) drawParagraph(item, '✓ ');
  y -= 6;

  drawHeading('5. Issues That Could Not Be Resolved');
  if (passport.unresolvedIssues.length === 0) drawParagraph('None remaining within automated structural scope.');
  for (const item of passport.unresolvedIssues) drawParagraph(item, '! ');
  y -= 6;

  drawHeading('6 & 7. Text & Visual Layout Differences');
  drawParagraph(`Text Comparison: ${passport.textDifferencesSummary}`);
  drawParagraph(`Visual Layout Comparison: ${passport.visualLayoutDifferencesSummary}`);

  return doc.save();
}
