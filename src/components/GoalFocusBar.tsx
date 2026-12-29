import React from 'react';
import {
  ArrowRight,
  Briefcase,
  Compass,
  GraduationCap,
  LayoutGrid,
  Mic,
} from 'lucide-react';
import { WorkspaceView } from '../types';
import {
  FOCUS_MODE_ORDER,
  FOCUS_MODES,
  FocusGoalId,
} from '../utils/focusModeConfig';

interface GoalFocusBarProps {
  focusMode: FocusGoalId;
  onChangeFocusMode: (mode: FocusGoalId) => void;
  onNavigateView: (view: WorkspaceView) => void;
}

const MODE_ICON: Record<FocusGoalId, React.ReactNode> = {
  'job-hunt': <Briefcase className="w-3.5 h-3.5" />,
  'interview-week': <Mic className="w-3.5 h-3.5" />,
  upskill: <GraduationCap className="w-3.5 h-3.5" />,
  all: <LayoutGrid className="w-3.5 h-3.5" />,
};

export function GoalFocusBar({
  focusMode,
  onChangeFocusMode,
  onNavigateView,
}: GoalFocusBarProps) {
  const activeDef = FOCUS_MODES[focusMode];

  return (
    <section
      aria-label="Workspace focus goal"
      className="mb-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
            <Compass className="w-3.5 h-3.5 accent-text" />
            Choose Your Current Focus
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {activeDef.tagline}
          </p>
        </div>

        <div
          role="radiogroup"
          aria-label="Focus mode selector"
          className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5"
        >
          {FOCUS_MODE_ORDER.map((id) => {
            const def = FOCUS_MODES[id];
            const selected = focusMode === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => onChangeFocusMode(id)}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors whitespace-nowrap ${
                  selected
                    ? 'accent-soft-bg accent-text border-indigo-300/80 dark:border-indigo-700/70'
                    : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {MODE_ICON[id]}
                <span>{def.shortLabel}</span>
              </button>
            );
          })}
        </div>
      </div>

      {activeDef.quickSteps.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          {activeDef.quickSteps.map((step, idx) => (
            <button
              key={step.view}
              type="button"
              onClick={() => onNavigateView(step.view)}
              className="group flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 hover:border-indigo-400/70 dark:hover:border-indigo-500/60 hover:bg-white dark:hover:bg-slate-900 transition-colors text-left"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {idx + 1}. {step.label}
                </div>
                <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  {step.hint}
                </div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 shrink-0 text-slate-400 group-hover:text-indigo-500 group-hover:translate-x-0.5 transition-all" />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
