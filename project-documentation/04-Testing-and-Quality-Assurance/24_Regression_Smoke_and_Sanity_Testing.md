# 24 — Regression, Smoke & Sanity Testing Checklist

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-024` |
| **Test Type** | Regression, Smoke & Sanity |

---

## 1. Automated Pre-Release Smoke & Sanity Gate
Executed prior to every push (`deploy-github.sh`) and deployment:
1. `npm run lint` (`tsc --noEmit`) — Verifies zero TypeScript regressions across client & server.
2. `npm run build` (`vite build && npm run build:server`) — Verifies production bundle, PWA Service Worker generation, and `dist/server.mjs` compilation.
3. Live Endpoint Smoke Checks:
   - `GET /` -> `200 text/html`
   - `GET /api/health` -> `200 { status: "ok" }`
   - `GET /favicon.png`, `/apple-touch-icon.png`, `/assets/branding/*.png` -> `200 image/png`
   - `GET /api/docs/download-project-bundle` -> `200 application/zip`

---

## 2. Core Regression Suite Matrix

| Regression Area | Trigger Condition | Verification Steps | Expected Result |
|---|---|---|---|
| **Auth & Mobile Header** | Changes to `AuthPage.tsx` or `BrandLogo.tsx` | Verify `320px`, `360px`, `768px`, `1280px` headers in Light & Dark mode | Single logo renders per breakpoint; zero overlap with toggle |
| **Sequential Swipe & Arrow Nav** | Changes to `App.tsx`, `usePageSwipeNavigation.ts`, `PageNavigatorControls.tsx` | Step `1 -> 15`; verify Back button & right-swipe disabled on Page `1` (`overview`) | Forward `1..15` works; reverse wrap `1 -> 15` blocked |
| **Local & Cloud Persistence** | Changes to `storage.ts` or `firestoreSync.ts` | Check off task, reload page, export JSON, import JSON | State persists identically across reload & import |
| **Platform Config & Feature Gates** | Changes to `platformControl.ts` or `App.tsx` | Switch LaunchMode in `/admin-portal` between `free-beta` and `freemium` | Live SSE pushes update immediately; `FeatureGateBanner` updates |
| **QA Workbook Export** | Changes to `qaReportData.ts` or `/api/admin*/qa-workbook/download` | Generate & inspect `.xlsx` output (`9` sheets) | Valid Excel binary with updated execution dates |
