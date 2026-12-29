import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  BarChart3,
  Coins,
  CreditCard,
  Inbox,
  NotebookPen,
  UserRoundCheck,
  Download,
  ExternalLink,
  History,
  Mail,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db } from '../firebase';
import { useApp } from '../context/AppContext';
import { UnifiedSelect } from '../components/UnifiedSelect';
import { BlogAdminPanel } from '../components/BlogAdminPanel';
import { Ga4Panel } from '../components/Ga4Panel';
import { AdminNavigation, type AdminSection } from '../components/AdminNavigation';
import {
  ADDON_SERVICES,
  CREDIT_LEVELS,
  CREDIT_LEVEL_ORDER,
  DEFAULT_PRICING_OVERRIDES,
  EXCLUSIVE_TOOLS,
  formatInrNumber,
  isBusinessPlan,
  normalizePricingOverrides,
} from '../data/pricingCatalog';
import type {
  AdminAuditLog,
  CustomerRequestItem,
  HumanReviewOrder,
  PaymentRecord,
  PaymentStatusType,
  PlatformConfigSettings,
  PricingOverrides,
  ReviewItem,
  SubscriptionStatusType,
  UserPlanType,
  UserProfile,
} from '../types';

const REQUEST_STATUSES: CustomerRequestItem['status'][] = [
  'New',
  'Under Review',
  'In Progress',
  'Waiting for Customer',
  'Completed',
  'Rejected',
];

const PAYMENT_STATUSES: PaymentStatusType[] = ['Confirmed', 'Failed', 'Cancelled', 'Refunded', 'Pending'];

type AdminTab =
  | 'customers'
  | 'payments'
  | 'human-reviews'
  | 'requests'
  | 'reviews'
  | 'blog'
  | 'analytics'
  | 'pricing'
  | 'settings'
  | 'audit';

export const AdminDashboardPage: React.FC<{ initialTab?: AdminTab }> = ({
  initialTab = 'requests',
}) => {
  const { authReady, isAdmin, user, signInWithGoogle, notify, navigate, t, formatDate, platformConfig, pricingOverrides, refreshPricingOverrides } =
    useApp();
  const [tab, setTab] = useState<AdminTab>(initialTab);
  const [loadError, setLoadError] = useState(false);

  // Live Firestore collections
  const [usersList, setUsersList] = useState<UserProfile[]>([]);
  const [requests, setRequests] = useState<CustomerRequestItem[]>([]);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [humanOrders, setHumanOrders] = useState<HumanReviewOrder[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AdminAuditLog[]>([]);

  // Integration status
  const [integStatus, setIntegStatus] = useState<{
    excelConfigured: boolean;
    emailConfigured: boolean;
    stripeConfigured: boolean;
    stripeTestMode: boolean;
    envOwnerEmailConfigured: boolean;
    workbookName: string;
    worksheetName: string;
  } | null>(null);

  // Admin Notification Settings
  const [ownerEmail, setOwnerEmail] = useState('');
  const [autoNotifyCustomer, setAutoNotifyCustomer] = useState(true);

  // Platform & Limits Config Draft
  const [cfgDraft, setCfgDraft] = useState<PlatformConfigSettings>(platformConfig);

  // Pricing & Access draft (admin-managed, server-authoritative)
  const [pricingDraft, setPricingDraft] = useState<PricingOverrides>(DEFAULT_PRICING_OVERRIDES);
  const [pricingSaving, setPricingSaving] = useState(false);

  // Customer Filters & Inline Edit State
  const [userSearch, setUserSearch] = useState('');
  const [userPlanFilter, setUserPlanFilter] = useState('All');
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const editingUserBaseline = useRef<UserProfile | null>(null);
  const [userSaving, setUserSaving] = useState(false);

  // Payment Filters
  const [payStatusFilter, setPayStatusFilter] = useState<'All' | PaymentStatusType>('All');

  // Customer Request Filters
  const [reqSearch, setReqSearch] = useState('');
  const [reqCategory, setReqCategory] = useState('All');
  const [reqStatus, setReqStatus] = useState('All');
  const [reqDate, setReqDate] = useState('');

  // Review Filters
  const [revSearch, setRevSearch] = useState('');
  const [revRating, setRevRating] = useState('All');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setCfgDraft(platformConfig);
  }, [platformConfig]);

  // Keep the pricing draft in sync with the server-authoritative overrides.
  useEffect(() => {
    if (pricingOverrides) setPricingDraft(normalizePricingOverrides(pricingOverrides));
  }, [pricingOverrides]);
  useEffect(() => {
    if (!isAdmin || pricingOverrides) return;
    fetch('/api/pricing')
      .then((r) => r.json())
      .then((data) => {
        if (data?.pricing) setPricingDraft(normalizePricingOverrides(data.pricing));
      })
      .catch(() => {
        // Catalog defaults already loaded
      });
  }, [isAdmin, pricingOverrides]);

  useEffect(() => {
    if (!isAdmin) return;
    fetch('/api/integrations/status')
      .then((r) => r.json())
      .then(setIntegStatus)
      .catch(() => {});

    const unsubs = [
      onSnapshot(
        collection(db, 'users'),
        (s) => setUsersList(s.docs.map((d) => d.data() as UserProfile)),
        () => setLoadError(true)
      ),
      onSnapshot(
        query(collection(db, 'customer_requests'), orderBy('createdAt', 'desc')),
        (s) => setRequests(s.docs.map((d) => d.data() as CustomerRequestItem)),
        () => setLoadError(true)
      ),
      onSnapshot(
        query(collection(db, 'reviews'), orderBy('createdAt', 'desc')),
        (s) => setReviews(s.docs.map((d) => d.data() as ReviewItem)),
        () => setLoadError(true)
      ),
      onSnapshot(
        query(collection(db, 'human_review_orders'), orderBy('createdAt', 'desc')),
        (s) => setHumanOrders(s.docs.map((d) => d.data() as HumanReviewOrder)),
        () => setLoadError(true)
      ),
      onSnapshot(
        query(collection(db, 'payments'), orderBy('createdAt', 'desc')),
        (s) => setPayments(s.docs.map((d) => d.data() as PaymentRecord)),
        () => setLoadError(true)
      ),
      onSnapshot(
        query(collection(db, 'admin_audit_logs'), orderBy('createdAt', 'desc')),
        (s) => setAuditLogs(s.docs.map((d) => d.data() as AdminAuditLog)),
        () => setLoadError(true)
      ),
      onSnapshot(
        doc(db, 'settings', 'notifications'),
        (snap) => {
          if (snap.exists()) {
            const d = snap.data();
            setOwnerEmail(String(d.businessOwnerEmail || ''));
            setAutoNotifyCustomer(Boolean(d.autoNotifyCustomer ?? true));
          }
        },
        () => setLoadError(true)
      ),
    ];

    return () => unsubs.forEach((u) => u());
  }, [isAdmin]);

  const logAdminAction = async (
    action: string,
    targetType: AdminAuditLog['targetType'],
    targetId: string,
    details: string
  ) => {
    if (!user?.email) return;
    const logId = `aud_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    try {
      await setDoc(doc(db, 'admin_audit_logs', logId), {
        id: logId,
        adminUid: user.uid,
        adminEmail: user.email,
        action: action.slice(0, 80),
        targetType,
        targetId: targetId.slice(0, 128),
        details: details.slice(0, 990),
        createdAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if audit write fails
    }
  };

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return usersList.filter((u) => {
      const matchText =
        !q ||
        u.displayName?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.uid.toLowerCase().includes(q);
      const matchPlan = userPlanFilter === 'All' || u.plan === userPlanFilter;
      return matchText && matchPlan;
    });
  }, [usersList, userSearch, userPlanFilter]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => payStatusFilter === 'All' || p.status === payStatusFilter);
  }, [payments, payStatusFilter]);

  const filteredRequests = useMemo(() => {
    const q = reqSearch.trim().toLowerCase();
    return requests.filter((r) => {
      const matchText =
        !q ||
        r.customerName.toLowerCase().includes(q) ||
        r.customerEmail.toLowerCase().includes(q) ||
        r.requestId.toLowerCase().includes(q) ||
        r.subject.toLowerCase().includes(q);
      const matchCat = reqCategory === 'All' || r.category === reqCategory;
      const matchStat = reqStatus === 'All' || r.status === reqStatus;
      let matchDate = true;
      if (reqDate && r.createdAt && typeof (r.createdAt as { toDate?: () => Date }).toDate === 'function') {
        const dStr = (r.createdAt as { toDate: () => Date }).toDate().toISOString().slice(0, 10);
        matchDate = dStr === reqDate;
      }
      return matchText && matchCat && matchStat && matchDate;
    });
  }, [requests, reqSearch, reqCategory, reqStatus, reqDate]);

  const filteredReviews = useMemo(() => {
    const q = revSearch.trim().toLowerCase();
    return reviews.filter((r) => {
      const matchText =
        !q ||
        r.displayName.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.comment.toLowerCase().includes(q);
      const matchRating = revRating === 'All' || r.rating === Number(revRating);
      return matchText && matchRating;
    });
  }, [reviews, revSearch, revRating]);

  const analyticsSummary = useMemo(() => {
    const confirmedPayments = payments.filter((p) => p.status === 'Confirmed');
    const failedPayments = payments.filter((p) => p.status === 'Failed' || p.status === 'Cancelled');
    const totalConfirmedInr = confirmedPayments.reduce((sum, p) => sum + (Number(p.amountInr) || 0), 0);
    const activePro = usersList.filter((u) => u.plan === 'business_monthly' && u.subscriptionStatus === 'active').length;
    const activeBiz = usersList.filter((u) => isBusinessPlan(u.plan) && u.plan !== 'business_monthly' && u.subscriptionStatus === 'active').length;
    const creditHolders = usersList.filter((u) => (u.paidCreditsBalance ?? 0) > 0).length;
    return {
      totalUsers: usersList.length,
      activePro,
      activeBiz,
      creditHolders,
      totalConfirmedInr,
      confirmedCount: confirmedPayments.length,
      failedCount: failedPayments.length,
      pendingReviews: reviews.filter((r) => r.status === 'pending').length,
      openRequests: requests.filter((r) => r.status !== 'Completed' && r.status !== 'Rejected').length,
      openHumanOrders: humanOrders.filter((h) => h.reviewStatus !== 'Completed').length,
    };
  }, [humanOrders, payments, requests, reviews, usersList]);

  if (!authReady || !user || !isAdmin) {
    return (
      <div className="bg-[#fcfafc] px-4 py-10 sm:py-16">
        <section className="mx-auto w-full max-w-md rounded-2xl border border-[#eadfeb] bg-white p-6 text-[#400847] sm:p-8">
          <div className="mb-4 grid size-11 place-items-center rounded-xl bg-[#f4e9f4]">
            <ShieldCheck className="size-6" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-bold">DociPDF Admin</h1>
          {!authReady ? <p role="status" className="mt-2 text-sm text-[#604d63]">Checking administrator access…</p> : (
            <>
              <p className="mt-2 break-words text-sm leading-6 text-[#604d63]">
                {user ? `${user.email} does not have administrator access.` : 'Sign in with an authorised Google account to open the admin console.'}
              </p>
              <button type="button" onClick={signInWithGoogle}
                className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg bg-[#400847] px-4 py-2 text-sm font-semibold text-white hover:bg-[#592261]">
                {user ? 'Switch Google account' : t('common.signInGoogle')}
              </button>
            </>
          )}
        </section>
      </div>
    );
  }

  const saveUserEdits = async (e: React.FormEvent) => {
    e.preventDefault();
    const baseline = editingUserBaseline.current;
    if (!editingUser || !baseline || userSaving) return;
    if (editingUser.subscriptionExpiresAt && !Number.isFinite(Date.parse(editingUser.subscriptionExpiresAt))) {
      notify('Enter a valid subscription expiry date.', 'error');
      return;
    }
    const fields = ['plan', 'freeCreditsTotal', 'freeJobsUsed', 'pageAllowance', 'subscriptionStatus', 'subscriptionExpiresAt'] as const;
    const changed = fields.filter((key) => editingUser[key] !== baseline[key]);
    if (!changed.length) {
      setEditingUser(null);
      return;
    }
    const changes = Object.fromEntries(changed.map((key) => [key, editingUser[key]]));
    if (changed.includes('pageAllowance')) changes.paidCreditsBalance = changes.pageAllowance;
    setUserSaving(true);
    try {
      const ref = doc(db, 'users', editingUser.uid);
      const saved = await runTransaction(db, async (transaction) => {
        const current = (await transaction.get(ref)).data() as UserProfile | undefined;
        if (!current || changed.some((key) => current[key] !== baseline[key]) ||
            (changed.includes('pageAllowance') && current.paidCreditsBalance !== baseline.paidCreditsBalance)) return false;
        transaction.update(ref, { ...changes, updatedAt: serverTimestamp() });
        return true;
      });
      if (!saved) {
        notify('This account changed while you were editing. Reopen it and try again.', 'error');
        return;
      }
      await logAdminAction('UPDATE_USER_ENTITLEMENT', 'user', editingUser.uid, JSON.stringify(changes));
      setEditingUser(null);
      notify('Customer account updated.', 'success');
    } catch {
      notify('Unable to save this account. Try again shortly.', 'error');
    } finally {
      setUserSaving(false);
    }
  };

  const updatePaymentStatus = async (pay: PaymentRecord, nextStatus: PaymentStatusType) => {
    try {
      await updateDoc(doc(db, 'payments', pay.id), { status: nextStatus });
      await logAdminAction(
        'UPDATE_PAYMENT_STATUS',
        'payment',
        pay.id,
        `Changed payment ${pay.id} (${pay.itemName}) status ${pay.status} -> ${nextStatus}`
      );
      notify(`Payment ${pay.id} marked ${nextStatus}.`, 'success');
    } catch {
      notify('The payment status could not be saved.', 'error');
    }
  };

  const exportRequestsExcel = async () => {
    const idToken = await user.getIdToken();
    const payload = filteredRequests.map((r) => ({
      ...r,
      createdAtFormatted:
        r.createdAt && typeof (r.createdAt as { toDate?: () => Date }).toDate === 'function'
          ? (r.createdAt as { toDate: () => Date }).toDate().toISOString()
          : '',
      updatedAtFormatted:
        r.updatedAt && typeof (r.updatedAt as { toDate?: () => Date }).toDate === 'function'
          ? (r.updatedAt as { toDate: () => Date }).toDate().toISOString()
          : '',
    }));

    const resp = await fetch('/api/customer-requests/export-xlsx', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ requests: payload }),
    });
    if (!resp.ok) {
      const errData = await resp.json().catch(() => ({}));
      notify(errData.error || 'Excel export failed.', 'error');
      return;
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'DociPDF_Customer_Requirements.xlsx';
    a.click();
    URL.revokeObjectURL(url);
    await logAdminAction('EXPORT_REQUESTS_XLSX', 'request', 'batch', `Exported ${payload.length} customer requests to Excel`);
    notify('Exported DociPDF_Customer_Requirements.xlsx', 'success');
  };

  const retrySyncAndEmail = async (reqItem: CustomerRequestItem) => {
    const submittedAt =
      reqItem.createdAt && typeof (reqItem.createdAt as { toDate?: () => Date }).toDate === 'function'
        ? (reqItem.createdAt as { toDate: () => Date }).toDate().toISOString()
        : new Date().toISOString();

    const resp = await fetch('/api/customer-requests/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...reqItem,
        submittedAt,
        ownerNotificationEmail: ownerEmail,
      }),
    });
    const data = await resp.json();

    await updateDoc(doc(db, 'customer_requests', reqItem.requestId), {
      excelSynced: Boolean(data.excelSynced),
      emailSent: Boolean(data.emailSent),
      syncDetails: `${data.excelDetail} | ${data.emailDetail}`.slice(0, 480),
      updatedAt: serverTimestamp(),
    });
    await logAdminAction('SYNC_DISPATCH_REQUEST', 'request', reqItem.requestId, `Excel=${Boolean(data.excelSynced)}, Email=${Boolean(data.emailSent)}`);
    notify(`Dispatch attempt finished for ${reqItem.requestId}.`, data.excelSynced || data.emailSent ? 'success' : 'info');
  };

  const saveAdminSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await setDoc(doc(db, 'settings', 'notifications'), {
        businessOwnerEmail: ownerEmail.trim().slice(0, 200),
        autoNotifyCustomer,
        excelWorkbookName: 'DociPDF_Customer_Requirements.xlsx',
        updatedAt: serverTimestamp(),
      });
      await logAdminAction('UPDATE_NOTIFICATION_SETTINGS', 'settings', 'notifications', `OwnerEmail=${ownerEmail.trim()}, AutoNotify=${autoNotifyCustomer}`);
      notify('Admin notification settings saved.', 'success');
    } catch {
      notify('Unable to save notification settings.', 'error');
    }
  };

  const savePlatformSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        freeStarterCredits: Math.max(0, Math.min(100, Math.round(Number(cfgDraft.freeStarterCredits)))),
        standardMaxFileSizeMb: Math.max(5, Math.min(500, Math.round(Number(cfgDraft.standardMaxFileSizeMb)))),
        businessMaxFileSizeMb: Math.max(10, Math.min(500, Math.round(Number(cfgDraft.businessMaxFileSizeMb)))),
        monthlyValidityDays: Math.max(1, Math.min(365, Math.round(Number(cfgDraft.monthlyValidityDays)))),
        yearlyValidityDays: Math.max(1, Math.min(1095, Math.round(Number(cfgDraft.yearlyValidityDays)))),
        maintenanceNotice: cfgDraft.maintenanceNotice.trim().slice(0, 300),
        updatedAt: serverTimestamp(),
      };
      await setDoc(doc(db, 'settings', 'platform'), payload);
      await logAdminAction(
        'UPDATE_PLATFORM_CONFIG',
        'settings',
        'platform',
        `FreeCredits=${payload.freeStarterCredits}, MaxMB=${payload.standardMaxFileSizeMb}/${payload.businessMaxFileSizeMb}`
      );
      notify('Platform configuration saved.', 'success');
    } catch {
      notify('Unable to save platform settings.', 'error');
    }
  };

  const pricingNum = (e: React.ChangeEvent<HTMLInputElement>): number => {
    const n = Number(e.target.value);
    if (!Number.isFinite(n)) return 0;
    return Math.max(0, n);
  };

  const resetPricingDraft = () => {
    setPricingDraft(DEFAULT_PRICING_OVERRIDES);
    notify('Draft reset to catalog defaults — press Save to apply.', 'info');
  };

  const savePricingOverrides = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || pricingSaving) return;
    if (pricingDraft.paygMinPages > pricingDraft.paygMaxPages) {
      notify('Minimum pages must be less than or equal to maximum pages.', 'error');
      return;
    }
    setPricingSaving(true);
    try {
      const idToken = await user.getIdToken();
      const resp = await fetch('/api/admin/pricing', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ pricing: pricingDraft }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        error?: string;
        pricing?: PricingOverrides;
      };
      if (!resp.ok) throw new Error(data.error || 'Unable to save pricing & access.');

      const saved = normalizePricingOverrides(data.pricing ?? pricingDraft);
      setPricingDraft(saved);
      await refreshPricingOverrides();
      await logAdminAction(
        'UPDATE_PRICING_ACCESS',
        'settings',
        'pricing',
        `Page ₹${saved.paygPagePrice} (min ${saved.paygMinPages} · max ${saved.paygMaxPages}) · Monthly ₹${saved.businessMonthlyPrice} · Annual ₹${saved.businessYearlyPrice} · Monthly/Annual credits ${saved.monthlyCredits}/${saved.annualCredits} · Levels ${saved.creditLevelCosts.basic}/${saved.creditLevelCosts.standard}/${saved.creditLevelCosts.advanced}/${saved.creditLevelCosts.intensive} · Monthly restricted ${saved.monthlyRestrictionEnabled ? 'ON' : 'OFF'}`
      );
      notify('Pricing & access saved. Display and checkout now use the new prices.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save pricing & access.', 'error');
    } finally {
      setPricingSaving(false);
    }
  };

  const sections: AdminSection<AdminTab>[] = [
    { id: 'customers', label: t('admin.tabCustomers'), icon: Users, count: usersList.length },
    { id: 'payments', label: t('admin.tabPayments'), icon: CreditCard, count: payments.length },
    { id: 'human-reviews', label: t('admin.tabOrders'), icon: UserRoundCheck, count: humanOrders.length },
    { id: 'requests', label: t('admin.tabRequests'), icon: Inbox, count: requests.length },
    { id: 'reviews', label: t('admin.tabReviews'), icon: Star, count: reviews.length },
    { id: 'blog', label: 'Journal', icon: NotebookPen },
    { id: 'analytics', label: t('admin.tabAnalytics'), icon: BarChart3 },
    { id: 'pricing', label: 'Pricing & Access', icon: Coins },
    { id: 'settings', label: t('admin.tabSettings'), icon: SlidersHorizontal },
    { id: 'audit', label: t('admin.tabAudit'), icon: History, count: auditLogs.length },
  ];

  return (
    <div className="min-h-[60vh] bg-[#fcfafc] text-[#400847]">
      <header className="border-b border-[#eadfeb] bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-5 sm:px-6">
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{t('admin.title')}</h1>
            <p className="mt-1 text-sm text-[#604d63]">Manage customers, pricing and content.</p>
          </div>
          <button type="button" onClick={() => navigate('tools')}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#dfd2e1] bg-white px-3.5 py-2 text-sm font-semibold hover:bg-[#faf5fa]">
            <Wrench className="size-4" aria-hidden="true" />{t('admin.testAllTools')}
          </button>
        </div>
      </header>
      <div className="mx-auto grid max-w-7xl gap-4 px-4 py-5 sm:px-6 lg:grid-cols-[auto_minmax(0,1fr)] lg:gap-6">
        <AdminNavigation sections={sections} active={tab} onChange={setTab} />
        <section className="min-w-0 space-y-4" aria-label={sections.find(({ id }) => id === tab)?.label}>
          {loadError && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">Some admin records could not be loaded. Refresh the page and try again.</p>}
          {tab === 'settings' && integStatus && (!integStatus.excelConfigured || !integStatus.emailConfigured) && (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
              {[
                !integStatus.excelConfigured && 'Request export sync is disconnected.',
                !integStatus.emailConfigured && 'Transactional email is disconnected.',
              ].filter(Boolean).join(' ')}
            </p>
          )}

        {/* Customers & Account Management Tab */}
        {tab === 'customers' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative w-full min-w-0 sm:flex-1 max-w-sm">
                <Search className="w-4 h-4 text-[#5D4B61] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Search customer name, email, or UID..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#400847]/15 text-sm"
                />
              </div>
              <UnifiedSelect
                value={userPlanFilter}
                onChange={setUserPlanFilter}
                aria-label="Filter customers by plan"
                options={[
                  { value: 'All', label: 'All Plans' },
                  { value: 'free', label: 'Free / Credits' },
                  { value: 'business_monthly', label: 'Professional (30d)' },
                  { value: 'business_yearly', label: 'Business (365d)' },
                ]}
              />
            </div>

            {editingUser && (
              <form
                onSubmit={saveUserEdits}
                className="rounded-2xl bg-[#FAF8FB] border-2 border-[#FF5A0A] p-6 space-y-4 shadow-md"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-base text-[#400847]">
                      {t('admin.adjustUser')}: {editingUser.displayName} ({editingUser.email})
                    </h2>
                    <p className="text-[11px] font-mono text-[#5D4B61]">{editingUser.uid}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="text-xs font-semibold text-[#5D4B61] hover:text-[#400847] cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                  <div>
                    <label htmlFor="admin-plan-tier" className="block font-semibold text-[#400847] mb-1">Plan Tier</label>
                    <UnifiedSelect
                      id="admin-plan-tier"
                      value={editingUser.plan}
                      onChange={(v) => setEditingUser({ ...editingUser, plan: v as UserPlanType })}
                      options={[
                        { value: 'free', label: 'Free Starter / Extra Credits' },
                        { value: 'business_monthly', label: 'Professional (30 Days)' },
                        { value: 'business_yearly', label: 'Business (365 Days)' },
                      ]}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-sub-status" className="block font-semibold text-[#400847] mb-1">Timed Status</label>
                    <UnifiedSelect
                      id="admin-sub-status"
                      value={editingUser.subscriptionStatus || 'none'}
                      onChange={(v) =>
                        setEditingUser({
                          ...editingUser,
                          subscriptionStatus: v as SubscriptionStatusType,
                        })
                      }
                      options={['none', 'active', 'cancelled', 'expired'].map((s) => ({ value: s, label: s }))}
                      className="w-full"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#400847] mb-1">Free Credits Total</label>
                    <input
                      type="number"
                      min={0}
                      max={10000}
                      value={editingUser.freeCreditsTotal ?? 5}
                      onChange={(e) =>
                        setEditingUser({ ...editingUser, freeCreditsTotal: Number(e.target.value) })
                      }
                      className="hay-field tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#400847] mb-1">Free Jobs Used</label>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={editingUser.freeJobsUsed ?? 0}
                      onChange={(e) =>
                        setEditingUser({ ...editingUser, freeJobsUsed: Number(e.target.value) })
                      }
                      className="hay-field tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-[#400847] mb-1">Purchased pages</label>
                    <input
                      type="number"
                      min={0}
                      max={1000000}
                      value={editingUser.pageAllowance ?? editingUser.paidCreditsBalance ?? 0}
                      onChange={(e) =>
                        setEditingUser({ ...editingUser, pageAllowance: Number(e.target.value) })
                      }
                      className="hay-field tabular-nums"
                    />
                  </div>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <label className="block font-semibold text-[#400847] mb-1">Expiry ISO Timestamp (optional)</label>
                    <input
                      type="text"
                      value={editingUser.subscriptionExpiresAt || ''}
                      onChange={(e) =>
                        setEditingUser({ ...editingUser, subscriptionExpiresAt: e.target.value })
                      }
                      placeholder="2027-01-01T00:00:00.000Z"
                      className="hay-field font-mono"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    className="px-4 py-2 rounded-xl border border-[#400847]/20 text-xs font-semibold text-[#400847] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={userSaving}
                    className="px-5 py-2 rounded-xl bg-[#400847] text-white text-xs font-semibold cursor-pointer"
                  >
                    {userSaving ? 'Saving…' : t('admin.saveChanges')}
                  </button>
                </div>
              </form>
            )}

            <div className="rounded-2xl bg-white border border-[#400847]/15 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#400847]/10 bg-[#FAF8FB] text-xs uppercase tracking-wider text-[#5D4B61]">
                      <th className="py-3 px-4 font-semibold">Customer</th>
                      <th className="py-3 px-4 font-semibold">Plan &amp; Status</th>
                      <th className="py-3 px-4 font-semibold">Credits</th>
                      <th className="py-3 px-4 font-semibold">Expiry</th>
                      <th className="py-3 px-4 font-semibold">Currency</th>
                      <th className="py-3 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#400847]/10">
                    {filteredUsers.map((u) => {
                      const freeLeft = Math.max(0, (u.freeCreditsTotal ?? 5) - (u.freeJobsUsed ?? 0));
                      return (
                        <tr key={u.uid}>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#400847]">{u.displayName}</p>
                            <p className="text-xs text-[#5D4B61]">{u.email}</p>
                            <p className="text-[10px] font-mono text-[#5D4B61]">{u.uid}</p>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <p className="font-bold text-[#400847]">{({ free: 'Free Starter', business: 'Annual', business_monthly: 'Monthly', business_yearly: 'Annual' })[u.plan] ?? u.plan}</p>
                            <p className="text-[#5D4B61]">{u.subscriptionStatus || 'none'}</p>
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#400847]">
                            {freeLeft} welcome · {u.subscriptionCredits ?? 0} plan credits · {u.pageAllowance ?? u.paidCreditsBalance ?? 0} pages
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#5D4B61]">
                            {formatDate(u.subscriptionExpiresAt)}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#5D4B61]">
                            {u.preferredCurrency || 'INR'}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => { editingUserBaseline.current = u; setEditingUser(u); }}
                              className="px-3 py-1.5 rounded-lg bg-[#FAF8FB] border border-[#400847]/20 text-xs font-semibold text-[#400847] hover:bg-[#E7B0DE]/30 cursor-pointer"
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* Verified Payments & Configured INR Service Rates Tab */}
        {tab === 'payments' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#eadfeb] bg-white px-4 py-3">
              <div>
                <h2 className="font-display font-bold">Stripe Checkout</h2>
                <p className="text-sm text-[#604d63]">{!integStatus ? 'Checking availability…' : integStatus.stripeConfigured
                  ? integStatus.stripeTestMode ? 'Test mode · no real charges' : 'Live mode · settlement in INR'
                  : 'Checkout is unavailable'}</p>
              </div>
              <button type="button" onClick={() => setTab('pricing')} className="rounded-lg border border-[#eadfeb] px-3 py-2 text-sm font-semibold hover:bg-[#faf5fa]">Manage prices</button>
            </div>

            <div className="rounded-2xl bg-white border border-[#400847]/15 overflow-hidden">
              <div className="p-5 border-b border-[#400847]/10 bg-[#FAF8FB] flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-display font-bold text-base text-[#400847]">
                    Payment Transactions ({filteredPayments.length})
                  </h3>
                  <p className="text-xs text-[#5D4B61]">
                    Confirmed Total: <strong className="font-mono text-[#400847]">{formatInrNumber(analyticsSummary.totalConfirmedInr)} INR</strong>
                  </p>
                </div>
                <UnifiedSelect
                  value={payStatusFilter}
                  onChange={(v) => setPayStatusFilter(v as 'All' | PaymentStatusType)}
                  aria-label="Filter payments by status"
                  size="sm"
                  options={[
                    { value: 'All', label: t('admin.allStatuses') },
                    ...PAYMENT_STATUSES.map((st) => ({ value: st, label: st })),
                  ]}
                />              </div>
              {filteredPayments.length === 0 ? (
                <div className="p-8 text-center text-sm text-[#5D4B61]">No payment records match the selected filter.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="border-b border-[#400847]/10 bg-white text-xs uppercase tracking-wider text-[#5D4B61]">
                        <th className="py-3 px-4 font-semibold">Service / Plan</th>
                        <th className="py-3 px-4 font-semibold">User ID</th>
                        <th className="py-3 px-4 font-semibold">Details</th>
                        <th className="py-3 px-4 font-semibold">Date</th>
                        <th className="py-3 px-4 font-semibold">Status Control</th>
                        <th className="py-3 px-4 font-semibold text-right">Amount (INR)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#400847]/10">
                      {filteredPayments.map((pay) => (
                        <tr key={pay.id}>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#400847]">{pay.itemName}</p>
                            <p className="text-[11px] font-mono text-[#5D4B61]">{pay.id}</p>
                            {pay.failureReason && (
                              <p className="text-[11px] text-red-600">{pay.failureReason}</p>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-xs text-[#5D4B61]">{pay.userId}</td>
                          <td className="py-3 px-4 text-xs text-[#5D4B61]">
                            {pay.creditsGranted && pay.creditsGranted > 0
                              ? `+${pay.creditsGranted} credits`
                              : pay.validityLabel || 'One-time INR payment'}
                          </td>
                          <td className="py-3 px-4 text-xs font-mono text-[#5D4B61]">
                            {formatDate(pay.createdAt as { seconds: number } | undefined)}
                          </td>
                          <td className="py-3 px-4">
                            {/^chk_[a-f0-9]{32}$/.test(pay.id) ? (
                              <span className="inline-flex rounded-full bg-[#f2e8f2] px-2.5 py-1 text-xs font-semibold">{pay.status}</span>
                            ) : (
                            <UnifiedSelect
                              value={pay.status}
                              onChange={(v) => updatePaymentStatus(pay, v as PaymentStatusType)}
                              aria-label={`Payment status for ${pay.itemName}`}
                              size="sm"
                              options={PAYMENT_STATUSES.map((st) => ({ value: st, label: st }))}
                            />
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-[#400847] text-right tabular-nums">
                            {typeof pay.amountInr === 'number' ? `${formatInrNumber(pay.amountInr)} INR` : pay.displayAmount}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Customer Requirements Tab */}
        {tab === 'requests' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 flex-1">
                <div className="relative min-w-[220px] flex-1 max-w-xs">
                  <Search className="w-4 h-4 text-[#5D4B61] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={reqSearch}
                    onChange={(e) => setReqSearch(e.target.value)}
                    placeholder="Search name, email, or ID..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#400847]/15 text-sm"
                  />
                </div>
                <UnifiedSelect
                  value={reqCategory}
                  onChange={setReqCategory}
                  aria-label="Filter requests by category"
                  options={[
                    { value: 'All', label: 'All Categories' },
                    ...[
                      'Custom PDF requirement', 'Document repair request', 'Technical support',
                      'Feature suggestion', 'Business enquiry', 'Payment issue', 'Refund request', 'General question',
                    ].map((c) => ({ value: c, label: c })),
                  ]}
                />
                <UnifiedSelect
                  value={reqStatus}
                  onChange={setReqStatus}
                  aria-label="Filter requests by status"
                  options={[
                    { value: 'All', label: 'All Statuses' },
                    ...REQUEST_STATUSES.map((s) => ({ value: s, label: s })),
                  ]}
                />
                <input
                  type="date"
                  value={reqDate}
                  onChange={(e) => setReqDate(e.target.value)}
                  aria-label="Filter requests by date"
                  className="hay-field hay-inline"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={exportRequestsExcel}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#400847] text-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Export .xlsx</span>
                </button>
                <a
                  href="https://onedrive.live.com/"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#400847]/20 bg-white text-[#400847] text-xs font-semibold"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Open OneDrive Workbook</span>
                </a>
              </div>
            </div>

            <div className="space-y-4">
              {filteredRequests.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#400847]/10 p-8 text-center text-sm text-[#5D4B61]">
                  No customer requests match your filters.
                </div>
              ) : (
                filteredRequests.map((reqItem) => (
                  <div key={reqItem.requestId} className="rounded-2xl bg-white border border-[#400847]/10 p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs font-mono text-[#C83D00]">{reqItem.requestId} · {reqItem.category} · Priority: {reqItem.priority}</p>
                        <h2 className="mt-1 font-display font-bold text-lg text-[#400847]">{reqItem.subject}</h2>
                        <p className="text-xs text-[#5D4B61] mt-0.5">
                          {reqItem.customerName} ({reqItem.customerEmail}) · {reqItem.country} · Tool: {reqItem.relatedTool || 'General'} · Attachment: {reqItem.attachmentName}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <UnifiedSelect
                          value={reqItem.status}
                          onChange={async (nextStatus) => {
                            await updateDoc(doc(db, 'customer_requests', reqItem.requestId), {
                              status: nextStatus,
                              updatedAt: serverTimestamp(),
                            });
                            await logAdminAction('UPDATE_REQUEST_STATUS', 'request', reqItem.requestId, `${reqItem.status} -> ${nextStatus}`);
                          }}
                          aria-label={`Status for ${reqItem.requestId}`}
                          size="sm"
                          options={REQUEST_STATUSES.map((s) => ({ value: s, label: s }))}
                        />
                        <button
                          type="button"
                          onClick={() => retrySyncAndEmail(reqItem)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#400847]/20 text-xs font-semibold text-[#400847] hover:bg-[#FAF8FB] cursor-pointer"
                          title="Retry Excel sync & resend notification email"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Sync / Email</span>
                        </button>
                      </div>
                    </div>

                    <p className="text-sm text-[#400847] bg-[#FAF8FB] rounded-xl p-4 whitespace-pre-wrap">
                      {reqItem.requirement}
                    </p>

                    <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between text-xs text-[#5D4B61]">
                      <span>
                        Excel: {reqItem.excelSynced ? 'Synced' : 'Pending/Export'} · Email: {reqItem.emailSent ? 'Sent' : 'Not sent'}
                      </span>
                      <div className="flex items-center gap-2 flex-1 max-w-md">
                        <input
                          type="text"
                          defaultValue={reqItem.adminNotes}
                          placeholder="Add internal admin note & press Enter..."
                          onKeyDown={async (e) => {
                            if (e.key === 'Enter') {
                              const val = (e.target as HTMLInputElement).value;
                              await updateDoc(doc(db, 'customer_requests', reqItem.requestId), {
                                adminNotes: val,
                                updatedAt: serverTimestamp(),
                              });
                              await logAdminAction('UPDATE_REQUEST_NOTE', 'request', reqItem.requestId, val);
                              notify('Admin note saved.', 'success');
                            }
                          }}
                          className="flex-1 rounded-lg border border-[#400847]/15 px-3 py-1.5 text-xs"
                        />
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* Review Moderation Tab */}
        {tab === 'reviews' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <input
                type="search"
                value={revSearch}
                onChange={(e) => setRevSearch(e.target.value)}
                placeholder="Search reviews..."
                className="rounded-xl bg-white border border-[#400847]/15 px-3.5 py-2 text-sm min-w-[220px]"
              />
              <UnifiedSelect
                value={revRating}
                onChange={setRevRating}
                aria-label="Filter reviews by rating"
                options={[
                  { value: 'All', label: 'All Ratings' },
                  ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} Stars` })),
                ]}
              />
            </div>

            <div className="space-y-4">
              {filteredReviews.map((rev) => (
                <div key={rev.id} className="rounded-2xl bg-white border border-[#400847]/10 p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <span className="font-display font-bold text-[#400847]">{rev.displayName}</span>
                      <span className="inline-flex items-center gap-0.5 text-[#C83D00] text-xs font-mono">
                        <Star className="w-3.5 h-3.5 fill-[#FF5A0A]" /> {rev.rating}/5
                      </span>
                      <span className="text-xs font-mono px-2 py-0.5 rounded bg-[#FAF8FB] text-[#400847]">
                        Status: {rev.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await updateDoc(doc(db, 'reviews', rev.id), { status: 'approved' });
                          await logAdminAction('APPROVE_REVIEW', 'review', rev.id, `Approved review by ${rev.displayName}`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        Approve
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await updateDoc(doc(db, 'reviews', rev.id), { status: 'rejected' });
                          await logAdminAction('REJECT_REVIEW', 'review', rev.id, `Rejected review by ${rev.displayName}`);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await deleteDoc(doc(db, 'reviews', rev.id));
                          await logAdminAction('DELETE_REVIEW', 'review', rev.id, `Deleted review "${rev.title}"`);
                        }}
                        className="p-1.5 rounded-lg border border-red-200 text-red-600 cursor-pointer"
                        title="Delete spam review"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="font-semibold text-sm text-[#400847]">{rev.title}</p>
                  <p className="text-sm text-[#5D4B61]">{rev.comment}</p>
                  <div className="flex gap-2 pt-2">
                    <input
                      type="text"
                      value={replyDrafts[rev.id] ?? rev.adminResponse}
                      onChange={(e) => setReplyDrafts((d) => ({ ...d, [rev.id]: e.target.value }))}
                      placeholder="Write official response..."
                      className="flex-1 rounded-lg border border-[#400847]/15 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const text = replyDrafts[rev.id] ?? rev.adminResponse;
                        await updateDoc(doc(db, 'reviews', rev.id), {
                          adminResponse: text,
                        });
                        await logAdminAction('REPLY_REVIEW', 'review', rev.id, text);
                        notify('Response saved.', 'success');
                      }}
                      className="px-3.5 py-1.5 rounded-lg bg-[#400847] text-white text-xs font-semibold cursor-pointer"
                    >
                      Save Reply
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Human Review Orders Tab */}
        {tab === 'human-reviews' && (
          <div className="space-y-4">
            {humanOrders.length === 0 ? (
              <div className="rounded-2xl bg-white border border-[#400847]/10 p-8 text-center text-sm text-[#5D4B61]">
                No human document review orders yet.
              </div>
            ) : (
              humanOrders.map((ord) => (
                <div key={ord.orderId} className="rounded-2xl bg-white border border-[#400847]/10 p-6 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-xs font-mono text-[#C83D00]">
                        {ord.orderId} · Payment: {ord.paymentStatus} ({ord.priceInr ? `${formatInrNumber(ord.priceInr)} INR` : ord.displayAmount})
                      </p>
                      <h3 className="font-display font-bold text-[#400847]">{ord.fileName}</h3>
                      <p className="text-xs text-[#5D4B61]">{ord.customerName} ({ord.customerEmail})</p>
                    </div>
                    <UnifiedSelect
                      value={ord.reviewStatus}
                      onChange={async (nextStatus) => {
                        await updateDoc(doc(db, 'human_review_orders', ord.orderId), {
                          reviewStatus: nextStatus,
                          updatedAt: serverTimestamp(),
                        });
                        await logAdminAction('UPDATE_HUMAN_REVIEW_STATUS', 'human_review', ord.orderId, `${ord.reviewStatus} -> ${nextStatus}`);
                      }}
                      aria-label={`Review status for ${ord.orderId}`}
                      size="sm"
                      options={['Submitted', 'Assigned', 'In Review', 'Completed'].map((st) => ({
                        value: st,
                        label: st,
                      }))}
                    />
                  </div>
                  <p className="text-sm text-[#400847] bg-[#FAF8FB] rounded-xl p-3">{ord.instructions}</p>
                  <div className="flex flex-wrap gap-2">
                    <input
                      type="text"
                      defaultValue={ord.completedSummary}
                      placeholder="Completion summary & deliverable note..."
                      id={`hrv_${ord.orderId}`}
                      className="flex-1 rounded-lg border border-[#400847]/15 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={async () => {
                        const summaryVal = (document.getElementById(`hrv_${ord.orderId}`) as HTMLInputElement)?.value || '';
                        await updateDoc(doc(db, 'human_review_orders', ord.orderId), {
                          reviewStatus: 'Completed',
                          completedSummary: summaryVal,
                          updatedAt: serverTimestamp(),
                        });
                        const idToken = await user.getIdToken();
                        const resp = await fetch('/api/human-review/notify', {
                          method: 'POST',
                          headers: {
                            'Content-Type': 'application/json',
                            Authorization: `Bearer ${idToken}`,
                          },
                          body: JSON.stringify({
                            customerEmail: ord.customerEmail,
                            customerName: ord.customerName,
                            orderId: ord.orderId,
                            fileName: ord.fileName,
                            completedSummary: summaryVal,
                          }),
                        });
                        const d = await resp.json();
                        await logAdminAction('COMPLETE_HUMAN_REVIEW', 'human_review', ord.orderId, `Completed with note: ${summaryVal}`);
                        notify(d.detail || 'Order marked completed.', 'success');
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#C83D00] hover:bg-[#A63200] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Mark Completed &amp; Notify</span>
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* Live Analytics Tab */}
        {tab === 'blog' && <BlogAdminPanel logAdminAction={logAdminAction} />}

        {tab === 'analytics' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                ['Total Registered Users', String(analyticsSummary.totalUsers), Users],
                ['Confirmed Revenue (INR)', `${formatInrNumber(analyticsSummary.totalConfirmedInr)} INR`, BarChart3],
                ['Professional / Business Active', `${analyticsSummary.activePro} / ${analyticsSummary.activeBiz}`, ShieldCheck],
                ['Extra Credit Holders', String(analyticsSummary.creditHolders), Users],
                ['Confirmed Payments', String(analyticsSummary.confirmedCount), ShieldCheck],
                ['Failed / Cancelled Attempts', String(analyticsSummary.failedCount), AlertTriangle],
                ['Open Customer Requests', String(analyticsSummary.openRequests), Mail],
                ['Pending Review Approvals', String(analyticsSummary.pendingReviews), Star],
              ].map(([label, val, Icon]) => {
                const IconComp = Icon as React.ComponentType<{ className?: string }>;
                return (
                  <div key={String(label)} className="rounded-2xl bg-white border border-[#400847]/15 p-5 space-y-2">
                    <div className="flex items-center justify-between text-xs text-[#5D4B61]">
                      <span>{String(label)}</span>
                      <IconComp className="w-4 h-4 text-[#FF5A0A]" />
                    </div>
                    <p className="text-2xl font-display font-extrabold text-[#400847] tabular-nums">{String(val)}</p>
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl bg-white border border-[#400847]/15 p-5">
              <Ga4Panel />
            </div>
          </div>
        )}

        {/* Pricing & Access Control Tab */}
        {tab === 'pricing' && (
          <form onSubmit={savePricingOverrides} className="space-y-6">
            <div className="rounded-xl border border-[#eadfeb] bg-white p-4 sm:p-5 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-start gap-2">
                  <Coins className="w-4 h-4 text-[#C83D00] mt-1" />
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#400847]">
                      Pricing &amp; Access Control
                    </h2>
                    <p className="text-xs text-[#5D4B61] mt-0.5 max-w-2xl">
                      Manage checkout prices, page quantities and access rules. Changes apply after you save.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={resetPricingDraft}
                  className="px-3.5 py-2 rounded-lg border border-[#400847]/20 text-xs font-semibold text-[#400847] hover:bg-[#FAF8FB] cursor-pointer"
                >
                  Reset to defaults
                </button>
              </div>

              {/* Plan, page & free-credit prices */}
              <div className="border-t border-[#eee5ee] pt-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5D4B61]">
                  Plans &amp; Pay-as-you-go
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
                  <div>
                    <label className="block font-semibold text-[#400847] mb-1">
                      Monthly plan (₹)
                    <input
                      type="number"
                      min={0}
                      step={0.01}
                      value={pricingDraft.businessMonthlyPrice}
                      onChange={(e) =>
                        setPricingDraft({ ...pricingDraft, businessMonthlyPrice: pricingNum(e) })
                      }
                      className="hay-field tabular-nums"
                    />
                    </label>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#400847] mb-1">
                      Annual plan (₹)
                    <input
                      type="number"
                      min={0}
                      step={0.01}
                      value={pricingDraft.businessYearlyPrice}
                      onChange={(e) =>
                        setPricingDraft({ ...pricingDraft, businessYearlyPrice: pricingNum(e) })
                      }
                      className="hay-field tabular-nums"
                    />
                    </label>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#400847] mb-1">
                      Pay-as-you-go (₹ per page)
                    <input
                      type="number"
                      min={0}
                      step={0.01}
                      value={pricingDraft.paygPagePrice}
                      onChange={(e) =>
                        setPricingDraft({ ...pricingDraft, paygPagePrice: pricingNum(e) })
                      }
                      className="hay-field tabular-nums"
                    />
                    </label>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#400847] mb-1">
                      Page pack — minimum pages per purchase
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={pricingDraft.paygMinPages}
                      onChange={(e) => {
                        const min = Math.max(1, Math.floor(Number(e.target.value) || 1));
                        setPricingDraft({
                          ...pricingDraft,
                          paygMinPages: min,
                          // Never let the maximum fall below the minimum.
                          paygMaxPages: Math.max(min, pricingDraft.paygMaxPages),
                        });
                      }}
                      className="hay-field tabular-nums"
                    />
                    </label>
                  </div>
                  <div>
                    <label className="block font-semibold text-[#400847] mb-1">
                      Page pack — maximum pages per purchase
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={pricingDraft.paygMaxPages}
                      onChange={(e) =>
                        setPricingDraft({
                          ...pricingDraft,
                          paygMaxPages: Math.max(
                            pricingDraft.paygMinPages,
                            Math.floor(Number(e.target.value) || 1)
                          ),
                        })
                      }
                      className="hay-field tabular-nums"
                    />
                    </label>
                  </div>
                </div>
              </div>

              {/* Credit level costs */}
              <div className="border-t border-[#eee5ee] pt-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5D4B61]">
                  Credit cost per processing level
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                  {CREDIT_LEVEL_ORDER.map((lvl) => (
                    <div key={lvl}>
                      <label className="block font-semibold text-[#400847] mb-1">
                        {CREDIT_LEVELS[lvl].label} ({CREDIT_LEVELS[lvl].cost} cr default)
                      <input
                        type="number"
                        min={0}
                        step={1}
                        value={pricingDraft.creditLevelCosts[lvl]}
                        onChange={(e) =>
                          setPricingDraft({
                            ...pricingDraft,
                            creditLevelCosts: {
                              ...pricingDraft.creditLevelCosts,
                              [lvl]: pricingNum(e),
                            },
                          })
                        }
                        className="hay-field tabular-nums"
                      />
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              {/* Exclusive Intelligence prices */}
              <div className="border-t border-[#eee5ee] pt-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5D4B61]">
                  Exclusive Intelligence tools — price per use (₹)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  {EXCLUSIVE_TOOLS.map((tool) => (
                    <div key={tool.id}>
                      <label className="block font-semibold text-[#400847] mb-1">
                        {tool.itemName}
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={pricingDraft.exclusivePrices[tool.id] ?? tool.priceInr}
                        onChange={(e) =>
                          setPricingDraft({
                            ...pricingDraft,
                            exclusivePrices: {
                              ...pricingDraft.exclusivePrices,
                              [tool.id]: pricingNum(e),
                            },
                          })
                        }
                        className="hay-field tabular-nums"
                      />
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              {/* Repair / human review service prices */}
              <div className="border-t border-[#eee5ee] pt-4 space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#5D4B61]">
                  Repair &amp; specialist services (₹)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                  {ADDON_SERVICES.filter((svc) => svc.itemType !== 'human_review').map((svc) => (
                    <div key={svc.itemType}>
                      <label className="block font-semibold text-[#400847] mb-1">
                        {svc.itemName}
                        {svc.priceConfigurable ? ' · admin-set' : ''}
                      <input
                        type="number"
                        min={0}
                        step={0.01}
                        value={pricingDraft.addonPrices[svc.itemType] ?? svc.priceInr}
                        onChange={(e) =>
                          setPricingDraft({
                            ...pricingDraft,
                            addonPrices: {
                              ...pricingDraft.addonPrices,
                              [svc.itemType]: pricingNum(e),
                            },
                          })
                        }
                        className="hay-field tabular-nums"
                      />
                      </label>
                    </div>
                  ))}
                </div>
              </div>

              <fieldset className="space-y-3 border-t border-[#eee5ee] pt-4">
                <legend className="pr-2 text-xs font-bold uppercase tracking-wide text-[#5D4B61]">Plan credit allocations</legend>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(['monthlyCredits', 'annualCredits'] as const).map((key) => (
                    <label className="text-sm font-semibold" key={key}>
                      {key === 'monthlyCredits' ? 'Monthly processing credits' : 'Annual processing credits'}
                      <input type="number" min={1} max={10000} step={1} required
                        className="hay-field mt-1 tabular-nums" value={pricingDraft[key]}
                        onChange={(event) => setPricingDraft({ ...pricingDraft, [key]: pricingNum(event) })} />
                    </label>
                  ))}
                </div>
                <p className="text-xs text-[#604d63]">New purchases use these allocations. Set plan validity and welcome credits in Platform &amp; Config.</p>
              </fieldset>

              {/* Monthly restriction toggle */}
              <div className="rounded-xl bg-[#FAF8FB] border border-[#400847]/10 p-4 flex flex-wrap items-start justify-between gap-4">
                <div className="max-w-2xl">
                  <p className="text-sm font-semibold text-[#400847]">
                    Restrict the Monthly plan from advanced tool groups
                  </p>
                  <p className="text-xs text-[#5D4B61] mt-0.5">
                    When ON, Monthly subscribers are locked out of Advanced Document Diagnostics and
                    Advanced OCR Suite and see the upgrade-to-Annual message. Turn OFF only if you
                    want Monthly to include those groups.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={pricingDraft.monthlyRestrictionEnabled}
                  onClick={() =>
                    setPricingDraft({
                      ...pricingDraft,
                      monthlyRestrictionEnabled: !pricingDraft.monthlyRestrictionEnabled,
                    })
                  }
                  className={`shrink-0 inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-bold cursor-pointer border transition-colors ${
                    pricingDraft.monthlyRestrictionEnabled
                      ? 'bg-[#400847] text-white border-[#400847]'
                      : 'bg-white text-[#5D4B61] border-[#400847]/25'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full ${
                      pricingDraft.monthlyRestrictionEnabled ? 'bg-[#FF5A0A]' : 'bg-[#9CA3AF]'
                    }`}
                  />
                  {pricingDraft.monthlyRestrictionEnabled ? 'Restricted (ON)' : 'Unrestricted (OFF)'}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="submit"
                  disabled={pricingSaving || !user}
                  className="px-5 py-2.5 rounded-xl bg-[#C83D00] hover:bg-[#A63200] disabled:opacity-60 text-white text-xs font-bold cursor-pointer shadow-sm"
                >
                  {pricingSaving ? 'Saving…' : 'Save pricing & access'}
                </button>
                <span className="text-[11px] text-[#5D4B61]">
                  Prices settle in INR. Existing Stripe sessions keep their original quote.
                </span>
              </div>
            </div>
          </form>
        )}

        {/* Platform Configuration & Excel / Email Settings Tab */}
        {tab === 'settings' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form onSubmit={savePlatformSettings} className="rounded-2xl bg-white border border-[#400847]/15 p-6 space-y-4">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-[#C83D00]" />
                <h2 className="font-display font-bold text-lg text-[#400847]">Platform Limits</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <label className="block font-semibold text-[#400847] mb-1">Free Starter Credits</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={cfgDraft.freeStarterCredits}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, freeStarterCredits: Number(e.target.value) })}
                    className="hay-field tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#400847] mb-1">Standard Max File Size (MB)</label>
                  <input
                    type="number"
                    min={5}
                    max={500}
                    value={cfgDraft.standardMaxFileSizeMb}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, standardMaxFileSizeMb: Number(e.target.value) })}
                    className="hay-field tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#400847] mb-1">Business Max File Size (MB)</label>
                  <input
                    type="number"
                    min={10}
                    max={500}
                    value={cfgDraft.businessMaxFileSizeMb}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, businessMaxFileSizeMb: Number(e.target.value) })}
                    className="hay-field tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#400847] mb-1">Professional Validity (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={cfgDraft.monthlyValidityDays}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, monthlyValidityDays: Number(e.target.value) })}
                    className="hay-field tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#400847] mb-1">Business Validity (Days)</label>
                  <input
                    type="number"
                    min={1}
                    max={1095}
                    value={cfgDraft.yearlyValidityDays}
                    onChange={(e) => setCfgDraft({ ...cfgDraft, yearlyValidityDays: Number(e.target.value) })}
                    className="hay-field tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#400847] mb-1">Optional Maintenance / Global Notice</label>
                <input
                  type="text"
                  maxLength={300}
                  value={cfgDraft.maintenanceNotice}
                  onChange={(e) => setCfgDraft({ ...cfgDraft, maintenanceNotice: e.target.value })}
                  placeholder="Optional notice displayed to administrators or status banner..."
                  className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2 text-sm"
                />
              </div>

              <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#400847] text-white text-sm font-semibold cursor-pointer">
                Save Platform Config
              </button>
            </form>

            <div className="space-y-6">
              <form onSubmit={saveAdminSettings} className="rounded-2xl bg-white border border-[#400847]/15 p-6 space-y-4">
                <h2 className="font-display font-bold text-lg text-[#400847]">Business Notification Settings</h2>
                <div>
                  <label className="block text-xs font-semibold text-[#400847] mb-1">
                    Business Owner Notification Email
                  </label>
                  <input
                    type="email"
                    required
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="Enter your business inbox email"
                    className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <label className="flex items-center gap-2 text-sm text-[#400847] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoNotifyCustomer}
                    onChange={(e) => setAutoNotifyCustomer(e.target.checked)}
                    className="accent-[#FF5A0A]"
                  />
                  <span>Send confirmation emails to customers upon submission</span>
                </label>
                <button type="submit" className="px-5 py-2.5 rounded-xl bg-[#400847] text-white text-sm font-semibold cursor-pointer">
                  Save Notification Settings
                </button>
              </form>

              <div className="rounded-2xl bg-[#FAF8FB] border border-[#400847]/15 p-6 space-y-3 text-xs text-[#5D4B61] leading-relaxed">
                <h2 className="font-display font-bold text-base text-[#400847]">
                  Microsoft OneDrive &amp; Graph API Setup Guide
                </h2>
                <p>1. Register an application in Microsoft Entra ID (Azure AD) and grant <strong>Application</strong> permission <code>Files.ReadWrite.All</code> (with admin consent).</p>
                <p>2. Create a client secret and configure these server environment variables in Settings &gt; Secrets:</p>
                <pre className="p-3 rounded-xl bg-white border border-[#400847]/10 font-mono text-[11px] text-[#400847] overflow-x-auto">
{`MS_TENANT_ID=your-tenant-id
MS_CLIENT_ID=your-app-client-id
MS_CLIENT_SECRET=your-client-secret
MS_USER_ID=owner@yourdomain.com
MS_EXCEL_WORKBOOK_PATH=/DociPDF_Customer_Requirements.xlsx`}
                </pre>
                <p>3. For transactional emails, configure <code>SMTP_HOST</code>, <code>SMTP_PORT</code>, <code>SMTP_USER</code>, <code>SMTP_PASS</code>, <code>SMTP_FROM</code>, and <code>ADMIN_NOTIFICATION_EMAIL</code>.</p>
              </div>
            </div>
          </div>
        )}

        {/* Immutable Audit Logs Tab */}
        {tab === 'audit' && (
          <div className="rounded-2xl bg-white border border-[#400847]/15 overflow-hidden">
            <div className="p-5 border-b border-[#400847]/10 bg-[#FAF8FB] flex items-center gap-2">
              <History className="w-4 h-4 text-[#C83D00]" />
              <h2 className="font-display font-bold text-base text-[#400847]">
                Immutable Admin Audit Logs ({auditLogs.length})
              </h2>
            </div>
            {auditLogs.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#5D4B61]">No admin audit events recorded yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="border-b border-[#400847]/10 bg-white text-xs uppercase tracking-wider text-[#5D4B61]">
                      <th className="py-3 px-4 font-semibold">Timestamp</th>
                      <th className="py-3 px-4 font-semibold">Admin</th>
                      <th className="py-3 px-4 font-semibold">Action</th>
                      <th className="py-3 px-4 font-semibold">Target</th>
                      <th className="py-3 px-4 font-semibold">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#400847]/10">
                    {auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td className="py-3 px-4 font-mono text-xs text-[#5D4B61]">
                          {formatDate(log.createdAt as { seconds: number } | undefined)}
                        </td>
                        <td className="py-3 px-4 text-xs font-medium text-[#400847]">{log.adminEmail}</td>
                        <td className="py-3 px-4 font-mono text-xs font-bold text-[#C83D00]">{log.action}</td>
                        <td className="py-3 px-4 font-mono text-xs text-[#400847]">
                          {log.targetType}: {log.targetId}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#5D4B61]">{log.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        </section>
      </div>
    </div>
  );
};
