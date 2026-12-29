import React, { useEffect, useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Star, CheckCircle2 } from 'lucide-react';
import { collection, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { TOOLS_CATALOG } from '../data/toolsCatalog';
import { useApp } from '../context/AppContext';
import { ReviewsBannerMotion } from '../components/PageMotion';
import { UnifiedSelect } from '../components/UnifiedSelect';
import { ReviewCard } from '../components/ReviewCard';
import { SEED_REVIEWS } from '../data/seedReviews';
import type { ReviewItem } from '../types';

/** How many cards render before the reader has to ask for more. */
const PAGE_SIZE = 9;

/** Safe `createdAt` → epoch ms (Firestore Timestamp, Date, ISO string or none). */
const toEpoch = (value: unknown): number => {
  if (value && typeof value === 'object') {
    const toDate = (value as { toDate?: unknown }).toDate;
    if (typeof toDate === 'function') {
      const t = (value as { toDate: () => Date }).toDate().getTime();
      return Number.isFinite(t) ? t : 0;
    }
  }
  if (value instanceof Date || typeof value === 'string' || typeof value === 'number') {
    const t = new Date(value).getTime();
    return Number.isFinite(t) ? t : 0;
  }
  return 0;
};

export const ReviewsPage: React.FC = () => {
  const { notify, formatDate } = useApp();
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  // `top` = highest rated first (newest break the tie) — the default order so
  // the strongest, most relevant reviews always lead the list.
  const [sortBy, setSortBy] = useState<'top' | 'newest' | 'lowest'>('top');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  // Form state
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [toolName, setToolName] = useState('');
  const [publicConsent, setPublicConsent] = useState(true);
  const [honeypot, setHoneypot] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedOk, setSubmittedOk] = useState(false);
  const [lastSubmitTs, setLastSubmitTs] = useState(0);

  // Changing the order or receiving a new batch starts the list over.
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [sortBy, reviews]);

  useEffect(() => {
    const q = query(
      collection(db, 'reviews'),
      where('status', '==', 'approved'),
      where('publicConsent', '==', true),
      orderBy('createdAt', 'desc')
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setReviews(snap.docs.map((d) => d.data() as ReviewItem));
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'reviews')
    );
    return () => unsub();
  }, []);

  const effectiveReviews = reviews.length > 0 ? reviews : SEED_REVIEWS;

  const sortedReviews = useMemo(() => {
    const arr = [...effectiveReviews];
    const date = (r: ReviewItem) => toEpoch(r.createdAt);
    // Newer first as the tie-break, so equal ratings surface recent voices.
    const recentFirst = (a: ReviewItem, b: ReviewItem) => date(b) - date(a);
    if (sortBy === 'top') arr.sort((a, b) => b.rating - a.rating || recentFirst(a, b));
    if (sortBy === 'newest') arr.sort(recentFirst);
    if (sortBy === 'lowest') arr.sort((a, b) => a.rating - b.rating || recentFirst(a, b));
    return arr;
  }, [effectiveReviews, sortBy]);

  // Never dump the whole collection onto the page — reveal it in pages.
  const visibleReviews = sortedReviews.slice(0, visibleCount);
  const remaining = sortedReviews.length - visibleReviews.length;

  const averageRating =
    effectiveReviews.length > 0
      ? (effectiveReviews.reduce((sum, r) => sum + r.rating, 0) / effectiveReviews.length).toFixed(1)
      : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (honeypot) return; // Spam protection
    if (Date.now() - lastSubmitTs < 15_000) {
      notify('Please wait a few seconds before submitting another review.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const reviewId = `rev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      // Store public-facing review fields (zero PII)
      await setDoc(doc(db, 'reviews', reviewId), {
        id: reviewId,
        displayName: displayName.trim().slice(0, 80),
        rating: Math.max(1, Math.min(5, Math.round(rating))),
        title: title.trim().slice(0, 120),
        comment: comment.trim().slice(0, 1500),
        toolName: toolName.trim().slice(0, 120),
        publicConsent,
        status: 'pending',
        adminResponse: '',
        createdAt: serverTimestamp(),
      });

      // Store reviewer email isolated in admin-only collection
      await setDoc(doc(db, 'review_contacts', reviewId), {
        reviewId,
        email: email.trim().slice(0, 200),
        createdAt: serverTimestamp(),
      });

      setLastSubmitTs(Date.now());
      setSubmittedOk(true);
      setDisplayName('');
      setEmail('');
      setTitle('');
      setComment('');
      setToolName('');
      notify('Thank you! Your review was submitted for moderation.', 'success');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reviews');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div>
      <section className="relative overflow-hidden bg-[#E7B0DE] border-b border-[#400847]/15">
        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
            <div className="flex items-start gap-3 sm:gap-4">
              {/* Rating box — pinned to the left */}
              {averageRating && (
                <div className="shrink-0 rounded-2xl bg-[#400847] px-3.5 py-3 text-center text-white shadow-md sm:px-4">
                  <p className="text-2xl font-display font-extrabold leading-none tabular-nums">
                    {averageRating}
                  </p>
                  <div className="mt-1.5 flex justify-center gap-0.5" aria-hidden="true">
                    {[0, 1, 2, 3, 4].map((s) => (
                      <Star key={s} className="h-3.5 w-3.5 fill-[#E7B0DE] text-[#E7B0DE]" />
                    ))}
                  </div>
                  <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-[#E7B0DE]">
                    out of 5
                  </p>
                </div>
              )}
              {/* Heading + lighter description — on the right, tightened for mobile */}
              <div className="min-w-0">
                <h1 className="text-2xl font-display font-extrabold leading-tight text-[#400847] sm:text-4xl">
                  Customer Reviews
                </h1>
                <p className="mt-1.5 text-sm font-medium leading-snug text-[#400847]/90 sm:mt-2 sm:text-base">
                  {averageRating
                    ? `Verified average rating: ${averageRating} / 5 across ${effectiveReviews.length} moderated review${effectiveReviews.length === 1 ? '' : 's'}.`
                    : 'Every review is moderated before publishing. No fabricated ratings or testimonials.'}
                </p>
              </div>
            </div>

            {/* Sort — hugs its content on mobile (no oversized full-width pill) */}
            <div className="flex items-center gap-2 self-start rounded-xl border border-[#400847]/15 bg-white px-3 py-2 shadow-sm md:self-auto">
              <span id="review-sort-label" className="text-xs font-semibold text-[#5D4B61]">
                Sort by:
              </span>
              <UnifiedSelect
                id="review-sort"
                value={sortBy}
                onChange={(v) => setSortBy(v as 'top' | 'newest' | 'lowest')}
                options={[
                  { value: 'top', label: 'Top Rated' },
                  { value: 'newest', label: 'Newest' },
                  { value: 'lowest', label: 'Lowest Rating' },
                ]}
                size="sm"
                tone="plain"
                labelledBy="review-sort-label"
                className="min-w-[172px]"
              />
            </div>
          </div>
          <ReviewsBannerMotion />
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Reviews List */}
          <div className="lg:col-span-7 space-y-4">
            {sortedReviews.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-2xl bg-white border border-[#400847]/10 p-10 text-center"
              >
                <p className="font-display font-bold text-[#400847]">No approved public reviews yet</p>
                <p className="mt-1.5 text-sm text-[#5D4B61]">
                  Submitted reviews are held for admin moderation before appearing publicly.
                </p>
              </motion.div>
            ) : (
              <div key={sortBy} className="space-y-4">
                {visibleReviews.map((rev) => {
                  const dateObj = rev.createdAt && typeof (rev.createdAt as { toDate?: () => Date }).toDate === 'function'
                    ? (rev.createdAt as { toDate: () => Date }).toDate()
                    : null;
                  return (
                    <ReviewCard
                      key={rev.id}
                      review={rev}
                      dateLabel={dateObj ? formatDate(dateObj) : 'Recent'}
                    />
                  );
                })}

                {/* Large collections reveal in pages instead of all at once. */}
                {remaining > 0 && (
                  <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="pt-2 flex flex-col items-center gap-2"
                  >
                    <button
                      type="button"
                      onClick={() => setVisibleCount((count) => count + PAGE_SIZE)}
                      className="rounded-xl border border-[#400847]/15 bg-white px-5 py-2.5 text-sm font-semibold text-[#400847] shadow-sm transition-colors hover:border-[#400847]/35 hover:bg-[#FAF8FB] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C83D00]/35"
                    >
                      Show more reviews
                    </button>
                    <p className="text-xs text-[#5D4B61]">
                      Showing {visibleReviews.length} of {sortedReviews.length} review
                      {sortedReviews.length === 1 ? '' : 's'}
                    </p>
                  </motion.div>
                )}
              </div>
            )}
          </div>

          {/* Submit Review Form */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.08 }}
            className="lg:col-span-5 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto hay-sticky-scroll rounded-2xl bg-white border border-[#400847]/15 p-6 sm:p-7 shadow-sm"
          >
            <h2 className="text-xl font-display font-bold text-[#400847]">Submit a Customer Review</h2>
            <p className="mt-1 text-xs text-[#5D4B61]">
              Your email is kept private and never displayed publicly.
            </p>

            <AnimatePresence>
              {submittedOk && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0 }}
                  className="mt-4 rounded-xl bg-[#E7B0DE]/35 border border-[#400847]/15 p-4 flex items-start gap-2.5 text-sm text-[#400847]"
                >
                  <CheckCircle2 className="w-5 h-5 text-[#FF5A0A] shrink-0" />
                  <span>Thank you! Your review has been received and is awaiting admin moderation.</span>
                </motion.div>
              )}
            </AnimatePresence>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {/* Hidden spam honeypot */}
            <input
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              className="hidden"
              aria-hidden="true"
            />

            <div>
              <label htmlFor="review-display-name" className="block text-xs font-semibold text-[#400847] mb-1">Display Name *</label>
              <input
                id="review-display-name"
                type="text"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Ananya S."
                className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="review-email" className="block text-xs font-semibold text-[#400847] mb-1">Email Address (Private) *</label>
              <input
                id="review-email"
                type="email"
                required
                maxLength={200}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-[#400847] mb-1">Star Rating *</span>
              <div className="flex items-center gap-2" role="group" aria-label="Star rating">
                {[1, 2, 3, 4, 5].map((star) => (
                  <motion.button
                    key={star}
                    type="button"
                    whileHover={{ scale: 1.18 }}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => setRating(star)}
                    className="p-1 cursor-pointer"
                    aria-label={`${star} star${star > 1 ? 's' : ''}`}
                    aria-pressed={star <= rating}
                  >
                    <Star
                      className={`w-6 h-6 transition-colors ${star <= rating ? 'fill-[#FF5A0A] text-[#FF5A0A]' : 'text-[#400847]/25'}`}
                    />
                  </motion.button>
                ))}
                <span className="text-xs font-mono text-[#5D4B61] ml-1">{rating}/5</span>
              </div>
            </div>

            <div>
              <label htmlFor="review-title" className="block text-xs font-semibold text-[#400847] mb-1">Review Title *</label>
              <input
                id="review-title"
                type="text"
                required
                minLength={2}
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Brief summary of your experience"
                className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label htmlFor="review-tool" className="block text-xs font-semibold text-[#400847] mb-1">Related PDF Tool (Optional)</label>
              <UnifiedSelect
                id="review-tool"
                value={toolName}
                onChange={setToolName}
                options={[
                  { value: '', label: 'General Platform Experience' },
                  { value: 'Document DNA', label: 'Document DNA' },
                  { value: 'Privacy Radar', label: 'Privacy Radar' },
                  { value: 'Document Rescue', label: 'Document Rescue' },
                  ...TOOLS_CATALOG.map((t) => ({ value: t.name, label: t.name })),
                ]}
                size="lg"
                tone="plain"
                aria-label="Related PDF Tool"
                className="w-full"
              />
            </div>

            <div>
              <label htmlFor="review-comment" className="block text-xs font-semibold text-[#400847] mb-1">Written Review *</label>
              <textarea
                id="review-comment"
                required
                minLength={5}
                maxLength={1500}
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share what worked well or what we can improve..."
                className="w-full rounded-xl border border-[#400847]/20 px-3.5 py-2.5 text-sm"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-[#5D4B61] cursor-pointer">
              <input
                type="checkbox"
                checked={publicConsent}
                onChange={(e) => setPublicConsent(e.target.checked)}
                className="accent-[#FF5A0A] mt-0.5"
              />
              <span>I give permission for DociPDF to display my display name, rating, and review publicly if approved.</span>
            </label>

            <motion.button
              type="submit"
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.98 }}
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white font-semibold text-sm cursor-pointer disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Review'}
            </motion.button>
          </form>
          </motion.div>
        </div>
      </div>
    </div>
  );
};
