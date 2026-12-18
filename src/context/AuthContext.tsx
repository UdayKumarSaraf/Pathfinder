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
  sendEmailVerification,
  reload,
  sendPasswordResetEmail,
  signOut,
  FIREBASE_PROJECT_ID,
  getCachedGoogleAccessToken,
  setCachedGoogleAccessToken,
  clearCachedGoogleAccessToken,
} from '../firebase';
import {
  clearFailedAuthAttempts,
  evaluatePasswordStrength,
  getAuthLockoutRemainingSeconds,
  recordFailedAuthAttempt,
  validateEmailAddress,
  validateFullName,
} from '../utils/authSecurity';

export const APP_OWNER_EMAIL = 'sarafudaykumar@gmail.com';

export interface LocalGuestSession {
  uid: string;
  displayName: string;
  email: string;
  isLocalGuest: true;
}

export interface SignUpOutcome {
  requiresVerification: true;
  verificationSent: boolean;
  email: string;
}

export interface SignInOutcome {
  requiresVerification: boolean;
  verificationSent?: boolean;
  email: string;
}

interface AuthContextValue {
  user: User | null;
  localGuest: LocalGuestSession | null;
  authReady: boolean;
  isAuthenticated: boolean;
  isEmailVerified: boolean;
  needsEmailVerification: boolean;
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
  signInWithEmail: (email: string, password: string) => Promise<SignInOutcome>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<SignUpOutcome>;
  resendVerificationEmail: () => Promise<void>;
  refreshEmailVerification: () => Promise<boolean>;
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

function checkFirebaseUserEmailVerified(firebaseUser: User | null): boolean {
  if (!firebaseUser || firebaseUser.isAnonymous) return false;
  if (firebaseUser.emailVerified) return true;
  return firebaseUser.providerData.some((p) => p.providerId === 'google.com');
}

async function runServerAuthPrecheck(payload: {
  action: 'signup' | 'login' | 'reset';
  email: string;
  name?: string;
}): Promise<void> {
  try {
    const res = await fetch('/api/auth/precheck', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      throw new Error(data.error || `Security check blocked this request (${res.status}).`);
    }
  } catch (err) {
    if (err instanceof TypeError) {
      // Network unreachable in offline mode — client-side checks still ran synchronously
      return;
    }
    throw err;
  }
}

async function notifyServerAuthFailure(email: string): Promise<void> {
  try {
    await fetch('/api/auth/login-failure', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
  } catch {
    // Non-blocking best-effort server throttle telemetry
  }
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
      `Google sign-in is blocked on "${host}" because it is not listed in Firebase Authorized Domains (project "${FIREBASE_PROJECT_ID}"). Add "${host}" in Firebase Console → Authentication → Settings → Authorized domains, or sign in with a verified email & password.`
    );
  }
  if (code === 'auth/operation-not-allowed') {
    return new Error(
      `This sign-in provider is not yet enabled in Firebase Console. Enable it under Authentication > Sign-in method for project "${FIREBASE_PROJECT_ID}".`
    );
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new Error('Sign-in popup was closed before completing. Please try again.');
  }
  if (code === 'auth/popup-blocked') {
    return new Error('Popup was blocked by your browser. Please allow popups for this site and try again.');
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return new Error('Invalid email or password. Please check your credentials and try again.');
  }
  if (code === 'auth/email-already-in-use') {
    return new Error('An account with this email already exists. Try signing in or resetting your password.');
  }
  if (code === 'auth/weak-password') {
    return new Error(
      'Password does not meet security requirements. Use at least 10 characters with uppercase, lowercase, a number, and a special character.'
    );
  }
  if (code === 'auth/too-many-requests') {
    return new Error(
      'Too many unusual authentication attempts detected. Please wait a few minutes before trying again or reset your password.'
    );
  }
  if (code === 'auth/user-disabled') {
    return new Error('This account has been disabled. Contact support if you believe this is an error.');
  }
  if (code === 'auth/invalid-email') {
    return new Error('Please enter a valid email address.');
  }
  if (code === 'auth/network-request-failed') {
    return new Error('Network error while connecting to authentication service. Check your connection.');
  }
  return new Error(msg);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [verificationCheckSeq, setVerificationCheckSeq] = useState(0);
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
  }, [clearGoogleAccessToken]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      clearFailedAuthAttempts();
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

  const signInWithEmail = useCallback(async (email: string, password: string): Promise<SignInOutcome> => {
    const remainingSec = getAuthLockoutRemainingSeconds();
    if (remainingSec > 0) {
      throw new Error(
        `Too many failed sign-in attempts. Please wait ${remainingSec}s before trying again or reset your password.`
      );
    }

    const emailCheck = validateEmailAddress(email, { blockDisposable: false });
    if (!emailCheck.valid) {
      throw new Error(emailCheck.error || 'Please enter a valid email address.');
    }
    if (!password) {
      throw new Error('Password is required.');
    }

    await runServerAuthPrecheck({ action: 'login', email: emailCheck.normalized });

    try {
      const cred = await signInWithEmailAndPassword(auth, emailCheck.normalized, password);
      clearFailedAuthAttempts();

      try {
        await reload(cred.user);
      } catch {
        // Proceed with current state if offline reload fails
      }

      const verified = checkFirebaseUserEmailVerified(auth.currentUser || cred.user);
      if (!verified) {
        let verificationSent = false;
        try {
          await sendEmailVerification(cred.user);
          verificationSent = true;
        } catch {
          // Rate-limited or already sent recently; user can still use Resend on verification screen
        }
        setVerificationCheckSeq((s) => s + 1);
        return {
          requiresVerification: true,
          verificationSent,
          email: cred.user.email || emailCheck.normalized,
        };
      }

      try {
        await cred.user.getIdToken(true);
      } catch {
        // Non-fatal
      }

      return {
        requiresVerification: false,
        email: cred.user.email || emailCheck.normalized,
      };
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (
        code === 'auth/invalid-credential' ||
        code === 'auth/wrong-password' ||
        code === 'auth/user-not-found'
      ) {
        const throttle = recordFailedAuthAttempt();
        void notifyServerAuthFailure(emailCheck.normalized);
        if (throttle.lockedSeconds > 0) {
          throw new Error(
            `Too many failed sign-in attempts. Account login is paused for ${throttle.lockedSeconds}s for your protection.`
          );
        }
      }
      throw formatAuthError(err);
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string): Promise<SignUpOutcome> => {
      const nameCheck = validateFullName(name);
      if (!nameCheck.valid) {
        throw new Error(nameCheck.error || 'Please enter your full name.');
      }

      const emailCheck = validateEmailAddress(email, { blockDisposable: true });
      if (!emailCheck.valid) {
        throw new Error(emailCheck.error || 'Please enter a valid email address.');
      }

      const pwCheck = evaluatePasswordStrength(password, {
        email: emailCheck.normalized,
        fullName: nameCheck.normalized,
      });
      if (!pwCheck.valid) {
        throw new Error(pwCheck.error || 'Please choose a stronger password.');
      }

      await runServerAuthPrecheck({
        action: 'signup',
        email: emailCheck.normalized,
        name: nameCheck.normalized,
      });

      try {
        const cred = await createUserWithEmailAndPassword(auth, emailCheck.normalized, password);
        await updateProfile(cred.user, { displayName: nameCheck.normalized });
        setDisplayNameOverride(nameCheck.normalized);

        let verificationSent = false;
        try {
          await sendEmailVerification(cred.user);
          verificationSent = true;
        } catch {
          verificationSent = false;
        }
        setVerificationCheckSeq((s) => s + 1);
        return {
          requiresVerification: true,
          verificationSent,
          email: cred.user.email || emailCheck.normalized,
        };
      } catch (err) {
        throw formatAuthError(err);
      }
    },
    []
  );

  const resendVerificationEmail = useCallback(async () => {
    const current = auth.currentUser;
    if (!current || current.isAnonymous) {
      throw new Error('No pending email account found. Please sign in first.');
    }
    try {
      await sendEmailVerification(current);
    } catch (err) {
      throw formatAuthError(err);
    }
  }, []);

  const refreshEmailVerification = useCallback(async (): Promise<boolean> => {
    const current = auth.currentUser;
    if (!current) return false;
    try {
      await reload(current);
      const refreshed = auth.currentUser;
      const verified = checkFirebaseUserEmailVerified(refreshed);
      if (verified && refreshed) {
        await refreshed.getIdToken(true);
      }
      setUser(refreshed ? ({ ...refreshed } as User) : null);
      setVerificationCheckSeq((s) => s + 1);
      return verified;
    } catch (err) {
      throw formatAuthError(err);
    }
  }, []);

  const signInAsGuest = useCallback(async (guestName?: string) => {
    try {
      const cred = await signInAnonymously(auth);
      if (guestName?.trim()) {
        await updateProfile(cred.user, { displayName: guestName.trim().slice(0, 60) });
        setDisplayNameOverride(guestName.trim().slice(0, 60));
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
          displayName: guestName?.trim().slice(0, 60) || 'Guest Builder',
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
    const emailCheck = validateEmailAddress(email, { blockDisposable: false });
    if (!emailCheck.valid) {
      throw new Error(emailCheck.error || 'Please enter a valid email address.');
    }

    await runServerAuthPrecheck({ action: 'reset', email: emailCheck.normalized });

    try {
      await sendPasswordResetEmail(auth, emailCheck.normalized);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      // Prevent account email enumeration: treat auth/user-not-found identically to success
      if (code === 'auth/user-not-found') {
        return;
      }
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

  void verificationCheckSeq;

  const isEmailVerified = Boolean(user && checkFirebaseUserEmailVerified(auth.currentUser || user));
  const needsEmailVerification = Boolean(user && !user.isAnonymous && !isEmailVerified);
  const isAuthenticated = Boolean((user && (user.isAnonymous || isEmailVerified)) || localGuest);
  const isAppOwner = Boolean(
    user &&
      !user.isAnonymous &&
      isEmailVerified &&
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
      : isEmailVerified
        ? 'Verified Account'
        : 'Verification Pending'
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
        isEmailVerified,
        needsEmailVerification,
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
        resendVerificationEmail,
        refreshEmailVerification,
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
