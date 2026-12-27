import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogIn,
  LogOut,
  Mail,
  MessageSquare,
  Plus,
  Radio,
  RefreshCw,
  Save,
  Send,
  ShieldCheck,
  Sliders,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  AlertCircle,
  FileSpreadsheet,
  Download,
  Play,
  Calendar,
  Search,
  X,
  Archive,
} from 'lucide-react';
import {
  AdminPortalAuthStatus,
  AdminPortalDashboardData,
  FeatureKey,
  LaunchMode,
  PlanTier,
  PlatformConfig,
  SupportTicket,
} from '../types/platform';
import {
  deleteUserPlanOverride,
  downloadPortalQaWorkbook,
  fetchAdminPortalDashboard,
  fetchPortalQaWorkbookMeta,
  getPortalAuthStatus,
  loginAdminPortal,
  logoutAdminPortal,
  QaWorkbookMeta,
  replyToSupportTicket,
  saveAdminPortalConfig,
  signupAdminPortal,
  triggerPortalQaWorkbookRun,
  updateSupportTicketStatus,
  upsertUserPlanOverride,
} from '../services/platformClient';
import { AdminAppStatusReportSection } from './admin/AdminAppStatusReportSection';

type PortalTab = 'features' | 'plans' | 'users' | 'support' | 'qa-reports' | 'accounts';

interface SeparateAdminPortalProps {
  onBackToApp: () => void;
  onOpenSystemMonitor: () => void;
}

export function SeparateAdminPortal({
  onBackToApp,
  onOpenSystemMonitor,
}: SeparateAdminPortalProps) {
  // Admin Portal Bearer token kept strictly in React memory (never localStorage)
  const [token, setToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AdminPortalAuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  // Login / Signup form state
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [loginMethod, setLoginMethod] = useState<'passcode' | 'email'>('passcode');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [accessCode, setAccessCode] = useState('');
  const [showSecret, setShowSecret] = useState(false);
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<PortalTab>('features');
  const [dashboard, setDashboard] = useState<AdminPortalDashboardData | null>(null);
  const [draftConfig, setDraftConfig] = useState<PlatformConfig | null>(null);
  const [dirty, setDirty] = useState(false);
  const [loadingDash, setLoadingDash] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedPortalUrl, setCopiedPortalUrl] = useState(false);
  const [qaMeta, setQaMeta] = useState<QaWorkbookMeta | null>(null);
  const [qaLoading, setQaLoading] = useState(false);
  const [qaRunning, setQaRunning] = useState(false);
  const [qaDownloading, setQaDownloading] = useState(false);
  const [docsZipDownloading, setDocsZipDownloading] = useState(false);

  // Per-Feature Access Control responsive filters
  const [featureSearch, setFeatureSearch] = useState('');
  const [featureFilter, setFeatureFilter] = useState<'all' | 'free' | 'paid' | 'paused'>('all');
  const [featureCategory, setFeatureCategory] = useState<string>('all');

  const loadQaMeta = useCallback(async (portalToken: string) => {
    setQaLoading(true);
    try {
      const meta = await fetchPortalQaWorkbookMeta(portalToken);
      setQaMeta(meta);
    } catch {
      // ignore initial meta error
    } finally {
      setQaLoading(false);
    }
  }, []);

  useEffect(() => {
    if (token && activeTab === 'qa-reports') {
      loadQaMeta(token);
    }
  }, [token, activeTab, loadQaMeta]);

  const handleCopyPortalUrl = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/admin-portal`);
      setCopiedPortalUrl(true);
      window.setTimeout(() => setCopiedPortalUrl(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  // User override form state
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserName, setNewUserName] = useState('');
  const [newUserTier, setNewUserTier] = useState<PlanTier>('pro');
  const [newUserStatus, setNewUserStatus] = useState<'active' | 'suspended'>('active');
  const [newUserCredits, setNewUserCredits] = useState(50);
  const [newUserNote, setNewUserNote] = useState('');
  const [savingUser, setSavingUser] = useState(false);

  // Support inbox state
  const [ticketFilter, setTicketFilter] = useState<'all' | 'escalated' | 'ai-resolved' | 'admin-replied'>('all');
  const [selectedTicketId, setSelectedTicketId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');
  const [sendingReply, setSendingReply] = useState(false);

  // FAQ form state
  const [newFaqQ, setNewFaqQ] = useState('');
  const [newFaqA, setNewFaqA] = useState('');

  const flashNotice = useCallback((text: string, type: 'success' | 'error' = 'success') => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((curr) => (curr?.text === text ? null : curr));
    }, 4200);
  }, []);

  const loadAuthStatus = useCallback(async (currentToken?: string | null) => {
    try {
      const status = await getPortalAuthStatus(currentToken);
      setAuthStatus(status);
      if (!status.envPasscodeConfigured && !status.hasAccounts) {
        setAuthMode('signup');
      } else if (status.hasAccounts && !status.envPasscodeConfigured) {
        setLoginMethod('email');
      }
    } catch {
      // ignore initial error
    } finally {
      setAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAuthStatus(token);
  }, [loadAuthStatus, token]);

  const loadDashboard = useCallback(
    async (activeToken: string, resetDraft = false) => {
      setLoadingDash(true);
      try {
        const data = await fetchAdminPortalDashboard(activeToken);
        setDashboard(data);
        if (resetDraft || !draftConfig) {
          setDraftConfig(data.config);
          setDirty(false);
        }
        if (!selectedTicketId && data.supportTickets.length > 0) {
          setSelectedTicketId(data.supportTickets[0].id);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to load portal data.';
        if (msg.toLowerCase().includes('authentication')) {
          setToken(null);
          setDashboard(null);
        } else {
          flashNotice(msg, 'error');
        }
      } finally {
        setLoadingDash(false);
      }
    },
    [draftConfig, selectedTicketId, flashNotice]
  );

  useEffect(() => {
    if (token) {
      loadDashboard(token, true);
    }
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthSubmitting(true);
    try {
      if (authMode === 'signup') {
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        const res = await signupAdminPortal({
          fullName,
          email,
          password,
          accessCode: accessCode || undefined,
        });
        setToken(res.token);
        setPassword('');
        setConfirmPassword('');
        setAccessCode('');
        flashNotice(`Welcome, ${res.admin.fullName}! Admin Portal account created.`);
      } else if (loginMethod === 'passcode') {
        const res = await loginAdminPortal({ masterPasscode: accessCode });
        setToken(res.token);
        setAccessCode('');
        flashNotice(`Signed in as ${res.admin.fullName} (Super Admin).`);
      } else {
        const res = await loginAdminPortal({ email, password });
        setToken(res.token);
        setPassword('');
        flashNotice(`Signed in as ${res.admin.fullName}.`);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleLogout = async () => {
    if (token) {
      await logoutAdminPortal(token);
    }
    setToken(null);
    setDashboard(null);
    setDraftConfig(null);
    setDirty(false);
    await loadAuthStatus(null);
  };

  const updateDraft = (updater: (prev: PlatformConfig) => PlatformConfig) => {
    setDraftConfig((prev) => {
      if (!prev) return prev;
      setDirty(true);
      return updater(prev);
    });
  };

  const handlePublishConfig = async () => {
    if (!token || !draftConfig) return;
    setSavingConfig(true);
    try {
      const res = await saveAdminPortalConfig(token, draftConfig);
      setDraftConfig(res.config);
      setDashboard((prev) => (prev ? { ...prev, config: res.config } : prev));
      setDirty(false);
      flashNotice(
        `Saved & published live to ${res.broadcastCount} connected client(s) in real time!`
      );
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Failed to publish config.', 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const applyFeaturePreset = (preset: 'all-free' | 'recommended-freemium' | 'strict-pro') => {
    updateDraft((prev) => {
      const nextFeatures = { ...prev.features };
      const freeCoreKeys: FeatureKey[] = ['brain-dump', 'matrix', 'daily-focus', 'mindset', 'ai-support'];
      const recommendedFreeKeys: FeatureKey[] = [
        'brain-dump',
        'matrix',
        'mind-map',
        'daily-focus',
        'courses',
        'mindset',
        'ai-support',
      ];

      (Object.keys(nextFeatures) as FeatureKey[]).forEach((key) => {
        if (preset === 'all-free') {
          nextFeatures[key] = {
            ...nextFeatures[key],
            enabledFree: true,
            enabledPaid: true,
            enabled: true,
            tier: 'free',
          };
        } else if (preset === 'recommended-freemium') {
          const isFree = recommendedFreeKeys.includes(key);
          nextFeatures[key] = {
            ...nextFeatures[key],
            enabledFree: isFree,
            enabledPaid: true,
            enabled: true,
            tier: isFree ? 'free' : 'paid',
          };
        } else {
          const isFree = freeCoreKeys.includes(key);
          nextFeatures[key] = {
            ...nextFeatures[key],
            enabledFree: isFree,
            enabledPaid: true,
            enabled: true,
            tier: isFree ? 'free' : 'paid',
          };
        }
      });

      return {
        ...prev,
        launchMode: preset === 'all-free' ? 'free-beta' : 'freemium',
        features: nextFeatures,
      };
    });
  };

  const handleAddUserOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !newUserEmail.trim()) return;
    setSavingUser(true);
    try {
      const res = await upsertUserPlanOverride(token, {
        email: newUserEmail.trim(),
        displayName: newUserName.trim() || undefined,
        tier: newUserTier,
        status: newUserStatus,
        bonusAiCredits: Number(newUserCredits) || 0,
        note: newUserNote.trim(),
      });
      setDashboard((prev) => (prev ? { ...prev, userOverrides: res.userOverrides } : prev));
      setNewUserEmail('');
      setNewUserName('');
      setNewUserNote('');
      flashNotice('User plan override saved & pushed live!');
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Could not save user override.', 'error');
    } finally {
      setSavingUser(false);
    }
  };

  const handleQuickTierChange = async (
    targetEmail: string,
    tier: PlanTier,
    currentStatus: 'active' | 'suspended',
    credits: number,
    name: string,
    note: string
  ) => {
    if (!token) return;
    try {
      const res = await upsertUserPlanOverride(token, {
        email: targetEmail,
        displayName: name,
        tier,
        status: currentStatus,
        bonusAiCredits: credits,
        note,
      });
      setDashboard((prev) => (prev ? { ...prev, userOverrides: res.userOverrides } : prev));
      flashNotice(`Updated ${targetEmail} to ${tier.toUpperCase()} in real time.`);
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Update failed.', 'error');
    }
  };

  const handleRemoveUserOverride = async (targetEmail: string) => {
    if (!token) return;
    try {
      const res = await deleteUserPlanOverride(token, targetEmail);
      setDashboard((prev) => (prev ? { ...prev, userOverrides: res.userOverrides } : prev));
      flashNotice(`Removed override for ${targetEmail} (reverted to default Free tier).`);
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const handleSendAdminReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !selectedTicketId || !replyDraft.trim()) return;
    setSendingReply(true);
    try {
      const res = await replyToSupportTicket(token, selectedTicketId, replyDraft.trim());
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              supportTickets: prev.supportTickets.map((t) =>
                t.id === res.ticket.id ? res.ticket : t
              ),
            }
          : prev
      );
      setReplyDraft('');
      flashNotice('Admin reply delivered to user in real time!');
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Reply failed.', 'error');
    } finally {
      setSendingReply(false);
    }
  };

  const handleTicketStatusUpdate = async (ticketId: string, status: SupportTicket['status']) => {
    if (!token) return;
    try {
      const res = await updateSupportTicketStatus(token, ticketId, status);
      setDashboard((prev) =>
        prev
          ? {
              ...prev,
              supportTickets: prev.supportTickets.map((t) =>
                t.id === res.ticket.id ? res.ticket : t
              ),
            }
          : prev
      );
      flashNotice(`Ticket marked ${status}.`);
    } catch (err) {
      flashNotice(err instanceof Error ? err.message : 'Could not update status.', 'error');
    }
  };

  // ============================================================================
  // UNAUTHENTICATED STANDALONE ADMIN PORTAL LOGIN / SIGNUP SCREEN
  // ============================================================================
  if (authLoading) {
    return (
      <div className="min-h-dvh pt-safe pb-safe pl-safe pr-safe bg-slate-950 text-slate-100 flex items-center justify-center">
        <div className="flex items-center gap-2.5 text-sm text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin text-indigo-400" />
          <span>Connecting to PathFinder Admin Portal…</span>
        </div>
      </div>
    );
  }

  if (!token) {
    const isFirstRunBootstrap = !authStatus?.envPasscodeConfigured && !authStatus?.hasAccounts;

    return (
      <div className="min-h-dvh bg-slate-950 text-slate-100 flex flex-col">
        <header className="sticky top-0 z-30 pt-safe pl-safe pr-safe border-b border-slate-800/80 bg-slate-950/92 backdrop-blur-md">
          <div className="h-14 px-4 sm:px-8 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center">
              <ShieldCheck className="w-4 h-4 text-white" />
            </div>
            <div>
              <div className="font-display text-sm font-bold leading-none">
                PathFinder Admin Portal
              </div>
              <div className="text-[11px] text-slate-400 mt-0.5">
                Separate Plan, Feature Flag & AI Support Control Center
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleCopyPortalUrl}
              className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-800 text-xs font-medium text-slate-300 hover:bg-slate-900"
            >
              {copiedPortalUrl ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedPortalUrl ? 'Copied /admin-portal' : 'Copy Portal URL'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenSystemMonitor}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-800 text-xs font-medium text-slate-200 hover:bg-slate-900"
            >
              <Activity className="w-3.5 h-3.5 text-indigo-400" />
              <span>Admin App</span>
            </button>
            <button
              type="button"
              onClick={onBackToApp}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-800 text-xs font-medium text-slate-300 hover:bg-slate-900"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">User App</span>
            </button>
          </div>
          </div>
        </header>

        <main className="flex-1 flex items-center justify-center p-4 sm:p-6 pb-[calc(1.5rem+env(safe-area-inset-bottom,0px)+var(--edge-breathe-y))]">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 sm:p-7 shadow-2xl">
            <div className="mb-5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-indigo-400">
                <Lock className="w-3.5 h-3.5" />
                Restricted Admin Access
              </span>
              <h1 className="mt-1 font-display text-2xl font-bold text-white">
                {authMode === 'login' ? 'Sign in to Admin Portal' : 'Create Admin Account'}
              </h1>
              <p className="mt-1 text-xs text-slate-400">
                Control Free vs. Paid feature access, monthly quotas, pricing, user tiers, and live AI
                Support escalations in real time.
              </p>
            </div>

            {/* Login / Signup Switcher */}
            <div className="grid grid-cols-2 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-xl mb-5">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setAuthError(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  authMode === 'login'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                Admin Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setAuthError(null);
                }}
                className={`py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                  authMode === 'signup'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Admin Sign Up
              </button>
            </div>

            {authError && (
              <div className="mb-4 p-3 rounded-lg bg-rose-950/60 border border-rose-800/80 text-xs text-rose-200 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authMode === 'login' && (
                <>
                  <div className="flex gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setLoginMethod('passcode')}
                      className={`flex-1 py-1.5 px-2.5 rounded-lg border font-medium ${
                        loginMethod === 'passcode'
                          ? 'border-indigo-500 bg-indigo-950/50 text-indigo-200'
                          : 'border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Master Passcode
                    </button>
                    <button
                      type="button"
                      onClick={() => setLoginMethod('email')}
                      className={`flex-1 py-1.5 px-2.5 rounded-lg border font-medium ${
                        loginMethod === 'email'
                          ? 'border-indigo-500 bg-indigo-950/50 text-indigo-200'
                          : 'border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      Admin Email & Password
                    </button>
                  </div>

                  {loginMethod === 'passcode' ? (
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Master Admin Passcode (`ADMIN_PASSCODE`)
                      </label>
                      <div className="relative">
                        <input
                          type={showSecret ? 'text' : 'password'}
                          value={accessCode}
                          onChange={(e) => setAccessCode(e.target.value)}
                          placeholder="Enter your configured ADMIN_PASSCODE"
                          required
                          className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                        />
                        <button
                          type="button"
                          onClick={() => setShowSecret((s) => !s)}
                          className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-200"
                          aria-label="Toggle visibility"
                        >
                          {showSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-400">
                        Owner: <span className="text-slate-200">{authStatus?.ownerEmail}</span> · Or
                        switch to Admin Sign Up to register an Email + Password account.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">
                          Admin Email
                        </label>
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="sarafudaykumar@gmail.com"
                          required
                          className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-300 mb-1.5">
                          Password
                        </label>
                        <div className="relative">
                          <input
                            type={showSecret ? 'text' : 'password'}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            placeholder="Enter your admin password"
                            required
                            className="w-full px-3.5 py-2.5 pr-10 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                          />
                          <button
                            type="button"
                            onClick={() => setShowSecret((s) => !s)}
                            className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-200"
                          >
                            {showSecret ? (
                              <EyeOff className="w-4 h-4" />
                            ) : (
                              <Eye className="w-4 h-4" />
                            )}
                          </button>
                        </div>
                      </div>
                    </>
                  )}
                </>
              )}

              {authMode === 'signup' && (
                <>
                  {isFirstRunBootstrap && (
                    <div className="p-3 rounded-lg bg-emerald-950/50 border border-emerald-800/70 text-[11px] text-emerald-200">
                      First-run Super Admin setup: Create your primary Admin account below.
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Full Name
                    </label>
                    <input
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Uday Kumar Saraf"
                      required
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-300 mb-1.5">
                      Admin Email
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="sarafudaykumar@gmail.com"
                      required
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Password (8+ chars)
                      </label>
                      <input
                        type={showSecret ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Min 8 chars"
                        minLength={8}
                        required
                        className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Confirm Password
                      </label>
                      <input
                        type={showSecret ? 'text' : 'password'}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repeat password"
                        minLength={8}
                        required
                        className="w-full px-3 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  </div>
                  {authStatus?.envPasscodeConfigured && (
                    <div>
                      <label className="block text-xs font-medium text-slate-300 mb-1.5">
                        Master Admin Authorization Code (`ADMIN_PASSCODE`)
                      </label>
                      <input
                        type={showSecret ? 'text' : 'password'}
                        value={accessCode}
                        onChange={(e) => setAccessCode(e.target.value)}
                        placeholder="Required to authorize new Admin registration"
                        required
                        className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-slate-700 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500"
                      />
                    </div>
                  )}
                </>
              )}

              <button
                type="submit"
                disabled={authSubmitting}
                className="w-full py-2.5 px-4 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-colors"
              >
                {authSubmitting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : authMode === 'login' ? (
                  <KeyRound className="w-4 h-4" />
                ) : (
                  <UserPlus className="w-4 h-4" />
                )}
                <span>
                  {authMode === 'login' ? 'Sign In to Admin Portal' : 'Create Admin Account'}
                </span>
              </button>
            </form>
          </div>
        </main>
      </div>
    );
  }

  // ============================================================================
  // AUTHENTICATED SEPARATE ADMIN PORTAL CONTROL CENTER
  // ============================================================================
  const config = draftConfig || dashboard?.config;
  const featureList = config ? Object.values(config.features) : [];
  const isFreeOn = (f: (typeof featureList)[number]) =>
    typeof f.enabledFree === 'boolean' ? f.enabledFree : f.enabled && f.tier === 'free';
  const isPaidOn = (f: (typeof featureList)[number]) =>
    typeof f.enabledPaid === 'boolean' ? f.enabledPaid : f.enabled;

  const freeCount = featureList.filter((f) => isFreeOn(f)).length;
  const paidCount = featureList.filter((f) => isPaidOn(f)).length;
  const pausedCount = featureList.filter((f) => !isFreeOn(f) && !isPaidOn(f)).length;

  const toggleFeaturePlan = (key: FeatureKey, plan: 'free' | 'paid') => {
    updateDraft((prev) => {
      const cur = prev.features[key];
      const curFree =
        typeof cur.enabledFree === 'boolean' ? cur.enabledFree : cur.enabled && cur.tier === 'free';
      const curPaid = typeof cur.enabledPaid === 'boolean' ? cur.enabledPaid : cur.enabled;
      const nextFree = plan === 'free' ? !curFree : curFree;
      const nextPaid = plan === 'paid' ? !curPaid : curPaid;
      return {
        ...prev,
        features: {
          ...prev.features,
          [key]: {
            ...cur,
            enabledFree: nextFree,
            enabledPaid: nextPaid,
            enabled: nextFree || nextPaid,
            tier: nextFree ? 'free' : 'paid',
          },
        },
      };
    });
  };

  const filteredTickets = (dashboard?.supportTickets || []).filter((t) => {
    if (ticketFilter === 'all') return true;
    return t.status === ticketFilter;
  });
  const selectedTicket =
    dashboard?.supportTickets.find((t) => t.id === selectedTicketId) ||
    filteredTickets[0] ||
    null;

  const featureCategories = Array.from(new Set(featureList.map((f) => f.category)));
  const filteredFeatures = featureList.filter((feat) => {
    const freeEnabled = isFreeOn(feat);
    const paidEnabled = isPaidOn(feat);
    if (featureFilter === 'free' && !freeEnabled) return false;
    if (featureFilter === 'paid' && !paidEnabled) return false;
    if (featureFilter === 'paused' && (freeEnabled || paidEnabled)) return false;
    if (featureCategory !== 'all' && feat.category !== featureCategory) return false;
    const q = featureSearch.trim().toLowerCase();
    if (q) {
      const hay = `${feat.label} ${feat.description} ${feat.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 flex flex-col overflow-x-clip">
      {/* Standalone Admin Portal Header */}
      <header className="sticky top-0 z-30 pt-safe pl-safe pr-safe border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md">
        <div className="h-15 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="font-display text-sm sm:text-base font-bold truncate">
                PathFinder Admin Portal
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[10px] font-semibold">
                <Radio className="w-3 h-3" />
                {dashboard?.realtime.connectedClientsCount ?? 0} Live Clients
              </span>
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
              Free vs. Paid Feature Control · Quotas & Pricing · AI Support Desk
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {dirty && (
            <button
              type="button"
              onClick={handlePublishConfig}
              disabled={savingConfig}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold shadow-xs"
            >
              {savingConfig ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Publish Live</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => token && loadDashboard(token, false)}
            disabled={loadingDash}
            title="Refresh live data"
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`w-4 h-4 ${loadingDash ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={handleCopyPortalUrl}
            title="Copy direct Admin Portal URL (/admin-portal)"
            className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            {copiedPortalUrl ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span>{copiedPortalUrl ? 'Copied' : 'Copy Portal URL'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenSystemMonitor}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>Admin App</span>
          </button>

          <button
            type="button"
            onClick={onBackToApp}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">User App</span>
          </button>

          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-xs font-medium hover:bg-slate-800"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
        </div>
      </header>

      {/* Toast / Notice */}
      {notice && (
        <div className="fixed bottom-[calc(1.25rem+env(safe-area-inset-bottom,0px)+var(--edge-breathe-y))] right-5 z-50 max-w-sm">
          <div
            className={`px-4 py-2.5 rounded-lg border shadow-lg text-xs font-medium ${
              notice.type === 'error'
                ? 'bg-rose-50 dark:bg-rose-950 border-rose-300 dark:border-rose-800 text-rose-700 dark:text-rose-200'
                : 'bg-slate-900 dark:bg-slate-100 border-slate-800 text-white dark:text-slate-900'
            }`}
          >
            {notice.text}
          </div>
        </div>
      )}

      {/* Main Container */}
      <main className="cq-panel flex-1 max-w-[var(--content-max-w)] w-full mx-auto px-[var(--gutter-x)] pl-safe pr-safe pt-[calc(1.5rem+var(--edge-breathe-y))] pb-[calc(2.5rem+env(safe-area-inset-bottom,0px)+var(--edge-breathe-y))] space-y-6">
        {/* Top Live KPI Cards */}
        <div className="auto-grid-sm">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Active Launch Mode
            </div>
            <div className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {config?.launchMode === 'free-beta'
                ? 'Free Beta (All Open)'
                : config?.launchMode === 'freemium'
                  ? 'Freemium Enforced'
                  : 'Invite-Only'}
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              Config v{config?.version ?? 1} · Instant SSE sync
            </div>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Feature Split
            </div>
            <div className="mt-1 font-display text-lg font-bold font-mono-num">
              <span className="text-emerald-600 dark:text-emerald-400">{freeCount} Free</span>
              <span className="text-slate-400 mx-1.5">/</span>
              <span className="text-indigo-600 dark:text-indigo-400">{paidCount} Paid</span>
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {pausedCount} globally paused
            </div>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              Pro Plan Price
            </div>
            <div className="mt-1 font-display text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100">
              ${config?.plans.pro.priceUsdMonthly ?? 12}/mo · ₹
              {config?.plans.pro.priceInrMonthly ?? 499}/mo
            </div>
            <div className="mt-1 text-[11px] text-slate-500">
              {dashboard?.userOverrides.length ?? 0} user tier override(s)
            </div>
          </div>

          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
            <div className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
              AI Support Agent
            </div>
            <div className="mt-1 font-display text-lg font-bold font-mono-num text-slate-900 dark:text-slate-100">
              {dashboard?.supportTickets.length ?? 0} Threads
            </div>
            <div className="mt-1 text-[11px] text-amber-600 dark:text-amber-400 font-medium">
              {dashboard?.realtime.escalatedOpenTickets ?? 0} escalated awaiting admin
            </div>
          </div>
        </div>

        {/* Portal Navigation Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'features', label: 'Free vs. Paid Features', icon: <Layers className="w-3.5 h-3.5" /> },
                { id: 'plans', label: 'Quotas & Pricing', icon: <Crown className="w-3.5 h-3.5" /> },
                { id: 'users', label: 'User Access & Tiers', icon: <Users className="w-3.5 h-3.5" /> },
                {
                  id: 'support',
                  label: `AI Support Desk (${dashboard?.realtime.escalatedOpenTickets ?? 0})`,
                  icon: <Bot className="w-3.5 h-3.5" />,
                },
                {
                  id: 'qa-reports',
                  label: 'QA & Status Reports',
                  icon: <FileSpreadsheet className="w-3.5 h-3.5" />,
                },
                { id: 'accounts', label: 'Admin Accounts', icon: <ShieldCheck className="w-3.5 h-3.5" /> },
              ] as { id: PortalTab; label: string; icon: React.ReactNode }[]
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  activeTab === tab.id
                    ? 'bg-indigo-600 text-white'
                    : 'bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handlePublishConfig}
            disabled={savingConfig || !dirty}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              dirty
                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                : 'bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            {savingConfig ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            <span>{dirty ? 'Save & Push Changes Live' : 'All Changes Live'}</span>
          </button>
        </div>

        {/* TAB 1: LAUNCH MODE & FREE VS PAID FEATURE MATRIX */}
        {activeTab === 'features' && config && (
          <div className="space-y-6">
            {/* Launch Mode Selector */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-display text-base font-bold">
                    1. Global Release & Monetization Mode
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Launch free today to build traction, then flip to Freemium in 1 click without
                    redeploying.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => applyFeaturePreset('all-free')}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Preset: Launch All-Free
                  </button>
                  <button
                    type="button"
                    onClick={() => applyFeaturePreset('recommended-freemium')}
                    className="px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/40"
                  >
                    Preset: Recommended Freemium
                  </button>
                  <button
                    type="button"
                    onClick={() => applyFeaturePreset('strict-pro')}
                    className="px-2.5 py-1.5 rounded-lg border border-amber-200 dark:border-amber-800 text-[11px] font-medium text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                  >
                    Preset: Strict Pro Gate
                  </button>
                </div>
              </div>

              <div className="auto-grid">
                {(
                  [
                    {
                      mode: 'free-beta' as LaunchMode,
                      title: 'Free Beta Launch (Recommended Now)',
                      desc: 'Every enabled feature works free for all users while collecting real traction & feedback.',
                    },
                    {
                      mode: 'freemium' as LaunchMode,
                      title: 'Freemium (Free + Paid Enforced)',
                      desc: 'Free users access Free features; Paid features show the live Pro Upgrade Gate immediately.',
                    },
                    {
                      mode: 'invite-only' as LaunchMode,
                      title: 'Invite-Only / VIP Beta',
                      desc: 'Paid features are locked to manually approved Pro/Enterprise users in the User Access tab.',
                    },
                  ] as const
                ).map((item) => {
                  const selected = config.launchMode === item.mode;
                  return (
                    <button
                      key={item.mode}
                      type="button"
                      onClick={() =>
                        updateDraft((prev) => ({ ...prev, launchMode: item.mode }))
                      }
                      className={`text-left p-4 rounded-xl border transition-all ${
                        selected
                          ? 'border-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/30'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {item.title}
                        </span>
                        {selected && <CheckCircle2 className="w-4 h-4 text-indigo-600 shrink-0" />}
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Launch / Beta Banner Message
                  </label>
                  <input
                    type="text"
                    value={config.launchBannerText}
                    onChange={(e) =>
                      updateDraft((prev) => ({ ...prev, launchBannerText: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2.5 text-xs font-medium cursor-pointer py-2">
                    <input
                      type="checkbox"
                      checked={config.showPricingInApp}
                      onChange={(e) =>
                        updateDraft((prev) => ({ ...prev, showPricingInApp: e.target.checked }))
                      }
                      className="rounded border-slate-300 text-indigo-600"
                    />
                    <span>Show &ldquo;Plans &amp; Pricing&rdquo; button in user app</span>
                  </label>
                </div>
              </div>
            </div>

            {/* Per-Feature Free vs Paid Adaptive Control Grid (Zero Horizontal Scroll) */}
            <section className="space-y-4">
              {/* Section Header + Responsive Filter Toolbar */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      2. Per-Feature Access Control (Free vs. Paid Version)
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                      Enable or disable each module independently for Free and Paid (Pro) plans. Turning both off disables the feature globally.
                    </p>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono-num shrink-0">
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{featureList.length}</span> modules
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">{freeCount} Free</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span className="text-indigo-600 dark:text-indigo-400 font-medium">{paidCount} Paid</span>
                    {pausedCount > 0 && (
                      <>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className="text-rose-600 dark:text-rose-400 font-medium">{pausedCount} Off</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-col lg:flex-row lg:items-center gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                  {/* Search input */}
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={featureSearch}
                      onChange={(e) => setFeatureSearch(e.target.value)}
                      placeholder="Search feature modules..."
                      aria-label="Search feature modules"
                      className="w-full pl-8 pr-8 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                    />
                    {featureSearch && (
                      <button
                        type="button"
                        onClick={() => setFeatureSearch('')}
                        aria-label="Clear feature search"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Status / Tier Segmented Filter (2x2 on narrow mobile, single row on sm+) */}
                  <div className="grid grid-cols-2 sm:inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 gap-1">
                    {(
                      [
                        { id: 'all', label: 'All', count: featureList.length },
                        { id: 'free', label: 'Free On', count: freeCount },
                        { id: 'paid', label: 'Paid On', count: paidCount },
                        { id: 'paused', label: 'Off', count: pausedCount },
                      ] as const
                    ).map((opt) => {
                      const active = featureFilter === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFeatureFilter(opt.id)}
                          className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap text-center font-mono-num ${
                            active
                              ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                          }`}
                        >
                          {opt.label} <span className="opacity-65">({opt.count})</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Category Selector */}
                  <select
                    value={featureCategory}
                    onChange={(e) => setFeatureCategory(e.target.value)}
                    aria-label="Filter features by category"
                    className="w-full lg:w-48 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 focus:border-indigo-500"
                  >
                    <option value="all">All Categories</option>
                    {featureCategories.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Adaptive Card Grid — Independent Free & Paid switches per module, zero bottom scroll */}
              {filteredFeatures.length > 0 ? (
                <div className="auto-grid">
                  {filteredFeatures.map((feat) => {
                    const freeOn = isFreeOn(feat);
                    const paidOn = isPaidOn(feat);
                    const anyOn = freeOn || paidOn;
                    const statusLabel =
                      freeOn && paidOn
                        ? 'All Plans'
                        : paidOn
                          ? 'Paid Only'
                          : freeOn
                            ? 'Free Only'
                            : 'Disabled';
                    const statusTone =
                      freeOn && paidOn
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : paidOn
                          ? 'text-indigo-700 dark:text-indigo-400'
                          : freeOn
                            ? 'text-teal-700 dark:text-teal-400'
                            : 'text-rose-700 dark:text-rose-400';

                    return (
                      <div
                        key={feat.key}
                        className={`rounded-xl border p-4 flex flex-col justify-between gap-4 transition-colors ${
                          anyOn
                            ? 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                            : 'bg-slate-100/70 dark:bg-slate-900/50 border-slate-200/80 dark:border-slate-800/70'
                        }`}
                      >
                        {/* Top Category & Derived Availability Label */}
                        <div className="space-y-2 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                              {feat.category}
                            </span>
                            <span className={`text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 ${statusTone}`}>
                              {anyOn ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                              {statusLabel}
                            </span>
                          </div>

                          <div className="min-w-0">
                            <h3
                              className={`text-sm font-semibold leading-snug ${
                                anyOn
                                  ? 'text-slate-900 dark:text-slate-100'
                                  : 'text-slate-500 dark:text-slate-400 line-through decoration-slate-400/60'
                              }`}
                            >
                              {feat.label}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                              {feat.description}
                            </p>
                          </div>
                        </div>

                        {/* Independent Free & Paid Toggle Controls */}
                        <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={freeOn}
                            aria-label={`${feat.label} Free plan access`}
                            onClick={() => toggleFeaturePlan(feat.key, 'free')}
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                              freeOn
                                ? 'border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <span className="truncate">Free</span>
                            <span
                              className={`relative inline-flex h-4.5 w-8 shrink-0 items-center rounded-full transition-colors ${
                                freeOn
                                  ? 'bg-emerald-600 dark:bg-emerald-500'
                                  : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform ${
                                  freeOn ? 'translate-x-4' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                          </button>

                          <button
                            type="button"
                            role="switch"
                            aria-checked={paidOn}
                            aria-label={`${feat.label} Paid plan access`}
                            onClick={() => toggleFeaturePlan(feat.key, 'paid')}
                            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                              paidOn
                                ? 'border-indigo-200 dark:border-indigo-900/70 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-800 dark:text-indigo-300'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 text-slate-500 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                            }`}
                          >
                            <span className="truncate">Paid</span>
                            <span
                              className={`relative inline-flex h-4.5 w-8 shrink-0 items-center rounded-full transition-colors ${
                                paidOn
                                  ? 'bg-indigo-600 dark:bg-indigo-500'
                                  : 'bg-slate-300 dark:bg-slate-700'
                              }`}
                            >
                              <span
                                className={`inline-block h-3 w-3 transform rounded-full bg-white shadow-xs transition-transform ${
                                  paidOn ? 'translate-x-4' : 'translate-x-0.5'
                                }`}
                              />
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                    No feature modules match your current filters
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Try clearing the search query or switching back to all tiers and categories.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setFeatureSearch('');
                      setFeatureFilter('all');
                      setFeatureCategory('all');
                    }}
                    className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    Reset Filters
                  </button>
                </div>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: QUOTAS & PRICING STUDIO */}
        {activeTab === 'plans' && config && (
          <div className="auto-grid">
            {(['free', 'pro', 'enterprise'] as PlanTier[]).map((tierKey) => {
              const plan = config.plans[tierKey];
              const setPlanField = <K extends keyof typeof plan>(field: K, value: (typeof plan)[K]) => {
                updateDraft((prev) => ({
                  ...prev,
                  plans: {
                    ...prev.plans,
                    [tierKey]: { ...prev.plans[tierKey], [field]: value },
                  },
                }));
              };

              return (
                <div
                  key={tierKey}
                  className={`bg-white dark:bg-[#111827] border rounded-xl p-5 space-y-4 ${
                    tierKey === 'pro'
                      ? 'border-indigo-500/70 shadow-xs'
                      : 'border-slate-200 dark:border-slate-800'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                      {tierKey} Tier
                    </span>
                    <span className="text-[11px] text-slate-400">Use -1 for Unlimited</span>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Plan Display Name
                      </label>
                      <input
                        type="text"
                        value={plan.name}
                        onChange={(e) => setPlanField('name', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Tagline
                      </label>
                      <input
                        type="text"
                        value={plan.tagline}
                        onChange={(e) => setPlanField('tagline', e.target.value)}
                        className="w-full px-3 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                      />
                    </div>

                    {tierKey !== 'free' && (
                      <div className="grid grid-cols-3 gap-2">
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-1">
                            USD ($/mo)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={plan.priceUsdMonthly}
                            onChange={(e) => setPlanField('priceUsdMonthly', Number(e.target.value))}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-1">
                            INR (₹/mo)
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={plan.priceInrMonthly}
                            onChange={(e) => setPlanField('priceInrMonthly', Number(e.target.value))}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-1">
                            Annual % Off
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={80}
                            value={plan.annualDiscountPct}
                            onChange={(e) => setPlanField('annualDiscountPct', Number(e.target.value))}
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                          />
                        </div>
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-medium text-slate-500 mb-1">
                          Max Workspaces
                        </label>
                        <input
                          type="number"
                          min={-1}
                          value={plan.maxWorkspaces}
                          onChange={(e) => setPlanField('maxWorkspaces', Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-slate-500 mb-1">
                          Daily AI Reframes
                        </label>
                        <input
                          type="number"
                          min={-1}
                          value={plan.dailyAiReframes}
                          onChange={(e) => setPlanField('dailyAiReframes', Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-slate-500 mb-1">
                          Custom Roadmaps/mo
                        </label>
                        <input
                          type="number"
                          min={-1}
                          value={plan.monthlyCustomRoadmaps}
                          onChange={(e) =>
                            setPlanField('monthlyCustomRoadmaps', Number(e.target.value))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-slate-500 mb-1">
                          Mock Interviews/mo
                        </label>
                        <input
                          type="number"
                          min={-1}
                          value={plan.monthlyMockInterviews}
                          onChange={(e) =>
                            setPlanField('monthlyMockInterviews', Number(e.target.value))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-slate-500 mb-1">
                          ATS Scans/mo
                        </label>
                        <input
                          type="number"
                          min={-1}
                          value={plan.monthlyAtsScans}
                          onChange={(e) => setPlanField('monthlyAtsScans', Number(e.target.value))}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-medium text-slate-500 mb-1">
                          Portfolio Projects
                        </label>
                        <input
                          type="number"
                          min={-1}
                          value={plan.maxPortfolioProjects}
                          onChange={(e) =>
                            setPlanField('maxPortfolioProjects', Number(e.target.value))
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                        />
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={plan.proModeEnabled}
                          onChange={(e) => setPlanField('proModeEnabled', e.target.checked)}
                        />
                        <span>Pro Mode shortcuts & custom weight sliders</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={plan.cloudSyncEnabled}
                          onChange={(e) => setPlanField('cloudSyncEnabled', e.target.checked)}
                        />
                        <span>Cross-device Cloud Sync</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={plan.prioritySupport}
                          onChange={(e) => setPlanField('prioritySupport', e.target.checked)}
                        />
                        <span>Priority Admin Support</span>
                      </label>
                    </div>

                    <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                      <div>
                        <label className="block text-[10px] font-medium text-slate-500 mb-1">
                          CTA Button Text
                        </label>
                        <input
                          type="text"
                          value={plan.ctaLabel}
                          onChange={(e) => setPlanField('ctaLabel', e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                        />
                      </div>
                      {tierKey !== 'free' && (
                        <div>
                          <label className="block text-[10px] font-medium text-slate-500 mb-1">
                            Payment / Checkout Link (Stripe, Razorpay, or mailto:)
                          </label>
                          <input
                            type="text"
                            value={plan.upgradeUrl}
                            onChange={(e) => setPlanField('upgradeUrl', e.target.value)}
                            placeholder="https://buy.stripe.com/... or mailto:..."
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* TAB 3: USER ACCESS & PLAN OVERRIDES */}
        {activeTab === 'users' && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <form
              onSubmit={handleAddUserOverride}
              className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5 h-fit"
            >
              <h2 className="font-display text-sm font-bold flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-indigo-500" />
                Assign User Version / Tier
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Upgrade any user email to Pro/Enterprise, grant bonus AI credits, or pause access in
                real time.
              </p>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  User Email *
                </label>
                <input
                  type="email"
                  required
                  value={newUserEmail}
                  onChange={(e) => setNewUserEmail(e.target.value)}
                  placeholder="user@company.com"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="Optional user name"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Plan Tier
                  </label>
                  <select
                    value={newUserTier}
                    onChange={(e) => setNewUserTier(e.target.value as PlanTier)}
                    className="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    <option value="free">Free</option>
                    <option value="pro">Paid Pro</option>
                    <option value="enterprise">Enterprise</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                    Account Status
                  </label>
                  <select
                    value={newUserStatus}
                    onChange={(e) => setNewUserStatus(e.target.value as 'active' | 'suspended')}
                    className="w-full px-2.5 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Bonus AI Credits
                </label>
                <input
                  type="number"
                  min={0}
                  value={newUserCredits}
                  onChange={(e) => setNewUserCredits(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono-num"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Admin Note
                </label>
                <input
                  type="text"
                  value={newUserNote}
                  onChange={(e) => setNewUserNote(e.target.value)}
                  placeholder="e.g. Early Adopter / Paid via UPI"
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>
              <button
                type="submit"
                disabled={savingUser}
                className="w-full py-2 px-3 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5"
              >
                {savingUser ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                <span>Save User Plan Override</span>
              </button>
            </form>

            <div className="lg:col-span-2 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-4 sm:px-5 py-4 border-b border-slate-200 dark:border-slate-800">
                <h2 className="font-display text-sm font-bold">
                  Active User Plan Assignments ({dashboard?.userOverrides.length ?? 0})
                </h2>
              </div>
              {dashboard?.userOverrides && dashboard.userOverrides.length > 0 ? (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {dashboard.userOverrides.map((u) => (
                    <div
                      key={u.email}
                      className="px-4 sm:px-5 py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-900/30"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className="font-semibold text-xs text-slate-900 dark:text-slate-100 truncate">
                            {u.displayName}
                          </span>
                          <span
                            className={`text-[11px] font-semibold ${
                              u.status === 'active'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            · {u.status === 'active' ? 'Active' : u.status}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 break-all">{u.email}</div>
                        {u.note && <div className="text-[11px] text-slate-400 mt-0.5">{u.note}</div>}
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 sm:shrink-0">
                        <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                          +{u.bonusAiCredits} credits
                        </span>
                        <select
                          value={u.tier}
                          aria-label={`Plan tier for ${u.email}`}
                          onChange={(e) =>
                            handleQuickTierChange(
                              u.email,
                              e.target.value as PlanTier,
                              u.status,
                              u.bonusAiCredits,
                              u.displayName,
                              u.note
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                        >
                          <option value="free">Free</option>
                          <option value="pro">Pro</option>
                          <option value="enterprise">Enterprise</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => handleRemoveUserOverride(u.email)}
                          className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors"
                          title="Remove override"
                          aria-label={`Remove plan override for ${u.email}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="px-5 py-8 text-center text-xs text-slate-400">
                  No user overrides configured yet. All users follow the default launch mode.
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 4: AI SUPPORT AGENT CONFIG & LIVE TICKET INBOX */}
        {activeTab === 'support' && config && (
          <div className="space-y-6">
            {/* Live Support Tickets Inbox */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-bold flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-indigo-500" />
                    Live AI Support Conversations & Admin Escalations
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Monitor queries answered by your AI Support Agent and jump in with live Admin
                    replies anytime.
                  </p>
                </div>
                <div className="flex gap-1 text-[11px]">
                  {(['all', 'escalated', 'ai-resolved', 'admin-replied'] as const).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setTicketFilter(f)}
                      className={`px-2.5 py-1 rounded-lg font-medium capitalize ${
                        ticketFilter === f
                          ? 'bg-indigo-600 text-white'
                          : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {f.replace('-', ' ')}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 min-h-[clamp(260px,42dvh,420px)]">
                {/* Ticket List */}
                <div className="min-w-0 border-b lg:border-b-0 lg:border-r border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 max-h-[var(--panel-max-h)] overflow-y-auto">
                  {filteredTickets.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTicketId(t.id)}
                      className={`w-full text-left p-4 transition-colors ${
                        selectedTicket?.id === t.id
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                          : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate">{t.userName}</span>
                        <span
                          className={`text-[10px] font-semibold px-1.5 py-0.5 rounded uppercase ${
                            t.status === 'escalated'
                              ? 'bg-amber-100 dark:bg-amber-950 text-amber-700 dark:text-amber-300'
                              : t.status === 'admin-replied'
                                ? 'bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300'
                                : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate mt-1">
                        {t.subject}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1 flex items-center justify-between">
                        <span>{t.userEmail}</span>
                        <span>{t.messages.length} msg(s)</span>
                      </div>
                    </button>
                  ))}
                  {filteredTickets.length === 0 && (
                    <div className="p-8 text-center text-xs text-slate-400">
                      No support conversations in this filter yet.
                    </div>
                  )}
                </div>

                {/* Selected Ticket Thread & Direct Admin Reply */}
                <div className="lg:col-span-2 min-w-0 flex flex-col">
                  {selectedTicket ? (
                    <>
                      <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50/60 dark:bg-slate-900/40">
                        <div>
                          <div className="text-xs font-bold">{selectedTicket.subject}</div>
                          <div className="text-[11px] text-slate-500">
                            {selectedTicket.userName} ({selectedTicket.userEmail}) · Tier:{' '}
                            <strong className="uppercase">{selectedTicket.userTier}</strong> · Route:{' '}
                            {selectedTicket.currentRoute}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleTicketStatusUpdate(
                              selectedTicket.id,
                              selectedTicket.status === 'closed' ? 'open' : 'closed'
                            )
                          }
                          className="px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 text-[11px] font-medium"
                        >
                          {selectedTicket.status === 'closed' ? 'Reopen' : 'Mark Closed'}
                        </button>
                      </div>

                      <div className="flex-1 p-4 space-y-3 max-h-[clamp(220px,38dvh,440px)] overflow-y-auto">
                        {selectedTicket.messages.map((m) => (
                          <div
                            key={m.id}
                            className={`p-3 rounded-xl text-xs max-w-[85%] ${
                              m.sender === 'user'
                                ? 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100'
                                : m.sender === 'admin'
                                  ? 'ml-auto bg-indigo-600 text-white'
                                  : 'ml-auto bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-slate-800 dark:text-slate-200'
                            }`}
                          >
                            <div className="text-[10px] font-semibold opacity-75 mb-1">
                              {m.senderName} ({m.sender.toUpperCase()})
                            </div>
                            <p className="whitespace-pre-wrap leading-relaxed">{m.text}</p>
                          </div>
                        ))}
                      </div>

                      <form
                        onSubmit={handleSendAdminReply}
                        className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2"
                      >
                        <input
                          type="text"
                          value={replyDraft}
                          onChange={(e) => setReplyDraft(e.target.value)}
                          placeholder="Type a direct Admin reply (sent live to user's Support Widget)..."
                          className="flex-1 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                        />
                        <button
                          type="submit"
                          disabled={sendingReply || !replyDraft.trim()}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-xs font-semibold"
                        >
                          {sendingReply ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Send className="w-3.5 h-3.5" />
                          )}
                          Reply
                        </button>
                      </form>
                    </>
                  ) : (
                    <div className="flex-1 flex items-center justify-center text-xs text-slate-400 p-8">
                      Select a support conversation to inspect messages and reply directly.
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* AI Support Agent Behavior & Knowledge Base Editor */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-sm font-bold flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-indigo-500" />
                  AI Support Agent Configuration & Custom FAQs
                </h2>
                <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={config.supportAgent.enabled}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        supportAgent: { ...prev.supportAgent, enabled: e.target.checked },
                      }))
                    }
                  />
                  <span>Agent Active</span>
                </label>
              </div>

              <div className="auto-grid-sm">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Agent Display Name
                  </label>
                  <input
                    type="text"
                    value={config.supportAgent.agentName}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        supportAgent: { ...prev.supportAgent, agentName: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Response Tone
                  </label>
                  <select
                    value={config.supportAgent.tone}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        supportAgent: {
                          ...prev.supportAgent,
                          tone: e.target.value as PlatformConfig['supportAgent']['tone'],
                        },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    <option value="friendly-concise">Friendly & Concise</option>
                    <option value="technical-expert">Technical Solutions Engineer</option>
                    <option value="executive-support">Executive Customer Success</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Escalation Support Email
                  </label>
                  <input
                    type="email"
                    value={config.supportAgent.supportEmail}
                    onChange={(e) =>
                      updateDraft((prev) => ({
                        ...prev,
                        supportAgent: { ...prev.supportAgent, supportEmail: e.target.value },
                      }))
                    }
                    className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Welcome Greeting
                </label>
                <textarea
                  rows={2}
                  value={config.supportAgent.welcomeMessage}
                  onChange={(e) =>
                    updateDraft((prev) => ({
                      ...prev,
                      supportAgent: { ...prev.supportAgent, welcomeMessage: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              {/* Custom FAQs */}
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                <div className="text-xs font-semibold">Custom Knowledge Base FAQs</div>
                {config.supportAgent.customFaqs.map((faq) => (
                  <div
                    key={faq.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-slate-100">
                        Q: {faq.question}
                      </div>
                      <div className="text-slate-600 dark:text-slate-400 mt-0.5">
                        A: {faq.answer}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        updateDraft((prev) => ({
                          ...prev,
                          supportAgent: {
                            ...prev.supportAgent,
                            customFaqs: prev.supportAgent.customFaqs.filter((f) => f.id !== faq.id),
                          },
                        }))
                      }
                      className="p-1 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                <div className="grid grid-cols-1 md:grid-cols-5 gap-2 pt-2">
                  <input
                    type="text"
                    value={newFaqQ}
                    onChange={(e) => setNewFaqQ(e.target.value)}
                    placeholder="New FAQ question..."
                    className="md:col-span-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <input
                    type="text"
                    value={newFaqA}
                    onChange={(e) => setNewFaqA(e.target.value)}
                    placeholder="Official answer for AI Support Agent..."
                    className="md:col-span-2 px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newFaqQ.trim() || !newFaqA.trim()) return;
                      updateDraft((prev) => ({
                        ...prev,
                        supportAgent: {
                          ...prev.supportAgent,
                          customFaqs: [
                            ...prev.supportAgent.customFaqs,
                            {
                              id: `faq_${Date.now().toString(36)}`,
                              question: newFaqQ.trim(),
                              answer: newFaqA.trim(),
                            },
                          ],
                        },
                      }));
                      setNewFaqQ('');
                      setNewFaqA('');
                    }}
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add FAQ
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: OWNER-ONLY QA REPORTS & DATED EXCEL WORKBOOK */}
        {activeTab === 'qa-reports' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-base font-bold flex items-center gap-2">
                    <FileSpreadsheet className="w-4 h-4 text-emerald-500" />
                    Private Master QA Excel Workbook (.xlsx)
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                    Exclusively accessible inside this owner-authenticated Admin Portal (never exposed to regular user accounts). Every test run automatically updates all 9 sheets with the execution date and appends an entry to the <strong>Test Run History</strong> sheet.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={!token || qaRunning}
                    onClick={async () => {
                      if (!token) return;
                      setQaRunning(true);
                      try {
                        const updated = await triggerPortalQaWorkbookRun(token);
                        setQaMeta(updated);
                        flashNotice(
                          `QA Suite completed (${updated.latestSummary?.passRate || '100%'}) and updated Excel workbook for ${updated.lastRunDate}.`
                        );
                      } catch (err) {
                        flashNotice(
                          err instanceof Error ? err.message : 'Failed to execute QA suite.',
                          'error'
                        );
                      } finally {
                        setQaRunning(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 text-xs font-semibold hover:bg-indigo-100 dark:hover:bg-indigo-950/70 disabled:opacity-50"
                  >
                    {qaRunning ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{qaRunning ? 'Running Full QA Suite…' : 'Run Live QA & Update Date'}</span>
                  </button>

                  <button
                    type="button"
                    disabled={!token || qaDownloading || !qaMeta?.available}
                    onClick={async () => {
                      if (!token) return;
                      setQaDownloading(true);
                      try {
                        const fileName = await downloadPortalQaWorkbook(token);
                        flashNotice(`Downloaded ${fileName}`);
                      } catch (err) {
                        flashNotice(
                          err instanceof Error ? err.message : 'Download failed.',
                          'error'
                        );
                      } finally {
                        setQaDownloading(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {qaDownloading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    <span>Download Excel Workbook (.xlsx)</span>
                  </button>

                  <button
                    type="button"
                    disabled={!token || docsZipDownloading}
                    onClick={async () => {
                      if (!token) return;
                      setDocsZipDownloading(true);
                      try {
                        const res = await fetch('/api/docs/download-project-bundle', {
                          headers: { Authorization: `Bearer ${token}` },
                        });
                        if (!res.ok) {
                          const errBody = (await res.json().catch(() => ({}))) as {
                            error?: string;
                          };
                          throw new Error(errBody.error || 'Failed to download Project Docs ZIP.');
                        }
                        const blob = await res.blob();
                        const url = URL.createObjectURL(blob);
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = 'PathFinder-Studio-Project-Documentation.zip';
                        document.body.appendChild(a);
                        a.click();
                        document.body.removeChild(a);
                        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
                        flashNotice('Downloaded PathFinder-Studio-Project-Documentation.zip (Admin Unlimited)');
                      } catch (err) {
                        flashNotice(
                          err instanceof Error ? err.message : 'Download failed.',
                          'error'
                        );
                      } finally {
                        setDocsZipDownloading(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50"
                  >
                    {docsZipDownloading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Archive className="w-3.5 h-3.5" />
                    )}
                    <span>Download Project Docs (.zip · Unlimited)</span>
                  </button>
                </div>
              </div>

              {qaLoading && !qaMeta ? (
                <div className="py-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Loading QA Workbook metadata…
                </div>
              ) : (
                <div className="auto-grid-sm pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Last Updated Date</div>
                    <div className="font-mono-num text-sm font-bold mt-0.5 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-indigo-500" />
                      {qaMeta?.lastRunDate || 'Not yet run'}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Latest Pass Rate</div>
                    <div className="font-mono-num text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                      {qaMeta?.latestSummary
                        ? `${qaMeta.latestSummary.passed}/${qaMeta.latestSummary.totalCases} (${qaMeta.latestSummary.passRate})`
                        : '—'}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Workbook Sheets</div>
                    <div className="font-mono-num text-sm font-bold mt-0.5">
                      {qaMeta?.sheets.length || 9} Sheets
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="text-[11px] text-slate-500">Dated File Name</div>
                    <div className="font-mono text-[11px] font-semibold mt-1 truncate" title={qaMeta?.fileName}>
                      {qaMeta?.fileName || 'PathFinder-Studio-Master-QA-Report.xlsx'}
                    </div>
                  </div>
                </div>
              )}

              {qaMeta?.sheets && (
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  <strong>Included Sheets:</strong> {qaMeta.sheets.join(' · ')}
                </div>
              )}
            </div>

            {/* Dated Test Run History (Responsive List — Zero Horizontal Scroll) */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
              <h3 className="font-display text-sm font-bold">
                Dated Test Run History ({qaMeta?.history.length ?? 0} Recorded Runs)
              </h3>
              {qaMeta && qaMeta.history.length > 0 ? (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {qaMeta.history.map((run, idx) => (
                    <div
                      key={`${run.executedAt}_${idx}`}
                      className="py-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-1.5 sm:gap-3 items-center text-xs"
                    >
                      <div className="font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                        {run.runDate}
                      </div>
                      <div className="font-mono-num text-[11px] text-slate-500 truncate" title={run.executedAt}>
                        {run.executedAt}
                      </div>
                      <div className="font-mono-num text-slate-700 dark:text-slate-300">
                        {run.passed} / {run.totalCases} passed
                      </div>
                      <div className="font-mono-num font-semibold text-emerald-600 dark:text-emerald-400">
                        {run.passRate}
                      </div>
                      <div className="font-semibold text-slate-800 dark:text-slate-200 lg:text-right">
                        {run.status}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  No dated test runs recorded yet. Click "Run Live QA & Update Date" above to generate your dated workbook.
                </p>
              )}
            </div>

            {/* Dated App Overall Status & Feature Verification Report (Admin Control Panel Only) */}
            <AdminAppStatusReportSection onNotify={flashNotice} />
          </div>
        )}

        {/* TAB 6: ADMIN ACCOUNTS */}
        {activeTab === 'accounts' && (
          <div className="auto-grid">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h2 className="font-display text-sm font-bold flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-500" />
                Owner-Only Access Enforcement
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Admin Portal registration and every admin API endpoint are strictly locked on the
                server to the verified application owner account (
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {authStatus?.ownerEmail || 'sarafudaykumar@gmail.com'}
                </span>
                ). No other users can see, register for, or call Admin Portal endpoints.
              </p>
              <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-900/60 text-[11px] text-emerald-800 dark:text-emerald-200 space-y-1">
                <div>• Verified Firebase ID Token required on every /api/admin-portal/* request</div>
                <div>• Additional session Bearer token required for management mutations</div>
                <div>• Rate-limited login &amp; scrypt-hashed owner credentials</div>
              </div>
            </div>

            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h2 className="font-display text-sm font-bold flex items-center gap-2">
                <Mail className="w-4 h-4 text-indigo-500" />
                Registered Portal Admins ({dashboard?.adminAccounts.length ?? 0})
              </h2>
              <div className="space-y-2">
                {(dashboard?.adminAccounts || []).map((acc) => (
                  <div
                    key={acc.id}
                    className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-semibold">{acc.fullName}</div>
                      <div className="text-[11px] text-slate-500">{acc.email}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold uppercase">
                      {acc.role}
                    </span>
                  </div>
                ))}
                {(!dashboard?.adminAccounts || dashboard.adminAccounts.length === 0) && (
                  <p className="text-xs text-slate-500">
                    Currently authenticated via Owner Master Passcode (`ADMIN_PASSCODE`). Register an
                    Email + Password account on the left if you also want named co-admin logins.
                  </p>
                )}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
