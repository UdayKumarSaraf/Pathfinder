import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  FileDown,
  Mail,
  Maximize2,
  Minimize2,
  Paperclip,
  QrCode,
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
import { ModalPortal } from './ModalPortal';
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
  const [qrExpanded, setQrExpanded] = useState(false);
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
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const resolvedUrl = (
    launchUrl || (typeof window !== 'undefined' ? window.location.origin : '')
  ).trim();

  useEffect(() => {
    if (!showGuide) return;
    if (!resolvedUrl) return;
    let cancelled = false;
    QRCode.toDataURL(resolvedUrl, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0f172a', light: '#ffffff' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [showGuide, resolvedUrl]);

  useEffect(() => {
    if (userEmail && !recipientEmail) {
      setRecipientEmail(userEmail);
    }
  }, [userEmail, recipientEmail]);

  const lastHandledTriggerRef = useRef<number>(externalOpenTrigger || 0);

  useEffect(() => {
    if (!externalOpenTrigger || externalOpenTrigger <= lastHandledTriggerRef.current) {
      return;
    }
    lastHandledTriggerRef.current = externalOpenTrigger;
    if (isInstalled) return;
    if (isInstallable) {
      install();
    } else {
      setShowGuide(true);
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
      await navigator.clipboard.writeText(resolvedUrl || window.location.origin);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleDownloadLauncher = () => {
    const kit = buildAppInstallEmailKit(resolvedUrl || window.location.origin);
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

  const closeGuide = () => {
    setQrExpanded(false);
    setShowGuide(false);
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install PathFinder Studio mobile app or scan phone QR code"
        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-medium transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'min-h-[38px] px-2.5 py-1.5 text-xs' : 'w-full min-h-[42px] px-3 py-2 text-xs'
        }`}
      >
        {isIOS || compact ? (
          <Smartphone className="w-3.5 h-3.5 shrink-0 accent-text" />
        ) : (
          <Download className="w-3.5 h-3.5 shrink-0 accent-text" />
        )}
        <span className={compact ? 'hidden sm:inline' : ''}>
          {isIOS ? 'Install on iOS' : 'Mobile App'}
        </span>
        {compact && <span className="sm:hidden">App</span>}
      </button>

      {showGuide && (
        <ModalPortal onEscape={confirmSpec ? undefined : closeGuide}>
          <div
            className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-950/70 backdrop-blur-xs p-0 sm:p-4 pt-safe pl-safe pr-safe"
            role="dialog"
            aria-modal="true"
            aria-label="Open and Install PathFinder Studio Mobile App"
            onClick={(e) => {
              if (e.target === e.currentTarget) closeGuide();
            }}
          >
            <div className="w-full sm:max-w-lg max-h-[88dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#111827] border-t sm:border border-slate-200 dark:border-slate-800 shadow-2xl animate-sheet-up sm:animate-none">
              {/* Pinned Header (Always visible in portrait & landscape) */}
              <div className="shrink-0 sticky top-0 z-10 bg-white dark:bg-[#111827] px-4 sm:px-6 pt-2.5 sm:pt-4 pb-3 border-b border-slate-200 dark:border-slate-800">
                <div className="sm:hidden w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mb-2.5" />
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    {platform === 'desktop' ? (
                      <QrCode className="w-4 h-4 accent-text shrink-0" />
                    ) : (
                      <Smartphone className="w-4 h-4 accent-text shrink-0" />
                    )}
                    <h3 className="font-display text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                      Mobile App &amp; Install Guide
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={closeGuide}
                    aria-label="Close install guide"
                    className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scrollable Body */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 space-y-3.5">
                {/* Scannable Phone QR Handoff Card */}
                <div className="p-3.5 sm:p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-center gap-4">
                  <div className="flex flex-col items-center gap-2 shrink-0">
                    {qrDataUrl ? (
                      <div
                        className={`p-2.5 rounded-2xl bg-white border border-slate-200 shadow-xs transition-all ${
                          qrExpanded ? 'w-56 h-56 sm:w-64 sm:h-64' : 'w-40 h-40 sm:w-44 sm:h-44'
                        }`}
                      >
                        <img
                          src={qrDataUrl}
                          alt="QR code to open PathFinder Studio on mobile phone"
                          className="w-full h-full block object-contain"
                          referrerPolicy="no-referrer"
                        />
                      </div>
                    ) : (
                      <div className="w-40 h-40 rounded-2xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                        <QrCode className="w-10 h-10 text-slate-400" />
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setQrExpanded((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[11px] font-medium accent-text hover:underline"
                    >
                      {qrExpanded ? (
                        <>
                          <Minimize2 className="w-3 h-3" />
                          <span>Compact QR</span>
                        </>
                      ) : (
                        <>
                          <Maximize2 className="w-3 h-3" />
                          <span>Enlarge QR Code</span>
                        </>
                      )}
                    </button>
                  </div>

                  <div className="space-y-1.5 text-center sm:text-left min-w-0 flex-1">
                    <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Scan with iPhone or Android Camera
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      Point your phone camera at this QR code to open the mobile touch version
                      directly in Safari or Chrome, then add it to your Home Screen.
                    </p>
                    <div className="p-2 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-[11px] font-mono-num text-slate-600 dark:text-slate-300 break-all">
                      {resolvedUrl}
                    </div>
                  </div>
                </div>

                {isInIframe && (
                  <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800 text-xs text-indigo-800 dark:text-indigo-200 leading-relaxed">
                    Tip: Open the shared app URL in a standalone browser tab on your phone (outside
                    embedded previews) to unlock 1-tap Home Screen installation.
                  </div>
                )}

                <div className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300">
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
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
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
                              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 accent-ring"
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
                              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 accent-ring"
                            />
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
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
              </div>

              {/* Pinned Footer Actions (Always reachable in portrait & landscape) */}
              <div className="shrink-0 sticky bottom-0 z-10 px-4 sm:px-6 py-3 pb-safe border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyUrl}
                  className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copied ? 'App URL Copied!' : 'Copy App URL'}</span>
                </button>
                <button
                  type="button"
                  onClick={closeGuide}
                  className="flex-1 min-h-[42px] py-2 px-3 text-xs font-semibold text-white accent-bg rounded-xl"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        </ModalPortal>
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
      className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:bottom-4 left-3.5 right-3.5 sm:right-auto sm:left-4 z-40 flex items-center gap-2 rounded-xl bg-amber-600 px-3.5 py-2.5 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>Offline mode — local workspaces remain available</span>
    </div>
  );
}
