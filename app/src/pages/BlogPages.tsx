import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowLeft, ArrowRight, CalendarDays, Clock, Tag, User as UserIcon, Share2 } from 'lucide-react';
import { collection, onSnapshot, query, where, orderBy, limit } from 'firebase/firestore';
import { db } from '../firebase';
import { useApp } from '../context/AppContext';
import { HeroAmbientShapes, StaggerItem, StaggerList } from '../components/PageMotion';
import { applyPageMeta } from '../seo/head';
import { SITE_ORIGIN, SITE_NAME } from '../seo/routes';
import { sanitizeHtml } from '../utils/sanitizeHtml';
import type { BlogPost } from '../types';

function toDate(value: unknown): Date | null {
  if (!value) return null;
  try {
    if (typeof value === 'object' && value !== null && 'seconds' in (value as Record<string, unknown>)) {
      return new Date(Number((value as { seconds: number }).seconds) * 1000);
    }
    const d = new Date(value as string | number | Date);
    return Number.isNaN(d.getTime()) ? null : d;
  } catch {
    return null;
  }
}

function formatPostDate(value: unknown): string {
  const d = toDate(value);
  if (!d) return '';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

function normalisePost(id: string, data: Record<string, unknown>): BlogPost {
  return {
    id,
    slug: String(data.slug || id),
    title: String(data.title || 'Untitled'),
    excerpt: String(data.excerpt || ''),
    contentHtml: String(data.contentHtml || ''),
    contentText: String(data.contentText || ''),
    coverImageUrl: String(data.coverImageUrl || ''),
    coverImageAlt: String(data.coverImageAlt || ''),
    category: String(data.category || 'Document Guide'),
    tags: Array.isArray(data.tags) ? (data.tags as unknown[]).map(String) : [],
    authorName: String(data.authorName || 'DociPDF'),
    authorRole: String(data.authorRole || ''),
    status: data.status === 'published' ? 'published' : 'draft',
    seoTitle: String(data.seoTitle || ''),
    metaDescription: String(data.metaDescription || ''),
    canonicalUrl: String(data.canonicalUrl || ''),
    ogImageUrl: String(data.ogImageUrl || ''),
    readingMinutes: Number(data.readingMinutes) || 1,
    publishedAt: data.publishedAt ?? null,
    createdAt: data.createdAt ?? null,
    updatedAt: data.updatedAt ?? null,
  };
}

/* ------------------------------------------------------------------ */
/* Public Journal listing                                              */
/* ------------------------------------------------------------------ */

export const BlogPage: React.FC = () => {
  const { navigate } = useApp();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeCategory, setActiveCategory] = useState('All');
  const [search, setSearch] = useState('');

  useEffect(() => {
    setLoading(true);
    // No composite index is required: status is the only filter and the list
    // is sorted client-side by publication date.
    const q = query(collection(db, 'blog_posts'), where('status', '==', 'published'));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const rows = snap.docs.map((d) => normalisePost(d.id, d.data() as Record<string, unknown>));
        rows.sort((a, b) => (toDate(b.publishedAt)?.getTime() || 0) - (toDate(a.publishedAt)?.getTime() || 0));
        setPosts(rows);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, []);

  const categories = useMemo(() => {
    const set = new Set<string>();
    posts.forEach((p) => p.category && set.add(p.category));
    return ['All', ...Array.from(set)];
  }, [posts]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return posts.filter((p) => {
      const catOk = activeCategory === 'All' || p.category === activeCategory;
      const textOk =
        !needle ||
        p.title.toLowerCase().includes(needle) ||
        p.excerpt.toLowerCase().includes(needle) ||
        p.tags.some((t) => t.toLowerCase().includes(needle));
      return catOk && textOk;
    });
  }, [posts, activeCategory, search]);

  return (
    <div>
      <section className="relative overflow-hidden bg-[#E7B0DE] border-b border-[#400847]/15">
        <HeroAmbientShapes />
        <div className="relative z-10 max-w-5xl mx-auto px-4 sm:px-6 py-10">
          <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#C83D00]">Document Guides</p>
          <h1 className="mt-2 text-3xl sm:text-4xl font-display font-extrabold text-[#400847]">DociPDF Journal</h1>
          <p className="mt-2 text-[#400847]/90 font-medium max-w-2xl">
            Practical guides on PDF reliability, redaction safety, OCR and clean document engineering.
          </p>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="flex flex-wrap items-center gap-3">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search articles…"
            aria-label="Search articles"
            className="min-w-[220px] flex-1 max-w-sm px-3.5 py-2 rounded-xl bg-white border border-[#400847]/15 text-sm text-[#400847]"
          />
          <div className="flex flex-wrap gap-2">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  activeCategory === cat
                    ? 'bg-[#400847] text-white border-[#400847]'
                    : 'bg-white text-[#400847] border-[#400847]/15 hover:border-[#400847]/40'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6" aria-busy="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-48 rounded-2xl bg-white border border-[#400847]/10 animate-pulse" />
            ))}
          </div>
        ) : visible.length === 0 ? (
          <div className="rounded-2xl bg-white border border-[#400847]/10 p-10 text-center space-y-3">
            <h2 className="font-display font-bold text-xl text-[#400847]">
              {posts.length === 0 ? 'No articles published yet' : 'No articles match that search'}
            </h2>
            <p className="text-sm text-[#5D4B61]">
              {posts.length === 0
                ? 'New guides will appear here as soon as they are published.'
                : 'Try a different keyword or category.'}
            </p>
          </div>
        ) : (
          <StaggerList className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {visible.map((post) => (
              <StaggerItem key={post.id}>
                <article className="h-full rounded-2xl bg-white border border-[#400847]/10 overflow-hidden flex flex-col">
                  {post.coverImageUrl && (
                    <img
                      src={post.coverImageUrl}
                      alt={post.coverImageAlt || post.title}
                      loading="lazy"
                      className="w-full h-40 object-cover"
                    />
                  )}
                  <div className="p-6 space-y-3 flex-1 flex flex-col">
                    <p className="text-xs text-[#C83D00] font-semibold">{post.category}</p>
                    <h2 className="font-display font-bold text-lg text-[#400847] leading-snug">
                      <a href={`/blog/${post.slug}`} className="hover:underline">
                        {post.title}
                      </a>
                    </h2>
                    <p className="text-sm text-[#5D4B61] leading-relaxed flex-1">{post.excerpt}</p>
                    <div className="flex items-center justify-between pt-2 text-[11px] text-[#5D4B61]">
                      <span>{formatPostDate(post.publishedAt)}</span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {post.readingMinutes} min read
                      </span>
                    </div>
                    <a
                      href={`/blog/${post.slug}`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#C83D00] hover:text-[#A63200]"
                    >
                      Read article <ArrowRight className="w-4 h-4" />
                    </a>
                  </div>
                </article>
              </StaggerItem>
            ))}
          </StaggerList>
        )}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Public article page                                                 */
/* ------------------------------------------------------------------ */

export const BlogPostPage: React.FC = () => {
  const {} = useApp();
  const slug = useMemo(() => {
    const path = window.location.pathname;
    return decodeURIComponent(path.replace(/^\/blog\//, '').replace(/\/+$/, ''));
  }, []);

  const [post, setPost] = useState<BlogPost | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const q = query(
      collection(db, 'blog_posts'),
      where('slug', '==', slug),
      where('status', '==', 'published'),
      limit(1)
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        setPost(snap.empty ? null : normalisePost(snap.docs[0].id, snap.docs[0].data() as Record<string, unknown>));
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => unsub();
  }, [slug]);

  useEffect(() => {
    if (!post) return;
    applyPageMeta({
      path: `/blog/${post.slug}`,
      title: `${post.seoTitle || post.title} | ${SITE_NAME}`,
      description: post.metaDescription || post.excerpt,
      blogPost: post,
    });
  }, [post]);

  const safeHtml = useMemo(() => sanitizeHtml(post?.contentHtml || ''), [post?.contentHtml]);

  const shareUrl = `${SITE_ORIGIN}/blog/${slug}`;

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16" aria-busy="true">
        <div className="h-8 w-2/3 rounded bg-[#400847]/10 animate-pulse mb-4" />
        <div className="h-4 w-full rounded bg-[#400847]/10 animate-pulse mb-2" />
        <div className="h-4 w-5/6 rounded bg-[#400847]/10 animate-pulse" />
      </div>
    );
  }

  if (!post) {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-16">
        <div className="rounded-2xl bg-white border border-[#400847]/15 p-8 text-center space-y-4">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-[#C83D00]">Article not found</p>
          <h1 className="text-2xl font-display font-extrabold text-[#400847]">
            We could not find that article
          </h1>
          <p className="text-sm text-[#5D4B61]">
            The article may have been unpublished or the link may be incorrect.
          </p>
          <a
            href="/blog"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white text-sm font-semibold"
          >
            <ArrowLeft className="w-4 h-4" /> Back to the Journal
          </a>
        </div>
      </div>
    );
  }

  return (
    <div>
      <section className="bg-[#E7B0DE] border-b border-[#400847]/15">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10 space-y-4">
          <nav aria-label="Breadcrumb" className="text-xs font-semibold text-[#400847]/70">
            <a href="/" className="hover:underline">Home</a>
            <span className="mx-2">/</span>
            <a href="/blog" className="hover:underline">Journal</a>
            <span className="mx-2">/</span>
            <span>{post.category}</span>
          </nav>
          <h1 className="text-3xl sm:text-4xl font-display font-extrabold text-[#400847] leading-tight">
            {post.title}
          </h1>
          <p className="text-[#400847]/85 font-medium leading-relaxed">{post.excerpt}</p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#400847]/75 pt-1">
            <span className="inline-flex items-center gap-1.5">
              <UserIcon className="w-3.5 h-3.5" /> {post.authorName}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <CalendarDays className="w-3.5 h-3.5" /> {formatPostDate(post.publishedAt)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" /> {post.readingMinutes} min read
            </span>
          </div>
        </div>
      </section>

      <article className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        {post.coverImageUrl && (
          <img
            src={post.coverImageUrl}
            alt={post.coverImageAlt || post.title}
            className="w-full rounded-2xl border border-[#400847]/10 mb-8"
          />
        )}
        <div
          className="blog-content prose prose-slate max-w-none text-[#230527] leading-relaxed
            [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-extrabold [&_h2]:text-[#400847] [&_h2]:mt-8 [&_h2]:mb-3
            [&_h3]:font-display [&_h3]:text-xl [&_h3]:font-bold [&_h3]:text-[#400847] [&_h3]:mt-6 [&_h3]:mb-2
            [&_p]:my-4 [&_ul]:list-disc [&_ul]:pl-6 [&_ul]:my-4 [&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:my-4
            [&_li]:my-1.5 [&_a]:text-[#C83D00] [&_a]:underline [&_strong]:font-semibold
            [&_img]:rounded-xl [&_img]:my-6 [&_blockquote]:border-l-4 [&_blockquote]:border-[#E7B0DE] [&_blockquote]:pl-4 [&_blockquote]:italic"
          dangerouslySetInnerHTML={{ __html: safeHtml }}
        />

        {post.tags.length > 0 && (
          <div className="mt-10 flex flex-wrap items-center gap-2">
            <Tag className="w-4 h-4 text-[#5D4B61]" />
            {post.tags.map((tag) => (
              <span key={tag} className="px-2.5 py-1 rounded-full bg-[#E7B0DE]/40 text-xs font-semibold text-[#400847]">
                {tag}
              </span>
            ))}
          </div>
        )}

        <div className="mt-10 rounded-2xl bg-[#FAF8FB] border border-[#400847]/10 p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[#400847]">Found this useful?</p>
            <p className="text-xs text-[#5D4B61]">Browse the full DociPDF toolkit.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="/tools"
              className="px-4 py-2 rounded-xl bg-[#C83D00] hover:bg-[#A63200] text-white text-sm font-semibold"
            >
              All PDF tools
            </a>
            <a
              href="/blog"
              className="px-4 py-2 rounded-xl border border-[#400847]/20 text-[#400847] text-sm font-semibold"
            >
              More articles
            </a>
          </div>
        </div>

        <div className="mt-6 flex items-center gap-3 text-xs text-[#5D4B61]">
          <Share2 className="w-3.5 h-3.5" />
          <button
            type="button"
            onClick={() => {
              if (navigator.clipboard) void navigator.clipboard.writeText(shareUrl);
            }}
            className="font-semibold hover:text-[#400847] cursor-pointer"
          >
            Copy article link
          </button>
        </div>
      </article>
    </div>
  );
};
