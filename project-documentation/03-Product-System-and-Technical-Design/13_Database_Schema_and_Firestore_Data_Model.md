# 13 — Database Schema & Firestore Data Model

| Metadata | Value |
|---|---|
| **Document ID** | `PF-DES-013` |
| **Phase** | Product, System & Technical Design |
| **Source of Truth** | `firebase-blueprint.json`, `firestore.rules`, `src/store/storage.ts`, `server/platformControl.ts` |

---

## 1. Firestore Multi-Tenant Schema (`firebase-blueprint.json`)

### 1.1 Personal User Hierarchy (`/users/{userId}`)
| Collection Path | Entity | Required Fields | Constraints |
|---|---|---|---|
| `/users/{userId}` | `UserAccount` | `uid`, `displayName`, `authProvider`, `createdAt`, `updatedAt` | `authProvider` in `['google','password','anonymous']`; `email` `<=254`; PII strictly isolated to owner |
| `/users/{userId}/workspaces/{workspaceId}` | `WorkspaceDocument` | `id`, `ownerId`, `name`, `domain`, `profileData`, `createdAt`, `updatedAt` | `domain` in `['career','product','skill','custom']`; `profileData` native map |
| `/users/{userId}/projects/{projectId}` | `UserProject` | `id`, `ownerId`, `title`, `category`, `buildMode`, `status`, `addedToPortfolio`, `projectData`, `createdAt`, `updatedAt` | `buildMode` in `['ai-assisted','self-coded']`; `status` in `['idea','in-progress','ready','deployed']` |
| `/users/{userId}/courses/{courseId}` | `CourseProgress` | `id`, `ownerId`, `title`, `category`, `completedLessonIds`, `courseData`, `createdAt`, `updatedAt` | `completedLessonIds` `<=100` strings |
| `/users/{userId}/integrations/{integrationId}` | `WorkspaceIntegrationResource` | `id`, `ownerId`, `provider`, `kind`, `title`, `createdBy`, `createdAt`, `updatedAt` | Non-anonymous writes only; `provider` in 8 Workspace tools |
| `/users/{userId}/notes/{noteId}` | `WorkspaceNote` | `id`, `ownerId`, `title`, `body`, `syncedToKeep`, `pinned`, `createdBy`, `createdAt`, `updatedAt` | `body <=5000`; `extractedDueDates <=30` |

### 1.2 Multi-Tenant B2B Organizations (`/organizations/{orgId}`)
| Collection Path | Entity | Access Governance |
|---|---|---|
| `/organizations/{orgId}` | `Organization` | `memberIds <=50`, `seatLimit 1..10000`, `b2bTier` in `['team','enterprise']` |
| `/organizations/{orgId}/members/{memberId}` | `OrganizationMember` | Master RBAC gate (`role` in `['owner','admin','member','guest']`) |
| `/organizations/{orgId}/integrations/{integrationId}` | `WorkspaceIntegrationResource` | Editors (`owner`, `admin`, `member`) write; `guest` read-only |
| `/organizations/{orgId}/notes/{noteId}` | `WorkspaceNote` | Shared team notes & Keep sync cache |
| `/organizations/{orgId}/auditLogs/{logId}` | `OrganizationAuditLog` | **Append-only** by editors; `allow update, delete: if false` |

---

## 2. Client Local-First Schema (`localStorage`)
- Key: `pathfinder_studio_state_v1` storing `{ activeProfileId, profiles: WorkspaceProfile[], projects: UserProjectItem[], courseProgress: Record<string, UserCourseProgress> }`.
- Guest Session Key: `pathfinder_local_guest_session_v1`.
- OAuth Token Cache (memory + sessionStorage scoped): `getCachedGoogleAccessToken()`.

---

## 3. Backend Persistent Store (`data/platform-config.json`)
- Managed by `server/platformControl.ts` (falling back to `os.tmpdir()/pathfinder-studio-data` if root FS is read-only):
  - `config: PlatformConfig` (`launchMode`, `launchBannerText`, `showPricingInApp`, `features[13]`, `plans[3]`, `supportAgent`)
  - `userOverrides: UserPlanOverride[]`
  - `supportTickets: SupportTicket[]` (bounded to `MAX_SUPPORT_TICKETS = 200`)
- Admin Portal accounts persisted safely with per-user `scrypt` salt + hash.
