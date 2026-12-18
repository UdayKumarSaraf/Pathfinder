# 07 — Functional & Non-Functional Requirements Catalog

| Metadata | Value |
|---|---|
| **Document ID** | `PF-REQ-007` |
| **Phase** | Requirements Gathering & Specification |

---

## 1. Functional Requirements (`FR`)

| ID | Category | Requirement Specification | Priority |
|---|---|---|---|
| **FR-001** | Auth | System shall authenticate users via Google OAuth (popup/mobile redirect), Email/Password, Password Reset, and Guest Mode (`AuthContext`). | P0 |
| **FR-002** | Auth | System shall block authenticated features behind `AuthPage` until authenticated or Guest session active. | P0 |
| **FR-003** | Profiles | Users shall create, switch, duplicate, export (JSON/Markdown), import, and delete independent workspace profiles. | P0 |
| **FR-004** | Overview | System shall compute live Weighted Readiness Score (`0–100`) across Tasks, Roadmap, Must-Know, Portfolio, Courses, and Risks/Interviews. | P0 |
| **FR-005** | Overview | Users shall toggle between Active Workspace and All Workspaces Rollup views and export `.md` Readiness Reports. | P0 |
| **FR-006** | Brain Dump | Users shall clear North Star statements (`Clear Statement`), edit Domain/Deadline/Coach Lens inline, and jump to `#open-risks` / `#reframe-log`. | P0 |
| **FR-007** | Brain Dump | System shall reframe free-form brain dumps via `/api/ai/reframe-braindump` across 4 modes and 3 coach tones, outputting blind spots and scored tasks. | P0 |
| **FR-008** | Brain Dump | System shall support browser-native Web Speech dictation and deleteable history logs. | P1 |
| **FR-009** | Matrix | System shall display and re-rank tasks across `Impact vs Speed`, `Eisenhower`, and `1-3-5 Daily Rule` frameworks. | P0 |
| **FR-010** | Mind Map | Interactive canvas shall fill dynamic height (`h-[calc(100dvh-64px)]`), support pan/zoom/pinch, and allow manual or AI node expansion (`/api/ai/expand-node`). | P0 |
| **FR-011** | Mind Map | Users shall import resumes/files/URLs (`/api/ai/extract-document-text`) to synthesize source-grounded mind maps (`/api/ai/mindmap-from-sources`). | P1 |
| **FR-012** | Mind Map | Clicking a node shall open inline detail or full `MindMapNodeDetailPage` with concepts, pitfalls, runnable code, Q&As, official links, and `Build Portfolio Project` button. | P1 |
| **FR-013** | Roadmap | Users shall generate bespoke 4-phase Execution Roadmaps (`/api/ai/custom-role-roadmap`) tagged with `must-know`, `recommended`, `optional`. | P0 |
| **FR-014** | Tracker | `DailyFocusTrackerView` shall manage Top 3 daily priorities plus Kanban and Table execution tracker views. | P0 |
| **FR-015** | Courses | `CoursesHubView` shall provide built-in catalog + AI custom course creation (`/api/ai/generate-course`), lesson completion tracking, quizzes, and capstone project creation. | P1 |
| **FR-016** | Projects | `ProjectsStudioView` shall provide split-screen IDE (desktop) / `[Files | Editor | Preview]` tabs (mobile), AI scaffolding, README editor, Repo Kit, and Git push scripts. | P1 |
| **FR-017** | Portfolio | `PortfolioView` shall turn workspace projects and achievements into structured engineering case studies (`/api/ai/portfolio-builder`). | P1 |
| **FR-018** | Profile/ATS | System shall generate region-accurate ATS keyword matrices, gap bullets, XYZ cover letters, LinkedIn optimizations, and tailored dynamic/static resumes. | P1 |
| **FR-019** | Workspace | `GoogleWorkspaceHubView` & `WorkspaceQuickDrawer` shall link Drive/Docs/Slides/Sheets/Tasks/Keep/Meet/Chat and extract tasks from notes (`/api/workspace/extract-tasks`). | P1 |
| **FR-020** | Interviews | System shall conduct 6-step adaptive interviews (`/api/ai/interview-step`), live escalating Scenario Interviews (`/api/ai/scenario-interview-step`), and STAR verdict reports (`/api/ai/interview-report`). | P1 |
| **FR-021** | Mindset | `MindsetStudioView` shall deliver personalized affirmations, Web Audio + `speechSynthesis` calm reset, and multi-language translation (`/api/ai/mindset-translate`). | P2 |
| **FR-022** | Navigation | `HeaderPageNavigator`, `PageFooterNavigator`, and `usePageSwipeNavigation` shall support sequential forward navigation (`1..15` with completion wrap on 15) while strictly blocking reverse wrap from page `1` (`overview`) back to `15`. | P0 |
| **FR-023** | Admin App | `/admin` shall authenticate owner via Firebase owner check + `ADMIN_PASSCODE` and render live telemetry, P50/P95 latency, errors, and QA report view. | P0 |
| **FR-024** | Admin Portal | `/admin-portal` shall allow Super Admin to toggle launch mode, feature gates, plan quotas, user overrides, support ticket replies, and export `.xlsx` QA workbooks. | P0 |
| **FR-025** | Support | `SupportAgentWidget` shall provide AI-backed Q&A (`/api/support/chat`) and escalate unresolved issues (`/api/support/escalate`). | P1 |
| **FR-026** | Branding | `<BrandLogo />` shall render theme-aware `pf-icon` + `pf-wordmark` across Auth Header, Auth Card, Loading screen, Sidebar, and Mobile Header, collapsing below `360px`. | P0 |
| **FR-027** | Docs Bundle | Users shall browse all SDLC documents in-app and download the entire project documentation folder locally as `.zip` (`/api/docs/download-project-bundle`). | P0 |

---

## 2. Non-Functional Requirements (`NFR`)

| ID | Category | Measurable Target / Constraint |
|---|---|---|
| **NFR-001** | Performance | Non-AI REST API P95 response latency `< 100ms`; SPA initial bundle split via `React.lazy` & Vite `manualChunks`. |
| **NFR-002** | Availability / Resilience | Upstream Gemini `503`/`504` triggers automatic fallback (`gemini-4-hydrogen` -> `gemini-3.5-flash-lite` -> Interactions API); `429` returns clean JSON without crash. |
| **NFR-003** | Security — Secrets | `GEMINI_API_KEY` and `ADMIN_PASSCODE` strictly server-side (`process.env`); `0` secrets in client bundle. |
| **NFR-004** | Security — Auth & Tokens | Admin Bearer tokens generated via `crypto.randomBytes(32)`, stored strictly in React memory (`12h` TTL), rate-limited (`12 req / 15m` -> `429`), compared with `crypto.timingSafeEqual`. |
| **NFR-005** | Security — Data Isolation | Firestore rules enforce `request.auth.uid == userId`, bounded field lengths, immutable IDs/timestamps, and org RBAC (`owner | admin | member | guest`). |
| **NFR-006** | Responsiveness | Zero horizontal scroll (`scrollWidth <= innerWidth`) from `320px` to `2560px`; portrait & landscape support; `1–2mm` dynamic edge breathing room (`--edge-breathe-y`). |
| **NFR-007** | Accessibility | Minimum `44px × 44px` interactive touch targets on mobile; ARIA roles/labels on dialogs, switches, nav landmarks; dark/light WCAG AA contrast. |
| **NFR-008** | Offline / PWA | Service Worker precaches static app assets & branding PNGs (`favicon.png`, `pf-icon*.png`, `pf-wordmark*.png`); `/api/*` uses `NetworkOnly`. |
| **NFR-009** | Observability | Express telemetry middleware instruments total requests, status buckets, error rate, and endpoint P50/P95 in bounded ring buffers (`max 200`). |
| **NFR-010** | Maintainability | Zero TypeScript errors (`tsc --noEmit`), single build script (`npm run build`), modular React hooks & components. |
