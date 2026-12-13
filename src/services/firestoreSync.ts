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
