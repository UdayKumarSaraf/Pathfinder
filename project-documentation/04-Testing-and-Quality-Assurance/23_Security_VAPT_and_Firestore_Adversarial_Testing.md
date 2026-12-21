# 23 — Security, VAPT & Firestore Adversarial Testing

| Metadata | Value |
|---|---|
| **Document ID** | `PF-QA-023` |
| **Test Type** | Security / Penetration / Rules Testing |
| **Last Verified** | `2026-12-20` UTC (`20/20` Admin/Portal `403` locks, `7/7` Docs/Traversal, `7/7` Auth/IP-isolated Lockout, `firestore.rules` ESLint clean, `/api/support/escalate` empty-guard fixed) |
| **Artifacts** | `security_spec.md`, `firestore.rules`, `firestore.rules.test.ts`, `server/ownerAuth.ts`, `server/projectDocs.ts`, `src/utils/authSecurity.ts` |

---

## 1. API & Application Vulnerability Assessment (OWASP Top 10)

| Attack Vector | Test Scenario | Verified Defense (`2026-12-18`) | Status |
|---|---|---|---|
| **Broken Access Control (A01)** | Unauthenticated, non-owner, or forged caller invokes `/api/admin/*` or `/api/admin-portal/*` (overview, logs, auth probes, logout, QA workbook download) | `requireOwnerFirebaseAuth` verifies Firebase `emailVerified` + exact owner email and blocks all unauthorized callers with HTTP `403` before route logic executes (`3–285ms`) | **PASSED** |
| **Sign-Up Abuse & Weak Passwords (A07)** | Submit disposable email (`mailinator.com`), short TLD, invalid name, or weak password on `/signup` | `/api/auth/precheck` rejects disposable domains, short TLDs & invalid names (`400`); client enforces `10+` char upper/lower/digit/symbol strength policy | **PASSED** |
| **Brute Force / Credential Stuffing (A07)** | 5 failed sign-in attempts or rapid admin login probes | Client `authSecurity.ts` triggers progressive `60s` cooldown lockout + backend returns HTTP `429 Retry-After` (`20–21ms`) | **PASSED** |
| **Unverified Email Bypass (A07)** | Non-anonymous email session without `email_verified == true` attempts API calls or Firestore sync | `ownerAuth.ts`, `projectDocs.ts`, `workspaceSuite.ts`, `AuthContext.tsx`, and `firestore.rules` strictly require `email_verified == true` | **PASSED** |
| **Paid Feature Bypass & Path Traversal (A01)** | Free/unauthenticated user calls `/api/docs/manifest`, `/api/docs/download-project-bundle`, or `/api/docs/file?path=../../.env` | Entitlement gate returns `HTTP 403 PAID_PLAN_REQUIRED`; Paid tier capped at `<=2` ZIP downloads; Owner unlimited; path jail blocks traversal (`403`, `4–5ms`) | **PASSED** |
| **Cryptographic Failures (A02)** | Inspect client bundle (`dist/assets/*.js`) for `GEMINI_API_KEY` or `ADMIN_PASSCODE` | Zero server secrets found in Vite bundle; passcodes hashed with per-salt `scrypt` & compared via `timingSafeEqual` | **PASSED** |
| **Client-Side Token Theft (XSS)** | Inspect `localStorage` and `sessionStorage` after Admin login | Zero admin tokens persisted to browser storage (strictly React memory) | **PASSED** |
| **Malicious Telemetry / Payload DoS** | Oversized strings, invalid telemetry `type`, or empty AI request bodies | Strict allowlist rejects invalid telemetry (`400`) & 5/5 core AI routes reject empty payloads (`400`) | **PASSED** |

---

## 2. Firestore Adversarial Rules Suite ("Dirty Dozen + Email Verification + B2B Multi-Tenant")

All **15 adversarial payloads** plus **unverified email rejection** in `security_spec.md` and `firestore.rules` return `PERMISSION_DENIED`:
- Unauthenticated or `email_verified == false` workspace reads/writes (except explicit anonymous guest UIDs)
- Cross-tenant PII (`/users/{other}`) & subcollection listing
- Identity spoofing (`ownerId != request.auth.uid`)
- Ghost/shadow field injection (`isAdmin: true`, `verifiedBadge: true`, `subscriptionTier` privilege escalation)
- Malicious document IDs (`invalid$id..`) & oversized `title` (`>160` chars)
- Client timestamp forgery & immutable field (`createdAt`/`ownerId`) tampering
- Cross-org reads, org `guest` write escalation, and `auditLogs` tampering even by org `owner`.
