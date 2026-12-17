# PathFinder Studio Firestore Security Specification

## 1. Data Invariants
1. **Strict Ownership Isolation**: Every document under `/users/{userId}` and its subcollections (`workspaces`, `projects`, `courses`, `integrations`, `notes`) is exclusively readable and writable by the authenticated user where `request.auth.uid == userId`.
2. **PII Isolation**: User email addresses reside strictly inside `/users/{userId}` and are never publicly readable or listable by any other signed-in user. Organization membership lists only expose bounded `uid`/`displayName`/`role` within the authenticated tenant boundary.
3. **Immutable Ownership & Timestamps**: `uid`, `ownerId`, `id`, `orgId`, `actorId`, and `createdAt` are immutable after document creation. `createdAt` and `updatedAt` must strictly equal `request.time`.
4. **Parent Existence (Master Gate) & Tenant RBAC**: Subcollection writes under `/users/{userId}` verify parent `/users/{userId}` exists. Multi-tenant subcollection reads/writes under `/organizations/{orgId}` (`integrations`, `notes`, `auditLogs`) verify `/organizations/{orgId}` exists and check `/organizations/{orgId}/members/{request.auth.uid}` role (`owner | admin | member | guest`). Organization `guest` members are read-only; only `owner`/`admin` can manage members, org settings, or read `auditLogs`.
5. **Immutable Audit Logs**: `/organizations/{orgId}/auditLogs/{logId}` allows append-only creation by org editors (`actorId == request.auth.uid`) and forbids all client-side updates or deletes.
6. **Bounded Inputs & Strict Keys**: Every ID matches `^[a-zA-Z0-9_\-]+$` (max 128 chars), every string has an explicit `.size()` cap matching `firebase-blueprint.json`, arrays are size-bounded, and shadow/ghost fields are blocked via `hasAll` + `hasOnly` (create) and `affectedKeys().hasOnly` (update).

## 2. The "Dirty Dozen" + Multi-Tenant Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Read**: Anonymous (unauthenticated) `get` on `/users/u1/workspaces/ws1`.
2. **Cross-Tenant PII Read**: Authenticated `u2` reading `/users/u1` (contains `email`).
3. **Cross-Tenant Subcollection List**: Authenticated `u2` listing `/users/u1/workspaces` or `/users/u1/integrations`.
4. **Identity Spoofing on Create**: `u1` creating `/users/u1/workspaces/ws1` with `ownerId: "u2"`.
5. **Shadow / Ghost Field Injection**: `u1` creating `/users/u1` with extra field `isAdmin: true`.
6. **Shadow Update Injection**: `u1` updating `/users/u1/projects/p1` adding `verifiedBadge: true`.
7. **ID Poisoning**: `u1` creating `/users/u1/projects/invalid$id..with/chars` or 200-char ID.
8. **Timestamp Forgery**: `u1` creating `/users/u1/workspaces/ws1` with client-supplied `createdAt` instead of `serverTimestamp()`.
9. **Immutable Field Mutation**: `u1` updating `createdAt` or `ownerId` on an existing project.
10. **Oversized String DoW**: `u1` writing a 500-char `title` into `/users/u1/projects/p1` (max 160).
11. **Invalid Enum Injection**: `u1` setting `status: "hacked"` or `buildMode: "exploit"` on `/users/u1/projects/p1`.
12. **Unbounded Array / Type Poisoning**: `u1` writing 150 elements or non-string first element into `completedLessonIds` on `/users/u1/courses/c1`.
13. **Cross-Organization Read**: Non-member `u3` reading `/organizations/org1/notes/n1` or listing `/organizations/org1/integrations`.
14. **Guest Role Privilege Escalation**: Org member with `role: "guest"` attempting to create or edit `/organizations/org1/notes/n2`.
15. **Immutable Audit Log Tampering**: Org `owner` attempting to `update` or `delete` `/organizations/org1/auditLogs/log1`.

