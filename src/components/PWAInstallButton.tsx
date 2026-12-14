import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileDown,
  Laptop,
  Mail,
  Paperclip,
  Send,
  Smartphone,
  WifiOff,
  X,
} from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { useAuth } from '../context/AuthContext';
import {
  WorkspaceApiError,
  buildAppInstallEmailKit,
  sendGmailMessage,
} from '../services/googleWorkspace';
import { GoogleSignInButton } from './GoogleSignInButton';
import { WorkspaceConfirmModal, WorkspaceConfirmSpec } from './WorkspaceConfirmModal';
import { downloadTextFile } from '../utils/workspaceHelpers';

export function PWAInstallButton({
  compact = false,
  externalOpenTrigger,
}: {
  compact?: boolean;
  externalOpenTrigger?: number;
}) {
  const { isInstallable, isInstalled, isIOS, platform, isInIframe, install } = usePWAInstall();
  const {
    userEmail,
    googleAccessToken,
    hasGoogleWorkspaceAccess,
    connectGoogleWorkspace,
    clearGoogleAccessToken,
  } = useAuth();

  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  // Email Launch URL & Installer File section inside Install Guide
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [recipientEmail, setRecipientEmail] = useState('');
  const [launchUrl, setLaunchUrl] = useState(() =>
    typeof window !== 'undefined' ? window.location.origin : ''
  );
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [emailStatus, setEmailStatus] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [confirmSpec, setConfirmSpec] = useState<WorkspaceConfirmSpec | null>(null);
  const [sendingEmail, setSendingEmail] = useState(false);

  useEffect(() => {
    if (userEmail && !recipientEmail) {
      setRecipientEmail(userEmail);
    }
  }, [userEmail, recipientEmail]);

  useEffect(() => {
    if (externalOpenTrigger && externalOpenTrigger > 0 && !isInstalled) {
      if (isInstallable) {
        install();
      } else {
        setShowGuide(true);
      }
    }
  }, [externalOpenTrigger, isInstalled, isInstallable, install]);

  // Automatically suppress once running as an installed standalone PWA
  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const accepted = await install();
      if (!accepted) return;
      return;
    }
    setShowGuide(true);
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(launchUrl || window.location.origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadLauncher = () => {
    const kit = buildAppInstallEmailKit(launchUrl || window.location.origin);
    downloadTextFile(kit.launcherFilename, kit.launcherHtml, 'text/html;charset=utf-8');
  };

  const handleConnectGoogle = async () => {
    setConnectingGoogle(true);
    setEmailStatus(null);
    try {
      await connectGoogleWorkspace();
    } catch (err) {
      setEmailStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to connect Google account.',
      });
    } finally {
      setConnectingGoogle(false);
    }
  };

  const handleReviewEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const to = recipientEmail.trim();
    const url = (launchUrl || window.location.origin).trim();
    if (!to) {
      setEmailStatus({ type: 'error', text: 'Please enter a recipient email address.' });
      return;
    }
    setEmailStatus(null);
    const kit = buildAppInstallEmailKit(url);
    setConfirmSpec({
      title: 'Send App Launch URL & Install File via Gmail?',
      description:
        'Sends an email from your connected Gmail account with your browser launch URL, device install steps, and the attached PathFinder-Studio-Launcher.html file.',
      impactLabel: 'Live Gmail Send with Attachment',
      tone: 'warning',
      details: [
        { label: 'To', value: to },
        { label: 'Subject', value: kit.subject },
        { label: 'Launch URL', value: kit.appUrl },
        { label: 'Attached File', value: kit.launcherFilename },
      ],
      previewLabel: 'Email Body Preview',
      previewText: kit.body,
      confirmLabel: 'Confirm & Send Email',
    });
  };

  const handleConfirmSend = async () => {
    if (!googleAccessToken) return;
    setSendingEmail(true);
    try {
      const to = recipientEmail.trim();
      const kit = buildAppInstallEmailKit((launchUrl || window.location.origin).trim());
      await sendGmailMessage(googleAccessToken, {
        to,
        subject: kit.subject,
        body: kit.body,
        attachments: [kit.attachment],
      });
      setConfirmSpec(null);
      setEmailStatus({
        type: 'success',
        text: `Sent launch URL and ${kit.launcherFilename} to ${to}.`,
      });
    } catch (err) {
      setConfirmSpec(null);
      if (err instanceof WorkspaceApiError && err.isAuthError) {
        clearGoogleAccessToken();
        setEmailStatus({
          type: 'error',
          text: 'Your Google session expired. Click "Sign in with Google" to reconnect.',
        });
      } else {
        setEmailStatus({
          type: 'error',
          text: err instanceof Error ? err.message : 'Failed to send email via Gmail.',
        });
      }
    } finally {
      setSendingEmail(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install PathFinder Studio on mobile or desktop"
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-2.5 py-1.5 text-xs' : 'w-full px-3 py-2 text-xs'
        }`}
      >
        {isIOS ? (
          <Smartphone className="w-3.5 h-3.5 shrink-0 accent-text" />
        ) : (
          <Download className="w-3.5 h-3.5 shrink-0 accent-text" />
        )}
        <span>{isIOS ? 'Install on iOS' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install PathFinder Studio"
        >
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                {platform === 'desktop' ? (
                  <Laptop className="w-4 h-4 accent-text" />
                ) : (
                  <Smartphone className="w-4 h-4 accent-text" />
                )}
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Install PathFinder Studio on Any Device
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install guide"
                className="p-1 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isInIframe && (
              <div className="mb-3 p-3 rounded-lg bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-800 dark:text-indigo-200">
                Browsers only allow PWA installation from a top-level tab (outside embedded previews).
                Open your published app URL directly in Chrome, Edge, or Safari to install in 1 tap.
              </div>
            )}

            <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  iPhone / iPad (Safari)
                </div>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Tap the <strong>Share</strong> icon in Safari&apos;s toolbar.</li>
                  <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
                  <li>Tap <strong>Add</strong> to launch PathFinder Studio like a native app.</li>
                </ol>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  Android (Chrome / Edge / Brave)
                </div>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Open the published app URL and tap the browser menu (⋮).</li>
                  <li>Tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</li>
                </ol>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800">
                <div className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                  Windows / macOS / Linux (Chrome or Edge)
                </div>
                <ol className="list-decimal pl-4 space-y-1">
                  <li>Click the <strong>Install icon</strong> in the right side of the address bar.</li>
                  <li>Click <strong>Install</strong> to pin PathFinder Studio to your Desktop/Dock.</li>
                </ol>
              </div>
            </div>

            {/* Email Launch URL & Launcher File Section */}
            <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setShowEmailForm((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold accent-text hover:underline"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {showEmailForm
                    ? 'Hide Gmail Share Panel'
                    : 'Email Launch URL & Install File via Gmail'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadLauncher}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  Download Launcher (.html)
                </button>
              </div>

              {showEmailForm && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 space-y-3">
                  {!hasGoogleWorkspaceAccess ? (
                    <div className="text-center space-y-2.5 py-1">
                      <p className="text-xs text-slate-600 dark:text-slate-300">
                        Sign in with Google to send your launch URL and{' '}
                        <span className="font-mono-num">PathFinder-Studio-Launcher.html</span> via
                        Gmail.
                      </p>
                      <div className="flex justify-center">
                        <GoogleSignInButton
                          onClick={handleConnectGoogle}
                          loading={connectingGoogle}
                          compact
                        />
                      </div>
                    </div>
                  ) : (
                    <form onSubmit={handleReviewEmail} className="space-y-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                          Send To (Email)
                        </label>
                        <input
                          type="email"
                          required
                          value={recipientEmail}
                          onChange={(e) => setRecipientEmail(e.target.value)}
                          placeholder="you@gmail.com"
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 accent-ring"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 dark:text-slate-300 mb-1">
                          App Launch URL (Chrome / Any Browser)
                        </label>
                        <input
                          type="url"
                          required
                          value={launchUrl}
                          onChange={(e) => setLaunchUrl(e.target.value)}
                          placeholder="https://your-app-url.com"
                          className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 accent-ring"
                        />
                      </div>
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <span className="inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400">
                          <Paperclip className="w-3 h-3" />
                          Attaches PathFinder-Studio-Launcher.html
                        </span>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white accent-bg rounded-lg"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Review &amp; Send
                        </button>
                      </div>
                    </form>
                  )}

                  {emailStatus && (
                    <p
                      className={`text-xs ${
                        emailStatus.type === 'success'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {emailStatus.text}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="mt-4 flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyUrl}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copied ? 'App URL Copied!' : 'Copy App URL'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="flex-1 py-2 px-3 text-xs font-semibold text-white accent-bg rounded-lg"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      <WorkspaceConfirmModal
        spec={confirmSpec}
        busy={sendingEmail}
        onCancel={() => {
          if (!sendingEmail) setConfirmSpec(null);
        }}
        onConfirm={handleConfirmSend}
      />
    </>
  );
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-16 md:bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline mode — local workspaces remain available</span>
    </div>
  );
}
