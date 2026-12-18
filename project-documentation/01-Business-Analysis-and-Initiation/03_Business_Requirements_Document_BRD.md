# 03 — Business Requirements Document (BRD)

| Metadata | Value |
|---|---|
| **Document ID** | `PF-BA-003` |
| **Phase** | Initiation & Business Analysis |
| **Version** | `3.0.0` |

---

## 1. Business Purpose

PathFinder Studio provides individuals and technical teams with a single workspace to plan strategic goals, build verifiable technical skills, ship portfolio software, and prepare for high-stakes career interviews — while giving platform operators granular monetization and telemetry control.

---

## 2. Core Business Capabilities

| Capability ID | Business Capability | Primary Business Value |
|---|---|---|
| **CAP-01** | **Flexible Identity & Zero-Friction Entry** | Support Google OAuth, Email/Password, Password Reset, and Guest Mode so users experience value within 10 seconds. |
| **CAP-02** | **Multi-Profile Workspace Management** | Allow users to manage separate goals (`career`, `product`, `skill`, `custom`) with independent tasks, roadmaps, and themes. |
| **CAP-03** | **AI Thought Reframing & Prioritization** | Transform ambiguous ideas into quantified priority matrices and surfaced blind spots. |
| **CAP-04** | **Adaptive Skill Mapping & Learning Hub** | Build bespoke role Mind Maps, deep-dive study guides, and structured 3-module courses. |
| **CAP-05** | **Dual-Mode Project Execution & Portfolio** | Let builders choose AI-assisted scaffolding or clean self-coded workspaces with Git/Portfolio publishing. |
| **CAP-06** | **Career Readiness, ATS & Mock Interviews** | Score resumes against target regions, draft XYZ cover letters, and run escalating scenario simulations. |
| **CAP-07** | **Google Workspace Productivity Sync** | Connect existing Docs, Slides, Sheets, Keep notes, Tasks, Meet spaces, and Chat webhooks inside one suite. |
| **CAP-08** | **SaaS Monetization & Platform Governance** | Control `free-beta`, `freemium`, and `invite-only` launch modes, per-module gates, user tier overrides, and live support tickets without code redeploys. |

---

## 3. Monetization & Entitlement Model

Configured dynamically via `/admin-portal` and broadcast in real time via SSE (`/api/platform/config/stream`):

| Tier | Target Persona | Key Quotas (Configurable in `PlatformConfig`) |
|---|---|---|
| **Guest** | First-time evaluators | Local-only storage (`dbWritesAllowed: false`), core planning & sample tracks. |
| **Free** | Individual learners | 2 workspaces, 5 daily AI reframes, 2 roadmaps/mo, 2 mock interviews/mo, 2 ATS scans/mo, cloud sync enabled. |
| **Pro** | Active job-seekers & builders | Unlimited workspaces, unlimited AI reframes/roadmaps/interviews/ATS scans, Pro weighting & shortcuts, Docs/Slides generation, priority support. |
| **Enterprise / Team** | Engineering orgs & cohorts | Multi-tenant Firestore `/organizations/{orgId}` isolation, RBAC (`owner`, `admin`, `member`, `guest`), shared templates, immutable `auditLogs`. |

**Launch Modes**:
1. `free-beta`: Unlocks all Pro capabilities for authenticated users while gathering feedback.
2. `freemium`: Enforces `enabledFree` / `enabledPaid` module flags and plan quotas strictly.
3. `invite-only`: Restricts paid modules unless the user's email has an active override (`Pro`/`Enterprise`) in `UserPlanOverride`.

---

## 4. Business Constraints & Compliance Rules

1. **Owner Isolation**: Administrative routes (`/admin`, `/admin-portal`) require BOTH Google Firebase owner email verification (`sarafudaykumar@gmail.com`) via `requireOwnerFirebaseAuth` AND server passcode/account verification.
2. **PII Boundary**: Email addresses are never exposed in cross-user listings or public telemetry beacons.
3. **Zero Legacy Branding**: Roadmaps and study pages must contain zero third-party roadmap tool links or branding.
4. **Offline Continuity**: Core planning, notes, task check-offs, and cached courses remain accessible offline via PWA Service Worker + `localStorage`.
