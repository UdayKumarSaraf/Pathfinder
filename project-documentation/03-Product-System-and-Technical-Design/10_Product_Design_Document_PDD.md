# 10 — Product Design Document (PDD)

| Metadata | Value |
|---|---|
| **Document ID** | `PF-DES-010` |
| **Phase** | Product, System & Technical Design |

---

## 1. Product Experience Principles
1. **Every Capability on Its Own Uncluttered Page**: No jammed multi-widget chaos—each of the 15 stages owns a focused screen backed by unified workspace state.
2. **Guided vs. Pro Dual Modes**:
   - `Beginner / Guided`: Friendly explanatory microcopy, streamlined focus queue, default coaching guidance.
   - `Pro`: Keyboard shortcuts (`1–9`), weighted `Impact × Speed` priority scoring, expanded analytics, direct Git/API builders.
3. **Closed-Loop Progression**:
   `01. Plan & Map (Brain Dump, Matrix, Mind Map, Roadmap)` -> `02. Learn & Build (Courses, Security Lab, Projects, Portfolio)` -> `03. Career & Workspace (Profile, ATS, Google Suite)` -> `04. Interview & Mindset (Scenario Prep, Calm Reset)`.

---

## 2. End-to-End Navigation & Routing Topology

```
Public Entry Gate (/login, /signup, /reset-password)
  ├── Google OAuth (Popup / Redirect fallback on standalone mobile)
  ├── Email & Password + Reset
  └── Instant Guest Mode (Local-First)
        │
        ▼
Authenticated App Shell (AppLayout: 100dvh, Safe-Area Insets, Edge Breathing)
  ├── [1/15] /overview          — Personal Readiness Gauge & Multi-Workspace Rollup
  ├── [2/15] /profile           — Career Profile, Tailored Resumes, LinkedIn, Future Skills
  ├── [3/15] /brain-dump        — Dynamic North Star, 4-Lens Reframer, Blind Spots
  ├── [4/15] /priority-matrix   — Impact/Speed, Eisenhower, 1-3-5 Scoring
  ├── [5/15] /mind-map          — Pan/Zoom Canvas + Node Detail Study Guide Pages
  ├── [6/15] /roadmap           — 4-Phase Milestones & Custom Role Generator
  ├── [7/15] /daily-focus       — Top-3 Focus + Kanban/Table Tracker
  ├── [8/15] /courses           — Built-in & AI 3-Module Courses + Quizzes
  ├── [9/15] /well-kept-secrets — Security, Auth & System Architecture Playgrounds
  ├── [10/15] /projects         — Multi-File IDE, AI Scaffold, Repo Kit, Git Deploy
  ├── [11/15] /portfolio        — Verified Proof Showcase & Case Studies
  ├── [12/15] /ats-outreach     — Regional ATS Keyword Matrix & Outreach Kit
  ├── [13/15] /google-workspace — Docs, Slides, Sheets, Keep, Tasks, Meet, Chat
  ├── [14/15] /interviews       — 6-Step Interview & Real-Time Escalating Scenarios
  └── [15/15] /mindset          — Calm Audio Reset, Affirmations & Translation
```

### Sequential Navigator & Swipe Controls (`PageNavigatorControls.tsx` + `usePageSwipeNavigation.ts`)
- Header & Footer arrow buttons plus left/right horizontal touch swipes navigate sequentially across pages `1..15`.
- **Forward Routing**: `1 -> 2 -> ... -> 15` (and forward from `15` wraps cleanly back to `1`).
- **Back Routing Guard**: Pressing Previous / Swiping Right navigates backward across session history or `N -> N-1`, while **strictly disabling backward routing from Page 1 (`overview`) to Page 15 (`mindset`)** so users never accidentally wrap backward from Home.

---

## 3. Adaptive Responsive Experience
- **Auth Landing (`< 1024px`)**: Hero Headline -> Sign-In Card (with centered `48px` PS focal icon) -> 2x2 Feature Cards -> 2x2 Stepper Strip (mobile) / 4-col (desktop).
- **Split-Pane Workspaces (`< 1024px`)**: `ProjectsStudioView`, `CoursesHubView`, `MockInterviewerView`, `WellKeptSecretsView` convert desktop side-by-side splits into crisp tabbed switchers (`[Files | Editor | Preview]`).
- **Modals & Drawers**: Constrained to `max-h-[88dvh] overflow-y-auto` with sticky headers/footers and `>=44px` touch buttons so landscape keyboards never trap actions.
