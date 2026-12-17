import React, { useEffect, useState } from 'react';
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Compass,
  ShieldCheck,
  Sparkles,
  BookOpen,
  GitBranch,
  Mic,
  ArrowLeft,
  Copy,
  Check,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { FIREBASE_PROJECT_ID } from '../firebase';
import { AppLayout } from './AppLayout';
import { BrandLogo } from './branding/BrandLogo';

export type AuthPageMode = 'login' | 'signup' | 'reset';

interface AuthPageProps {
  initialMode: AuthPageMode;
  onModeChange: (mode: AuthPageMode) => void;
  onSuccess: () => void;
  onBackToApp?: () => void;
}

export function AuthPage({
  initialMode,
  onModeChange,
  onSuccess,
  onBackToApp,
}: AuthPageProps) {
  const {
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    signInAsGuest,
    resetPassword,
  } = useAuth();

  const [mode, setMode] = useState<AuthPageMode>(initialMode);
  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loadingMethod, setLoadingMethod] = useState<'google' | 'email' | 'guest' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoNotice, setInfoNotice] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);

  const currentHost =
    typeof window !== 'undefined' && window.location.hostname ? window.location.hostname : '';
  const consoleAuthUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/providers`;
  const consoleDomainsUrl = `https://console.firebase.google.com/project/${FIREBASE_PROJECT_ID}/authentication/settings`;
  const isUnauthorizedDomainError = Boolean(
    error &&
      (error.includes('Authorized Domains') || error.includes('auth/unauthorized-domain'))
  );

  const handleCopyDomain = async () => {
    if (!currentHost) return;
    try {
      await navigator.clipboard.writeText(currentHost);
      setCopiedDomain(true);
      window.setTimeout(() => setCopiedDomain(false), 2000);
    } catch {
      // ignore
    }
  };

  const switchMode = (next: AuthPageMode) => {
    setMode(next);
    setError(null);
    setInfoNotice(null);
    onModeChange(next);
  };

  const handleGoogle = async () => {
    setError(null);
    setInfoNotice(null);
    setLoadingMethod('google');
    try {
      await signInWithGoogle();
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed.');
    } finally {
      setLoadingMethod(null);
    }
  };

  const handleGuest = async () => {
    setError(null);
    setInfoNotice(null);
    setLoadingMethod('guest');
    try {
      await signInAsGuest(name.trim() || undefined);
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Guest sign-in failed.');
    } finally {
      setLoadingMethod(null);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoNotice(null);

    if (mode === 'reset') {
      if (!email.trim()) {
        setError('Please enter your account email address.');
        return;
      }
      setLoadingMethod('email');
      try {
        await resetPassword(email);
        setInfoNotice('Password reset instructions have been sent to your inbox.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to send reset email.');
      } finally {
        setLoadingMethod(null);
      }
      return;
    }

    if (mode === 'signup') {
      if (password.length < 6) {
        setError('Password must be at least 6 characters.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    }

    setLoadingMethod('email');
    try {
      if (mode === 'signup') {
        await signUpWithEmail(name.trim() || email.split('@')[0], email, password);
      } else {
        await signInWithEmail(email, password);
      }
      onSuccess();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setLoadingMethod(null);
    }
  };

  const authHeader = (
    <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/92 dark:bg-[#111827]/92 backdrop-blur-md">
      <div className="landscape-compact-header max-w-[1440px] w-full mx-auto min-h-[52px] sm:h-14 px-3 min-[380px]:px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2">
        <div className="flex items-center min-w-0 overflow-hidden">
          <div className="hidden md:flex items-center">
            <BrandLogo layout="horizontal" size="md" href="/" />
          </div>
          <div className="flex md:hidden items-center min-w-0">
            <BrandLogo layout="horizontal" size="sm" collapseBelow360 href="/" />
          </div>
        </div>

        <div className="flex items-center gap-1 min-[380px]:gap-2 sm:gap-3 shrink-0">
          {onBackToApp && (
            <button
              type="button"
              onClick={onBackToApp}
              className="inline-flex items-center gap-1 min-h-[44px] md:min-h-[38px] px-1.5 text-[11px] min-[380px]:text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Back to Workspace</span>
              <span className="sm:hidden">Back</span>
            </button>
          )}
          <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`min-h-[44px] md:min-h-[34px] px-2 min-[380px]:px-3 py-1 rounded-lg text-[11px] min-[380px]:text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('signup')}
              className={`min-h-[44px] md:min-h-[34px] px-2 min-[380px]:px-3 py-1 rounded-lg text-[11px] min-[380px]:text-xs font-medium transition-colors whitespace-nowrap ${
                mode === 'signup'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Sign Up
            </button>
          </div>
        </div>
      </div>
    </header>
  );

  return (
    <AppLayout variant="public" header={authHeader}>
      {/* Responsive Grid: Mobile/Tablet (<1024px) stacks Headline -> Auth Card -> Features; Desktop (>=1024px) splits Hero+Features (left) and Auth Card (right) */}
      <main className="relative flex-1 max-w-[1280px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-3 sm:pt-6 lg:pt-10 pb-8 sm:pb-10 lg:pb-12 grid grid-cols-1 lg:grid-cols-12 gap-y-4 sm:gap-y-6 lg:gap-y-7 lg:gap-x-10 xl:gap-x-14 items-start lg:items-center">
        {/* Subtle Ambient Framing Glow Behind Desktop Hero & Form */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 overflow-hidden -z-0 opacity-65 dark:opacity-50"
        >
          <div className="hidden md:block absolute -top-24 left-[8%] w-[36vw] max-w-[520px] aspect-square rounded-full bg-indigo-400/12 dark:bg-indigo-500/15 blur-3xl" />
          <div className="hidden md:block absolute -bottom-24 right-[6%] w-[34vw] max-w-[480px] aspect-square rounded-full bg-sky-400/12 dark:bg-sky-500/12 blur-3xl" />
        </div>

        {/* 1. Hero Headline & Subtitle (First everywhere; top-left on Desktop >=1024px) */}
        <section className="no-card-surface cq-panel relative z-10 order-1 lg:col-span-7 lg:col-start-1 lg:row-start-1 lg:self-end min-w-0 space-y-2 sm:space-y-3 max-w-2xl">
          <p className="text-xs font-semibold tracking-wide accent-text">
            Focused Career, Learning &amp; Project Execution
          </p>
          <h1 className="font-display fluid-h1 font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance break-words">
            {mode === 'signup'
              ? 'Create your personal execution workspace'
              : 'Welcome back to PathFinder Studio'}
          </h1>
          <p className="fluid-body text-slate-600 dark:text-slate-400 break-words">
            Every capability lives on its own uncluttered page — from custom role &amp; skill mind
            maps and deep-dive study pages to hands-on courses, customizable portfolio projects,
            Git deployment, and real-time scenario interviews.
          </p>
        </section>

        {/* 2. Authentication Card (Directly below Hero on Mobile & Tablet <1024px; centered right column on Desktop >=1024px) */}
        <section className="no-card-surface relative z-10 order-2 lg:col-span-5 lg:col-start-8 lg:row-start-1 lg:row-span-2 lg:self-center min-w-0 max-w-[480px] w-full mx-auto lg:ml-auto lg:mr-0">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 sm:p-8 space-y-5 sm:space-y-6">
            <div className="flex flex-col items-center text-center gap-3">
              <BrandLogo layout="icon-only" size="lg" />
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  {mode === 'login'
                    ? 'Sign in to your account'
                    : mode === 'signup'
                      ? 'Create a free account'
                      : 'Reset your password'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  {mode === 'login'
                    ? 'Choose Google, Email & Password, or instant Guest access.'
                    : mode === 'signup'
                      ? 'Start syncing workspaces, projects, courses, and interview reports.'
                      : 'Enter your email and we will send a password reset link.'}
                </p>
              </div>
            </div>

            {mode !== 'reset' && (
              <div className="space-y-2.5">
                {/* Method 1: Google OAuth Popup */}
                <button
                  type="button"
                  disabled={loadingMethod !== null}
                  onClick={handleGoogle}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2.5 px-4 py-2.5 text-sm font-medium rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  {loadingMethod === 'google' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                      <path
                        fill="#4285F4"
                        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                      />
                      <path
                        fill="#34A853"
                        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                      />
                      <path
                        fill="#FBBC05"
                        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                      />
                      <path
                        fill="#EA4335"
                        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                      />
                    </svg>
                  )}
                  <span>Continue with Google</span>
                </button>

                {/* Method 2: Instant Guest Access */}
                <button
                  type="button"
                  disabled={loadingMethod !== null}
                  onClick={handleGuest}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/70 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-50"
                >
                  {loadingMethod === 'guest' ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Compass className="w-4 h-4 accent-text" />
                  )}
                  <span>Continue Instantly as Guest</span>
                </button>

                <div className="relative py-2">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-slate-200 dark:border-slate-800" />
                  </div>
                  <div className="relative flex justify-center text-xs">
                    <span className="bg-white dark:bg-[#111827] px-3 text-slate-500 dark:text-slate-400">
                      or use Email &amp; Password
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Method 3: Email & Password Form */}
            <form onSubmit={handleEmailSubmit} className="space-y-4">
              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Full Name
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Alex Morgan"
                      className="w-full min-h-[44px] pl-9 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[44px] pl-9 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                  />
                </div>
              </div>

              {mode !== 'reset' && (
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Password
                    </label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        onClick={() => switchMode('reset')}
                        className="min-h-[44px] md:min-h-0 inline-flex items-center px-1 -my-2 md:my-0 text-xs font-medium accent-text hover:underline"
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full min-h-[44px] pl-9 pr-11 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center absolute right-0.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              )}

              {mode === 'signup' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter your password"
                      className="w-full min-h-[44px] pl-9 pr-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2.5 p-3.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300 leading-relaxed">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-2 min-w-0 flex-1">
                    <p className="break-words">{error}</p>
                    {isUnauthorizedDomainError && (
                      <div className="pt-1 space-y-2">
                        {currentHost && (
                          <div className="flex flex-wrap items-center gap-2">
                            <code className="px-2 py-1 rounded-md bg-white/80 dark:bg-slate-900 border border-red-200 dark:border-red-800/70 text-[11px] font-mono-num text-slate-900 dark:text-slate-100 break-all">
                              {currentHost}
                            </code>
                            <button
                              type="button"
                              onClick={handleCopyDomain}
                              className="min-h-[44px] md:min-h-[28px] inline-flex items-center gap-1 px-2.5 md:px-2 py-1 rounded-md bg-white dark:bg-slate-900 border border-red-200 dark:border-red-800 text-[11px] font-semibold text-red-700 dark:text-red-200 hover:bg-red-100 dark:hover:bg-red-900/40"
                            >
                              {copiedDomain ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy Domain</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2.5">
                          <a
                            href={consoleDomainsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="min-h-[44px] md:min-h-0 inline-flex items-center gap-1 underline font-semibold"
                          >
                            Open Firebase Authorized Domains →
                          </a>
                          <button
                            type="button"
                            onClick={handleGuest}
                            disabled={loadingMethod !== null}
                            className="min-h-[44px] md:min-h-[28px] inline-flex items-center gap-1 px-3 md:px-2.5 py-1 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold"
                          >
                            <Compass className="w-3 h-3" />
                            <span>Continue as Guest Now</span>
                          </button>
                        </div>
                      </div>
                    )}
                    {!isUnauthorizedDomainError && error.includes('Firebase Console') && (
                      <a
                        href={consoleAuthUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] md:min-h-0 inline-flex items-center gap-1 underline font-medium"
                      >
                        Open Firebase Auth Providers →
                      </a>
                    )}
                  </div>
                </div>
              )}

              {infoNotice && (
                <div className="flex items-start gap-2 p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{infoNotice}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={loadingMethod !== null}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white accent-bg rounded-xl transition-colors disabled:opacity-50 active:scale-[0.99]"
              >
                {loadingMethod === 'email' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Please wait...
                  </>
                ) : (
                  <>
                    <span>
                      {mode === 'login'
                        ? 'Sign In with Email'
                        : mode === 'signup'
                          ? 'Create Account'
                          : 'Send Reset Link'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </form>

            {/* Footer Switch Link */}
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 text-center text-xs text-slate-600 dark:text-slate-400">
              {mode === 'login' ? (
                <>
                  New to PathFinder Studio?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="min-h-[44px] md:min-h-0 inline-flex items-center px-1 font-semibold accent-text hover:underline"
                  >
                    Create an account
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="min-h-[44px] md:min-h-0 inline-flex items-center px-1 font-semibold accent-text hover:underline"
                  >
                    Sign in
                  </button>
                </>
              )}
            </div>
          </div>

          <div className="mt-4 w-full px-4 flex items-start sm:items-center justify-center gap-2 text-[11px] text-left sm:text-center text-slate-500 dark:text-slate-400">
            <Sparkles className="w-3.5 h-3.5 accent-text shrink-0 mt-0.5 sm:mt-0" />
            <span className="min-w-0 leading-relaxed">
              Sign in with Google or Email for cloud sync across devices, or start instantly as a guest.
            </span>
          </div>
        </section>

        {/* 3. Feature Showcase Grid & 01–04 Workflow Steps (Below Auth Card on Mobile & Tablet <1024px; Bottom-Left on Desktop >=1024px) */}
        <section className="no-card-surface cq-panel relative z-10 order-3 lg:col-span-7 lg:col-start-1 lg:row-start-2 lg:self-start min-w-0 space-y-5 sm:space-y-6">
          <div className="auto-grid gap-3 md:gap-4 xl:gap-5">
            {[
              {
                icon: <BookOpen className="w-4 h-4 accent-text shrink-0" />,
                title: 'Courses & Deep Mind Maps',
                desc: 'Structured lessons, interactive node study pages, and free AI or self-coded projects.',
              },
              {
                icon: <GitBranch className="w-4 h-4 accent-text shrink-0" />,
                title: 'Project Studio & Git Deploy',
                desc: 'Customize templates, edit code files, sync to portfolio, and push to GitHub/GitLab.',
              },
              {
                icon: <Mic className="w-4 h-4 accent-text shrink-0" />,
                title: 'Real-Time Scenario Interviews',
                desc: 'Live incident and stakeholder simulations with timers, escalations, and STAR debriefs.',
              },
              {
                icon: <ShieldCheck className="w-4 h-4 accent-text shrink-0" />,
                title: 'Private Cloud & Local Sync',
                desc: 'Sign in with Google or Email to sync across devices, or start immediately as a guest.',
              },
            ].map((feat) => (
              <div
                key={feat.title}
                className="p-4 sm:p-5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-1.5 min-w-0"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {feat.icon}
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 break-words">
                    {feat.title}
                  </h2>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed break-words">
                  {feat.desc}
                </p>
              </div>
            ))}
          </div>

          {/* Unboxed Architectural Stage Sequence Strip (2x2 on Mobile & Tablet; 4 columns on Desktop >=1024px) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 pt-4 border-t border-slate-200/80 dark:border-slate-800/80 text-xs">
            {[
              { step: '01. Plan & Map', detail: 'Goal Radar & Mind Map' },
              { step: '02. Learn & Drill', detail: 'Courses & Security Labs' },
              { step: '03. Ship Work', detail: 'Projects & Portfolio' },
              { step: '04. Interview', detail: 'ATS, Workspace & Voice' },
            ].map((stage) => (
              <div key={stage.step} className="space-y-0.5 min-w-0">
                <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {stage.step}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug break-words">
                  {stage.detail}
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>
    </AppLayout>
  );
}
