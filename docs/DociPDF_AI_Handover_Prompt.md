# DociPDF — AI Handover / Continuation Prompt

> **Current local release.** The pricing and admin screens have been redesigned, and Stripe grants are now committed on the server with Firestore. Browser checkout cannot create confirmed payments. This package has not been deployed or validated with live credentials.
>
> **Rollout order.** Seed verified administrator UIDs in Firestore, including the existing owner. Deploy the app and matching rules together, then run Stripe test purchases on staging before enabling live charges. The deployment archive contains the setup steps in `README.md`.
>
> **Superseded instructions.** The sections below describe the earlier build. Its manual confirmation flow, email-based owner exception, and in-memory Stripe fulfillment no longer apply. Confirmed legacy payments and balances need review before live cutover. Welcome-credit allocations now come from Platform & Config, alongside subscription validity. Monthly and Annual credit allocations are configurable in Pricing & Access.


> **How to use this:** paste this whole document into the AI. It is self-contained: it states who the client is, what they asked for, exactly what has already been built and verified, every live URL, where each change lives, what is still blocked, and what the next AI must and must not do. Do not shorten it before sharing — the URL inventory and the "gaps" section are the parts that matter most.

---

## 0. Your role

You are taking over a finished-but-not-yet-deployed production build for **DociPDF (https://docipdf.com)**. Your job is not to restart or redesign — it is to:

1. understand and defend what is already built and verified;
2. complete the **remaining blocked items** (listed in §10 and §11);
3. close the **spec gaps** (listed in §12) when the client confirms;
4. fix the **known security finding** (listed in §9) before any real money moves.

**Repository root:** `D:\QA\hay-pdf (3)` (React 19 + Vite SPA in `src/`, Express server in `server.ts` → compiled to `server.js`, production bundle in `dist/`).
**Production deploy artefact:** `docipdf-deploy.zip` (rebuilt 2026-12-20 22:37, 188 entries, 4,548,886 bytes, no `.map` files) — **not yet uploaded**.
**Backup of the pre-SEO state:** `D:\QA\Documents\DociPDF_Backups\pre-seo-2026-12-20`.
**Change log / rollback doc:** `D:\QA\Documents\DociPDF_GoLive_Handoff.md`.
**Client-facing status report:** `D:\QA\Documents\DociPDF_Status_Report_20Dec2026.md`.

---

## 1. Who the client is and what they wanted

**Client:** Shreya (DociPDF). **Hosting:** Hostinger Premium Web Hosting. **Stack:** Node.js 22 / Express / Firebase (Auth + Firestore) / React + Vite / Gemini AI (server-only). **Domain:** `https://docipdf.com` (registered 2026-12-17, expires 2027-12-17).

The client asked, in full:

1. **Clean, real URLs** — no more `/?page=merge-pdf`. Real paths, real 200s.
2. **Permanent 301 redirects** for every old `?page=` URL and every legacy tool slug — no chains, no loops.
3. **Genuine 404s** for unknown paths (previously every unknown URL returned 200 — a soft-404).
4. **Unique metadata per page** — title, description, canonical, Open Graph, Twitter card — delivered in the **server-sent HTML**, not only after JavaScript runs.
5. **Structured data (JSON-LD)** — `Organization`, `WebSite`, `WebPage`, `BreadcrumbList`, `WebApplication` + `Offer` on tool pages, `FAQPage` where FAQs exist, `BlogPosting` on articles. **No fake reviews, no fake ratings, no invented authors.**
6. **Dynamic sitemap** that is canonical-only, absolute HTTPS, includes new blog posts automatically, and excludes admin/login/dashboard/API/private paths.
7. **Accurate robots.txt**.
8. **Tool landing pages only for tools that actually work** — never advertise a tool that cannot run.
9. **A full blog CMS** — create / edit / draft / preview / publish / unpublish / delete, slugs, excerpt, rich text, images with alt text, categories, tags, author, SEO title, meta description, canonical, OG image, search, filters, and (requested) pagination. Drafts must not leak. Content must be sanitised on save (stored-XSS).
10. **`support@docipdf.com` as a real admin** — ownership verified, admin granted through a database record, backend-enforced. Never grant admin merely because an email matches.
11. **A GA4 dashboard in Admin → Analytics** showing **real** numbers only, with an honest "not connected" state when the Data API credentials are absent. Never invent numbers.
12. **Stripe payments** — test mode first, signature-verified webhooks, idempotent, never grant on a frontend redirect, secrets server-side only, live mode only after the account is verified and the client explicitly authorises it.
13. **Pricing / credits / page-based Pay-as-you-go** exactly as specified in two client PDFs: *DociPDF_Pricing_and_Access_Requirements.pdf* and *DociPDF_Requirements_Combined.pdf* — both in `D:\QA\Documents\`.
14. **Performance** — LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1, Lighthouse 90+ where realistic.
15. **Security** — preserve every existing working feature, design, animation and branding; no regressions; never hardcode credentials; never weaken security to make an integration work.
16. **SEO goal** — rank #1 organically for "DociPDF", "Doci PDF", "DOCIPDF" — by legitimate work only. No doorway pages, no spam links, no fake reviews.

**Explicit "do not" list:** no unnecessary redesign; no redesign of existing animations or branding; no fabricated analytics, payments, users or completed features; never declare something complete without verification.

---

## 2. Current stage — one paragraph

Everything is **built, tested and packaged** and passes on a local production build (port 4614). The only remaining step to make it live is the **hPanel upload of `docipdf-deploy.zip`** — the development network cannot reach Hostinger's upload endpoint. The live site is still on the **previous build**: verified 2026-12-20 — `/pdf-to-powerpoint` returns **200** (should be 404), `/?page=home` returns **200** (should be 301), and `/sitemap.xml` lists **19 old `?page=` URLs** (should be **96 clean URLs**).

Already live in production today: GA4 `G-GQX9V9CEH4`, the Search Console verification meta, HTTPS, HSTS and security headers (deployed 2026-12-20 15:03, 57 s, 0 errors).

---

## 3. The three data sources you must respect

1. `D:\QA\Documents\DociPDF_Pricing_and_Access_Requirements.pdf`
2. `D:\QA\Documents\DociPDF_Requirements_Combined.pdf`
3. The client's checklist `D:\QA\Documents\DociPDF_Client_GoLive_Checklist.pdf`

Both spec PDFs were read in full and implemented as described in §7. The **only** items not yet implemented are listed in §12 — read that section before claiming compliance.

---

## 4. Full URL inventory (all 96 sitemap URLs)

All URLs below are absolute on `https://docipdf.com`, return **200**, have a unique title, unique meta description, canonical equal to their own URL, and `robots: index, follow, max-image-preview:large, max-snippet:-1`.

### 4.1 Static pages (19)

| URL |
|---|
| `https://docipdf.com/` |
| `https://docipdf.com/tools` |
| `https://docipdf.com/pricing` |
| `https://docipdf.com/document-dna` |
| `https://docipdf.com/document-rescue` |
| `https://docipdf.com/privacy-radar` |
| `https://docipdf.com/trust-check` |
| `https://docipdf.com/layout-memory` |
| `https://docipdf.com/how-it-works` |
| `https://docipdf.com/reviews` |
| `https://docipdf.com/contact` |
| `https://docipdf.com/human-review` |
| `https://docipdf.com/about` |
| `https://docipdf.com/faq` |
| `https://docipdf.com/security` |
| `https://docipdf.com/privacy` |
| `https://docipdf.com/terms` |
| `https://docipdf.com/refunds` |
| `https://docipdf.com/blog` |

### 4.2 Tool landing pages (77, grouped)

**Organise & pages (13)**
`/merge-pdf`, `/split-pdf`, `/extract-pages`, `/delete-pages`, `/reorder-pages`, `/duplicate-pages`, `/rotate-pdf`, `/crop-pages`, `/add-page-numbers`, `/add-headers-footers`, `/reverse-pages`, `/remove-blank-pages`, `/extract-selected-pages`

**Convert (13)**
`/pdf-to-word`, `/word-to-pdf`, `/pdf-to-excel`, `/excel-to-pdf`, `/pdf-to-jpg`, `/pdf-to-png`, `/jpg-to-pdf`, `/png-to-pdf`, `/html-to-pdf`, `/text-to-pdf`, `/pdf-to-text`, `/pdf-to-image`, `/pdf-to-grayscale`

**Compress (5)**
`/compress-pdf`, `/compress-low`, `/compress-recommended`, `/compress-high`, `/compress-custom`

**Edit & annotate (8)**
`/edit-pdf`, `/edit-text`, `/add-images`, `/add-shapes`, `/highlight-text`, `/underline-text`, `/add-comments`, `/add-annotations`

**Sign, fill & secure (10)**
`/watermark-pdf`, `/sign-pdf`, `/fill-pdf-forms`, `/add-checkboxes`, `/add-links`, `/add-drawing-tools`, `/redact-pdf`, `/flatten-forms`, `/remove-metadata`, `/inspect-permissions`

**OCR (7)**
`/ocr-pdf`, `/searchable-pdf`, `/extract-text`, `/scanned-pdf-to-word`, `/extract-text-images`, `/multilingual-ocr`, `/review-uncertain-ocr`

**Diagnostics & compare (12)**
`/detect-damaged`, `/check-missing-fonts`, `/detect-blank-pages`, `/detect-duplicate-pages`, `/detect-orientation`, `/detect-unusual-dimensions`, `/check-text-quality`, `/check-image-quality`, `/broken-structure`, `/compare-pdfs`, `/visual-layout-diff`, `/quality-report`

**Info & utilities (9)**
`/metadata-viewer`, `/page-counter`, `/size-checker`, `/info-viewer`, `/add-bookmarks`, `/remove-bookmarks`, `/extract-images`, `/extract-tables`, `/generate-reports`

### 4.3 Private / excluded routes (exist, but must never appear in the sitemap)

`/admin`, `/dashboard`, `/login`, `/register` — these are served with `X-Robots-Tag: noindex, nofollow`, and `robots.txt` disallows `/api/`, `/auth/`, `/admin`, `/dashboard`, `/login`, `/register`.

### 4.4 Unsupported tools — must return **404**, never appear in the sitemap, never get a landing page (6)

`pdf-to-powerpoint`, `powerpoint-to-pdf`, `protect-pdf`, `remove-password`, `add-permissions`, `remove-restrictions`.
(Of the 83 tools in the catalogue, **77 are supported** and 6 are not.)

---

## 5. Redirect map — all verified on the final build

| Request | Result |
|---|---|
| `/?page=home` | **301** → `/` |
| `/?page=pricing` | **301** → `/pricing` |
| `/?page=tool-workspace&tool=merge-pdf` | **301** → `/merge-pdf` |
| `/?page=tool-workspace&tool=add-text` | **301** → `/edit-pdf` |
| `/?page=pricing&highlight=business` | **301** → `/pricing?highlight=business` (`highlight` deliberately preserved) |
| `/rotate-pages` | **301** → `/rotate-pdf` |
| `/ocr-scanned-pdf` | **301** → `/ocr-pdf` |
| `/add-watermarks` | **301** → `/watermark-pdf` |
| `/add-digital-signatures` | **301** → `/sign-pdf` |
| `/merge-pdf/` (trailing slash) | **301** → `/merge-pdf` |
| `/merge-pdf?utm_source=x` | **301** → `/merge-pdf` |
| `Host: www.docipdf.com/merge-pdf` | **301** → `https://docipdf.com/merge-pdf` (single hop) |
| `/nope-xyz` | **404** + `X-Robots-Tag: noindex, nofollow` |
| `/pdf-to-powerpoint` | **404** + `X-Robots-Tag: noindex, nofollow` |
| `/protect-pdf` | **404** + `X-Robots-Tag: noindex, nofollow` |
| `/blog/nonexistent-slug` | **404** + `X-Robots-Tag: noindex, nofollow` |

Slug overrides (tool id → published slug): `add-text` → `edit-pdf`, `rotate-pages` → `rotate-pdf`, `ocr-scanned-pdf` → `ocr-pdf`, `add-watermarks` → `watermark-pdf`, `add-digital-signatures` → `sign-pdf`, `text-to-pdf` → `text-to-pdf`. Every other supported tool publishes at `/<tool.id>`.

**Bug fixed during this work:** `/edit-text` is a real, working tool, but a leftover legacy redirect was sending `edit-text → edit-pdf`, making the tool unreachable **and** putting a 301 URL in the sitemap. Removed, and a **build-time guard** now throws `SEO route conflict: tool "…" is published at /… but /… is also a legacy redirect to /…` if this ever happens again.

---

## 6. Architecture of the build (what was created or updated, and where)

### 6.1 New files

| File | Purpose |
|---|---|
| `src/seo/routes.ts` | Route registry: 19 static pages + 77 supported tool pages, slug overrides, `LEGACY_TOOL_SLUGS`, `legacyPathRedirect`, `hasOnlyTrackingParams`, `staticSitemapEntries`, `canonicalUrl`, `resolvePath`, and the slug/redirect conflict guard. |
| `src/seo/render.ts` | Server-side head tag builder (title, description, canonical, robots, OG, Twitter) and JSON-LD `@graph` (`Organization`, `WebSite`, `WebPage`, `BreadcrumbList`, `WebApplication`, `Offer`, `FAQPage`, `BlogPosting`), plus `renderPrerenderBody`. |
| `src/seo/blogFeed.ts` | Firestore REST feed with 60 s cache — used by the sitemap and by server-side article prerender. |
| `src/seo/head.ts` | Client `applyPageMeta` — sets title/meta on SPA navigation and emits exactly one GA4 `page_view`. |
| `src/utils/sanitizeHtml.ts` | HTML sanitiser applied to blog content on save (stored-XSS protection). |
| `src/pages/BlogPages.tsx` | Public `/blog` list and `/blog/:slug` article page. |
| `src/components/BlogAdminPanel.tsx` | The full admin blog CMS (Journal tab). |
| `src/components/SeoContent.tsx` | Server-prerender content block (breadcrumb, H1, sections, FAQs, related links) — removed on mount. |
| `src/components/Ga4Panel.tsx` | Admin GA4 dashboard — real numbers only, honest "not connected" state. |
| `src/data/pricingCatalog.ts` | Single source of truth for plans, credit levels, exclusive tools, add-ons and page pricing. |
| `src/data/toolAccess.ts` | `creditLevelForTool`, `evaluateToolAccess` — the access/deduction order. |

### 6.2 Modified files

| File | Change |
|---|---|
| `server.ts` | SEO head + body injection per request; real 404 status; `X-Robots-Tag`; dynamic `/sitemap.xml` (96 entries + published blog posts); `/robots.txt`; www→apex 301; all legacy query/path/trailing-slash/tracking-param 301s; `highlight=business` preserved; immutable cache for `/assets/`; **origin-level compression**; Stripe webhook/create-session/confirm/resume; `admins/{uid}` admin check; GA4 report proxy; pricing overrides endpoint; `/api/integrations/status`. |
| `index.html` | Converted into a template with `<!-- SEO_HEAD_START/END -->` and `<!-- SEO_BODY_START/END -->` markers; `#docipdf-prerender` first-paint CSS. |
| `firestore.rules` | Added `blog_posts` rules (public read only when `status == 'published'`, admin-only writes) and `admins/{uid}` handling. **Not yet published to Firebase.** |
| `server.js` | Rebuilt from `server.ts` via `npm run build:server`. |
| `src/App.tsx` | Routing for blog posts, meta effect, prerender cleanup, homepage-only intro, global internal-link interception, `<main>` min-height. |
| `src/context/AppContext.tsx` | Path-based routing. |
| `src/components/Footer.tsx` | Real `<a href>` links + "Popular tools" column. |
| `src/pages/AdminDashboardPage.tsx` | Tabs: customers, payments, human-reviews, requests, reviews, **blog (Journal)**, analytics (includes `<Ga4Panel />`), **pricing (Pricing & Access)**, settings, audit. |
| `src/pages/PricingPage.tsx` | Stripe button + resume handling + page-quantity selector. |
| `src/pages/ToolWorkspacePage.tsx` | Credit cost shown before processing; access gating. |
| `src/types.ts` | `blog-post` / `not-found` routes, `BlogPost`, `blog` audit target, `PricingOverrides`. |
| `src/utils/pdfEngine.ts` | Heavy libraries now load on demand: `loadPdfLib`, `loadPdfJs` (incl. worker URL), `loadXlsx`, `loadDocx`, `loadJsZip`, `loadMammoth`. |

### 6.3 Server endpoints (all in `server.ts`)

Public: `/api/health`, `/api/pricing`, `/api/exchange-rates`, `/api/integrations/status`, `/robots.txt`, `/sitemap.xml`.
Authenticated: `/api/payments/create-checkout`, `/api/payments/stripe/create-session`, `/api/payments/stripe/confirm`, `/api/payments/stripe/resume`, `/api/payments/verify`, `/api/payments/webhook`, `/api/payments/stripe/webhook`, `/api/subscriptions/cancel`, `/api/admin/pricing`, `/api/admin/ga4/report`, `/api/ai/*`, `/api/customer-requests/*`, `/api/human-review/notify`, `/api/cloud/*`.

### 6.4 Environment variables (names only — never commit values)

**Currently set in production (6):** `APP_URL`, `NODE_ENV`, `ADMIN_NOTIFICATION_EMAIL`, `PAYMENT_SIGNING_SECRET`, `PAYMENT_WEBHOOK_SECRET`, `GEMINI_API_KEY`.

**Still needed (none are set):** `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_ALLOW_LIVE` (only after verified authorisation), `GA4_PROPERTY_ID`, `GA4_ACCESS_TOKEN` **or** `GOOGLE_SERVICE_ACCOUNT_JSON`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`. (Optional cloud integrations read `DROPBOX_*`, `ONEDRIVE_*`, `MS_*`.)

**Admin authorisation:** either `ADMIN_EMAIL` (founding owner) **or** a Firestore `admins/{uid}` document read with the caller's own ID token. An email string alone never grants admin.

---

## 7. Pricing, credits and access — exactly what is implemented

Implemented from both spec PDFs in `src/data/pricingCatalog.ts` + `src/data/toolAccess.ts`, and made server-authoritative:

| Item | Value |
|---|---|
| Free Starter | **5 welcome credits** |
| Pay-as-you-go | **₹9.90 per page**, min **10** pages, max **10,000** pages; ₹99 = 10 pages reference |
| Monthly | **₹199** → **100 credits** / **30 days**, manual renewal, no auto-renew |
| Annual | **₹899** → **600 credits** / **365 days**, manual renewal |
| Credit levels | Basic **1**, Standard **2**, Advanced **3**, Intensive **5** |
| Exclusive tools (never in any plan) | Privacy Radar ₹29 · Layout Memory ₹29 · Human Document Review ₹199 · Trust Checker ₹39 · Signature Checker ₹39 |
| Add-on services | Simple Repair ₹49 · Advanced Formatting Repair ₹69 · Document DNA Repair Passport ₹99 · Human Review ₹199 · Document Rescue ₹149 (configurable) |
| Monthly-plan restrictions | Diagnostics: `compare-pdfs`, `visual-layout-diff`, `broken-structure` · OCR: `multilingual-ocr`, `review-uncertain-ocr` |

**Access order enforced by `evaluateToolAccess`:** admin → exclusive purchase → subscription credits → free credits → page allowance. Pages are deducted by **input page count**. Exclusive tools are never covered by credits or a subscription. Deduction happens only after success, never on failure/cancel. Purchased pages survive subscription expiry.

**Admin → Pricing & Access** lets an admin edit, live: page price, min/max pages, monthly and annual prices, free credits, per-level credit costs, exclusive prices, add-on prices, the monthly-restriction toggle, file-size limits, validity days, and the maintenance notice. Saved through admin-only `POST /api/admin/pricing` to the `PRICING_OVERRIDES_FILE`.

**Dashboard shows:** plan, activation date, expiry date, remaining credits, remaining pages, processing history (with CSV export) and downloadable receipts.

---

## 8. Blog CMS and GA4 dashboard

### Blog (Admin → **Journal**; files `src/components/BlogAdminPanel.tsx`, `src/pages/BlogPages.tsx`, `src/seo/blogFeed.ts`, `src/utils/sanitizeHtml.ts`, `firestore.rules`)

- Create, edit, save draft, preview, publish, unpublish, delete.
- Slug (validated, unique), excerpt, rich text, cover image + **alt text**, category, tags, author name + role, reading time.
- SEO title, meta description, canonical, OG image.
- Search and status filter (all / published / drafts).
- Content is sanitised on save — stored-XSS protection.
- Public `/blog` and `/blog/:slug` with `BlogPosting` JSON-LD and automatic sitemap inclusion.
- **Drafts are not publicly readable — enforced by Firestore rules (`status == 'published'`), not merely hidden in the UI.**

**Blocked on:** publishing `firestore.rules` (Firebase Console → Firestore → Rules → Publish). Until then the public blog feed returns `PERMISSION_DENIED` and fails soft (empty blog, no posts in sitemap). The current rules file has been copied to `D:\QA\Documents\firestore.rules` and `D:\QA\Documents\DociPDF_firestore_rules.txt` — the copies that were there before were **stale** and missing the blog rules.

### GA4 dashboard (Admin → **Analytics**; `src/components/Ga4Panel.tsx` + `/api/admin/ga4/report`)

- Totals, 7 / 28 / 90-day views, daily chart.
- Served by an **admin-only** proxy: **403 without an admin token** (verified).
- Without `GA4_PROPERTY_ID` + `GOOGLE_SERVICE_ACCOUNT_JSON` (or `GA4_ACCESS_TOKEN`) the panel states exactly what is missing. It **never** shows invented numbers.
- The API signs an RSA-SHA256 JWT from `GOOGLE_SERVICE_ACCOUNT_JSON`, caches the token for 1 hour.

---

## 9. ⚠️ Known security finding — read this before taking money

While auditing the payment rules I found a **real paywall bypass** in `firestore.rules`. It exists in the pre-SEO backup copy too — it is **pre-existing, not introduced by this work** — but it matters because that file is the one waiting to be published.

**The issue:** `payments/{id}` `allow create` accepts `status == 'Confirmed'` from any signed-in user as long as `isExpectedPaymentPricing()` passes and `verificationSignature.size() >= 32`. Firestore rules cannot verify an HMAC, so a technical user can author a fake "Confirmed" payment with any 32-character signature and then use the `getAfter(...)` grant branches on `users/{uid}` to raise their own `pageAllowance` / `subscriptionCredits` / `exclusiveUses` without paying.

**Why it was not blind-patched:** changing this rule without a live Firebase project to test against risks breaking legitimate checkout — exactly the regression the client forbade.

**The correct fix:** move the payment record and the entitlement write to the server, authenticated with a Firebase service account (`GOOGLE_SERVICE_ACCOUNT_JSON`), so the client can never author a `Confirmed` payment. That is a contained change, and it must be done **before any real money is taken**. Do not publish the new rules until either this fix ships or the client explicitly accepts the current behaviour unchanged.

---

## 10. What only the client can do (the real blockers)

| # | Action | Why it matters |
|---|---|---|
| 1 | **Upload `docipdf-deploy.zip`** in hPanel | Puts everything in this build live. The dev network cannot reach Hostinger's upload endpoint. |
| 2 | **Publish `firestore.rules`** in Firebase Console | Unlocks the blog CMS and the `admins/{uid}` admin grant. |
| 3 | **Sign in once with `support@docipdf.com`** | Lets us create its `admins/{uid}` document so it gets admin. Existing admin access stays until the client approves removal. |
| 4 | **Search Console / Bing Webmaster** ownership + sitemap submission | The verification meta tag is already live; ownership needs the client's Google/Microsoft account. |
| 5 | **Stripe test keys** (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`) | Enables a real end-to-end test purchase. |
| 6 | **GA4 Data API credentials** (`GA4_PROPERTY_ID`, `GOOGLE_SERVICE_ACCOUNT_JSON`) | Turns the analytics panel from "not connected" into real numbers. |
| 7 | **SMTP settings** | Enables order and contact emails. |
| 8 | **Razorpay keys** (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`) | Needed only if the client wants UPI/cards via Razorpay. |

---

## 11. Stripe — exact status

**Built and verified:**
- Secrets server-side only (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`) — the browser never sees them.
- Hosted Stripe Checkout; `/api/payments/stripe/create-session` returns only the redirect URL.
- Amount computed from the server pricing catalogue — client price tampering is rejected.
- Webhook signature verification: `Stripe-Signature` `t=,v1=`, HMAC-SHA256, 5-minute replay window, raw body via `express.raw`.
- Idempotency: processed event IDs tracked; replayed events acknowledged without double-granting.
- **Never grants on redirect:** `/api/payments/stripe/resume` re-reads the session from Stripe's API and requires `payment_status === 'paid'`.
- Consumed checkout → **409**, not a second grant.
- Live mode refused unless `STRIPE_ALLOW_LIVE=true` (`sk_live_` keys refused).
- Every endpoint requires a verified Firebase account; rate limiting: 20 checkout attempts/min, 30 verifications/min per IP.

**Verified behaviour:** unauth `create-session` → **401**; unsigned webhook → **400**; `/api/payments/verify` with Stripe configured but unpaid → **402**.

**Why not live — not a code problem:** needs the client's `STRIPE_SECRET_KEY` (test first), `STRIPE_WEBHOOK_SECRET` (after adding `https://docipdf.com/api/payments/stripe/webhook` subscribed to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`), legal business name/address/country, Stripe account verification, and explicit authorisation before `STRIPE_ALLOW_LIVE=true`.

**Important implementation note:** Stripe state (`pendingCheckouts`, `consumedCheckouts`, `stripeSessions`, `processedStripeEvents`) lives in in-memory `Map`s and **does not survive a server restart**. Durable state needs Firestore. Address this together with the §9 fix.

**Without keys:** checkout runs the existing server-signed manual-payment flow. No card money is collected; nothing is faked.

---

## 12. Spec gaps — NOT done against the two PDFs (state these honestly)

Everything else in both documents is implemented. These are **not**:

| Spec item | Status | Note |
|---|---|---|
| Admin can change **credit allocations** (Monthly 100 / Annual 600) | **Not yet** | Fixed constants; prices are configurable, credit amounts are not. |
| Admin can **enable/disable individual tools** and assign tools to plans | **Not yet** | No per-tool toggle exists. Largest remaining admin item. |
| Admin can **add new tools** and edit names/descriptions | **Not yet** | Tools live in code, not the database. |
| Configure **purchased-credit expiry policy** | **Not yet** | Pages currently never expire. |
| **Activate/deactivate** Exclusive tools | **Not yet** | Prices editable, on/off is not. |
| Advanced-group membership | **Partial** | Spec lists 5 diagnostics + 4 OCR tools as Annual-only; we restricted 3 diagnostics + 2 OCR. `quality-report`, `check-text-quality`, `check-image-quality`, `scanned-pdf-to-word` are currently reachable on Monthly. Needs client confirmation on the exact list. |
| Blog **pagination** | **Not yet** | Both the admin list and public `/blog` load all posts and filter client-side. Fine at 10–50 posts; must be fixed before the archive grows. Search and filtering do work. |

Relevant files for these gaps: `src/data/pricingCatalog.ts`, `src/data/toolAccess.ts`, `src/pages/AdminDashboardPage.tsx` (Pricing & Access tab), `src/components/BlogAdminPanel.tsx`, `src/pages/BlogPages.tsx`.

---

## 13. Performance

| Metric | Before | After |
|---|---|---|
| Entry JavaScript | 3.05 MB | **1.24 MB** (≈364 kB gzip, **306 kB brotli**) |
| Origin compression | none (raw 1.24 MB) | **brotli 306 kB / gzip 364 kB**, encoding-specific ETag, 304 |
| Layout shift (CLS) | 0.48 | **0.00** |

Heavy libraries (pdf-lib, pdf.js + worker, xlsx, docx, mammoth, jszip) now load only when a tool needs them.

**Unthrottled localhost LCP, mobile viewport (412×823):** `/` 1,464 ms · `/merge-pdf` 316 ms · `/tools` 476 ms · `/pricing` 248 ms · `/blog` 272 ms · `/document-dna` 340 ms.

**Honest caveat:** these are **not Lighthouse scores** and **not field data**. Lighthouse would not complete on this machine — trace capture failed repeatedly (Chrome and Edge, all headless modes). Do not quote Lighthouse numbers that were not measured. Once the build is live, PageSpeed Insights on `https://docipdf.com` gives the throttled mobile figure; GA4 gives field data after a few days.

---

## 14. QA — what has been verified on the final local production build (port 4614)

- `npx tsc --noEmit` clean; `npm run build` and `npm run build:server` succeed.
- **Sitemap audit: 96 URLs, 0 problems** — all 200, canonical = own URL, H1 present, GA4 exactly 2 occurrences, `index, follow`; 96/96 unique titles and canonicals; title lengths 23–90 chars, descriptions 69–167.
- Full smoke suite passes — the only reported "failure" is the known Node-fetch limitation setting a custom `Host` header (verified separately with a raw `http.request`: `www.docipdf.com/merge-pdf` → `301 https://docipdf.com/merge-pdf`).
- Security headers live on the build: HSTS `max-age=31536000; includeSubDomains`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, CSP (permits GA/firebase/googleapis).
- Admin GA4 proxy → **403** without admin, no data in body.
- Stripe `create-session` → **401** unauth; `stripe/webhook` → **400** unsigned; `/api/payments/verify` → **402** when configured-but-unpaid.
- 404s send `noindex, nofollow`.

**Functional regression test — 10 tools, real file in → real file out, after lazy-loading:**

| Tool | Result | Output |
|---|---|---|
| Merge PDF | pass | valid `%PDF` |
| Compress | pass | valid PDF |
| PDF → Word | pass | valid `.docx` |
| PDF → Excel | pass | valid `.xlsx` |
| Split | pass | valid `.zip` |
| Rotate | pass | valid PDF |
| PDF → JPG | pass | valid `.zip` |
| Word → PDF | pass | valid PDF |
| Excel → PDF | pass | valid PDF |
| JPG → PDF | pass | valid PDF |

`ocr-pdf` correctly requires a signed-in account (server-side Gemini OCR). The app was re-checked to boot cleanly with no console errors and Merge still works after the compression change.

---

## 15. What the next AI should do, in order

1. **Do not redo completed work.** Read §4–§14 first.
2. **Ask the client to paste the hPanel deployment confirmation**; then live-verify with remote fetchers (the dev network cannot reach Hostinger IPs — use `r.jina.ai` with `X-Return-Format: html` for raw HTML, and `api.hackertarget.com/httpheaders` for headers; never conclude the site is down from a local failure).
   - Live checks: each of the 96 URLs → 200; the 301 map in §5; `/nope-xyz` and `/pdf-to-powerpoint` → 404; sitemap has 96 `<loc>`; robots.txt correct; security headers present; GA4 tag once per page.
3. **After the client publishes `firestore.rules`** — test the blog end to end: create draft → confirm the draft is NOT publicly readable → publish → confirm `/blog/<slug>` → confirm it appears in the sitemap → unpublish → confirm it disappears. Also create the `admins/{uid}` record for `support@docipdf.com` once the mailbox is verified, and keep the existing admin until the client approves removal.
4. **Stripe test mode:** with test keys, run a full purchase (e.g. ₹99 page pack and ₹199 Monthly), confirm the webhook fires, credits land exactly once, a duplicated webhook does not double-grant, and an unpaid session returns 402.
5. **Security fix (§9)** before live mode; then move to durable Stripe state (Firestore) since in-memory Maps do not survive restarts.
6. **Search Console + Bing:** after ownership is verified, submit `https://docipdf.com/sitemap.xml`.
7. **Ga4 Data API:** once the service account is supplied, confirm Admin → Analytics shows real numbers.
8. **Close the §12 gaps** only after the client confirms the exact list — starting with the diagnostics/OCR membership list and blog pagination.
9. **Update** `D:\QA\Documents\DociPDF_GoLive_Handoff.md` and the status report as things change.

**Acceptance checks for "done":**
- Production `https://docipdf.com/sitemap.xml` returns 96 URLs, all 200, no query strings.
- Production `/pdf-to-powerpoint` → 404; `/?page=pricing` → 301 `/pricing`; `www` → apex 301 single hop.
- GA4 `G-GQX9V9CEH4` present exactly once per page.
- Blog draft not readable by an anonymous client; published post appears in sitemap.
- `support@docipdf.com` has admin only via `admins/{uid}`.
- Stripe test purchase grants credits exactly once; live mode gated behind `STRIPE_ALLOW_LIVE`.

---

## 16. Hard rules for you (the next AI)

- **Never** declare something complete without verification — live verification where it concerns production.
- **Never** fabricate analytics, payments, users, reviews, ratings or authors. No fake data anywhere.
- **Never** hardcode credentials, secrets or admin passwords; never print secret values into chat, email or documents.
- **Never** weaken security to make an integration work.
- **Never** advertise or create landing pages for unsupported tools (§4.4).
- **Never** grant admin because an email matches.
- **Never** publish the new `firestore.rules` while §9 is unfixed unless the client explicitly accepts it.
- **Never** turn on live Stripe (`STRIPE_ALLOW_LIVE=true`) without the client's verified account and explicit written authorisation.
- **Never** redesign what already works — preserve the design, animations, branding and responsive layout.
- **Never** move DNS to Cloudflare.
- Always explain **lab vs field** performance data separately.
- When blocked, state the blocker plainly and continue with independent tasks.

---

## 17. Quick reference

| What | Where |
|---|---|
| Repo root | `D:\QA\hay-pdf (3)` |
| Deploy zip (awaiting upload) | `D:\QA\hay-pdf (3)\docipdf-deploy.zip` — 2026-12-20 22:37, 188 entries, 4,548,886 bytes |
| Pre-SEO backup | `D:\QA\Documents\DociPDF_Backups\pre-seo-2026-12-20` |
| Handoff / rollback doc | `D:\QA\Documents\DociPDF_GoLive_Handoff.md` |
| Client status report | `D:\QA\Documents\DociPDF_Status_Report_20Dec2026.md` |
| Spec PDFs | `D:\QA\Documents\DociPDF_Pricing_and_Access_Requirements.pdf`, `D:\QA\Documents\DociPDF_Requirements_Combined.pdf` |
| Current Firestore rules (synced) | `D:\QA\Documents\firestore.rules` and `D:\QA\Documents\DociPDF_firestore_rules.txt` |
| Live today | GA4 `G-GQX9V9CEH4`; GSC meta `kQxXbeeKfHNfvLF06cpTFyNNAZiKfCW7rCYT2WsT-Hs`; HTTPS + HSTS + security headers |
| Live site | `https://docipdf.com` (still serving the previous build until the zip is uploaded) |
| Build commands | `npx tsc --noEmit` · `npm run build` · `npm run build:server` · `python make_deploy_zip.py` |
| Local production server used for verification | `NODE_ENV=production PORT=4614 APP_URL=https://docipdf.com node server.js` |
| Firebase project | `gen-lang-client-0073332276` (Auth + Firestore) |
| Hostinger account owner | `shreyaravikumar29@gmail.com` (collaborator access only) |

**One-line summary for the client:** everything is built and tested; the site goes live when `docipdf-deploy.zip` is uploaded — then publish `firestore.rules`, add the Stripe test keys, verify Search Console, and we take the security fix live before real money moves.
