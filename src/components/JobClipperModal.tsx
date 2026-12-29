import React, { useMemo, useState } from 'react';
import {
  Bookmark,
  Check,
  Copy,
  Download,
  Loader2,
  Puzzle,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ModalPortal } from './ModalPortal';
import {
  SUPPORTED_CLIPPER_BOARDS,
  buildClipperExtensionZipBlob,
  buildJobClipperBookmarklet,
} from '../utils/jobClipperKit';

interface JobClipperModalProps {
  onClose: () => void;
  onShowToast?: (text: string, type?: 'success' | 'error') => void;
}

export function JobClipperModal({ onClose, onShowToast }: JobClipperModalProps) {
  const [tab, setTab] = useState<'bookmarklet' | 'extension'>('bookmarklet');
  const [copied, setCopied] = useState(false);
  const [zipBusy, setZipBusy] = useState(false);

  const appOrigin = useMemo(() => {
    if (typeof window !== 'undefined' && window.location?.origin) {
      return window.location.origin;
    }
    return 'https://pathfinder.app';
  }, []);

  const bookmarkletCode = useMemo(() => buildJobClipperBookmarklet(appOrigin), [appOrigin]);

  const handleCopyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(bookmarkletCode);
      setCopied(true);
      onShowToast?.('Copied 1-Click Job Clipper bookmarklet code.', 'success');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onShowToast?.('Clipboard permission blocked — select and copy manually.', 'error');
    }
  };

  const handleDownloadExtension = async () => {
    setZipBusy(true);
    try {
      const blob = await buildClipperExtensionZipBlob(appOrigin);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'pathfinder-job-clipper-extension-mv3.zip';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      onShowToast?.('Downloaded Chrome / Edge MV3 Extension (.zip).', 'success');
    } catch {
      onShowToast?.('Failed to package extension ZIP.', 'error');
    } finally {
      setZipBusy(false);
    }
  };

  return (
    <ModalPortal onEscape={onClose}>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm"
        onClick={onClose}
      >
        <div
          className="w-full max-w-xl max-h-[88dvh] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xl flex flex-col"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="sticky top-0 z-10 bg-white dark:bg-[#111827] px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                1-Click Job Clipper (Bookmarklet &amp; Extension)
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                Clip jobs from any board directly into PathFinder Jobs Hub with auto-match scoring.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close job clipper modal"
              className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            {/* Supported boards */}
            <div className="text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
              <strong className="text-slate-800 dark:text-slate-200">Works on:</strong>{' '}
              {SUPPORTED_CLIPPER_BOARDS.join(' · ')} + any site using standard JobPosting schema
            </div>

            {/* Mode tabs */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setTab('bookmarklet')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  tab === 'bookmarklet'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Bookmark className="w-3.5 h-3.5" />
                Bookmarklet (All Browsers)
              </button>
              <button
                type="button"
                onClick={() => setTab('extension')}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  tab === 'extension'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                <Puzzle className="w-3.5 h-3.5" />
                Chrome / Edge Extension
              </button>
            </div>

            {tab === 'bookmarklet' ? (
              <div className="space-y-3">
                <ol className="list-decimal list-inside text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
                  <li>Click <strong>Copy Bookmarklet Code</strong> below.</li>
                  <li>
                    Create a new bookmark in Chrome, Edge, Safari, Brave, or Firefox named{' '}
                    <strong>Clip to PathFinder</strong>.
                  </li>
                  <li>Paste the copied code into the bookmark&apos;s <strong>URL</strong> field and save.</li>
                  <li>
                    Open any job listing and click that bookmark — it imports straight into{' '}
                    <code className="text-[11px] font-mono">/jobs</code> and calculates your skill match %.
                  </li>
                </ol>

                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                    Bookmarklet Code (pre-pointed to {appOrigin})
                  </label>
                  <textarea
                    readOnly
                    rows={4}
                    value={bookmarkletCode}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full px-3 py-2 text-[11px] font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={handleCopyBookmarklet}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg"
                  >
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? 'Copied!' : 'Copy Bookmarklet Code'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-slate-700 dark:text-slate-300">
                  Download a ready-to-load <strong>Manifest V3 Chrome &amp; Edge extension</strong> with a preview popup that lets you edit Title, Company, Location, Salary, and Description before sending to PathFinder Studio.
                </p>

                <ol className="list-decimal list-inside text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
                  <li>Download and unzip <strong>pathfinder-job-clipper-extension-mv3.zip</strong>.</li>
                  <li>
                    Open <code className="font-mono text-[11px]">chrome://extensions</code> or{' '}
                    <code className="font-mono text-[11px]">edge://extensions</code>.
                  </li>
                  <li>Turn on <strong>Developer mode</strong> (top-right).</li>
                  <li>Click <strong>Load unpacked</strong> and pick the unzipped folder.</li>
                </ol>

                <div className="flex items-start gap-2 text-[11px] text-emerald-800 dark:text-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-lg px-3 py-2">
                  <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    Minimal permissions only (<strong>activeTab</strong> &amp; <strong>scripting</strong> on click). No background tracking, no broad website access, and safe URL validation on import.
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={zipBusy}
                    onClick={handleDownloadExtension}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50"
                  >
                    {zipBusy ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Download className="w-3.5 h-3.5" />
                    )}
                    {zipBusy ? 'Packaging ZIP…' : 'Download Extension (.zip)'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
