import React, { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  KeyRound,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { AdminMonitorView } from './AdminMonitorView';

interface SeparateAdminAppProps {
  onBackToApp: () => void;
  onOpenAdminPortal: () => void;
  ownerEmail?: string | null;
}

export function SeparateAdminApp({
  onBackToApp,
  onOpenAdminPortal,
  ownerEmail,
}: SeparateAdminAppProps) {
  const [copiedUrl, setCopiedUrl] = useState(false);

  const handleCopyUrl = async () => {
    try {
      const url = `${window.location.origin}/admin`;
      await navigator.clipboard.writeText(url);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="min-h-dvh bg-slate-50 dark:bg-[#0B0F19] text-slate-900 dark:text-slate-100 flex flex-col">
      {/* Standalone Admin Application Header */}
      <header className="sticky top-0 z-30 pt-safe pl-safe pr-safe border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md">
        <div className="min-h-14 py-2 px-4 sm:px-6 lg:px-8 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-900 dark:bg-indigo-600 flex items-center justify-center shrink-0">
              <Server className="w-4 h-4 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-display text-sm sm:text-base font-bold truncate">
                  PathFinder Admin Application
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                  <ShieldCheck className="w-3 h-3" />
                  Owner Standalone App
                </span>
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                Live System Health · API Telemetry · Client Errors · QA/UAT &amp; Deployment
                {ownerEmail ? ` · ${ownerEmail}` : ''}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyUrl}
              title="Copy direct Admin Application URL (/admin)"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {copiedUrl ? (
                <Check className="w-3.5 h-3.5 text-emerald-500" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">
                {copiedUrl ? 'Copied /admin URL' : 'Copy App URL'}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenAdminPortal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-xs"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Admin Portal</span>
            </button>

            <button
              type="button"
              onClick={onBackToApp}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>User App</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Standalone Admin Application Workspace */}
      <main className="flex-1 w-full max-w-[var(--content-max-w)] mx-auto px-[var(--gutter-x)] pl-safe pr-safe pt-[calc(1.5rem+var(--edge-breathe-y))] pb-[calc(3rem+env(safe-area-inset-bottom,0px)+var(--edge-breathe-y))]">
        <AdminMonitorView />
      </main>
    </div>
  );
}
