# 17 — Master Test Plan and Quality Assurance Strategy

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-017` |
| **Phase** | Testing & Quality Assurance |
| **QA Artifacts** | `scripts/e2e-test.mjs`, `scripts/runQaSuiteAndExportExcel.mjs`, `firestore.rules.test.ts` |

---

## 1. QA Philosophy & Testing Pyramid

PathFinder Studio enforces multi-tier verification across every release:
1. **Static & Type Verification**: `tsc --noEmit`, ESLint security rules (`@firebase/eslint-plugin-security-rules`), Vite production bundle (`npm run build`).
2. **Unit & Component Testing**: Deterministic readiness formulas, prioritization math, JSON parser/repair, ID/schema validation, navigation wrap guards.
3. **Integration & API Contract Testing**: Express REST routes, Gemini failover & timeout wrappers, Firebase Auth lookup (`ownerAuth.ts`), Google Workspace OAuth scopes, SSE live broadcasts.
4. **System & End-to-End (E2E) Testing**: Automated live server harness (`scripts/e2e-test.mjs`) spanning all 15 SPA routes, health probes, admin auth locks, and live Gemini workflows.
5. **UI, Responsive, Cross-Browser & Accessibility Testing**: `320px` to `2560px`, portrait/landscape, `>=44px` touch targets, swipe gestures, light/dark modes.
6. **Performance, Load & Stress Testing**: Latency P50/P95 telemetry checks, AI burst `429`/`503` graceful backpressure, Service Worker cache validation.
7. **Security, VAPT & Firestore Adversarial Testing**: OWASP Top 10 checks + 15-case Dirty Dozen Firestore test suite (`firestore.rules.test.ts`).
8. **Regression, Smoke & Sanity Testing**: Pre-commit & pre-deploy release gate gates (`deploy-github.sh`).
9. **User Acceptance Testing (UAT)**: Live business scenario validation & formal QA Excel Workbook (`/admin-portal` -> `qa-reports`).

---

## 2. Entry & Exit Criteria

- **Entry Criteria**: Feature code compiled cleanly (`npm run lint` = 0 errors), environment variables documented in `.env.example`, server running on port `3000`.
- **Exit Criteria (Release Gate)**:
  - `100%` P0/P1 functional & security tests passing (`18/18` core automated E2E/UAT suite).
  - `0` Critical or High security vulnerabilities; `0` unresolved `P0` defects.
  - `0` third-party roadmap branding strings across codebase/prompts.
  - Clean `vite build` + `esbuild server.ts` output.

---

## 3. Defect Severity & SLA Matrix

| Severity | Definition | SLA Target |
|---|---|---|
| **S1 — Critical / Blocker** | Auth bypass, secret exposure, server crash, data loss, broken production build | Immediate halt; fix `< 4 hours` |
| **S2 — Major / High** | Core flow failure (Brain Dump, Roadmap, Sign-In, Admin login), mobile overlap clipping | Fix before release `< 24 hours` |
| **S3 — Moderate / Medium** | Non-blocking UI misalignment, degraded fallback formatting, minor tooltip mismatch | Next sprint / patch `< 72 hours` |
| **S4 — Low / Cosmetic** | Copy typo, minor spacing polish | Backlog triage |
