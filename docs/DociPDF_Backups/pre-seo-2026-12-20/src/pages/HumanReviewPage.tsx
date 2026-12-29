import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, UserCheck } from 'lucide-react';
import { collection, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, where, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import { FileDropZone } from '../components/FileDropZone';
import { HumanReviewMotion, StaggerItem, StaggerList } from '../components/PageMotion';
import { UnifiedSelect, toOptions } from '../components/UnifiedSelect';
import { ADDON_MAP, formatInrNumber } from '../data/pricingCatalog';
import { isPermissionDenied, toUserFacingError } from '../utils/userFacingError';
import type { CurrencyCode, HumanReviewOrder } from '../types';

export const HumanReviewPage: React.FC = () => {
  const { user, signInWithGoogle, currency, setCurrency, exchangeState, formatInrPrice, t, notify, pricingOverrides } = useApp();
  // Admin-configurable Human Document Review price (falls back to the catalog).
  const humanReviewPriceInr =
    Number(pricingOverrides?.addonPrices?.human_review ?? ADDON_MAP.human_review.priceInr) ||
    ADDON_MAP.human_review.priceInr;
  const [fileName, setFileName] = useState('');
  const [instructions, setInstructions] = useState('');
  const [confirmedPay, setConfirmedPay] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [orders, setOrders] = useState<HumanReviewOrder[]>([]);

  useEffect(() => {
    if (!user) {
      setOrders([]);
      return;
    }
    const q = query(
      collection(db, 'human_review_orders'),
      where('userId', '==', user.uid),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => setOrders(snap.docs.map((d) => d.data() as HumanReviewOrder)),
      (err) => handleFirestoreError(err, OperationType.LIST, 'human_review_orders')
    );
    return () => unsub();
  }, [user]);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await signInWithGoogle();
      return;
    }
    if (!fileName || !confirmedPay) {
      notify('Please select a PDF file and confirm the displayed service price.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const idToken = await user.getIdToken();
      const createResp = await fetch('/api/payments/create-checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          itemType: 'human_review',
          currency,
          expectedAmountInr: humanReviewPriceInr,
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
          expectedAmountInr: humanReviewPriceInr,
        }),
      });
      const receipt = await verifyResp.json();
      if (!verifyResp.ok || !receipt.verified) {
        if (receipt.paymentId) {
          await setDoc(doc(db, 'payments', String(receipt.paymentId)), {
            id: String(receipt.paymentId),
            userId: user.uid,
            itemType: 'human_review',
            itemName: ADDON_MAP.human_review.itemName,
            amountUsd: Number(receipt.amountUsd ?? created.amountUsd ?? 2.35),
            amountInr: humanReviewPriceInr,
            creditsGranted: 0,
            validityLabel: 'One-time INR payment',
            verificationSignature: '',
            checkoutId: String(created.checkoutId || '').slice(0, 128),
            failureReason: String(receipt.error || 'Human review payment failed.').slice(0, 280),
            currency: String(receipt.currency || currency).slice(0, 3),
            displayAmount: String(receipt.displayAmount || formatInrNumber(humanReviewPriceInr)).slice(0, 40),
            status: 'Failed',
            createdAt: serverTimestamp(),
          }).catch(() => {});
        }
        throw new Error(receipt.error || 'Payment verification failed.');
      }

      const orderId = `HRV-${Date.now().toString(36).toUpperCase()}`;
      const payId = receipt.paymentId;
      const batch = writeBatch(db);

      batch.set(doc(db, 'payments', payId), {
        id: payId,
        userId: user.uid,
        itemType: 'human_review',
        itemName: receipt.itemName,
        amountUsd: receipt.amountUsd,
        amountInr: receipt.amountInr,
        creditsGranted: 0,
        validityLabel: String(receipt.validityLabel).slice(0, 120),
        verificationSignature: receipt.verificationSignature,
        checkoutId: String(receipt.checkoutId || created.checkoutId || '').slice(0, 128),
        currency: receipt.currency,
        displayAmount: String(receipt.displayAmount).slice(0, 40),
        status: 'Confirmed',
        createdAt: serverTimestamp(),
      });

      batch.set(doc(db, 'human_review_orders', orderId), {
        orderId,
        userId: user.uid,
        customerName: user.displayName || 'DociPDF Customer',
        customerEmail: user.email || '',
        fileName: fileName.slice(0, 255),
        instructions: instructions.trim().slice(0, 3000),
        priceInr: receipt.amountInr,
        priceUsd: receipt.amountUsd,
        currency: receipt.currency,
        displayAmount: String(receipt.displayAmount).slice(0, 40),
        paymentStatus: 'Confirmed',
        reviewStatus: 'Submitted',
        adminNotes: '',
        completedSummary: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      await batch.commit();
      setFileName('');
      setInstructions('');
      setConfirmedPay(false);
      notify(`Human Review Order ${orderId} submitted.`, 'success');
    } catch (err) {
      if (isPermissionDenied(err)) {
        handleFirestoreError(err, OperationType.WRITE, 'human_review_orders');
      } else {
        notify(toUserFacingError(err, 'Unable to submit Human Review order.'), 'error');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <section className="bg-[#E7B0DE] border-b border-[#400847]/15">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-[#400847] mb-2">
              <UserCheck className="w-4 h-4 text-[#FF5A0A]" />
              <span>Specialist Verification</span>
            </div>
            <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-[#400847]">
              {t('footer.humanReview')}
            </h1>
            <p className="mt-2 text-[#400847]/90 font-medium">
              Submit complex formatting, legal layout, or critical PDF repairs to a real human reviewer. Status is tracked transparently—we never mark a review completed unless a human reviewer signs it off.
            </p>
          </div>
          <HumanReviewMotion />
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-10">
        <motion.form
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleSubmitOrder}
          className="rounded-2xl bg-white border border-[#400847]/15 p-6 sm:p-8 shadow-sm space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#400847]/10">
            <div>
              <h2 className="font-display font-bold text-lg text-[#400847]">Submit Document for Human Review</h2>
              <p className="text-xs text-[#5D4B61]">
                Service Price: <strong className="text-[#400847]">{formatInrPrice(humanReviewPriceInr)} ({currency})</strong> · One-time manual INR payment
                {currency !== 'INR' ? ` (Settlement ${formatInrNumber(humanReviewPriceInr)} INR)` : ''}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label htmlFor="human-review-currency" className="text-xs font-semibold text-[#400847]">
                  {t('common.currency')}:
                </label>
                <UnifiedSelect
                  id="human-review-currency"
                  size="sm"
                  value={currency}
                  onChange={(v) => setCurrency(v as CurrencyCode)}
                  options={toOptions(exchangeState.supportedCurrencies)}
                  className="font-bold"
                />
              </div>
              {!user && (
                <button
                  type="button"
                  onClick={signInWithGoogle}
                  className="px-4 py-2 rounded-xl bg-[#400847] text-white text-xs font-semibold cursor-pointer"
                >
                  {t('common.signInGoogle')}
                </button>
              )}
            </div>
          </div>

          <FileDropZone
            label={fileName ? `Selected: ${fileName}` : 'Upload the PDF needing human review'}
            onFilesSelected={(fs) => setFileName(fs[0].name)}
          />

          <div>
            <label htmlFor="human-review-instructions" className="block text-xs font-semibold text-[#400847] mb-1">Instructions for the Reviewer *</label>
            <textarea
              id="human-review-instructions"
              required
              minLength={5}
              maxLength={3000}
              rows={4}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Describe exact formatting checks, table layout corrections, or quality requirements..."
              className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2.5 text-sm"
            />
          </div>

          <label className="flex items-start gap-2.5 text-sm text-[#400847] cursor-pointer">
            <input
              type="checkbox"
              checked={confirmedPay}
              onChange={(e) => setConfirmedPay(e.target.checked)}
              className="accent-[#FF5A0A] mt-1"
            />
            <span>
              I explicitly confirm the one-time settlement charge of <strong>{formatInrNumber(humanReviewPriceInr)} INR</strong>
              {currency !== 'INR' ? ` (~${formatInrPrice(humanReviewPriceInr)} ${currency})` : ''} for one Human Document Review order (zero auto-renewal).
            </span>
          </label>

          <motion.button
            type="submit"
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            disabled={submitting}
            className="px-6 py-3 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
          >
            {submitting ? t('common.processing') : 'Confirm & Submit Human Review Order'}
          </motion.button>
        </motion.form>

        {user && (
          <div className="rounded-2xl bg-white border border-[#400847]/10 p-6 space-y-4">
            <h2 className="font-display font-bold text-lg text-[#400847]">
              {t('dashboard.humanOrders')} ({orders.length})
            </h2>
            {orders.length === 0 ? (
              <p className="text-sm text-[#5D4B61]">{t('dashboard.noItems')}</p>
            ) : (
              <StaggerList className="divide-y divide-[#400847]/10">
                {orders.map((ord) => (
                  <StaggerItem key={ord.orderId} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <p className="font-semibold text-[#400847]">
                        {ord.fileName} · <span className="font-mono text-xs">{ord.orderId}</span>
                      </p>
                      <p className="text-xs text-[#5D4B61] mt-0.5">{ord.instructions}</p>
                      {ord.completedSummary && (
                        <p className="mt-2 text-xs text-emerald-800 bg-emerald-50 p-2 rounded-lg inline-flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Reviewer Note: {ord.completedSummary}</span>
                        </p>
                      )}
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-semibold text-[#C83D00]">{ord.reviewStatus}</p>
                      <p className="text-xs font-mono text-[#5D4B61]">
                        {ord.priceInr ? `${formatInrNumber(ord.priceInr)} INR` : ord.displayAmount}
                      </p>
                    </div>
                  </StaggerItem>
                ))}
              </StaggerList>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
