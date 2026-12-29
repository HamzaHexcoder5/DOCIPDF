# HAY PDF — Fix Pass & Verification (03 Dec 2026)

Source build fixed and verified in a local QA environment. Live deployment is the remaining step.

## How it was verified

- Playwright → Edge 158 against the local source build (server.ts via tsx, PORT 3100, HMR off).
- Real PDF/DOCX/XLSX/PNG fixtures; downloads re-opened with pdf-lib / JSZip / XLSX.
- Raw HTTP checks (curl) for API auth, headers, sitemap and integrations.
- Layout captured at 1920/1440/768/375/320; every page reports `scrollWidth == innerWidth` (no horizontal overflow).
- Evidence: `qa/fix-verify/verify.json`, `qa/fix-verify/after/*.png`.

## Results (35/35)

| ID | Fix applied | Verification |
|---|---|---|
| A-01 | Hero column offset removed; rating pill, eyebrow and card align | PASS — card y≈95, pill y≈96; mobile gap 16px |
| A-02 | Sheen confined to 3px top edge + blurred right glow; text above | PASS — title hit-test on top; no bar over copy |
| A-03 | Tools hero decorations moved behind/below copy | PASS — elementFromPoint returns the paragraph |
| A-04 | Currency select widened, custom control; band stacks on phones | PASS — 375 band 146px, full-width text (no one-word column) |
| A-05 | 13px/700 headers, keyboard-focusable scroll region, swipe hint | PASS — region tabindex=0, hint visible |
| A-06 | Attachment input width constrained | PASS — scrollWidth 320 at 320px |
| A-07 | Menu closes on route change | PASS — URL ?page=pricing, drawer closed |
| A-08 | DNA card gap reduced | PASS — 16px between checklist and buttons |
| A-09 | Error boundary: friendly copy, Try again, Back to home | PASS (static) — chunk-failure screen friendly |
| A-10 | CTA colour #C83D00 (≈5.1:1) | PASS — computed rgb(200,61,0) with white text |
| B-01 | Strict range validation before split/zip | PASS — “Use page numbers…” shown, no result |
| B-02 | File type guard on selection | PASS — .txt rejected with clear message |
| B-03 | Guest credits counted and blocked at 5 | PASS — banner shown, Run disabled |
| B-04 | Export endpoint admin-guarded | PASS — 403 without token |
| B-05 | Trim + validation + surfaced API errors | PASS — whitespace name blocked, no confirmation |
| B-06 | Guest Human Review submit starts Google sign-in | PASS — sign-in invoked, cancel toast shown |
| B-07 | Confirmation copy generic (no env names) | PASS — no MS_/SMTP_ strings render |
| B-08 | Metadata stripped (no library fingerprint) | PASS — output bytes contain no “pdf-lib”/“Hopding” |
| B-09 | Wrong file blocked; friendly DOCX/XLSX error mapping | PASS — non-docx rejected at selection |
| B-10 | Empty text blocked | PASS — “Enter some text before converting.” |
| B-11 | Extract range validated consistently | PASS — “-1” rejected; 1,3 extracts |
| B-12 | Crop margin clamped/validated 5–120 | PASS — 999 rejected; 5 succeeds |
| B-13 | Language selector (9 locales, RTL) | PASS — Arabic sets dir=rtl and translated copy |
| B-14 | Device + Drive + Dropbox + OneDrive options | PASS — 4 buttons; Dropbox modal opens |
| B-15 | Notify endpoint admin-guarded | PASS — 403 without token |
| B-16 | Security headers + no x-powered-by; CSP in production | PASS — nosniff/frame/referrer/permissions/COOP present |
| B-17 | Sitemap/robots use public origin | PASS — URLs match request origin |
| B-18 | Attachment type list + 10 MB cap | PASS — accept list enforced |
| B-19 | Stricter email validation | PASS — “a@b” rejected with message |
| B-20 | Empty edit action blocked | PASS — 0 queued + specific toast |
| B-21 | Unknown pages render Not Found | PASS — “We could not find that page” |
| B-22 | Unknown tool IDs render Not Found | PASS — “This tool link is not valid” |
| B-23 | beforeunload guard while files/result exist | PASS — event defaultPrevented=true |
| B-24 | Unique titles for 7 public pages | PASS — 7 unique titles |
| B-25 | Integration status trimmed | PASS — no workbook/worksheet names |

## Layout QC

No horizontal overflow at 1920/1440/768/375/320 on home, tools, pricing, contact; workspace shows four upload options without overlap; mobile drawer and not-found states render cleanly. Screenshots in `qa/fix-verify/after/`.

## Deploy note

The code fixes are in the source project. `hay-pdf.ai.studio` still serves the older build; deploying this source is required for the fixes to reach the live site. After deploy, re-run the same checks against the public URL.

## Follow-up UI changes (04 Dec 2026)

- Dropbox/OneDrive upload buttons removed (Device + Google Drive only) — verified: 2 options.
- Hero copy nudged down 24px (lg:pt-6) for balance with the Quick Launch card; no overlap at 1440/375.
- Intro flash fixed: IntroAnimation is now statically imported and the app shell is not rendered until it completes. Verified on a fresh session: during intro `nav=false, main=false, intro=true`; after ~2s `nav=true, main=true, intro=false`. Sessions with `hay_pdf_intro_seen` skip straight to home.
