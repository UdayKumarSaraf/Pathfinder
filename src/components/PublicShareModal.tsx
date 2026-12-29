import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Eye,
  Globe,
  Loader2,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import {
  PublicSharePayload,
  SavedShareHandle,
  deletePublicShare,
  fetchPublicShareStats,
  loadSavedShareHandles,
  publishPublicShare,
  removeShareHandle,
  saveShareHandle,
  slugifyShareBase,
} from '../utils/publicShareClient';

interface PublicShareModalProps {
  open: boolean;
  onClose: () => void;
  refKey: string;
  defaultSlugBase: string;
  buildPayload: (slug: string) => PublicSharePayload;
  onShowToast?: (text: string, type?: 'success' | 'error') => void;
}

export function PublicShareModal({
  open,
  onClose,
  refKey,
  defaultSlugBase,
  buildPayload,
  onShowToast,
}: PublicShareModalProps) {
  const [handle, setHandle] = useState<SavedShareHandle | null>(null);
  const [slugInput, setSlugInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [statsBusy, setStatsBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');

  useEffect(() => {
    if (!open) return;
    const saved = loadSavedShareHandles()[refKey] || null;
    setHandle(saved);
    setSlugInput(saved?.slug || slugifyShareBase(defaultSlugBase));
    setError(null);
    setConfirmDelete(false);
    setCopied(false);

    if (saved) {
      fetchPublicShareStats(saved.slug)
        .then((stats) => {
          const refreshed: SavedShareHandle = {
            ...saved,
            views: stats.views,
            lastViewedAt: stats.lastViewedAt,
            updatedAt: stats.updatedAt,
          };
          saveShareHandle(refreshed);
          setHandle(refreshed);
        })
        .catch(() => {
          // ignore if server restarted or link removed
        });
    }
  }, [open, refKey, defaultSlugBase]);

  const activeShareUrl =
    handle && typeof window !== 'undefined'
      ? `${window.location.origin}/s/${handle.slug}`
      : '';

  useEffect(() => {
    if (!open || !activeShareUrl) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(activeShareUrl, {
      width: 240,
      margin: 2,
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
  }, [open, activeShareUrl]);

  if (!open) return null;

  const handlePublish = async () => {
    setBusy(true);
    setError(null);
    try {
      const targetSlug = slugifyShareBase(slugInput);
      const payload = buildPayload(targetSlug);
      const isSameSlug = handle?.slug === targetSlug;
      const result = await publishPublicShare(
        payload,
        isSameSlug ? handle?.manageToken : undefined
      );
      const nextHandle: SavedShareHandle = {
        refKey,
        slug: result.slug,
        manageToken: result.manageToken,
        kind: payload.kind,
        title: payload.title,
        views: result.views,
        lastViewedAt: result.lastViewedAt,
        updatedAt: result.updatedAt,
      };
      saveShareHandle(nextHandle);
      setHandle(nextHandle);
      setSlugInput(result.slug);
      onShowToast?.(
        isSameSlug ? 'Updated live share link.' : 'Published public share link!',
        'success'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish link.');
    } finally {
      setBusy(false);
    }
  };

  const handleRefreshStats = async () => {
    if (!handle) return;
    setStatsBusy(true);
    setError(null);
    try {
      const stats = await fetchPublicShareStats(handle.slug);
      const next: SavedShareHandle = {
        ...handle,
        views: stats.views,
        lastViewedAt: stats.lastViewedAt,
        updatedAt: stats.updatedAt,
      };
      saveShareHandle(next);
      setHandle(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not refresh view count.');
    } finally {
      setStatsBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!handle) return;
    setBusy(true);
    setError(null);
    try {
      await deletePublicShare(handle.slug, handle.manageToken);
      removeShareHandle(refKey);
      setHandle(null);
      setConfirmDelete(false);
      onShowToast?.('Unpublished public link.', 'success');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not unpublish link.');
    } finally {
      setBusy(false);
    }
  };

  const handleCopyLink = async () => {
    if (!activeShareUrl) return;
    try {
      await navigator.clipboard.writeText(activeShareUrl);
      setCopied(true);
      onShowToast?.('Copied public link.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError('Could not copy to clipboard — select the link manually.');
    }
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl || !handle) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `${handle.slug}-qr.png`;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  return (
    <ModalPortal onEscape={onClose}>
      <div
        className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          className="w-full max-w-lg max-h-[90dvh] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Globe className="w-4 h-4 accent-text" />
              Share Public Link &amp; QR Code
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close share dialog"
              className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4 text-xs">
            <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
              Publish a clean, read-only public link recruiters can open without signing in.
              Includes a downloadable QR code and live view counter.
            </p>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                Custom Public Slug
              </label>
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                <div className="flex-1 min-w-0 flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 overflow-hidden">
                  <span className="px-2.5 py-2 text-[11px] text-slate-500 border-r border-slate-200 dark:border-slate-700 shrink-0">
                    /s/
                  </span>
                  <input
                    type="text"
                    value={slugInput}
                    onChange={(e) => setSlugInput(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''))}
                    placeholder="your-name-role"
                    className="w-full min-w-0 px-2.5 py-2 text-xs bg-transparent text-slate-900 dark:text-slate-100 outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={handlePublish}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50 whitespace-nowrap"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Globe className="w-3.5 h-3.5" />}
                  {handle && handle.slug === slugifyShareBase(slugInput) ? 'Update Live' : 'Publish Link'}
                </button>
              </div>
            </div>

            {error && (
              <div className="p-2.5 rounded-lg border border-rose-200 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-[11px] text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}

            {handle && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-col sm:flex-row items-center gap-4">
                  <div className="shrink-0 bg-white p-2 rounded-xl border border-slate-200 shadow-xs">
                    {qrDataUrl ? (
                      <img
                        src={qrDataUrl}
                        alt={`QR code for ${handle.slug}`}
                        className="w-32 h-32 block"
                      />
                    ) : (
                      <div className="w-32 h-32 flex items-center justify-center text-[10px] text-slate-400">
                        Generating QR…
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0 space-y-2.5 w-full">
                    <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-2">
                        <Eye className="w-4 h-4 accent-text" />
                        <div>
                          <div className="font-display text-lg font-bold tabular-nums leading-tight text-slate-900 dark:text-slate-100">
                            {handle.views}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {handle.views === 1 ? 'Total View' : 'Total Views'}
                            {handle.lastViewedAt
                              ? ` · Last: ${new Date(handle.lastViewedAt).toLocaleDateString()}`
                              : ''}
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={statsBusy}
                        onClick={handleRefreshStats}
                        title="Refresh view count"
                        className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${statsBusy ? 'animate-spin' : ''}`} />
                      </button>
                    </div>

                    <div className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px] font-mono truncate text-slate-700 dark:text-slate-200">
                      {activeShareUrl}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                        {copied ? 'Copied' : 'Copy Link'}
                      </button>
                      <button
                        type="button"
                        disabled={!qrDataUrl}
                        onClick={handleDownloadQr}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                      >
                        <Download className="w-3.5 h-3.5" />
                        QR PNG
                      </button>
                      <a
                        href={`${activeShareUrl}?preview=1`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold rounded-lg text-white accent-bg"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Open
                      </a>
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                  {confirmDelete ? (
                    <div className="flex items-center gap-2 w-full justify-between">
                      <span className="text-[11px] text-rose-600 dark:text-rose-400">
                        Unpublish this link permanently?
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDelete(false)}
                          className="px-2.5 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={handleDelete}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded bg-rose-600 text-white"
                        >
                          Unpublish
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(true)}
                      className="inline-flex items-center gap-1 text-[11px] text-rose-600 dark:text-rose-400 hover:underline"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Unpublish Public Link
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
