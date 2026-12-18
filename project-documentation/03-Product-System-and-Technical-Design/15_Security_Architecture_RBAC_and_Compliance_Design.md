# 15 — Security Architecture, RBAC & Compliance Design

| Metadata | Value |
|---|---|
| **Document ID** | `PF-DES-015` |
| **Phase** | Product, System & Technical Design |
| **Security Posture** | Zero-Trust Multi-Layer |

---

## 1. Defense-in-Depth Layers

| Layer | Controls Implemented |
|---|---|
| **1. Transport & Secret Isolation** | `GEMINI_API_KEY` & `ADMIN_PASSCODE` stored solely in server `process.env`; zero secrets emitted into Vite client bundle (`VITE_*` contains only public Firebase Web App config). `deploy-github.sh` blocks commits staging `.env*`. |
| **2. Dual-Gate Owner Administration** | Both `/admin` and `/admin-portal` verify (a) live Firebase ID token belongs to verified `sarafudaykumar@gmail.com` via `identitytoolkit.googleapis.com` (`server/ownerAuth.ts`, non-anonymous provider check), AND (b) `scrypt` hashed passcode / portal password using `crypto.timingSafeEqual`. |
| **3. In-Memory Session Token Hygiene** | Admin Bearer tokens use `crypto.randomBytes(32)`, `12h` TTL, never written to `localStorage`/`sessionStorage`/`cookies`, immediately invalidated on logout. |
| **4. Brute-Force & Setup Protection** | Admin login/setup routes apply IP sliding-window rate limits (`12` attempts / `15m` -> `429`), and `/api/admin/auth/setup` atomically locks with `409 Conflict` once configured or claimed. |
| **5. Firestore Security Rules (`firestore.rules`)** | Global default-deny; `request.auth.uid == userId`; server-time `request.time` timestamp equality; `isValidId()` regex; `hasOnly`/`affectedKeys().hasOnly` preventing ghost fields (`isAdmin`); immutable `uid`/`ownerId`/`createdAt`; anonymous blocked from Google integrations/notes writes. |
| **6. Multi-Tenant Org RBAC** | `/organizations/{orgId}/members/{uid}` enforces `owner | admin | member | guest`. Guests are strictly read-only; admins manage settings/members and read `auditLogs`; `auditLogs` are strictly append-only (`allow update, delete: if false`). |
| **7. Input & Telemetry Sanitization** | Telemetry schema allowlists (`page_view`, `client_error`, `workspace_snapshot`, `feature_action`), string truncation, and bounded `200`-item ring buffers prevent log flooding and Memory DoW. |

---

## 2. Adversarial Threat Mitigation ("Dirty Dozen + Multi-Tenant")

Verified across `security_spec.md` & `firestore.rules.test.ts`:
1. Unauthenticated reads -> `PERMISSION_DENIED`
2. Cross-tenant PII read (`/users/u1` by `u2`) -> `PERMISSION_DENIED`
3. Cross-tenant subcollection list -> `PERMISSION_DENIED`
4. Identity spoofing (`ownerId: "u2"`) -> `PERMISSION_DENIED`
5. Ghost field create injection (`isAdmin: true`) -> `PERMISSION_DENIED`
6. Ghost field update injection (`verifiedBadge: true`) -> `PERMISSION_DENIED`
7. Path/ID poisoning (`invalid$id..`) -> `PERMISSION_DENIED`
8. Timestamp forgery -> `PERMISSION_DENIED`
9. Immutable field mutation -> `PERMISSION_DENIED`
10. Oversized string DoW (`>160` title) -> `PERMISSION_DENIED`
11. Invalid enum poisoning (`status: "hacked"`) -> `PERMISSION_DENIED`
12. Unbounded array/type poisoning (`>100` items) -> `PERMISSION_DENIED`
13. Cross-organization read -> `PERMISSION_DENIED`
14. Org Guest privilege escalation -> `PERMISSION_DENIED`
15. Immutable audit log tampering (`update`/`delete` even by Owner) -> `PERMISSION_DENIED`
