/**
 * Client-side document head management.
 *
 * The server already delivers correct metadata for every URL, so this module
 * only keeps the head in sync during client-side navigation (and when a blog
 * article loads from Firestore). It never duplicates tags: each managed tag
 * carries `data-seo="managed"` and is replaced, not appended.
 */

import { useEffect } from 'react';
import {
  SITE_NAME,
  SITE_OG_IMAGE,
  canonicalUrl,
  getSeoPage,
  getSeoPageForTool,
  type SeoPage,
} from './routes';
import type { BlogPost } from '../types';

const MANAGED = 'data-seo="managed"';

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

function upsertMeta(selector: string, attrs: Record<string, string>): void {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('data-seo', 'managed');
    document.head.appendChild(el);
  }
  for (const [key, value] of Object.entries(attrs)) {
    el.setAttribute(key, value);
  }
}

function upsertLink(rel: string, href: string): void {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"][data-seo="managed"]`);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    el.setAttribute('data-seo', 'managed');
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function replaceJsonLd(payload: unknown): void {
  const id = 'docipdf-page-jsonld';
  let el = document.getElementById(id) as HTMLScriptElement | null;
  if (!el) {
    el = document.createElement('script');
    el.id = id;
    el.type = 'application/ld+json';
    el.setAttribute('data-seo', 'managed');
    document.head.appendChild(el);
  }
  el.textContent = JSON.stringify(payload);
}

function buildGraph(page: SeoPage | null, canonical: string) {
  const graph: Array<Record<string, unknown>> = [];
  if (!page) return null;
  graph.push({
    '@type': 'WebPage',
    '@id': `${canonical}#webpage`,
    url: canonical,
    name: page.title,
    description: page.description,
    isPartOf: { '@id': 'https://docipdf.com/#website' },
    inLanguage: 'en',
  });
  graph.push({
    '@type': 'BreadcrumbList',
    itemListElement: page.breadcrumb.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: canonicalUrl(crumb.path),
    })),
  });
  if (page.faqs.length) {
    graph.push({
      '@type': 'FAQPage',
      mainEntity: page.faqs.map((faq) => ({
        '@type': 'Question',
        name: faq.q,
        acceptedAnswer: { '@type': 'Answer', text: faq.a },
      })),
    });
  }
  return { '@context': 'https://schema.org', '@graph': graph };
}

export interface PageMetaInput {
  path: string;
  toolId?: string;
  title?: string;
  description?: string;
  noindex?: boolean;
  blogPost?: BlogPost | null;
}

/** Apply metadata for a page and record a GA4 page_view. */
export function applyPageMeta(input: PageMetaInput): void {
  const { path, toolId, blogPost, noindex } = input;
  const seo = toolId ? getSeoPageForTool(toolId) : getSeoPage(path);

  const canonical = blogPost
    ? `https://docipdf.com/blog/${blogPost.slug}`
    : seo
      ? canonicalUrl(seo.path)
      : `https://docipdf.com${path}`;

  const title =
    input.title ||
    (blogPost
      ? `${blogPost.seoTitle || blogPost.title} | ${SITE_NAME}`
      : seo?.title || `${SITE_NAME} — Every Document. Perfectly Prepared.`);

  const description =
    input.description ||
    (blogPost
      ? blogPost.metaDescription || blogPost.excerpt
      : seo?.description || 'Online PDF tools for editing, converting, compressing, repairing and verifying documents.');

  const image = blogPost?.ogImageUrl || blogPost?.coverImageUrl || SITE_OG_IMAGE;

  document.title = title;
  upsertMeta('meta[name="description"]', { name: 'description', content: description });
  upsertMeta('meta[name="robots"]', {
    name: 'robots',
    content: noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large, max-snippet:-1',
  });
  upsertLink('canonical', canonical);

  upsertMeta('meta[property="og:type"]', { property: 'og:type', content: blogPost ? 'article' : 'website' });
  upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name', content: SITE_NAME });
  upsertMeta('meta[property="og:title"]', { property: 'og:title', content: title });
  upsertMeta('meta[property="og:description"]', { property: 'og:description', content: description });
  upsertMeta('meta[property="og:url"]', { property: 'og:url', content: canonical });
  upsertMeta('meta[property="og:image"]', { property: 'og:image', content: image });
  upsertMeta('meta[property="og:locale"]', { property: 'og:locale', content: 'en_IN' });
  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card', content: 'summary_large_image' });
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title', content: title });
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description', content: description });
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image', content: image });

  const graph = blogPost
    ? {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'BlogPosting',
            headline: blogPost.title.slice(0, 110),
            description: blogPost.metaDescription || blogPost.excerpt,
            url: canonical,
            mainEntityOfPage: { '@id': `${canonical}#webpage` },
            image: [image],
            author: { '@type': 'Person', name: blogPost.authorName || SITE_NAME },
            publisher: { '@id': 'https://docipdf.com/#organization' },
            inLanguage: 'en',
            articleSection: blogPost.category || undefined,
            keywords: blogPost.tags?.length ? blogPost.tags.join(', ') : undefined,
          },
        ],
      }
    : buildGraph(seo, canonical);

  if (graph) replaceJsonLd(graph);

  // GA4: the base tag disables the automatic page_view so SPA navigations
  // report exactly one page_view each, with the canonical path.
  if (typeof window.gtag === 'function') {
    window.gtag('event', 'page_view', {
      page_path: new URL(canonical).pathname,
      page_location: canonical,
      page_title: title,
    });
  }
}

/** React hook wrapper — applies metadata whenever the key changes. */
export function usePageMeta(input: PageMetaInput, key: string): void {
  useEffect(() => {
    applyPageMeta(input);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

export { MANAGED };
