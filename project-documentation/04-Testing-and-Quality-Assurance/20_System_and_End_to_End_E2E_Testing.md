# 20 — System & End-to-End (E2E) Testing

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-020` |
| **Test Type** | System & End-to-End (E2E) |
| **Last Executed** | `2026-12-20T07:06:13.360Z` (`2026-12-19` PST) |
| **Automated Runners** | `scripts/e2e-test.mjs` (`22/22 PASSED`), `scripts/runQaSuiteAndExportExcel.mjs` (`52/52 PASSED`), Full Deep Audit (`117/117 PASSED`, ALL `29/29` `/api/ai/*` live, `40/40` unit engines) |

---

## 1. Live Automated E2E Suite (`22/22` Checks Passed — `scripts/e2e-test.mjs`)

| Test ID | Workflow Covered | Steps & Verification | Observed Outcome (`2026-12-18`) | Status |
|---|---|---|---|---|
| **TC-001** | System Health & Uptime | `GET /api/health` | HTTP `200`, `{ status: "ok", uptimeSec: 381 }` (`37ms`) | **PASSED** |
| **TC-002** | 15 Dedicated SPA Routes | `GET` across `/` and `/brain-dump`..`/signup` | `15/15` routes return HTTP `200`, zero forbidden strings (`91ms`) | **PASSED** |
| **TC-003** | Command Center & Dynamic Brain Dump | Verify `Goal & Status Command Center`, `RadialProgressGauge`, Multi-Workspace Rollup, `Clear Statement`, `#open-risks`/`#reframe-log` | All modules active and state-linked (`33ms`) | **PASSED** |
| **TC-004** | Legacy Roadmap Removal Audit | Verify deprecated endpoint removed & codebase grep count | HTTP `404`; `0` forbidden strings (`7ms`) | **PASSED** |
| **TC-005..008, 018** | Owner-Firebase Admin Hardening | Probe `/api/admin/*`, `/api/admin-portal/*`, auth status/setup/login, logout & QA workbook download without owner Firebase identity | All unauthenticated/forged/portal probes strictly blocked with HTTP `403` (`3–285ms`) | **PASSED** |
| **TC-009..010** | Telemetry Ingestion & Guard | Reject bad telemetry (`400`), accept `page_view` / `workspace_snapshot` / `client_error` (`202`) | Telemetry buffers updated; `/api/admin/overview` owner-locked (`403`, `3–6ms`) | **PASSED** |
| **TC-011** | AI Validation Guards | Empty/malformed requests to 5 AI endpoints | `5/5` rejected with HTTP `400` (`8ms`) | **PASSED** |
| **TC-012..013** | Live AI Brain Dump Reframing | `career-pivot` (`Strategist`) & `project-breakdown` (`Critic`) | `blindSpots=3, scoredTasks=4` (`8,611ms`); `criticNote=358 chars, tasks=4` (`47,950ms`) | **PASSED** |
| **TC-014** | Live AI Custom Role Roadmap | Target Role + Existing/Target Skills submission | `4` mind map branches, `4` phases, `11` Must-Know items, `0` forbidden refs (`52,610ms`) | **PASSED** |
| **TC-015** | Live AI Node Deep-Dive Guide | Deep study guide request on node | `3` key concepts, code example, `2` interview Q&As, checklist (`58,843ms`) | **PASSED** |
| **TC-016** | Live AI Regional ATS Matrix | Target Role + India/Global ATS check | `8` core technical keywords + `3` regional parsing tips (`15,072ms`) | **PASSED** |
| **TC-017** | Live AI Real-Time Scenario Interview | Escalation Turn 1 incident prompt | Multi-axis scoring + `"Principal Infrastructure Architect"` escalation (`26,835ms`) | **PASSED** |
| **TC-019** | Protected Sign-Up & Lockout | Disposable domain, short TLD, invalid name (`400`), 5-fail lockout (`429`) & `email_verified` gate | Disposable/TLD/name (`400`), `60s` lockout (`429`), email verification verified (`21ms`) | **PASSED** |
| **TC-020** | Paid Project Docs Entitlement | Call `/api/docs/manifest`, `/api/docs/download-project-bundle`, `/api/docs/file?path=../../.env` | Free/unauthenticated blocked (`403 PAID_PLAN_REQUIRED`), traversal blocked (`5ms`) | **PASSED** |
| **TC-021** | User Profile Studio Fields | Inspect compiled `CareerProfileStudioView.tsx` bundle | Personal & Professional details, cropped Profile Photo, 160-char Bio & 4 `characterizationTraits` verified (`23ms`) | **PASSED** |
| **TC-022** | Platform Config & Branding PNGs | Fetch `/api/platform/config` + all 5 branding/favicon PNGs | `launchMode=free-beta`; `5/5` branding PNGs HTTP `200` (`13ms`) | **PASSED** |

---

## 2. Chained Cross-Workflow E2E Battery (`8/8` Passed — Master QA Workbook)

| ID | Chained User Journey | Observed Verified Outcome (`2026-12-18`) | Status |
|---|---|---|---|
| **E2E-001** | Guest Onboarding (`/` -> `/profile` -> telemetry beacon) | Routes HTTP `200`; telemetry beacon `202 Accepted` (`13ms`) | **PASSED** |
| **E2E-002** | Chained Dynamic CV -> XYZ Cover Letter | `268w` Dynamic CV + `178w` cover letter (`3` XYZ bullets) (`8,801ms`) | **PASSED** |
| **E2E-003** | Chained CV Optimizer -> Tailored ATS Uplift | Optimizer `68%` (`16,426ms`) -> Tailored ATS uplift `65% -> 92%` (`25,856ms`) | **PASSED** |
| **E2E-004** | Brain Dump -> Prioritized Tasks & Blind Spots | Reframed into `4` prioritized tasks & `3` blind spots (`27,680ms`) | **PASSED** |
| **E2E-005** | Courses Hub -> FDE Blueprint -> Project Studio -> Portfolio | All 5 routes HTTP `200` with FDE course & protected template linked (`55ms`) | **PASSED** |
| **E2E-006** | Platform AI Support Assistant Inquiry | AI Mode answered cleanly (`3,472` chars) (`7,856ms`) | **PASSED** |
| **E2E-007** | Admin Portal SPA vs Protected API Boundary | `/admin-portal` serves SPA (`200`); `/api/admin/overview` blocked (`403`, `9ms`) | **PASSED** |
| **E2E-008** | Signup -> Precheck -> Verification Gate -> Firestore Rule | `/signup` (`200`) -> `/api/auth/precheck` -> `email_verified` gate (`5ms`) | **PASSED** |
