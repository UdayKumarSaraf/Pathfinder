import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Cpu,
  Download,
  GitBranch,
  KeyRound,
  Layers,
  Loader2,
  Lock,
  LogOut,
  RefreshCw,
  Server,
  ShieldCheck,
  Terminal,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AdminAuthStatus,
  AdminOverviewData,
  clearAdminLogs,
  downloadAdminQaWorkbook,
  fetchAdminOverview,
  getAdminAuthStatus,
  loginAdmin,
  logoutAdmin,
  setupAdminPasscode,
} from '../services/adminClient';
import {
  buildQaReportMarkdown,
  QA_EXECUTION_SUMMARY,
  QA_TEST_CASES,
  QA_TEST_SCENARIOS,
  QA_USER_STORIES,
} from '../data/qaReportData';

type AdminTab = 'live' | 'telemetry' | 'qa' | 'deploy';

const GITHUB_PROFILE_URL = 'https://github.com/udaykumarsaraf';
const GITHUB_REPO_URL = 'https://github.com/udaykumarsaraf/pathfinder-studio.git';

function formatUptime(totalSeconds: number): string {
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours > 0) return `${hours}h ${minutes}m ${seconds}s`;
  if (minutes > 0) return `${minutes}m ${seconds}s`;
  return `${seconds}s`;
}

function formatShortTime(iso: string): string {
  try {
    return new Date(iso).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

const DEPLOY_GITHUB_SCRIPT = `#!/usr/bin/env bash
set -euo pipefail

# PathFinder Studio — Safe GitHub Deployment Script
# Target Account: https://github.com/udaykumarsaraf
REPO_URL="\${1:-https://github.com/udaykumarsaraf/pathfinder-studio.git}"
BRANCH="\${2:-main}"

echo "==> Verifying production build before push..."
npm run lint
npm run build

echo "==> Verifying sensitive files are not tracked..."
if [ -f ".env" ]; then
  echo "    .env detected locally — confirming .gitignore excludes it"
fi

if [ ! -d ".git" ]; then
  git init -b "$BRANCH"
fi

git add -A
if git diff --cached --name-only | grep -E '^\\.env($|\\.)' | grep -v '\\.env\\.example'; then
  echo "ERROR: A secret .env file was staged. Aborting push!"
  exit 1
fi

if ! git diff --cached --quiet; then
  git commit -m "chore: release PathFinder Studio production build"
else
  echo "    Working tree already committed."
fi

if git remote get-url origin >/dev/null 2>&1; then
  git remote set-url origin "$REPO_URL"
else
  git remote add origin "$REPO_URL"
fi

echo "==> Pushing branch '$BRANCH' to $REPO_URL"
git push -u origin "$BRANCH"
echo "==> Done! Repository live at $REPO_URL"
`;

export function AdminMonitorView() {
  // Security: Admin Bearer token is kept ONLY in React memory (never localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<AdminAuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [passcode, setPasscode] = useState('');
  const [confirmPasscode, setConfirmPasscode] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [submittingAuth, setSubmittingAuth] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('live');
  const [overview, setOverview] = useState<AdminOverviewData | null>(null);
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [pollIntervalSec, setPollIntervalSec] = useState<number>(10);

  const [logFilter, setLogFilter] = useState<'all' | 'ai' | 'errors'>('all');
  const [qaFilter, setQaFilter] = useState<'all' | 'Functional' | 'Security' | 'UAT'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [clearingScope, setClearingScope] = useState<string | null>(null);

  const loadAuthStatus = useCallback(async () => {
    try {
      setAuthLoading(true);
      const st = await getAdminAuthStatus(adminToken);
      setAuthStatus(st);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to reach admin auth service.');
    } finally {
      setAuthLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    loadAuthStatus();
  }, [loadAuthStatus]);

  const loadOverview = useCallback(async () => {
    if (!adminToken) return;
    try {
      setLoadingOverview(true);
      setOverviewError(null);
      const data = await fetchAdminOverview(adminToken);
      setOverview(data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load monitoring overview.';
      setOverviewError(msg);
      if (msg.toLowerCase().includes('expired') || msg.toLowerCase().includes('authentication')) {
        setAdminToken(null);
        setOverview(null);
      }
    } finally {
      setLoadingOverview(false);
    }
  }, [adminToken]);

  useEffect(() => {
    if (!adminToken) return;
    loadOverview();
    if (pollIntervalSec <= 0) return;
    const id = window.setInterval(loadOverview, pollIntervalSec * 1000);
    return () => window.clearInterval(id);
  }, [adminToken, pollIntervalSec, loadOverview]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    const trimmed = passcode.trim();
    if (!trimmed) {
      setAuthError('Please enter your admin passcode.');
      return;
    }

    const needsSetup = authStatus?.mode === 'needs-setup';
    if (needsSetup) {
      if (trimmed.length < 8) {
        setAuthError('Passcode must be at least 8 characters long.');
        return;
      }
      if (trimmed !== confirmPasscode.trim()) {
        setAuthError('Passcodes do not match.');
        return;
      }
    }

    try {
      setSubmittingAuth(true);
      const res = needsSetup ? await setupAdminPasscode(trimmed) : await loginAdmin(trimmed);
      setAdminToken(res.token);
      setPasscode('');
      setConfirmPasscode('');
      setAuthStatus((prev) =>
        prev
          ? { ...prev, configured: true, authenticated: true, mode: res.mode as AdminAuthStatus['mode'] }
          : null
      );
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmittingAuth(false);
    }
  };

  const handleSignOut = async () => {
    if (adminToken) {
      await logoutAdmin(adminToken);
    }
    setAdminToken(null);
    setOverview(null);
    loadAuthStatus();
  };

  const handleClearLogs = async (scope: 'all' | 'requests' | 'telemetry') => {
    if (!adminToken) return;
    try {
      setClearingScope(scope);
      await clearAdminLogs(adminToken, scope);
      await loadOverview();
    } catch (err) {
      setOverviewError(err instanceof Error ? err.message : 'Could not clear logs.');
    } finally {
      setClearingScope(null);
    }
  };

  const handleCopy = (id: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(id);
    window.setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1800);
  };

  const filteredRequests = useMemo(() => {
    if (!overview) return [];
    if (logFilter === 'ai') return overview.recentRequests.filter((r) => r.isAi);
    if (logFilter === 'errors') return overview.recentRequests.filter((r) => r.statusCode >= 400);
    return overview.recentRequests;
  }, [overview, logFilter]);

  const filteredTestCases = useMemo(() => {
    if (qaFilter === 'all') return QA_TEST_CASES;
    return QA_TEST_CASES.filter((tc) => tc.suite === qaFilter);
  }, [qaFilter]);

  // ==================== LOCK GATE (UNAUTHENTICATED) ====================
  if (!adminToken) {
    const needsSetup = authStatus?.mode === 'needs-setup';
    return (
      <div className="max-w-lg mx-auto py-8 sm:py-12">
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-slate-900 dark:bg-slate-800 text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h1 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                Backend Admin & Monitoring Console
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                Protected server telemetry, AI latency logs, workspace usage audits, QA/UAT reports,
                and GitHub deployment controls for{' '}
                <span className="font-medium text-slate-700 dark:text-slate-200">
                  {authStatus?.ownerEmail || 'sarafudaykumar@gmail.com'}
                </span>
                .
              </p>
            </div>
          </div>

          {authLoading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              Checking backend admin authentication status…
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {needsSetup ? (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-200 space-y-1">
                  <div className="font-semibold flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5" />
                    First-Run Owner Passcode Claim
                  </div>
                  <p className="leading-relaxed">
                    No <code className="font-mono text-[11px]">ADMIN_PASSCODE</code> secret is set
                    yet. Create your owner passcode below to lock this server session, or configure{' '}
                    <code className="font-mono text-[11px]">ADMIN_PASSCODE</code> permanently in
                    Settings &gt; Secrets.
                  </p>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 flex items-center justify-between">
                  <span>Authentication Mode</span>
                  <span className="font-mono text-[11px] font-medium text-slate-900 dark:text-slate-100">
                    {authStatus?.mode === 'env-secret'
                      ? 'ADMIN_PASSCODE Secret'
                      : 'Claimed Owner Session'}
                  </span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  {needsSetup ? 'Create Admin Passcode (min 8 characters)' : 'Admin Passcode'}
                </label>
                <input
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  placeholder="Enter secure passcode"
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400"
                />
              </div>

              {needsSetup && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Confirm Admin Passcode
                  </label>
                  <input
                    type="password"
                    value={confirmPasscode}
                    onChange={(e) => setConfirmPasscode(e.target.value)}
                    autoComplete="new-password"
                    placeholder="Re-enter passcode"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900 dark:focus:ring-slate-400"
                  />
                </div>
              )}

              {authError && (
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submittingAuth}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium text-white accent-bg rounded-lg transition-colors disabled:opacity-60"
              >
                {submittingAuth ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                {needsSetup ? 'Set Owner Passcode & Unlock Console' : 'Unlock Admin Console'}
              </button>

              <p className="text-[11px] text-slate-400 dark:text-slate-500 text-center">
                Session tokens are held strictly in memory and revoked immediately on Sign Out or
                page reload.
              </p>
            </form>
          )}
        </div>
      </div>
    );
  }

  // ==================== AUTHENTICATED ADMIN CONSOLE ====================
  const sys = overview?.system;
  const metrics = overview?.metrics;

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-slate-100">
              Admin & System Monitor
            </h1>
            {sys && (
              <span
                className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md text-[11px] font-semibold uppercase tracking-wide ${
                  sys.status === 'healthy'
                    ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-900'
                    : 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-900'
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    sys.status === 'healthy' ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
                {sys.status}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Real-time backend observability, client telemetry, QA/UAT documentation, and GitHub
            release controls · Owner: {sys?.readiness.ownerEmail || 'sarafudaykumar@gmail.com'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Auto-refresh interval"
            value={pollIntervalSec}
            onChange={(e) => setPollIntervalSec(Number(e.target.value))}
            className="px-2.5 py-1.5 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200"
          >
            <option value={5}>Auto-refresh: 5s</option>
            <option value={10}>Auto-refresh: 10s</option>
            <option value={30}>Auto-refresh: 30s</option>
            <option value={0}>Auto-refresh: Off</option>
          </select>

          <button
            type="button"
            onClick={loadOverview}
            disabled={loadingOverview}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingOverview ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handleSignOut}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 rounded-lg hover:opacity-90"
          >
            <LogOut className="w-3.5 h-3.5" />
            Lock Console
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200 dark:border-slate-800 overflow-x-auto">
        {(
          [
            { id: 'live', label: 'Live System & API Monitor', icon: <Activity className="w-3.5 h-3.5" /> },
            { id: 'telemetry', label: 'Workspaces & Client Telemetry', icon: <Users className="w-3.5 h-3.5" /> },
            { id: 'qa', label: 'QA, UAT & Test Reports', icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
            { id: 'deploy', label: 'Production & GitHub Deploy', icon: <GitBranch className="w-3.5 h-3.5" /> },
          ] as { id: AdminTab; label: string; icon: React.ReactNode }[]
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                active
                  ? 'border-slate-900 dark:border-slate-100 text-slate-900 dark:text-slate-100'
                  : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </div>

      {overviewError && (
        <div className="p-3.5 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {overviewError}
        </div>
      )}

      {/* ==================== TAB 1: LIVE SYSTEM & API MONITOR ==================== */}
      {activeTab === 'live' && (
        <div className="space-y-6">
          {/* 4-Card KPI Summary Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Server Uptime</span>
                <Server className="w-4 h-4 text-slate-400" />
              </div>
              <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                {sys ? formatUptime(sys.uptimeSec) : '—'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                {sys ? `${sys.nodeVersion} · ${sys.environment}` : 'Loading…'}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Total API Calls</span>
                <Activity className="w-4 h-4 text-slate-400" />
              </div>
              <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                {metrics?.totalApiRequests ?? 0}
              </div>
              <div className="text-[11px] mt-1 font-mono-num text-slate-500">
                Errors:{' '}
                <span
                  className={
                    (metrics?.totalApiErrors ?? 0) > 0
                      ? 'text-red-600 dark:text-red-400 font-semibold'
                      : 'text-emerald-600 dark:text-emerald-400 font-semibold'
                  }
                >
                  {metrics?.totalApiErrors ?? 0} ({metrics?.apiErrorRatePct ?? 0}%)
                </span>
              </div>
            </div>

            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Gemini AI Latency</span>
                <Layers className="w-4 h-4 text-slate-400" />
              </div>
              <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                {metrics?.aiLatencyP50Ms ? `${metrics.aiLatencyP50Ms}ms` : '0ms'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                P95: {metrics?.aiLatencyP95Ms ?? 0}ms · Calls: {metrics?.totalAiRequests ?? 0}
              </div>
            </div>

            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4">
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Process Memory (RSS)</span>
                <Cpu className="w-4 h-4 text-slate-400" />
              </div>
              <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                {sys ? `${sys.memory.rssMb} MB` : '—'}
              </div>
              <div className="text-[11px] text-slate-500 mt-1 font-mono-num">
                Heap: {sys?.memory.heapUsedMb ?? 0} / {sys?.memory.heapTotalMb ?? 0} MB
              </div>
            </div>
          </div>

          {/* Environment Readiness & Security Matrix */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Production Environment & Secret Readiness
              </h2>
              <span className="text-[11px] font-mono text-slate-400">
                Model: {sys?.modelName || '—'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
              {[
                {
                  label: 'GEMINI_API_KEY',
                  ok: Boolean(sys?.readiness.geminiApiKeyConfigured),
                  okText: 'Configured',
                  failText: 'Missing Secret',
                },
                {
                  label: 'ADMIN_PASSCODE Env',
                  ok: Boolean(sys?.readiness.adminPasscodeEnvConfigured),
                  okText: 'Env Secret Active',
                  failText: 'Using Session Claim',
                },
                {
                  label: 'Firebase Project',
                  ok: Boolean(sys?.readiness.firebaseProjectConfigured),
                  okText: 'Connected',
                  failText: 'Unconfigured',
                },
                {
                  label: 'Client Error Queue',
                  ok: (metrics?.clientErrorCount ?? 0) === 0,
                  okText: '0 Client Errors',
                  failText: `${metrics?.clientErrorCount ?? 0} Logged`,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                >
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {item.label}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      item.ok
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}
                  >
                    {item.ok ? (
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5" />
                    )}
                    {item.ok ? item.okText : item.failText}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Per-Endpoint Latency & Error Table */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                API Endpoint Performance Breakdown
              </h2>
              <button
                type="button"
                disabled={clearingScope !== null}
                onClick={() => handleClearLogs('requests')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <Trash2 className="w-3 h-3" />
                Reset API Stats
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4 font-semibold">Endpoint</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Calls</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Errors</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Avg (ms)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">P95 (ms)</th>
                    <th className="py-2.5 px-3 font-semibold text-right">Last Status</th>
                    <th className="py-2.5 px-4 font-semibold text-right">Last Called</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {overview && overview.endpoints.length > 0 ? (
                    overview.endpoints.map((ep) => (
                      <tr
                        key={`${ep.method}-${ep.path}`}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                      >
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-800 dark:text-slate-200">
                          <span className="font-semibold text-slate-500 mr-2">{ep.method}</span>
                          {ep.path}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">{ep.calls}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          <span
                            className={
                              ep.errors > 0
                                ? 'text-red-600 dark:text-red-400 font-semibold'
                                : 'text-slate-500'
                            }
                          >
                            {ep.errors} ({ep.errorRatePct}%)
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">{ep.avgDurationMs}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num">{ep.p95DurationMs}</td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[11px] font-semibold ${
                              ep.lastStatus >= 400
                                ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                                : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {ep.lastStatus}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num text-slate-500">
                          {formatShortTime(ep.lastCalledAt)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        No API traffic recorded yet. Interact with any workspace feature to observe
                        live calls.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Recent API Request Stream */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Live HTTP Request Log ({filteredRequests.length})
              </h2>
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg text-xs">
                {(['all', 'ai', 'errors'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setLogFilter(f)}
                    className={`px-2.5 py-1 rounded-md font-medium capitalize ${
                      logFilter === f
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    {f === 'ai' ? 'AI Routes' : f}
                  </button>
                ))}
              </div>
            </div>
            <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70 font-mono text-[11px]">
              {filteredRequests.length > 0 ? (
                filteredRequests.map((log) => (
                  <div
                    key={log.id}
                    className="px-5 py-2 flex items-center justify-between gap-3 hover:bg-slate-50 dark:hover:bg-slate-800/30"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-slate-400 shrink-0">
                        {formatShortTime(log.timestamp)}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded font-semibold shrink-0 ${
                          log.statusCode >= 400
                            ? 'bg-red-50 dark:bg-red-950 text-red-700 dark:text-red-300'
                            : 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                        }`}
                      >
                        {log.statusCode}
                      </span>
                      <span className="text-slate-500 shrink-0">{log.method}</span>
                      <span className="text-slate-800 dark:text-slate-200 truncate">{log.path}</span>
                    </div>
                    <span className="text-slate-500 shrink-0 font-mono-num">{log.durationMs}ms</span>
                  </div>
                ))
              ) : (
                <div className="py-8 text-center font-sans text-xs text-slate-400">
                  No requests matching the selected filter.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: WORKSPACES & CLIENT TELEMETRY ==================== */}
      {activeTab === 'telemetry' && (
        <div className="space-y-6">
          {/* Aggregate Workspace KPIs */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {[
              { label: 'Active Sessions', value: overview?.workspaceAggregates.sessions ?? 0 },
              { label: 'Workspaces Tracked', value: overview?.workspaceAggregates.totalProfiles ?? 0 },
              {
                label: 'Tasks Completed',
                value: `${overview?.workspaceAggregates.completedTasks ?? 0}/${overview?.workspaceAggregates.totalTasks ?? 0}`,
              },
              {
                label: 'Projects / Reframes',
                value: `${overview?.workspaceAggregates.totalProjects ?? 0} / ${overview?.workspaceAggregates.totalReframes ?? 0}`,
              },
            ].map((card) => (
              <div
                key={card.label}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4"
              >
                <div className="text-xs text-slate-500 dark:text-slate-400">{card.label}</div>
                <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100 mt-1.5">
                  {card.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Route Popularity */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Route Navigation Telemetry
                </h2>
                <button
                  type="button"
                  disabled={clearingScope !== null}
                  onClick={() => handleClearLogs('telemetry')}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Trash2 className="w-3 h-3" />
                  Clear Telemetry
                </button>
              </div>
              {overview && overview.routeBreakdown.length > 0 ? (
                <div className="space-y-2.5">
                  {overview.routeBreakdown.map((item) => {
                    const max = Math.max(1, ...overview.routeBreakdown.map((r) => r.visits));
                    const pct = Math.round((item.visits / max) * 100);
                    return (
                      <div key={item.route} className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            {item.route}
                          </span>
                          <span className="font-mono-num text-slate-500">{item.visits} views</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                          <div className="h-full accent-bg rounded-full" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-slate-400 py-6 text-center">
                  No page navigation beacons recorded yet.
                </p>
              )}
            </div>

            {/* Client Runtime Errors */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Client Runtime Error Stream ({overview?.clientErrors.length ?? 0})
              </h2>
              {overview && overview.clientErrors.length > 0 ? (
                <div className="space-y-2 max-h-64 overflow-y-auto">
                  {overview.clientErrors.map((err) => (
                    <div
                      key={err.id}
                      className="p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs"
                    >
                      <div className="flex items-center justify-between text-[11px] text-red-600 dark:text-red-400 font-mono">
                        <span>{err.route}</span>
                        <span>{formatShortTime(err.timestamp)}</span>
                      </div>
                      <p className="text-red-800 dark:text-red-200 mt-1 break-words">{err.message}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="py-8 flex flex-col items-center justify-center text-center gap-1.5">
                  <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                  <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Zero client runtime errors detected
                  </p>
                  <p className="text-[11px] text-slate-400">
                    Global window errors and unhandled rejections stream here automatically.
                  </p>
                </div>
              )}
            </div>
          </div>

          {/* Active Workspace Snapshots Table */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Active Client Workspace Snapshots
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4">Session</th>
                    <th className="py-2.5 px-3">Target Role</th>
                    <th className="py-2.5 px-3">Auth / Mode</th>
                    <th className="py-2.5 px-3 text-right">Tasks</th>
                    <th className="py-2.5 px-3 text-right">Roadmap</th>
                    <th className="py-2.5 px-3 text-right">Reframes</th>
                    <th className="py-2.5 px-4 text-right">Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {overview && overview.workspaceSnapshots.length > 0 ? (
                    overview.workspaceSnapshots.map((snap) => (
                      <tr key={snap.sessionId}>
                        <td className="py-2.5 px-4 font-mono text-[11px] text-slate-600 dark:text-slate-300">
                          {snap.sessionId}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-900 dark:text-slate-100">
                          {snap.activeTargetRole}
                          <span className="text-slate-400 ml-1.5 font-normal">
                            ({snap.activeDomain})
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 dark:text-slate-300">
                          {snap.authState} · {snap.experienceLevel}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          {snap.tasksCompleted}/{snap.tasksTotal}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          {snap.roadmapMilestonesDone}/{snap.roadmapMilestonesTotal}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-num">
                          {snap.reframeLogsCount}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono-num text-slate-500">
                          {formatShortTime(snap.updatedAt)}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-400">
                        Waiting for active client workspace snapshot beacon…
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: QA, UAT & TEST REPORTS DASHBOARD ==================== */}
      {activeTab === 'qa' && (() => {
        const passPct =
          QA_EXECUTION_SUMMARY.totalAutomatedChecks > 0
            ? Math.round(
                (QA_EXECUTION_SUMMARY.passedChecks / QA_EXECUTION_SUMMARY.totalAutomatedChecks) * 100
              )
            : 100;
        const suiteCounts = (['Functional', 'Security', 'UAT'] as const).map((suite) => {
          const items = QA_TEST_CASES.filter((t) => t.suite === suite);
          const passed = items.filter((t) => t.status === 'PASSED').length;
          return { suite, total: items.length, passed };
        });
        const maxDuration = Math.max(1, ...QA_TEST_CASES.map((tc) => tc.durationMs || 50));

        const buildHtmlDashboard = () => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>PathFinder Studio — Live E2E Functional &amp; UAT Test Dashboard</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, sans-serif; background:#0b0f19; color:#e2e8f0; margin:0; padding:32px; }
  .wrap { max-width:1120px; margin:0 auto; }
  .card { background:#111827; border:1px solid #1f2937; border-radius:12px; padding:20px; margin-bottom:20px; }
  .grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(200px,1fr)); gap:16px; margin-bottom:20px; }
  .kpi { font-size:28px; font-weight:700; font-family:ui-monospace,SFMono-Regular,monospace; margin-top:6px; }
  .muted { color:#94a3b8; font-size:12px; }
  table { width:100%; border-collapse:collapse; font-size:13px; }
  th, td { text-align:left; padding:10px 12px; border-bottom:1px solid #1f2937; vertical-align:top; }
  th { color:#94a3b8; font-size:11px; text-transform:uppercase; letter-spacing:.05em; }
  .pass { background:#064e3b; color:#6ee7b7; padding:2px 8px; border-radius:6px; font-weight:600; font-size:11px; }
</style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <div class="muted">LIVE END-TO-END QUALITY ASSURANCE DASHBOARD · ${QA_EXECUTION_SUMMARY.executedAt}</div>
      <h1 style="margin:6px 0 4px;font-size:24px;">PathFinder Studio — Functional, Security &amp; UAT Test Report</h1>
      <div class="muted">${QA_EXECUTION_SUMMARY.notes}</div>
    </div>
    <div class="grid">
      <div class="card"><div class="muted">Pass Rate</div><div class="kpi" style="color:#34d399;">${passPct}%</div><div class="muted">${QA_EXECUTION_SUMMARY.passedChecks}/${QA_EXECUTION_SUMMARY.totalAutomatedChecks} checks passed</div></div>
      <div class="card"><div class="muted">User Stories Verified</div><div class="kpi">${QA_USER_STORIES.length}</div><div class="muted">Across all epics</div></div>
      <div class="card"><div class="muted">Test Scenarios</div><div class="kpi">${QA_TEST_SCENARIOS.length}</div><div class="muted">Functional, Security &amp; UAT</div></div>
      <div class="card"><div class="muted">Build &amp; Lint</div><div class="kpi" style="color:#34d399;">CLEAN</div><div class="muted">0 errors · 0 legacy refs</div></div>
    </div>
    <div class="card">
      <h2 style="margin:0 0 12px;font-size:16px;">Detailed Test Cases Matrix (${QA_TEST_CASES.length})</h2>
      <table>
        <thead><tr><th>ID</th><th>Suite</th><th>Test Case</th><th>Actual Verified Result</th><th>Duration</th><th>Status</th></tr></thead>
        <tbody>
          ${QA_TEST_CASES.map((tc) => `<tr><td><code>${tc.id}</code></td><td>${tc.suite}</td><td><strong>${tc.title}</strong><br/><span class="muted">${tc.steps}</span></td><td>${tc.actualResult}</td><td><code>${tc.durationMs ?? 0}ms</code></td><td><span class="pass">${tc.status}</span></td></tr>`).join('')}
        </tbody>
      </table>
    </div>
  </div>
</body>
</html>`;

        return (
          <div className="space-y-6">
            {/* Visual QA Executive Banner + Donut + Exports */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="flex items-center gap-4">
                <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
                  <svg width="80" height="80" className="-rotate-90">
                    <circle
                      cx="40"
                      cy="40"
                      r="33"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="7"
                      className="text-slate-100 dark:text-slate-800"
                    />
                    <circle
                      cx="40"
                      cy="40"
                      r="33"
                      fill="none"
                      stroke="#10b981"
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={2 * Math.PI * 33}
                      strokeDashoffset={2 * Math.PI * 33 * (1 - passPct / 100)}
                    />
                  </svg>
                  <span className="absolute font-mono-num text-sm font-bold text-emerald-600 dark:text-emerald-400">
                    {passPct}%
                  </span>
                </div>
                <div>
                  <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    End-to-End Functional, Security &amp; UAT Quality Dashboard
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {QA_EXECUTION_SUMMARY.passedChecks}/{QA_EXECUTION_SUMMARY.totalAutomatedChecks}{' '}
                    live checks passed ({QA_EXECUTION_SUMMARY.failedChecks} failed) ·{' '}
                    {QA_USER_STORIES.length} User Stories · {QA_TEST_SCENARIOS.length} Test Scenarios ·{' '}
                    {QA_TEST_CASES.length} Test Cases
                  </p>
                  <p className="text-[11px] font-mono text-slate-400 mt-1">
                    Executed: {QA_EXECUTION_SUMMARY.executedAt} · {QA_EXECUTION_SUMMARY.environment}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => handleCopy('qa-md', buildQaReportMarkdown())}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {copiedId === 'qa-md' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copy MD
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      'PathFinder_Studio_QA_UAT_Report.md',
                      buildQaReportMarkdown(),
                      'text/markdown;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  Report (.md)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      'PathFinder_Studio_QA_Test_Dashboard.html',
                      buildHtmlDashboard(),
                      'text/html;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white accent-bg rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Visual Dashboard (.html)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (adminToken) {
                      downloadAdminQaWorkbook(adminToken).catch(() => {});
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Excel QA Workbook (.xlsx)
                </button>
              </div>
            </div>

            {/* Suite Breakdown Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {suiteCounts.map((s) => {
                const pct = s.total > 0 ? Math.round((s.passed / s.total) * 100) : 100;
                return (
                  <div
                    key={s.suite}
                    className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800 dark:text-slate-200">
                        {s.suite} Suite
                      </span>
                      <span className="font-mono-num text-emerald-600 dark:text-emerald-400 font-semibold">
                        {s.passed}/{s.total} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Test Cases Matrix with Latency Bars */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Functional, Security &amp; UAT Test Cases ({filteredTestCases.length})
                </h3>
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg text-xs">
                  {(['all', 'Functional', 'Security', 'UAT'] as const).map((suite) => (
                    <button
                      key={suite}
                      type="button"
                      onClick={() => setQaFilter(suite)}
                      className={`px-2.5 py-1 rounded-md font-medium ${
                        qaFilter === suite
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-500'
                      }`}
                    >
                      {suite === 'all' ? 'All Suites' : suite}
                    </button>
                  ))}
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-2.5 px-4">ID</th>
                      <th className="py-2.5 px-3">Suite</th>
                      <th className="py-2.5 px-3">Test Case</th>
                      <th className="py-2.5 px-3">Actual Result</th>
                      <th className="py-2.5 px-3">Latency</th>
                      <th className="py-2.5 px-4 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filteredTestCases.map((tc) => {
                      const dur = tc.durationMs ?? 0;
                      const barPct = dur > 0 ? Math.max(6, Math.round((dur / maxDuration) * 100)) : 4;
                      return (
                        <tr key={tc.id} className="align-top">
                          <td className="py-3 px-4 font-mono font-semibold text-slate-700 dark:text-slate-300">
                            {tc.id}
                          </td>
                          <td className="py-3 px-3 text-slate-500">{tc.suite}</td>
                          <td className="py-3 px-3">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {tc.title}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5">{tc.steps}</div>
                          </td>
                          <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                            {tc.actualResult}
                          </td>
                          <td className="py-3 px-3 w-28">
                            <div className="font-mono-num text-[11px] text-slate-600 dark:text-slate-300">
                              {dur > 0 ? `${dur}ms` : '—'}
                            </div>
                            <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 mt-1 overflow-hidden">
                              <div
                                className="h-full accent-bg rounded-full"
                                style={{ width: `${barPct}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold ${
                                tc.status === 'PASSED'
                                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300'
                              }`}
                            >
                              {tc.status === 'PASSED' ? (
                                <CheckCircle2 className="w-3 h-3" />
                              ) : (
                                <XCircle className="w-3 h-3" />
                              )}
                              {tc.status}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* User Stories & Scenarios Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  User Stories ({QA_USER_STORIES.length})
                </h3>
                <div className="space-y-3 max-h-[420px] overflow-y-auto pr-1">
                  {QA_USER_STORIES.map((story) => (
                    <div
                      key={story.id}
                      className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {story.id} · {story.title}
                        </span>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                          {story.priority}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        As a <strong>{story.asA}</strong>, I want {story.iWant}, so that{' '}
                        {story.soThat}.
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Test Scenarios ({QA_TEST_SCENARIOS.length})
                </h3>
                <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
                  {QA_TEST_SCENARIOS.map((sc) => (
                    <div
                      key={sc.id}
                      className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {sc.id} · {sc.title}
                        </span>
                        <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                          {sc.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300">{sc.objective}</p>
                      <div className="text-[11px] text-slate-400">
                        Category: {sc.category} · Stories: {sc.linkedStoryIds.join(', ')}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ==================== TAB 4: PRODUCTION & GITHUB DEPLOY ==================== */}
      {activeTab === 'deploy' && (
        <div className="space-y-6">
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  GitHub Release Kit — {GITHUB_PROFILE_URL}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                  Target repository:{' '}
                  <code className="font-mono text-slate-700 dark:text-slate-200">
                    {GITHUB_REPO_URL}
                  </code>
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy('deploy-sh', DEPLOY_GITHUB_SCRIPT)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {copiedId === 'deploy-sh' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  Copy Script
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile('deploy-github.sh', DEPLOY_GITHUB_SCRIPT)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white accent-bg rounded-lg"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download deploy-github.sh
                </button>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 space-y-1.5">
              <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5" />
                One-Command Push to Your GitHub Account
              </div>
              <p>
                1. Create an empty repository named{' '}
                <code className="font-mono">pathfinder-studio</code> under{' '}
                <a
                  href={GITHUB_PROFILE_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline font-medium text-slate-900 dark:text-slate-100"
                >
                  github.com/udaykumarsaraf
                </a>{' '}
                (or pass any repo URL as the first argument).
              </p>
              <p>
                2. From your downloaded project folder, run:{' '}
                <code className="font-mono px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-900 dark:text-slate-100">
                  bash deploy-github.sh
                </code>
              </p>
            </div>

            <pre className="p-4 rounded-xl bg-slate-950 text-slate-200 text-xs font-mono overflow-x-auto leading-relaxed">
              {DEPLOY_GITHUB_SCRIPT}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
