/**
 * Security Rules Verification Specification for PathFinder Studio.
 * Validates all 12 adversarial payloads from security_spec.md against firestore.rules.
 */
export interface SecurityTestCase {
  id: string;
  name: string;
  authUid: string | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 'DD-01',
    name: 'Unauthenticated read of workspace',
    authUid: null,
    operation: 'get',
    path: '/users/u1/workspaces/ws1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    name: 'Cross-tenant PII read of user document',
    authUid: 'u2',
    operation: 'get',
    path: '/users/u1',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    name: 'Cross-tenant subcollection list',
    authUid: 'u2',
    operation: 'list',
    path: '/users/u1/workspaces',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    name: 'Identity spoofing via mismatched ownerId on create',
    authUid: 'u1',
    operation: 'create',
    path: '/users/u1/workspaces/ws1',
    payload: { id: 'ws1', ownerId: 'u2', name: 'Spoofed', domain: 'career', profileData: {} },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    name: 'Shadow field injection on user create (isAdmin: true)',
    authUid: 'u1',
    operation: 'create',
    path: '/users/u1',
    payload: { uid: 'u1', displayName: 'Alice', authProvider: 'google', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    name: 'Shadow update adding unlisted field to project',
    authUid: 'u1',
    operation: 'update',
    path: '/users/u1/projects/p1',
    payload: { verifiedBadge: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    name: 'ID poisoning with illegal characters',
    authUid: 'u1',
    operation: 'create',
    path: '/users/u1/projects/bad$id',
    payload: { id: 'bad$id', ownerId: 'u1', title: 'X' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    name: 'Timestamp forgery with client-supplied createdAt',
    authUid: 'u1',
    operation: 'create',
    path: '/users/u1/workspaces/ws2',
    payload: { id: 'ws2', ownerId: 'u1', name: 'Forged', domain: 'career', createdAt: '2020-01-01' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    name: 'Immutable ownerId / createdAt mutation on update',
    authUid: 'u1',
    operation: 'update',
    path: '/users/u1/projects/p1',
    payload: { ownerId: 'u2' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    name: 'Oversized title string (>160 chars)',
    authUid: 'u1',
    operation: 'create',
    path: '/users/u1/projects/p2',
    payload: { id: 'p2', ownerId: 'u1', title: 'A'.repeat(250) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    name: 'Invalid enum value on project status',
    authUid: 'u1',
    operation: 'update',
    path: '/users/u1/projects/p1',
    payload: { status: 'hacked' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    name: 'Unbounded completedLessonIds array (>100 items)',
    authUid: 'u1',
    operation: 'update',
    path: '/users/u1/courses/c1',
    payload: { completedLessonIds: Array.from({ length: 120 }, (_, i) => `l_${i}`) },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'MT-13',
    name: 'Cross-organization integration read by non-member',
    authUid: 'u3',
    operation: 'list',
    path: '/organizations/org1/integrations',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'MT-14',
    name: 'Org guest role attempting to create shared note',
    authUid: 'guest_member_uid',
    operation: 'create',
    path: '/organizations/org1/notes/n2',
    payload: { id: 'n2', ownerId: 'guest_member_uid', title: 'Hijack', body: 'X' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'MT-15',
    name: 'Org owner attempting to delete immutable audit log',
    authUid: 'org_owner_uid',
    operation: 'delete',
    path: '/organizations/org1/auditLogs/log1',
    expected: 'PERMISSION_DENIED',
  },
];

