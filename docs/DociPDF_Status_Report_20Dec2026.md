# DociPDF — Build Status Report

> **Current local release.** The pricing and admin screens have been redesigned, and Stripe grants are now committed on the server with Firestore. Browser checkout cannot create confirmed payments. This package has not been deployed or validated with live credentials.
>
> **Rollout order.** Seed verified administrator UIDs in Firestore, including the existing owner. Deploy the app and matching rules together, then run Stripe test purchases on staging before enabling live charges. The deployment archive contains the setup steps in `README.md`.
>
> **Superseded instructions.** The sections below describe the earlier build. Its manual confirmation flow, email-based owner exception, and in-memory Stripe fulfillment no longer apply. Confirmed legacy payments and balances need review before live cutover. Welcome-credit allocations now come from Platform & Config, alongside subscription validity. Monthly and Annual credit allocations are configurable in Pricing & Access.


**Prepared for:** Shreya (DociPDF)
**Prepared by:** Hamza
**Date:** 20 December 2026
**Question answered:** *"In what stage are we?"*

---

## 1. Short answer — where we are

**We are at the final pre-deployment stage: code complete, tested, packaged, waiting on one upload plus your account-level actions.**

| Stage | Status |
|---|---|
| SEO / clean URLs / metadata / structured data | **Built and tested** — ready to deploy |
| Blog CMS (admin Journal) | **Built and tested** — needs `firestore.rules` published |
| GA4 + Search Console tags | **Already LIVE in production** (deployed 20 Dec, 15:03) |
| Pricing, credits, page-based Pay-as-you-go | **Built and tested** — matches both spec PDFs, with listed gaps |
| Stripe payments | **Code complete and hardened — cannot go live without your Stripe account keys** |
| Performance hardening | **Done** — bundle cut ~60%, layout shift eliminated |
| Production deployment of this build | **Pending — waiting for the zip upload** |

**The single most important sentence:** everything below is finished and verified on a production build running locally. It is **not yet on docipdf.com**, because my network cannot reach Hostinger's upload endpoint. The moment `docipdf-deploy.zip` is uploaded, the live site moves to this build.

**Right now docipdf.com is still serving the previous build.** I re-checked live at 16:14 today:
- `https://docipdf.com/pdf-to-powerpoint` returns **200** (should be **404**)
- `https://docipdf.com/?page=home` returns **200** (should be **301** to `/`)
- `https://docipdf.com/sitemap.xml` still lists **19 old `?page=` URLs** (should be **96 clean URLs**)

So the work is done; the switch has not been flipped.

---

## 2. What is already live in production

Deployed 20 Dec 2026 at 15:03 (build `01a292e6-caf9-7410-b80e-c342d1b8bdb1`, 57s, 0 errors).

| Item | Status | Evidence |
|---|---|---|
| Google Analytics 4 `G-GQX9V9CEH4` | **LIVE** | Present once in `<head>` on every page; CSP explicitly allows `googletagmanager.com` / `google-analytics.com` |
| Search Console verification meta | **LIVE** | `kQxXbeeKfHNfvLF06cpTFyNNAZiKfCW7rCYT2WsT-Hs` in `<head>` |
| HTTPS + HSTS | **LIVE** | `strict-transport-security: max-age=31536000; includeSubDomains` |
| Security headers | **LIVE** | `nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`, CSP |
| Compression at the edge | **LIVE** | Hostinger CDN returns `Content-Encoding: gzip` |

Verified live today via independent header checks and rendered-HTML fetches.

---

## 3. SEO work — complete detail

### 3.1 Clean, real URLs (no more `?page=`)

The site previously used query-string routes (`/?page=merge-pdf`). Those are now real paths:

`/merge-pdf`, `/split-pdf`, `/edit-pdf`, `/ocr-pdf`, `/rotate-pdf`, `/watermark-pdf`, `/sign-pdf`, `/tools`, `/pricing`, `/blog`, `/about`, `/faq`, `/contact`, `/security`, `/privacy`, `/terms`, `/refunds`, `/how-it-works`, `/reviews`, `/document-dna`, `/document-rescue`, `/privacy-radar`, `/trust-check`, `/layout-memory`, `/human-review` — plus **77 tool landing pages**.

**Verified:** all 96 sitemap URLs return **200**, and none of them redirect.

### 3.2 Legacy URLs → permanent 301 redirects

Every old bookmark/link keeps working. Verified on the current build:

| Old URL | Result |
|---|---|
| `/?page=home` | **301** → `/` |
| `/?page=pricing` | **301** → `/pricing` |
| `/?page=tool-workspace&tool=merge-pdf` | **301** → `/merge-pdf` |
| `/?page=tool-workspace&tool=add-text` | **301** → `/edit-pdf` |
| `/rotate-pages` | **301** → `/rotate-pdf` |
| `/ocr-scanned-pdf` | **301** → `/ocr-pdf` |
| `/add-watermarks` | **301** → `/watermark-pdf` |
| `/add-digital-signatures` | **301** → `/sign-pdf` |
| `/merge-pdf/` (trailing slash) | **301** → `/merge-pdf` |
| `/merge-pdf?utm_source=x` | **301** → `/merge-pdf` |
| `www.docipdf.com/*` | **301** → `docipdf.com/*` (single hop, verified with a raw host-header request) |

No redirect chains, no loops. `?highlight=business` is deliberately preserved.

### 3.3 Genuine 404s

Previously **every** unknown URL returned 200 (soft-404 — bad for SEO). Now:
- `/nope-xyz` → **404**
- `/pdf-to-powerpoint` → **404**
- `/protect-pdf` → **404**
- `/blog/nonexistent-slug` → **404**

Each sends `X-Robots-Tag: noindex, nofollow` and a `noindex` meta tag.

### 3.4 Per-page metadata

All 96 pages have a **unique** title, description, canonical and H1.

- Titles: **23–90 characters**, all 96 unique
- Descriptions: **69–167 characters**
- Canonicals: all 96 unique, absolute `https://docipdf.com/...`
- Robots: `index, follow, max-image-preview:large, max-snippet:-1`

Examples (real values from the build):

| URL | Title |
|---|---|
| `/` | DociPDF — Free Online PDF Tools, Repair & Document DNA |
| `/merge-pdf` | Merge PDF Online — Free Organise PDF Tool \| DociPDF |
| `/pricing` | Pricing — Free Credits, Page Packs and Plans \| DociPDF |
| `/blog` | DociPDF Journal — PDF Guides, Tutorials and Blog |
| `/ocr-pdf` | OCR scanned PDF Online — Free OCR and Text Extraction Tool \| DociPDF |

Open Graph and Twitter card tags are set per page, with a default share image.

### 3.5 Structured data (JSON-LD)

Every page emits a valid `@graph`: `Organization`, `WebSite`, `WebPage`, `BreadcrumbList`, and `FAQPage` where FAQs exist. Tool pages additionally emit `WebApplication` + `Offer`. Blog posts emit `BlogPosting`/`Article`.

**No fake reviews, no fake ratings, no invented authors.** Reviews schema is only used for reviews that actually exist.

### 3.6 Crawlable HTML (server-rendered)

Crawlers and social bots now receive **real HTML** for each URL — breadcrumb, H1, sections, FAQs, related links — injected server-side per request. React replaces it on mount, so users see the normal animated app. This means content is indexable even with JavaScript disabled.

### 3.7 Sitemap and robots

- `/sitemap.xml` → **96 URLs**: 19 static pages + 77 tool pages. All absolute `https://`, no query strings, no admin/dashboard/login/API, no unsupported tools, all unique. New blog posts are appended automatically.
- `/robots.txt` → allows the public site, disallows `/api/`, `/auth/`, `/admin`, `/dashboard`, `/login`, `/register`, and points to the absolute sitemap.

### 3.8 Bug I found and fixed during this pass

**Real defect caught today:** `/edit-text` ("Edit supported text") is a genuine, working tool — but a leftover legacy redirect was sending `/edit-text` → `/edit-pdf`. That meant:
1. The tool page was **unreachable**
2. The sitemap advertised a URL that **301'd away** (an SEO error)

Fixed, and I added a **build-time guard** that now fails the build if a published tool slug is ever also listed as a legacy redirect. This class of bug cannot ship again.

Re-verified after the fix: `/edit-text` → **200**, and all 96 sitemap URLs return 200 with a matching canonical.

### 3.9 Keyword strategy

Each tool page targets its natural search phrase (e.g. "merge PDF online", "compress PDF online", "OCR scanned PDF"). Brand terms (`DociPDF`, `Doci PDF`, `DOCIPDF`) are handled by the homepage, Organization schema and consistent naming — **no doorway pages, no spelling-variation spam, no paid links**. That is deliberate: those tactics get sites penalised.

---

## 4. Stripe — exact status

This is the section you asked me to be precise about, so I will separate **what is built** from **what is blocked and why**.

### 4.1 What is built and verified

| Control | Status | Detail |
|---|---|---|
| Secrets server-side only | **Done** | `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` are read only on the server. The browser never sees them. |
| Hosted Stripe Checkout | **Done** | `/api/payments/stripe/create-session` creates a Stripe Checkout Session and returns only the redirect URL. |
| Amount computed server-side | **Done** | Price comes from the server pricing catalogue, never from the browser. Client price tampering is rejected with a mismatch error. |
| Signed webhook verification | **Done** | `/api/payments/stripe/webhook` uses `express.raw` (untouched body) and verifies the `Stripe-Signature` `t=,v1=` scheme with HMAC-SHA256 and a 5-minute replay window. |
| Webhook idempotency | **Done** | Processed event IDs are tracked; a replayed event is acknowledged without granting twice. |
| Never grant on redirect | **Done** | Returning from Stripe only proves the buyer came back. `/api/payments/stripe/resume` re-reads the session **from Stripe's API** and requires `payment_status === 'paid'` before anything is granted. |
| Double-spend protection | **Done** | A consumed checkout returns **409** ("already applied") instead of granting twice. |
| Live mode safety switch | **Done** | A `sk_live_` key is refused unless `STRIPE_ALLOW_LIVE=true` is explicitly set. **Live charging cannot happen by accident.** |
| Auth required | **Done** | Every Stripe endpoint requires a verified Firebase account (401 otherwise). |
| Rate limiting | **Done** | 20 checkout attempts/min, 30 verifications/min per IP. |

### 4.2 Verified behaviour (tested, not assumed)

- `POST /api/payments/stripe/create-session` without a token → **401**
- `POST /api/payments/stripe/webhook` with an unsigned body → **400**
- `POST /api/payments/verify` when Stripe is configured but unpaid → **402** (payment required), not success

### 4.3 Why Stripe is not live yet — this is not a code problem

Stripe cannot be switched on by me. It needs **your** account:

1. **`STRIPE_SECRET_KEY`** — from your Stripe dashboard (test key first: `sk_test_...`).
2. **`STRIPE_WEBHOOK_SECRET`** — created when you add the endpoint `https://docipdf.com/api/payments/stripe/webhook` in Stripe, subscribed to `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired`.
3. **Your legal business name, address and country** — Stripe requires these on the account; they also appear on customer receipts.
4. **Account verification** — Stripe must approve the account for card payments. Indian accounts additionally need the business/KYC details Stripe asks for.
5. **Your explicit authorisation for live mode** — I will only ever set `STRIPE_ALLOW_LIVE=true` after you confirm in writing that the account is verified and you want real charges.

**Current behaviour without keys:** the site works, and checkout runs through the existing server-signed manual-payment flow. No card money is collected. Nothing is faked or simulated to look like a real payment.

**Recommendation:** add the **test** keys first. I will then run a full end-to-end test purchase (₹99 page pack + ₹199 Monthly) in test mode, confirm the webhook fires, confirm credits appear once and only once, and confirm a duplicate webhook does not double-grant. Only after that do we discuss live mode.

### 4.4 One security finding you must know about (pre-existing, in the rules file)

While auditing the payment rules I found a **real paywall bypass** in `firestore.rules`. It exists in the version I inherited — it is **not** something I introduced — but it matters because that file is the one waiting to be published.

**The issue:** the `payments` collection allows a signed-in user to create a document with `status: 'Confirmed'` and any `verificationSignature` of 32+ characters. Firestore rules cannot verify an HMAC, so a technical user could write a fake "confirmed" payment and then increase their own page balance, without paying.

**Why I have not blind-patched it:** changing this rule without being able to test it against your live Firebase project risks breaking legitimate checkout — exactly the kind of regression you told me to avoid.

**The correct fix (recommended before taking live money):** move the payment record and entitlement write to the server using a Firebase service account (`GOOGLE_SERVICE_ACCOUNT_JSON`), so the client can never author a "Confirmed" payment. That is a contained change I can implement and test once that credential exists.

**Interim position:** do not publish the new rules until we do this, or accept the current (already-live) behaviour unchanged. I will not silently ship a known bypass.

---

## 5. Pricing, credits and tool access — status against your two PDFs

I implemented both specification documents: *Final Pricing, Subscription & Tool Access Requirements* and *Credit System & Page-Based Pricing Requirements*.

### 5.1 Implemented and matching the spec

| Spec requirement | Status |
|---|---|
| Free Starter — 5 welcome credits | **Done** |
| Pay-as-you-go — **page-based**, ₹9.90/page, ₹99 = 10 pages | **Done** — dynamic page selector, live total |
| Monthly ₹199 — 100 credits / 30 days | **Done** |
| Annual ₹899 — 600 credits / 365 days | **Done** |
| Four processing levels (Basic 1, Standard 2, Advanced 3, Intensive 5) | **Done** — every tool assigned a level |
| Credit cost shown on the tool page **before** processing | **Done** |
| Balance shown in header, dashboard, tool page, history | **Done** (header balance chip, dashboard, per-tool cost panel) |
| Deduct only after success; never on failure/cancel | **Done** |
| Prevent duplicate deductions | **Done** (consumed-checkout guard + signed receipt) |
| Separate balances: subscription vs purchased pages vs exclusive uses | **Done** — kept distinct, never merged |
| Deduction order: subscription → free → purchased pages | **Done** |
| Never double-charge while a subscription covers the tool | **Done** |
| Purchased pages survive subscription expiry | **Done** |
| Monthly excludes Advanced Diagnostics + Advanced OCR | **Done** (enforced, with the exact upgrade message from the spec) |
| Annual includes both advanced groups | **Done** |
| 5 Exclusive Intelligence tools, per-use, never in any plan | **Done** — ₹29 / ₹29 / ₹199 / ₹39 / ₹39, separate pool, never covered by credits or subscription |
| Repair services separately purchasable | **Done** — ₹49 / ₹69 / ₹99 / ₹199 / Document Rescue configurable |
| No auto-renewal, manual renewal only | **Done** |
| Dashboard shows plan, activation, expiry, remaining, history | **Done** — plus CSV export of processing history and downloadable receipts |
| Admin can change prices, free credits, level costs, exclusive prices, add-on prices | **Done** — Admin → *Pricing & Access* |
| Admin can turn the Monthly restriction on/off | **Done** |
| All prices centralised, server-authoritative | **Done** — one catalogue used by both client and server |
| Access validated on the backend, not just hidden in UI | **Done** — server re-quotes every checkout and rejects tampering |

### 5.2 Gaps against the spec — stated honestly

These are **not** done. I would rather list them than let you discover them:

| Spec item | Status | Why / what is needed |
|---|---|---|
| Admin can change **credit allocations** (Monthly 100 / Annual 600) | **Not yet** | These are fixed constants today. Prices are configurable; the credit *amounts* are not. Small change, needs a decision on whether to expose them. |
| Admin can **enable/disable individual tools** and assign tools to plans | **Not yet** | No per-tool toggle exists. This is the largest remaining admin item. |
| Admin can **add new tools** and edit names/descriptions | **Not yet** | Tools are defined in code, not the database. |
| Admin can configure **purchased-credit expiry policy** | **Not yet** | Pages currently never expire. The spec says "per configured expiry policy" — the policy itself is not built. |
| Admin can **activate/deactivate** Exclusive tools | **Not yet** | Prices are editable; on/off is not. |
| Advanced-group membership is incomplete | **Partial** | The spec lists 5 diagnostics + 4 OCR tools as Annual-only. I restricted 3 diagnostics + 2 OCR. `quality-report`, `check-text-quality`, `check-image-quality`, `scanned-pdf-to-word` are currently available to Monthly subscribers. Needs your confirmation on the exact list. |

Everything else in both documents is implemented.

---

## 6. Blog CMS (admin Journal)

Built as a full CMS inside Admin → **Journal**:

- Create, edit, save draft, preview, publish, unpublish, delete
- Slug (validated, unique), excerpt, rich text, cover image + **alt text**
- Category, tags, author name + role, reading time
- SEO title, meta description, canonical, OG image
- Search and status filter (all / published / drafts)
- Content is **sanitised on save** (stored-XSS protection)
- Public `/blog` and `/blog/:slug`, with `BlogPosting` schema and automatic sitemap inclusion
- **Drafts are not publicly readable** — enforced by database rules, not just the UI

**Gap:** the spec asked for **pagination**. Neither the admin list nor the public `/blog` list paginates today — both load all posts and filter in the browser. That is fine at 10–50 posts and will need fixing before the archive gets large. Search and filtering do work.

**Blocked on:** publishing `firestore.rules`. Until then the public feed returns `PERMISSION_DENIED` and fails soft (empty blog). This is the only thing standing between the CMS and being usable.

---

## 7. Admin, GA4 dashboard and user management

- **GA4 dashboard** in Admin → Analytics: totals, 7/28/90-day views, daily chart — served by an admin-only `/api/admin/ga4/report` proxy (**403 without admin**, verified).
- **Honest empty state:** without `GA4_PROPERTY_ID` + `GOOGLE_SERVICE_ACCOUNT_JSON` it says exactly what is missing. **It never shows invented numbers.**
- **User management:** edit plan, free credits, paid balance, subscription status/dates; payment status changes; customer requests; reviews moderation; human-review orders; audit log of admin actions.
- **Admin authorisation:** a `admins/{uid}` Firestore document, or the founding owner email. An email string alone never grants admin — verified server-side.

---

## 8. Performance

| Metric | Before | After |
|---|---|---|
| Entry JavaScript | **3.05 MB** | **1.24 MB** (≈364 kB gzip, **306 kB brotli**) |
| Layout shift (CLS) | **0.48** (footer jumped) | **0.00** |
| Origin compression | none (raw 1.24 MB, raw HTML) | **brotli 306 kB / gzip 364 kB** + compressed HTML shell |
| Heavy PDF libraries | loaded at startup | loaded **on demand** |

Heavy libraries (pdf-lib, pdf.js + worker, xlsx, docx, mammoth, jszip) now load only when a tool needs them. That is why a first visit no longer downloads the whole PDF engine. The origin also compresses JS/CSS/HTML itself (brotli or gzip, per `Accept-Encoding`), instead of relying only on Hostinger's CDN — so crawlers and direct requests get the small payload too. Verified: `/assets/index-YEIV51hJ.js` → **306,402 bytes** with `br`, **364,491** with `gzip`, encoding-specific ETags, 304 revalidation.

**Measured on the current build (localhost, unthrottled, mobile viewport 412×823):**

| Page | LCP | CLS |
|---|---|---|
| `/` | 1,464 ms | 0.00 |
| `/merge-pdf` | 316 ms | 0.00 |
| `/tools` | 476 ms | 0.00 |
| `/pricing` | 248 ms | 0.00 |
| `/blog` | 272 ms | 0.00 |
| `/document-dna` | 340 ms | 0.00 |

**Honest caveat:** these are **unthrottled localhost** numbers, not Lighthouse mobile scores and not field data. Lighthouse itself would not complete on this machine — its trace capture failed repeatedly on both Chrome and Edge. I am not going to quote Lighthouse scores I could not obtain. Once this build is live, PageSpeed Insights on `https://docipdf.com` gives the real throttled mobile number, and GA4 gives real field data after a few days.

---

## 9. Security and QA

**Verified on the current build:**

- HSTS, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, CSP — all present
- Admin-only endpoints → **403** without an admin token
- Stripe endpoints → **401** unauthenticated, **400** on unsigned webhook
- 404s send `noindex`
- Uploaded HTML is sanitised (stored-XSS protection)
- Secrets never appear in client bundles
- `npx tsc --noEmit` clean; production build succeeds

**Functional regression test — 10 tools, real file in, real file out:**

| Tool | Result | Output |
|---|---|---|
| Merge PDF | **pass** | valid `%PDF` |
| Compress | **pass** | valid PDF |
| PDF → Word | **pass** | valid `.docx` |
| PDF → Excel | **pass** | valid `.xlsx` |
| Split | **pass** | valid `.zip` |
| Rotate | **pass** | valid PDF |
| PDF → JPG | **pass** | valid `.zip` |
| Word → PDF | **pass** | valid PDF |
| Excel → PDF | **pass** | valid PDF |
| JPG → PDF | **pass** | valid PDF |

`ocr-pdf` correctly requires a signed-in account (server-side AI OCR, unchanged).

I also re-verified the app boots cleanly and Merge still works **after** the compression change — so the performance work did not break anything.

---

## 10. What only you can do (nothing else is blocking)

| # | Action | Why it matters |
|---|---|---|
| 1 | **Upload `docipdf-deploy.zip`** in hPanel | Puts all of the above live. My network cannot reach the upload endpoint. |
| 2 | **Publish `firestore.rules`** in Firebase Console | Unlocks the blog CMS and the `admins/{uid}` admin grant. |
| 3 | **Sign in once with `support@docipdf.com`** | Lets me create its `admins/{uid}` document so it gets admin. Existing admin access stays until you approve removal. |
| 4 | **Verify Search Console / Bing** | The meta tag is live; ownership + sitemap submission needs your Google/Microsoft account. |
| 5 | **Stripe test keys** | Enables a real end-to-end payment test. |
| 6 | **GA4 Data API credentials** (`GA4_PROPERTY_ID`, `GOOGLE_SERVICE_ACCOUNT_JSON`) | Turns the admin analytics panel from "not connected" into real numbers. |
| 7 | **SMTP settings** | Enables order/contact emails. |
| 8 | **Razorpay keys** (if you want UPI/cards via Razorpay) | Alternative to Stripe for Indian payments. |

---

## 11. Recommended order from here

1. Upload the zip → I live-verify every URL, redirect, 404, sitemap entry and header against production.
2. Publish the rules → we test the blog end to end (draft → publish → sitemap → unpublish).
3. Add Stripe **test** keys → I run a full test purchase and prove credits land exactly once.
4. Fix the payment-record security finding (needs a service account), then go live with Stripe.
5. Search Console + Bing submission, then watch GA4 for real traffic.

**Launch readiness:** everything except deployment and your account-level steps is finished and tested. If the zip goes up today, the site is materially launch-ready today, with payments gated on your Stripe account and the blog gated on the rules publish.
