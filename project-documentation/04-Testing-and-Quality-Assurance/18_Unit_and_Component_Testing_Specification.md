# 18 — Unit & Component Testing Specification

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-018` |
| **Test Type** | Unit & Component Testing |
| **Last Verified** | `2026-12-18` (`10/10` Automated Unit Cases PASSED in Master QA Suite) |

---

## 1. Master Automated Unit Suite (`UT-001` – `UT-010`)

| Test ID | Target Module / Function | Test Input / Scenario | Observed Verified Result (`2026-12-18`) | Status |
|---|---|---|---|---|
| **UT-001** | Clean Starter Guest Workspace (`src/store/storage.ts`) | Initialize `createCleanStarterProfile` | `targetDeadline === ""` and empty `tasks[]`/`projects[]` (`0ms`) | **PASSED** |
| **UT-002** | Storage Optimization & `QuotaExceeded` Compaction (`src/store/storage.ts`) | Check `getStorageDiagnostics` & `compactWorkspaceProfile` | Verified `800 KB` cloud budget diagnostics & auto-compaction fallback (`0ms`) | **PASSED** |
| **UT-003** | Future Role & Real-Time Courses Catalog (`src/data/coursesCatalog.ts`) | Check FDE, AI Evals, MCP, SRE FinOps, Legacy Modernization + blueprints | All 5 courses & 5 `FUTURE_ROLE_BLUEPRINTS` exported cleanly (`0ms`) | **PASSED** |
| **UT-004** | Protected Base Project Templates (`src/data/projectTemplates.ts`) | Check immutable base templates (`FDE`, `LLM Evals`, `MCP`, `FinOps`) | All 4 protected real-time & future-role templates verified (`1ms`) | **PASSED** |
| **UT-005** | Visual Mind Map & Roadmap Course Customizer (`CoursesHubView.tsx`) | Check blueprint selector, Must-Know toggles, workspace sync | `FUTURE_ROLE_BLUEPRINTS`, instant builder & `handleSyncCourseToWorkspace` verified (`0ms`) | **PASSED** |
| **UT-006** | Responsive Multi-Resolution CSS Guards (`src/index.css`) | Verify `overflow-x: clip`, safe-area insets, `16px` input guard, reduced motion | All responsive & accessibility CSS directives verified (`0ms`) | **PASSED** |
| **UT-007** | Server Security Headers & AI Sliding-Window Limiter (`server.ts`) | Verify `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `/api/ai` limiter | Verified iframe-safe headers (no `X-Frame-Options` conflict) & AI rate limiter (`0ms`) | **PASSED** |
| **UT-008** | Career Suite & ATS Playbook Components (`CareerAtsPlaybookPanel.tsx` + peers) | Check 7 Career tabs, Top-5 ATS weights, LinkedIn 12-step audit, Future Skills Advisor | All 7 Career Studio tabs, ATS Playbook, LinkedIn audit & Advisor verified (`0ms`) | **PASSED** |
| **UT-009** | Protected Sign-Up Validation & Lockout Tracker (`src/utils/authSecurity.ts`) | Validate strong password (`10+` chars), disposable email domain blocklist & 5-attempt lockout | 10+ char rules, disposable domain blocklist & 5-attempt lockout verified (`0ms`) | **PASSED** |
| **UT-010** | Mandatory Email Verification & Profile Studio Fields (`AuthContext.tsx`, `CareerProfileStudioView.tsx`) | Verify `emailVerified` gate + `profilePhotoUrl`, `shortBio` (`<=160`), `characterizationTraits` (`<=4`) | Mandatory email verification UX + Photo, 160-char Bio & 4 Traits verified (`0ms`) | **PASSED** |

---

## 2. Core Algorithmic & Component Determinism Targets

| Test ID | Target Module / Function | Expected Assertion | Status |
|---|---|---|---|
| **TC-UNIT-01** | `normalizeAiJsonText()` & `safeParseAiJson()` (`server.ts`) | Parses Markdown-fenced JSON with trailing commas cleanly without throwing `SyntaxError` | **PASSED** |
| **TC-UNIT-02** | Priority Scoring (`src/utils/workspaceHelpers.ts`) | Weighted `(impact * 4 + speed * 2)` rank applied cleanly under Pro mode | **PASSED** |
| **TC-UNIT-03** | Readiness Score Calculation (`OverviewDashboardView.tsx`) | Deterministic `0–100` weighted percentage & 6-pillar health breakdown | **PASSED** |
| **TC-UNIT-04** | Navigation Back-Wrap Guard (`src/App.tsx`, `PageNavigatorControls.tsx`) | On Page `1` (`overview`), `backTarget === null`; refuses wrap to Page `15` | **PASSED** |
| **TC-UNIT-05** | Responsive BrandLogo Utility Guard (`BrandLogo.tsx`) | `DISPLAY_UTILITY_RE` respects `hidden md:inline-flex` cleanly across breakpoints | **PASSED** |
