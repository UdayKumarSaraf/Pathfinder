# 02 — Business Analysis and Feasibility Study

| Metadata | Value |
|---|---|
| **Document ID** | `PF-BA-002` |
| **Phase** | Initiation & Business Analysis |
| **Status** | Approved Baseline |

---

## 1. Current State vs. Future State Analysis

| Dimension | Legacy / Fragmented Workflow (As-Is) | PathFinder Studio Workflow (To-Be) |
|---|---|---|
| **Goal Planning** | Scattered docs, spreadsheets, generic checklists | Unified North Star + Domain/Deadline + Brain Dump AI Reframer |
| **Prioritization** | Gut feeling or flat to-do lists | Adaptive scoring via `Impact vs Speed`, `Eisenhower`, or `1-3-5 Daily Rule` |
| **Skill Roadmaps** | Static external PDFs or generic third-party graphs | Dynamic Mind Map & 4-Phase Roadmap tailored to existing vs target skills |
| **Hands-On Proof** | Disconnected tutorials with no portfolio output | Node -> Embedded Study Guide -> Project Studio Scaffold -> Git Push |
| **Career Readiness** | Manual resume tweaks, static mock Q&As | Regional ATS Matrix, Tailored Resume Builder, Live Escalating Scenario Interviews |
| **Pricing & Continuity** | High SaaS lock-in, unusable offline | Local-first `$0` persistence + optional Firebase Cloud Sync + Admin-controlled launch modes |

---

## 2. SWOT Analysis

| Strengths | Weaknesses |
|---|---|
| Closed-loop 15-module integration under one UX | Depends on upstream Gemini API quota during heavy concurrent AI bursts |
| Local-first zero-cost storage works immediately as Guest | Persistence resets if unauthenticated user clears browser storage without JSON/Cloud sync |
| Dual Admin & Platform Control (`/admin` + `/admin-portal`) built in | Single-node JSON file store (`data/platform-config.json`) unless backed by persistent volume |

| Opportunities | Threats |
|---|---|
| Rapid launch via `free-beta` mode toggling seamlessly to `freemium` | Upstream AI rate limits (`429 RESOURCE_EXHAUSTED`) or regional latency spikes |
| B2B team/cohort expansion leveraging existing `/organizations/{orgId}` Firestore schema | Browser popup blockers affecting Firebase/Google Workspace OAuth on mobile browsers |
| High organic sharing via PWA mobile install & QR code launcher | Unauthorized admin probing mitigated via `scrypt`, `409` setup lock & sliding-window rate limits |

---

## 3. Multi-Dimensional Feasibility Assessment

### 3.1 Technical Feasibility — **HIGH**
- **Frontend**: React 19, TypeScript (`tsc --noEmit`), Vite 8, Tailwind CSS v4, and Workbox PWA are proven, high-performance standards.
- **AI Orchestration**: Official `@google/genai` SDK (`gemini-4-hydrogen` primary, `gemini-3.5-flash-lite` lite/fallback) with custom timeout (`withTimeout`), automatic JSON fence normalization (`normalizeAiJsonText`), and control-character repair (`repairJsonControlCharsAndCommas`) ensures near-100% structured JSON reliability.
- **Browser Native Features**: Speech-to-Text (`SpeechRecognition`), Calm Audio Synthesis (`AudioContext` + `speechSynthesis`), and QR Code generation (`qrcode`) eliminate third-party paid audio/voice dependencies.

### 3.2 Economic & Cost Feasibility — **OPTIMAL ($0 Idle Baseline)**
- **Compute**: Runs inside a single Express + Vite container (Render Free/Starter Web Service or Cloud Run scale-to-zero).
- **Database**: `localStorage` handles 100% of Guest/local execution at `$0`; Firebase Auth + Firestore Spark/Blaze tiers scale proportionally only when users opt into cloud sync.
- **TTS & Calm Studio**: Built purely on Web Audio + SpeechSynthesis (`$0` API cost), while `/api/ai/mindset-tts` optionally enhances playback when quota permits.

### 3.3 Operational Feasibility — **HIGH**
- Owner telemetry (`/admin`), live feature gating + SaaS control (`/admin-portal`), and one-command GitHub deployment (`deploy-github.sh`) enable a single engineering owner to operate, monitor, support, and release the platform end-to-end.

---

## 4. Build vs. Buy Conclusion

A **Hybrid Build Strategy** was selected:
- **Buy / Managed Services**: Google Gemini API (LLM reasoning), Firebase Auth & Firestore (identity & multi-tenant cloud sync), Google Workspace REST APIs (Docs, Sheets, Slides, Tasks, Keep, Meet, Chat, Gmail), Render/Cloud Run (compute).
- **Custom Build**: Closed-loop UX state model, Readiness scoring engine, SVG Mind Map & Study Pages, Project Scaffold IDE, Scenario Interview engine, and Platform Control Server.
