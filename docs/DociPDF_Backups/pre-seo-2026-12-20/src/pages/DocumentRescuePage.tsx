import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { collection, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { Download, Loader2, Wrench } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { FileDropZone } from '../components/FileDropZone';
import { RescueAlignMotion, StaggerItem, StaggerList } from '../components/PageMotion';
import { useApp } from '../context/AppContext';
import { ADDON_MAP, formatInrNumber } from '../data/pricingCatalog';
import { aiFetch } from '../utils/aiApi';
import {
  convertTextOrHtmlToPdf,
  inspectPdfBytes,
  organizePdfBytes,
  readFileAsBytes,
  triggerDownload,
} from '../utils/pdfEngine';
import { isPermissionDenied, toUserFacingError } from '../utils/userFacingError';

export const DocumentRescuePage: React.FC = () => {
  const {
    navigate,
    recordProcessingJob,
    notify,
    t,
    user,
    signInWithGoogle,
    currency,
    formatInrPrice,
    pricingOverrides,
  } = useApp();
  // Admin-configurable Document Rescue price (falls back to the catalog).
  const rescuePriceInr =
    Number(pricingOverrides?.addonPrices?.document_rescue ?? ADDON_MAP.document_rescue.priceInr) ||
    ADDON_MAP.document_rescue.priceInr;

  // Separate-purchase service (spec: repair services must not be included in
  // subscriptions or paid from credits). Tri-state so we never flash the buy
  // screen while the customer's confirmed payment is still loading.
  const [hasAccess, setHasAccess] = useState<boolean | null>(null);
  const [purchasing, setPurchasing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rescuedPdf, setRescuedPdf] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState('');
  const [rescueTitle, setRescueTitle] = useState('');
  const [sections, setSections] = useState<Array<{ heading: string; body: string }>>([]);
  const [notes, setNotes] = useState<string[]>([]);

  useEffect(() => {
    if (!user) {
      setHasAccess(null);
      return;
    }
    let cancelled = false;
    setHasAccess(null);
    // Only the userId where-clause is used on purpose: adding itemType/status
    // clauses would require a composite Firestore index that does not exist.
    const q = query(collection(db, 'payments'), where('userId', '==', user.uid));
    getDocs(q)
      .then((snap) => {
        if (cancelled) return;
        const confirmed = snap.docs.some((d) => {
          const data = d.data();
          return data.itemType === 'document_rescue' && data.status === 'Confirmed';
        });
        setHasAccess(confirmed);
      })
      .catch((err) => {
        if (cancelled) return;
        handleFirestoreError(err, OperationType.LIST, 'payments');
        setHasAccess(false);
      });
    return () => {
      cancelled = true;
    };
  }, [user]);

  const handleBuy = async () => {
    if (!user) {
      await signInWithGoogle();
      return;
    }
    setPurchasing(true);
    try {
      const idToken = await user.getIdToken();
      const createResp = await fetch('/api/payments/create-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          itemType: 'document_rescue',
          currency,
          expectedAmountInr: rescuePriceInr,
        }),
      });
      const created = await createResp.json();
      if (!createResp.ok) {
        throw new Error(created.error || 'Checkout verification initialization failed.');
      }

      const verifyResp = await fetch('/api/payments/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          checkoutId: created.checkoutId,
          checkoutToken: created.checkoutToken,
          expectedAmountInr: rescuePriceInr,
        }),
      });
      const receipt = await verifyResp.json();
      if (!verifyResp.ok || !receipt.verified) {
        if (receipt.paymentId) {
          await setDoc(doc(db, 'payments', String(receipt.paymentId)), {
            id: String(receipt.paymentId),
            userId: user.uid,
            itemType: 'document_rescue',
            itemName: ADDON_MAP.document_rescue.itemName,
            amountUsd: Number(receipt.amountUsd ?? created.amountUsd ?? 0),
            amountInr: rescuePriceInr,
            creditsGranted: 0,
            validityLabel: 'One-time INR payment',
            verificationSignature: '',
            checkoutId: String(created.checkoutId || '').slice(0, 128),
            failureReason: String(receipt.error || 'Document Rescue payment failed.').slice(0, 280),
            currency: String(receipt.currency || currency).slice(0, 3),
            displayAmount: String(receipt.displayAmount || formatInrNumber(rescuePriceInr)).slice(0, 40),
            status: 'Failed',
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
        throw new Error(receipt.error || 'Payment verification failed.');
      }

      const payId = receipt.paymentId;
      await setDoc(doc(db, 'payments', payId), {
        id: payId,
        userId: user.uid,
        itemType: 'document_rescue',
        itemName: receipt.itemName || ADDON_MAP.document_rescue.itemName,
        amountUsd: receipt.amountUsd,
        amountInr: receipt.amountInr,
        creditsGranted: 0,
        validityLabel: String(receipt.validityLabel || 'One-time INR payment').slice(0, 120),
        verificationSignature: receipt.verificationSignature,
        checkoutId: String(receipt.checkoutId || created.checkoutId || '').slice(0, 128),
        currency: receipt.currency,
        displayAmount: String(receipt.displayAmount).slice(0, 40),
        status: 'Confirmed',
        createdAt: serverTimestamp(),
      });
      setHasAccess(true);
      notify('Document Rescue unlocked.', 'success');
    } catch (err) {
      if (isPermissionDenied(err)) {
        handleFirestoreError(err, OperationType.WRITE, 'payments');
      } else {
        notify(toUserFacingError(err, 'Unable to complete Document Rescue purchase.'), 'error');
      }
    } finally {
      setPurchasing(false);
    }
  };

  const handleRescue = async (file: File) => {
    if (hasAccess !== true) {
      notify('Document Rescue must be purchased before use.', 'error');
      return;
    }
    setBusy(true);
    setError('');
    setRescuedPdf(null);
    setSections([]);
    setNotes([]);
    setFileName(file.name);

    try {
      const bytes = await readFileAsBytes(file);
      const insp = await inspectPdfBytes(bytes, file.name, { renderPreviews: false });
      const combinedText = insp.pages.map((p) => p.text).join('\n\n');

      // Structural PDF rebuild
      const rebuilt = await organizePdfBytes(bytes, { normalizeSize: true });
      setRescuedPdf(rebuilt);

      // AI text/table rescue if selectable text exists
      if (combinedText.trim().length > 20) {
        try {
          const data = await aiFetch<{
            reconstructedTitle?: string;
            cleanedSections?: Array<{ heading: string; body: string }>;
            unresolvedNotes?: string[];
          }>(
            '/api/ai/document-rescue',
            {
              text: combinedText,
              goal: 'Fix broken line wraps, restore headings and table alignment, preserve every fact.',
            },
            user,
            { signInHint: 'Sign in to run AI text cleanup; structural rebuild still works.' }
          );
          setRescueTitle(data.reconstructedTitle || file.name);
          setSections(data.cleanedSections || []);
          setNotes(data.unresolvedNotes || []);
        } catch (aiErr) {
          setNotes([
            toUserFacingError(
              aiErr,
              'Structural PDF rebuild completed; AI text cleanup skipped.'
            ),
          ]);
        }
      } else {
        setNotes(['Document appears image-based. Use OCR Scanned PDF for text extraction.']);
      }

      await recordProcessingJob({
        toolId: 'document-rescue',
        toolName: 'Document Rescue',
        fileName: file.name,
        originalSize: bytes.length,
        outputSize: rebuilt.length,
        summary: `Rebuilt PDF structure (${insp.pageCount} pages).`,
        // The customer already paid for Document Rescue as a separate service —
        // never deduct credits/pages on top of the purchase.
        skipCharge: true,
      });
      notify('Document Rescue finished.', 'success');
    } catch (err) {
      setError(toUserFacingError(err, 'Document Rescue could not parse this file.'));
    } finally {
      setBusy(false);
    }
  };

  const downloadCleanReconstructedPdf = async () => {
    const content = sections.map((s) => `${s.heading}\n\n${s.body}`).join('\n\n---\n\n');
    const pdf = await convertTextOrHtmlToPdf(content, false, rescueTitle || fileName);
    triggerDownload(pdf, `rescued_clean_${fileName}`);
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
            <Wrench className="h-3.5 w-3.5 text-[#FF5A0A]" aria-hidden="true" />
            Recovery &amp; Formatting Rescue
          </span>
          <h1 className="mt-3 text-3xl sm:text-4xl font-display font-extrabold leading-[1.1] tracking-tight text-[#400847]">
            Document Rescue
          </h1>
          <p className="mt-2.5 max-w-3xl text-sm font-medium leading-relaxed text-[#400847]/80 sm:text-base">
            Recover damaged PDF cross-references, normalize broken dimensions, and reconstruct scrambled paragraphs and tables.
          </p>
          <div className="mt-5">
            <RescueAlignMotion active={busy} />
          </div>
        </div>
      </section>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        {!user && (
          <div className="rounded-2xl bg-white border border-[#400847]/15 p-6 space-y-3">
            <h2 className="font-display font-bold text-lg text-[#400847]">Sign in to continue</h2>
            <p className="text-sm text-[#5D4B61]">
              Document Rescue is a separately purchased service. Sign in with Google to check your purchase or buy access.
            </p>
            <button
              type="button"
              onClick={signInWithGoogle}
              className="px-5 py-2.5 rounded-xl bg-[#400847] text-white text-sm font-semibold cursor-pointer"
            >
              {t('common.signInGoogle')}
            </button>
          </div>
        )}

        {user && hasAccess === null && (
          <div className="rounded-2xl bg-white border border-[#400847]/15 p-6 flex items-center gap-3 text-sm text-[#400847]">
            <Loader2 className="w-5 h-5 animate-spin text-[#FF5A0A]" />
            <span>Checking your Document Rescue access...</span>
          </div>
        )}

        {user && hasAccess === false && (
          <div className="rounded-2xl bg-white border border-[#400847]/15 p-6 space-y-4">
            <div>
              <h2 className="font-display font-bold text-lg text-[#400847]">Purchase Document Rescue</h2>
              <p className="mt-1 text-sm text-[#5D4B61]">
                Document Rescue is available for separate purchase only and is not included in subscriptions or credit balances.
              </p>
            </div>
            <p className="text-sm text-[#400847]">
              Service Price:{' '}
              <strong>
                {formatInrPrice(rescuePriceInr)} ({currency})
              </strong>{' '}
              · One-time manual INR payment
              {currency !== 'INR' ? ` (Settlement ${formatInrNumber(rescuePriceInr)} INR)` : ''}
            </p>
            <button
              type="button"
              onClick={handleBuy}
              disabled={purchasing}
              className="px-6 py-3 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
            >
              {purchasing
                ? t('common.processing')
                : `Buy Document Rescue — ${formatInrNumber(rescuePriceInr)}`}
            </button>
          </div>
        )}

        {user && hasAccess === true && (
          <>
            <FileDropZone
              label="Upload a damaged or poorly formatted PDF for Rescue"
              onFilesSelected={(fs) => handleRescue(fs[0])}
            />

            {busy && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl bg-white border border-[#400847]/15 p-6 flex items-center gap-3 text-sm text-[#400847]"
              >
                <Loader2 className="w-5 h-5 animate-spin text-[#FF5A0A]" />
                <span>Recovering PDF structure and reconstructing clean sections...</span>
              </motion.div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 space-y-2">
                <p>{error}</p>
                <button
                  type="button"
                  onClick={() => navigate('human-review')}
                  className="text-xs font-semibold text-[#400847] underline cursor-pointer"
                >
                  Need a specialist? Escalate to Human Document Review
                </button>
              </div>
            )}

            {(rescuedPdf || sections.length > 0) && (
              <motion.div
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl bg-white border border-[#400847]/15 p-6 space-y-6"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <h2 className="text-xl font-display font-bold text-[#400847]">Rescue Output</h2>
                  <div className="flex flex-wrap gap-3">
                    {rescuedPdf && (
                      <button
                        type="button"
                        onClick={() => triggerDownload(rescuedPdf, `rescued_structure_${fileName}`)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#400847] text-white text-sm font-semibold cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>Download Rebuilt PDF</span>
                      </button>
                    )}
                    {sections.length > 0 && (
                      <button
                        type="button"
                        onClick={downloadCleanReconstructedPdf}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white text-sm font-semibold cursor-pointer"
                      >
                        <Download className="w-4 h-4" />
                        <span>Download Clean Text PDF</span>
                      </button>
                    )}
                  </div>
                </div>

                {notes.length > 0 && (
                  <div className="rounded-xl bg-[#FAF8FB] p-4 text-xs text-[#5D4B61] space-y-1">
                    {notes.map((n, i) => <p key={i}>• {n}</p>)}
                  </div>
                )}

                {sections.length > 0 && (
                  <StaggerList className="space-y-4">
                    {sections.map((s, i) => (
                      <StaggerItem key={i} className="rounded-xl bg-[#FAF8FB] border border-[#400847]/10 p-4">
                        <h3 className="font-display font-bold text-[#400847]">{s.heading}</h3>
                        <p className="mt-1.5 text-sm text-[#5D4B61] whitespace-pre-wrap leading-relaxed">{s.body}</p>
                      </StaggerItem>
                    ))}
                  </StaggerList>
                )}
              </motion.div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
