# 05 — Requirements Gathering and Elicitation Report

| Metadata | Value |
|---|---|
| **Document ID** | `PF-REQ-005` |
| **Phase** | Requirements Gathering & Specification |

---

## 1. Elicitation Techniques Applied

| Technique | Focus Area | Concrete Requirements Emerged |
|---|---|---|
| **Workflow & Friction Walkthroughs** | Onboarding & Daily Planning | Users needed instant `Clear Statement` reset on North Star, inline Domain/Deadline/Coach Lens controls, and direct hash jumps (`#open-risks`, `#reframe-log`). |
| **Mobile & Multi-Device UX Audits** | Cross-Device Ergonomics | Prioritizing Login card directly above feature cards below `1024px`, 44px touch targets, left/right arrow + swipe gesture navigation (strict forward `1 -> 15`, blocking reverse wrap `1 -> 15`), and `1–2mm` dynamic breathing room (`--edge-breathe-y`). |
| **Security Threat Modeling** | Firestore & Admin Consoles | Strict ownership rules (`request.auth.uid == userId`), multi-tenant B2B org RBAC, in-memory-only admin tokens, server-side Gemini proxy. |
| **Technical Prototyping** | Zero-Cost Resilience & AI Reliability | Automatic Gemini model fallback (`gemini-4-hydrogen` -> `gemini-3.5-flash-lite`), Web Audio + `speechSynthesis` calm studio, `localStorage` fallback. |

---

## 2. MoSCoW Prioritization Summary

### Must Have (P0)
- Authentication Gate (`Google`, `Email/Password`, `Password Reset`, `Guest Access`) + Session Hydration screen.
- Personal Overview Dashboard with SVG Readiness Gauge, 6-pillar health bars, Multi-Workspace Rollup, and `.md` export.
- Brain Dump & Reframer Studio with 4 lenses (`unblock`, `career-pivot`, `project-breakdown`, `skill-sprint`) + Voice Dictation + Blind Spot triage.
- Adaptive Priority Matrix (`Impact vs Speed`, `Eisenhower`, `1-3-5 Daily Rule`) with Pro weighting.
- Custom Role & Skills Mind Map + 4-phase Execution Roadmap with `must-know`/`recommended`/`optional` classification.
- Responsive `AppLayout` shell (`100dvh`, swipe/arrow header & footer navigation, collapsible desktop sidebar, mobile portrait bottom bar, off-canvas sheet).
- Owner-isolated `/admin` & `/admin-portal` with `ADMIN_PASSCODE` & Firebase Owner email protection.

### Should Have (P1)
- Interactive Mind Map Node Detail study pages + Mind Map synthesis from uploaded Resumes/Docs/URLs (`/api/ai/mindmap-from-sources`, `/api/ai/extract-document-text`).
- Courses & Learning Hub with 3-module lessons, quizzes, notes, and Free AI / Self-Coded capstone projects.
- Projects & Git Deploy Studio + Portfolio Case Study Builder.
- Career Profile Studio (AI Resumes, Dynamic/Static ATS Resume Builder, XYZ Cover Letters, LinkedIn Studio, Future Skills Advisor).
- Global ATS Matrix + Real-Time Escalating Scenario Interviews + Well-Kept Secrets Security Lab.
- Google Workspace Suite (Docs, Slides, Sheets, Keep Mirror Notes, Tasks extraction, Meet, Chat Webhooks).

### Could Have (P2)
- 8 Switchable UI Design Systems (`bento-flat`, `glass`, `neomorphism`, `skeuomorphic`, `brutalism`, `asymmetrical`, `monochrome`, `minimal-vintage`) + 5 accent themes + Light/Dark mode.
- Mindset & Calm Audio Studio with multi-language translation + Neural/Web TTS.
- In-app AI Support Agent & Admin QA Excel Workbook exporter (`.xlsx`) + Project Documentation ZIP download.
