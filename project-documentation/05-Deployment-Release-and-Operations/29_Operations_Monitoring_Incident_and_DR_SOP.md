# 29 — Production Operations, Monitoring, Incident & DR SOP

| Metadata | Value |
|---|---|
| **Document ID** | `PF-OPS-029` |
| **Phase** | Deployment, Release & Operations |

---

## 1. Live Observability Architecture
- **Health Probe**: `GET /api/health` & `GET /healthz` for container orchestrator uptime checks.
- **System Telemetry Console (`/admin`)**: Real-time Node heap/RSS memory, OS uptime, env secret booleans, API request logs, P50/P95 latencies per route, client error stack ingestion (`client_error`), and route traffic counts.
- **Platform Control Console (`/admin-portal`)**: Live connected SSE client count, active admin sessions, escalated support tickets, and instant launch mode kill-switches.

---

## 2. Incident Response & Runbook

| Incident Type | Detection Signal | Immediate Mitigation Action |
|---|---|---|
| **Gemini Upstream `503` / Latency Spike** | Elevated `503` in `/admin` API table | Automatic cooldown switches traffic to `gemini-3.5-flash-lite`; notify via launch banner in `/admin-portal` if prolonged. |
| **Gemini Quota Exhaustion (`429`)** | Users report quota alerts; `429` telemetry spike | Temporarily tighten Free tier quotas (`dailyAiReframes`) in `/admin-portal` -> `Pricing & Quotas` via live SSE without restart. |
| **Unauthorized Domain Google OAuth Error** | Support alerts `auth/unauthorized-domain` | Add live deployment domain to Firebase Console -> Authentication -> Authorized Domains. |
| **Broken Module Regression** | Client errors reported on specific route | Disable impacted module instantly in `/admin-portal` -> `Features` toggle (live SSE update) while hotfix deploys. |

---

## 3. Backup & Disaster Recovery (DR)
- **User Workspaces**: Stored redundantly across browser `localStorage`, downloadable JSON/Markdown snapshots (`OverviewDashboardView`), and Cloud Firestore multi-region replication.
- **Platform Config**: Export/backup `data/platform-config.json`; defaults regenerate safely on fresh cold boot via `createDefaultPlatformConfig()`.
- **Rollback SLA**: Git revert + Render previous build redeploy restores service within `< 3 minutes`.
