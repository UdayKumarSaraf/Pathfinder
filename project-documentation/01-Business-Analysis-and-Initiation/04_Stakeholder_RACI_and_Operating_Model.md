# 04 — Stakeholder Register, RACI Matrix & Operating Model

| Metadata | Value |
|---|---|
| **Document ID** | `PF-BA-004` |
| **Phase** | Initiation & Business Analysis |

---

## 1. Stakeholder & Persona Matrix

| Stakeholder / Role | Access Surface | Key Goals & Responsibilities |
|---|---|---|
| **Application Owner / Super Admin** (`sarafudaykumar@gmail.com`) | Main App, `/admin`, `/admin-portal` | Platform governance, launch mode switching, secret configuration, QA/UAT verification, support escalation resolution, production deployments. |
| **Guest Explorer** | Public Auth Gate & Local Workspace | Evaluate PathFinder Studio immediately without account creation; local-only storage. |
| **Free Tier User (B2C)** | Authenticated Workspace | Manage career/skill roadmaps, brain dumps, courses, and local/cloud backups within free quotas. |
| **Pro Builder / Job Seeker (B2C)** | Authenticated Workspace (Pro Mode) | Unlimited AI generation, Pro weighted scoring (`impactWeight`, `speedWeight`), Docs/Slides generation, unlimited scenario interviews. |
| **Organization Admin / Member (B2B)** | Shared Org Workspace + Google Suite | Manage multi-tenant `/organizations/{orgId}` seats, shared templates, quick notes, and immutable audit logs. |
| **External Systems** | APIs | Google Gemini AI (`@google/genai`), Firebase Auth & Firestore, Google Workspace APIs, GitHub/GitLab, Render/Cloud Run. |

---

## 2. Organization RACI Matrix

*(R = Responsible, A = Accountable, C = Consulted, I = Informed)*

| Lifecycle Activity | App Owner / Product Lead | Lead Engineer / Architect | QA & Security Lead | DevOps / Release Owner | End User / Beta Tester |
|---|---|---|---|---|---|
| Vision, Charter & Launch Mode Policy | **A / R** | **C** | **I** | **I** | **C** |
| Requirements Gathering & Backlog Prioritization | **A** | **R** | **C** | **I** | **C** |
| PDD / SDD / TDD & Firestore Schema | **A** | **R** | **C** | **C** | **I** |
| Frontend & Backend Implementation | **A** | **R** | **I** | **I** | **I** |
| Security Rules & VAPT Verification | **A** | **R** | **R** | **C** | **I** |
| Functional, Responsive & AI UAT | **A / C** | **C** | **R** | **I** | **R** |
| Production Deployment & Secret Rotation | **A** | **C** | **I** | **R** | **I** |
| Post-Release Monitoring & Support Escalation | **A / R** | **R** | **I** | **R** | **C** |

---

## 3. Support & Escalation Operating Model

1. **Tier 0 (Self-Service)**: Built-in Well-Kept Secrets Security Lab, Guided/Pro switcher, and Project Documentation viewer.
2. **Tier 1 (AI Support Widget)**: `SupportAgentWidget` routes questions to `/api/support/chat` powered by `gemini-3.5-flash-lite` + Admin-configured `customFaqs`, with interactive deep links (`route`, `pricing`, `install`, `escalate`).
3. **Tier 2 (Admin Escalation Inbox)**: Unresolved issues escalate via `/api/support/escalate` into `/admin-portal` Support Inbox (`SupportTicket` statuses: `open`, `ai-resolved`, `escalated`, `admin-replied`, `closed`).
