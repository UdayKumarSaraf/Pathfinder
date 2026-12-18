# 06 — Software Requirements Specification (SRS — IEEE 830)

| Metadata | Value |
|---|---|
| **Document ID** | `PF-REQ-006` |
| **Standard** | IEEE Std 830-1998 Adapted |
| **System** | PathFinder Studio Web & PWA Platform |

---

## 1. Introduction & Product Scope
PathFinder Studio is a unified single-page React 19 application served by an Express TypeScript backend (`server.ts`) integrating Google Gemini AI (`@google/genai`), Firebase Authentication/Firestore, and Google Workspace OAuth REST APIs.

---

## 2. System Module Decomposition (15 User Routes + 2 Owner Portals)

| Route Path | View ID | Module Component | Core Responsibility |
|---|---|---|---|
| `/login`, `/signup`, `/reset-password` | Auth Gate | `AuthPage.tsx` | Public landing & multi-provider sign-in gate |
| `/`, `/overview` | `overview` | `OverviewDashboardView.tsx` | Radial Readiness Gauge, 6-pillar health, action queue, multi-workspace rollup, `.md` export |
| `/profile` | `profile` | `CareerProfileStudioView.tsx` | Candidate profile, AI resume tailoring, Dynamic/Static ATS resume, XYZ cover letter, LinkedIn Studio, Future Skills |
| `/brain-dump` | `brain-dump` | `BrainDumpView.tsx` | Dynamic North Star controls, 4-lens AI Reframer, Speech dictation, Blind Spot triage, Reframe Log |
| `/priority-matrix` | `matrix` | `PriorityMatrixView.tsx` | Impact vs Speed, Eisenhower, 1-3-5 Daily Rule scoring + Pro custom weights |
| `/mind-map` | `mind-map` | `MindMapView.tsx` + `MindMapNodeDetailPage.tsx` | Zoom/pan node canvas, AI node expand, document source import, deep-dive study guide, project launch |
| `/roadmap` | `roadmap` | `RoadmapView.tsx` | 4-phase execution roadmap, milestone check-offs, `CustomRoadmapGeneratorModal` |
| `/daily-focus` | `daily-focus` | `DailyFocusTrackerView.tsx` | Top 3 daily priorities + adaptive Kanban & Table execution tracker |
| `/courses` | `courses` | `CoursesHubView.tsx` | Structured catalog + AI custom 3-module courses, quizzes, notes, capstone launchers |
| `/well-kept-secrets` | `well-kept-secrets` | `WellKeptSecretsView.tsx` | Interactive system design, API security, and engineering mastery playgrounds |
| `/projects` | `projects` | `ProjectsStudioView.tsx` | Multi-file code & README editor, AI scaffold generator, Repo Kit, GitHub/GitLab deploy scripts |
| `/portfolio` | `portfolio` | `PortfolioView.tsx` | Engineering portfolio showcase, AI case study builder, public-ready project formatting |
| `/ats-outreach` | `ats` | `AtsOutreachView.tsx` | Region-accurate ATS keyword matrices, gap resume bullets, outreach kits |
| `/google-workspace` | `google-workspace` | `GoogleWorkspaceHubView.tsx` | Docs/Slides/Sheets sync, Keep fallback mirror notes, Task extraction, Meet spaces, Chat webhooks |
| `/interviews` | `interview` | `MockInterviewerView.tsx` | Adaptive 6-question interviews & escalating real-time Scenario Simulations with STAR debriefs |
| `/mindset` | `mindset` | `MindsetStudioView.tsx` | Personalized affirmations, visualization scripts, Web Audio + SpeechSynthesis calm reset |
| `/admin`, `/admin-app` | Owner App | `SeparateAdminApp.tsx` | Owner-verified system health, telemetry, P50/P95 metrics, error logs, QA dashboard |
| `/admin-portal` | Owner Portal | `SeparateAdminPortal.tsx` | Super Admin console for launch mode, feature flags, pricing quotas, user overrides, support inbox, QA `.xlsx` export |

---

## 3. External Interface Requirements

### 3.1 Hardware / Device Interfaces
- Supports Portrait & Landscape across Mobile (`320px–767px`), Tablet (`768px–1023px`), Laptop (`1024px–1279px`), and Desktop/Ultrawide (`>=1280px`) with safe-area notch insets (`viewport-fit=cover`).
- Supports Touch Swipe gestures (`usePageSwipeNavigation`), Keyboard shortcuts (`1–9` in Pro mode, `Alt+ArrowLeft/Right`), and Screen Readers (semantic landmarks, ARIA labels, `>=44px` touch targets).

### 3.2 Software & Cloud Interfaces
- **Google Gemini API (`@google/genai`)**: Server-side REST proxy routes (`/api/ai/*`, `/api/support/chat`).
- **Firebase Auth & Firestore**: Client SDK `firebase/auth` + `firebase/firestore` synced via `firestoreSync.ts` plus server-side ID token lookup (`identitytoolkit.googleapis.com/v1/accounts:lookup`).
- **Google Workspace REST APIs**: Client-side OAuth access tokens passed per user session (`drive`, `documents`, `presentations`, `spreadsheets`, `tasks`, `keep`, `calendar`, `gmail`).

---

## 4. Operating Environment & Browser Support
- **Browsers**: Chrome/Edge 110+, Safari/iOS Safari 16+, Firefox 115+.
- **PWA**: Standalone installability (`manifest.webmanifest`) + Workbox offline caching (`vite-plugin-pwa`).
- **Server**: Node.js `>=22.13.0` on Linux container (Port `3000`).
