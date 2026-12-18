# 01 — Project Charter and Executive Summary

| Metadata | Value |
|---|---|
| **Document ID** | `PF-BA-001` |
| **Phase** | Initiation & Business Analysis |
| **Project Name** | PathFinder Studio |
| **Project Sponsor / Owner** | Uday Kumar Saraf (`sarafudaykumar@gmail.com`) |
| **Effective Date** | December 2026 |
| **Target Release** | v3.0.0 Production |

---

## 1. Executive Summary

**PathFinder Studio** is a full-stack, cross-device AI career, learning, and project execution workspace designed to turn fragmented ambition ("brain dumps") into structured execution across **15 dedicated modular views**, plus **2 owner-isolated administration portals** (`/admin` and `/admin-portal`). Unlike single-purpose chat wrappers or fragmented to-do apps, PathFinder Studio connects mental clarity, prioritization, visual skill mapping, deep-dive study guides, structured courses, dual-mode portfolio coding, Git deployment, ATS resume tailoring, Google Workspace collaboration, real-time scenario mock interviews, and $0 browser-native mindset resets inside a single closed-loop operating system.

---

## 2. Project Mandate & Problem Statement

Modern engineers, career switchers, founders, and learners suffer from **execution fragmentation**:
1. Ideas live in scattered notes without objective prioritization (`Impact vs Speed`, `Eisenhower`, `1-3-5 Daily Rule`).
2. Roadmaps and learning guides rely on generic static templates unrelated to a person's existing skills and target deadline.
3. Study materials do not convert directly into runnable portfolio projects or Git-ready repositories.
4. Interview preparation lacks live escalating scenario pressure paired with ATS keyword calibration.
5. Existing tools lock user data behind expensive subscriptions or fail offline/on mobile devices.

**Mandate**: Deliver a zero-clutter, local-first + cloud-synced, responsive Progressive Web App (PWA) backed by server-side Gemini AI orchestration (`gemini-4-hydrogen` / `gemini-3.5-flash-lite`) with enterprise-grade multi-tenant security and full owner observability.

---

## 3. Strategic Objectives & Success Metrics (KPIs)

| Objective ID | Business / Product Objective | Target Metric / KPI |
|---|---|---|
| **OBJ-01** | Convert unstructured user brain dumps into prioritized tasks & blind spots | `< 15s` P95 AI reframe latency; `4` coaching lenses + `3` scoring frameworks |
| **OBJ-02** | Deliver bespoke skill & role roadmaps with zero generic third-party branding | `100%` self-contained PathFinder-native maps classifying `must-know`, `recommended`, `optional` |
| **OBJ-03** | Close the loop from learning to deployable portfolio proof | Seamless Mind Map Node -> Project Studio scaffold -> GitHub/GitLab push script |
| **OBJ-04** | Guarantee zero data loss for both Guest and Cloud users | Immediate `localStorage` persistence + Firestore real-time cloud sync & JSON export |
| **OBJ-05** | Support every form factor (`320px` mobile to `1440px+` desktop, PWA offline) | `0` horizontal overflow, `>= 44px` mobile touch targets, Service Worker precaching |
| **OBJ-06** | Enforce zero-trust security across user PII, B2B orgs, AI keys, and admin routes | `100%` server-side `GEMINI_API_KEY` isolation; `100%` pass on Dirty Dozen security rules |

---

## 4. Scope Boundaries

### In Scope
- Public authentication & guest onboarding (`Google OAuth`, `Email/Password`, `Password Reset`, `Instant Guest`).
- Multi-profile workspaces (`career`, `product`, `skill`, `custom`) with real-time Readiness Gauge (`0–100`).
- 15 core user views: Overview Dashboard, Profile & AI Resumes, Brain Dump & Reframer, Priority Matrix, Interactive Mind Map (with Node Detail Study Pages), Execution Roadmap, Daily Focus & Kanban/Table Tracker, Courses & Learning Hub, Well-Kept Secrets Security Lab, Projects & Git Deploy Studio, Portfolio Studio, ATS & Outreach Kit, Google Workspace Suite, Real-Time Interviews, and Mindset & Calm Audio Studio.
- Owner-only `/admin` (System Health & Telemetry Console) and `/admin-portal` (Feature Toggles, Monetization Launch Modes, Plan Overrides, Support Inbox, QA Excel Generator).
- Real-time SSE configuration updates, in-app AI Support Assistant widget, and full PWA installability.

### Out of Scope (Current Release)
- Native iOS App Store / Google Play binary packaging (addressed via standalone PWA + iOS `apple-touch-icon`).
- Automated third-party Stripe billing webhook settlement (currently handled via admin plan overrides and configurable upgrade URLs).
- Multi-player real-time cursor editing inside Mind Map canvas (B2B shared workspace notes/templates are supported via Firestore organizations).

---

## 5. High-Level Constraints & Assumptions

1. **Runtime Environment**: Single Node.js `>=22.13.0` Express server on port `3000` serving both REST/SSE APIs and Vite SPA bundle (`dist/`).
2. **Secret Hygiene**: `GEMINI_API_KEY` and `ADMIN_PASSCODE` must never be bundled into `VITE_*` client variables.
3. **Resilience**: Upstream Gemini 503/429 spikes must degrade gracefully via automatic fallback (`gemini-4-hydrogen` -> `gemini-3.5-flash-lite` -> Interactions API) without crashing the backend.

---

## 6. Charter Approval

| Role | Name | Decision | Date |
|---|---|---|---|
| **Product Owner & Architect** | Uday Kumar Saraf | Approved for Production Release | 2026-12-17 |
