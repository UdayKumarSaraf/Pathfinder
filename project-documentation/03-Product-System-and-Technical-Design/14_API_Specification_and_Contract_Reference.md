# 14 — API Specification and Integration Contract Reference

| Metadata | Value |
|---|---|
| **Document ID** | `PF-DES-014` |
| **Phase** | Product, System & Technical Design |
| **Base URL** | `/api/*` (Port `3000`) |

---

## 1. Health, Telemetry & Documentation APIs

| Method | Endpoint | Auth | Response |
|---|---|---|---|
| `GET` | `/api/health` | Public | `{ status: "ok", uptimeSec, timestamp }` |
| `GET` | `/healthz` | Public | Lightweight container liveness check |
| `POST` | `/api/telemetry/event` | Public (Allowlisted) | `202 Accepted`; ingests `page_view`, `client_error`, `workspace_snapshot`, `feature_action` |
| `GET` | `/api/docs/manifest` | Public | Structured SDLC documentation tree & file metadata |
| `GET` | `/api/docs/file?path=...` | Public (Path-jailed) | Returns document UTF-8 markdown (`?download=1` sets attachment header) |
| `GET` | `/api/docs/download-project-bundle` | Public | Streams `PathFinder-Studio-Project-Documentation.zip` containing entire project folder |

---

## 2. Server-Side Gemini AI Proxy Endpoints (`/api/ai/*`)

| Method | Endpoint | Request Highlights | Response Shape |
|---|---|---|---|
| `POST` | `/api/ai/generate-workspace` | `name, domain, currentRole, targetRole, rawProblem` | Full initialized `WorkspaceProfile` skeleton |
| `POST` | `/api/ai/suggest-deadline` | `domain, rawProblem, currentRole, targetRole` | Recommended deadline horizon + rationale |
| `POST` | `/api/ai/extract-document-text` | Base64 file/document or URL | Cleaned extracted text + key sections |
| `POST` | `/api/ai/optimize-profile-resume` | Profile, skills, projects, target role | AI-optimized summary & bullet improvements |
| `POST` | `/api/ai/build-tailored-resume` | Candidate profile + target job description | Tailored ATS-aligned resume sections |
| `POST` | `/api/ai/build-dynamic-static-resume` | Profile + region + mode | Dynamic / Static printable resume payload |
| `POST` | `/api/ai/generate-xyz-cover-letter` | Role, company, achievements | Google XYZ-formatted cover letter |
| `POST` | `/api/ai/linkedin-studio` | Profile + headline/about goal | Optimized headline, About, featured proof |
| `POST` | `/api/ai/future-skills-advisor` | Role, current stack, horizon | Emerging skills & market demand matrix |
| `POST` | `/api/ai/reframe-braindump` | `rawText, thoughtMode, coachTone` | `{ reframedSummary, coachingNote, blindSpots[], suggestedTasks[] }` |
| `POST` | `/api/ai/expand-node` | Node label, context, branch depth | 3–4 non-overlapping child nodes |
| `POST` | `/api/ai/custom-role-roadmap` | `targetRole, currentSkills[], targetSkills[], timeline` | Bespoke Mind Map nodes + 4 Roadmap phases (`must-know`/`recommended`/`optional`) |
| `POST` | `/api/ai/mindmap-node-detail` | Node label, role, sources | Deep-dive guide (concepts, pitfalls, code, Q&As, links, checklist) |
| `POST` | `/api/ai/mindmap-from-sources` | Extracted sources, role | Source-grounded mind map nodes + citations |
| `POST` | `/api/ai/mindmap-report` | Mind map snapshot | Consolidated Markdown study report |
| `POST` | `/api/ai/ats-keywords` | `targetRole, region, jobDescription` | 4-category keyword matrix + region parsing tips |
| `POST` | `/api/ai/ats-gap-bullets` | Missing keywords + resume text | Quantified STAR/XYZ gap bullets |
| `POST` | `/api/ai/outreach-kit` | Profile + target contact/role | Cold email, LinkedIn DM, recruiter hook |
| `POST` | `/api/ai/repo-kit` | Project summary + stack | README, file tree, starter files, Git/deploy commands |
| `POST` | `/api/ai/portfolio-builder` | Projects & achievements | 3 structured engineering case studies |
| `POST` | `/api/ai/project-scaffold` | Topic, stack, `buildMode` | Multi-file scaffold (`files[]`, `readmeMarkdown`, architecture) |
| `POST` | `/api/ai/generate-course` | Topic, level, goal | 3-module course, lessons, quiz items, capstone |
| `POST` | `/api/ai/interview-step` | Transcript history, role, step (`1..6`) | Next adaptive question + probe feedback |
| `POST` | `/api/ai/interview-report` | Full transcript | Verdict, readiness score (`0–100`), STAR rewrites |
| `POST` | `/api/ai/scenario-interview-step` | Scenario track, turn, response | Escalating stakeholder alert + 4-axis signal scores |
| `POST` | `/api/ai/mindset-session` | Pre-interview context, anxiety triggers | Tailored affirmation + visualization script |
| `POST` | `/api/ai/mindset-translate` | Script text + target language | Localized calm script |
| `POST` | `/api/ai/mindset-tts` | Script text + voice | Audio synthesis payload |
| `POST` | `/api/ai/google-ai-mode` | Query + workspace context | Search/grounded workspace insight |

---

## 3. Platform Config, Workspace Suite & Owner Admin Endpoints

- **Platform Public & Support**:
  - `GET /api/platform/config`, `GET /api/platform/config/stream` (SSE live updates)
  - `POST /api/support/chat`, `POST /api/support/escalate`, `GET /api/support/tickets`
- **Google Workspace Suite (`/api/workspace/*`)**:
  - `GET /api/workspace/entitlement`, `POST /api/workspace/chat/webhook`, `POST /api/workspace/extract-tasks`, `GET|POST /api/workspace/metadata-cache`
- **Owner System Monitor (`/api/admin/*` — requires `requireOwnerFirebaseAuth` + Admin Bearer)**:
  - `GET /api/admin/auth/status`, `POST /api/admin/auth/setup`, `POST /api/admin/auth/login`, `POST /api/admin/auth/logout`, `GET /api/admin/overview`, `POST /api/admin/logs/clear`, `GET /api/admin/qa-workbook/download`
- **Owner Admin Portal (`/api/admin-portal/*` — requires `requireOwnerFirebaseAuth` + Portal Bearer)**:
  - `GET /api/admin-portal/auth/status`, `POST /api/admin-portal/auth/signup|login|logout`, `GET /api/admin-portal/dashboard`, `PUT /api/admin-portal/config`, `POST /api/admin-portal/users`, `DELETE /api/admin-portal/users/:email`, `POST /api/admin-portal/tickets/:id/reply`, `PATCH /api/admin-portal/tickets/:id/status`, `GET /api/admin-portal/qa-workbook/meta|download`, `POST /api/admin-portal/qa-workbook/run`
