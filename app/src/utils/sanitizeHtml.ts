/**
 * Allow-list HTML sanitizer for blog content.
 *
 * Content is written by administrators, but the dashboard is still a browser
 * form and must never be able to persist scriptable markup (stored XSS).
 * Everything not explicitly allowed is dropped, including event-handler
 * attributes and `javascript:` URLs.
 */

const ALLOWED_TAGS = new Set([
  'p', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'blockquote', 'pre', 'code',
  'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'sub', 'sup',
  'a', 'img', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
  'div', 'span',
]);

const ALLOWED_ATTRS: Record<string, Set<string>> = {
  a: new Set(['href', 'title', 'target', 'rel']),
  img: new Set(['src', 'alt', 'title', 'width', 'height', 'loading']),
  th: new Set(['colspan', 'rowspan', 'scope']),
  td: new Set(['colspan', 'rowspan']),
  '*': new Set(['class']),
};

const VOID_TAGS = new Set(['br', 'hr', 'img']);

function isSafeUrl(value: string, allowMailto = true): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#')) return true;
  if (/^\/(?!\/)/.test(trimmed)) return true;
  if (/^mailto:/i.test(trimmed)) return allowMailto;
  if (/^https?:\/\//i.test(trimmed)) return true;
  return false;
}

function sanitizeNode(node: Node, doc: Document, out: DocumentFragment): void {
  if (node.nodeType === Node.TEXT_NODE) {
    out.appendChild(doc.createTextNode(node.textContent || ''));
    return;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return;

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (tag === 'script' || tag === 'style' || tag === 'iframe' || tag === 'object' || tag === 'embed' || tag === 'form' || tag === 'input' || tag === 'button') {
    return;
  }

  if (!ALLOWED_TAGS.has(tag)) {
    // Unknown wrapper (e.g. <section>): keep its children, drop the tag.
    el.childNodes.forEach((child) => sanitizeNode(child, doc, out));
    return;
  }

  const clean = doc.createElement(tag);
  const allowed = ALLOWED_ATTRS[tag] || new Set<string>();

  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase();
    if (name.startsWith('on') || name === 'style' || name === 'srcdoc') continue;
    if (!allowed.has(name) && !(ALLOWED_ATTRS['*'].has(name))) continue;

    if (name === 'href' || name === 'src') {
      if (!isSafeUrl(attr.value, name === 'href')) continue;
      clean.setAttribute(name, attr.value.trim());
    } else if (name === 'target') {
      if (attr.value === '_blank' || attr.value === '_self') clean.setAttribute(name, attr.value);
    } else if (name === 'rel') {
      clean.setAttribute('rel', 'noopener noreferrer nofollow');
    } else if (name === 'class') {
      // Only our own layout utility classes survive; arbitrary CSS hooks are dropped.
      const safe = attr.value
        .split(/\s+/)
        .filter((c) => /^(docipdf-|blog-)/.test(c))
        .join(' ');
      if (safe) clean.setAttribute('class', safe);
    } else {
      clean.setAttribute(name, attr.value);
    }
  }

  if (tag === 'a') {
    if (!clean.getAttribute('rel')) clean.setAttribute('rel', 'noopener noreferrer');
    const href = clean.getAttribute('href') || '';
    if (/^https?:\/\//i.test(href)) {
      clean.setAttribute('target', '_blank');
      clean.setAttribute('rel', 'noopener noreferrer nofollow');
    }
  }
  if (tag === 'img') {
    clean.setAttribute('loading', 'lazy');
    clean.setAttribute('decoding', 'async');
  }

  if (!VOID_TAGS.has(tag)) {
    el.childNodes.forEach((child) => sanitizeNode(child, doc, out));
  }
  out.appendChild(clean);
}

/** Sanitize untrusted HTML to a safe allow-listed fragment. */
export function sanitizeHtml(dirty: string): string {
  if (!dirty) return '';
  if (typeof DOMParser === 'undefined') {
    return dirty.replace(/<[^>]*script[\s\S]*?<\/[^>]*script>/gi, '').replace(/<[^>]+>/g, '');
  }
  const parser = new DOMParser();
  const parsed = parser.parseFromString(`<body>${dirty}</body>`, 'text/html');
  const doc = document.implementation.createHTMLDocument('');
  const fragment = doc.createDocumentFragment();
  parsed.body.childNodes.forEach((child) => sanitizeNode(child, doc, fragment));
  const container = doc.createElement('div');
  container.appendChild(fragment);
  return container.innerHTML;
}

/** Strip all markup to plain text (used for excerpts, reading time, previews). */
export function htmlToText(html: string): string {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  const parsed = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html');
  return (parsed.body.textContent || '').replace(/\s+/g, ' ').trim();
}

/** Turn a title into a URL-safe slug. */
export function slugify(value: string): string {
  return String(value || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export function estimateReadingMinutes(text: string): number {
  const words = String(text || '').split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 220));
}

/** Escape text for safe interpolation into HTML. */
export function escapeHtml(value: string): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
