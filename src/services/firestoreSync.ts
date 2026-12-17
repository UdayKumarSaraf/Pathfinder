import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type { WorkspaceProfile } from '../types';

function sanitizeId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `id_${Date.now()}`;
}

function clip(val: string | undefined | null, maxLen: number): string {
  return String(val ?? '').slice(0, maxLen);
}

/**
 * Recursively removes undefined values so Firestore native Maps never reject writes.
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function getAuthProviderName(user: User): 'google' | 'password' | 'anonymous' {
  if (user.isAnonymous) return 'anonymous';
  const ids = user.providerData.map((p) => p.providerId);
  if (ids.includes('google.com')) return 'google';
  return 'password';
}

export async function ensureUserAccountDoc(
  user: User,
  activeWorkspaceId?: string
): Promise<void> {
  const uid = sanitizeId(user.uid);
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const snap = await getDoc(ref);
    const displayName = clip(
      user.displayName || (user.email ? user.email.split('@')[0] : 'PathFinder User'),
      120
    );
    const authProvider = getAuthProviderName(user);

    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        uid,
        displayName,
        authProvider,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (user.email) {
        payload.email = clip(user.email, 254);
      }
      if (activeWorkspaceId) {
        payload.activeWorkspaceId = sanitizeId(activeWorkspaceId);
      }
      await setDoc(ref, payload);
    } else {
      const updatePayload: Record<string, unknown> = {
        displayName,
        authProvider,
        updatedAt: serverTimestamp(),
      };
      if (user.email) {
        updatePayload.email = clip(user.email, 254);
      }
      if (activeWorkspaceId) {
        updatePayload.activeWorkspaceId = sanitizeId(activeWorkspaceId);
      }
      await updateDoc(ref, updatePayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchUserWorkspaces(
  user: User
): Promise<{ profiles: WorkspaceProfile[]; activeWorkspaceId?: string }> {
  const uid = sanitizeId(user.uid);
  const userPath = `users/${uid}`;
  const wsPath = `users/${uid}/workspaces`;

  try {
    let activeWorkspaceId: string | undefined;
    const userSnap = await getDoc(doc(db, 'users', uid));
    if (userSnap.exists()) {
      const data = userSnap.data();
      if (typeof data.activeWorkspaceId === 'string') {
        activeWorkspaceId = data.activeWorkspaceId;
      }
    }

    const q = query(
      collection(db, 'users', uid, 'workspaces'),
      where('ownerId', '==', uid),
      limit(25)
    );
    const snaps = await getDocs(q);
    const profiles: WorkspaceProfile[] = [];
    snaps.forEach((docSnap) => {
      const data = docSnap.data();
      if (data && data.profileData && typeof data.profileData === 'object') {
        profiles.push(data.profileData as WorkspaceProfile);
      }
    });

    profiles.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    return { profiles, activeWorkspaceId };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `${userPath} -> ${wsPath}`);
  }
}

export async function saveWorkspaceToCloud(
  user: User,
  profile: WorkspaceProfile
): Promise<void> {
  const uid = sanitizeId(user.uid);
  const wsId = sanitizeId(profile.id);
  const path = `users/${uid}/workspaces/${wsId}`;
  const ref = doc(db, 'users', uid, 'workspaces', wsId);

  try {
    await ensureUserAccountDoc(user, wsId);

    const existingSnap = await getDoc(ref);
    const cleanProfileData = stripUndefined({ ...profile, id: wsId });
    const domain =
      profile.domain === 'career' ||
      profile.domain === 'product' ||
      profile.domain === 'skill' ||
      profile.domain === 'custom'
        ? profile.domain
        : 'custom';

    const sharedFields = {
      name: clip(profile.name || 'Workspace', 160),
      domain,
      currentRole: clip(profile.currentRole, 160),
      targetRole: clip(profile.targetRole, 160),
      targetDeadline: clip(profile.targetDeadline, 80),
      refinedProblemStatement: clip(profile.refinedProblemStatement, 2500),
      profileData: cleanProfileData,
      updatedAt: serverTimestamp(),
    };

    if (!existingSnap.exists()) {
      await setDoc(ref, {
        id: wsId,
        ownerId: uid,
        ...sharedFields,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, sharedFields);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteWorkspaceFromCloud(
  user: User,
  workspaceId: string
): Promise<void> {
  const uid = sanitizeId(user.uid);
  const wsId = sanitizeId(workspaceId);
  const path = `users/${uid}/workspaces/${wsId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'workspaces', wsId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ============================================================================
// MULTI-TENANT B2B ORGANIZATIONS, WORKSPACE SUITE RESOURCES, NOTES & AUDIT LOGS
// ============================================================================

export type IntegrationProvider =
  | 'meet'
  | 'docs'
  | 'slides'
  | 'chat'
  | 'keep'
  | 'tasks'
  | 'sheets'
  | 'gmail';

export type IntegrationKind =
  | 'linked-file'
  | 'generated-file'
  | 'template'
  | 'tasklist'
  | 'meet-space'
  | 'chat-webhook'
  | 'chat-space';

export type TenantScope =
  | { kind: 'personal'; uid: string }
  | { kind: 'org'; orgId: string };

export interface WorkspaceIntegrationRecord {
  id: string;
  ownerId: string;
  orgId?: string;
  provider: IntegrationProvider;
  kind: IntegrationKind;
  title: string;
  externalId?: string;
  url?: string;
  isTemplate?: boolean;
  milestoneRef?: string;
  assigneeName?: string;
  metadataCache?: Record<string, unknown>;
  createdBy: string;
  updatedAtIso?: string;
}

export interface WorkspaceNoteRecord {
  id: string;
  ownerId: string;
  orgId?: string;
  title: string;
  body: string;
  folderTag?: string;
  keepNoteName?: string;
  syncedToKeep: boolean;
  pinned: boolean;
  extractedDueDates?: string[];
  createdBy: string;
  createdByName?: string;
  updatedAtIso?: string;
}

export interface OrganizationPolicyFlags {
  allowMemberWebhooks: boolean;
  allowExternalDocExport: boolean;
  requireAuditLogs: boolean;
  restrictChatToOrgSpaces: boolean;
}

export interface OrganizationRecord {
  id: string;
  name: string;
  domain: string;
  ownerId: string;
  b2bTier: 'team' | 'enterprise';
  seatLimit: number;
  memberIds: string[];
  adminPolicyFlags: OrganizationPolicyFlags;
  myRole?: 'owner' | 'admin' | 'member' | 'guest';
}

export interface OrganizationMemberRecord {
  uid: string;
  orgId: string;
  displayName: string;
  role: 'owner' | 'admin' | 'member' | 'guest';
}

export interface OrganizationAuditLogRecord {
  id: string;
  orgId: string;
  actorId: string;
  actorName: string;
  provider: string;
  action: string;
  summary: string;
  createdAtIso?: string;
}

function assertCloudWritableUser(user: User): void {
  if (!user || user.isAnonymous) {
    throw new Error('Guest sessions bypass cloud database writes.');
  }
}

function timestampToIso(ts: unknown): string | undefined {
  if (!ts) return undefined;
  if (typeof (ts as { toDate?: () => Date }).toDate === 'function') {
    return (ts as { toDate: () => Date }).toDate().toISOString();
  }
  return undefined;
}

export async function createOrganization(
  user: User,
  params: { name: string; domain?: string; b2bTier?: 'team' | 'enterprise' }
): Promise<OrganizationRecord> {
  assertCloudWritableUser(user);
  const uid = sanitizeId(user.uid);
  const orgId = sanitizeId(`org_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const orgPath = `organizations/${orgId}`;
  const memberPath = `organizations/${orgId}/members/${uid}`;
  const displayName = clip(
    user.displayName || (user.email ? user.email.split('@')[0] : 'Org Owner'),
    120
  );
  const b2bTier = params.b2bTier === 'enterprise' ? 'enterprise' : 'team';
  const seatLimit = b2bTier === 'enterprise' ? 250 : 25;
  const flags: OrganizationPolicyFlags = {
    allowMemberWebhooks: true,
    allowExternalDocExport: true,
    requireAuditLogs: true,
    restrictChatToOrgSpaces: b2bTier === 'enterprise',
  };

  try {
    await ensureUserAccountDoc(user);
    await setDoc(doc(db, 'organizations', orgId), {
      id: orgId,
      name: clip(params.name.trim() || 'Team Workspace', 160),
      domain: clip(params.domain?.trim() || '', 120),
      ownerId: uid,
      b2bTier,
      seatLimit,
      memberIds: [uid],
      adminPolicyFlags: flags,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, orgPath);
  }

  try {
    await setDoc(doc(db, 'organizations', orgId, 'members', uid), {
      uid,
      orgId,
      displayName,
      role: 'owner',
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, memberPath);
  }

  return {
    id: orgId,
    name: clip(params.name.trim() || 'Team Workspace', 160),
    domain: clip(params.domain?.trim() || '', 120),
    ownerId: uid,
    b2bTier,
    seatLimit,
    memberIds: [uid],
    adminPolicyFlags: flags,
    myRole: 'owner',
  };
}

export async function fetchUserOrganizations(user: User): Promise<OrganizationRecord[]> {
  if (!user || user.isAnonymous) return [];
  const uid = sanitizeId(user.uid);
  const path = 'organizations';
  try {
    const q = query(
      collection(db, 'organizations'),
      where('memberIds', 'array-contains', uid),
      limit(25)
    );
    const snaps = await getDocs(q);
    const orgs: OrganizationRecord[] = [];
    for (const d of snaps.docs) {
      const data = d.data();
      let myRole: OrganizationRecord['myRole'] = data.ownerId === uid ? 'owner' : 'member';
      try {
        const memSnap = await getDoc(doc(db, 'organizations', d.id, 'members', uid));
        if (memSnap.exists()) {
          const r = memSnap.data().role;
          if (r === 'owner' || r === 'admin' || r === 'member' || r === 'guest') {
            myRole = r;
          }
        }
      } catch {
        // Fallback to owner/member inferred above
      }
      orgs.push({
        id: d.id,
        name: String(data.name || 'Organization'),
        domain: String(data.domain || ''),
        ownerId: String(data.ownerId || ''),
        b2bTier: data.b2bTier === 'enterprise' ? 'enterprise' : 'team',
        seatLimit: Number(data.seatLimit || 25),
        memberIds: Array.isArray(data.memberIds) ? data.memberIds.map(String) : [uid],
        adminPolicyFlags: {
          allowMemberWebhooks: Boolean(data.adminPolicyFlags?.allowMemberWebhooks ?? true),
          allowExternalDocExport: Boolean(data.adminPolicyFlags?.allowExternalDocExport ?? true),
          requireAuditLogs: Boolean(data.adminPolicyFlags?.requireAuditLogs ?? true),
          restrictChatToOrgSpaces: Boolean(data.adminPolicyFlags?.restrictChatToOrgSpaces ?? false),
        },
        myRole,
      });
    }
    return orgs;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchOrganizationMembers(orgIdRaw: string): Promise<OrganizationMemberRecord[]> {
  const orgId = sanitizeId(orgIdRaw);
  const path = `organizations/${orgId}/members`;
  try {
    const snaps = await getDocs(query(collection(db, 'organizations', orgId, 'members'), limit(50)));
    return snaps.docs.map((d) => {
      const data = d.data();
      return {
        uid: String(data.uid || d.id),
        orgId: String(data.orgId || orgId),
        displayName: String(data.displayName || 'Member'),
        role:
          data.role === 'owner' ||
          data.role === 'admin' ||
          data.role === 'member' ||
          data.role === 'guest'
            ? data.role
            : 'member',
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function updateOrganizationMemberRole(
  user: User,
  orgIdRaw: string,
  memberUidRaw: string,
  displayName: string,
  role: 'admin' | 'member' | 'guest'
): Promise<void> {
  assertCloudWritableUser(user);
  const orgId = sanitizeId(orgIdRaw);
  const memberUid = sanitizeId(memberUidRaw);
  const path = `organizations/${orgId}/members/${memberUid}`;
  try {
    const ref = doc(db, 'organizations', orgId, 'members', memberUid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: memberUid,
        orgId,
        displayName: clip(displayName || 'Team Member', 120),
        role,
        joinedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      const orgSnap = await getDoc(doc(db, 'organizations', orgId));
      if (orgSnap.exists()) {
        const curIds = Array.isArray(orgSnap.data().memberIds) ? orgSnap.data().memberIds : [];
        if (!curIds.includes(memberUid) && curIds.length < 50) {
          await updateDoc(doc(db, 'organizations', orgId), {
            memberIds: [...curIds, memberUid],
            updatedAt: serverTimestamp(),
          });
        }
      }
    } else {
      await updateDoc(ref, {
        displayName: clip(displayName || snap.data().displayName || 'Team Member', 120),
        role,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateOrganizationPolicies(
  user: User,
  orgIdRaw: string,
  flags: OrganizationPolicyFlags,
  b2bTier?: 'team' | 'enterprise'
): Promise<void> {
  assertCloudWritableUser(user);
  const orgId = sanitizeId(orgIdRaw);
  const path = `organizations/${orgId}`;
  try {
    const patch: Record<string, unknown> = {
      adminPolicyFlags: stripUndefined(flags),
      updatedAt: serverTimestamp(),
    };
    if (b2bTier) {
      patch.b2bTier = b2bTier;
    }
    await updateDoc(doc(db, 'organizations', orgId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listIntegrationResources(
  scope: TenantScope
): Promise<WorkspaceIntegrationRecord[]> {
  const path =
    scope.kind === 'personal'
      ? `users/${sanitizeId(scope.uid)}/integrations`
      : `organizations/${sanitizeId(scope.orgId)}/integrations`;
  try {
    const q =
      scope.kind === 'personal'
        ? query(
            collection(db, 'users', sanitizeId(scope.uid), 'integrations'),
            where('ownerId', '==', sanitizeId(scope.uid)),
            limit(60)
          )
        : query(collection(db, 'organizations', sanitizeId(scope.orgId), 'integrations'), limit(100));
    const snaps = await getDocs(q);
    return snaps.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || ''),
        orgId: data.orgId ? String(data.orgId) : undefined,
        provider: (data.provider as IntegrationProvider) || 'docs',
        kind: (data.kind as IntegrationKind) || 'linked-file',
        title: String(data.title || 'Workspace Item'),
        externalId: data.externalId ? String(data.externalId) : undefined,
        url: data.url ? String(data.url) : undefined,
        isTemplate: Boolean(data.isTemplate),
        milestoneRef: data.milestoneRef ? String(data.milestoneRef) : undefined,
        assigneeName: data.assigneeName ? String(data.assigneeName) : undefined,
        metadataCache:
          data.metadataCache && typeof data.metadataCache === 'object'
            ? (data.metadataCache as Record<string, unknown>)
            : undefined,
        createdBy: String(data.createdBy || ''),
        updatedAtIso: timestampToIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveIntegrationResource(
  user: User,
  scope: TenantScope,
  item: Omit<WorkspaceIntegrationRecord, 'id' | 'ownerId' | 'createdBy' | 'orgId'> & { id?: string }
): Promise<WorkspaceIntegrationRecord> {
  assertCloudWritableUser(user);
  const uid = sanitizeId(user.uid);
  const id = sanitizeId(item.id || `int_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const ownerId = scope.kind === 'personal' ? uid : sanitizeId(scope.orgId);
  const colRef =
    scope.kind === 'personal'
      ? doc(db, 'users', uid, 'integrations', id)
      : doc(db, 'organizations', ownerId, 'integrations', id);
  const path =
    scope.kind === 'personal'
      ? `users/${uid}/integrations/${id}`
      : `organizations/${ownerId}/integrations/${id}`;

  try {
    if (scope.kind === 'personal') {
      await ensureUserAccountDoc(user);
    }
    const snap = await getDoc(colRef);
    const shared: Record<string, unknown> = {
      provider: item.provider,
      kind: item.kind,
      title: clip(item.title || 'Workspace Resource', 200),
      isTemplate: Boolean(item.isTemplate),
      updatedAt: serverTimestamp(),
    };
    if (item.externalId) shared.externalId = clip(item.externalId, 256);
    if (item.url) shared.url = clip(item.url, 1000);
    if (item.milestoneRef) shared.milestoneRef = clip(item.milestoneRef, 160);
    if (item.assigneeName) shared.assigneeName = clip(item.assigneeName, 120);
    if (item.metadataCache) shared.metadataCache = stripUndefined(item.metadataCache);

    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        id,
        ownerId,
        createdBy: uid,
        createdAt: serverTimestamp(),
        ...shared,
      };
      if (scope.kind === 'org') {
        payload.orgId = ownerId;
      }
      await setDoc(colRef, payload);
    } else {
      await updateDoc(colRef, shared);
    }

    return {
      ...item,
      id,
      ownerId,
      ...(scope.kind === 'org' ? { orgId: ownerId } : {}),
      createdBy: uid,
      updatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteIntegrationResource(scope: TenantScope, idRaw: string): Promise<void> {
  const id = sanitizeId(idRaw);
  const path =
    scope.kind === 'personal'
      ? `users/${sanitizeId(scope.uid)}/integrations/${id}`
      : `organizations/${sanitizeId(scope.orgId)}/integrations/${id}`;
  const ref =
    scope.kind === 'personal'
      ? doc(db, 'users', sanitizeId(scope.uid), 'integrations', id)
      : doc(db, 'organizations', sanitizeId(scope.orgId), 'integrations', id);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listWorkspaceNotes(scope: TenantScope): Promise<WorkspaceNoteRecord[]> {
  const path =
    scope.kind === 'personal'
      ? `users/${sanitizeId(scope.uid)}/notes`
      : `organizations/${sanitizeId(scope.orgId)}/notes`;
  try {
    const q =
      scope.kind === 'personal'
        ? query(
            collection(db, 'users', sanitizeId(scope.uid), 'notes'),
            where('ownerId', '==', sanitizeId(scope.uid)),
            limit(60)
          )
        : query(collection(db, 'organizations', sanitizeId(scope.orgId), 'notes'), limit(100));
    const snaps = await getDocs(q);
    const notes = snaps.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        ownerId: String(data.ownerId || ''),
        orgId: data.orgId ? String(data.orgId) : undefined,
        title: String(data.title || 'Untitled Note'),
        body: String(data.body || ''),
        folderTag: data.folderTag ? String(data.folderTag) : undefined,
        keepNoteName: data.keepNoteName ? String(data.keepNoteName) : undefined,
        syncedToKeep: Boolean(data.syncedToKeep),
        pinned: Boolean(data.pinned),
        extractedDueDates: Array.isArray(data.extractedDueDates)
          ? data.extractedDueDates.map(String)
          : undefined,
        createdBy: String(data.createdBy || ''),
        createdByName: data.createdByName ? String(data.createdByName) : undefined,
        updatedAtIso: timestampToIso(data.updatedAt),
      };
    });
    notes.sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''));
    return notes;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveWorkspaceNote(
  user: User,
  scope: TenantScope,
  note: {
    id?: string;
    title: string;
    body: string;
    folderTag?: string;
    keepNoteName?: string;
    syncedToKeep?: boolean;
    pinned?: boolean;
    extractedDueDates?: string[];
  }
): Promise<WorkspaceNoteRecord> {
  assertCloudWritableUser(user);
  const uid = sanitizeId(user.uid);
  const id = sanitizeId(note.id || `note_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const ownerId = scope.kind === 'personal' ? uid : sanitizeId(scope.orgId);
  const colRef =
    scope.kind === 'personal'
      ? doc(db, 'users', uid, 'notes', id)
      : doc(db, 'organizations', ownerId, 'notes', id);
  const path =
    scope.kind === 'personal' ? `users/${uid}/notes/${id}` : `organizations/${ownerId}/notes/${id}`;

  try {
    if (scope.kind === 'personal') {
      await ensureUserAccountDoc(user);
    }
    const snap = await getDoc(colRef);
    const createdByName = clip(user.displayName || user.email?.split('@')[0] || 'User', 120);
    const shared: Record<string, unknown> = {
      title: clip(note.title.trim() || 'Quick Note', 200),
      body: clip(note.body || '', 5000),
      syncedToKeep: Boolean(note.syncedToKeep),
      pinned: Boolean(note.pinned),
      updatedAt: serverTimestamp(),
    };
    if (note.folderTag) shared.folderTag = clip(note.folderTag, 64);
    if (note.keepNoteName) shared.keepNoteName = clip(note.keepNoteName, 200);
    if (note.extractedDueDates) {
      shared.extractedDueDates = note.extractedDueDates.slice(0, 30).map((s) => clip(s, 120));
    }

    if (!snap.exists()) {
      const payload: Record<string, unknown> = {
        id,
        ownerId,
        createdBy: uid,
        createdByName,
        createdAt: serverTimestamp(),
        ...shared,
      };
      if (scope.kind === 'org') {
        payload.orgId = ownerId;
      }
      await setDoc(colRef, payload);
    } else {
      await updateDoc(colRef, shared);
    }

    return {
      id,
      ownerId,
      ...(scope.kind === 'org' ? { orgId: ownerId } : {}),
      title: String(shared.title),
      body: String(shared.body),
      folderTag: note.folderTag,
      keepNoteName: note.keepNoteName,
      syncedToKeep: Boolean(note.syncedToKeep),
      pinned: Boolean(note.pinned),
      extractedDueDates: note.extractedDueDates,
      createdBy: uid,
      createdByName,
      updatedAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function deleteWorkspaceNote(scope: TenantScope, idRaw: string): Promise<void> {
  const id = sanitizeId(idRaw);
  const path =
    scope.kind === 'personal'
      ? `users/${sanitizeId(scope.uid)}/notes/${id}`
      : `organizations/${sanitizeId(scope.orgId)}/notes/${id}`;
  const ref =
    scope.kind === 'personal'
      ? doc(db, 'users', sanitizeId(scope.uid), 'notes', id)
      : doc(db, 'organizations', sanitizeId(scope.orgId), 'notes', id);
  try {
    await deleteDoc(ref);
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function appendOrgAuditLog(
  user: User,
  orgIdRaw: string,
  entry: { provider: string; action: string; summary: string }
): Promise<void> {
  if (!user || user.isAnonymous) return;
  const uid = sanitizeId(user.uid);
  const orgId = sanitizeId(orgIdRaw);
  const id = sanitizeId(`log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `organizations/${orgId}/auditLogs/${id}`;
  try {
    await setDoc(doc(db, 'organizations', orgId, 'auditLogs', id), {
      id,
      orgId,
      actorId: uid,
      actorName: clip(user.displayName || user.email?.split('@')[0] || 'Member', 120),
      provider: clip(entry.provider, 40),
      action: clip(entry.action, 120),
      summary: clip(entry.summary, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function listOrgAuditLogs(orgIdRaw: string): Promise<OrganizationAuditLogRecord[]> {
  const orgId = sanitizeId(orgIdRaw);
  const path = `organizations/${orgId}/auditLogs`;
  try {
    const snaps = await getDocs(
      query(collection(db, 'organizations', orgId, 'auditLogs'), limit(50))
    );
    const logs = snaps.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        orgId: String(data.orgId || orgId),
        actorId: String(data.actorId || ''),
        actorName: String(data.actorName || 'Member'),
        provider: String(data.provider || ''),
        action: String(data.action || ''),
        summary: String(data.summary || ''),
        createdAtIso: timestampToIso(data.createdAt),
      };
    });
    logs.sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
    return logs;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

