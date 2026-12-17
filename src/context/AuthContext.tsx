import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  auth,
  googleProvider,
  buildWorkspaceProvider,
  WorkspaceToolScopeKey,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInAnonymously,
  updateProfile,
  sendPasswordResetEmail,
  signOut,
  FIREBASE_PROJECT_ID,
  getCachedGoogleAccessToken,
  setCachedGoogleAccessToken,
  clearCachedGoogleAccessToken,
} from '../firebase';

export const APP_OWNER_EMAIL = 'sarafudaykumar@gmail.com';

export interface LocalGuestSession {
  uid: string;
  displayName: string;
  email: string;
  isLocalGuest: true;
}

interface AuthContextValue {
  user: User | null;
  localGuest: LocalGuestSession | null;
  authReady: boolean;
  isAuthenticated: boolean;
  isAppOwner: boolean;
  displayName: string;
  userEmail: string;
  authBadgeLabel: string;
  googleAccessToken: string | null;
  hasGoogleWorkspaceAccess: boolean;
  grantedWorkspaceTools: WorkspaceToolScopeKey[];
  signInWithGoogle: () => Promise<void>;
  connectGoogleWorkspace: (forceConsent?: boolean) => Promise<string>;
  connectWorkspaceTool: (toolKey: WorkspaceToolScopeKey, forceConsent?: boolean) => Promise<string>;
  disconnectGoogleWorkspace: () => void;
  clearGoogleAccessToken: () => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  signInAsGuest: (guestName?: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const LOCAL_GUEST_KEY = 'pathfinder_local_guest_session_v1';
const PENDING_WORKSPACE_REDIRECT_KEY = 'pathfinder_pending_ws_redirect_v1';

const AuthContext = createContext<AuthContextValue | null>(null);

function isStandaloneMobileBrowser(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  let isTopLevel = true;
  try {
    isTopLevel = window.self === window.top;
  } catch {
    isTopLevel = false;
  }
  if (!isTopLevel) return false;
  return /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent);
}

function formatAuthError(err: unknown): Error {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : 'Authentication failed.';

  if (code === 'auth/unauthorized-domain') {
    const host =
      typeof window !== 'undefined' && window.location.hostname
        ? window.location.hostname
        : 'this domain';
    return new Error(
      `Google sign-in is blocked on "${host}" because it is not listed in Firebase Authorized Domains (project "${FIREBASE_PROJECT_ID}"). Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains, or continue instantly with Guest Access or Email & Password.`
    );
  }
  if (code === 'auth/operation-not-allowed') {
    return new Error(
      `This sign-in provider is not yet enabled in Firebase Console. Enable it under Authentication > Sign-in method for project "${FIREBASE_PROJECT_ID}", or use Continue with Google / Guest Access.`
    );
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new Error('Sign-in popup was closed before completing. Please try again.');
  }
  if (code === 'auth/popup-blocked') {
    return new Error('Popup was blocked by your browser. Please allow popups for this site and try again.');
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return new Error('Invalid email or password. Please check your credentials and try again.');
  }
  if (code === 'auth/email-already-in-use') {
    return new Error('An account with this email already exists. Try signing in instead.');
  }
  if (code === 'auth/weak-password') {
    return new Error('Password should be at least 6 characters long.');
  }
  if (code === 'auth/invalid-email') {
    return new Error('Please enter a valid email address.');
  }
  if (code === 'auth/network-request-failed') {
    return new Error('Network error while connecting to Firebase Auth. Check your connection.');
  }
  return new Error(msg);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [googleAccessToken, setGoogleAccessTokenState] = useState<string | null>(() =>
    getCachedGoogleAccessToken()
  );
  const [localGuest, setLocalGuest] = useState<LocalGuestSession | null>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_GUEST_KEY);
      return raw ? (JSON.parse(raw) as LocalGuestSession) : null;
    } catch {
      return null;
    }
  });
  const [authReady, setAuthReady] = useState(false);
  const [displayNameOverride, setDisplayNameOverride] = useState<string | null>(null);
  const [grantedWorkspaceTools, setGrantedWorkspaceTools] = useState<WorkspaceToolScopeKey[]>([]);

  const clearGoogleAccessToken = useCallback(() => {
    clearCachedGoogleAccessToken();
    setGoogleAccessTokenState(null);
    setGrantedWorkspaceTools([]);
  }, []);

  useEffect(() => {
    // Recover any top-level mobile browser redirect sign-in result cleanly
    getRedirectResult(auth)
      .then((result) => {
        if (!result) return;
        let wasWorkspaceRedirect = false;
        try {
          wasWorkspaceRedirect = sessionStorage.getItem(PENDING_WORKSPACE_REDIRECT_KEY) === '1';
          sessionStorage.removeItem(PENDING_WORKSPACE_REDIRECT_KEY);
        } catch {
          // ignore
        }
        if (wasWorkspaceRedirect) {
          const credential = GoogleAuthProvider.credentialFromResult(result);
          const token = credential?.accessToken || null;
          if (token) {
            setCachedGoogleAccessToken(token);
            setGoogleAccessTokenState(token);
          }
        }
      })
      .catch(() => {
        try {
          sessionStorage.removeItem(PENDING_WORKSPACE_REDIRECT_KEY);
        } catch {
          // ignore
        }
      });

    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setDisplayNameOverride(null);
      if (firebaseUser) {
        setLocalGuest(null);
        try {
          localStorage.removeItem(LOCAL_GUEST_KEY);
        } catch {
          // ignore
        }
      } else {
        // Always clear in-memory Google OAuth access token when user signs out
        clearCachedGoogleAccessToken();
        setGoogleAccessTokenState(null);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      // Do not store basic login accessToken as a Workspace token — Workspace APIs require explicit Gmail/Sheets scopes via connectGoogleWorkspace().
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (
        isStandaloneMobileBrowser() &&
        (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment')
      ) {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      throw formatAuthError(err);
    }
  }, []);

  const connectWorkspaceTool = useCallback(
    async (toolKey: WorkspaceToolScopeKey = 'all', forceConsent = false): Promise<string> => {
      const provider = buildWorkspaceProvider(toolKey, forceConsent);
      try {
        const result = await signInWithPopup(auth, provider);
        const credential = GoogleAuthProvider.credentialFromResult(result);
        const token = credential?.accessToken || null;
        if (!token) {
          throw new Error(
            'Google sign-in completed, but no Workspace access token was returned. Please approve the requested permissions and try again.'
          );
        }
        setCachedGoogleAccessToken(token);
        setGoogleAccessTokenState(token);
        setGrantedWorkspaceTools((prev) =>
          toolKey === 'all'
            ? ['all', 'gmail', 'sheets', 'tasks', 'docs', 'slides', 'meet', 'chat']
            : Array.from(new Set([...prev, toolKey]))
        );
        return token;
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        if (
          isStandaloneMobileBrowser() &&
          (code === 'auth/popup-blocked' ||
            code === 'auth/operation-not-supported-in-this-environment')
        ) {
          try {
            sessionStorage.setItem(PENDING_WORKSPACE_REDIRECT_KEY, '1');
          } catch {
            // ignore
          }
          await signInWithRedirect(auth, provider);
          return '';
        }
        throw formatAuthError(err);
      }
    },
    []
  );

  const connectGoogleWorkspace = useCallback(
    async (forceConsent = false): Promise<string> => {
      return connectWorkspaceTool('all', forceConsent);
    },
    [connectWorkspaceTool]
  );

  const disconnectGoogleWorkspace = useCallback(() => {
    clearGoogleAccessToken();
  }, [clearGoogleAccessToken]);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      throw formatAuthError(err);
    }
  }, []);

  const signUpWithEmail = useCallback(async (name: string, email: string, password: string) => {
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (name.trim()) {
        await updateProfile(cred.user, { displayName: name.trim() });
        setDisplayNameOverride(name.trim());
      }
    } catch (err) {
      throw formatAuthError(err);
    }
  }, []);

  const signInAsGuest = useCallback(async (guestName?: string) => {
    try {
      const cred = await signInAnonymously(auth);
      if (guestName?.trim()) {
        await updateProfile(cred.user, { displayName: guestName.trim() });
        setDisplayNameOverride(guestName.trim());
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/operation-not-allowed' ||
        code === 'auth/admin-restricted-operation' ||
        code === 'auth/unauthorized-domain' ||
        code === 'auth/network-request-failed' ||
        code === 'auth/internal-error'
      ) {
        const guest: LocalGuestSession = {
          uid: `local_guest_${Date.now()}`,
          displayName: guestName?.trim() || 'Guest Builder',
          email: '',
          isLocalGuest: true,
        };
        setLocalGuest(guest);
        try {
          localStorage.setItem(LOCAL_GUEST_KEY, JSON.stringify(guest));
        } catch {
          // ignore
        }
        return;
      }
      throw formatAuthError(err);
    }
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
    } catch (err) {
      throw formatAuthError(err);
    }
  }, []);

  const logout = useCallback(async () => {
    clearGoogleAccessToken();
    setLocalGuest(null);
    setDisplayNameOverride(null);
    try {
      localStorage.removeItem(LOCAL_GUEST_KEY);
    } catch {
      // ignore
    }
    if (auth.currentUser) {
      await signOut(auth);
    }
  }, [clearGoogleAccessToken]);

  const isAuthenticated = Boolean(user || localGuest);
  const isAppOwner = Boolean(
    user &&
      !user.isAnonymous &&
      user.email &&
      user.email.trim().toLowerCase() === APP_OWNER_EMAIL
  );
  const displayName =
    displayNameOverride ||
    user?.displayName ||
    (user?.email ? user.email.split('@')[0] : '') ||
    (user?.isAnonymous ? 'Cloud Guest' : '') ||
    localGuest?.displayName ||
    'Guest';
  const userEmail = user?.email || '';
  const authBadgeLabel = user
    ? user.isAnonymous
      ? 'Cloud Guest'
      : 'Cloud Synced'
    : localGuest
      ? 'Local Guest'
      : 'Not Signed In';

  return (
    <AuthContext.Provider
      value={{
        user,
        localGuest,
        authReady,
        isAuthenticated,
        isAppOwner,
        displayName,
        userEmail,
        authBadgeLabel,
        googleAccessToken,
        hasGoogleWorkspaceAccess: Boolean(googleAccessToken),
        grantedWorkspaceTools,
        signInWithGoogle,
        connectGoogleWorkspace,
        connectWorkspaceTool,
        disconnectGoogleWorkspace,
        clearGoogleAccessToken,
        signInWithEmail,
        signUpWithEmail,
        signInAsGuest,
        resetPassword,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
