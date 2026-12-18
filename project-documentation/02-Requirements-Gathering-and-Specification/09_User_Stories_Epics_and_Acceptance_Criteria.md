# 09 — Epics, User Stories & Acceptance Criteria

| Metadata | Value |
|---|---|
| **Document ID** | `PF-REQ-009` |
| **Phase** | Requirements Gathering & Specification |

---

## Agile Epics & Detailed User Stories

### Epic 1 — Personal Execution Dashboard & Multi-Profile Workspaces
- **US-01**: *Personal Overall Monitoring Dashboard* (`P0`)
  - **Given** an authenticated user or guest on `/overview`
  - **When** tasks, milestones, portfolio items, courses, or interviews are updated
  - **Then** the SVG Radial Readiness Gauge (`0–100`), 6 pillar bars, and All-Workspaces comparison update live and export cleanly to `.md`.

### Epic 2 — Dynamic Brain Dump, Reframer & Adaptive Priority Matrix
- **US-02**: *Dynamic North Star & Multi-Lens AI Reframing* (`P0`)
  - **Given** a user on `/brain-dump`
  - **When** they click `Clear Statement`, pick a Domain/Deadline/Coach Lens (`strategist`/`critic`/`mentor`), speak or paste thoughts, and submit
  - **Then** the backend returns structured blind spots and scored tasks calibrated to `Impact`, `Speed`, `Eisenhower`, and `1-3-5` tiers.

### Epic 3 — Custom Role Roadmaps & Interactive Mind Maps
- **US-03**: *Bespoke Role & Skills Mind Map + Execution Roadmap* (`P0`)
  - **Given** target role, current skills, and target skills in `CustomRoadmapGeneratorModal`
  - **When** submitted to `/api/ai/custom-role-roadmap`
  - **Then** a PathFinder-native Mind Map and 4-phase Roadmap generate with `must-know`/`recommended`/`optional` markers and zero third-party roadmap links.
- **US-04**: *Embedded Node Deep-Dive Study Pages & Project Launcher* (`P1`)
  - **Given** any selected Mind Map node
  - **When** opened in `MindMapNodeDetailPage`
  - **Then** key concepts, pitfalls, code snippets, interview Q&As, official docs, practice checklist, and `Build Portfolio Project` actions are available immediately.

### Epic 4 — Structured Courses, Dual-Mode Projects & Portfolio
- **US-05**: *Courses Hub, Projects IDE & Portfolio Case Studies* (`P1`)
  - **Given** any built-in or AI-generated course or project scaffold
  - **Then** users complete quizzes/lessons, edit multi-file projects (tabbed on mobile, split-pane on desktop), sync to Portfolio, and download/run safe Git deployment scripts.

### Epic 5 — Career ATS, Workspace Suite, Interviews & Mindset
- **US-06**: *Global ATS Keyword Matrix, Escalating Scenario Interviews & Mindset Studio* (`P1`)
  - **Then** users score ATS gaps across regional markets, practice multi-turn escalating incident interviews with STAR debriefs, and run $0 calm breathing/audio resets.
- **US-09**: *Google Workspace Productivity Integration* (`P1`)
  - **Then** users link Docs/Slides/Sheets, mirror Keep notes, extract checklist tasks, launch Meet spaces, and trigger Chat webhooks within entitlement bounds.

### Epic 6 — Security, Admin Consoles & AI Support
- **US-07**: *Secure Owner Monitoring (`/admin`) & Platform Control (`/admin-portal`)* (`P0`)
  - **Given** verified owner identity (`sarafudaykumar@gmail.com`) + valid `ADMIN_PASSCODE` / portal account
  - **Then** owner can inspect P50/P95 health metrics, switch launch modes, toggle features, override user tiers, resolve support tickets, and download QA Excel reports.
- **US-10**: *In-App AI Support Agent & Escalation* (`P1`)
  - **Then** users receive instant guided answers + route links and can escalate unresolved issues to Admin Inbox.

### Epic 7 — Cross-Device Navigation, Branding & Documentation
- **US-08**: *Multi-Provider Auth Gate & Local/Cloud Sync* (`P0`)
- **US-11**: *Responsive Shell, Gesture Navigation & Brand Identity* (`P0`)
  - **Given** any device (`320px–2560px`, portrait or landscape)
  - **Then** users navigate pages `1..15` via left/right header/footer controls and horizontal swipes (with reverse wrap from `1 -> 15` strictly blocked), `<BrandLogo />` adapts cleanly (`32x32` icon-only `<360px`, compact `sm` on `<768px`, `md` on `>=768px`), and modals fit within `88dvh`.
- **US-12**: *End-to-End Project Documentation Viewer & ZIP Download* (`P0`)
  - **Given** any user opening Project File & Docs
  - **Then** all SDLC folders and Markdown documents are browsable in-app and downloadable locally as a complete `.zip` project folder.
