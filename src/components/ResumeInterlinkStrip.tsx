import React, { useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Link2,
  Plus,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { WorkspaceProfile } from '../types';
import {
  ResumeInterlinkBundle,
  dismissInterlinkSuggestion,
  restoreDismissedInterlinkSuggestions,
  updateInterlinkSettings,
} from '../utils/resumeInterlink';

export interface InterlinkStripItem {
  id: string;
  title: string;
  detail?: string;
  meta?: string;
  applied?: boolean;
  actionLabel?: string;
  onApply: () => void;
  dismissible?: boolean;
}

interface ResumeInterlinkStripProps {
  profile: WorkspaceProfile;
  bundle: ResumeInterlinkBundle;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  featureLabel: string;
  subtitle: string;
  items: InterlinkStripItem[];
  onApplyAll?: () => void;
  applyAllLabel?: string;
  defaultExpanded?: boolean;
}

export function ResumeInterlinkStrip({
  profile,
  bundle,
  onUpdateProfile,
  featureLabel,
  subtitle,
  items,
  onApplyAll,
  applyAllLabel = 'Apply All',
  defaultExpanded = false,
}: ResumeInterlinkStripProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);

  if (!bundle.hasContext) return null;

  const autoSyncOn = bundle.settings.autoSyncEnabled;
  const pendingItems = items.filter((i) => !i.applied);
  const dismissedCount = bundle.settings.dismissedSuggestionIds.length;

  // When user paused auto-suggestions, stay unobtrusive with a 1-line resume toggle
  if (!autoSyncOn) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-slate-500 dark:text-slate-400 min-w-0">
          <Link2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            Resume auto-suggestions are paused for custom manual mode.
          </span>
        </div>
        <button
          type="button"
          onClick={() =>
            onUpdateProfile((prev) => updateInterlinkSettings(prev, { autoSyncEnabled: true }))
          }
          className="text-xs font-semibold accent-text hover:underline whitespace-nowrap shrink-0"
        >
          Resume Auto-Suggestions
        </button>
      </div>
    );
  }

  if (items.length === 0 && dismissedCount === 0) return null;

  const sourceSummary = [
    bundle.primaryResume ? `Resume: ${bundle.primaryResume.title}` : 'Career Profile',
    bundle.effectiveTargetRole ? `Target: ${bundle.effectiveTargetRole}` : null,
    bundle.effectiveSkills.length > 0 ? `${bundle.effectiveSkills.length} skills linked` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <section
      aria-label={`Resume-linked suggestions for ${featureLabel}`}
      className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
    >
      {/* Compact Header Bar */}
      <div className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
              <Sparkles className="w-3.5 h-3.5 accent-text shrink-0" />
              Resume-Linked {featureLabel} Suggestions
            </span>
            <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
              {pendingItems.length > 0
                ? `${pendingItems.length} ready · optional`
                : 'All current suggestions applied'}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {sourceSummary} — {subtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onApplyAll && pendingItems.length > 1 && (
            <button
              type="button"
              onClick={onApplyAll}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg accent-bg text-white text-xs font-semibold whitespace-nowrap hover:opacity-95 transition-opacity"
            >
              <Plus className="w-3.5 h-3.5" />
              {applyAllLabel} ({pendingItems.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {expanded ? (
              <>
                Hide <ChevronUp className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                Review ({items.length}) <ChevronDown className="w-3.5 h-3.5" />
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() =>
              onUpdateProfile((prev) => updateInterlinkSettings(prev, { autoSyncEnabled: false }))
            }
            title="Pause resume auto-suggestions (use pure manual/custom mode)"
            className="text-[11px] font-medium text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 px-1.5 py-1 whitespace-nowrap"
          >
            Pause
          </button>
        </div>
      </div>

      {/* Expandable Suggestions List (1-col mobile, 2-col desktop, zero horizontal scroll) */}
      {expanded && (
        <div className="px-4 pb-4 pt-3 border-t border-slate-100 dark:border-slate-800 space-y-3 bg-slate-50/50 dark:bg-slate-900/30">
          {items.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-lg p-3 flex flex-col justify-between gap-2.5"
                >
                  <div className="min-w-0">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                        {item.title}
                      </div>
                      {item.dismissible !== false && !item.applied && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateProfile((prev) => dismissInterlinkSuggestion(prev, item.id))
                          }
                          aria-label={`Dismiss suggestion: ${item.title}`}
                          title="Dismiss suggestion"
                          className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    {item.detail && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                        {item.detail}
                      </p>
                    )}
                    {item.meta && (
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1.5 font-mono-num">
                        {item.meta}
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-end">
                    {item.applied ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                        <Check className="w-3.5 h-3.5" /> Added to {featureLabel}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={item.onApply}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors whitespace-nowrap"
                      >
                        <Plus className="w-3 h-3" />
                        {item.actionLabel || `Add to ${featureLabel}`}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-500 dark:text-slate-400 flex flex-wrap items-center justify-between gap-2">
              <span>All suggestions for this view were dismissed. You can restore them anytime.</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              Your custom entries are never overwritten — pick only the suggestions you want.
            </span>
            {dismissedCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  onUpdateProfile((prev) => restoreDismissedInterlinkSuggestions(prev))
                }
                className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-300 hover:underline whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" />
                Restore {dismissedCount} dismissed
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
