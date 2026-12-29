import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { BookmarkCheck, Loader2, Trash2 } from 'lucide-react';
import { collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import { FileDropZone } from '../components/FileDropZone';
import { EntitlementNotice } from '../components/EntitlementNotice';
import { ExclusiveAccessBar } from '../components/ExclusiveAccessBar';
import { useExclusiveAccess } from '../hooks/useExclusiveAccess';
import { LayoutGridMotion, StaggerItem, StaggerList } from '../components/PageMotion';
import { inspectPdfBytes, readFileAsBytes } from '../utils/pdfEngine';
import type { LayoutMemoryProfile } from '../types';

export const LayoutMemoryPage: React.FC = () => {
  const { user, recordProcessingJob, notify } = useApp();
  const exclusive = useExclusiveAccess('layout-memory');
  const [savedLayouts, setSavedLayouts] = useState<LayoutMemoryProfile[]>([]);
  const [sessionLayouts, setSessionLayouts] = useState<LayoutMemoryProfile[]>([]);
  const [selectedLayout, setSelectedLayout] = useState<LayoutMemoryProfile | null>(null);
  const [layoutName, setLayoutName] = useState('Approved Corporate Template');
  const [busy, setBusy] = useState(false);
  const [diffReport, setDiffReport] = useState<string[]>([]);

  useEffect(() => {
    if (!user) {
      setSavedLayouts([]);
      return;
    }
    const q = query(
      collection(db, 'layout_memories'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => d.data() as LayoutMemoryProfile);
        setSavedLayouts(list);
        if (list.length > 0 && !selectedLayout) setSelectedLayout(list[0]);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'layout_memories')
    );
    return () => unsub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const allLayouts = user ? savedLayouts : sessionLayouts;

  const saveReferenceLayout = async (file: File) => {
    // Saving a reference is free setup — it produces no analysis. The paid
    // operation is the comparison below, which consumes a purchased use.
    setBusy(true);
    try {
      const bytes = await readFileAsBytes(file);
      const insp = await inspectPdfBytes(bytes, file.name, { renderPreviews: false });
      const id = `lm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const profile: LayoutMemoryProfile = {
        id,
        userId: user?.uid || 'guest',
        name: layoutName.trim() || file.name,
        fileName: file.name,
        pageCount: insp.pageCount,
        pageDimensions: insp.dimensionsSummary,
        fonts: insp.fonts.slice(0, 20),
        headings: insp.headings.slice(0, 30),
        tableCount: insp.tableHintsCount,
        marginsSummary: `Primary page ${insp.pages[0]?.widthPt || 595}x${insp.pages[0]?.heightPt || 842}pt (${insp.pages[0]?.orientation || 'Portrait'})`,
      };

      if (user) {
        await setDoc(doc(db, 'layout_memories', id), {
          ...profile,
          createdAt: serverTimestamp(),
        });
      } else {
        setSessionLayouts((prev) => [profile, ...prev]);
      }
      setSelectedLayout(profile);
      notify(`Saved "${profile.name}" to Layout Memory.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed saving layout.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const compareAgainstReference = async (file: File) => {
    if (!exclusive.isAdmin && !exclusive.allowed) {
      notify(
        exclusive.message ||
          'Layout Memory is an Exclusive Intelligence tool. Each use is purchased separately.',
        'error'
      );
      return;
    }
    if (!selectedLayout) {
      notify('Select or save a reference layout first.', 'error');
      return;
    }
    setBusy(true);
    try {
      const bytes = await readFileAsBytes(file);
      const insp = await inspectPdfBytes(bytes, file.name, { renderPreviews: false });
      const diffs: string[] = [];

      if (insp.pageCount !== selectedLayout.pageCount) {
        diffs.push(`Page count changed: Reference had ${selectedLayout.pageCount} page(s), new version has ${insp.pageCount}.`);
      } else {
        diffs.push(`Page count matches reference (${insp.pageCount} page(s)).`);
      }

      if (insp.dimensionsSummary !== selectedLayout.pageDimensions) {
        diffs.push(`Dimensions & orientation differ: Reference (${selectedLayout.pageDimensions}) vs New (${insp.dimensionsSummary}).`);
      } else {
        diffs.push('Page dimensions and margins baseline match reference.');
      }

      const missingFonts = selectedLayout.fonts.filter((f) => !insp.fonts.includes(f));
      const newFonts = insp.fonts.filter((f) => !selectedLayout.fonts.includes(f));
      if (missingFonts.length > 0) diffs.push(`Missing reference font(s): ${missingFonts.join(', ')}.`);
      if (newFonts.length > 0) diffs.push(`Newly introduced font(s): ${newFonts.join(', ')}.`);
      if (missingFonts.length === 0 && newFonts.length === 0) diffs.push('Font families match reference.');

      const missingHeadings = selectedLayout.headings.filter((h) => !insp.headings.includes(h));
      if (missingHeadings.length > 0) {
        diffs.push(`Missing section heading(s) from reference: ${missingHeadings.slice(0, 6).join(' | ')}.`);
      } else {
        diffs.push('All primary reference headings found.');
      }

      if (Math.abs(insp.tableHintsCount - selectedLayout.tableCount) > 2) {
        diffs.push(`Table row density changed: Reference ~${selectedLayout.tableCount} rows vs New ~${insp.tableHintsCount} rows.`);
      }

      if (insp.unusualDimensionPages.length > 0) {
        diffs.push(`Layout inconsistency: Page(s) ${insp.unusualDimensionPages.join(', ')} deviate in size.`);
      }

      // Charge the purchased use BEFORE revealing the comparison — one compare
      // = one deduction, and a failed charge never grants access (spec §E).
      await recordProcessingJob({
        toolId: 'layout-memory',
        toolName: 'Layout Memory Comparison',
        fileName: file.name,
        originalSize: bytes.length,
        outputSize: bytes.length,
        summary: `${diffs.length} layout difference line(s) against "${selectedLayout.name}".`,
        inputPages: insp.pageCount,
      });
      setDiffReport(diffs);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Comparison failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <section className="bg-[#E7B0DE] border-b border-[#400847]/15">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#400847] mb-2">
              <BookmarkCheck className="w-4 h-4 text-[#FF5A0A]" />
              <span>Reference Layout Verification</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-[#400847]">
              Layout Memory
            </h1>
            <p className="mt-2 text-[#400847]/90 font-medium">
              Save an approved PDF layout as a reference benchmark, then upload newer revisions to check margins, fonts, headings, missing sections, tables, and layout consistency.
            </p>
          </div>
          <LayoutGridMotion />
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <EntitlementNotice />

        <ExclusiveAccessBar toolId="layout-memory" productName="Layout Memory" />

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl bg-white border border-[#400847]/15 p-6 space-y-4"
          >
            <h2 className="text-lg font-display font-bold text-[#400847]">1. Save Approved Reference Layout</h2>
            <input
              type="text"
              value={layoutName}
              onChange={(e) => setLayoutName(e.target.value)}
              placeholder="Reference Layout Name"
              className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2 text-sm"
            />
            <FileDropZone
              label="Upload approved reference PDF"
              onFilesSelected={(fs) => saveReferenceLayout(fs[0])}
            />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className="rounded-2xl bg-white border border-[#400847]/15 p-6 space-y-4"
          >
            <h2 className="text-lg font-display font-bold text-[#400847]">2. Compare Newer PDF Version</h2>
            <p className="text-xs text-[#5D4B61]">
              Active Reference: <strong className="text-[#400847]">{selectedLayout ? selectedLayout.name : 'None selected'}</strong>
            </p>
            <FileDropZone
              label="Upload newer version PDF to compare"
              onFilesSelected={(fs) => compareAgainstReference(fs[0])}
            />
          </motion.div>
        </div>

        {busy && (
          <div className="flex items-center gap-2 text-sm text-[#400847]">
            <Loader2 className="w-4 h-4 animate-spin text-[#FF5A0A]" />
            <span>Analyzing layout signature...</span>
          </div>
        )}

        {diffReport.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="rounded-2xl bg-[#E7B0DE]/30 border border-[#400847]/15 p-6 space-y-3"
          >
            <h2 className="text-lg font-display font-bold text-[#400847]">Layout Memory Comparison Results</h2>
            <StaggerList className="space-y-2 text-sm text-[#400847]">
              {diffReport.map((line, i) => (
                <StaggerItem key={i} className="bg-white/90 rounded-xl px-4 py-2.5 border border-[#400847]/10">
                  {line}
                </StaggerItem>
              ))}
            </StaggerList>
          </motion.div>
        )}

        <div className="rounded-2xl bg-white border border-[#400847]/10 p-6 space-y-4">
          <h2 className="text-lg font-display font-bold text-[#400847]">Saved Layouts ({allLayouts.length})</h2>
          {allLayouts.length === 0 ? (
            <p className="text-sm text-[#5D4B61]">No layouts saved yet. Upload an approved PDF on the left to store its signature.</p>
          ) : (
            <StaggerList className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {allLayouts.map((lm) => (
                <StaggerItem key={lm.id}>
                  <div
                    onClick={() => setSelectedLayout(lm)}
                    className={`rounded-xl border p-4 cursor-pointer transition-colors ${
                      selectedLayout?.id === lm.id ? 'border-[#FF5A0A] bg-[#FAF8FB]' : 'border-[#400847]/10'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-display font-bold text-[#400847]">{lm.name}</p>
                        <p className="text-xs text-[#5D4B61] mt-0.5">{lm.fileName} · {lm.pageCount} pages</p>
                      </div>
                      {user && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteDoc(doc(db, 'layout_memories', lm.id));
                          }}
                          className="p-1.5 text-[#5D4B61] hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                    <p className="mt-2 text-xs text-[#5D4B61]">Fonts: {lm.fonts.join(', ') || 'None'}</p>
                  </div>
                </StaggerItem>
              ))}
            </StaggerList>
          )}
        </div>
      </div>
    </div>
  );
};
