import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  CalendarClock,
  Coins,
  CreditCard,
  Download,
  FileSpreadsheet,
  RefreshCw,
  ShieldCheck,
  Trash2,
  User as UserIcon,
  XCircle,
} from 'lucide-react';
import { collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc, where } from 'firebase/firestore';
import { deleteUser } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import { StaggerItem, StaggerList } from '../components/PageMotion';
import { UnifiedSelect, toOptions } from '../components/UnifiedSelect';
import { formatBytes } from '../utils/pdfEngine';
import { isPermissionDenied, toUserFacingError } from '../utils/userFacingError';
import { FREE_CREDITS_ALLOWANCE, formatInrNumber, getDisplayPlanName, isBusinessPlan } from '../data/pricingCatalog';
import type {
  CurrencyCode,
  CustomerRequestItem,
  HumanReviewOrder,
  LayoutMemoryProfile,
  PaymentRecord,
  ProcessingJob,
  RepairPassportRecord,
} from '../types';

export const DashboardPage: React.FC<{ initialTab?: 'overview' | 'history' }> = ({ initialTab = 'overview' }) => {
  const {
    user,
    userProfile,
    refreshUserProfile,
    signInWithGoogle,
    navigate,
    notify,
    t,
    formatDate,
    entitlement,
    currency,
    setCurrency,
    exchangeState,
  } = useApp();

  const [tab, setTab] = useState<
    'overview' | 'history' | 'passports' | 'layouts' | 'payments' | 'human-orders' | 'requests' | 'settings'
  >(initialTab);
  const [jobs, setJobs] = useState<ProcessingJob[]>([]);
  const [passports, setPassports] = useState<RepairPassportRecord[]>([]);
  const [layouts, setLayouts] = useState<LayoutMemoryProfile[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [humanOrders, setHumanOrders] = useState<HumanReviewOrder[]>([]);
  const [requests, setRequests] = useState<CustomerRequestItem[]>([]);

  const [displayNameInput, setDisplayNameInput] = useState(userProfile?.displayName || '');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [cancellingSub, setCancellingSub] = useState(false);
  const [confirmCancelSub, setConfirmCancelSub] = useState(false);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (userProfile?.displayName) setDisplayNameInput(userProfile.displayName);
  }, [userProfile?.displayName]);

  useEffect(() => {
    if (!user) return;
    const unsubs = [
      onSnapshot(
        query(collection(db, 'processing_jobs'), where('userId', '==', user.uid), orderBy('createdAt', 'desc')),
        (s) => setJobs(s.docs.map((d) => d.data() as ProcessingJob)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'processing_jobs')
      ),
      onSnapshot(
        query(collection(db, 'repair_passports'), where('userId', '==', user.uid), orderBy('createdAt', 'desc')),
        (s) => setPassports(s.docs.map((d) => d.data() as RepairPassportRecord)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'repair_passports')
      ),
      onSnapshot(
        query(collection(db, 'layout_memories'), where('userId', '==', user.uid), orderBy('createdAt', 'desc')),
        (s) => setLayouts(s.docs.map((d) => d.data() as LayoutMemoryProfile)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'layout_memories')
      ),
      onSnapshot(
        query(collection(db, 'payments'), where('userId', '==', user.uid), orderBy('createdAt', 'desc')),
        (s) => setPayments(s.docs.map((d) => d.data() as PaymentRecord)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'payments')
      ),
      onSnapshot(
        query(collection(db, 'human_review_orders'), where('userId', '==', user.uid), orderBy('createdAt', 'desc')),
        (s) => setHumanOrders(s.docs.map((d) => d.data() as HumanReviewOrder)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'human_review_orders')
      ),
      onSnapshot(
        query(collection(db, 'customer_requests'), where('userId', '==', user.uid), orderBy('createdAt', 'desc')),
        (s) => setRequests(s.docs.map((d) => d.data() as CustomerRequestItem)),
        (e) => handleFirestoreError(e, OperationType.LIST, 'customer_requests')
      ),
    ];
    return () => unsubs.forEach((u) => u());
  }, [user]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-[#E7B0DE]/35 text-[#400847] flex items-center justify-center">
          <UserIcon className="w-7 h-7" />
        </div>
        <h1 className="text-2xl font-display font-bold text-[#400847]">{t('dashboard.title')}</h1>
        <p className="text-sm text-[#5D4B61]">{t('dashboard.subtitle')}</p>
        <button
          type="button"
          onClick={signInWithGoogle}
          className="px-6 py-3 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white font-semibold text-sm cursor-pointer"
        >
          {t('common.signInGoogle')}
        </button>
      </div>
    );
  }

  const updateProfileName = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateDoc(doc(db, 'users', user.uid), {
        displayName: displayNameInput.trim().slice(0, 120),
        updatedAt: serverTimestamp(),
      });
      await refreshUserProfile();
      notify('Profile updated.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const handleCancelTimedPlan = async () => {
    if (!user) return;
    setCancellingSub(true);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/subscriptions/cancel', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
      });
      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        throw new Error(errData.error || 'Unable to process plan status update.');
      }

      await updateDoc(doc(db, 'users', user.uid), {
        subscriptionStatus: 'cancelled',
        subscriptionAutoRenew: false,
        updatedAt: serverTimestamp(),
      });
      await refreshUserProfile();
      setConfirmCancelSub(false);
      notify(
        'Timed plan marked cancelled with zero renewal. Access continues until the scheduled expiry date.',
        'info'
      );
    } catch (err) {
      if (isPermissionDenied(err)) {
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
      } else {
        notify(toUserFacingError(err, 'Unable to update plan status.'), 'error');
      }
    } finally {
      setCancellingSub(false);
    }
  };

  const handleAccountDeletion = async () => {
    try {
      for (const j of jobs) await deleteDoc(doc(db, 'processing_jobs', j.id));
      for (const p of passports) await deleteDoc(doc(db, 'repair_passports', p.id));
      for (const l of layouts) await deleteDoc(doc(db, 'layout_memories', l.id));
      await deleteDoc(doc(db, 'users', user.uid));
      await deleteUser(user);
      notify('Account and stored documents deleted.', 'info');
      navigate('home');
    } catch (err) {
      notify(
        toUserFacingError(err, 'Please re-authenticate before deleting your account.'),
        'error'
      );
    }
  };

  const exportHistoryCsv = () => {
    const header = ['Job ID', 'Tool Name', 'File Name', 'Status', 'Original Bytes', 'Output Bytes', 'Summary', 'Date'];
    const escapeCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = jobs.map((j) =>
      [
        j.id,
        j.toolName,
        j.fileName,
        j.status,
        j.originalSize,
        j.outputSize,
        j.summary,
        formatDate(j.createdAt as { seconds: number } | undefined),
      ]
        .map(escapeCell)
        .join(',')
    );
    const csvContent = `\uFEFF${[header.map(escapeCell).join(','), ...rows].join('\r\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DociPDF_History_${user.uid.slice(0, 8)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Exported document processing history CSV.', 'success');
  };

  const downloadReceipt = (pay: PaymentRecord) => {
    const lines = [
      'DociPDF — Official Payment Receipt',
      '===================================',
      `Receipt / Payment ID : ${pay.id}`,
      `Checkout Session ID  : ${pay.checkoutId || '—'}`,
      `Customer Name        : ${userProfile?.displayName || user.displayName || 'DociPDF Customer'}`,
      `Customer Email       : ${user.email || '—'}`,
      `Account UID          : ${user.uid}`,
      `Plan / Service       : ${pay.itemName} (${pay.itemType})`,
      `Status               : ${pay.status}`,
      `Credits / Validity   : ${pay.creditsGranted && pay.creditsGranted > 0 ? `+${pay.creditsGranted} non-expiring credits` : pay.validityLabel || 'Manual one-time access'}`,
      `Settlement Amount    : ${typeof pay.amountInr === 'number' ? `${formatInrNumber(pay.amountInr)} INR` : pay.displayAmount}`,
      `Display Estimate     : ${pay.displayAmount} (${pay.currency})`,
      `Verification Hash    : ${pay.verificationSignature || '—'}`,
      `Transaction Date     : ${formatDate(pay.createdAt as { seconds: number } | undefined)}`,
      '===================================',
      'Manual one-time payment only. Zero automatic renewal.',
    ].join('\r\n');
    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DociPDF_Receipt_${pay.id}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const freeTotal = userProfile?.freeCreditsTotal ?? FREE_CREDITS_ALLOWANCE;
  const freeUsed = userProfile?.freeJobsUsed ?? 0;
  const freeRemaining = Math.max(0, freeTotal - freeUsed);
  const paidCredits = userProfile?.paidCreditsBalance ?? 0;
  const pageAllowance = Math.max(0, userProfile?.pageAllowance ?? userProfile?.paidCreditsBalance ?? 0);
  const subscriptionCredits = Math.max(0, userProfile?.subscriptionCredits ?? 0);
  const subscriptionCreditsTotal = Math.max(0, userProfile?.subscriptionCreditsTotal ?? 0);
  const exclusiveUses = userProfile?.exclusiveUses ?? {};
  const exclusiveUsesTotal = Object.values(exclusiveUses).reduce(
    (sum, n) => sum + (Number(n) || 0),
    0
  );
  const planDisplay = entitlement.isAdmin
    ? 'Administrator (Unlimited Testing)'
    : getDisplayPlanName(userProfile?.plan, paidCredits);
  const hasBusiness = isBusinessPlan(userProfile?.plan);
  const subStatus = userProfile?.subscriptionStatus || (hasBusiness ? 'active' : 'none');
  const latestPayment = payments[0];

  const statusBadgeClass =
    subStatus === 'active'
      ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
      : subStatus === 'cancelled'
      ? 'bg-amber-100 text-amber-800 border-amber-200'
      : subStatus === 'expired'
      ? 'bg-red-100 text-red-800 border-red-200'
      : 'bg-[#FAF8FB] text-[#5D4B61] border-[#400847]/15';

  const statusLabel = entitlement.isAdmin
    ? 'Admin Unrestricted'
    : subStatus === 'active'
    ? 'Active (Manual One-Time)'
    : subStatus === 'cancelled'
    ? 'Ended Early (Valid Until Expiry)'
    : subStatus === 'expired'
    ? 'Expired (Zero Auto-Renewal)'
    : paidCredits > 0
    ? 'Credit Pack Active (No Expiry)'
    : 'Free Starter';

  const getPaymentBadgeClass = (st: PaymentRecord['status']) => {
    if (st === 'Confirmed') return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (st === 'Failed') return 'bg-red-50 text-red-700 border-red-200';
    if (st === 'Cancelled' || st === 'Refunded') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-[#FAF8FB] text-[#5D4B61] border-[#400847]/15';
  };

  return (
    <div>
      <section className="bg-[#E7B0DE] border-b border-[#400847]/15">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-display font-extrabold text-[#400847]">
              {userProfile?.displayName || user.displayName || t('dashboard.title')}
            </h1>
            <p className="text-sm text-[#400847]/85 font-medium mt-1">
              {user.email} · {t('dashboard.currentPlan')}: <strong className="text-[#400847]">{planDisplay}</strong> · {t('dashboard.remainingCredits')}:{' '}
              <strong className="text-[#400847]">
                {entitlement.isAdmin
                  ? t('common.unlimited')
                  : `${freeRemaining + subscriptionCredits} credits · ${pageAllowance} pages · ${exclusiveUsesTotal} exclusive`}
              </strong>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {entitlement.isAdmin && (
              <button
                type="button"
                onClick={() => navigate('admin')}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#400847] hover:bg-[#2E0533] text-white text-sm font-semibold cursor-pointer shadow-sm"
              >
                <ShieldCheck className="w-4 h-4 text-[#FF5A0A]" />
                <span>Open Admin Console</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('pricing')}
              className="px-4 py-2.5 rounded-xl bg-white border border-[#400847]/20 text-[#400847] text-sm font-semibold cursor-pointer"
            >
              {t('nav.pricing')}
            </button>
            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => navigate('tools')}
              className="px-5 py-2.5 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white text-sm font-semibold cursor-pointer shadow-sm"
            >
              {t('home.heroCtaPrimary')}
            </motion.button>
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        {entitlement.isExpiredPlan && !entitlement.isAdmin && (
          <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 flex flex-wrap items-center justify-between gap-3 text-sm text-amber-950">
            <p>{t('entitlement.expiredNotice')}</p>
            <button
              type="button"
              onClick={() => navigate('pricing')}
              className="px-4 py-2 rounded-xl bg-[#400847] text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              {t('entitlement.goToPricing')}
            </button>
          </div>
        )}

        {/* Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-[#400847]/10 pb-3">
          {(
            [
              ['overview', 'Overview & Plan'],
              ['history', `${t('dashboard.recentJobs')} (${jobs.length})`],
              ['passports', `${t('dashboard.savedPassports')} (${passports.length})`],
              ['layouts', `${t('dashboard.savedLayouts')} (${layouts.length})`],
              ['payments', `${t('dashboard.savedReceipts')} (${payments.length})`],
              ['human-orders', `${t('dashboard.humanOrders')} (${humanOrders.length})`],
              ['requests', `${t('dashboard.supportRequests')} (${requests.length})`],
              ['settings', t('dashboard.preferencesTitle')],
            ] as const
          ).map(([id, label]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`relative px-3.5 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
                  active ? 'text-white' : 'bg-white border border-[#400847]/15 text-[#400847]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="dashTabActive"
                    className="absolute inset-0 rounded-lg bg-[#400847]"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                  />
                )}
                <span className="relative z-10">{label}</span>
              </button>
            );
          })}
        </div>

        {tab === 'overview' && (
          <div className="space-y-6">
            <StaggerList className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[
                [t('dashboard.currentPlan'), planDisplay],
                [
                  'Credits remaining',
                  entitlement.isAdmin ? t('common.unlimited') : `${freeRemaining + subscriptionCredits}`,
                ],
                ['Page allowance', entitlement.isAdmin ? t('common.unlimited') : `${pageAllowance} pages`],
                [
                  'Exclusive uses ready',
                  entitlement.isAdmin ? t('common.unlimited') : `${exclusiveUsesTotal}`,
                ],
                [t('dashboard.usedCredits'), String(freeUsed)],
                [
                  t('dashboard.latestPaymentStatus'),
                  latestPayment ? `${latestPayment.status} (${latestPayment.displayAmount})` : '—',
                ],
              ].map(([k, v]) => (
                <StaggerItem key={k} className="rounded-2xl bg-white border border-[#400847]/10 p-5">
                  <p className="text-xs text-[#5D4B61]">{k}</p>
                  <p className="mt-1 text-lg font-display font-bold text-[#400847] tabular-nums">{v}</p>
                </StaggerItem>
              ))}
            </StaggerList>

            {/* Full Account, Validity & Manual One-Time Payment Details */}
            <div className="rounded-2xl bg-white border border-[#400847]/15 p-6 sm:p-7 space-y-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#400847]/10 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <CalendarClock className="w-5 h-5 text-[#C83D00]" />
                    <h2 className="text-lg font-display font-bold text-[#400847]">
                      Account, Plan Validity &amp; Credits Overview
                    </h2>
                  </div>
                  <p className="text-xs text-[#5D4B61] mt-1">
                    {t('dashboard.extraPackNote')}
                  </p>
                </div>
                <span className={`px-3 py-1 rounded-full text-xs font-bold border ${statusBadgeClass}`}>
                  {statusLabel}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                <div className="rounded-xl bg-[#FAF8FB] p-4 border border-[#400847]/10">
                  <p className="text-xs text-[#5D4B61]">{t('dashboard.customerName')}</p>
                  <p className="mt-1 font-display font-bold text-[#400847]">
                    {userProfile?.displayName || user.displayName || 'DociPDF User'}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF8FB] p-4 border border-[#400847]/10">
                  <p className="text-xs text-[#5D4B61]">{t('dashboard.emailUid')}</p>
                  <p className="mt-1 font-semibold text-[#400847] truncate">{user.email}</p>
                  <p className="text-[11px] font-mono text-[#5D4B61] truncate">{user.uid}</p>
                </div>
                <div className="rounded-xl bg-[#FAF8FB] p-4 border border-[#400847]/10">
                  <p className="text-xs text-[#5D4B61]">{t('dashboard.remainingDays')}</p>
                  <p className="mt-1 font-mono font-semibold text-[#400847]">
                    {entitlement.hasUnlimitedPlan && entitlement.totalValidityDays > 0
                      ? t('dashboard.daysRemainingValue', {
                          days: entitlement.remainingDays,
                          total: entitlement.totalValidityDays,
                        })
                      : entitlement.isAdmin
                      ? t('common.unlimited')
                      : paidCredits > 0
                      ? t('common.neverExpires')
                      : '—'}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF8FB] p-4 border border-[#400847]/10">
                  <p className="text-xs text-[#5D4B61]">{t('dashboard.purchaseDate')}</p>
                  <p className="mt-1 font-mono font-semibold text-[#400847]">
                    {formatDate(userProfile?.subscriptionActivatedAt)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF8FB] p-4 border border-[#400847]/10">
                  <p className="text-xs text-[#5D4B61]">{t('dashboard.expiryDate')}</p>
                  <p className="mt-1 font-mono font-semibold text-[#400847]">
                    {formatDate(userProfile?.subscriptionExpiresAt)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#FAF8FB] p-4 border border-[#400847]/10 sm:col-span-2 lg:col-span-3">
                  <p className="text-xs text-[#5D4B61]">Your balances</p>
                  <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
                    <div>
                      <p className="text-[11px] text-[#5D4B61]">Free credits</p>
                      <p className="font-mono font-bold text-[#400847] inline-flex items-center gap-1.5">
                        <Coins className="w-4 h-4 text-[#C83D00]" aria-hidden="true" />
                        <span>{freeRemaining}</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#5D4B61]">Subscription credits</p>
                      <p className="font-mono font-bold text-[#400847]">
                        {subscriptionCredits}
                        {subscriptionCreditsTotal > 0 ? ` / ${subscriptionCreditsTotal}` : ''}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#5D4B61]">Page allowance</p>
                      <p className="font-mono font-bold text-[#400847]">{pageAllowance} pages</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#5D4B61]">Exclusive uses</p>
                      <p className="font-mono font-bold text-[#400847]">{exclusiveUsesTotal}</p>
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] text-[#5D4B61]">
                    Page allowance never expires · every plan is a manual one-time payment with zero
                    auto-renewal.
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => navigate('pricing')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#400847] hover:bg-[#2E0533] text-white text-xs font-semibold cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{hasBusiness ? 'Extend / Switch Manual Plan' : 'Buy Extra Documents or Timed Plan'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('payments')}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-[#400847]/20 text-[#400847] text-xs font-semibold hover:bg-[#FAF8FB] cursor-pointer"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>{t('dashboard.savedReceipts')} ({payments.length})</span>
                  </button>
                </div>

                {hasBusiness && subStatus === 'active' && (
                  <div>
                    {!confirmCancelSub ? (
                      <button
                        type="button"
                        onClick={() => setConfirmCancelSub(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>End Plan Status Early</span>
                      </button>
                    ) : (
                      <div className="flex items-center gap-2 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                        <span className="text-xs text-red-800 font-medium">Confirm ending active status?</span>
                        <button
                          type="button"
                          disabled={cancellingSub}
                          onClick={handleCancelTimedPlan}
                          className="px-3 py-1 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                        >
                          {cancellingSub ? 'Updating...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmCancelSub(false)}
                          className="px-2 py-1 text-xs text-[#5D4B61] cursor-pointer"
                        >
                          Keep Plan
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Business Usage Overview & CSV Export Card */}
            {(entitlement.isYearlyBusiness || entitlement.isAdmin) && (
              <div className="rounded-2xl bg-[#400847] text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#E7B0DE]">
                    <FileSpreadsheet className="w-4 h-4 text-[#FF5A0A]" />
                    <span>{t('dashboard.businessOverviewTitle')}</span>
                  </div>
                  <p className="text-sm text-white/90">
                    Jobs recorded: <strong>{jobs.length}</strong> · Upload capacity: <strong>{entitlement.maxFileSizeMb} MB</strong> · Repair Passports: <strong>{passports.length}</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={exportHistoryCsv}
                  disabled={jobs.length === 0}
                  className="shrink-0 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#C83D00] hover:bg-[#A63200] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{t('dashboard.exportCsv')}</span>
                </button>
              </div>
            )}
          </div>
        )}

        {tab === 'history' && (
          <div className="space-y-4">
            {(entitlement.isYearlyBusiness || entitlement.isAdmin) && jobs.length > 0 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={exportHistoryCsv}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#400847] text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>{t('dashboard.exportCsv')}</span>
                </button>
              </div>
            )}
            <div className="rounded-2xl bg-white border border-[#400847]/10 overflow-hidden">
              {jobs.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#5D4B61]">{t('dashboard.noItems')}</div>
              ) : (
                <div className="divide-y divide-[#400847]/10">
                  {jobs.map((j) => (
                    <div key={j.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="font-semibold text-sm text-[#400847]">
                          {j.toolName} · {j.fileName}
                        </p>
                        <p className="text-xs text-[#5D4B61] mt-0.5">
                          {j.summary} · {formatDate(j.createdAt as { seconds: number } | undefined)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 text-xs font-mono text-[#5D4B61] tabular-nums">
                        <span>{formatBytes(j.originalSize)} → {formatBytes(j.outputSize)}</span>
                        <button
                          type="button"
                          onClick={() => deleteDoc(doc(db, 'processing_jobs', j.id))}
                          className="p-1 text-[#5D4B61] hover:text-red-600 cursor-pointer"
                          aria-label="Delete job record"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'passports' && (
          <div className="space-y-4">
            {passports.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#400847]/10 p-8 text-center text-sm text-[#5D4B61]">
                {t('dashboard.noItems')}
              </div>
            ) : (
              passports.map((pp) => (
                <div key={pp.id} className="rounded-2xl bg-white border border-[#400847]/10 p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-display font-bold text-[#400847]">
                      {pp.fileName} · <span className="font-mono text-xs">{pp.reportId}</span>
                    </p>
                    <p className="text-xs text-[#5D4B61] mt-1">{pp.summary}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-lg font-display font-bold text-[#C83D00] tabular-nums">{pp.integrityScore} / 100</p>
                    <p className="text-xs text-[#5D4B61]">{pp.verifiedFixesCount} verified fix(es)</p>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'layouts' && (
          <div className="space-y-4">
            {layouts.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#400847]/10 p-8 text-center text-sm text-[#5D4B61]">
                {t('dashboard.noItems')}
              </div>
            ) : (
              layouts.map((lm) => (
                <div key={lm.id} className="rounded-2xl bg-white border border-[#400847]/10 p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-display font-bold text-[#400847]">{lm.name}</p>
                    <p className="text-xs text-[#5D4B61]">{lm.fileName} · {lm.pageCount} pages · {lm.pageDimensions}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('layout-memory')}
                    className="px-3.5 py-2 rounded-lg bg-[#FAF8FB] border border-[#400847]/15 text-xs font-semibold text-[#400847] cursor-pointer"
                  >
                    Compare Version
                  </button>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'payments' && (
          <div className="rounded-2xl bg-white border border-[#400847]/10 overflow-hidden">
            {payments.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5D4B61] space-y-3">
                <p>{t('dashboard.noItems')}</p>
                <button
                  type="button"
                  onClick={() => navigate('pricing')}
                  className="px-4 py-2 rounded-xl bg-[#400847] text-white text-xs font-semibold cursor-pointer"
                >
                  {t('nav.pricing')}
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#400847]/10 bg-[#FAF8FB] text-xs uppercase tracking-wider text-[#5D4B61]">
                      <th className="py-3 px-4 font-semibold">Item / Plan</th>
                      <th className="py-3 px-4 font-semibold">Allowance / Validity</th>
                      <th className="py-3 px-4 font-semibold">Date</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Amount</th>
                      <th className="py-3 px-4 font-semibold text-right">Receipt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#400847]/10">
                    {payments.map((pay) => (
                      <tr key={pay.id}>
                        <td className="py-3.5 px-4">
                          <p className="font-semibold text-[#400847]">{pay.itemName}</p>
                          <p className="text-[11px] font-mono text-[#5D4B61]">{pay.id}</p>
                          {pay.failureReason && (
                            <p className="text-[11px] text-red-600 mt-0.5">{pay.failureReason}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-xs text-[#5D4B61]">
                          {pay.creditsGranted && pay.creditsGranted > 0
                            ? `+${pay.creditsGranted} credits`
                            : pay.validityLabel || 'Verified transaction'}
                        </td>
                        <td className="py-3.5 px-4 text-xs font-mono text-[#5D4B61]">
                          {formatDate(pay.createdAt as { seconds: number } | undefined)}
                        </td>
                        <td className="py-3.5 px-4">
                          <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getPaymentBadgeClass(pay.status)}`}>
                            <ShieldCheck className="w-3 h-3" />
                            <span>{pay.status}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-4 font-mono font-bold text-[#400847] text-right tabular-nums">
                          {typeof pay.amountInr === 'number' ? `${formatInrNumber(pay.amountInr)} INR` : pay.displayAmount}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          {pay.status === 'Confirmed' ? (
                            <button
                              type="button"
                              onClick={() => downloadReceipt(pay)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF8FB] border border-[#400847]/15 text-xs font-semibold text-[#400847] hover:bg-[#E7B0DE]/25 cursor-pointer"
                            >
                              <Download className="w-3 h-3" />
                              <span>{t('dashboard.downloadReceipt')}</span>
                            </button>
                          ) : (
                            <span className="text-xs text-[#5D4B61]">—</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'human-orders' && (
          <div className="space-y-4">
            {humanOrders.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#400847]/10 p-8 text-center text-sm text-[#5D4B61] space-y-3">
                <p>{t('dashboard.noItems')}</p>
                <button
                  type="button"
                  onClick={() => navigate('human-review')}
                  className="px-4 py-2 rounded-xl bg-[#400847] text-white text-xs font-semibold cursor-pointer"
                >
                  {t('footer.humanReview')}
                </button>
              </div>
            ) : (
              humanOrders.map((ord) => (
                <div key={ord.orderId} className="rounded-2xl bg-white border border-[#400847]/10 p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-display font-bold text-[#400847]">
                      {ord.fileName} · <span className="font-mono text-xs">{ord.orderId}</span>
                    </p>
                    <p className="text-xs text-[#5D4B61] mt-1">{ord.instructions}</p>
                    {ord.completedSummary && (
                      <p className="mt-2 text-xs text-emerald-800 bg-emerald-50 px-2.5 py-1.5 rounded-lg">
                        Reviewer Note: {ord.completedSummary}
                      </p>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs font-bold text-[#C83D00]">{ord.reviewStatus}</p>
                    <p className="text-xs font-mono text-[#5D4B61]">
                      {ord.priceInr ? `${formatInrNumber(ord.priceInr)} INR` : ord.displayAmount}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'requests' && (
          <div className="space-y-4">
            {requests.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#400847]/10 p-8 text-center text-sm text-[#5D4B61] space-y-3">
                <p>{t('dashboard.noItems')}</p>
                <button
                  type="button"
                  onClick={() => navigate('contact')}
                  className="px-4 py-2 rounded-xl bg-[#400847] text-white text-xs font-semibold cursor-pointer"
                >
                  {t('nav.contact')}
                </button>
              </div>
            ) : (
              requests.map((reqItem) => (
                <div key={reqItem.requestId} className="rounded-2xl bg-white border border-[#400847]/10 p-5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-display font-bold text-[#400847]">
                      {reqItem.subject} · <span className="font-mono text-xs">{reqItem.requestId}</span>
                    </p>
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#FAF8FB] border border-[#400847]/15 text-[#400847]">
                      {reqItem.status}
                    </span>
                  </div>
                  <p className="text-xs text-[#5D4B61]">
                    {reqItem.category} · Priority: {reqItem.priority} · {formatDate(reqItem.createdAt as { seconds: number } | undefined)}
                  </p>
                  <p className="text-sm text-[#400847]">{reqItem.requirement}</p>
                  {reqItem.adminNotes && (
                    <p className="text-xs text-[#400847] bg-[#FAF8FB] p-2.5 rounded-lg border border-[#400847]/10">
                      Support Note: {reqItem.adminNotes}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'settings' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <form onSubmit={updateProfileName} className="rounded-2xl bg-white border border-[#400847]/10 p-6 space-y-4">
              <h2 className="font-display font-bold text-[#400847]">Profile &amp; Workspace Preferences</h2>
              <div>
                <label htmlFor="dashboard-display-name" className="block text-xs font-semibold text-[#400847] mb-1">
                  Display Name
                </label>
                <input
                  id="dashboard-display-name"
                  type="text"
                  required
                  value={displayNameInput}
                  onChange={(e) => setDisplayNameInput(e.target.value)}
                  className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label htmlFor="dashboard-currency" className="block text-xs font-semibold text-[#400847] mb-1">
                    {t('common.currency')}
                  </label>
                  <UnifiedSelect
                    id="dashboard-currency"
                    value={currency}
                    onChange={(v) => setCurrency(v as CurrencyCode)}
                    options={toOptions(exchangeState.supportedCurrencies)}
                    className="w-full font-semibold"
                  />
                </div>
              </div>

              <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#400847] text-white text-sm font-semibold cursor-pointer">
                Save Changes
              </button>
            </form>

            <div className="rounded-2xl bg-white border border-red-200 p-6 space-y-4">
              <h2 className="font-display font-bold text-red-700">Account Deletion</h2>
              <p className="text-xs text-[#5D4B61]">
                Permanently delete your DociPDF profile, saved processing records, Repair Passports, and Layout Memory profiles.
              </p>
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="px-4 py-2 rounded-xl border border-red-300 text-red-700 text-xs font-semibold cursor-pointer"
                >
                  Request Account Deletion
                </button>
              ) : (
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={handleAccountDeletion}
                    className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Confirm Permanent Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-3 py-2 text-xs text-[#5D4B61] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
