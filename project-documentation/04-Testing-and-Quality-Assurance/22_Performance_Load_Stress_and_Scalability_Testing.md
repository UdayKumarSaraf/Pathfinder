# 22 — Performance, Load, Stress & Scalability Testing

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-022` |
| **Test Type** | Performance, Load & Stress Testing |

---

## 1. Frontend Performance & Bundle Splitting Metrics
- **Lazy Code Splitting**: 15 feature pages + 2 admin bundles lazy-loaded via `React.lazy()` + `Suspense`.
- **Vendor Chunks (`vite.config.ts`)**: `react-vendor`, `firebase-auth-vendor`, `firebase-firestore-vendor`, `icons-vendor` cached long-term via content hashes.
- **Asset Delivery**: All branding PNGs pre-sized (`pf-icon` `512×512`, `favicon` `64×64`), `loading="eager"`, `decoding="sync"` for zero CLS on initial header paint.
- **PWA Offline Speed**: Static shell assets served instantaneously from Workbox precache (`skipWaiting: true`).

---

## 2. Backend Latency, Stress & Fault-Injection Results

| Test ID | Benchmark / Stress Scenario | Observed Behavior / Target | Status |
|---|---|---|---|
| **TC-PERF-01** | Baseline Health & Static Asset Throughput | `GET /api/health` (`<40ms` cold, `<5ms` warm), branding PNGs HTTP `200` | **PASSED** |
| **TC-PERF-02** | Burst Load (`>25` back-to-back Gemini requests within 60s) | Upstream `429 RESOURCE_EXHAUSTED` cleanly caught by `getErrorStatusCode()`; returns JSON HTTP `429` without Node crash or memory spike | **PASSED** |
| **TC-PERF-03** | Upstream `503 UNAVAILABLE` Model Failover | `primaryModelCooldownUntil` activates automatically and fails over to `gemini-3.5-flash-lite` + Interactions API | **PASSED** |
| **TC-PERF-04** | Request Hanging / Slow Upstream (`withTimeout`) | Bounded execution terminates cleanly with HTTP `504` before platform request timeout | **PASSED** |
| **TC-PERF-05** | Telemetry Ring-Buffer Cap Under Continuous Traffic | Fixed `200`-entry memory cap prevents unbounded heap growth across prolonged uptime | **PASSED** |
