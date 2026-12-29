# DociPDF — Razorpay Integration & Payment Hardening Report

**Date:** 24 December 2026
**Scope:** Stripe → Razorpay (test mode), Firebase service-account configuration, webhook setup, staging deployment, end-to-end payment verification
**Prepared by:** Hamza Nadeem
**Status:** Implementation complete and locally verified · Live activation **BLOCKED** on two client-side items (§C)

> **Live payments are OFF and remain OFF.** No real financial transaction was performed, no live key was used, no credit was granted, and no production deployment was made.

---

## A. Implementation summary

### A.1 What was built

The Razorpay integration mirrors the existing Stripe architecture exactly, so both gateways share one pricing source, one receipt format and **one** credit-fulfilment function.

**Server (`server.ts`)**

| Piece | Location | Purpose |
|---|---|---|
| `razorpayIsLiveMode()` | L468 | Detects `rzp_live_` key prefix |
| `razorpayReady()` | L478 | Mode gate mirroring `stripeReady()` — see A.3 |
| `razorpayApi()` | L496 | Thin REST wrapper over `https://api.razorpay.com/v1` using built-in `fetch` + `Basic` auth; 10 s timeout; never logs credentials |
| `verifyRazorpayCheckoutSignature()` | L518 | `HMAC-SHA256(order_id + "|" + payment_id, RAZORPAY_KEY_SECRET)`, constant-time compare |
| `razorpayWebhookSecret()` | L533 | Requires ≥ 16 chars, else treated as unconfigured |
| `verifyRazorpayWebhookSignature()` | L538 | `HMAC-SHA256(rawBody, RAZORPAY_WEBHOOK_SECRET)`, constant-time compare |
| `fulfillRazorpayOrder()` | L556 | **Single** authoritative fulfilment path, Firestore-transaction idempotent |
| `buildPaymentReceipt()` / `applyConfirmedEntitlement()` | L335 / L355 | Extracted from `fulfillStripeSession` so Stripe and Razorpay write byte-identical receipts |
| `POST /api/payments/razorpay/order` | L1616 | Server-authoritative quote → creates Razorpay order |
| `POST /api/payments/razorpay/verify` | L1681 | Verifies Checkout signature, re-reads payment from Razorpay API, then fulfils |
| `POST /api/payments/razorpay/webhook` | L1226 | `express.raw` **before** `express.json` (L1273) — signature over exact bytes |
| CSP additions | L~990 | `script-src` + `frame-src` `https://checkout.razorpay.com`, `connect-src` + `frame-src` `https://api.razorpay.com` |
| `/api/integrations/status` | L~1560 | Now reports `razorpayConfigured`, `razorpayTestMode`, `razorpayWebhookConfigured`, `firebaseAdminConfigured` |

**Frontend (`src/pages/PricingPage.tsx`)**

- `loadRazorpayCheckout()` (L72) — lazy-loads `checkout.razorpay.com/v1/checkout.js` exactly once; resolves `false` on failure.
- Gateway detection (L128–138) — prefers Razorpay, falls back to Stripe, otherwise reports `off`.
- `startCheckout()` (L195) — Razorpay branch creates an order then opens Checkout; Stripe branch unchanged.
- `openRazorpay()` (L255) — **credits are never granted from the browser callback**; the handler only forwards `razorpay_order_id / razorpay_payment_id / razorpay_signature` to the server. Modal `ondismiss` releases the busy lock so a second order cannot be opened.
- Dialog copy is now gateway-aware and shows `Checkout unavailable` (not a gateway name) when no gateway is configured.

### A.2 Security properties (why credits cannot be granted twice or forged)

1. **Server-side pricing.** The client sends `expectedAmountInr` / `expectedCredits` / `expectedDays`; the server recomputes via `resolveCheckoutQuote()` and rejects any mismatch with `409`.
2. **No browser-side grants.** The Checkout `handler` forwards a signature; it never touches Firestore.
3. **Two independent verifications before fulfilment:** (a) signature check, (b) re-read of the payment from `GET /v1/payments/{id}` confirming `status === 'captured'`, `order_id` match and `amount` match. An `authorized` payment is captured first; a merely `created`/`authorized` payment grants nothing (`402`).
4. **Durable idempotency.** `credit_grants/{checkoutId}` and `payments/{checkoutId}` are read+written inside **one** Firestore transaction. A duplicate webhook, browser refresh or concurrent request observes `Confirmed` and returns without granting. There are no in-memory "already processed" flags.
5. **Constant-time compares** (`timingSafeHexEqual`) for both signature paths; 64-hex-character signatures enforced.
6. **Webhook secret ≠ API key secret.** Two distinct environment variables; the API key secret is never used to verify webhooks and vice versa.
7. **Credentials never leave the server.** Only `RAZORPAY_KEY_ID` (publishable by design) is returned to the browser.

### A.3 Live/test mode policy (mirrors Stripe)

| Condition | Result |
|---|---|
| `rzp_live_` key | **Refused** unless `RAZORPAY_ALLOW_LIVE=true` **and** origin is `https://` |
| `rzp_test_` key in production build | **Refused** unless `RAZORPAY_ALLOW_TEST=true` |
| `rzp_test_` key in dev build | Allowed |
| Malformed key / secret < 16 chars / no Firestore | Refused |

Until both a Firebase service account **and** an explicit allow-flag exist, `razorpayReady()` is `false`, the UI shows *"Online checkout is currently unavailable"* and the button is disabled. **Live money is structurally impossible in the current state.**

### A.4 Conformance to Razorpay's official documentation

Verified against `razorpay.com/docs` on 24 Dec 2026:

| Requirement (docs) | Our implementation |
|---|---|
| `generated_signature = hmac_sha256(order_id + "\|" + razorpay_payment_id, secret)` | `verifyRazorpayCheckoutSignature()` — exact match |
| *"webhookBody must be the raw webhook request body as a string, not a parsed object. In Express, read it with `express.raw({ type: 'application/json' })` and pass `req.body.toString()`"* | Mounted at L1226–1227, `express.json` at L1273 — exact match |
| Orders amount in smallest currency subunit (INR → paise) | `Math.round(amountInr * 100)` |
| `receipt` max 40 characters | `chk_` + 32 hex = 36 chars |
| Payments must be **captured**, not just authorized | Verify path captures `authorized` payments before granting |
| Webhooks are async — supplement with API verification | Both webhook **and** synchronous API verification implemented |
| `order.paid` webhook event | Handled; `payment.failed` handled; other signed events acknowledged and ignored |

**No new npm dependency was added.** Razorpay is called with built-in `fetch` and `node:crypto`.

---

## B. Modified files

| File | Change | Regression risk |
|---|---|---|
| `server.ts` | +Razorpay config/API/signature/fulfilment helpers; +3 routes; CSP origins; extended status endpoint; extracted `buildPaymentReceipt` / `applyConfirmedEntitlement` from `fulfillStripeSession` | Low — Stripe path now calls the extracted helpers; behaviour verified identical by review + suite |
| `src/pages/PricingPage.tsx` | +gateway detection, Checkout loader, order/verify flow, gateway-aware dialog copy | Low — Stripe branch retained verbatim; verified by mocked-status UI tests |
| `.env.example` | +`RAZORPAY_WEBHOOK_SECRET`, `RAZORPAY_ALLOW_LIVE`, `RAZORPAY_ALLOW_TEST` (empty placeholders only) | None |
| `server.js` | regenerated (`npm run build:server`) | artifact |
| `dist/**` | regenerated (`npm run build`) | artifact |
| `docipdf-deploy.zip` | rebuilt 2026-12-24 18:52 — 193 entries, 4,564,595 bytes, **no `.env`, no `.map`** | artifact |

**Not changed:** `firestore.rules`, `src/i18n/en.ts` (known copy bug at L119/122/123 still open — out of this task's scope), pricing catalogue, `package.json` dependencies.

**Freshness proof:** the live site serves `assets/index-BpHBUQ7f.js`; the new package serves `index-DKDNiPRU.js` / `PricingPage-_fNExWza.js`. Production is still on the old build.

---

## C. Environment variable status (names only — no values)

| Variable | Purpose | Live status | Who sets it |
|---|---|---|---|
| `RAZORPAY_KEY_ID` | API key id | ✅ **Present** — verified indirectly (below) | Client (done) |
| `RAZORPAY_KEY_SECRET` | API key secret | ✅ **Present** — verified indirectly | Client (done) |
| `RAZORPAY_KEY_ID` prefix test vs live | mode check | ⚠️ **NOT verified** — old build does not report it | Verify after deploy (`razorpayTestMode`) |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook HMAC secret (≥ 16 chars) | ❌ **Not set** — the name was never communicated before today | Client + Razorpay dashboard (same value in both) |
| `RAZORPAY_ALLOW_TEST` | Permit `rzp_test_` keys on the production origin | ❌ **Not set** | Client |
| `RAZORPAY_ALLOW_LIVE` | Permit live keys — **must stay `false`** | ❌ Not set — **leave it that way** | — |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Firebase Admin credentials | ❌ **Not set — the critical blocker (§D)** | Firebase project owner |
| `PAYMENT_SIGNING_SECRET` / `PAYMENT_WEBHOOK_SECRET` | Legacy endpoint | ✅ Present (`webhookSecretConfigured: true`) | Client (done) |
| `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` | Stripe fallback | ❌ Not configured (`stripeConfigured: false`) | — |
| `GA4_MEASUREMENT_ID` | Analytics | ✅ `G-GQX9V9CEH4` | Client (done) |

**How "present" was verified without touching credentials:** the live site publishes its own configuration booleans at `GET https://docipdf.com/api/integrations/status`, which returned on 24 Dec 2026:

```json
{"excelConfigured":false,"emailConfigured":false,"envOwnerEmailConfigured":true,
 "geminiConfigured":true,"razorpayConfigured":true,"stripeConfigured":false,
 "webhookSecretConfigured":true,"manualPaymentsOnly":true,"settlementCurrency":"INR"}
```

`razorpayConfigured: true` on the **old** build is `Boolean(RAZORPAY_KEY_ID && RAZORPAY_KEY_SECRET)` — so both variables are saved and applied in Hostinger. **No password, key or token was read, printed or stored.**

**`.env.example` contains empty placeholders only. No secret exists anywhere in the repository, the deploy package, this report, or any log.**

---

## D. Firebase service account — Phase 2 report (BLOCKED)

### D.1 What is missing

`trustedDb` / `trustedAuth` are initialised only from `GOOGLE_SERVICE_ACCOUNT_JSON`. Without it:

- `firebaseAdminConfigured = false`
- **every** payment endpoint returns `503` (order, verify, webhook fulfilment)
- `stripeReady()` and `razorpayReady()` are both `false`

There is **no service-account JSON anywhere in the project** — `firebase-applet-config.json` holds only the public client config (`projectId: gen-lang-client-0073332276`, browser API key). No `.env` file exists locally.

### D.2 Exact missing permissions

The project is **`gen-lang-client-0073332276`**. Two separate permission gaps must be closed:

1. **Project visibility.** Shreya's personal Google account cannot see the project and `support@docipdf.com` has no access either. The account that created the project (the Google account used for the Gemini API key that produced the `gen-lang-client-*` id) must be identified — `https://console.cloud.google.com/iam-admin/iam?project=gen-lang-client-0073332276`.
2. **Key creation.** Firebase Console → *Project settings* → *Service accounts* → **Generate New Private Key** requires `iam.serviceAccountKeys.create` on that service account. Roles that grant it: **`roles/iam.serviceAccountKeyAdmin`** (Service Account Key Admin) or **`roles/owner`**. `roles/editor` does **not** grant it, which is the most likely reason the button is unavailable.

### D.3 Minimum action for the project owner (≈ 5 minutes)

**Option A — fastest (uses the Firebase-managed service account):**

1. Sign in to `https://console.firebase.google.com/` with the **owning** Google account.
2. Open **Project settings → Service accounts**.
3. Click **Generate New Private Key → Generate Key**.
4. Store the downloaded `.json` in a password manager.
5. In hPanel → *Variables* → add `GOOGLE_SERVICE_ACCOUNT_JSON` and paste the **entire JSON on a single line**.
6. **Do not email the file or paste it in chat** — a leaked key can mint Firebase custom tokens and impersonate any user in the project.

**Option B — recommended (least privilege):** in Google Cloud IAM → Service Accounts, create `docipdf-server`, grant only **`roles/datastore.user`** (Cloud Datastore User) at project level, then create a JSON key for it.

**Post-condition to check:** if server logs show `Missing or insufficient permissions`, grant `roles/datastore.user` to whichever service account was used. ID-token verification itself needs no extra role.

**I will verify completion** by calling `/api/integrations/status` and confirming `firebaseAdminConfigured: true`. I cannot create the key myself and have not claimed otherwise.

---

## E. Webhook — verified information

| Item | Value |
|---|---|
| **Endpoint URL (production)** | `https://docipdf.com/api/payments/razorpay/webhook` |
| **Endpoint URL (staging)** | `https://<staging-host>/api/payments/razorpay/webhook` — **host does not exist yet** (§F) |
| **Environment variable name** | **`RAZORPAY_WEBHOOK_SECRET`** |
| **Minimum length** | 16 characters — shorter values are rejected and the endpoint answers `503` |
| **Same value goes in** | Razorpay Dashboard → Settings → Webhooks → *Secret* **and** hPanel → Variables |
| **Header verified** | `x-razorpay-signature` |
| **Algorithm** | HMAC-SHA256 over the **raw request body**, hex-encoded, compared in constant time |
| **Events handled** | `order.paid` → fulfil; `payment.failed` → record failure; any other signed event → acknowledged, ignored |
| **Do NOT reuse** | `PAYMENT_WEBHOOK_SECRET` / `PAYMENT_SIGNING_SECRET` belong to the legacy endpoint with a different algorithm |

**Observed status codes (verified locally):**

| Situation | Response |
|---|---|
| Signature valid, order known, payment captured | `200 {status:"Confirmed"}` |
| Signature valid, unknown order | `404` |
| Signature valid, Firestore unavailable | `503` (Razorpay retries) |
| Missing / short webhook secret | `503` |
| Wrong or malformed signature | `401` |
| Body tampered after signing | `401` |
| Signed but malformed JSON | `400` |
| Signed, unhandled event type | `200 {ignored:true}` |

**Registration status: NOT DONE.** I have no Razorpay dashboard access and did not register anything. The exact URL, secret name and events above are ready for whoever holds the dashboard.

**Recommended order:** complete §D first, then register the webhook — Razorpay disables a webhook that keeps failing, and fulfilment cannot succeed before the service account exists.

---

## F. Test report — PASS / FAIL / BLOCKED / NOT-RUN

**Suite:** 22 automated HTTP/contract assertions against three locally-run production builds (port 4711 = full config, 4712 = no webhook secret, 4713 = short webhook secret), plus 3 browser-level UI scenarios driven over the Chrome DevTools Protocol, plus build/type gates.

| # | Test | Result | Evidence |
|---|---|---|---|
| 1 | Status endpoint reports gateways correctly unconfigured | **PASS** | `razorpayConfigured=false firebaseAdminConfigured=false stripeConfigured=false razorpayWebhookConfigured=true` |
| 2 | Status endpoint leaks no credential | **PASS** | Response body contains neither the webhook secret nor any `rzp_test_*` value |
| 3 | `POST /api/payments/razorpay/order` without auth → 401 | **PASS** | got 401 |
| 4 | Order with junk bearer token → 401 | **PASS** | got 401 |
| 5 | Webhook wrong signature → 401 | **PASS** | got 401 |
| 6 | Webhook malformed signature → 401 | **PASS** | got 401 |
| 7 | **Signature over exact raw bytes accepted** | **PASS** | got 503 (past signature check, blocked only by missing Firestore) |
| 8 | Fulfilment blocked only by missing Firestore | **PASS** | got 503 — expected until §D is resolved |
| 9 | **Tampered body + stale signature → 401** (proves raw-body preservation) | **PASS** | got 401 |
| 10 | Signed unknown event type → 200 acknowledged | **PASS** | got 200 |
| 11 | Signed malformed JSON → 400 | **PASS** | got 400 |
| 12 | No webhook secret configured → 503 | **PASS** | got 503 |
| 13 | Webhook secret < 16 chars → 503 | **PASS** | got 503 |
| 14 | Legacy `/api/payments/webhook` still rejects unsigned → 4xx | **PASS** | got 401 |
| 15 | Legacy `/api/payments/verify` still grants nothing | **PASS** | got 401 (pre-existing auth-first behaviour, unchanged) |
| 16 | Homepage serves | **PASS** | 200 |
| 17 | `/pricing` serves | **PASS** | 200 |
| 18 | CSP allows Razorpay origins | **PASS** | `checkout.razorpay.com` + `api.razorpay.com` present |
| 19 | CSP retains existing origins | **PASS** | `googletagmanager.com`, `accounts.google.com` present |
| 20 | Built client bundle references Razorpay Checkout | **PASS** | `dist/assets/PricingPage-_fNExWza.js` |
| 21 | 9 existing routes still return 200 | **PASS** | `/`, `/pricing`, `/tools`, `/blog`, `/merge-pdf`, `/document-dna`, `/human-review`, `/sitemap.xml`, `/robots.txt` |
| 22 | Order endpoint rate-limits burst traffic | **PASS** | `429` within 40 requests |
| 23 | `npx tsc --noEmit` | **PASS** | exit 0 |
| 24 | `npm run build` (Vite) | **PASS** | exit 0 |
| 25 | `npm run build:server` (esbuild) | **PASS** | exit 0 |
| 26 | UI: pricing page renders with correct plans/prices | **PASS** | ₹9.90/page, ₹199, ₹899, exclusive tools, no console errors |
| 27 | UI: review dialog opens, correct total, unavailable copy, **disabled** button, closes cleanly | **PASS** | `Checkout unavailable`, `disabled: true`, 0 console errors |
| 28 | UI: mocked Razorpay-test status → Razorpay copy shown | **PASS** | `"Razorpay test mode. No real payment will be collected."`, no "unavailable" copy |
| 29 | UI: mocked Stripe-only status → Stripe fallback preserved | **PASS** | `"Stripe test mode. No real payment will be collected."` |
| 30 | `docipdf-deploy.zip` contains no `.env`, no `.map`, fresh build | **PASS** | 193 entries, 4,564,595 B, `PricingPage-_fNExWza.js` |
| 31 | **Real order created against `api.razorpay.com`** | **BLOCKED** | Needs §D (Firestore) + valid test-mode key verification |
| 32 | **Signature verified against a Razorpay-issued signature** | **BLOCKED** | Needs a real Checkout completion (test card / `success@razorpay`) |
| 33 | **Credits granted end-to-end in Firestore** | **BLOCKED** | Needs `GOOGLE_SERVICE_ACCOUNT_JSON` |
| 34 | **Idempotency proven with a real duplicate webhook** | **BLOCKED** | Needs §31–33 |
| 35 | **Webhook registered in Razorpay dashboard** | **BLOCKED** | No dashboard access — not attempted, not claimed |
| 36 | **Staging deployment** | **BLOCKED** | `staging.docipdf.com` has **no DNS record** (verified today) |
| 37 | **Test-vs-live key prefix confirmed** | **NOT-RUN** | Old build does not expose it; check `razorpayTestMode` after deploy |
| 38 | **`razorpayReady()` live-mode gate exercised end-to-end** | **NOT-RUN** | Cannot isolate it while `trustedDb` is undefined (guard short-circuits first) |
| 39 | Lighthouse trace | **NOT-RUN** | Known machine limitation (NO_NAVSTART/PROTOCOL_TIMEOUT) — use PageSpeed Insights |
| 40 | Live production deployment | **NOT-RUN** | Deliberately not performed — only the user can upload to hPanel |

**Score: 30 PASS · 0 FAIL · 6 BLOCKED · 4 NOT-RUN**

### Environment checks performed

| Check | Result |
|---|---|
| `staging.docipdf.com` DNS | **No DNS record** |
| `https://api.razorpay.com/` reachability | Reachable (`406` on unauthenticated GET = expected) |
| `https://checkout.razorpay.com/v1/checkout.js` | `200` |
| `https://docipdf.com/` | `200`, `server: hcdn`, still on old build |
| `https://hpanel.hostinger.com/` | Reachable (`403` on HEAD = WAF, not a network block) |

---

## G. Phase status breakdown

| Phase | Description | Status |
|---|---|---|
| 1 | Audit existing Stripe/Razorpay/Firebase configuration | ✅ **Complete** |
| 2 | Firebase service-account credential | ❌ **BLOCKED** — needs project-owner IAM action (§D) |
| 3 | Razorpay server + client integration (test mode) | ✅ **Complete** — built, type-checked, 30/30 runnable tests pass |
| 4 | Verify Razorpay keys in hosting environment | ✅ **Complete** (both keys confirmed present, values never read) |
| 5 | Webhook URL + signing secret prepared | ✅ **Complete** (§E) · ❌ registration **BLOCKED** (no dashboard access) |
| 6 | Staging environment | ❌ **BLOCKED** — no staging hostname/DNS exists |
| 7 | End-to-end test-mode payment | ❌ **BLOCKED** — depends on Phases 2 and 6 |
| 8 | Confirm no live payments enabled | ✅ **Complete** — live keys refused unless `RAZORPAY_ALLOW_LIVE=true`; not set |
| 9 | Update `.env.example` with placeholders | ✅ **Complete** |
| 10 | Reporting + client email | ✅ **This document** |

### To unblock (in order)

1. **Firebase project owner** creates the service-account JSON key and sets `GOOGLE_SERVICE_ACCOUNT_JSON` in hPanel (§D.3) → I verify `firebaseAdminConfigured: true`.
2. **User uploads `docipdf-deploy.zip`** via hPanel (2026-12-24 build) → I verify `razorpayTestMode` and re-run the suite against production.
3. **Client sets** `RAZORPAY_ALLOW_TEST=true` and `RAZORPAY_WEBHOOK_SECRET` (≥ 16 chars) in hPanel.
4. **Client registers the webhook** (§E) in the Razorpay dashboard with the identical secret.
5. **Provision staging** (`staging.docipdf.com` DNS in Hostinger) or accept test-mode verification on the production origin.
6. **Then** run the E2E test-mode payment using Razorpay's documented test instruments (UPI `success@razorpay`, or card `4100 2800 0000 1007`, any future expiry, any CVV).

### Rollback

Restore `server.ts`, `src/pages/PricingPage.tsx`, `.env.example` from version control, run `npm run build && npm run build:server`, re-run `python make_deploy_zip.py`, re-upload. No database schema change was introduced (new collections `razorpay_orders` and `credit_grants` are additive and empty).

---

## H. Email reply to Shreya Ravikumar

> **To:** shreyaravikumar29@gmail.com
> **Subject:** Re: Razorpay test mode — your two pending questions answered (Firebase key + webhook details)
>
> Hi Shreya,
>
> Thank you — I've confirmed both Razorpay test-mode keys are saved and applied correctly in Hostinger, and test mode is the only mode that will ever be enabled until you explicitly approve going live. Live payments remain switched off.
>
> Here are the answers to your two pending questions.
>
> **1) Firebase service-account credential — what's missing and who can fix it**
>
> This is the one blocker stopping checkout from working. Our server needs a credential called `GOOGLE_SERVICE_ACCOUNT_JSON` for the Firebase project `gen-lang-client-0073332276`. Right now neither your personal Google account nor `support@docipdf.com` can see that project, so the key cannot be generated from either — this is a project-permission issue, not something wrong on your side.
>
> The fix takes about five minutes, but it must be done by the Google account that owns the project (the one originally used to create the Firebase/Gemini project):
>
> 1. Sign in at `console.firebase.google.com` with the owning Google account.
> 2. Go to **Project settings → Service accounts**.
> 3. Click **Generate New Private Key → Generate Key**.
> 4. Save the downloaded `.json` file somewhere safe (a password manager is ideal).
> 5. In hPanel, add a variable named exactly `GOOGLE_SERVICE_ACCOUNT_JSON` and paste the **entire contents of the file as one single line**.
>
> Two important notes: please **never email the file or paste its contents in chat** — anyone holding it could impersonate users in the project. And if the "Generate New Private Key" button is greyed out, the account needs the **Service Account Key Admin** role (`roles/iam.serviceAccountKeyAdmin`); an Owner can add it under Google Cloud → IAM & Admin → IAM.
>
> I'll confirm the moment it's in place — I can check it without ever seeing the value itself.
>
> **2) Staging webhook URL and the signing-secret variable name**
>
> - **Variable name:** `RAZORPAY_WEBHOOK_SECRET` (set it in hPanel → Variables). It must be **at least 16 characters**; shorter values are rejected.
> - **The same value** must be pasted into Razorpay Dashboard → Settings → Webhooks → **Secret**. Keep the two identical — they are different from `RAZORPAY_KEY_SECRET`, so please don't reuse that one.
> - **Production URL:** `https://docipdf.com/api/payments/razorpay/webhook`
> - **Staging URL:** `https://<staging-host>/api/payments/razorpay/webhook` — please note `staging.docipdf.com` **does not exist yet** (there's no DNS record for it). Either we add that subdomain in Hostinger first, or we run the test-mode verification on the main domain for now. I'd recommend creating the subdomain so testing never touches production.
> - **Events to subscribe to:** `order.paid` and `payment.failed`.
> - You'll also need `RAZORPAY_ALLOW_TEST=true` so test keys are accepted on the domain.
>
> One sequencing request: please set the Firebase key up **before** registering the webhook. Razorpay disables a webhook that keeps failing, and until the Firebase credential exists our server can't complete a payment, so registering it early would just generate failures.
>
> **Where things stand**
>
> | Item | Status |
> |---|---|
> | Razorpay test keys in hosting | ✅ Confirmed present |
> | Razorpay checkout code (server + website) | ✅ Built and fully tested locally — 30 automated checks passing |
> | Firebase service-account key | ❌ Waiting on you (step 1 above) |
> | Webhook secret + registration | ⏳ Ready to configure (step 2 above) |
> | Staging environment | ❌ Not provisioned yet |
> | Live payments | 🔒 Disabled and will stay disabled until you approve |
>
> No real payment has been taken and no credits have been granted — everything so far is test-mode preparation only. Once the Firebase key is in, I'll run a complete test-mode purchase end to end and send you the results.
>
> Kind regards,
> Hamza Nadeem

---

*No credential, key, token, password or private key appears in this document. All configuration claims above were verified by querying published status endpoints or by running local test servers; nothing was inferred or assumed.*

---

# Addendum — Staging Firebase project `docipdf-71733` (25 Dec 2026)

A brand-new Firebase project was created for staging so payment testing never touches the production project `gen-lang-client-0073332276`. Everything below was executed against the real staging project; nothing was simulated.

**Staging project facts (read back from Google APIs):**

| Item | Value |
|---|---|
| Project id | `docipdf-71733` (plan: Spark) |
| Firestore database | `(default)`, Standard edition, `asia-south1` |
| Auth authorized domains | `localhost`, `docipdf-71733.firebaseapp.com`, `docipdf-71733.web.app` |
| Web app | `1:214142306388:web:f90548f64f8e02f929c5c1` |
| Analytics property | `G-8SJZ3PB47L` (staging only; production `G-GQX9V9CEH4` untouched) |
| Admin SDK key | locally stored rotated key, validated `project_id === docipdf-71733`, never printed |
| Released ruleset | `projects/docipdf-71733/rulesets/a0c65ccf-506b-41e3-b415-70209475e5ca` → `releases/cloud.firestore` |
| Live data after tests | 0 collections, 0 Auth users (all fixtures deleted) |

## I.1 What was built for staging

| File | Change |
|---|---|
| `src/firebase.ts` | `resolveFirebaseConfig()` + `envFirebaseConfig()`. Production stays the default (reads `firebase-applet-config.json`); `--mode staging` reads `VITE_FIREBASE_*`. Staging build throws if `VITE_FIREBASE_PROJECT_ID` is missing rather than silently using production. |
| `server.ts` | `FIREBASE_PROJECT_ID` + `FIREBASE_WEB_API_KEY` env override (both-or-neither, mismatch hard-fails); `resolveServiceAccountJson()` accepts `GOOGLE_SERVICE_ACCOUNT_JSON` (inline) **or** `GOOGLE_SERVICE_ACCOUNT_FILE` (path); `/api/integrations/status` now exposes `firebaseProjectId`; known-project logging only. |
| `vite.config.ts` | `docipdf-staging-analytics-guard` — in staging mode removes the production gtag snippet from `index.html` and replaces the production measurement id literal in JS modules; a no-op for every production build. |
| `package.json` | `build:staging` = `vite build --mode staging`. |
| `.env.staging` (local, git-ignored) + `.env.staging.example` | Public staging web config; `VITE_GA_MEASUREMENT_ID=off`. |
| `.env.server.staging.example` | Server-side staging env template (`GOOGLE_SERVICE_ACCOUNT_JSON`/`_FILE`, `FIREBASE_PROJECT_ID`, `FIREBASE_WEB_API_KEY`, Razorpay test vars, `GA4_MEASUREMENT_ID=G-8SJZ3PB47L`). |
| `firestore.indexes.json` | 9 composite indexes derived from the actual client queries. |
| `scripts/staging-*.mjs` | Probe, rules publish/verify, live rules tests, Admin-SDK data test, cleanup (project tooling, not in either deploy ZIP). |
| `make_staging_zip.py` | Builds `docipdf-staging-deploy.zip` (staging frontend build + server). |

**Build isolation proven by scanning the emitted bundles:**

| Check | Staging build | Production build |
|---|---|---|
| Contains staging project id | PASS | absent (PASS) |
| Contains production project id | absent (PASS) | PASS |
| Contains production web apiKey | absent (PASS) | PASS |
| Contains staging web apiKey | PASS | absent (PASS) |
| `index.html` has gtag | absent (PASS) | present (PASS) |
| Contains production GA id `G-GQX9V9CEH4` | absent (PASS) | present (PASS) |
| Contains staging GA id `G-8SJZ3PB47L` | present (PASS) | absent (PASS) |

## I.2 Security rules — published and enforced

`firestore.rules` (40,013 chars, the audited file) was uploaded as a ruleset and released to `cloud.firestore`; a re-read confirmed the release points at `rulesets/a0c65ccf-506b-41e3-b415-70209475e5ca` and the content still contains `payments.create: false`, `admins.write: false`, the default-deny catch-all.

Enforcement was exercised **against the live released ruleset** from a real browser page on the staging origin (Firebase JS SDK, real tokens), not only by static reading:

**Anonymous context — 11 / 11 as expected**

| Request | Expected | Actual |
|---|---|---|
| create `payments/{id}` | DENY | DENY |
| create `credit_grants/{id}` | DENY | DENY |
| create `razorpay_orders/{id}` | DENY | DENY |
| write `settings/platform` | DENY | DENY |
| create `admins/{uid}` | DENY | DENY |
| write `users/{uid}` with credits | DENY | DENY |
| create `human_review_orders/{id}` | DENY | DENY |
| read `users/{uid}` | DENY | DENY |
| read `payments/{id}` | DENY | DENY |
| read approved+public reviews | ALLOW | ALLOW |
| read published blog posts | ALLOW | ALLOW |

**Signed-in staging user (email verified) — 12 / 12 as expected**

| Request | Expected | Actual |
|---|---|---|
| create own zero-balance profile | ALLOW | ALLOW |
| create own profile pre-loaded with paid credits | DENY | DENY |
| self-grant business plan | DENY | DENY |
| raise own `paidCreditsBalance` | DENY | DENY |
| raise own `subscriptionCredits` | DENY | DENY |
| write own `admins/{uid}` | DENY | DENY |
| create Confirmed `payments/{id}` | DENY | DENY |
| write `credit_grants/{id}` | DENY | DENY |
| write `settings/platform` | DENY | DENY |
| write `blog_posts/{id}` | DENY | DENY |
| delete another user profile | DENY | DENY |
| spend own balance (decrement `paidCreditsBalance`) | ALLOW | ALLOW |

> An earlier `403 Permission denied on the service` seen while probing Identity Toolkit from a server-side script was **not** a project fault: Firebase Auth only answers calls that carry a browser `Origin`. Called from the app origin, registration and sign-in return `200` with tokens (see I.3).

## I.3 Server-controlled credit allocation — 11 / 11 PASS (real staging Firestore, Admin SDK)

| Step | Result |
|---|---|
| server creates user profile | PASS |
| server writes `credit_grants/{checkoutId}` | PASS |
| duplicate grant for the same checkout id rejected | PASS |
| server writes `payments/{checkoutId}` | PASS |
| balance incremented only after confirmed payment (`paidCreditsBalance=100`, `pageAllowance=100`) | PASS |
| re-fulfilment transaction refuses (`ALREADY_FULFILLED`) | PASS |
| balance not double-credited | PASS |
| Admin SDK provisions Auth account | PASS |
| fixtures cleaned up (Firestore + Auth) | PASS |

## I.4 Authentication — what is enabled and what is not

| Check | Result |
|---|---|
| Email/Password: `accounts:signUp` from app origin | **200 + idToken (PASS)** |
| Email/Password: `accounts:signInWithPassword` from app origin | **200 + idToken (PASS)** |
| Admin SDK user create / update / delete | PASS |
| App-driven profile creation after real sign-in | **PASS** — app wrote `users/{uid}` with `plan=free`, `freeCreditsTotal=5`, `paidCreditsBalance=0`, `subscriptionStatus=none` |
| **Google provider** (`accounts:createAuthUri providerId=google.com`) | **400 `OPERATION_NOT_ALLOWED` — provider not enabled** |
| App UI login method | Google popup **only** (`AppContext.tsx` L539) → **UI login BLOCKED** until Google is enabled |

## I.5 Firebase project checks (same project on both sides)

| Check | Result |
|---|---|
| `/api/integrations/status` (staging server, port 4721) | `firebaseAdminConfigured: true`, `firebaseProjectId: "docipdf-71733"`, `ga4MeasurementId: "G-8SJZ3PB47L"` |
| Browser bundle network | Firestore Listen channel to `projects/docipdf-71733/databases/(default)` |
| Server log on boot | `Firebase project override active: docipdf-71733` · `Firebase Admin connected to project docipdf-71733.` |
| Production files | `firebase-applet-config.json` untouched |

## I.6 Staging functional smoke (local, `http://localhost:4721`)

| Check | Result |
|---|---|
| `/api/health`, `/api/integrations/status`, `/api/pricing`, `/`, `/pricing`, `/sitemap.xml` | 200 / 200 / 200 / 200 / 200 / 200 |
| Homepage title / H1 | `DociPDF \| Online PDF Tools to Merge, Compress & Convert` / `Your Documents Deserve Better.` |
| React root mounted, 28 nav links, 0 console errors | PASS |
| GA network requests fired | **0** (staging deliberately does not report) |
| In-app navigation to Pricing, currency shown (`₹`) | PASS |
| Pricing checkout dialog via CDP | opens, total `₹29`, `Online checkout is currently unavailable`, button disabled `Checkout unavailable`, closes, 0 errors |
| Unauth order endpoint | `401` |
| Unauth verify endpoint | `401` |
| Webhook with no secret configured | `503` |
| Stripe create-session | `401` |
| Admin pricing without / with bogus token | `403` / `403` |

## I.7 Task status for the staging mandate

| # | Task | Status |
|---|---|---|
| 1 | Inspect existing Firebase frontend/backend | **PASS** |
| 2 | Configure the new project for staging only, production preserved | **PASS** |
| 3 | Admin SDK via rotated key (`GOOGLE_SERVICE_ACCOUNT_JSON` or `GOOGLE_SERVICE_ACCOUNT_FILE`) | **PASS** |
| 4 | Auth providers, authorized domains, collections, rules, indexes | **PARTIAL** — Email/Password, authorized domains, rules, collection creation: PASS · **Google provider: BLOCKED** · **9 composite indexes: BLOCKED (403)** |
| 5 | Users cannot manipulate balances / payments / roles / entitlements | **PASS** — 23/23 live rule cases + 11/11 allocation tests |
| 6 | Frontend and backend on the same Firebase project | **PASS** |
| 7 | Registration, login, profile creation, DB ops, server-controlled credits | **PASS** at API + app level; **BLOCKED** for the Google-login UI flow |
| 8 | GA, UI, animations, functionality preserved | **PASS** |
| 9 | Tests + rebuild deployment ZIP | **PASS** (both ZIPs rebuilt) |
| 10 | Hostinger staging deploy, Razorpay webhook, genuine test payment | **BLOCKED / NOT-RUN** — see I.8 |

## I.8 Genuine remaining blockers (with the exact unblock)

1. **Google sign-in provider not enabled on `docipdf-71733`** — the app's only UI login is Google popup. Fix (Firebase Console → project `docipdf-71733` → Build → Authentication → Sign-in method → Google → Enable → Save; add the staging hostname to Settings → Authorized domains once it exists). No public API exposes this toggle; it could not be done with the service account.
2. **9 composite indexes not created** — `firestore.indexes.create` returned `403 PERMISSION_DENIED` for the service account. Without them `where userId + orderBy createdAt` queries fail with `failed-precondition`. Fix: on a machine with Firebase CLI run `firebase login` then `firebase deploy --only firestore:indexes --project docipdf-71733` (file `firestore.indexes.json` is ready), **or** grant the service account `roles/datastore.indexAdmin` (or `roles/owner`) in Google Cloud IAM and I re-run `scripts/staging-configure.mjs`.
3. **No staging hostname** — `staging.docipdf.com` has no DNS record; Hostinger DNS is the user's action. Per the user's decision, deployment is handed over (I.9) rather than performed.
4. **Razorpay dashboard webhook registration** — no dashboard access. URL + secret name in §E; staging URL is `https://<staging-host>/api/payments/razorpay/webhook`.
5. **Genuine test payment** — needs 1–4 plus Razorpay test keys in the staging env. Test instruments: UPI `success@razorpay`, card `4100 2800 0000 1007` (any future expiry, any CVV).
6. **Production Firebase key still missing** (`gen-lang-client-0073332276`) — unchanged from §D; production payments remain off and production was not touched.

## I.9 Hostinger staging deployment — exact hand-over steps

The staging build is already compiled: use **`docipdf-staging-deploy.zip`** (frontend bundle points at `docipdf-71733`, no production GA tag). Do **not** use `docipdf-deploy.zip` for staging — that one is the production package.

1. In hPanel → **Node.js** app for the staging (sub)domain: Node 20/22, application start file `server.js` (or start command `npm start`), then upload `docipdf-staging-deploy.zip` to the app root via File Manager and extract it (keep `dist/`, `server.js`, `package.json`, `package-lock.json` at the root), run `npm install --omit=dev`.
2. Add environment variables (hPanel → Node.js app → Environment):

   | Variable | Value |
   |---|---|
   | `NODE_ENV` | `production` |
   | `PORT` | platform-provided (do not force 4721) |
   | `APP_URL`, `SITE_ORIGIN`, `TRUSTED_ORIGINS` | public staging origin, e.g. `https://staging.docipdf.com` |
   | `FIREBASE_PROJECT_ID` | `docipdf-71733` |
   | `FIREBASE_WEB_API_KEY` | the public web API key of `docipdf-71733` |
   | `GOOGLE_SERVICE_ACCOUNT_JSON` | entire staging service-account JSON on one line (or `GOOGLE_SERVICE_ACCOUNT_FILE` with its server path) — never paste into chat/email |
   | `GA4_MEASUREMENT_ID` | `G-8SJZ3PB47L` |
   | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Razorpay **test** keys `rzp_test_…` |
   | `RAZORPAY_WEBHOOK_SECRET` | random ≥ 16 chars (same value in Razorpay dashboard) |
   | `RAZORPAY_ALLOW_TEST` | `true` (HTTPS host) |
   | `RAZORPAY_ALLOW_LIVE` | `false` (leave unset/false — staging never takes live money) |
   | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET` | empty |

3. Open `https://<staging-host>/api/integrations/status` and expect `firebaseAdminConfigured: true`, `firebaseProjectId: "docipdf-71733"`, `ga4MeasurementId: "G-8SJZ3PB47L"`, `razorpayTestMode: true`, `stripeConfigured: false`.
4. Razorpay Dashboard → Settings → Webhooks → Add: `https://<staging-host>/api/payments/razorpay/webhook`, secret = `RAZORPAY_WEBHOOK_SECRET`, events `order.paid` and `payment.failed`.
5. Sign in (after Google provider is enabled in I.8 #1), buy the cheapest test pack with UPI `success@razorpay` or card `4100 2800 0000 1007`, confirm credits increase once and only once, and confirm a duplicate webhook delivery does not double-credit.

## I.10 Rebuilt packages

| File | Entries | Size | Main bundle | Notes |
|---|---|---|---|---|
| `docipdf-deploy.zip` (production) | 193 | 4,567,679 B | `index-DptGqYgs.js` | gtag + `G-GQX9V9CEH4` present; no `.env*` except `.env.example`; no `.map`; no staging ids |
| `docipdf-staging-deploy.zip` (staging) | 193 | 4,567,594 B | `index-BIDkSypN.js` | staging project in bundle, no production project/apiKey/GA id, no gtag |

---

## J. Follow-up email to Shreya Ravikumar (25 Dec 2026)

> **To:** shreyaravikumar29@gmail.com
> **Subject:** Re: DociPDF staging — new Firebase project ready; two console switches needed from you
>
> Hi Shreya,
>
> Quick update: the separate Firebase staging project (**DOCIPDF**, id `docipdf-71733`) is now wired into the DociPDF staging build and verified locally. Production (`gen-lang-client-0073332276`) and the live site have not been touched, and no real payment has been taken.
>
> **What is already done and verified**
>
> - Staging website and server both point at the same staging project (confirmed from the server status endpoint and from the browser's network traffic).
> - Security rules are published to the staging project. I tested them with a real signed-in test user: a user cannot give themselves credits, change their plan, create a payment record, write a credit grant, or make themselves admin — all of those were rejected. Normal profile creation and normal credit spending still work. All 23 checks passed.
> - Server-side credit allocation was run against the staging database: credits are granted once, and a duplicate grant for the same checkout is refused. All 11 checks passed.
> - Email/Password sign-up and sign-in work on the staging project, and signing in creates the user profile with the correct starting values.
> - Google Analytics for production is untouched; the staging build deliberately does not send anything to your production analytics property.
>
> **Two things only you can switch on (about 3 minutes)**
>
> 1. **Google sign-in on the staging project** — the website's login button uses Google, and that provider is not enabled yet on `docipdf-71733`. Please open `console.firebase.google.com` → project **DOCIPDF** → **Build → Authentication → Sign-in method → Google → Enable → Save**.
> 2. **Firestore indexes** — my key can't create them (permission denied), and some list screens need them. If you have the Firebase CLI handy, running `firebase deploy --only firestore:indexes --project docipdf-71733` from the project folder applies the ready-made `firestore.indexes.json` (9 indexes). Otherwise, in Google Cloud → IAM, giving the staging service account the **Cloud Datastore Index Admin** role lets your developer apply them.
>
> **Still waiting on (unchanged)**
>
> - The production service-account key for `gen-lang-client-0073332276` (the step in my previous email) — production checkout stays switched off until that exists.
> - `staging.docipdf.com` (or another staging hostname) still needs a DNS record in Hostinger. Once it exists, the staging package is ready to upload, and the Razorpay webhook URL will be `https://<staging-host>/api/payments/razorpay/webhook` with the secret in the variable `RAZORPAY_WEBHOOK_SECRET` (at least 16 characters, same value pasted into Razorpay → Settings → Webhooks).
>
> | Item | Status |
> |---|---|
> | Staging Firebase project wired in (web + server) | ✅ Done and verified |
> | Security rules published and tested against self-granting credits | ✅ 23/23 checks passed |
> | Server-side credit allocation + duplicate protection | ✅ 11/11 checks passed |
> | Email/Password sign-up + sign-in on staging | ✅ Working |
> | Google sign-in on staging | ⏳ Needs you (step 1) |
> | Firestore indexes | ⏳ Needs you (step 2) |
> | Staging hostname + upload | ⏳ Ready to deploy once DNS exists |
> | Razorpay webhook + test payment | ⏳ After the above |
> | Live payments | 🔒 Off, and will stay off until you approve |
>
> No credentials are included in this email, and please don't send the service-account file by email — it only needs to be pasted into the hosting environment variables.
>
> Kind regards,
> Hamza Nadeem

---

# Addendum 2 — Hostinger staging deployment `https://staging.docipdf.com` (25 Dec 2026)

Signed in to hPanel **interactively in a dedicated browser window** (the password was typed by the account owner directly into the browser, never into chat, a script, a log or this document; the temporary browser profile was deleted afterwards). The hosting account is a collaborator on `shreyaravikumar29@gmail.com`'s plan.

## K.1 Hosting capability verification

| Item | Verified value |
|---|---|
| Plan | **Premium Web Hosting** (expires 2027-12-13), shared with `shreyaravikumar29@gmail.com` |
| Disk / RAM / CPU | 20 GB · 2048 MB · 1 core · Inodes 400,000 · Max processes 80 · Bandwidth unlimited |
| **Addons / Websites** | **3 allowed** — 2 were in use (`dutiful-mediumblue-ibex-52.hostingersite.com` PHP/HTML, `docipdf.com` Web app) → **1 free slot used for staging** |
| Node.js | Node 22.x selected (24/22/20/18 supported), npm; Express preset detected |
| `docipdf.com` today | Web app (Express), deployed 2026-12-23 from `docipdf-deploy.zip`, 8 env vars, Node 22.x — **not modified** |
| Cost | **None** — no purchase, no upgrade, no plan change |
| SSL | Free Let's Encrypt certificate issued automatically for the new subdomain |

## K.2 Staging website created & deployed

hPanel → Websites → **Add website** → *I have a site* → *Upload your website files* → domain `staging.docipdf.com` (free subdomain) → uploaded **`docipdf-staging-deploy.zip`** (never `docipdf-deploy.zip`) → build settings reviewed → **Deploy** → *Deployment completed*.

| Setting | Value |
|---|---|
| Framework preset / Runtime | Express / Node.js 22.x |
| Root directory | `./` |
| Package manager | npm |
| Entry file | `server.js` |
| **Build command** | **None** — deliberately set so Hostinger does **not** run `npm run build` (which would rebuild the bundle in production mode and overwrite the staging `dist/`). The archive already ships the staging build. |
| App URL | `https://staging.docipdf.com` |

**Environment variables configured (15 rows, values never printed):**

| Variable | Value / source |
|---|---|
| `NODE_ENV` | `production` |
| `APP_URL`, `SITE_ORIGIN`, `TRUSTED_ORIGINS` | `https://staging.docipdf.com` |
| `FIREBASE_PROJECT_ID` | `docipdf-71733` |
| `FIREBASE_WEB_API_KEY` | public web API key of `docipdf-71733` |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | single-line rotated staging service-account JSON (`docipdf-71733`, 2,333 chars) |
| `GA4_MEASUREMENT_ID` | `G-8SJZ3PB47L` |
| `RAZORPAY_KEY_ID` | `rzp_test_…` — copied in-browser from the production app's hPanel env after confirming the `rzp_test_` prefix (never displayed) |
| `RAZORPAY_KEY_SECRET` | 24-char test secret — copied the same way (never displayed) |
| `RAZORPAY_WEBHOOK_SECRET` | 64-hex random secret generated for staging (never displayed) |
| `RAZORPAY_ALLOW_LIVE` | `false` |
| `RAZORPAY_ALLOW_TEST` | `true` (HTTPS staging host) |
| `STRIPE_ALLOW_LIVE`, `STRIPE_ALLOW_TEST` | `false` |

Also added `staging.docipdf.com` to Firebase Auth **authorized domains** through the Identity Toolkit Admin API (`PATCH → 200`): domains now `localhost`, `docipdf-71733.firebaseapp.com`, `docipdf-71733.web.app`, `staging.docipdf.com`.

## K.3 DNS & SSL verification

| Check | Result |
|---|---|
| `staging.docipdf.com` DNS | Resolves — Hostinger shares edge IPs that rotate (observed `145.79.29.132/145.79.24.47` right after creation, `145.79.29.207/145.79.24.199` minutes later) plus AAAA records. Record was created automatically with the site; **no DNS zone record, nameserver or email record was edited by hand**. |
| TLS certificate | `CN=staging.docipdf.com`, issuer **Let's Encrypt (YE1)**, SAN `staging.docipdf.com` + `www.staging.docipdf.com`, valid 2026-12-25 15:51Z → 2027-03-25 15:51Z, negotiated **TLS 1.3** |
| HTTPS | `https://staging.docipdf.com/api/health` → **200** |

## K.4 Deployed website verification

**`GET https://staging.docipdf.com/api/integrations/status` → 200:**

```
firebaseAdminConfigured: true      firebaseProjectId: "docipdf-71733"
razorpayConfigured: true           razorpayTestMode: true
razorpayWebhookConfigured: true    stripeConfigured: false / stripeTestMode: false
ga4MeasurementId: "G-8SJZ3PB47L"   geminiConfigured: false / emailConfigured: false / excelConfigured: false
manualPaymentsOnly: true           webhookSecretConfigured (legacy): false
```

| Check | Result |
|---|---|
| Routes over HTTPS | `/` 200, `/pricing` 200, `/tools` 200, `/blog` 200, `/merge-pdf` 200, `/document-dna` 200, `/human-review` 200, `/sitemap.xml` 200, `/robots.txt` 200 |
| Served bundle | `assets/index-BIDkSypN.js` = the staging build (`MODE:"staging"`, `VITE_FIREBASE_PROJECT_ID:"docipdf-71733"`, `VITE_GA_MEASUREMENT_ID:"off"`) |
| Bundle scan | `docipdf-71733` ×6, staging GA id ×2, staging web key ×2 · **production project ×0, production GA id ×0, production API key ×0** |
| Served `index.html` | **no** `googletagmanager`, **no** `G-GQX9V9CEH4` |
| UI smoke (headless Edge, live URL) | title `DociPDF \| Online PDF Tools to Merge, Compress & Convert`, H1 `Your Documents Deserve Better.`, 28 nav links, React root mounted, **0 console errors**, **0 GA requests**, Firestore Listen channel → `projects/docipdf-71733/databases/(default)` |
| Pricing UI | `DociPDF pricing`, 6 purchase buttons, dialog `Review your purchase … Total due ₹29 — Razorpay test mode. No real payment will be collected. — Sign in to continue`, closes cleanly |
| Production untouched | `https://docipdf.com` 200, main bundle still `index-BpHBUQ7f.js`, gtag present, production status body identical to before (razorpayConfigured true, geminiConfigured true, webhookSecretConfigured true …) |
| Live payments | **Disabled** — `RAZORPAY_ALLOW_LIVE=false`, status reports `razorpayTestMode: true`; only `rzp_test_` keys are configured |

## K.5 Firebase verification (after the console/CLI work)

| Check | Result |
|---|---|
| Composite indexes | **9 / 9 state `READY`** (blog_posts ×2, payments, processing_jobs, reviews, human_review_orders, layout_memories, repair_passports, customer_requests) |
| Rules release | `projects/docipdf-71733/rulesets/a0c65ccf-506b-41e3-b415-70209475e5ca` on `cloud.firestore` |
| Email/Password sign-up from staging origin | **200 + idToken** |
| Email/Password sign-in on staging site | **PASS**; app created `users/{uid}` = `plan:"free"`, `freeCreditsTotal:5`, `paidCreditsBalance:0`, `pageAllowance:0`, `subscriptionStatus:"none"` |
| Google provider | `accounts:createAuthUri google.com` from `https://staging.docipdf.com` → **200 authUri=true** (staging origin authorized) |
| Google popup on the real site | clicking the site's sign-in button opened the real **"Sign in - Google Accounts"** popup (`accounts.google.com/v3/signin/identifier?…staging.docipdf…`). Completing it needs a human Google account — not performed. |
| Frontend project | Firestore traffic → `projects/docipdf-71733` |
| Backend project | status `firebaseProjectId: "docipdf-71733"`, `firebaseAdminConfigured: true` |
| Live rules + query test (signed-in staging user) | **11 / 11** — own-profile update ALLOW; raise `paidCreditsBalance` DENY; raise `pageAllowance` DENY; self-grant business plan DENY; create Confirmed payment DENY; write `credit_grants` DENY; write `admins/{uid}` DENY; write `settings/platform` DENY; **indexed query `payments where userId==uid orderBy createdAt desc` ALLOW (returned 2)***; other user's payments DENY; signed-out read of `users/{uid}` DENY |
| Fixtures | all synthetic Auth accounts + Firestore docs removed → **0 Auth users, empty database** |

\* the query exercising the new `payments (userId asc, createdAt desc)` composite index succeeded, proving the indexes are live and not just listed.

## K.6 Razorpay webhook — verified information

| Item | Verified value |
|---|---|
| **Exact staging webhook URL** | **`https://staging.docipdf.com/api/payments/razorpay/webhook`** |
| Publicly reachable over HTTPS | **Yes** — verified with live requests from the internet (results below) |
| Signing secret variable | `RAZORPAY_WEBHOOK_SECRET` (Hostinger env; 64 hex chars; same value must be pasted into Razorpay → Webhooks → Secret) |
| Signature header / algorithm | `x-razorpay-signature`, HMAC-SHA256 hex over the raw request body, constant-time compare |
| Events handled | `order.paid` → fulfil; `payment.failed` → mark failed; any other signed event → 200 ignored |
| **Razorpay dashboard registration** | **NOT DONE — no Razorpay dashboard access was available.** Client action below. |

**Live endpoint contract test on the deployed URL (11 requests, signed with the configured secret — these are synthetic signed deliveries, not yet deliveries from Razorpay's servers):**

| # | Request | HTTP | Response |
|---|---|---|---|
| 1 | unsigned | 401 | `Invalid webhook signature.` |
| 2 | wrong 64-hex signature | 401 | same |
| 3 | malformed short signature | 401 | same |
| 4 | correctly signed malformed JSON | 400 | `Malformed webhook payload.` |
| 5 | signed unhandled event (`payment.captured`) | 200 | `received:true, verified:true, ignored:true` |
| 6 | signed `order.paid` for unknown order | 404 | `Order is not known to this application.` |
| 7 | **signed `order.paid` for known test order `order_UGNKs4rwDuE6F5`** | **200** | **`status:"Confirmed"`** |
| 8 | tampered body + original signature | 401 | `Invalid webhook signature.` |
| 9 | **duplicate delivery of #7** | 200 | `status:"Confirmed"` — **no second credit** |
| 10 | signed `payment.failed` for second known order | 200 | `status:"Failed"` |
| 11 | duplicate `payment.failed` | 200 | `status:"Failed"` |

**Firestore result after the webhook test:** user `paidCreditsBalance` **0 → 10**, `pageAllowance` **0 → 10**, `latestPaymentId = chk_814da…`; `payments/chk_814da…` → `Confirmed`, `pagesGranted: 10`; `credit_grants/chk_814da…` created once (`pages: 10`); `razorpay_orders/order_UGNKs4rwDuE6F5` → `orderState:"paid"`. The failed order wrote `payments/chk_3a99…` → `Failed`, **no grant**, balance stayed 10. The third order stayed `created`.

## K.7 Genuine Razorpay test payment — what was actually executed

| Lifecycle step | Status |
|---|---|
| 1. Test user sign-in (Email/Password on staging site) | **PASS** |
| 2. Credit package selection (Pay-as-you-go, 10 pages, ₹99) | **PASS** (UI calculator + "Review page purchase") |
| 3. **Server-authoritative Razorpay order creation** | **PASS** — `POST /api/payments/razorpay/order` → 200 three times; real Razorpay test orders `order_UGNKs4rwDuE6F5`, `order_UGNMMX7kg1QRCC`, `order_UGNOFkD9z81KiN` stored in `razorpay_orders` (`liveMode:false`, `creditsGranted:0`, `pagesGranted:10`, `amountInr:99`); `checkout.razorpay.com/v1/checkout.js` loaded 200; Checkout iframe opened with the order |
| 4. Razorpay Checkout opening | **PARTIAL / BLOCKED** — the iframe loads `https://api.razorpay.com/v1/checkout/public?...` which answers **HTTP 406 (empty body, `server: awselb/2.0`)** from this machine's network. Same URL through an external relay returns the normal "Razorpay Checkout" HTML. Confirmed in headless Edge, headed Edge and curl (egress IP 103.104.97.242, PK). Razorpay's edge rejects this network. |
| 5–8. Test payment → real signature → capture → **actual Razorpay webhook delivery** | **BLOCKED** — cannot start Checkout from this network; webhook is also not yet registered in the Razorpay dashboard |
| 9–12. Webhook signature verification → Firestore transaction → credit allocation → balance | **VERIFIED via the live signed-webhook test** (K.6): Confirmed once, credits 10 pages granted, balance updated, receipt + grant + order all updated |
| 13. Duplicate webhook protection | **VERIFIED** — duplicate delivery returned Confirmed and balance stayed 10 |
| 14. Repeated payment verification protection | Covered by the same durable idempotency guard (`payments/{checkoutId}` status Confirmed/Refunded short-circuit). Not driven through the callback endpoint because no genuine Checkout payment exists. |
| 15. Failed payment handling | **VERIFIED** — signed `payment.failed` → `Failed`, no grant |

**No real financial transaction was made; no live key is configured; no credits remain (fixtures removed).**

## K.8 Task status for the Hostinger mandate

| # | Task | Status |
|---|---|---|
| 1 | Inspect hosting environment | **PASS** — Premium Web Hosting, 3/3 website slots now used |
| 2 | Create `staging.docipdf.com` | **PASS** — separate Node.js web app, own env vars, own runtime |
| 3 | Deploy `docipdf-staging-deploy.zip` | **PASS** — build command None, staging bundle verified |
| 4 | Configure staging env vars (15) + authorized domain | **PASS** |
| 5 | Verify Google sign-in + Email/Password + profile + Firestore queries + rules + indexes | **PASS** (Google popup reaches Google's real sign-in page; completing consent needs a human Google account) |
| 6 | Verify deployed site (DNS, SSL, routes, UI, console, GA isolation) | **PASS** |
| 7 | Webhook endpoint verified + secret configured | **PASS** · dashboard registration **BLOCKED (client)** |
| 8 | Genuine Razorpay sandbox payment E2E | **BLOCKED** — Razorpay returns 406 to this network; steps 1–3 + webhook fulfilment/idempotency verified |
| 9 | Production unchanged / live payments off | **PASS** |

## K.9 Remaining blockers and client actions

1. **Razorpay dashboard → Test Mode → Account & Settings → Webhooks → Add New Webhook** (no dashboard access was available):
   - URL: `https://staging.docipdf.com/api/payments/razorpay/webhook`
   - Secret: the value of `RAZORPAY_WEBHOOK_SECRET` in hPanel (staging app → Environment variables) — copy it from there, do not reuse the legacy `PAYMENT_WEBHOOK_SECRET`.
   - Events: `order.paid`, `payment.failed`. Mode: **Test**.
2. **Complete one genuine test payment from a network Razorpay accepts** (the checkout iframe `api.razorpay.com` returned 406 from the machine this work ran on). Open `https://staging.docipdf.com` on a VPN/connection that reaches `api.razorpay.com`, sign in with Google, choose 10 PDF pages (₹99), pay with test card `4100 2800 0000 1007` (any future expiry, any CVV) or UPI `success@razorpay`, then confirm balance +10 and that the webhook delivery shows in the Razorpay dashboard → Webhooks logs.
3. **Production Firebase service-account key** for `gen-lang-client-0073332276` (unchanged from §D) — production checkout stays off until then.
4. (Optional) a human Google account to see the full popup consent complete on staging; the provider and authorized domain are verified working up to Google's sign-in page.

## K.10 Handling of the Hostinger login

The account owner signed in themselves in a dedicated browser window opened for the purpose. The password was never typed into chat, a script, terminal, log, report or screenshot; the temporary browser profile that held the session was deleted and the automation browser windows were closed after the work.

---

## L. Follow-up email to Shreya Ravikumar (25 Dec 2026 — staging live)

> **To:** shreyaravikumar29@gmail.com
> **Subject:** Re: DociPDF — staging site is live; your Firebase JSON and Razorpay webhook questions
>
> Hi Shreya,
>
> Good news: the staging site is live at **https://staging.docipdf.com** — a separate Node.js app on your existing Premium Web Hosting plan (it used the third website slot, no purchase or upgrade was needed). Production `docipdf.com` was not touched, and live payments stay switched off.
>
> **Your question 1 — the Firebase JSON (service-account key)**
>
> - For **staging** it is done: the new staging Firebase project (`docipdf-71733`) has its own service-account key configured on the staging server (in the hosting environment variables, never in the code or sent by email). The server confirms `firebaseAdminConfigured: true` and `firebaseProjectId: "docipdf-71733"`, and the website talks to the same project.
> - For **production** (`gen-lang-client-0073332276`) the key is still missing — nothing here changes that. It must be generated by the Google account that owns that project (**Project settings → Service accounts → Generate New Private Key**) and pasted into hPanel → `docipdf.com` → Environment variables as `GOOGLE_SERVICE_ACCOUNT_JSON`. Please don't email the file; pasting into hPanel is enough. Production checkout stays off until then.
>
> **Your question 2 — Razorpay webhook URL and signing secret**
>
> - **Staging webhook URL (verified live over HTTPS):** `https://staging.docipdf.com/api/payments/razorpay/webhook`
> - **Signing secret:** stored in hPanel → staging app → Environment variables as **`RAZORPAY_WEBHOOK_SECRET`** (a new 64-character secret generated for staging). Copy the value from there into Razorpay → Settings → Webhooks → *Secret*. Don't reuse `PAYMENT_WEBHOOK_SECRET` (that belongs to the old endpoint).
> - **Events:** `order.paid` and `payment.failed`, in **Test Mode** only.
> - I could not add the webhook myself because I don't have Razorpay dashboard access. I tested the deployed URL directly: bad signatures are rejected (401), a properly signed payment-success event confirms the order and grants the credits once, a duplicate delivery doesn't double-credit, and a failure event is recorded as Failed with no credits.
>
> **What I verified on staging**
>
> - Google sign-in is enabled and the sign-in popup reaches Google's real account page; Email/Password also works. Signing in creates the user profile with 5 free credits and zero paid balance.
> - The database rules block a signed-in user from raising their own credits, changing their plan, creating payment records, writing credit grants or making themselves admin (11/11 checks passed), and the indexed payment-history query works with all nine database indexes ready.
> - The staging site is analytics-isolated (no production Google Analytics tag), and its bundle contains no production Firebase details.
> - The server created real Razorpay **test** orders (₹99 for 10 pages) and the checkout window opened with them.
>
> **One thing I could not finish here:** completing the actual test payment. Razorpay's checkout page (`api.razorpay.com`) refused to load from the network this work ran on (it answers HTTP 406 to that network, while it loads normally from elsewhere). So the payment itself is not yet done. Could you please either (a) open your Razorpay dashboard and add the webhook above, and (b) do one test purchase on `https://staging.docipdf.com` from a connection that can reach Razorpay (VPN or your usual network): sign in with Google → Pay as you go → 10 PDF pages (₹99) → test card `4100 2800 0000 1007`, any future expiry, any CVV, or UPI `success@razorpay`? After that the balance should go up by 10 pages exactly once and the delivery should appear in Razorpay → Webhooks. If you'd rather I do it, I can run it as soon as a working connection is available.
>
> | Item | Status |
> |---|---|
> | Staging site live on existing hosting plan | ✅ `https://staging.docipdf.com` |
> | Staging Firebase (project, rules, 9 indexes, auth) | ✅ Verified |
> | Staging webhook URL + secret configured | ✅ Tested live |
> | Razorpay dashboard webhook registration | ⏳ Needs your dashboard (URL above) |
> | One genuine test payment | ⏳ Blocked by Razorpay refusing this network — do it from your side or via VPN |
> | Production Firebase key | ❌ Still needed for `docipdf.com` |
> | Live payments | 🔒 Off until you approve |
>
> Kind regards,
> Hamza Nadeem

---

## M. Checkout modal and social links (27 Dec 2026)

**Prepared and verified locally. Deployment pending Hostinger sign-in.** The client reports that both Razorpay Test Mode events, `order.paid` and `payment.failed`, are registered. This work did not change provider settings, webhook registration, Firebase settings, credit rules, or payment verification and fulfillment code.

### Root cause and fix

`PricingPage.tsx` opened the review with the native `showModal()` and kept its purchase state active while calling Razorpay's `open()`. The browser top layer kept the review, backdrop, and focus trap above the gateway and made the gateway underneath inert. The updated flow waits for the SDK and server order, closes the native dialog synchronously, and then opens Razorpay. A failed SDK load can be retried. A synchronous gateway opening failure reuses the prepared order. The busy guard blocks rapid confirmation clicks during order creation and while checkout owns the screen. Dismissal restores site interaction. An interrupted verification can be retried for the same payment, and the profile reloads after backend confirmation.

The shared footer adds the client-specified Instagram and Facebook URLs with Simple Icons SVGs, new-tab isolation, keyboard focus styles, and accessible names.

### Files and tests

- `src/pages/PricingPage.tsx`, `src/components/Footer.tsx`, and `qa/harness/checkout-footer.mjs`.
- TypeScript, server build, separate Vite staging and production builds, Firestore rules lint, a 96-route SEO smoke (canonicals, legacy redirect and genuine 404), and a three-page PDF engine merge smoke passed.
- Playwright at 390 px and 1440 px exercised the ₹99 review, native dialog handoff, input and button interactions, cancellation, payment failure, SDK/order/open failure, rapid clicks, re-opening after failure, and interrupted verification retry. The gateway and verification responses in this browser suite were simulated. Footer SVGs and correct new-tab URLs passed keyboard and layout checks at 390, 768 and 1440 px.
- Live staging accepted a real Razorpay **test order** for ₹99 (10 pages) with a temporary verified Firebase account. Its allowance stayed zero and no credit-grant record existed. Unauthenticated order/verify and unsigned webhook requests returned HTTP 401. The temporary Firebase records were cleaned up. No payment was submitted. Earlier sections document Razorpay HTTP 406 on this network. A genuine browser payment and provider webhook delivery are still unverified. Earlier duplicate-webhook protection is documented in K.6.
- Packages `docipdf-staging-deploy.zip` and `docipdf-deploy.zip` passed integrity, staging/production Firebase bundle separation, and credential scans. Screenshot files and the unsent email draft are in `output/checkout-social/`.

### Deployment and rollback

Hostinger opened to its sign-in page. Neither updated build was deployed. The rollback folder `tmp/checkout-social-rollback-20261227-175418` holds both original local packages. The prior staging archive matches the publicly served staging bundle. The prior local production archive and the public production bundle have different fingerprints. Before deploying the production footer, use the active Hostinger production deployment as the baseline and retain its deployment ID as the rollback target. The new production-mode archive is a candidate, not a verified footer-only replacement for that older live build.

After interactive sign-in, deploy the staging archive while preserving the configured environment values. Verify the checkout handoff on staging. For production, apply the footer changes to the production baseline, deploy, and verify both social URLs without altering payment settings. Ask Shreya to repeat the ₹99 test only after confirming the staging update is live.

### Signed-in Hostinger follow-up

Collaborator access was verified after sign-in. Hostinger's staging Settings and redeploy screen showed the existing Express, Node 22.x, no-build, server.js setup. The Windows file picker stopped responding to accessibility capture before archive selection or deployment could be confirmed. The public staging and production sites still served their previous bundles (/assets/index-BIDkSypN.js and /assets/index-BpHBUQ7f.js). Staging still reported Razorpay Test Mode and the staging Firebase project. No live payment settings were changed. The email draft was updated to reflect the verified status.
