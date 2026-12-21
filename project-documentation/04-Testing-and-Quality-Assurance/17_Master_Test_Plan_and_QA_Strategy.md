# 17 — Master Test Plan and Quality Assurance Strategy

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-017` |
| **Phase** | Testing & Quality Assurance |
| **Last Verified** | `2026-12-20` UTC (`2026-12-19` PST — `117/117` Deep Audit, `40/40` Unit Engines, `29/29` AI Live, `22/22` E2E, `52/52` Master QA) |
| **QA Artifacts** | `scripts/e2e-test.mjs`, `scripts/runQaSuiteAndExportExcel.mjs`, `data/qa-reports/PathFinder-Studio-Master-QA-Report.xlsx`, `firestore.rules.test.ts` |

---

## 1. QA Philosophy & Testing Pyramid

PathFinder Studio enforces multi-tier verification across every release:
1. **Static & Type Verification**: `tsc --noEmit`, ESLint security rules (`@firebase/eslint-plugin-security-rules`), Vite + esbuild production bundle (`npm run build`).
2. **Unit & Component Testing (10 Cases)**: Deterministic readiness formulas, starter clean workspace initialization, `QuotaExceeded` storage compaction, prioritization math, auth password/disposable-email/lockout validators, User Profile Studio schema bounds, and responsive CSS/branding guards.
3. **Integration & API Contract Testing**: Express REST routes, Gemini failover & `65s`/`60s` timeout wrappers, Firebase Owner Auth lookup (`ownerAuth.ts`), Paid Project Docs entitlement (`projectDocs.ts`), Sign-Up precheck (`/api/auth/precheck`), Google Workspace OAuth scopes, and SSE live broadcasts.
4. **System & End-to-End (E2E) Testing (22 Live E2E Checks + 8 Chained Workbook Workflows)**: Automated live server harness (`scripts/e2e-test.mjs`) spanning all 15 SPA routes, health probes, Owner-Firebase RBAC (`403`), Auth precheck/lockout, Profile Studio, Paid Docs gating, and live Gemini AI workflows.
5. **UI, Responsive, Cross-Browser & Accessibility Testing**: `320px` to `2560px`, portrait/landscape, `>=44px` touch targets, swipe gestures, theme-aware `<BrandLogo />`, light/dark modes.
6. **Performance, Load & Stress Testing**: Latency telemetry checks, server-side deterministic Markdown synthesis for heavy AI responses, AI burst `429`/`503` graceful backpressure, and Service Worker cache validation.
7. **Security, VAPT & Firestore Adversarial Testing**: OWASP Top 10 checks, mandatory `emailVerified` gates, progressive `429` lockouts, Paid Docs path jail, plus 15-case Dirty Dozen Firestore test suite (`firestore.rules.test.ts`).
8. **Regression, Smoke & Sanity Testing (9 Cases)**: Pre-commit & pre-deploy release gates verifying public routes stay open, protected templates stay immutable, and zero private QA/admin endpoints leak (`403`).
9. **A/B Experimentation & User Acceptance Testing (4 A/B + 10 UAT Personas)**: Data-backed product experiments and full end-to-end persona validation exported to the 9-sheet Master QA Excel Workbook (`data/qa-reports/PathFinder-Studio-Master-QA-Report.xlsx`).

---

## 2. Entry & Exit Criteria

- **Entry Criteria**: Feature code compiled cleanly (`npm run lint` = 0 errors), environment variables documented in `.env.example`, server running on port `3000`.
- **Exit Criteria (Release Gate)**:
  - `100%` P0/P1 functional & security tests passing (`22/22` live E2E checks in `scripts/e2e-test.mjs` and `52/52` across all 6 Master QA suites in `scripts/runQaSuiteAndExportExcel.mjs`).
  - `0` Critical or High security vulnerabilities; `0` unresolved `P0` defects.
  - `0` third-party roadmap branding strings across codebase/prompts.
  - Clean `vite build` + `esbuild server.ts` output.

---

## 3. Defect Severity & SLA Matrix

| Severity | Definition | SLA Target |
|---|---|---|
| **S1 — Critical / Blocker** | Auth bypass, unverified email sync, secret exposure, server crash, data loss, broken production build | Immediate halt; fix `< 4 hours` |
| **S2 — Major / High** | Core flow failure (Brain Dump, Roadmap, Sign-In/Sign-Up, Paid Docs gate, Admin portal), mobile overlap clipping | Fix before release `< 24 hours` |
| **S3 — Moderate / Medium** | Non-blocking UI misalignment, degraded fallback formatting, minor tooltip mismatch | Next sprint / patch `< 72 hours` |
| **S4 — Low / Cosmetic** | Copy typo, minor spacing polish | Backlog triage |
