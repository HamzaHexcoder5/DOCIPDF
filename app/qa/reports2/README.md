# HAY PDF — QA Reports v3 (30 November 2026)

Supersedes earlier drafts (v1 in `qa/reports/`, v2 in this folder overwritten).

## Deliverables (project root)

| File | Pages | Contents |
|---|---|---|
| `HAY-PDF_QA_Report_01_UI_Mobile_Visual.pdf` | 8 | 10 verified UI/responsive/animation defects |
| `HAY-PDF_QA_Report_02_Functionality_Security.pdf` | 17 | 25 verified functionality, forms, ranges, dropdown, API, security and SEO findings + field-by-field validation matrix |

## Layout (v3, as requested)

- Pages 1–2 unchanged: cover + executive summary/method.
- From page 3: every issue flows **title → red-boxed proof image(s) below → WHERE/WHEN → EXPECTED → ACTUAL**. The FIX section was removed.
- Type scale inside issues: headings 16pt, sub-headings 14pt, body 12pt.
- 2 issues per page separated by a 1px rule; content trimmed to 1–3 lines per field.

## What is new vs v2

- Deep forms/inputs/ranges/dropdowns audit:
  - Contact: whitespace-only name (silent submit), `a@b` accepted, maxlengths, 87-option tool list, payload capture, attachment type.
  - Reviews: rating 1–5 payload, sort order, email validation, consent state.
  - Human Review: instructions/consent validation, guest submit (silent failure).
  - Pricing: 15-currency selector, guest checkout gate.
  - Tools: 11 split ranges, 7 extract ranges, crop bounds (-5/0/999), compress slider, edit page/X/Y bounds, empty edit action, delete-all guard, search edge cases, OCR dropdown.
- New findings: B-05 contact silent, B-06 Human Review silent, B-11 extract parser, B-12 crop bounds, B-19 weak email, B-20 empty edit action (plus expanded B-01 split).
- New full-page validation matrix (2 pages) listing every field/control with PASS/FAIL.

## Evidence

- `qa/artifacts3/` — this round (ev/ screenshots, forms/ + tools/ JSON, downloads).
- `qa/artifacts2/`, `qa/artifacts/` — earlier captures still referenced (annot/, func/, ui/, img/).
- `qa/report2/` — HTML/CSS, paginator, renderer (`render2.mjs`).

## Limits

Signed-in dashboard/admin and live payment completion require the owner’s Google session (verified to the account chooser and guest checkout gate). Password-protected PDFs untested. Contact/review test records are labelled “QA AUDIT TEST”.

## Excel tracker (v3)

`HAY-PDF_QA_Defect_Tracker.xlsx` (project root) — 2 sheets, HAY PDF theme, no frozen headers:

- **Dashboard** — live KPIs (total/open/fixed+verified), resolution progress bar, severity × status × report breakdowns (formulas over the tracker).
- **Issue Tracker** — 35 rows (10 UI + 25 functionality/security) with ID, report, severity, area, issue, screen, where, trigger, expected, actual, proof links, status, owner, target date and next step.
- Dropdowns: Status (Open / In Progress / Blocked / Fixed / Verified / Won't Fix), Owner, Severity, Report.
- Every row has **View** buttons that jump to the internal **Proof Gallery** sheet (38 embedded images), so links keep working when the file is shared on WhatsApp or email. No filters/autofilter on the header row.
- Row heights and column widths are sized so all cell text is visible without clipping; conditional colours highlight severity and status.

## Fix pass (03 Dec 2026)

All 35 findings were fixed in the source project and verified locally (see `qa/fix-verify/VERIFICATION.md`). The Excel tracker now shows every row as **Fixed** (Owner: QA Lead, Target: 03-Dec-2026) with “Verified locally · deploy” as the next step; the dashboard shows 100% resolution. Live deployment is still required for hay-pdf.ai.studio.
