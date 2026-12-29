# HAY PDF — QA Audit Package

**Target:** https://hay-pdf.ai.studio/ · **Date:** 30 November 2026 · **Prepared by:** Qoder AI QA Agency

## Deliverables

| File | Contents | Pages |
|---|---|---|
| `../HAY-PDF_QA_Report_01_UI_Animation_Responsive.pdf` | UI, animation, responsive, accessibility and performance findings (10 issues) | 15 |
| `../HAY-PDF_QA_Report_02_Functionality_Forms_Validation.pdf` | Functionality, buttons, forms, uploads, downloads and validation findings (15 issues) | 20 |

Source HTML, preview PNGs and the canonical PDF copies are in this folder.

## What was tested

- **23 routes x 3 viewports** (1920, 768, 375) plus 320px overflow checks — 69 checks.
- **All 83 tool workspaces**: 57 processed a real 3-page PDF end-to-end, 6 are "Coming Soon", 6 AI tools exercised, 14 blocked by expected validation.
- **Uploads:** valid PDF, 1x1 PNG, .txt, 0 B, 51 MB, malformed PDF, PDF into DOCX tool.
- **Forms:** contact (empty / invalid email / valid / double-click), reviews, checkout guest dialog.
- **Auth:** Google popup open + cancel; Dashboard / History / Admin gating.
- **Downloads inspected:** merged PDF, split ZIP, redacted PDF (target text verified removed).
- **Accessibility:** axe-core WCAG 2.1/2.2 A-AA + best practice on 21 routes x desktop/mobile.
- **Performance:** Lighthouse 12 (home desktop, pricing mobile) + CDP layout-shift / long-task traces.

## Key results

- 0 Critical · 8 High · 12 Medium · 5 Low across both reports.
- Highest-impact: orange CTA contrast 3.12:1 (68 nodes), footer CLS 0.46-0.60, mobile pricing table 623px in 375px, flat credit enforcement (guest limit not wired), non-PDF accepted then raw parser error, split invalid range produces an empty ZIP.

## Artifact map

- `artifacts/json/` — route audit, tool sweep, axe, Lighthouse, functional results, performance traces.
- `artifacts/screens/` — route screenshots at three viewports.
- `artifacts/annot/` — annotated issue evidence used in the PDFs.
- `artifacts/functional/` — flow screenshots (forms, auth, gating, errors).
- `artifacts/evidence/` — supporting captures (local build, pricing table, footer, etc.).
- `artifacts/downloads/` — files produced by tools (merge, redaction, split ZIP).
- `artifacts/lighthouse/` — Lighthouse JSON for both runs.
- `fixtures/` — test PDFs/PNG used for uploads.
- `harness/` — Playwright scripts (connect over CDP, route audit, tool sweep, axe, performance, functional flows).
- `report/` — HTML/CSS templates and PDF renderer.

## Notes and limits

1. **Live vs source:** the deployed build differs from the supplied ZIP (homepage headline, uploader without cloud buttons, pricing layout). Findings describe the live site; the source was used for root cause where they match. The mismatch is logged as FUNC-009.
2. **Browser safety:** QA ran in an isolated copy of the Edge profile (port 9333). The original profile was never launched, written to, or deleted by the audit; the copy (which contained session data) was removed at the end.
3. **Lighthouse caveat:** runs were made on a shared, network-constrained QA machine, so absolute FCP/LCP values are inflated; CLS and unused-JS findings were reproduced independently via CDP.
4. **Not executed:** live payment completion (requires a verified Google account and server verification), password-protected PDF upload (no fixture could be produced here), k6 load test, BackstopJS/Aligner/WAVE (substituted with Playwright baselines, axe and a manual token audit).
5. **Local build:** the provided code was installed and run on port 3100 (HMR disabled) and a merge completed locally, confirming the package runs; the temporary server entry file was removed afterwards.
6. **Test records:** contact/review submissions are labelled "QA AUDIT TEST" and can be deleted from the admin console / Firestore.