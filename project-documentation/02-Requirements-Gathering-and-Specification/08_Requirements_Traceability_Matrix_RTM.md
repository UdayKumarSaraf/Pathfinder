# 08 — Requirements Traceability Matrix (RTM)

| Metadata | Value |
|---|---|
| **Document ID** | `PF-REQ-008` |
| **Phase** | Requirements Gathering & Specification |

---

## End-to-End Traceability Matrix

| Business Req | Functional Req | User Story | Design / Implementation Artifact | Verification Test Case | Status |
|---|---|---|---|---|---|
| `CAP-01` | `FR-001`, `FR-002` | `US-08` | `src/context/AuthContext.tsx`, `src/components/AuthPage.tsx`, `src/firebase.ts` | `TC-002`, `TC-SEC-01`, `TC-UI-01` | Verified |
| `CAP-02` | `FR-003`, `FR-004`, `FR-005` | `US-01`, `US-08` | `src/store/storage.ts`, `src/services/firestoreSync.ts`, `OverviewDashboardView.tsx` | `TC-003`, `TC-INT-03`, `TC-E2E-02` | Verified |
| `CAP-03` | `FR-006`, `FR-007`, `FR-008` | `US-02` | `BrainDumpView.tsx`, `server.ts` (`/api/ai/reframe-braindump`) | `TC-011`, `TC-012`, `TC-013` | Verified |
| `CAP-03` | `FR-009` | `US-01` | `PriorityMatrixView.tsx`, `src/utils/workspaceHelpers.ts` | `TC-UNIT-02`, `TC-E2E-04` | Verified |
| `CAP-04` | `FR-010`, `FR-011`, `FR-012`, `FR-013` | `US-03`, `US-04` | `MindMapView.tsx`, `MindMapNodeDetailPage.tsx`, `RoadmapView.tsx`, `CustomRoadmapGeneratorModal.tsx` | `TC-004`, `TC-014`, `TC-015` | Verified |
| `CAP-05` | `FR-015`, `FR-016`, `FR-017` | `US-05` | `CoursesHubView.tsx`, `ProjectsStudioView.tsx`, `PortfolioView.tsx`, `WellKeptSecretsView.tsx` | `TC-E2E-06`, `TC-E2E-07`, `TC-UI-04` | Verified |
| `CAP-06` | `FR-018`, `FR-020`, `FR-021` | `US-06` | `CareerProfileStudioView.tsx`, `AtsOutreachView.tsx`, `MockInterviewerView.tsx`, `MindsetStudioView.tsx` | `TC-016`, `TC-017`, `TC-E2E-08` | Verified |
| `CAP-07` | `FR-019` | `US-09` | `GoogleWorkspaceHubView.tsx`, `WorkspaceQuickDrawer.tsx`, `server/workspaceSuite.ts`, `firestore.rules` | `TC-INT-04`, `TC-SEC-13..15` | Verified |
| `CAP-08` | `FR-023`, `FR-024`, `FR-025` | `US-07`, `US-10` | `SeparateAdminApp.tsx`, `SeparateAdminPortal.tsx`, `SupportAgentWidget.tsx`, `server/platformControl.ts` | `TC-005..TC-010`, `TC-018`, `TC-SEC-01..12` | Verified |
| `NFR-006` | `FR-022`, `FR-026` | `US-11` | `AppLayout.tsx`, `PageNavigatorControls.tsx`, `usePageSwipeNavigation.ts`, `BrandLogo.tsx`, `src/index.css` | `TC-UI-01..08`, `TC-REG-01` | Verified |
| `CAP-08` | `FR-027` | `US-12` | `server/projectDocs.ts`, `src/components/ProjectDocsModal.tsx`, `project-documentation/**` | `TC-INT-05`, `TC-E2E-09` | Verified |
