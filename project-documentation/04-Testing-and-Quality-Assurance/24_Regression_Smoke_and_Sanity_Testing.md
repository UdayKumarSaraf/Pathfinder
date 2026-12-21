# 24 — Regression, Smoke & Sanity Testing Checklist

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-024` |
| **Test Type** | Regression, Smoke & Sanity |
| **Last Verified** | `2026-12-18` (`9/9` Master Automated Regression Cases `RT-001..RT-009` PASSED) |

---

## 1. Automated Pre-Release Smoke & Sanity Gate
Executed prior to every push (`deploy-github.sh`) and deployment:
1. `npm run lint` (`tsc --noEmit`) — Verifies zero TypeScript regressions across client & server.
2. `npm run build` (`vite build && npm run build:server`) — Verifies production bundle, PWA Service Worker generation, and `dist/server.mjs` compilation.
3. Live Endpoint Smoke Checks (`2026-12-18` Verified):
   - `GET /` -> `200 text/html`
   - `GET /api/health` -> `200 { status: "ok" }` (`37–48ms`)
   - `GET /api/platform/config` -> `200 { launchMode: "free-beta" }` (`13ms`)
   - `GET /favicon.png`, `/apple-touch-icon.png`, `/assets/branding/*.png` -> `200 image/png` (`5/5` HTTP `200`)
   - `GET /api/docs/download-project-bundle` -> `403 PAID_PLAN_REQUIRED` for unauthenticated/free users; `200 application/zip` for entitled Paid/Owner users.

---

## 2. Automated Core Regression Suite Matrix (`RT-001` – `RT-009`)

| Test ID | Regression Area | Verification Steps | Observed Verified Result (`2026-12-18`) | Status |
|---|---|---|---|---|
| **RT-001** | Legacy Roadmap Removal | Query deprecated blueprint endpoint & grep codebase | Returns HTTP `404` JSON cleanly (`2ms`) | **PASSED** |
| **RT-002** | Malformed Telemetry Guard | Post malformed/unknown event to `/api/telemetry/event` | Clean HTTP `400` JSON error (`7ms`) | **PASSED** |
| **RT-003** | Admin API Owner-RBAC Guard | Probe `/api/admin/overview` & `/api/admin-portal/*` unauthenticated | HTTP `403` owner-auth guard verified (`2ms`) | **PASSED** |
| **RT-004** | Guest Career Studio Access | Verify Profile & Career Studio open without login wall | `100%` open for guests, new users, and signed-in accounts (`0ms`) | **PASSED** |
| **RT-005** | Protected Base Project Templates | Attempt edit/delete on base FDE, LLM Evals, MCP & FinOps templates | Verified protected base templates remain copy-only & undeletable (`0ms`) | **PASSED** |
| **RT-006** | Blank Target Deadline Persistence | Save preferences with empty `targetDeadline` | Empty `targetDeadline` persists cleanly on Save Preferences (`0ms`) | **PASSED** |
| **RT-007** | AI Input Payload Validation | Post empty payloads to core `/api/ai/*` routes | Clean HTTP `400` validation JSON (`2ms`) | **PASSED** |
| **RT-008** | Zero Public QA Data Leakage | Verify QA `.xlsx` workbook is never exposed under `public/` & API blocked | Zero public QA file + owner-only `HTTP 403` enforced (`2ms`) | **PASSED** |
| **RT-009** | `emailVerified` Security Enforcement | Verify unverified email sessions blocked in backend & Firestore rules | Verified `emailVerified` enforcement across `ownerAuth`, `projectDocs`, `workspaceSuite` & `firestore.rules` (`0ms`) | **PASSED** |

---

## 3. UI & Sync Regression Checks
- **Auth & Mobile Header (`AuthPage.tsx`, `BrandLogo.tsx`)**: Single logo renders per breakpoint (`320px`, `360px`, `768px`, `1280px`) with zero overlap in Light & Dark mode.
- **Sequential Swipe & Arrow Nav**: Step `1 -> 15` forward works; Back button & right-swipe disabled on Page `1` (`overview`).
- **Master QA Workbook Export**: `scripts/runQaSuiteAndExportExcel.mjs` generates valid 9-sheet `.xlsx` (`88,448` bytes) and appends run history cleanly (`2` historical runs recorded).
