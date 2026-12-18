# 23 — Security, VAPT & Firestore Adversarial Testing

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-023` |
| **Test Type** | Security / Penetration / Rules Testing |
| **Artifacts** | `security_spec.md`, `firestore.rules.test.ts`, `server/ownerAuth.ts` |

---

## 1. API & Application Vulnerability Assessment (OWASP Top 10)

| Attack Vector | Test Scenario | Verified Defense | Status |
|---|---|---|---|
| **Broken Access Control (A01)** | Non-owner Firebase user or unauthenticated caller invokes `/api/admin/*` or `/api/admin-portal/*` | `requireOwnerFirebaseAuth` returns HTTP `403`; Bearer guard returns `401` | **PASSED** |
| **Cryptographic Failures (A02)** | Inspect client bundle (`dist/assets/*.js`) for `GEMINI_API_KEY` or `ADMIN_PASSCODE` | Zero server secrets found in Vite bundle; passcodes hashed with per-salt `scrypt` | **PASSED** |
| **Brute Force / Credential Stuffing (A07)** | Rapid invalid logins to `/api/admin/auth/login` or `/api/admin-portal/auth/login` | IP sliding window returns HTTP `429` after `12` attempts / `15m`; `timingSafeEqual` enforced | **PASSED** |
| **Privilege Escalation / Setup Hijack** | Attacker calls `POST /api/admin/auth/setup` when `ADMIN_PASSCODE` is set or claimed | Returns HTTP `409 Conflict` immediately | **PASSED** |
| **Path Traversal (A01)** | Request `GET /api/docs/file?path=../../.env` | Normalized path jail rejects outside root with HTTP `400/403` | **PASSED** |
| **Client-Side Token Theft (XSS)** | Inspect `localStorage` and `sessionStorage` after Admin login | Zero admin tokens persisted to browser storage (strictly React memory) | **PASSED** |
| **Malicious Telemetry / DoW** | Oversized strings or unknown `type` sent to `/api/telemetry/event` | Strict allowlist rejects invalid types (`400`) and truncates strings safely | **PASSED** |

---

## 2. Firestore Adversarial Rules Suite ("Dirty Dozen + B2B Multi-Tenant")

All **15 adversarial payloads** defined in `security_spec.md` and `firestore.rules.test.ts` return `PERMISSION_DENIED`:
- Unauthenticated workspace reads
- Cross-tenant PII (`/users/{other}`) & subcollection listing
- Identity spoofing (`ownerId != request.auth.uid`)
- Ghost/shadow field injection on create (`isAdmin: true`) and update (`verifiedBadge: true`)
- Malicious document IDs (`invalid$id..`) & oversized `title` (`>160` chars)
- Client timestamp forgery & immutable field (`createdAt`/`ownerId`) tampering
- Invalid enum poisoning (`status: "hacked"`) & unbounded array injection
- Cross-org reads, org `guest` write escalation, and `auditLogs` tampering even by org `owner`.
