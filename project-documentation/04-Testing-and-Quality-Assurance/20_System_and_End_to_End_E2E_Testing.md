# 20 — System & End-to-End (E2E) Testing

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-020` |
| **Test Type** | System & End-to-End (E2E) |
| **Automated Runner** | `scripts/e2e-test.mjs` |

---

## E2E Suite Coverage (`18/18` Automated Checks Passed)

| Test ID | Workflow Covered | Steps & Verification | Observed Outcome | Status |
|---|---|---|---|---|
| **TC-001** | System Health & Uptime | `GET /api/health` | HTTP `200`, `{ status: "ok", uptimeSec > 0 }` (`37ms`) | **PASSED** |
| **TC-002** | 15 Dedicated SPA Routes | `GET` across `/overview`..`/mindset` | `15/15` routes return HTTP `200`, zero forbidden strings (`116ms`) | **PASSED** |
| **TC-003** | Overview Dashboard & Dynamic Brain Dump | Verify Readiness Gauge, Multi-Workspace Rollup, Clear Statement, `#open-risks`/`#reframe-log` | All modules active and state-linked (`21ms`) | **PASSED** |
| **TC-004** | Legacy Roadmap Removal Audit | Verify deprecated endpoint removed & codebase grep count | HTTP `404`; `0` forbidden strings (`8ms`) | **PASSED** |
| **TC-005..008, 018** | Admin Auth Lifecycle | Unauthenticated block (`401`), Setup Lock (`409`), Empty (`400`), Wrong Passcode (`401`), Login (`200`), Logout + Revoke (`401`) | Full auth lifecycle enforced cleanly | **PASSED** |
| **TC-009..010** | Telemetry Ingestion & Guard | Reject bad telemetry (`400`), accept `page_view` / `workspace_snapshot` / `client_error` (`202`) | Telemetry buffers updated cleanly | **PASSED** |
| **TC-011** | AI Validation Guards | Empty/malformed requests to 5 AI endpoints | `5/5` rejected with HTTP `400` (`11ms`) | **PASSED** |
| **TC-012..013** | Live AI Brain Dump Reframing | `career-pivot` (`Strategist`) & `project-breakdown` (`Critic`) | Structured blind spots & scored MVP tasks returned | **PASSED** |
| **TC-014** | Live AI Custom Role Roadmap | Target Role + Existing/Target Skills submission | `6` mind map branches, `4` phases, `13` Must-Know items | **PASSED** |
| **TC-015** | Live AI Node Deep-Dive Guide | Deep study guide request on node | `5` key concepts, code example, `3` Q&As, checklist | **PASSED** |
| **TC-016** | Live AI Regional ATS Matrix | Target Role + India/Global ATS check | `9` core keywords + regional parsing tips | **PASSED** |
| **TC-017** | Live AI Real-Time Scenario Interview | Escalation Turn 1 incident prompt | Multi-axis scoring + Staff Commander escalation prompt | **PASSED** |
