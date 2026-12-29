/**
 * Pure string builders for server-delivered SEO markup.
 *
 * Used by `server.ts` to inject metadata, JSON-LD and crawlable body content
 * into the built `index.html`. Must stay free of React/DOM imports.
 */

import {
  SITE_NAME,
  SITE_ORIGIN,
  SITE_OG_IMAGE,
  SITE_LOGO,
  SUPPORT_EMAIL,
  canonicalUrl,
  getSeoPage,
  slugForTool,
  type SeoPage,
} from './routes';
import type { BlogPost } from '../types';
import { TOOL_CATEGORIES, TOOLS_CATALOG } from '../data/toolsCatalog';

const escapeHtml = (value: string): string =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export interface HeadOptions {
  seo: SeoPage | null;
  blogPost?: BlogPost | null;
  /** Absolute canonical URL for this response. */
  canonical: string;
  noindex?: boolean;
  title?: string;
  description?: string;
}

function organisationSchema() {
  return {
    '@type': 'Organization',
    '@id': `${SITE_ORIGIN}/#organization`,
    name: SITE_NAME,
    alternateName: ['Doci PDF', 'DociPDF'],
    url: `${SITE_ORIGIN}/`,
    logo: {
      '@type': 'ImageObject',
      url: SITE_LOGO,
    },
    email: SUPPORT_EMAIL,
  };
}

function websiteSchema() {
  return {
    '@type': 'WebSite',
    '@id': `${SITE_ORIGIN}/#website`,
    url: `${SITE_ORIGIN}/`,
    name: SITE_NAME,
    alternateName: 'Doci PDF',
    description: 'Online PDF tools, document repair, redaction and verification.',
    publisher: { '@id': `${SITE_ORIGIN}/#organization` },
    inLanguage: 'en',
  };
}

function breadcrumbSchema(page: SeoPage) {
  return {
    '@type': 'BreadcrumbList',
    '@id': `${canonicalUrl(page.path)}#breadcrumb`,
    itemListElement: page.breadcrumb.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: canonicalUrl(crumb.path),
    })),
  };
}

function faqSchema(page: SeoPage) {
  if (!page.faqs.length) return null;
  return {
    '@type': 'FAQPage',
    '@id': `${canonicalUrl(page.path)}#faq`,
    mainEntity: page.faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.q,
      acceptedAnswer: { '@type': 'Answer', text: faq.a },
    })),
  };
}

function webPageSchema(page: SeoPage, canonical: string) {
  const type =
    page.schemaType === 'FAQPage'
      ? 'WebPage'
      : page.schemaType === 'AboutPage'
        ? 'AboutPage'
        : page.schemaType === 'ContactPage'
          ? 'ContactPage'
          : 'WebPage';

  const node: Record<string, unknown> = {
    '@type': type,
    '@id': `${canonical}#webpage`,
    url: canonical,
    name: page.title,
    description: page.description,
    isPartOf: { '@id': `${SITE_ORIGIN}/#website` },
    about: { '@id': `${SITE_ORIGIN}/#organization` },
    inLanguage: 'en',
    primaryImageOfPage: { '@type': 'ImageObject', url: SITE_OG_IMAGE },
  };

  if (page.schemaType === 'WebApplication') {
    node.mainEntity = {
      '@type': 'WebApplication',
      name: page.toolId ? `${page.h1}` : SITE_NAME,
      applicationCategory: 'BusinessApplication',
      operatingSystem: 'Any (browser based)',
      url: canonical,
      browserRequirements: 'Requires JavaScript. Works in current Chrome, Edge, Firefox and Safari.',

    };
  }

  return node;
}

export function buildJsonLd(options: HeadOptions): string {
  const { seo, blogPost, canonical } = options;
  const graph: Array<Record<string, unknown>> = [organisationSchema(), websiteSchema()];

  if (seo) {
    graph.push(webPageSchema(seo, canonical));
    graph.push(breadcrumbSchema(seo));
    const faq = faqSchema(seo);
    if (faq) graph.push(faq);
  }

  if (blogPost) {
    graph.push({
      '@type': 'BlogPosting',
      '@id': `${canonical}#article`,
      headline: blogPost.title.slice(0, 110),
      description: blogPost.metaDescription || blogPost.excerpt,
      url: canonical,
      mainEntityOfPage: { '@id': `${canonical}#webpage` },
      image: [blogPost.ogImageUrl || blogPost.coverImageUrl || SITE_OG_IMAGE],
      datePublished: toIsoDate(blogPost.publishedAt) || undefined,
      dateModified: toIsoDate(blogPost.updatedAt) || toIsoDate(blogPost.publishedAt) || undefined,
      author: {
        '@type': 'Person',
        name: blogPost.authorName || SITE_NAME,
      },
      publisher: { '@id': `${SITE_ORIGIN}/#organization` },
      inLanguage: 'en',
      articleSection: blogPost.category || undefined,
      keywords: blogPost.tags?.length ? blogPost.tags.join(', ') : undefined,
      wordCount: blogPost.contentText ? blogPost.contentText.split(/\s+/).filter(Boolean).length : undefined,
    });
  }

  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph });
}

function toIsoDate(value: unknown): string | null {
  if (!value) return null;
  try {
    if (typeof value === 'object' && value !== null && 'seconds' in (value as Record<string, unknown>)) {
      const seconds = Number((value as { seconds: number }).seconds);
      if (Number.isFinite(seconds)) return new Date(seconds * 1000).toISOString();
    }
    const date = new Date(value as string | number | Date);
    if (Number.isNaN(date.getTime())) return null;
    return date.toISOString();
  } catch {
    return null;
  }
}

/** Complete set of <head> tags for a page response. */
export function renderHeadTags(options: HeadOptions): string {
  const { seo, blogPost, canonical, noindex } = options;

  const title =
    options.title ||
    (blogPost
      ? `${blogPost.seoTitle || blogPost.title} | ${SITE_NAME}`
      : seo?.title || `${SITE_NAME} — Every Document. Perfectly Prepared.`);

  const description =
    options.description ||
    (blogPost
      ? blogPost.metaDescription || blogPost.excerpt
      : seo?.description ||
        'Online PDF tools for editing, converting, compressing, repairing and verifying documents.');

  const image = blogPost?.ogImageUrl || blogPost?.coverImageUrl || SITE_OG_IMAGE;
  const type = blogPost ? 'article' : 'website';

  const lines: string[] = [
    `<title>${escapeHtml(title)}</title>`,
    `<meta name="description" content="${escapeHtml(description)}" />`,
    `<link rel="canonical" href="${escapeHtml(canonical)}" />`,
    noindex
      ? '<meta name="robots" content="noindex, nofollow" />'
      : '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />',
    `<meta property="og:type" content="${type}" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    `<meta property="og:title" content="${escapeHtml(title)}" />`,
    `<meta property="og:description" content="${escapeHtml(description)}" />`,
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(image)}" />`,
    '<meta property="og:locale" content="en_IN" />',
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${escapeHtml(title)}" />`,
    `<meta name="twitter:description" content="${escapeHtml(description)}" />`,
    `<meta name="twitter:image" content="${escapeHtml(image)}" />`,
  ];

  if (blogPost) {
    const published = toIsoDate(blogPost.publishedAt);
    const modified = toIsoDate(blogPost.updatedAt) || published;
    if (published) {
      lines.push(`<meta property="article:published_time" content="${published}" />`);
      lines.push(`<meta property="article:modified_time" content="${modified}" />`);
    }
    if (blogPost.authorName) {
      lines.push(`<meta property="article:author" content="${escapeHtml(blogPost.authorName)}" />`);
    }
    if (blogPost.category) {
      lines.push(`<meta property="article:section" content="${escapeHtml(blogPost.category)}" />`);
    }
  }

  lines.push(`<script type="application/ld+json">${buildJsonLd(options)}</script>`);

  return lines.join('\n    ');
}

/** Crawlable HTML body content injected into #root before the app boots. */
export function renderPrerenderBody(seo: SeoPage | null, blogPost?: BlogPost | null): string {
  if (blogPost) {
    return [
      '<div id="docipdf-prerender">',
      '<main>',
      `<p><a href="/">${SITE_NAME}</a> / <a href="/blog">Journal</a></p>`,
      `<h1>${escapeHtml(blogPost.title)}</h1>`,
      `<p>${escapeHtml(blogPost.excerpt)}</p>`,
      `<p>By ${escapeHtml(blogPost.authorName || SITE_NAME)} &middot; ${escapeHtml(
        blogPost.category || 'Document Guide'
      )} &middot; ${Number(blogPost.readingMinutes) || 1} min read</p>`,
      `<article>${escapeHtml(blogPost.contentText || blogPost.excerpt).replace(/\n{2,}/g, '</p><p>')}</article>`,
      '<p><a href="/tools">Browse all PDF tools</a> &middot; <a href="/blog">More guides</a></p>',
      '</main>',
      '</div>',
    ].join('');
  }

  if (!seo) return '';

  const parts = ['<div id="docipdf-prerender">', '<main>'];

  parts.push(
    `<nav aria-label="Breadcrumb"><ol>${seo.breadcrumb
      .map((crumb) =>
        crumb.path === seo.path
          ? `<li>${escapeHtml(crumb.name)}</li>`
          : `<li><a href="${escapeHtml(crumb.path)}">${escapeHtml(crumb.name)}</a></li>`
      )
      .join('')}</ol></nav>`
  );

  parts.push(`<h1>${escapeHtml(seo.h1)}</h1>`);
  parts.push(`<p>${escapeHtml(seo.intro)}</p>`);

  for (const section of seo.sections) {
    parts.push(`<section><h2>${escapeHtml(section.heading)}</h2>`);
    if (section.body) parts.push(`<p>${escapeHtml(section.body)}</p>`);
    if (section.bullets?.length) {
      parts.push(`<ul>${section.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join('')}</ul>`);
    }
    if (section.steps?.length) {
      parts.push(`<ol>${section.steps.map((s) => `<li>${escapeHtml(s)}</li>`).join('')}</ol>`);
    }
    parts.push('</section>');
  }

  if (seo.faqs.length) {
    parts.push('<section><h2>Frequently asked questions</h2>');
    for (const faq of seo.faqs) {
      parts.push(`<h3>${escapeHtml(faq.q)}</h3><p>${escapeHtml(faq.a)}</p>`);
    }
    parts.push('</section>');
  }

  if (seo.page === 'tools') {
    const supported = TOOLS_CATALOG.filter((tool) => tool.supported);
    parts.push('<section><h2>Browse every PDF tool</h2>');
    for (const category of TOOL_CATEGORIES) {
      const tools = supported.filter((tool) => tool.category === category);
      if (!tools.length) continue;
      parts.push(`<h3>${escapeHtml(category)}</h3><ul>${tools.map((tool) =>
        `<li><a href="/${escapeHtml(slugForTool(tool.id))}">${escapeHtml(tool.name)}</a></li>`,
      ).join('')}</ul>`);
    }
    parts.push('</section>');
  }

  if (seo.related.length) {
    parts.push(
      `<nav aria-label="Related pages"><h2>Related</h2><ul>${seo.related
        .map((path) => {
          const related = getSeoPage(path);
          const label = related?.breadcrumb.at(-1)?.name ?? path;
          return `<li><a href="${escapeHtml(path)}">${escapeHtml(label)}</a></li>`;
        })
        .join('')}</ul></nav>`
    );
  }

  parts.push('</main></div>');
  return parts.join('');
}

export { escapeHtml };
