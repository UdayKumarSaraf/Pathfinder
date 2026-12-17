import React from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldAlert, X } from 'lucide-react';
import { ModalPortal } from './ModalPortal';

export interface WorkspaceConfirmSpec {
  title: string;
  description: string;
  impactLabel: string;
  tone?: 'primary' | 'warning' | 'danger';
  details: { label: string; value: string }[];
  previewLabel?: string;
  previewText?: string;
  confirmLabel: string;
}

interface WorkspaceConfirmModalProps {
  spec: WorkspaceConfirmSpec | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

/**
 * Mandatory explicit confirmation modal before any mutating or destructive
 * Google Workspace operation (sending email, creating drafts, modifying Gmail,
 * creating/overwriting/appending Google Sheets, or replacing tracker rows).
 */
export function WorkspaceConfirmModal({
  spec,
  busy = false,
  onCancel,
  onConfirm,
}: WorkspaceConfirmModalProps) {
  if (!spec) return null;

  const tone = spec.tone || 'primary';
  const confirmButtonClass =
    tone === 'danger'
      ? 'bg-rose-600 hover:bg-rose-700 text-white'
      : tone === 'warning'
        ? 'bg-amber-600 hover:bg-amber-700 text-white'
        : 'accent-bg text-white hover:opacity-95';

  const headerIcon =
    tone === 'danger' ? (
      <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
    ) : tone === 'warning' ? (
      <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
    ) : (
      <CheckCircle2 className="w-5 h-5 accent-text shrink-0" />
    );

  return (
    <ModalPortal onEscape={busy ? undefined : onCancel}>
      <div
        className="fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/70 backdrop-blur-[2px] p-3 sm:p-4 pt-safe pb-safe pl-safe pr-safe"
        role="dialog"
        aria-modal="true"
        aria-labelledby="workspace-confirm-title"
        onClick={(e) => {
          if (e.target === e.currentTarget && !busy) onCancel();
        }}
      >
        <div className="w-full max-w-lg max-h-[88dvh] flex flex-col bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden">
          <div className="shrink-0 sticky top-0 z-10 bg-white dark:bg-[#111827] px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="mt-0.5">{headerIcon}</div>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {spec.impactLabel}
              </p>
              <h3
                id="workspace-confirm-title"
                className="font-display text-base font-bold text-slate-900 dark:text-slate-100 mt-0.5"
              >
                {spec.title}
              </h3>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="Cancel action"
            className="p-1.5 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded-lg disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 p-5 space-y-4 overflow-y-auto overscroll-contain">
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {spec.description}
          </p>

          {spec.details.length > 0 && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 divide-y divide-slate-200/70 dark:divide-slate-800">
              {spec.details.map((row, idx) => (
                <div
                  key={`${row.label}-${idx}`}
                  className="px-3.5 py-2 flex items-start justify-between gap-4 text-xs"
                >
                  <span className="text-slate-500 dark:text-slate-400 shrink-0 font-medium">
                    {row.label}
                  </span>
                  <span className="text-slate-900 dark:text-slate-100 text-right break-all font-medium">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>
          )}

          {spec.previewText && (
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                {spec.previewLabel || 'Content Preview'}
              </span>
              <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap font-sans max-h-44 overflow-y-auto leading-relaxed">
                {spec.previewText}
              </pre>
            </div>
          )}
        </div>

        <div className="shrink-0 sticky bottom-0 z-10 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-opacity disabled:opacity-60 ${confirmButtonClass}`}
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
            {spec.confirmLabel}
          </button>
        </div>
        </div>
      </div>
    </ModalPortal>
  );
}
