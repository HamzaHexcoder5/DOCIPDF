# DociPDF (HAY-PDF)

DociPDF is a web application that handles PDF, Word and Excel documents along with AI-powered tools. It is a React + Vite frontend with an Express/TypeScript server (`server.ts`), Firebase (Auth / Firestore) and payment integrations (Razorpay / Stripe).

## Repository layout

| Path | Contents |
| --- | --- |
| `app/` | Application source code (frontend `src/`, `server.ts`, `server.qa.ts`, `firestore.rules`, `public/`, `scripts/`, `qa/`, `vendor/`, deploy zips, etc.) |
| `docs/` | Project documentation: handover notes, status reports, QA reports, screenshots, checklists, Firestore rules copies and `DociPDF_Backups/pre-seo-2026-12-20/` |
| `brand/` | DociPDF logo package (SVG/PNG icons, favicon) and its zip archive |
| `archive/` | Split archive of the `hay-pdf (3).zip` snapshot (see `archive/README.md`) |

## Running the app locally

Prerequisites: Node.js 22.12 or later.

```bash
cd app
npm ci
cp .env.example .env.local   # fill in the values you need
npm run dev                  # starts the Express server via tsx
```

Other useful scripts (run inside `app/`):

| Command | Purpose |
| --- | --- |
| `npm run build` | Production frontend build (`dist/`) |
| `npm run build:staging` | Staging build (`dist-staging/`) |
| `npm run build:full` | Build frontend and bundle `server.ts` to `server.js` |
| `npm run start` | Run the bundled server (`node server.js`) |
| `npm run lint` | Type-check with `tsc --noEmit` |

Environment variable reference is in `app/.env.example`, `app/.env.staging.example` and `app/.env.server.staging.example`. Real `.env*` files are git-ignored and never committed.

## Notes

- `app/node_modules`, build output (`dist/`, `dist-staging/`) and local browser profiles are intentionally not tracked in git. Run `npm ci` inside `app/` after cloning to restore dependencies.
- QA harness and deployment helper dependencies are listed in their own `package.json` files (`app/qa/harness`, `app/qa/deploy`).
- Project documentation lives in `docs/`; start with `docs/DociPDF_AI_Handover_Prompt.md`, `docs/DociPDF_GoLive_Handoff.md` and `docs/DociPDF_Status_Report_20Dec2026.md`.
