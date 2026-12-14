import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  auth,
  googleProvider,
  workspaceGoogleProvider,
  GoogleAuthProvider,
  signInWithPopup,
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
  displayName: string;
  userEmail: string;
  authBadgeLabel: string;
  googleAccessToken: string | null;
  hasGoogleWorkspaceAccess: boolean;
  signInWithGoogle: () => Promise<void>;
  connectGoogleWorkspace: (forceConsent?: boolean) => Promise<string>;
  disconnectGoogleWorkspace: () => void;
  clearGoogleAccessToken: () => void;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  signInAsGuest: (guestName?: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const LOCAL_GUEST_KEY = 'pathfinder_local_guest_session_v1';

const AuthContext = createContext<AuthContextValue | null>(null);

function formatAuthError(err: unknown): Error {
  const code = (err as { code?: string })?.code || '';
  const msg = err instanceof Error ? err.message : 'Authentication failed.';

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

  const clearGoogleAccessToken = useCallback(() => {
    clearCachedGoogleAccessToken();
    setGoogleAccessTokenState(null);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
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
      throw formatAuthError(err);
    }
  }, []);

  const connectGoogleWorkspace = useCallback(async (forceConsent = false): Promise<string> => {
    try {
      workspaceGoogleProvider.setCustomParameters({
        prompt: forceConsent ? 'consent select_account' : 'select_account',
      });
      const result = await signInWithPopup(auth, workspaceGoogleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken || null;
      if (!token) {
        throw new Error(
          'Google sign-in completed, but no Workspace access token was returned. Please grant Gmail and Google Sheets permissions and try again.'
        );
      }
      setCachedGoogleAccessToken(token);
      setGoogleAccessTokenState(token);
      return token;
    } catch (err) {
      throw formatAuthError(err);
    }
  }, []);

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
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/operation-not-allowed' || code === 'auth/admin-restricted-operation') {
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
  const displayName =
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
        displayName,
        userEmail,
        authBadgeLabel,
        googleAccessToken,
        hasGoogleWorkspaceAccess: Boolean(googleAccessToken),
        signInWithGoogle,
        connectGoogleWorkspace,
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
