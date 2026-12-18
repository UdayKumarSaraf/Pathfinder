import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Check,
  Copy,
  Crown,
  Download,
  FileText,
  FolderOpen,
  Infinity as InfinityIcon,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { auth } from '../firebase';
import { useAuth } from '../context/AuthContext';
import { usePlatformConfig } from '../context/PlatformConfigContext';
import { ModalPortal } from './ModalPortal';

interface ProjectDocFileEntry {
  id: string;
  name: string;
  title: string;
  relativePath: string;
  sectionId: string;
  sizeBytes: number;
  lineCount: number;
}

interface ProjectDocSection {
  id: string;
  folder: string;
  title: string;
  files: ProjectDocFileEntry[];
}

export interface ProjectDocsAccessInfo {
  allowed: boolean;
  isAdmin: boolean;
  tier: string;
  email: string;
  downloadsUsed: number;
  maxDownloads: number | null;
  remainingDownloads: number | null;
  reason?: string;
  code?: 'PAID_PLAN_REQUIRED' | 'DOWNLOAD_LIMIT_REACHED' | 'FEATURE_DISABLED' | 'ACCOUNT_SUSPENDED';
}

interface ProjectDocsManifest {
  projectName: string;
  bundleFolderName: string;
  bundleZipName: string;
  totalFiles: number;
  totalBytes: number;
  access?: ProjectDocsAccessInfo;
  sections: ProjectDocSection[];
}

interface ProjectDocsModalProps {
  open: boolean;
  onClose: () => void;
  onShowToast?: (msg: string, type?: 'success' | 'error') => void;
  onOpenSupport?: (prompt?: string) => void;
  adminBearerToken?: string | null;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function ProjectDocsModal({
  open,
  onClose,
  onShowToast,
  onOpenSupport,
  adminBearerToken,
}: ProjectDocsModalProps) {
  const { user, userEmail, isAppOwner } = useAuth();
  const { checkFeatureAccess, setPricingModalOpen } = usePlatformConfig();

  const featureAccess = checkFeatureAccess('project-docs');
  const clientAllowed = Boolean(adminBearerToken) || isAppOwner || featureAccess.allowed;

  const [manifest, setManifest] = useState<ProjectDocsManifest | null>(null);
  const [accessInfo, setAccessInfo] = useState<ProjectDocsAccessInfo | null>(null);
  const [gateError, setGateError] = useState<{ code?: string; message: string } | null>(null);
  const [loadingManifest, setLoadingManifest] = useState(false);
  const [selectedPath, setSelectedPath] = useState<string>('00_README_Project_File_Index.md');
  const [docContent, setDocContent] = useState<string>('');
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);
  const [downloadingSingle, setDownloadingSingle] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [mobilePane, setMobilePane] = useState<'tree' | 'reader'>('tree');
  const [copiedDoc, setCopiedDoc] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const getDocsAuthHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const headers: Record<string, string> = {};
    if (adminBearerToken) {
      headers['Authorization'] = `Bearer ${adminBearerToken}`;
    }
    try {
      const idToken = await auth.currentUser?.getIdToken();
      if (idToken) {
        headers['X-Firebase-Id-Token'] = idToken;
      }
    } catch {
      // Server validates missing/expired token safely
    }
    return headers;
  }, [adminBearerToken]);

  const syncQuotaFromHeaders = useCallback((res: Response) => {
    const usedHeader = res.headers.get('X-Docs-Downloads-Used');
    const remainingHeader = res.headers.get('X-Docs-Downloads-Remaining');
    if (usedHeader === null && remainingHeader === null) return;

    setAccessInfo((prev) => {
      if (!prev) return prev;
      const downloadsUsed = usedHeader !== null ? Number(usedHeader) : prev.downloadsUsed;
      const isUnlimited = remainingHeader === 'unlimited' || prev.isAdmin;
      const remainingDownloads = isUnlimited
        ? null
        : remainingHeader !== null
          ? Math.max(0, Number(remainingHeader))
          : prev.remainingDownloads;
      return {
        ...prev,
        downloadsUsed: Number.isFinite(downloadsUsed) ? downloadsUsed : prev.downloadsUsed,
        remainingDownloads,
      };
    });
  }, []);

  useEffect(() => {
    if (!open) return;

    if (!clientAllowed) {
      setManifest(null);
      setAccessInfo(null);
      setLoadingManifest(false);
      setError(null);
      setGateError({
        code: 'PAID_PLAN_REQUIRED',
        message:
          featureAccess.reason ||
          'End-to-End Project File & SDLC Documentation is exclusive to Paid / Premium versions (Pro & Enterprise). Upgrade your plan to unlock up to 2 downloads per user.',
      });
      return;
    }

    let active = true;
    setLoadingManifest(true);
    setError(null);
    setGateError(null);

    getDocsAuthHeaders()
      .then((headers) => fetch('/api/docs/manifest', { headers }))
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as ProjectDocsManifest & {
          error?: string;
          code?: ProjectDocsAccessInfo['code'];
          access?: ProjectDocsAccessInfo;
        };
        if (!res.ok) {
          if (res.status === 403) {
            if (active) {
              setAccessInfo(body.access || null);
              setGateError({
                code: body.code || 'PAID_PLAN_REQUIRED',
                message:
                  body.error ||
                  'End-to-End Project Documentation is restricted to Paid / Premium versions.',
              });
            }
            return null;
          }
          throw new Error(body.error || 'Unable to load project documentation index.');
        }
        return body;
      })
      .then((data) => {
        if (!active || !data) return;
        setManifest(data);
        if (data.access) {
          setAccessInfo(data.access);
        }
        const firstFile = data.sections[0]?.files[0]?.relativePath;
        if (firstFile) {
          setSelectedPath((prev) => prev || firstFile);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Failed to load docs.');
      })
      .finally(() => {
        if (active) setLoadingManifest(false);
      });

    return () => {
      active = false;
    };
  }, [
    open,
    clientAllowed,
    featureAccess.reason,
    user?.uid,
    userEmail,
    isAppOwner,
    adminBearerToken,
    getDocsAuthHeaders,
  ]);

  useEffect(() => {
    if (!open || !selectedPath || !clientAllowed || !manifest || gateError) return;
    let active = true;
    setLoadingDoc(true);

    getDocsAuthHeaders()
      .then((headers) =>
        fetch(`/api/docs/file?path=${encodeURIComponent(selectedPath)}`, { headers })
      )
      .then(async (res) => {
        const body = (await res.json().catch(() => ({}))) as {
          content?: string;
          error?: string;
          code?: string;
          access?: ProjectDocsAccessInfo;
        };
        if (!res.ok) {
          if (res.status === 403 && active) {
            if (body.access) setAccessInfo(body.access);
            setGateError({
              code: body.code || 'PAID_PLAN_REQUIRED',
              message: body.error || 'Paid plan required to view this document.',
            });
            return null;
          }
          throw new Error(body.error || 'Unable to open selected document.');
        }
        return body;
      })
      .then((data) => {
        if (active && data) setDocContent(data.content || '');
      })
      .catch((err) => {
        if (active) {
          setDocContent(
            `Error loading ${selectedPath}: ${err instanceof Error ? err.message : 'Unknown error'}`
          );
        }
      })
      .finally(() => {
        if (active) setLoadingDoc(false);
      });

    return () => {
      active = false;
    };
  }, [open, selectedPath, clientAllowed, manifest, gateError, getDocsAuthHeaders]);

  const filteredSections = useMemo(() => {
    if (!manifest) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return manifest.sections;
    return manifest.sections
      .map((section) => ({
        ...section,
        files: section.files.filter(
          (f) =>
            f.title.toLowerCase().includes(q) ||
            f.name.toLowerCase().includes(q) ||
            f.relativePath.toLowerCase().includes(q) ||
            section.title.toLowerCase().includes(q)
        ),
      }))
      .filter((section) => section.files.length > 0);
  }, [manifest, searchQuery]);

  const selectedEntry = useMemo(() => {
    if (!manifest) return null;
    for (const s of manifest.sections) {
      const found = s.files.find((f) => f.relativePath === selectedPath);
      if (found) return found;
    }
    return null;
  }, [manifest, selectedPath]);

  const isAdminUnlimited = Boolean(accessInfo?.isAdmin || isAppOwner || adminBearerToken);
  const downloadLimitReached = Boolean(
    !isAdminUnlimited &&
      accessInfo &&
      accessInfo.remainingDownloads !== null &&
      accessInfo.remainingDownloads <= 0
  );

  if (!open) return null;

  const handleDownloadFullZip = async () => {
    if (downloadLimitReached) {
      onShowToast?.(
        `Download limit reached (${accessInfo?.maxDownloads ?? 2} of ${accessInfo?.maxDownloads ?? 2} used). Admin accounts have unlimited downloads.`,
        'error'
      );
      return;
    }

    setDownloadingZip(true);
    try {
      const headers = await getDocsAuthHeaders();
      const res = await fetch('/api/docs/download-project-bundle', { headers });
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {
          error?: string;
          code?: string;
          access?: ProjectDocsAccessInfo;
        };
        if (errBody.access) {
          setAccessInfo(errBody.access);
        }
        if (errBody.code === 'PAID_PLAN_REQUIRED' || errBody.code === 'FEATURE_DISABLED') {
          setGateError({
            code: errBody.code,
            message: errBody.error || 'Paid plan required to download.',
          });
        }
        throw new Error(errBody.error || 'Failed to generate project documentation archive.');
      }

      syncQuotaFromHeaders(res);
      const remainingHeader = res.headers.get('X-Docs-Downloads-Remaining');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = manifest?.bundleZipName || 'PathFinder-Studio-Project-Documentation.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);

      if (isAdminUnlimited || remainingHeader === 'unlimited') {
        onShowToast?.('Downloaded full PathFinder Studio project folder (.zip) · Admin Unlimited');
      } else {
        onShowToast?.(
          `Downloaded project folder (.zip) · ${remainingHeader ?? 0} of ${accessInfo?.maxDownloads ?? 2} downloads remaining`
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Download failed.';
      onShowToast?.(msg, 'error');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownloadSingleFile = async () => {
    if (!selectedEntry) return;
    if (downloadLimitReached) {
      onShowToast?.(
        `Download limit reached (${accessInfo?.maxDownloads ?? 2} of ${accessInfo?.maxDownloads ?? 2} used).`,
        'error'
      );
      return;
    }

    setDownloadingSingle(true);
    try {
      const headers = await getDocsAuthHeaders();
      const res = await fetch(
        `/api/docs/file?path=${encodeURIComponent(selectedEntry.relativePath)}&download=1`,
        { headers }
      );
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as {
          error?: string;
          code?: string;
          access?: ProjectDocsAccessInfo;
        };
        if (errBody.access) {
          setAccessInfo(errBody.access);
        }
        throw new Error(errBody.error || 'Failed to download document.');
      }

      syncQuotaFromHeaders(res);
      const remainingHeader = res.headers.get('X-Docs-Downloads-Remaining');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = selectedEntry.name;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);

      if (isAdminUnlimited || remainingHeader === 'unlimited') {
        onShowToast?.(`Downloaded ${selectedEntry.name}`);
      } else {
        onShowToast?.(
          `Downloaded ${selectedEntry.name} · ${remainingHeader ?? 0} of ${accessInfo?.maxDownloads ?? 2} downloads remaining`
        );
      }
    } catch (err) {
      onShowToast?.(err instanceof Error ? err.message : 'Download failed.', 'error');
    } finally {
      setDownloadingSingle(false);
    }
  };

  const handleCopyContent = async () => {
    if (!docContent) return;
    try {
      await navigator.clipboard.writeText(docContent);
      setCopiedDoc(true);
      window.setTimeout(() => setCopiedDoc(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <ModalPortal onEscape={onClose}>
      <div
        className="fixed inset-0 z-[110] flex items-center justify-center p-2 sm:p-4 lg:p-6 bg-slate-950/65 backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label="PathFinder Studio End-to-End Project Documentation"
      >
        <div className="relative w-full max-w-6xl max-h-[88dvh] h-[88dvh] bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden">
          {/* Sticky Header */}
          <header className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl accent-soft-bg flex items-center justify-center shrink-0">
                <FolderOpen className="w-4.5 h-4.5 accent-text" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                    End-to-End Project File &amp; SDLC Documentation
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                    <Crown className="w-3 h-3 shrink-0" />
                    Paid / Premium
                  </span>
                </div>
                <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {gateError
                    ? 'Paid / Premium plan required · 2 downloads per user · Unlimited for Admin'
                    : manifest
                      ? `${manifest.totalFiles} deliverables (${formatBytes(manifest.totalBytes)}) · Business Analysis, SRS, PDD, SDD, TDD, All Testing & Deployment`
                      : 'Loading complete project repository…'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {!gateError && accessInfo && (
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                    isAdminUnlimited
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
                      : downloadLimitReached
                        ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300'
                        : 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                  }`}
                >
                  {isAdminUnlimited ? (
                    <>
                      <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Admin ·</span>
                      <InfinityIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>Unlimited</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        {accessInfo.remainingDownloads ?? 0} / {accessInfo.maxDownloads ?? 2}{' '}
                        downloads left
                      </span>
                    </>
                  )}
                </div>
              )}

              {!gateError && clientAllowed && (
                <button
                  type="button"
                  disabled={downloadingZip || loadingManifest || downloadLimitReached}
                  onClick={handleDownloadFullZip}
                  className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 rounded-xl accent-bg text-white text-xs font-semibold shadow-xs hover:opacity-95 disabled:opacity-50 transition-opacity"
                >
                  {downloadingZip ? (
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  ) : (
                    <Archive className="w-4 h-4 shrink-0" />
                  )}
                  <span>
                    {downloadLimitReached
                      ? `Limit Reached (${accessInfo?.maxDownloads ?? 2}/${accessInfo?.maxDownloads ?? 2})`
                      : 'Download Project Folder (.zip)'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                aria-label="Close project documentation"
                className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {gateError ? (
            <div className="flex-1 min-h-0 overflow-y-auto flex items-center justify-center p-6 sm:p-10 bg-slate-50/40 dark:bg-slate-950/30">
              <div className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-6 sm:p-8 text-center space-y-5">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 flex items-center justify-center mx-auto">
                  <Lock className="w-6 h-6 text-amber-600 dark:text-amber-400" />
                </div>

                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 text-[11px] font-bold uppercase tracking-wider">
                    <Crown className="w-3.5 h-3.5" />
                    Paid / Premium Exclusive Folder
                  </div>
                  <h3 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                    Unlock End-to-End Project Documentation
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {gateError.message}
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Archive className="w-3.5 h-3.5 accent-text" />
                      39 Organizational Deliverables
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Business Analysis, BRD, SRS/RTM, PDD, SDD, TDD, Unit/Integration/E2E/Security/Load Testing, Deployment &amp; Runbooks.
                    </p>
                  </div>
                  <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Download className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                      Download Allowance
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Paid / Premium users receive <strong>2 full local downloads</strong> per account. Admin accounts receive <strong>unlimited</strong> downloads.
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      setPricingModalOpen(true);
                    }}
                    className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl accent-bg text-white text-xs sm:text-sm font-semibold shadow-xs hover:opacity-95 transition-opacity"
                  >
                    <Sparkles className="w-4 h-4 shrink-0" />
                    <span>View Paid / Premium Plans</span>
                  </button>

                  {onOpenSupport && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSupport(
                          'I would like to upgrade to a Paid plan (Pro or Enterprise) to unlock and download the End-to-End Project Documentation folder.'
                        );
                      }}
                      className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <span>Request Plan Upgrade</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <>
              {downloadLimitReached && (
                <div className="px-4 sm:px-6 py-2.5 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-800 dark:text-rose-200 shrink-0">
                  <span>
                    You have used all <strong>{accessInfo?.maxDownloads ?? 2}</strong> downloads allowed for your Paid account. You can still read &amp; preview all documents in-app.
                  </span>
                  {onOpenSupport && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenSupport(
                          'I have used my 2 downloads for the End-to-End Project Documentation folder and would like to request a quota reset from Admin.'
                        );
                      }}
                      className="font-semibold underline underline-offset-2 hover:opacity-80"
                    >
                      Request Quota Reset
                    </button>
                  )}
                </div>
              )}

              {/* Mobile & Tablet Pane Switcher (< 1024px) */}
              <div className="lg:hidden px-4 py-2 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobilePane('tree')}
                  className={`flex-1 min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    mobilePane === 'tree'
                      ? 'accent-soft-bg accent-text border accent-border'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Project Folders ({manifest?.totalFiles ?? 0})
                </button>
                <button
                  type="button"
                  onClick={() => setMobilePane('reader')}
                  className={`flex-1 min-h-[40px] rounded-lg text-xs font-semibold transition-colors ${
                    mobilePane === 'reader'
                      ? 'accent-soft-bg accent-text border accent-border'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Document Reader
                </button>
              </div>

              {/* Body Split: Left Folder Tree / Right Reader */}
              <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
                {/* Folder Navigation */}
                <aside
                  className={`lg:col-span-4 border-r border-slate-200 dark:border-slate-800 flex-col min-h-0 overflow-hidden bg-slate-50/50 dark:bg-slate-950/30 ${
                    mobilePane === 'tree' ? 'flex' : 'hidden lg:flex'
                  }`}
                >
                  <div className="p-3 border-b border-slate-200 dark:border-slate-800 shrink-0">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="search"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter BRD, SDD, TDD, Testing, Deploy…"
                        className="w-full min-h-[40px] pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                      />
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
                    {loadingManifest ? (
                      <div className="flex items-center justify-center gap-2 py-12 text-xs text-slate-500">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Indexing SDLC repository…</span>
                      </div>
                    ) : error ? (
                      <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
                        {error}
                      </div>
                    ) : (
                      filteredSections.map((section) => (
                        <div key={section.id} className="space-y-1">
                          <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            {section.title}
                          </div>
                          <div className="space-y-1">
                            {section.files.map((file) => {
                              const active = selectedPath === file.relativePath;
                              return (
                                <button
                                  key={file.relativePath}
                                  type="button"
                                  onClick={() => {
                                    setSelectedPath(file.relativePath);
                                    setMobilePane('reader');
                                  }}
                                  className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left transition-colors ${
                                    active
                                      ? 'accent-soft-bg accent-text border accent-border'
                                      : 'hover:bg-slate-100 dark:hover:bg-slate-800/60 text-slate-700 dark:text-slate-300'
                                  }`}
                                >
                                  <FileText className="w-3.5 h-3.5 shrink-0 mt-0.5 opacity-75" />
                                  <div className="min-w-0 flex-1">
                                    <div className="text-xs font-semibold leading-snug break-words">
                                      {file.title}
                                    </div>
                                    <div className="text-[10px] font-mono-num text-slate-400 dark:text-slate-500 truncate mt-0.5">
                                      {file.name} · {formatBytes(file.sizeBytes)}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </aside>

                {/* Markdown Document Reader */}
                <section
                  className={`lg:col-span-8 flex-col min-h-0 overflow-hidden bg-white dark:bg-[#0B0F19]/40 ${
                    mobilePane === 'reader' ? 'flex' : 'hidden lg:flex'
                  }`}
                >
                  <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex flex-wrap items-center justify-between gap-2 shrink-0">
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                        {selectedEntry?.title || selectedPath}
                      </div>
                      <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 truncate">
                        PathFinder-Studio-Project-Documentation/{selectedPath}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={handleCopyContent}
                        className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {copiedDoc ? (
                          <Check className="w-3.5 h-3.5 text-emerald-500" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedDoc ? 'Copied' : 'Copy'}</span>
                      </button>
                      <button
                        type="button"
                        disabled={downloadingSingle || downloadLimitReached || !selectedEntry}
                        onClick={handleDownloadSingleFile}
                        className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
                      >
                        {downloadingSingle ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Download className="w-3.5 h-3.5" />
                        )}
                        <span>{downloadLimitReached ? 'Limit Reached' : 'Download File'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-6">
                    {loadingDoc ? (
                      <div className="flex items-center justify-center gap-2 py-16 text-xs text-slate-500">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Loading document…</span>
                      </div>
                    ) : (
                      <pre className="whitespace-pre-wrap break-words font-mono text-xs sm:text-[13px] leading-relaxed text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 rounded-xl p-4 sm:p-5">
                        {docContent}
                      </pre>
                    )}
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      </div>
    </ModalPortal>
  );
}
