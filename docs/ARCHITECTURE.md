# PathFinder Studio — System Architecture & API Reference

## 1. High-Level Architecture

PathFinder Studio uses a **unified TypeScript full-stack architecture**:
- **Frontend**: React 19 SPA with lazy-loaded dedicated page views (`src/components/*`), Tailwind CSS v4 design tokens (`src/index.css`), and PWA offline manifest support (`vite-plugin-pwa`).
- **Persistence Layer**:
  - **Zero-Cost Local-First Storage**: All profiles, preferences, tasks, roadmaps, mind maps, reframe logs, projects, and interview reports persist immediately in `localStorage` (`src/store/storage.ts`) with JSON/Markdown export & import.
  - **Optional Cloud Sync**: Authenticated Firebase users synchronize workspaces to Firestore (`src/services/firestoreSync.ts`) governed by hardened `firestore.rules` enforcing per-user `request.auth.uid` ownership.
- **Backend Server (`server.ts`)**:
  - Runs Express on port `3000`, mounting Vite middleware in development and serving `dist/` static assets with SPA fallback in production.
  - Keeps `GEMINI_API_KEY` and `ADMIN_PASSCODE` strictly server-side.
  - Instruments every `/api/*` request via telemetry middleware tracking status codes, endpoint counts, error rates, and P50/P95 latency metrics.
  - Provides a rate-limited Growth Agent for live trend research, product/backend/security recommendations, and marketing copy. It cannot access or modify repository code.
- **Continuous Delivery**: GitHub Actions type-checks and builds pull requests and pushes to `main`. Render auto-deployment waits for checks to pass; generated recommendations still require a human to apply and merge code changes.

---

## 2. Backend API Reference

### System & Telemetry Endpoints
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Lightweight service readiness and uptime probe. |
| `POST` | `/api/telemetry/event` | Public (Validated) | Ingests allowlisted `page_view`, `client_error`, `workspace_snapshot`, and `feature_action` beacons. |

### Admin Auth & Monitoring Endpoints
| Method | Endpoint | Auth | Description |
|---|---|---|---|
| `GET` | `/api/admin/auth/status` | Public (Safe Metadata) | Reports whether admin auth uses `env-secret`, `claimed-session`, or `needs-setup`. |
| `POST` | `/api/admin/auth/setup` | Rate-Limited (One-Time) | Claims an `scrypt`-hashed owner passcode when `ADMIN_PASSCODE` is unset; locked with `409` thereafter. |
| `POST` | `/api/admin/auth/login` | Rate-Limited | Timing-safe passcode verification; returns a 12-hour in-memory Bearer token. |
| `POST` | `/api/admin/auth/logout` | Optional Bearer | Immediately revokes the active admin session token. |
| `GET` | `/api/admin/overview` | **Admin Bearer Required** | Returns live uptime, Node/OS memory, env readiness booleans, endpoint P50/P95 metrics, recent request logs, client errors, route traffic, and workspace aggregates. |
| `POST` | `/api/admin/logs/clear` | **Admin Bearer Required** | Clears `requests`, `telemetry`, or `all` in-memory monitoring buffers. |

### Server-Side Gemini AI Endpoints (`/api/ai/*`)
| Method | Endpoint | Purpose |
|---|---|---|
| `POST` | `/api/ai/generate-workspace` | Generates a full tailored workspace (statement, blind spots, tasks, mind map, roadmap, tracker) from onboarding inputs. |
| `POST` | `/api/ai/reframe-braindump` | Reframes messy thoughts using active `thoughtMode` (`unblock`, `career-pivot`, `project-breakdown`, `skill-sprint`) and coach tone. |
| `POST` | `/api/ai/expand-node` | Expands any Mind Map node with 3–4 non-overlapping child nodes. |
| `POST` | `/api/ai/custom-role-roadmap` | Synthesizes a bespoke Mind Map and 4-phase Execution Roadmap strictly from Target Role, Existing Skills, and Target Skills with `must-know`/`recommended`/`optional` markers. |
| `POST` | `/api/ai/mindmap-node-detail` | Builds an embedded deep-dive study guide (concepts, pitfalls, runnable code, interview Q&As, official docs, checklist). |
| `POST` | `/api/ai/ats-keywords` | Generates region-accurate ATS keyword matrices and parsing tips. |
| `POST` | `/api/ai/ats-gap-bullets` | Weaves missing ATS keywords naturally into quantified resume bullets. |
| `POST` | `/api/ai/outreach-kit` | Generates tailored resume summary, bullets, cover letter, and outreach message. |
| `POST` | `/api/ai/repo-kit` | Generates repository architecture, README, starter files, Git commands, and deployment guides. |
| `POST` | `/api/ai/portfolio-builder` | Transforms workspace proof into 3 structured engineering portfolio case studies. |
| `POST` | `/api/ai/project-scaffold` | Generates customizable full project scaffolds for Projects Studio. |
| `POST` | `/api/ai/generate-course` | Creates structured 3-module courses with quizzes and dual-mode capstone projects. |
| `POST` | `/api/ai/interview-step` | Runs adaptive 6-question mock interviews with follow-up probing. |
| `POST` | `/api/ai/interview-report` | Generates hiring committee verdict, readiness score, and STAR rewrites. |
| `POST` | `/api/ai/scenario-interview-step` | Drives real-time escalating scenario interviews with 4-axis signal scoring. |
| `POST` | `/api/ai/mindset-kit` | Creates personalized confidence affirmations, visualization script, and 60s calm reset. |
| `POST` | `/api/ai/growth-agent` | Rate-limited live trend research, evidence-backed product/security improvement plans, or PathFinder marketing copy. |

---

## 3. Security Architecture

1. **Zero Hardcoded Secrets**: All sensitive credentials (`GEMINI_API_KEY`, `ADMIN_PASSCODE`) load strictly from server `process.env`.
2. **In-Memory Admin Tokens**: Admin session tokens are generated via `crypto.randomBytes(32)`, expire after 12 hours, live solely in React state on the client (never `localStorage`/`sessionStorage`), and revoke immediately on Sign Out.
3. **Brute-Force & Overwrite Protection**: Admin auth endpoints enforce IP sliding-window rate limiting (`429`), timing-safe `scrypt`/SHA-256 verification (`crypto.timingSafeEqual`), and atomic `409` lock on `/api/admin/auth/setup`.
4. **Input Sanitization & Bounded Buffers**: Telemetry events enforce allowlisted event types, max string lengths, numeric clamping, and fixed-size ring buffers to prevent unbounded memory growth.
5. **Firestore Data Isolation**: Deployed `firestore.rules` enforce strict authenticated user ownership (`request.auth.uid == userId`) on all cloud workspace documents.
