# 11 — System Design Document (SDD)

| Metadata | Value |
|---|---|
| **Document ID** | `PF-DES-011` |
| **Phase** | Product, System & Technical Design |

---

## 1. High-Level System Architecture

```
+-------------------------------------------------------------------+
|                     CLIENT (Browser / Installed PWA)              |
|  React 19 + TypeScript + Tailwind v4 + Workbox Service Worker     |
|                                                                   |
|  +---------------+  +-------------------+  +-------------------+  |
|  | AuthContext   |  | PlatformConfigCtx |  | Local Storage     |  |
|  | (Firebase +   |  | (SSE Live Sync)   |  | (Instant Offline) |  |
|  |  Guest Mode)  |  +-------------------+  +-------------------+  |
|  +-------+-------+           |                      |             |
|          |                   |                      v             |
|          |         HTTPS REST/SSE             Firestore Sync      |
+----------|-------------------|----------------------|-------------+
           |                   |                      |
           v                   v                      v
+------------------------+  +-------------------+  +----------------+
| Express Backend (:3000)|  | Firebase Auth &   |  | Google         |
| server.ts + server/*   |  | Cloud Firestore   |  | Workspace APIs |
| - Gemini AI Proxy      |  | (firestore.rules) |  | (Client OAuth) |
| - Platform Control     |  +-------------------+  +----------------+
| - Telemetry & Health   |
| - Project Docs ZIP     |
+-----------+------------+
            |
            v
   Google Gemini API (@google/genai)
   gemini-4-hydrogen -> gemini-3.5-flash-lite Fallback
```

---

## 2. Subsystems & Responsibilities

| Subsystem | Source Files | Responsibility |
|---|---|---|
| **SPA Shell & Routing** | `src/App.tsx`, `src/components/AppLayout.tsx` | History API route mapping (`/overview`..`/mindset`, `/login`, `/admin`, `/admin-portal`), lazy view splitting, keyboard & swipe orchestration. |
| **State & Persistence** | `src/store/storage.ts`, `src/services/firestoreSync.ts` | Optimistic local-first writes, multi-profile storage, JSON/Markdown export, background Firestore debounced sync. |
| **AI Service Gateway** | `server.ts`, `src/services/aiClient.ts` | Proxy endpoints (`/api/ai/*`), schema-enforced structured JSON, model failover, rate-limit handling, client telemetry. |
| **Platform & Monetization** | `server/platformControl.ts`, `src/context/PlatformConfigContext.tsx` | Persistent feature flags, LaunchMode switching, pricing quotas, plan overrides, SSE live push, Support Agent, QA `.xlsx` generator. |
| **Owner Governance** | `server/ownerAuth.ts`, `src/components/SeparateAdminApp.tsx`, `SeparateAdminPortal.tsx` | Dual-gate authentication (`x-firebase-id-token` + Bearer passcode/scrypt), telemetry metrics, log clear, ticket inbox. |
| **Workspace Suite** | `server/workspaceSuite.ts`, `src/services/googleWorkspace*.ts` | Entitlement verification, metadata 5-min TTL cache, task extraction, Chat webhook relay, Docs/Slides/Sheets/Keep/Meet ops. |
| **Project Documentation** | `server/projectDocs.ts`, `src/components/ProjectDocsModal.tsx` | Scans `/project-documentation/`, serves previews, streams full `.zip` folder bundles via `JSZip`. |

---

## 3. Data Flow Architecture

### 3.1 Dual-Write Persistence Pattern
1. Every user action mutates React state immediately (`0ms` UI response).
2. State writes synchronously to `localStorage` (`pathfinder_studio_state_v1`).
3. If signed into a non-anonymous Firebase account (`user && !localGuest`), `saveWorkspaceToCloud()` debounces (`1.5s`) and persists native Firestore maps to `/users/{uid}/workspaces/{workspaceId}` alongside `/projects` and `/courses`.

### 3.2 Real-Time Feature Config Propagation
1. Super Admin updates configuration in `/admin-portal` (`PUT /api/admin-portal/config`).
2. `platformControl.ts` validates & persists to `data/platform-config.json`.
3. Every connected client subscribed to `EventSource('/api/platform/config/stream')` receives immediate `config` SSE broadcast without page refresh.
