# 26 — Deployment Guide & Release Checklist

| Metadata | Value |
|---|---|
| **Document ID** | `PF-OPS-026` |
| **Phase** | Deployment, Release & Operations |
| **Targets** | Render (`render.yaml`), Google Cloud Run / AI Studio, Firebase Firestore Rules, GitHub |

---

## 1. Production Build Artifacts

1. Frontend Vite SPA + PWA Service Worker -> `dist/` (`vite build`)
2. Backend Express Server -> `dist/server.mjs` (`esbuild server.ts --bundle --platform=node --format=esm --packages=external --outfile=dist/server.mjs`)
3. Runtime Folders Required at `process.cwd()`:
   - `dist/` (static SPA + Workbox `sw.js` + bundled `server.mjs`)
   - `firebase-blueprint.json` / `firebase-applet-config.json`
   - `project-documentation/` (served live via `/api/docs/*`)
   - `docs/` (reference reports & QA dashboard HTML)
   - `data/` (created dynamically if writable, falls back safely to `/tmp/pathfinder-studio-data`)

---

## 2. Deployment Targets

### Option A: Render Web Service (`render.yaml`)
- **Runtime**: Node `22.14.0` (`region: singapore`)
- **Build Command**: `npm install --include=dev --legacy-peer-deps && npm run build`
- **Start Command**: `node dist/server.mjs`
- **Health Check Path**: `/api/health`
- **Required Env Vars**: `NODE_ENV=production`, `GEMINI_API_KEY`, `ADMIN_PASSCODE`, `APP_URL`.

### Option B: AI Studio / Google Cloud Run
- Runs on port `3000` (`PORT` env), serving Vite middlewares in dev (`tsx server.ts`) and compiled static bundle in production (`node server.ts` or `node dist/server.mjs`).

### Option C: Firebase Rules Deployment
- Deploy `firestore.rules` cleanly whenever schema/RBAC rules update, and authorize production hostnames inside Firebase Console -> Authentication -> Settings -> Authorized Domains.

---

## 3. Pre-Release & Post-Release Go-Live Checklist
- [ ] `npm run lint` (`tsc --noEmit`) passes with 0 errors.
- [ ] `npm run build` compiles `dist/` and `dist/server.mjs` cleanly.
- [ ] `.env*` secrets excluded from Git (`deploy-github.sh` verification passes).
- [ ] Live domain added to Firebase Authorized Domains (for Google OAuth login).
- [ ] `GET /api/health` returns `200 { status: "ok" }`.
- [ ] `GET /api/admin/auth/status` confirms `mode: "env-secret"`.
- [ ] `GET /favicon.png` & `/assets/branding/pf-icon.png` return `200 image/png`.
- [ ] `GET /api/docs/download-project-bundle` returns `200 application/zip`.
