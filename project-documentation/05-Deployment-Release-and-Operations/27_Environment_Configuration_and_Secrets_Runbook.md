# 27 — Environment Configuration & Secrets Runbook

| Metadata | Value |
|---|---|
| **Document ID** | `PF-OPS-027` |
| **Phase** | Deployment, Release & Operations |

---

## 1. Environment Variables Inventory (`.env.example`)

| Variable | Scope | Required | Description & Security Guidance |
|---|---|---|---|
| `GEMINI_API_KEY` | Server Only | **Yes** | Authenticates `@google/genai` SDK in `server.ts` & `platformControl.ts`. Never prefix with `VITE_`. |
| `ADMIN_PASSCODE` | Server Only | **Recommended** | Protects `/api/admin/*` and `/api/admin-portal/*`. Verified via timing-safe SHA-256/`scrypt`. If unset, falls back to one-time `/setup` claim in memory. |
| `APP_URL` | Server Only | Recommended | Hosted external HTTPS URL for CORS/redirect/reference links. |
| `PORT` | Server Only | Default `3000` | Must bind `3000` inside AI Studio / container runtime. |
| `NODE_ENV` | Server Only | Production: `production` | Enables static `dist/` serving mode in `server.ts` instead of dev Vite middleware. |
| `DISABLE_HMR` | Dev Server | Platform Set | Disables Vite HMR websocket/file-watch overhead in hosted preview environments. |

---

## 2. Firebase & Google OAuth Configuration

- **Firebase Client Config (`firebase-applet-config.json` / `src/firebase.ts`)**: Public Web API key, `authDomain`, `projectId`. Protected by Firebase Authorized Domains allowlist & `firestore.rules`.
- **Google Workspace OAuth Scopes (`src/firebase.ts`)**: Incremental per-tool OAuth scopes (`Docs`, `Slides`, `Sheets`, `Tasks`, `Keep`, `Calendar`, `Gmail`) requested strictly client-side via `buildWorkspaceProvider()`, storing short-lived user access tokens locally without persisting server client secrets.

---

## 3. Secret Rotation Standard Operating Procedure
1. Rotate `GEMINI_API_KEY` in Google AI Studio / Cloud Console -> update Secrets manager -> restart server (`node dist/server.mjs`).
2. Rotate `ADMIN_PASSCODE` in host Secrets manager -> restart server (immediately invalidates all active 12-hour in-memory admin session tokens).
3. Verify `GET /api/admin/auth/status` returns `{ configured: true, mode: "env-secret" }` before notifying stakeholders.
