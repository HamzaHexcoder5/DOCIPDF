# DociPDF — Go-Live Handoff

> **Current local release.** The pricing and admin screens have been redesigned, and Stripe grants are now committed on the server with Firestore. Browser checkout cannot create confirmed payments. This package has not been deployed or validated with live credentials.
>
> **Rollout order.** Seed verified administrator UIDs in Firestore, including the existing owner. Deploy the app and matching rules together, then run Stripe test purchases on staging before enabling live charges. The deployment archive contains the setup steps in `README.md`.
>
> **Superseded instructions.** The sections below describe the earlier build. Its manual confirmation flow, email-based owner exception, and in-memory Stripe fulfillment no longer apply. Confirmed legacy payments and balances need review before live cutover. Welcome-credit allocations now come from Platform & Config, alongside subscription validity. Monthly and Annual credit allocations are configurable in Pricing & Access.


**Domain:** https://docipdf.com (live) · **Date:** 20 Dec 2026
**Hosting:** Hostinger Premium Web Hosting (Node.js 22.x, Express) · Account owner: shreyaravikumar29@gmail.com

---

## 0. Latest deployment — GA4 + Search Console (20 Dec 2026)

**Deployment:** `docipdf-deploy.zip` · completed **2026-12-20 15:03** · 57s · 0 errors.

| Item | Status | Evidence (live HTML) |
|---|---|---|
| GA4 tag `G-GQX9V9CEH4` | **LIVE** | in `<head>` at byte 95 — immediately after opening `<head>`, exactly **1×** |
| Search Console meta `kQxXbeeKf…` | **LIVE** | in `<head>` at byte 361, before `</head>` (3645) — exactly **1×** |
| CSP allows Google Analytics | **LIVE** | `script-src … https://www.googletagmanager.com https://*.googletagmanager.com`; `connect-src … *.google-analytics.com *.analytics.google.com *.googletagmanager.com` |
| HTTPS | **Valid** | HSTS `max-age=31536000; includeSubDomains`; HTTP → HTTPS **301** |
| `www` | **LIVE** | `https://www.docipdf.com/` → 200 |
| `/robots.txt` | **LIVE** | `Allow: /` + `Sitemap: https://docipdf.com/sitemap.xml` |
| `/sitemap.xml` | **LIVE** | `application/xml` 200 · valid `<urlset>`, **19** `<url>`/`<loc>` entries (home → blog) |
| `/api/health` | **200** | `{"ok":true,"service":"docipdf-server"}` |
| Build | **OK** | `dist/index.html 3.94 kB`; Vite built in 1.73s; npm install resolved via `--legacy-peer-deps` |

**Files changed for this deploy (local source = live):**
- `index.html` — GA4 snippet right after `<head>`, verification meta added
- `server.ts` + `server.qa.ts` — CSP `script-src` and `connect-src` extended for Google Tag Manager / Analytics
- `server.js` — rebuilt via `npm run build:server`
- `docipdf-deploy.zip` — rebuilt via `python make_deploy_zip.py` (167 entries)

Client reply staged at `D:\QA\Documents\DociPDF_Client_Reply_Tags_Live.txt`.

## 0b. Latest local build (20 Dec 2026, 22:37) — awaiting hPanel upload

`docipdf-deploy.zip` rebuilt at **2026-12-20 22:37** (188 entries, 4,548,886 bytes, no `.map` files). Upload it the same way as before; no other step changes.

**What is in this build (all verified on a local production build, port 4614):**

| Area | Status | Evidence |
|---|---|---|
| Clean SEO URLs | **OK** | `/merge-pdf`, `/edit-pdf`, `/ocr-pdf`, `/rotate-pdf`, `/watermark-pdf`, `/sign-pdf`, `/tools`, `/pricing`, `/blog`, `/about` → 200; `/nope`, `/pdf-to-powerpoint`, `/protect-pdf`, `/blog/nonexistent-slug-xyz` → **404** + `X-Robots-Tag: noindex, nofollow` |
| Legacy 301s | **OK** | `/?page=home`→`/`, `/?page=home&utm_source=x`→`/`, `/?page=pricing&highlight=business`→`/pricing?highlight=business`, `/?page=tool-workspace&tool=merge-pdf`→`/merge-pdf`, `/?page=tool-workspace&tool=add-text`→`/edit-pdf`, `/?tool=merge-pdf`→`/merge-pdf`, `/?page=history`→`/dashboard`, `/?page=admin-requests`→`/admin`, `/ocr-scanned-pdf`→`/ocr-pdf`, `/?page=blog`→`/blog`, `/?page=pricing&utm_source=x`→`/pricing`, `/merge-pdf?utm_source=news`→`/merge-pdf`, `/merge-pdf/`→`/merge-pdf` |
| www → apex | **OK** | `Host: www.docipdf.com` → `301 https://docipdf.com/merge-pdf` |
| Per-page meta | **OK** | `/` title `DociPDF — Free Online PDF Tools, Repair & Document DNA`; `/merge-pdf` `Merge PDF Online — Free Organise PDF Tool \| DociPDF`; `/pricing` `Pricing — Free Credits, Page Packs and Plans \| DociPDF`; `/blog` `DociPDF Journal — PDF Guides, Tutorials and Blog`; canonical `https://docipdf.com/<path>`; `robots: index, follow, max-image-preview:large, max-snippet:-1`; descriptions 99–167 chars |
| JSON-LD | **OK** | Every page: `Organization`, `WebSite`, `WebPage`, `BreadcrumbList`, `FAQPage` (tool + info pages) — parsed from served HTML with no errors |
| Crawlable body | **OK** | Server injects `#docipdf-prerender` (breadcrumb, `h1`, sections, FAQs, related links) into the served HTML; removed by React on mount |
| GA4 | **OK** | `G-GQX9V9CEH4` appears exactly once as loader + once as `gtag('config', …, { send_page_view: false })`; CSP allows it |
| Sitemap | **OK** | `/sitemap.xml` → **96** `<loc>` entries: 19 static pages + 77 tool landing pages, all `https://docipdf.com/…`, no query strings, no unsupported tools, no admin/login/dashboard/api, all unique, every one returns 200 locally |
| robots.txt | **OK** | `Allow: /`, `Disallow: /api/`, `/auth/`, `/admin`, `/dashboard`, `/login`, `/register`; `Sitemap: https://docipdf.com/sitemap.xml` |
| Security headers | **OK** | HSTS `max-age=31536000; includeSubDomains`, `nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`, CSP |
| Admin GA4 endpoint | **OK (gated)** | `/api/admin/ga4/report` → **403** without an admin token, no data in the body |
| Stripe endpoints | **OK (gated)** | `create-session` → 401 without auth; `webhook` → 400 on an unsigned payload |
| Performance (lab, local prod build) | **Improved** | Entry JS **3.05 MB → 1.24 MB** (975 kB → **364 kB gzip / 306 kB brotli**); origin now compresses JS/CSS/HTML itself (verified: `br` 306,402 B, `gzip` 364,491 B, encoding-specific ETag, 304 revalidation). pdf-lib, pdfjs + worker, xlsx, docx, mammoth, jszip now load on demand. CLS **0.48 → 0** on `/merge-pdf`, `/tools`, `/pricing`, `/document-dna`, `/`. LCP 248–1,464 ms on unthrottled localhost. |

### Tools verified after the lazy-loading change (real file in → real download out)

| Tool | Result | Output |
|---|---|---|
| `/merge-pdf` | pass | `DociPDF_Merged.pdf` (valid `%PDF`) |
| `/compress-recommended` | pass | `hay-test-3page_compressed.pdf` |
| `/pdf-to-word` | pass | `hay-test-3page.docx` (ZIP/OOXML) |
| `/pdf-to-excel` | pass | `hay-test-3page.xlsx` (ZIP/OOXML) |
| `/split-pdf` | pass | `hay-test-3page_split.zip` |
| `/rotate-pdf` | pass | `hay-test-1page_rotated.pdf` |
| `/pdf-to-jpg` | pass | `hay-test-1page_images.zip` |
| `/word-to-pdf` | pass | `qa-sample.pdf` |
| `/excel-to-pdf` | pass | `qa-sample.pdf` |
| `/jpg-to-pdf` | pass | `tiny_images.pdf` |
| `/ocr-pdf` | needs sign-in (expected) | shows "Sign in with a verified account to use the OCR Suite." — server-side Gemini OCR, not a regression |

### Still blocked on you (nothing in this build can unblock these)

1. **Upload `docipdf-deploy.zip`** in hPanel (the local network cannot reach the Hostinger upload endpoint).
2. **Publish `firestore.rules`** (Firebase Console → Firestore → Rules → Publish). Until then the public blog feed returns `PERMISSION_DENIED` (fails soft, so `/blog` is empty and the sitemap has no posts) and the `admins/{uid}` check cannot be written from the console.
3. **`support@docipdf.com`** — sign in once with that Google account (or confirm the mailbox) so the `admins/{uid}` document can be created in the Firebase Console and verified.
4. **Search Console / Bing** — the meta tag is live; property ownership + sitemap submission needs your Google/Microsoft account.
5. **GA4 Data API** — set `GA4_PROPERTY_ID` and `GOOGLE_SERVICE_ACCOUNT_JSON` (a service account with Viewer on the property) in hPanel → the Admin → Analytics tab starts showing live GA4 numbers. The panel currently explains exactly what is missing instead of inventing numbers.
6. **Payments** — `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` for Razorpay; `STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET` for Stripe test mode (live mode additionally requires `STRIPE_ALLOW_LIVE=true`, which should only be set after your account is verified and you approve it).
7. **SMTP** — `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.

### Origin compression (added this pass)

`server.ts` now compresses `/assets/*` (JS, CSS, SVG, JSON, XML, HTML) and the app shell itself with **brotli** (preferred) or **gzip**, chosen per `Accept-Encoding`, cached in memory per file+mtime+size. Headers reproduced correctly (`Content-Type`, `Cache-Control: immutable` for `/assets/`, `Vary: Accept-Encoding`, encoding-specific `ETag`, `304` on `If-None-Match`).

Verified on port 4614:

| Request | Result |
|---|---|
| `/assets/index-YEIV51hJ.js` + `Accept-Encoding: br` | 200 · **306,402 B** · `Content-Encoding: br` · `ETag W/"12ee3d-1a29450cf2a-br"` |
| same + `gzip` | 200 · **364,491 B** · `Content-Encoding: gzip` · `ETag …-gzip` |
| same + `identity` | 200 · 1,240,637 B · no encoding |
| `/merge-pdf` + `br` | 200 · **2,055 B** · `Content-Encoding: br` (was 8,640 B) |
| `/nope-xyz` + `br` | **404** · 806 B · `X-Robots-Tag: noindex, nofollow` |
| `/blog` + `br` | 200 · 1,196 B |

Regression check after the change: app boots with no console errors, `/merge-pdf` renders (`h1` "Merge PDF"), and Merge PDF still produces a downloadable file.

### Security finding — pre-existing paywall bypass in `firestore.rules` (NOT fixed, NOT deployed)

Found while auditing the payment rules. It is present in the **backup copy too**, so it is not introduced by this work, but it is relevant because that file is the one waiting to be published.

`payments/{id}` `allow create` accepts `status == 'Confirmed'` from any signed-in user as long as `isExpectedPaymentPricing()` passes and `verificationSignature.size() >= 32`. Firestore rules cannot verify an HMAC, so a technical user can author a fake "confirmed" payment with any 32-char signature and then use the `getAfter(...)` grant branches on `users/{uid}` to raise `pageAllowance` / `subscriptionCredits` / `exclusiveUses` without paying.

**Deliberately not patched blind:** tightening it without a live Firebase project to test against risks breaking legitimate checkout. Correct fix is to move the payment record + entitlement write server-side using a service account (`GOOGLE_SERVICE_ACCOUNT_JSON`), after which the client can never author `Confirmed`. Must be done before taking real money.

### Rollback

Backup of the pre-SEO state: `D:\QA\Documents\DociPDF_Backups\pre-seo-2026-12-20`.
To roll back: restore `src/`, `dist/`, `server.ts`, `server.js`, `firestore.rules`, `package.json`, `index.html` from that folder, run `npm run build` and `npm run build:server`, rebuild the zip with `python make_deploy_zip.py`, upload in hPanel. The database schema is unchanged (only additive `blog_posts` rules), so no data migration is needed.

---

## 1. What is now live (verified)

| Item | Status | Evidence |
|---|---|---|
| `docipdf.com` registered | **Active** — expires 2027-12-17 | RDAP: `registration=2026-12-17`, status `client transfer prohibited` |
| DNS → Hostinger CDN | **Live** | A `2.57.91.167` / `88.222.222.45`; `www` CNAME → `www.docipdf.com.cdn.hstgr.net` |
| Domain attached to the app | **Connected** | hPanel: *"Domain docipdf.com was added to your website"* |
| HTTPS / SSL | **Valid** | `https://docipdf.com/` and `https://www.docipdf.com/` both serve the app |
| Homepage | **Serving** | "DociPDF – Every Document. Perfectly Prepared." |
| `/api/health` | **200 OK** | `{"ok":true,"service":"docipdf-server"}` |
| `/api/pricing` | **Serving** | Full plan/addon JSON with INR catalog |
| `/robots.txt` | **Correct** | `Sitemap: https://docipdf.com/sitemap.xml` |
| `/sitemap.xml` | **Correct** | 19 public pages listed |
| Gemini AI | **Configured** | `/api/integrations/status` → `geminiConfigured: true` |
| Deployed build = local source | **Identical** | SHA-256 match on `server.js`, `server.ts`, `DocumentRescuePage.tsx`, `useExclusiveAccess.ts`, `ExclusiveAccessBar.tsx`, `firestore.rules` |
| Build health | **Passing** | `npm run lint` clean, `npm run build` ✓ 1m23s |

**Deployment:** `docipdf-deploy.zip` · Express · Node 22.x · deploy completed 2026-12-17 22:24 · 0 runtime errors.

---

## 2. Environment variables on the server (hPanel → Environment variables)

Currently set (6):

| Key | Value |
|---|---|
| `APP_URL` | `https://docipdf.com` |
| `NODE_ENV` | `production` |
| `ADMIN_NOTIFICATION_EMAIL` | `shreyaravikumar29@gmail.com` |
| `PAYMENT_SIGNING_SECRET` | *(64-hex, set)* |
| `PAYMENT_WEBHOOK_SECRET` | *(64-hex, set)* |
| `GEMINI_API_KEY` | *(set — AI features active)* |

**Still required — only you can supply these:**

| Key | Where to get it |
|---|---|
| `RAZORPAY_KEY_ID` | Razorpay Dashboard → Account & Settings → API Keys |
| `RAZORPAY_KEY_SECRET` | same screen (shown once) |
| `SMTP_HOST` | e.g. `smtp.hostinger.com` |
| `SMTP_PORT` | `465` |
| `SMTP_SECURE` | `true` (for 465) |
| `SMTP_USER` | your mailbox, e.g. `orders@docipdf.com` |
| `SMTP_PASS` | that mailbox password |
| `SMTP_FROM` | `DociPDF <orders@docipdf.com>` |

**How to add:** hPanel → Websites → **docipdf.com** → **Environment variables** → *Add environment variable* → enter Key + Value → **Apply changes** (the app redeploys automatically, ~45 s).

> **Security:** never paste these into chat, email, or a document. Type them straight into the hPanel field. Values are masked after saving.

**What happens without them:** the site works and takes orders through the signed manual-payment flow, but no real card/UPI money is collected and no transactional email is sent. Add them before taking live payments.

---

## 3. Firestore security rules — publish before launch

The rules file is staged at:

- `D:\QA\Documents\firestore.rules`
- `D:\QA\Documents\DociPDF_firestore_rules.txt` (same content, .txt for easy copy)

Publish: **Firebase Console → Firestore Database → Rules** → paste entire file → **Publish**.

Project: `gen-lang-client-0073332276` · region `asia-south1`.

---

## 4. Final verification checklist (5 minutes, after adding keys)

1. Open `https://docipdf.com` in a private window — homepage loads, no console errors.
2. Sign in with Google — dashboard shows **5 free credits** and the balance chip in the header.
3. Open **Document Rescue** — it must show *"Purchase Document Rescue — ₹149"*, **not** a free upload box. This confirms separate-purchase gating.
4. Open **Privacy Radar** / **Trust Check** — a price bar must appear **before** running, and results appear **after** the charge.
5. Run any basic tool on a small PDF — credits drop by exactly the expected amount.
6. Confirm `https://docipdf.com/api/integrations/status` shows `razorpayConfigured: true` and `emailConfigured: true` once keys are added.

---

## 5. Remaining optional items

- **Deploy zip refresh:** the live build matches current source. Re-run `make_deploy_zip.py` and redeploy only if you change code.
- **Hostinger "17 vulnerabilities"** flag: package-level advisories in `node_modules`; does not block the app. Address in a maintenance window.
- **Bundle size:** main JS chunk is 3.0 MB (960 kB gzipped). Works fine; code-splitting would speed first load.
- **Email marketing / Domain Shield:** Hostinger upsells — not required for launch.

---

## 6. Known constraint

The site lives in **Shreya's** Hostinger account; this session operates with **collaborator access**. Purchases (plans, add-ons) and phone verification are blocked for collaborators by design. Domain registration and phone verification were completed with the account holder's OTP. Any future purchase must be made by Shreya directly.
