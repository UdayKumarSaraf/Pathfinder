# 19 — Integration & API Contract Testing

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-019` |
| **Test Type** | Integration & API Contract Testing |

---

## Integration Test Matrix

| Test ID | Integration Boundary | Verification Steps | Expected Contract Behavior | Status |
|---|---|---|---|---|
| **TC-INT-01** | Express <-> Gemini SDK (`server.ts`) | Send valid payload to `/api/ai/reframe-braindump` & simulate primary model `503` | Primary executes with JSON schema; on `503`, cooldown switches cleanly to `gemini-3.5-flash-lite` | **PASSED** |
| **TC-INT-02** | Client <-> Admin Portal SSE (`/api/platform/config/stream`) | Connect `EventSource` client and execute `PUT /api/admin-portal/config` | Client receives immediate `config` event updating UI launch mode without reload | **PASSED** |
| **TC-INT-03** | Client State <-> Firestore Sync (`firestoreSync.ts`) | Mutate workspace tasks while signed in via Firebase Auth | Syncs native `WorkspaceDocument` map to `/users/{uid}/workspaces/{id}` after debounce | **PASSED** |
| **TC-INT-04** | Workspace Suite <-> Entitlement & Metadata Cache (`server/workspaceSuite.ts`) | Call `GET /api/workspace/entitlement` and `POST /api/workspace/extract-tasks` | Returns tier-matched capabilities; 5-min TTL metadata cache avoids redundant API hits | **PASSED** |
| **TC-INT-05** | Docs API <-> JSZip Bundle (`server/projectDocs.ts`) | `GET /api/docs/manifest`, `GET /api/docs/file`, `GET /api/docs/download-project-bundle` | Manifest lists 30+ docs; path traversal `../` rejected `400`; `.zip` streams valid archive | **PASSED** |
| **TC-INT-06** | Owner Middleware <-> Firebase Lookup (`server/ownerAuth.ts`) | Call `/api/admin/overview` without `x-firebase-id-token` vs non-owner vs verified owner | Missing/non-owner returns HTTP `403`; verified owner token passes (`200` with Bearer) | **PASSED** |
| **TC-INT-07** | AI Support Widget <-> Admin Inbox (`server/platformControl.ts`) | Post query to `/api/support/chat`, then escalate via `/api/support/escalate` | Generates helpful response + suggested actions; ticket persists in Admin Inbox | **PASSED** |
