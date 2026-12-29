import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, Send } from 'lucide-react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { TOOLS_CATALOG } from '../data/toolsCatalog';
import { useApp } from '../context/AppContext';
import { ContactDispatchMotion } from '../components/PageMotion';
import { UnifiedSelect, toOptions } from '../components/UnifiedSelect';
import type { CustomerRequestItem } from '../types';

const CATEGORIES: CustomerRequestItem['category'][] = [
  'Custom PDF requirement',
  'Document repair request',
  'Technical support',
  'Feature suggestion',
  'Business enquiry',
  'Payment issue',
  'Refund request',
  'General question',
];

export const ContactPage: React.FC = () => {
  const { user, notify } = useApp();

  const [customerName, setCustomerName] = useState(user?.displayName || '');
  const [customerEmail, setCustomerEmail] = useState(user?.email || '');

  useEffect(() => {
    if (user?.displayName && !customerName) setCustomerName(user.displayName);
    if (user?.email && !customerEmail) setCustomerEmail(user.email);
  }, [user, customerName, customerEmail]);
  const [country, setCountry] = useState('');
  const [category, setCategory] = useState<CustomerRequestItem['category']>('Custom PDF requirement');
  const [subject, setSubject] = useState('');
  const [requirement, setRequirement] = useState('');
  const [relatedTool, setRelatedTool] = useState('');
  const [priority, setPriority] = useState<CustomerRequestItem['priority']>('Normal');
  const [attachmentName, setAttachmentName] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [confirmation, setConfirmation] = useState<{
    requestId: string;
    excelSynced: boolean;
    excelDetail: string;
    emailSent: boolean;
    emailDetail: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const nameValue = customerName.trim();
    const emailValue = customerEmail.trim();
    const countryValue = country.trim();
    const subjectValue = subject.trim();
    const requirementValue = requirement.trim();

    if (nameValue.length < 2) {
      setFormError('Please enter your name (at least 2 characters).');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(emailValue)) {
      setFormError('Please enter a valid email address, for example name@company.com.');
      return;
    }
    if (countryValue.length < 2) {
      setFormError('Please enter your country.');
      return;
    }
    if (subjectValue.length < 2) {
      setFormError('Please add a short subject.');
      return;
    }
    if (requirementValue.length < 5) {
      setFormError('Please describe your requirement in at least 5 characters.');
      return;
    }

    setSubmitting(true);
    setConfirmation(null);

    const requestId = `REQ-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
    const submittedIso = new Date().toISOString();

    try {
      // 1. Save to Firestore database FIRST so no request is ever lost
      await setDoc(doc(db, 'customer_requests', requestId), {
        requestId,
        userId: user?.uid || '',
        customerName: nameValue.slice(0, 120),
        customerEmail: emailValue.slice(0, 200),
        country: countryValue.slice(0, 100),
        category,
        subject: subjectValue.slice(0, 200),
        requirement: requirementValue.slice(0, 4000),
        relatedTool: relatedTool.trim().slice(0, 120),
        priority,
        attachmentName: (attachmentName || 'None').slice(0, 255),
        status: 'New',
        adminNotes: '',
        excelSynced: false,
        emailSent: false,
        syncDetails: 'Pending integration dispatch',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 2. Trigger backend Microsoft Graph Excel + Transactional Email dispatch
      const resp = await fetch('/api/customer-requests/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          requestId,
          customerName: nameValue,
          customerEmail: emailValue,
          country: countryValue,
          category,
          subject: subjectValue,
          requirement: requirementValue,
          relatedTool: relatedTool || 'General',
          priority,
          attachmentName: attachmentName || 'None',
          submittedAt: submittedIso,
        }),
      });
      const syncData = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        throw new Error(String(syncData.error || 'We could not store your request right now. Please try again.'));
      }

      setConfirmation({
        requestId,
        excelSynced: Boolean(syncData.excelSynced),
        excelDetail: String(syncData.excelDetail || ''),
        emailSent: Boolean(syncData.emailSent),
        emailDetail: String(syncData.emailDetail || ''),
      });

      setSubject('');
      setRequirement('');
      setAttachmentName('');
      notify(`Request ${requestId} received.`, 'success');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'We could not submit your request. Please try again.';
      setFormError(message);
      notify(message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <section className="relative overflow-hidden bg-[#E7B0DE] border-b border-[#400847]/15">
        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
          <div className="max-w-2xl">
            <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-[#400847]">
              Contact &amp; Custom PDF Requirements
            </h1>
            <p className="mt-2 text-[#400847]/90 font-medium">
              Submit a custom PDF workflow request, document repair enquiry, feature suggestion, or support ticket. Every submission receives a unique Request ID.
            </p>
          </div>
          <ContactDispatchMotion />
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">
        <AnimatePresence>
          {confirmation && (
            <motion.div
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-2xl bg-[#E7B0DE]/35 border border-[#400847]/20 p-6 space-y-3"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-[#FF5A0A] shrink-0" />
                <div>
                  <h2 className="font-display font-bold text-lg text-[#400847]">
                    Request Confirmed · <span className="font-mono">{confirmation.requestId}</span>
                  </h2>
                  <p className="text-sm text-[#400847]/85 mt-1">
                    Your requirement has been stored securely in the DociPDF database.
                  </p>
                </div>
              </div>

              <div className="rounded-xl bg-white p-3.5 border border-[#400847]/10 text-xs text-[#400847]">
                <p className="font-semibold">What happens next</p>
                <p className="text-[#5D4B61] mt-0.5">
                  Our team reviews every request and replies by email. Keep your Request ID for reference.
                </p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <motion.form
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          onSubmit={handleSubmit}
          className="rounded-2xl bg-white border border-[#400847]/15 p-6 sm:p-8 shadow-sm space-y-5"
        >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 [&>*]:min-w-0">
          <div>
            <label htmlFor="contact-name" className="block text-xs font-semibold text-[#400847] mb-1">Your Name *</label>
            <input
              id="contact-name"
              type="text"
              required
              maxLength={120}
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="contact-email" className="block text-xs font-semibold text-[#400847] mb-1">Email Address *</label>
            <input
              id="contact-email"
              type="email"
              required
              maxLength={200}
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="contact-country" className="block text-xs font-semibold text-[#400847] mb-1">Country *</label>
            <input
              id="contact-country"
              type="text"
              required
              maxLength={100}
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              placeholder="e.g. India, United Kingdom, United States"
              className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="contact-category" className="block text-xs font-semibold text-[#400847] mb-1">Request Category *</label>
            <UnifiedSelect
              id="contact-category"
              value={category}
              onChange={(v) => setCategory(v as CustomerRequestItem['category'])}
              options={CATEGORIES.map((c) => ({ value: c, label: c }))}
              size="lg"
              tone="plain"
              aria-label="Request Category"
              className="w-full"
            />
          </div>
          <div>
            <label htmlFor="contact-tool" className="block text-xs font-semibold text-[#400847] mb-1">Related PDF Tool</label>
            <UnifiedSelect
              id="contact-tool"
              value={relatedTool}
              onChange={setRelatedTool}
              options={[
                { value: '', label: 'General / Not tool-specific' },
                { value: 'Document DNA', label: 'Document DNA' },
                { value: 'Document Rescue', label: 'Document Rescue' },
                { value: 'Privacy Radar', label: 'Privacy Radar' },
                ...TOOLS_CATALOG.map((t) => ({ value: t.name, label: t.name })),
              ]}
              size="lg"
              tone="plain"
              aria-label="Related PDF Tool"
              placeholder="General / Not tool-specific"
              className="w-full"
            />
          </div>
          <div>
            <label htmlFor="contact-priority" className="block text-xs font-semibold text-[#400847] mb-1">Priority</label>
            <UnifiedSelect
              id="contact-priority"
              value={priority}
              onChange={(v) => setPriority(v as CustomerRequestItem['priority'])}
              options={toOptions(['Low', 'Normal', 'High', 'Urgent'])}
              size="lg"
              tone="plain"
              aria-label="Priority"
              className="w-full"
            />
          </div>
        </div>

        <div>
          <label htmlFor="contact-subject" className="block text-xs font-semibold text-[#400847] mb-1">Requirement Subject *</label>
          <input
            id="contact-subject"
            type="text"
            required
            minLength={2}
            maxLength={200}
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Brief title for your requirement"
            className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label htmlFor="contact-requirement" className="block text-xs font-semibold text-[#400847] mb-1">Detailed Requirement *</label>
          <textarea
            id="contact-requirement"
            required
            minLength={5}
            maxLength={4000}
            rows={5}
            value={requirement}
            onChange={(e) => setRequirement(e.target.value)}
            placeholder="Describe your document format, issue, or custom PDF requirement in detail..."
            className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label htmlFor="contact-attachment" className="block text-xs font-semibold text-[#400847] mb-1">Optional Reference Attachment</label>
          <input
            id="contact-attachment"
            type="file"
            accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.txt"
            onChange={(e) => {
              const next = e.target.files?.[0];
              if (!next) {
                setAttachmentName('');
                return;
              }
              if (next.size > 10 * 1024 * 1024) {
                setAttachmentName('');
                e.target.value = '';
                setFormError('Reference attachment must be 10 MB or smaller.');
                return;
              }
              setFormError('');
              setAttachmentName(next.name);
            }}
            className="block w-full min-w-0 text-sm text-[#5D4B61] file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-[#E7B0DE]/50 file:px-3.5 file:py-2 file:text-xs file:font-bold file:text-[#400847] hover:file:bg-[#E7B0DE]"
          />
          {attachmentName && (
            <p className="mt-1 text-xs text-[#400847] font-mono">Attached reference: {attachmentName}</p>
          )}
        </div>

        {formError && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {formError}
          </div>
        )}

        <motion.button
          type="submit"
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          disabled={submitting}
          className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          <span>{submitting ? 'Submitting Requirement...' : 'Submit Customer Requirement'}</span>
        </motion.button>
      </motion.form>
      </div>
    </div>
  );
};
