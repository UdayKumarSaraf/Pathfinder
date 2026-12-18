# 28 — CI/CD Pipeline & GitHub / Render Automation

| Metadata | Value |
|---|---|
| **Document ID** | `PF-OPS-028` |
| **Phase** | Deployment, Release & Operations |
| **Automation Scripts** | `deploy-github.sh`, `package.json`, `render.yaml` |

---

## 1. Automated Release Pipeline (`deploy-github.sh`)

```
[Developer Commit]
       │
       ▼
  [1/5] Quality Gate: `npm run lint` (tsc --noEmit) + `npm run build` (Vite + esbuild)
       │
       ▼
  [2/5] Branch Checkout / Init (`main`)
       │
       ▼
  [3/5] Secret & Source Audit:
        - Aborts if any `.env*` (except `.env.example`) is staged
        - Verifies core data modules (`sampleProfile.ts`, `coursesCatalog.ts`,
          `projectTemplates.ts`, `qaReportData.ts`) are tracked by git
       │
       ▼
  [4/5] Deterministic Release Commit
       │
       ▼
  [5/5] Push to GitHub Origin (`https://github.com/UdayKumarSaraf/Pathfinder.git`)
       │
       ▼
  [Render Auto-Deploy Trigger] -> `npm install` -> `npm run build` -> `node dist/server.mjs` -> `/api/health`
```

---

## 2. NPM Lifecycle Scripts (`package.json`)

| Script | Command | Role |
|---|---|---|
| `npm run dev` | `tsx server.ts` | Local & AI Studio unified Express + Vite dev server |
| `npm run lint` | `tsc --noEmit` | Full TypeScript type & import check |
| `npm run build` | `vite build && npm run build:server` | Builds SPA + PWA SW (`dist/`) + Node ESM server (`dist/server.mjs`) |
| `npm run start:prod` | `NODE_ENV=production node dist/server.mjs` | Runs compiled zero-dev-middleware production container |
| `npm run clean` | `rm -rf dist server.js` | Cleans build artifacts |
