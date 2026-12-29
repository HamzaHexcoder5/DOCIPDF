import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bold,
  Eye,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Pencil,
  Plus,
  Quote,
  Save,
  Search,
  Send,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useApp } from '../context/AppContext';
import { estimateReadingMinutes, htmlToText, sanitizeHtml, slugify } from '../utils/sanitizeHtml';
import type { AdminAuditLog, BlogPost } from '../types';

const CATEGORY_OPTIONS = [
  'Document Guide',
  'PDF Repair',
  'Redaction & Privacy',
  'OCR & Scanning',
  'Conversion',
  'Security',
  'Productivity',
  'Product Updates',
];

const EMPTY_DRAFT: BlogPost = {
  id: '',
  slug: '',
  title: '',
  excerpt: '',
  contentHtml: '',
  contentText: '',
  coverImageUrl: '',
  coverImageAlt: '',
  category: 'Document Guide',
  tags: [],
  authorName: 'DociPDF Editorial',
  authorRole: 'DociPDF Team',
  status: 'draft',
  seoTitle: '',
  metaDescription: '',
  canonicalUrl: '',
  ogImageUrl: '',
  readingMinutes: 1,
  publishedAt: null,
  createdAt: null,
  updatedAt: null,
};

function toMillis(value: unknown): number {
  if (!value) return 0;
  try {
    if (typeof value === 'object' && value !== null && 'seconds' in (value as Record<string, unknown>)) {
      return Number((value as { seconds: number }).seconds) * 1000;
    }
    const t = new Date(value as string).getTime();
    return Number.isNaN(t) ? 0 : t;
  } catch {
    return 0;
  }
}

function formatDate(value: unknown): string {
  const ms = toMillis(value);
  if (!ms) return '—';
  return new Date(ms).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function normalise(id: string, data: Record<string, unknown>): BlogPost {
  return {
    id,
    slug: String(data.slug || id),
    title: String(data.title || ''),
    excerpt: String(data.excerpt || ''),
    contentHtml: String(data.contentHtml || ''),
    contentText: String(data.contentText || ''),
    coverImageUrl: String(data.coverImageUrl || ''),
    coverImageAlt: String(data.coverImageAlt || ''),
    category: String(data.category || 'Document Guide'),
    tags: Array.isArray(data.tags) ? (data.tags as unknown[]).map(String) : [],
    authorName: String(data.authorName || 'DociPDF Editorial'),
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

const inputClass =
  'w-full px-3 py-2 rounded-lg bg-white border border-[#400847]/15 text-sm text-[#230527] focus:outline-none focus:ring-2 focus:ring-[#C83D00]/40';
const labelClass = 'block text-xs font-semibold text-[#400847] mb-1';

export const BlogAdminPanel: React.FC<{
  logAdminAction: (
    action: string,
    targetType: AdminAuditLog['targetType'],
    targetId: string,
    details: string
  ) => Promise<void>;
}> = ({ logAdminAction }) => {
  const { notify } = useApp();
  const [posts, setPosts] = useState<BlogPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<BlogPost | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'draft' | 'published'>('all');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<BlogPost | null>(null);
  const [slugLocked, setSlugLocked] = useState(true);
  const editorRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(
      query(collection(db, 'blog_posts'), orderBy('updatedAt', 'desc')),
      (snap) => {
        setPosts(snap.docs.map((d) => normalise(d.id, d.data() as Record<string, unknown>)));
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        setError('Could not load articles. Check that the blog_posts security rules are published.');
        handleFirestoreError(err, OperationType.LIST, 'blog_posts');
      }
    );
    return () => unsub();
  }, []);

  const filtered = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return posts.filter((p) => {
      const statusOk = statusFilter === 'all' || p.status === statusFilter;
      const textOk =
        !needle ||
        p.title.toLowerCase().includes(needle) ||
        p.slug.toLowerCase().includes(needle) ||
        p.category.toLowerCase().includes(needle);
      return statusOk && textOk;
    });
  }, [posts, search, statusFilter]);

  const stats = useMemo(
    () => ({
      total: posts.length,
      published: posts.filter((p) => p.status === 'published').length,
      drafts: posts.filter((p) => p.status === 'draft').length,
    }),
    [posts]
  );

  const startNew = () => {
    setError('');
    setSlugLocked(false);
    setEditing({ ...EMPTY_DRAFT, id: `post_${Date.now()}_${Math.random().toString(36).slice(2, 7)}` });
    setTagInput('');
    setPreviewOpen(false);
  };

  const startEdit = (post: BlogPost) => {
    setError('');
    setSlugLocked(true);
    setEditing({ ...post });
    setTagInput(post.tags.join(', '));
    setPreviewOpen(false);
  };

  const cancelEdit = () => {
    setEditing(null);
    setError('');
    setPreviewOpen(false);
  };

  const insertAtCursor = (before: string, after = '', placeholder = '') => {
    if (!editing) return;
    const el = editorRef.current;
    const html = editing.contentHtml;
    if (!el) {
      setEditing({ ...editing, contentHtml: `${html}${before}${placeholder}${after}` });
      return;
    }
    const start = el.selectionStart ?? html.length;
    const end = el.selectionEnd ?? html.length;
    const selected = html.slice(start, end) || placeholder;
    const next = `${html.slice(0, start)}${before}${selected}${after}${html.slice(end)}`;
    setEditing({ ...editing, contentHtml: next });
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + before.length + selected.length;
      el.setSelectionRange(pos, pos);
    });
  };

  const validate = (draft: BlogPost): string | null => {
    if (draft.title.trim().length < 3) return 'Title must be at least 3 characters.';
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.slug)) {
      return 'Slug may only contain lowercase letters, numbers and single hyphens.';
    }
    if (draft.excerpt.trim().length < 20) return 'Write an excerpt of at least 20 characters.';
    if (htmlToText(draft.contentHtml).length < 50) return 'Article body is too short — add at least a paragraph.';
    if (draft.authorName.trim().length < 1) return 'Author name is required.';
    return null;
  };

  const persist = async (draft: BlogPost, status: BlogPost['status']) => {
    setError('');
    const sanitized: BlogPost = {
      ...draft,
      status,
      slug: draft.slug.trim(),
      title: draft.title.trim(),
      excerpt: draft.excerpt.trim(),
      contentHtml: sanitizeHtml(draft.contentHtml),
      contentText: htmlToText(draft.contentHtml),
      seoTitle: (draft.seoTitle || draft.title).trim().slice(0, 160),
      metaDescription: (draft.metaDescription || draft.excerpt).trim().slice(0, 320),
      canonicalUrl: draft.canonicalUrl || `https://docipdf.com/blog/${draft.slug.trim()}`,
      ogImageUrl: draft.ogImageUrl || draft.coverImageUrl,
      tags: draft.tags.slice(0, 12),
      readingMinutes: estimateReadingMinutes(htmlToText(draft.contentHtml)),
    };

    const problem = validate(sanitized);
    if (problem) {
      setError(problem);
      return;
    }

    const duplicate = posts.find((p) => p.slug === sanitized.slug && p.id !== sanitized.id);
    if (duplicate) {
      setError(`The slug "${sanitized.slug}" is already used by "${duplicate.title}".`);
      return;
    }

    setSaving(true);
    try {
      const ref = doc(db, 'blog_posts', sanitized.id);
      const existing = posts.find((p) => p.id === sanitized.id);
      const payload: Record<string, unknown> = {
        id: sanitized.id,
        slug: sanitized.slug,
        title: sanitized.title,
        excerpt: sanitized.excerpt,
        contentHtml: sanitized.contentHtml,
        contentText: sanitized.contentText,
        coverImageUrl: sanitized.coverImageUrl,
        coverImageAlt: sanitized.coverImageAlt,
        category: sanitized.category,
        tags: sanitized.tags,
        authorName: sanitized.authorName,
        authorRole: sanitized.authorRole,
        status: sanitized.status,
        seoTitle: sanitized.seoTitle,
        metaDescription: sanitized.metaDescription,
        canonicalUrl: sanitized.canonicalUrl,
        ogImageUrl: sanitized.ogImageUrl,
        readingMinutes: sanitized.readingMinutes,
        updatedAt: serverTimestamp(),
      };

      if (!existing) {
        payload.createdAt = serverTimestamp();
        if (sanitized.status === 'published') payload.publishedAt = serverTimestamp();
        await setDoc(ref, payload);
      } else {
        // Preserve the original publication timestamp across later edits.
        if (existing.publishedAt) payload.publishedAt = existing.publishedAt;
        else if (sanitized.status === 'published') payload.publishedAt = serverTimestamp();
        await updateDoc(ref, payload);
      }

      await logAdminAction(
        sanitized.status === 'published' ? 'blog.publish' : 'blog.save_draft',
        'blog',
        sanitized.id,
        `${sanitized.title} (/${sanitized.slug})`
      );

      notify(
        sanitized.status === 'published' ? 'Article published.' : 'Draft saved.',
        'success'
      );
      setEditing({ ...sanitized, status: sanitized.status });
    } catch (err) {
      setError(
        err instanceof Error
          ? `Could not save the article: ${err.message}`
          : 'Could not save the article.'
      );
    } finally {
      setSaving(false);
    }
  };

  const removePost = async (post: BlogPost) => {
    try {
      await deleteDoc(doc(db, 'blog_posts', post.id));
      await logAdminAction('blog.delete', 'blog', post.id, post.title);
      notify('Article deleted.', 'success');
      setConfirmDelete(null);
      if (editing?.id === post.id) setEditing(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not delete the article.', 'error');
    }
  };

  const toggleStatus = async (post: BlogPost) => {
    const next: BlogPost['status'] = post.status === 'published' ? 'draft' : 'published';
    try {
      const payload: Record<string, unknown> = { status: next, updatedAt: serverTimestamp() };
      if (next === 'published' && !post.publishedAt) payload.publishedAt = serverTimestamp();
      await updateDoc(doc(db, 'blog_posts', post.id), payload);
      await logAdminAction(
        next === 'published' ? 'blog.publish' : 'blog.unpublish',
        'blog',
        post.id,
        post.title
      );
      notify(next === 'published' ? 'Article published.' : 'Article moved to drafts.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not update the article.', 'error');
    }
  };

  /* ----------------------------- editor ----------------------------- */

  if (editing) {
    const previewHtml = sanitizeHtml(editing.contentHtml);
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-lg text-[#400847]">
              {posts.some((p) => p.id === editing.id) ? 'Edit article' : 'New article'}
            </h2>
            <p className="text-xs text-[#5D4B61] mt-0.5">
              Content is sanitized before saving. Drafts are never public and never appear in the sitemap.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setPreviewOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#400847]/20 text-xs font-semibold text-[#400847] hover:bg-[#FAF8FB] cursor-pointer"
            >
              <Eye className="w-4 h-4" /> {previewOpen ? 'Hide preview' : 'Preview'}
            </button>
            <button
              type="button"
              onClick={cancelEdit}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#400847]/20 text-xs font-semibold text-[#400847] hover:bg-[#FAF8FB] cursor-pointer"
            >
              <Undo2 className="w-4 h-4" /> Back to list
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void persist(editing, 'draft')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#400847] text-white text-xs font-semibold hover:bg-[#2E0533] disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" /> Save draft
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void persist(editing, 'published')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#C83D00] text-white text-xs font-semibold hover:bg-[#A63200] disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" /> Publish
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 p-4 flex items-start gap-2 text-sm text-red-900">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <div className="lg:col-span-2 space-y-4">
            <div className="rounded-2xl bg-white border border-[#400847]/15 p-5 space-y-4">
              <div>
                <label htmlFor="blog-title" className={labelClass}>Title</label>
                <input
                  id="blog-title"
                  className={inputClass}
                  value={editing.title}
                  onChange={(e) => {
                    const title = e.target.value;
                    setEditing({
                      ...editing,
                      title,
                      slug: slugLocked ? editing.slug : slugify(title),
                    });
                  }}
                  placeholder="How to repair a corrupted PDF"
                  maxLength={160}
                />
              </div>
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="blog-slug" className={labelClass}>URL slug</label>
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-[#5D4B61] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={slugLocked}
                      onChange={(e) => setSlugLocked(e.target.checked)}
                    />
                    Lock slug
                  </label>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[#5D4B61] whitespace-nowrap">/blog/</span>
                  <input
                    id="blog-slug"
                    className={inputClass}
                    value={editing.slug}
                    onChange={(e) => setEditing({ ...editing, slug: slugify(e.target.value) })}
                    placeholder="how-to-repair-a-corrupted-pdf"
                    maxLength={90}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="blog-excerpt" className={labelClass}>Excerpt</label>
                <textarea
                  id="blog-excerpt"
                  className={`${inputClass} min-h-[70px]`}
                  value={editing.excerpt}
                  onChange={(e) => setEditing({ ...editing, excerpt: e.target.value })}
                  maxLength={400}
                  placeholder="One or two sentences shown on the Journal index and in search results."
                />
                <p className="text-[11px] text-[#5D4B61] mt-1">{editing.excerpt.length}/400</p>
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#400847]/15 p-5 space-y-3">
              <div className="flex flex-wrap items-center gap-1.5 pb-2 border-b border-[#400847]/10">
                {[
                  { icon: Bold, before: '<strong>', after: '</strong>', label: 'Bold', ph: 'bold text' },
                  { icon: Italic, before: '<em>', after: '</em>', label: 'Italic', ph: 'italic text' },
                  { icon: Heading2, before: '<h2>', after: '</h2>', label: 'Heading 2', ph: 'Section heading' },
                  { icon: Heading3, before: '<h3>', after: '</h3>', label: 'Heading 3', ph: 'Sub heading' },
                  { icon: List, before: '<ul>\n  <li>', after: '</li>\n</ul>', label: 'Bullet list', ph: 'List item' },
                  { icon: ListOrdered, before: '<ol>\n  <li>', after: '</li>\n</ol>', label: 'Numbered list', ph: 'Step one' },
                  { icon: Quote, before: '<blockquote>', after: '</blockquote>', label: 'Quote', ph: 'Quoted text' },
                  { icon: Link2, before: '<a href="https://">', after: '</a>', label: 'Link', ph: 'link text' },
                  { icon: ImageIcon, before: '<img src="https://" alt="', after: '" />', label: 'Image', ph: 'describe the image' },
                ].map(({ icon: Icon, before, after, label, ph }) => (
                  <button
                    key={label}
                    type="button"
                    title={label}
                    aria-label={label}
                    onClick={() => insertAtCursor(before, after, ph)}
                    className="p-2 rounded-lg border border-[#400847]/15 text-[#400847] hover:bg-[#FAF8FB] cursor-pointer"
                  >
                    <Icon className="w-4 h-4" />
                  </button>
                ))}
              </div>
              <div>
                <label htmlFor="blog-content" className={labelClass}>
                  Article body (HTML)
                </label>
                <textarea
                  id="blog-content"
                  ref={editorRef}
                  className={`${inputClass} min-h-[420px] font-mono text-[12.5px] leading-relaxed`}
                  value={editing.contentHtml}
                  onChange={(e) => setEditing({ ...editing, contentHtml: e.target.value })}
                  placeholder={'<p>Start writing…</p>\n<h2>A section heading</h2>\n<p>More detail.</p>'}
                />
                <p className="text-[11px] text-[#5D4B61] mt-1">
                  Allowed tags: p, h2–h4, ul, ol, li, strong, em, a, img, blockquote, table, code. Scripts and
                  event handlers are stripped automatically.
                </p>
              </div>
            </div>

            {previewOpen && (
              <div className="rounded-2xl bg-white border-2 border-[#C83D00] p-5 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[#C83D00]">Preview</p>
                <h3 className="font-display font-extrabold text-2xl text-[#400847]">
                  {editing.title || 'Untitled article'}
                </h3>
                <p className="text-sm text-[#5D4B61]">{editing.excerpt}</p>
                <div
                  className="text-sm leading-relaxed text-[#230527] [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-[#400847] [&_h2]:mt-5 [&_h2]:mb-2 [&_h3]:font-semibold [&_h3]:text-[#400847] [&_h3]:mt-4 [&_p]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_a]:text-[#C83D00] [&_a]:underline"
                  dangerouslySetInnerHTML={{ __html: previewHtml }}
                />
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="rounded-2xl bg-white border border-[#400847]/15 p-5 space-y-4">
              <h3 className="font-display font-bold text-sm text-[#400847]">Publishing</h3>
              <div>
                <label htmlFor="blog-status" className={labelClass}>Status</label>
                <select
                  id="blog-status"
                  className={inputClass}
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value as BlogPost['status'] })}
                >
                  <option value="draft">Draft (private)</option>
                  <option value="published">Published (public)</option>
                </select>
              </div>
              <div>
                <label htmlFor="blog-category" className={labelClass}>Category</label>
                <select
                  id="blog-category"
                  className={inputClass}
                  value={editing.category}
                  onChange={(e) => setEditing({ ...editing, category: e.target.value })}
                >
                  {CATEGORY_OPTIONS.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="blog-tags" className={labelClass}>Tags (comma separated)</label>
                <input
                  id="blog-tags"
                  className={inputClass}
                  value={tagInput}
                  onChange={(e) => {
                    setTagInput(e.target.value);
                    setEditing({
                      ...editing,
                      tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 12),
                    });
                  }}
                  placeholder="pdf repair, corrupted files"
                />
              </div>
              <div>
                <label htmlFor="blog-author" className={labelClass}>Author name</label>
                <input
                  id="blog-author"
                  className={inputClass}
                  value={editing.authorName}
                  onChange={(e) => setEditing({ ...editing, authorName: e.target.value })}
                  maxLength={120}
                />
              </div>
              <div>
                <label htmlFor="blog-author-role" className={labelClass}>Author role</label>
                <input
                  id="blog-author-role"
                  className={inputClass}
                  value={editing.authorRole}
                  onChange={(e) => setEditing({ ...editing, authorRole: e.target.value })}
                  maxLength={120}
                  placeholder="DociPDF Team"
                />
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-[#400847]/15 p-5 space-y-4">
              <h3 className="font-display font-bold text-sm text-[#400847]">Featured image</h3>
              <div>
                <label htmlFor="blog-cover" className={labelClass}>Image URL</label>
                <input
                  id="blog-cover"
                  className={inputClass}
                  value={editing.coverImageUrl}
                  onChange={(e) => setEditing({ ...editing, coverImageUrl: e.target.value })}
                  placeholder="https://…"
                />
              </div>
              <div>
                <label htmlFor="blog-cover-alt" className={labelClass}>Alt text</label>
                <input
                  id="blog-cover-alt"
                  className={inputClass}
                  value={editing.coverImageAlt}
                  onChange={(e) => setEditing({ ...editing, coverImageAlt: e.target.value })}
                  maxLength={300}
                  placeholder="Describe the image for screen readers"
                />
              </div>
              {editing.coverImageUrl && (
                <img
                  src={editing.coverImageUrl}
                  alt={editing.coverImageAlt || 'Featured image preview'}
                  className="w-full h-32 object-cover rounded-lg border border-[#400847]/10"
                />
              )}
            </div>

            <div className="rounded-2xl bg-white border border-[#400847]/15 p-5 space-y-4">
              <h3 className="font-display font-bold text-sm text-[#400847]">SEO</h3>
              <div>
                <label htmlFor="blog-seo-title" className={labelClass}>SEO title</label>
                <input
                  id="blog-seo-title"
                  className={inputClass}
                  value={editing.seoTitle}
                  onChange={(e) => setEditing({ ...editing, seoTitle: e.target.value })}
                  maxLength={160}
                  placeholder={editing.title}
                />
                <p className="text-[11px] text-[#5D4B61] mt-1">{(editing.seoTitle || editing.title).length}/60 recommended</p>
              </div>
              <div>
                <label htmlFor="blog-meta-desc" className={labelClass}>Meta description</label>
                <textarea
                  id="blog-meta-desc"
                  className={`${inputClass} min-h-[70px]`}
                  value={editing.metaDescription}
                  onChange={(e) => setEditing({ ...editing, metaDescription: e.target.value })}
                  maxLength={320}
                  placeholder={editing.excerpt}
                />
                <p className="text-[11px] text-[#5D4B61] mt-1">{(editing.metaDescription || editing.excerpt).length}/160 recommended</p>
              </div>
              <div>
                <label htmlFor="blog-og-image" className={labelClass}>Social share image</label>
                <input
                  id="blog-og-image"
                  className={inputClass}
                  value={editing.ogImageUrl}
                  onChange={(e) => setEditing({ ...editing, ogImageUrl: e.target.value })}
                  placeholder="Defaults to the featured image"
                />
              </div>
              <div>
                <label htmlFor="blog-canonical" className={labelClass}>Canonical URL</label>
                <input
                  id="blog-canonical"
                  className={inputClass}
                  value={editing.canonicalUrl}
                  onChange={(e) => setEditing({ ...editing, canonicalUrl: e.target.value })}
                  placeholder={`https://docipdf.com/blog/${editing.slug}`}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  /* ------------------------------ list ------------------------------ */

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-lg text-[#400847]">Journal &amp; blog</h2>
          <p className="text-xs text-[#5D4B61] mt-0.5">
            {stats.total} articles · {stats.published} published · {stats.drafts} drafts
          </p>
        </div>
        <button
          type="button"
          onClick={startNew}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#C83D00] hover:bg-[#A63200] text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" /> New article
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-sm text-amber-950">{error}</div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search className="w-4 h-4 text-[#5D4B61] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search title, slug or category…"
            aria-label="Search articles"
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#400847]/15 text-sm"
          />
        </div>
        <div className="flex gap-1.5">
          {(['all', 'published', 'draft'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer ${
                statusFilter === s
                  ? 'bg-[#400847] text-white border-[#400847]'
                  : 'bg-white text-[#400847] border-[#400847]/15'
              }`}
            >
              {s === 'all' ? 'All' : s === 'published' ? 'Published' : 'Drafts'}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white border border-[#400847]/15 p-8 text-center text-sm text-[#5D4B61]">
          Loading articles…
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl bg-white border border-[#400847]/15 p-10 text-center space-y-3">
          <h3 className="font-display font-bold text-base text-[#400847]">
            {posts.length === 0 ? 'No articles yet' : 'No articles match your filters'}
          </h3>
          <p className="text-sm text-[#5D4B61]">
            {posts.length === 0
              ? 'Create your first article — it appears on /blog as soon as you publish it.'
              : 'Try clearing the search or switching the status filter.'}
          </p>
          {posts.length === 0 && (
            <button
              type="button"
              onClick={startNew}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#C83D00] text-white text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Write the first article
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((post) => (
            <div
              key={post.id}
              className="rounded-xl bg-white border border-[#400847]/15 p-4 flex flex-wrap items-center gap-3"
            >
              <div className="min-w-[200px] flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide ${
                      post.status === 'published'
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border border-amber-200'
                    }`}
                  >
                    {post.status}
                  </span>
                  <span className="text-[11px] text-[#5D4B61]">{post.category}</span>
                </div>
                <p className="mt-1 font-semibold text-sm text-[#400847]">{post.title}</p>
                <p className="text-[11px] text-[#5D4B61] font-mono">/blog/{post.slug}</p>
                <p className="text-[11px] text-[#5D4B61] mt-0.5">
                  Updated {formatDate(post.updatedAt)} · {post.readingMinutes} min read
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => startEdit(post)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#400847]/20 text-[11px] font-semibold text-[#400847] hover:bg-[#FAF8FB] cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => void toggleStatus(post)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#400847]/20 text-[11px] font-semibold text-[#400847] hover:bg-[#FAF8FB] cursor-pointer"
                >
                  {post.status === 'published' ? 'Unpublish' : 'Publish'}
                </button>
                {post.status === 'published' && (
                  <a
                    href={`/blog/${post.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#400847]/20 text-[11px] font-semibold text-[#400847] hover:bg-[#FAF8FB]"
                  >
                    <Eye className="w-3.5 h-3.5" /> View
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setConfirmDelete(post)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-red-200 text-[11px] font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 space-y-4">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
              <div>
                <h3 className="font-display font-bold text-base text-[#400847]">Delete this article?</h3>
                <p className="text-sm text-[#5D4B61] mt-1">
                  “{confirmDelete.title}” will be removed permanently, including its public URL.
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-3.5 py-2 rounded-lg border border-[#400847]/20 text-xs font-semibold text-[#400847] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void removePost(confirmDelete)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
