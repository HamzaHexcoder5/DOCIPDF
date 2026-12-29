# PDF Trust Check — Deliverables Index

**Feature:** PDF Trust Check (signature verification + tamper detection + hidden-content forensics)
**Project:** HAY PDF
**Status:** Complete and verified — 114 engine assertions, 45 browser tests, 12 layout checks, 0 failures
**Date:** 6 December 2026

---

## Primary documents

| File | Description |
|---|---|
| `HAY-PDF_TrustCheck_Evidence.pdf` | **Client-facing evidence document (8 pages).** Plain-English proof that the tool works, with screenshots from the live app: what the tool does, what each verdict means, what we saw, and what should happen. |
| `HAY-PDF_TrustCheck_Evidence.html` | Source HTML for the evidence document (16pt headings / 14pt subheadings / 12pt body). |
| `HAY-PDF_TrustCheck_QA_Report.pdf` | 5-page QA & verification report: scope, results, verdict matrix, real-world corpus, defects found & fixed, security model, evidence. |
| `HAY-PDF_TrustCheck_QA_Report.html` | Same QA report in HTML (source used to render the PDF). |

## Test evidence

| File | Description |
|---|---|
| `TrustCheck_Engine_Assertions.log` | Full output of the 114-assertion engine suite (verdicts, digests, crypto, coverage, forensics, errors, reports, real-world files). |
| `TrustCheck_UI_Browser.log` | Full output of the 45-check Playwright browser suite. |
| `TrustCheck_Layout.log` | Full output of the 12-check viewport/layout suite. |
| `TrustCheck_UI_Results.json` | Machine-readable UI results. |
| `TrustCheck_Layout_Results.json` | Machine-readable layout results. |
| `TrustCheck_Sample_Report.pdf` | A real, polished Trust Report PDF produced by the feature for `signed-valid.pdf`. |

## Screenshots

| File | Description |
|---|---|
| `TrustCheck_Evidence_Shots/` | Fresh, high-resolution screenshots used in the client evidence document (upload screen, GENUINE verdict, signature detail, forensic checks, metadata, MODIFIED verdict, hidden-content FAIL, friendly error, mobile verdict, homepage card, exclusive menu, sample report page). |
| `evidence-verdict.png` | Desktop GENUINE verdict card. |
| `evidence-signatures.png` | Signature detail card (digest + public-key checks). |
| `evidence-mobile-verdict.png` | Mobile MODIFIED verdict card. |
| `page-1920.png`, `page-1440.png`, `page-1024.png`, `page-768.png`, `page-375.png`, `page-320.png` | Trust Check page at six viewports. |
| `home-1440.png`, `home-768.png`, `home-375.png` | Homepage exclusive-cards grid after adding the Trust Check card. |

## Self-test kit

`TrustCheck_Test_Files/` contains 12 purpose-made PDFs plus a one-click launcher and a checklist:

- `01-GENUINE-valid-signature.pdf` … `12-ERROR-corrupt.pdf`
- `START-TrustCheck.bat` — starts the app on port 3100 and opens the tool.
- `CHECKLIST.md` / `CHECKLIST.txt` — step-by-step self-verification guide with the expected result for every file.

## How to reproduce

From the project root (`D:\QA\hay-pdf (3)`):

```powershell
# 1. Rebuild the fixtures (real PKCS#7/ECDSA signatures via Python cryptography)
python qa\trust\make_fixtures.py

# 2. Engine assertions — expects "114 passed, 0 failed"
npx tsx qa\trust\verify.mts

# 3. TypeScript check — expects no output
npm run lint

# 4. Browser QA (start the QA server first, then run in qa\harness)
$env:PORT=3100; $env:DISABLE_HMR="true"; npx tsx server.qa.ts
# in a second terminal:
cd qa\harness
node trust-ui.mjs        # 45 checks
node trust-visual.mjs    # 12 checks
node trust-a11y.mjs      # contrast on all three verdicts
```

> Note: the machine's VPN service binds `127.0.0.1:3000`, so QA runs the server on port **3100** (`server.qa.ts` honours `PORT`).

---

## What the feature does

- Recomputes SHA-1/256/384/512 digests over the signed byte ranges and verifies the PKCS#7/CMS signature with the browser's WebCrypto (RSA PKCS#1 v1.5 and ECDSA P-256/384/521).
- Supports `adbe.pkcs7.detached`, `adbe.pkcs7.sha1`, and `ETSI.CAdES.detached` (PAdES), including multi-signature/countersigned documents.
- Returns **GENUINE** only when every signature has both a matching digest and a valid public-key signature with full, untampered coverage.
- Returns **MODIFIED** for altered signed bytes, invalid ByteRanges, or content appended beyond every signed range.
- Returns **UNSIGNED** when there is no signature, or when a signature cannot be fully proven (with an explanation).
- Forensic scan: invisible text, zero-opacity paint, JavaScript, Launch/OpenAction, embedded files, blank pages, revision layers, XMP edit history, metadata trails.
- Produces a branded, well-spaced Trust Report PDF.
- 100% client-side: the document never leaves the browser.

## Honest limitations (disclosed in the UI)

- Certificate-chain trust and revocation (CA validation) are not performed; self-signed identities are labelled as such.
- RSA-PSS and SHA-224 signatures are not verifiable with browser-native WebCrypto and are reported as UNSIGNED with an explanation rather than a false GENUINE.

---

## Separate deliverable — Hosting & Domain buyer's guide (haypdf.com)

Not part of Trust Check; a standalone client deliverable.

| File | Description |
|---|---|
| `HAY-PDF_Hosting_Setup_Guide.pdf` | **4-page client guide.** Plain-language answer to "hosting + domain + the ₹8,300 autopay": plan to pick (Hostinger Premium, 12 months), why it is the cheapest correct option, what the ₹8,300 really is, step-by-step clicks, next-year costs, and a short ready-to-send message. |
| `HAY-PDF_Hosting_Setup_Guide.html` | Source HTML for the guide (rendered to PDF via Playwright; A4, footer "page n of N"). |
| `Hosting_Guide_Shots/` | Live Hostinger (India) screenshots used in the guide: pricing table, free-domain page, 12-month cart (₹1,668 + GST = ₹1,968.24), domain search. |

Key facts used: haypdf.com is available (verified against the official .com registry via RDAP); 12-month Premium = ₹1,668 + 18% GST = **₹1,968.24**; the ₹8,300 is an **autopay mandate limit** (not a payment), which can be disabled via Auto-renew in hPanel.