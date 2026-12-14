# PathFinder Studio

**AI-Powered Personal Strategy, Custom Role Roadmaps, Portfolio Builder, Live Scenario Interviews & Full-Stack Observability Platform**

PathFinder Studio is a responsive, PWA-ready full-stack web application built with **React 19, TypeScript, Tailwind CSS v4, Express, Firebase Firestore/Auth, and the Google Gemini SDK (`@google/genai`)**. It turns scattered ideas, career transitions, or project goals into structured execution plans with zero-cost local persistence and optional Firebase cloud sync.

---

## Key Features

### 1. Personal Overall Monitoring Dashboard (`/`)
- **Live Readiness Score Gauge (SVG Radial Ring)**: Weighted real-time score across Task Execution, Roadmap Milestones, Must-Know Essentials, Projects/Portfolio, Courses, and Risks/Interview Prep.
- **Active Workspace vs. All Workspaces Rollup**: Monitor a single goal or compare every personal workspace side-by-side in one comparison table.
- **6-Pillar Execution Health Bars & Roadmap Phase Progress**: Visual progress tracking with direct click-through navigation to each workflow.
- **Today's Top Action Queue**: Check off priority tasks directly from the dashboard and watch your Readiness Score update live.
- **Attention Radar**: Automatically surfaces unaddressed blind spots, remaining Must-Know milestones, empty objectives, and interview gaps.
- **Export Progress Report (`.md`)**: Download a personal self-monitoring Markdown summary anytime.

### 2. Brain Dump & Reframer Studio (`/brain-dump`)
- **Dynamic North Star Command Header**: Edit or **Clear Statement** anytime, customize **Active Constraints**, switch **Workspace Domain**, set **Target Deadline** (presets + custom), switch **AI Coach Lens** (`Strategist`, `Critic`, `Mentor`) inline, and click `open risks` / `reframes` to jump directly via `#open-risks` / `#reframe-log` hash routing.
- **Thought Capture Studio**: 4 framing lenses (`Unblock`, `Career`, `Project`, `Skill Sprint`), live browser **Web Speech API voice dictation**, and `Ctrl/Cmd+Enter` submission.
- **Strategic Output & Task Staging Deck**: Before vs. After Clarity Diff, 1-click **Set as North Star**, Blind-Spot Triage (`Track Risk`, `Make Task`, `Dismiss`), and inline Impact/Speed (`1–10`) score calibration before committing tasks.
- **Searchable & Deleteable Reframe Log**: Filter history, re-open entries into the studio, restore raw thoughts to editor, export Markdown, or delete individual/all entries.

### 3. Custom Role & Skills Roadmap + Interactive Mind Map (`/mind-map`, `/roadmap`)
- **Bespoke Role & Skills Generator**: Synthesizes detailed Mind Maps and phased Execution Roadmaps strictly from your **Target Role**, **Experience Level**, **Existing Skills**, and **Target Skills to Master** — highlighting **Must-Know** essentials separately from Recommended and Optional topics.
- **Embedded Deep-Dive Node Study Guides**: Click any node to view or generate production-grade explanations, key concepts, pitfalls, runnable code examples, interview Q&As, official documentation links, and checkable practice tasks (in-place or on a dedicated full study page), plus 1-click **Build Portfolio Project**.

### 4. Priority Matrix & Daily Focus Tracker (`/matrix`, `/daily-focus`)
- Dynamically groups tasks by **Impact vs. Speed Matrix**, **Eisenhower Matrix**, or **1-3-5 Daily Rule**, with Guided & Pro experience modes, customizable tracker tables, and Kanban view.

### 5. Courses Hub, Project Studio & Portfolio Studio (`/courses`, `/projects`, `/portfolio`)
- **Courses & Learning Hub**: Structured lessons, code snippets, quizzes, notes, and dual-mode capstone projects (**Free AI-Assisted** or **Self-Coded**).
- **Project Studio & Git Deploy**: Customize templates or create projects, edit code & README files, and generate ready-to-run GitHub/GitLab/Bitbucket push commands.
- **Portfolio Studio**: Curate case studies synced from your projects, live preview, and download standalone HTML.

### 6. Career ATS Scanner, Real-Time Scenario Interviews & Calm Mindset (`/ats`, `/interviews`, `/mindset`)
- **ATS & Outreach Kit**: Region-specific ATS keyword matrix (`India`, `EU/DACH`, `US/UK`, `MENA`), resume gap scanner, quantified bullets, cover letters, and LinkedIn notes.
- **Real-Time Scenario Interviews**: Live escalating workplace/incident simulations with countdown pressure, 4-axis signal scoring, and STAR rewrites.
- **Mindset & Calm Audio Studio ($0 Cost)**: Grounded affirmations, 2-minute visualization scripts, browser `speechSynthesis` voice narration, and Web Audio API synthesized soundscapes (Gentle Rain, Ambient Pad, Binaural Focus) plus a 60-second Pre-Interview Calm Reset.

### 7. Backend Admin & System Monitor (`/admin`)
- Protected by server-side Bearer authentication (`ADMIN_PASSCODE` environment secret or one-time `scrypt`-hashed owner claim), IP rate limiting, and in-memory-only session tokens.
- **4 Operational Tabs**:
  1. **Live System & API Monitor**: Server health, uptime, RSS/Heap memory, per-endpoint latency (Avg/P95), live HTTP request stream, and secret readiness booleans.
  2. **Workspaces & Client Telemetry**: Route traffic breakdown, global client runtime error capture, and anonymized workspace usage snapshots.
  3. **QA, UAT & Test Reports Dashboard**: Visual pass-rate donut, suite breakdown bars, test latency bars, User Stories, Test Scenarios, Test Cases, and 1-click Markdown + HTML Dashboard download.
  4. **Production & GitHub Deploy**: Ready-to-run `deploy-github.sh` release script targeting `https://github.com/udaykumarsaraf/pathfinder-studio.git`.

### 8. Growth Agent (`/growth-agent`)
- **Live Trend Research**: Search-grounded research with source links and a clear no-live-search fallback.
- **Product, Backend & Security Improvements**: Evidence-backed priorities with effort and validation guidance; recommendations are drafts and never modify the repository.
- **Marketing Content Studio**: Generates product positioning, LinkedIn and X copy, email copy, and calls to action without fabricating metrics or testimonials.
- Requests are size-limited and rate-limited on the server. Never include secrets or private customer data in prompts.

---

## Architecture Overview

```text
Browser (React 19 + TypeScript + Tailwind v4 + PWA)
  ├── Local Persistence (localStorage + JSON/MD Import/Export)
  ├── Optional Cloud Sync (Firebase Auth + Firestore Security Rules)
  ├── Client Telemetry Beacons (/api/telemetry/event)
  └── Dedicated Feature Routes (/, /brain-dump, /matrix, /mind-map, /roadmap,
      /daily-focus, /courses, /projects, /portfolio, /ats, /interviews,
      /mindset, /growth-agent, /admin, /login, /signup)
           │
           ▼
Express Server (server.ts — Port 3000)
  ├── Telemetry & Latency Middleware (Ring Buffers + P50/P95 Metrics)
  ├── Secure Admin Auth (/api/admin/auth/*, /api/admin/overview, /api/admin/logs/clear)
  └── Server-Side Gemini AI Proxy (/api/ai/* via @google/genai, including Growth Agent search)
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) for the complete API specification and security architecture.

---

## Quick Start (Local Development)

### Prerequisites
- Node.js 20+
- A Gemini API key (`GEMINI_API_KEY`)

### Setup & Run
```bash
# 1. Install dependencies
npm install

# 2. Configure environment variables
cp .env.example .env
# Edit .env and set GEMINI_API_KEY and optional ADMIN_PASSCODE

# 3. Start full-stack dev server (Express + Vite on http://localhost:3000)
npm run dev
```

### Type Check & Production Build
```bash
npm run lint   # TypeScript verification (tsc --noEmit)
npm run build  # Production Vite bundle into dist/
```

GitHub Actions runs the type-check and production build on pull requests and pushes to `main`. The Render Blueprint is configured to auto-deploy only after GitHub checks pass; connect the Render service to this repository and keep auto-deploy enabled in Render.

### Run Live End-to-End Functional & UAT Tests
With the server running on `http://localhost:3000`:
```bash
node scripts/e2e-test.mjs
```

---

## Documentation & Quality Reports

- **Architecture & API Reference**: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- **End-to-End QA & UAT Testing Report** (User Stories, Test Scenarios, 18 Test Cases): [`docs/QA_UAT_TESTING_REPORT.md`](docs/QA_UAT_TESTING_REPORT.md)
- **Standalone Visual QA Test Dashboard** (Open in any browser): [`docs/QA_TEST_DASHBOARD.html`](docs/QA_TEST_DASHBOARD.html)
- **GitHub Deployment Guide (`udaykumarsaraf`)**: [`docs/GITHUB_DEPLOY.md`](docs/GITHUB_DEPLOY.md)
- **One-Command GitHub Push Script**: [`deploy-github.sh`](deploy-github.sh)

---

## Deploying to GitHub (`https://github.com/udaykumarsaraf`)

```bash
bash deploy-github.sh
# Or specify a custom repository URL:
bash deploy-github.sh https://github.com/udaykumarsaraf/pathfinder-studio.git main
```
