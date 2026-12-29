/**
 * Server-side blog feed.
 *
 * The browser reads the Journal from Firestore directly, but the Express
 * server also needs published posts to (a) pre-render article HTML for search
 * engines and (b) build sitemap.xml. There is no Firebase Admin SDK in this
 * deployment, so the server uses the public Firestore REST API with the web
 * API key from `firebase-applet-config.json`.
 *
 * Reads are cached briefly and fail soft: if Firestore is unreachable the site
 * still serves every other page.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { BlogPost } from '../types';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseWebConfig {
  projectId?: string;
  apiKey?: string;
}

function readFirebaseConfig(): FirebaseWebConfig {
  const candidates = [
    path.join(__dirname, 'firebase-applet-config.json'),
    path.join(process.cwd(), 'firebase-applet-config.json'),
    path.join(__dirname, '..', 'firebase-applet-config.json'),
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate)) {
        return JSON.parse(fs.readFileSync(candidate, 'utf-8')) as FirebaseWebConfig;
      }
    } catch {
      // try next candidate
    }
  }
  return {};
}

const config = readFirebaseConfig();
const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || config.projectId || '';
const API_KEY = process.env.FIREBASE_WEB_API_KEY || config.apiKey || '';

const COLLECTION = 'blog_posts';
const CACHE_TTL_MS = 60_000;

interface CacheEntry<T> {
  value: T;
  loadedAt: number;
}

let listCache: CacheEntry<BlogPost[]> | null = null;
let inflight: Promise<BlogPost[]> | null = null;
/** False when the last fetch failed, so callers can tell "no posts" from "unavailable". */
let feedAvailable = true;

interface FirestoreValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  arrayValue?: { values?: FirestoreValue[] };
  mapValue?: { fields?: Record<string, FirestoreValue> };
  nullValue?: null;
}

type FirestoreFields = Record<string, FirestoreValue>;

function decodeValue(value: FirestoreValue): unknown {
  if (!value || typeof value !== 'object') return null;
  if (value.stringValue !== undefined) return value.stringValue;
  if (value.integerValue !== undefined) return Number(value.integerValue);
  if (value.doubleValue !== undefined) return value.doubleValue;
  if (value.booleanValue !== undefined) return value.booleanValue;
  if (value.timestampValue !== undefined) return value.timestampValue;
  if (value.arrayValue) return (value.arrayValue.values || []).map(decodeValue);
  if (value.mapValue) {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value.mapValue.fields || {})) {
      out[key] = decodeValue(val);
    }
    return out;
  }
  return null;
}

function decodeDocument(fields: FirestoreFields | undefined, fallbackId: string): BlogPost {
  const data: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields || {})) {
    data[key] = decodeValue(value);
  }
  const tags = Array.isArray(data.tags) ? (data.tags as unknown[]).map(String) : [];
  return {
    id: String(data.id || fallbackId),
    slug: String(data.slug || fallbackId),
    title: String(data.title || 'Untitled'),
    excerpt: String(data.excerpt || ''),
    contentHtml: String(data.contentHtml || ''),
    contentText: String(data.contentText || ''),
    coverImageUrl: String(data.coverImageUrl || ''),
    coverImageAlt: String(data.coverImageAlt || ''),
    category: String(data.category || 'Document Guide'),
    tags,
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

function baseUrl(): string {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    PROJECT_ID
  )}/databases/(default)/documents/${COLLECTION}`;
}

/** Firestore structured query that only ever returns published posts. */
const PUBLISHED_QUERY = {
  structuredQuery: {
    from: [{ collectionId: COLLECTION }],
    where: {
      fieldFilter: {
        field: { fieldPath: 'status' },
        op: 'EQUAL',
        value: { stringValue: 'published' },
      },
    },
    limit: 200,
  },
};

async function fetchPublishedPosts(): Promise<BlogPost[]> {
  if (!PROJECT_ID || !API_KEY) return [];
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
    PROJECT_ID
  )}/databases/(default)/documents:runQuery?key=${encodeURIComponent(API_KEY)}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(PUBLISHED_QUERY),
      signal: controller.signal,
    });
    if (!response.ok) return [];
    const rows = (await response.json()) as Array<{
      document?: { name?: string; fields?: FirestoreFields };
    }>;
    const posts: BlogPost[] = [];
    for (const row of rows) {
      if (!row.document) continue;
      const id = String(row.document.name || '').split('/').pop() || '';
      posts.push(decodeDocument(row.document.fields, id));
    }
    return posts.filter((p) => p.status === 'published' && Boolean(p.slug));
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

export async function getPublishedPosts(force = false): Promise<BlogPost[]> {
  const now = Date.now();
  if (!force && listCache && now - listCache.loadedAt < CACHE_TTL_MS) {
    return listCache.value;
  }
  if (inflight) return inflight;

  inflight = fetchPublishedPosts()
    .then((posts) => {
      feedAvailable = true;
      listCache = { value: posts, loadedAt: Date.now() };
      return posts;
    })
    .catch(() => {
      feedAvailable = false;
      return listCache?.value || [];
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}

export function isBlogFeedAvailable(): boolean {
  return feedAvailable;
}

export async function getPublishedPostBySlug(slug: string): Promise<BlogPost | null> {
  const clean = String(slug || '').trim().toLowerCase();
  if (!clean) return null;
  const posts = await getPublishedPosts();
  const found = posts.find((p) => p.slug.toLowerCase() === clean);
  if (found) return found;

  // Cache miss (e.g. a post published seconds ago) — retry once against the source.
  const fresh = await getPublishedPosts(true);
  return fresh.find((p) => p.slug.toLowerCase() === clean) || null;
}

export function invalidateBlogCache(): void {
  listCache = null;
}

/** Absolute canonical URL for an article. */
export function blogCanonical(slug: string): string {
  return `https://docipdf.com/blog/${encodeURIComponent(slug)}`;
}
