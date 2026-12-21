# 19 — Integration & API Contract Testing

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-019` |
| **Test Type** | Integration & API Contract Testing |
| **Last Verified** | `2026-12-18` |

---

## Integration Test Matrix

| Test ID | Integration Boundary | Verification Steps | Expected & Verified Contract Behavior (`2026-12-18`) | Status |
|---|---|---|---|---|
| **TC-INT-01** | Express <-> Gemini SDK (`server.ts`) | Send valid payloads to `/api/ai/*` & verify `gemini-3.5-flash-lite` + `65s`/`60s` failover + deterministic Markdown synthesis | Primary/lite models execute with strict JSON schema; transient `503`/`504` recover cleanly via Interactions fallback | **PASSED** |
| **TC-INT-02** | Client <-> Admin Portal SSE (`/api/platform/config/stream`) | Connect `EventSource` client and execute config update (`launchMode=free-beta`) | Client receives live `config` event & initial JSON `200` cleanly (`13ms` verified) | **PASSED** |
| **TC-INT-03** | Client State <-> Firestore Sync (`firestoreSync.ts`) | Mutate workspace tasks while signed in with verified Firebase account | Syncs native `WorkspaceDocument` map to `/users/{uid}/workspaces/{id}` after debounce; unverified email blocked | **PASSED** |
| **TC-INT-04** | Workspace Suite <-> Entitlement & Metadata Cache (`server/workspaceSuite.ts`) | Call `/api/workspace/entitlement` and `/api/workspace/extract-tasks` | Rejects unverified sessions (`401/403`); returns tier capabilities; 5-min TTL metadata cache active | **PASSED** |
| **TC-INT-05** | Docs API <-> Paid Entitlement & JSZip (`server/projectDocs.ts`) | Call `GET /api/docs/manifest`, `GET /api/docs/download-project-bundle`, `GET /api/docs/file?path=../../.env` | Free/unauthenticated blocked (`403 PAID_PLAN_REQUIRED`); Paid capped at `<=2` ZIP downloads; Owner unlimited; traversal blocked (`4ms`) | **PASSED** |
| **TC-INT-06** | Owner Middleware <-> Firebase Lookup (`server/ownerAuth.ts`) | Call `/api/admin/*` and `/api/admin-portal/*` with missing/forged/non-owner token vs verified owner | Missing/forged/non-owner blocked with HTTP `403` before admin routes evaluate (`3–285ms` verified) | **PASSED** |
| **TC-INT-07** | Sign-Up Precheck & Brute-Force Lockout (`server.ts`, `authSecurity.ts`) | Submit disposable email (`mailinator.com`), short TLD, invalid name & trigger 5 failed logins | Precheck rejects invalid inputs (`400`); 5 failed logins trigger `60s` cooldown returning `HTTP 429` (`20–21ms`) | **PASSED** |
| **TC-INT-08** | AI Support Widget <-> Admin Inbox (`server/platformControl.ts`) | Post query to `/api/support/chat` & escalate via `/api/support/escalate` | Generates helpful support response (`200`) and logs support ticket for owner review | **PASSED** |
