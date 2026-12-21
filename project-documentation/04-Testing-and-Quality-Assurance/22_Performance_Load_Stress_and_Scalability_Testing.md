# 22 — Performance, Load, Stress & Scalability Testing

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-022` |
| **Test Type** | Performance, Load & Stress Testing |
| **Last Verified** | `2026-12-18` |

---

## 1. Frontend Performance & Bundle Splitting Metrics
- **Lazy Code Splitting**: 15 feature pages + 2 admin bundles lazy-loaded via `React.lazy()` + `Suspense`.
- **Vendor Chunks (`vite.config.ts`)**: `react-vendor`, `firebase-auth-vendor`, `firebase-firestore-vendor`, `icons-vendor` cached long-term via content hashes.
- **Asset Delivery**: All 5 branding PNGs pre-sized (`pf-icon` `512×512`, `favicon` `64×64`) serving HTTP `200` in `<15ms`, `loading="eager"`, `decoding="sync"` for zero CLS.
- **PWA Offline Speed**: Static shell assets served instantaneously from Workbox precache (`skipWaiting: true`).

---

## 2. Backend Latency, Token Optimization & Fault-Injection Results (`2026-12-18`)

| Test ID | Benchmark / Stress Scenario | Observed Behavior / Target | Status |
|---|---|---|---|
| **TC-PERF-01** | Baseline Health & Static Asset Throughput | `GET /api/health` (`37–48ms`), 5 branding PNGs HTTP `200` (`13ms`) | **PASSED** |
| **TC-PERF-02** | Latency-Sensitive AI Endpoints & Token Optimization | `/api/ai/custom-role-roadmap`, `/api/ai/ats-keywords`, `/api/ai/mindmap-node-detail`, `/api/ai/reframe-braindump`, and `/api/ai/scenario-interview-step` routed via `gemini-3.5-flash-lite`; server-side Markdown synthesis eliminates duplicate LLM output across tailored resumes (`25.8s`), dynamic resumes (`7.4s`), and Future Skills Advisor (`12.3–34.9s`) | **PASSED** |
| **TC-PERF-03** | Upstream `503` / `504` Failover & Retry Budget | `20s` primary / `65s` `gemini-3.5-flash-lite` fallback / `60s` Interactions API budget rescues transient upstream spikes with zero failed cases across `22/22` E2E & `52/52` Master QA runs | **PASSED** |
| **TC-PERF-04** | Sliding-Window Rate Limiting (`AI` & `Auth Precheck`) | `/api/ai/*` sliding-window limit + `/api/auth/precheck` (25 req / 15 min) & 5-attempt login lockout (`429 Retry-After`) verified without Node crash | **PASSED** |
| **TC-PERF-05** | Telemetry Ring-Buffer Cap Under Continuous Traffic | Fixed `200`-entry memory cap prevents unbounded heap growth across prolonged uptime | **PASSED** |
