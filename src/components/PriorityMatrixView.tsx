import React, { useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  Check,
  Plus,
  Search,
  Pin,
  Trash2,
  Edit3,
  X,
} from 'lucide-react';
import {
  FRAMEWORK_META,
  PrioritizationFramework,
  TaskItem,
  WorkspaceProfile,
} from '../types';
import { uid } from '../utils/workspaceHelpers';
import {
  applyAllTaskSuggestionsToProfile,
  applyTaskSuggestionToProfile,
  buildResumeInterlinkBundle,
} from '../utils/resumeInterlink';
import { ResumeInterlinkStrip } from './ResumeInterlinkStrip';

interface PriorityMatrixViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
}

type StatusFilter = 'all' | 'active' | 'completed';

interface Bucket {
  id: string;
  title: string;
  subtitle: string;
  capacity?: number;
  tasks: TaskItem[];
  defaultsForNew: Partial<TaskItem>;
}

export function PriorityMatrixView({ profile, onUpdateProfile }: PriorityMatrixViewProps) {
  const framework = profile.preferences.prioritizationFramework;
  const isPro = profile.preferences.experienceLevel === 'pro';
  const impactWeight = profile.preferences.impactWeight ?? 3;
  const speedWeight = profile.preferences.speedWeight ?? 2;

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [creatingDefaults, setCreatingDefaults] = useState<Partial<TaskItem> | null>(null);

  const setFramework = (next: PrioritizationFramework) => {
    onUpdateProfile((prev) => ({
      ...prev,
      preferences: { ...prev.preferences, prioritizationFramework: next },
      updatedAt: new Date().toISOString(),
    }));
  };

  const setWeights = (nextImpact: number, nextSpeed: number) => {
    onUpdateProfile((prev) => ({
      ...prev,
      preferences: {
        ...prev.preferences,
        impactWeight: nextImpact,
        speedWeight: nextSpeed,
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const weightedScore = (t: TaskItem) =>
    Math.round(((t.impact * impactWeight + t.speed * speedWeight) / (impactWeight + speedWeight)) * 10) / 10;

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profile.tasks
      .filter((t) => {
        if (statusFilter === 'active' && t.completed) return false;
        if (statusFilter === 'completed' && !t.completed) return false;
        if (!q) return true;
        return (
          t.title.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.completed !== b.completed) return a.completed ? 1 : -1;
        return (
          b.impact * impactWeight +
          b.speed * speedWeight -
          (a.impact * impactWeight + a.speed * speedWeight)
        );
      });
  }, [profile.tasks, searchQuery, statusFilter, impactWeight, speedWeight]);

  const buckets: Bucket[] = useMemo(() => {
    if (framework === 'eisenhower') {
      return [
        {
          id: 'do-first',
          title: 'Do First',
          subtitle: 'Urgent & Important · Execute immediately',
          tasks: filteredTasks.filter((t) => t.urgent && t.important),
          defaultsForNew: { urgent: true, important: true, impact: 9, speed: 8, ruleTier: 'big' },
        },
        {
          id: 'schedule',
          title: 'Schedule',
          subtitle: 'Important, Not Urgent · Block dedicated focus time',
          tasks: filteredTasks.filter((t) => !t.urgent && t.important),
          defaultsForNew: { urgent: false, important: true, impact: 9, speed: 5, ruleTier: 'medium' },
        },
        {
          id: 'delegate',
          title: 'Delegate or Automate',
          subtitle: 'Urgent, Lower Importance · Streamline or timebox',
          tasks: filteredTasks.filter((t) => t.urgent && !t.important),
          defaultsForNew: { urgent: true, important: false, impact: 4, speed: 8, ruleTier: 'small' },
        },
        {
          id: 'eliminate',
          title: 'Defer or Eliminate',
          subtitle: 'Neither Urgent nor Important · Cut scope ruthlessly',
          tasks: filteredTasks.filter((t) => !t.urgent && !t.important),
          defaultsForNew: { urgent: false, important: false, impact: 3, speed: 4, ruleTier: 'small' },
        },
      ];
    }

    if (framework === '1-3-5') {
      return [
        {
          id: 'big',
          title: '1 Big Priority',
          subtitle: 'The single outcome that makes the sprint succeed',
          capacity: 1,
          tasks: filteredTasks.filter((t) => t.ruleTier === 'big'),
          defaultsForNew: { ruleTier: 'big', impact: 10, speed: 6, urgent: true, important: true },
        },
        {
          id: 'medium',
          title: '3 Medium Priorities',
          subtitle: 'Substantial progress blocks requiring focused sessions',
          capacity: 3,
          tasks: filteredTasks.filter((t) => t.ruleTier === 'medium'),
          defaultsForNew: { ruleTier: 'medium', impact: 8, speed: 7, urgent: false, important: true },
        },
        {
          id: 'small',
          title: '5 Small Quick Wins',
          subtitle: 'Fast outreach, cleanups, and momentum builders under 45m',
          capacity: 5,
          tasks: filteredTasks.filter((t) => t.ruleTier === 'small'),
          defaultsForNew: { ruleTier: 'small', impact: 6, speed: 9, urgent: false, important: false },
        },
      ];
    }

    // Default: impact-speed (1-10 scale)
    return [
      {
        id: 'quick-wins',
        title: 'Quick Wins',
        subtitle: 'High Impact (7–10) · High Speed (7–10)',
        tasks: filteredTasks.filter((t) => t.impact >= 7 && t.speed >= 7),
        defaultsForNew: { impact: 9, speed: 9, urgent: true, important: true, ruleTier: 'medium' },
      },
      {
        id: 'major-bets',
        title: 'Major Strategic Bets',
        subtitle: 'High Impact (7–10) · Deeper Effort (Speed 1–6)',
        tasks: filteredTasks.filter((t) => t.impact >= 7 && t.speed <= 6),
        defaultsForNew: { impact: 9, speed: 5, urgent: false, important: true, ruleTier: 'big' },
      },
      {
        id: 'fill-ins',
        title: 'Fast Fill-Ins',
        subtitle: 'Moderate Impact (1–6) · High Speed (7–10)',
        tasks: filteredTasks.filter((t) => t.impact <= 6 && t.speed >= 7),
        defaultsForNew: { impact: 5, speed: 9, urgent: false, important: false, ruleTier: 'small' },
      },
      {
        id: 'defer',
        title: 'Low Leverage / Defer',
        subtitle: 'Lower Impact (1–6) · Slower Execution (Speed 1–6)',
        tasks: filteredTasks.filter((t) => t.impact <= 6 && t.speed <= 6),
        defaultsForNew: { impact: 4, speed: 4, urgent: false, important: false, ruleTier: 'small' },
      },
    ];
  }, [filteredTasks, framework]);

  const toggleComplete = (taskId: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const togglePin = (taskId: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, pinnedToday: !t.pinnedToday } : t)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const deleteTask = (taskId: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((t) => t.id !== taskId),
      updatedAt: new Date().toISOString(),
    }));
  };

  const saveTask = (taskData: TaskItem, isNew: boolean) => {
    onUpdateProfile((prev) => ({
      ...prev,
      tasks: isNew
        ? [taskData, ...prev.tasks]
        : prev.tasks.map((t) => (t.id === taskData.id ? taskData : t)),
      updatedAt: new Date().toISOString(),
    }));
    setEditingTask(null);
    setCreatingDefaults(null);
  };

  const completedCount = profile.tasks.filter((t) => t.completed).length;
  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);

  return (
    <div className="cq-panel space-y-5">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <h1 className="fluid-h2 font-semibold text-slate-900 dark:text-slate-100 break-words">
            Smart Priority Matrix
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-num">
            {FRAMEWORK_META[framework].label} · {completedCount}/{profile.tasks.length} completed
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg border border-slate-200/80 dark:border-slate-700/80"
            role="group"
            aria-label="Prioritization framework"
          >
            {(Object.keys(FRAMEWORK_META) as PrioritizationFramework[]).map((fw) => (
              <button
                key={fw}
                type="button"
                onClick={() => setFramework(fw)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  framework === fw
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {FRAMEWORK_META[fw].shortLabel}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() =>
              setCreatingDefaults({
                impact: 8,
                speed: 8,
                urgent: false,
                important: true,
                ruleTier: 'medium',
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white accent-bg rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Add Task
          </button>
        </div>
      </div>

      {/* Resume-Linked Auto-Suggestions (User Controlled) */}
      <ResumeInterlinkStrip
        profile={profile}
        bundle={interlinkBundle}
        onUpdateProfile={onUpdateProfile}
        featureLabel="Priority Matrix"
        subtitle="Add resume-derived tasks to your matrix or keep your own custom priorities."
        items={interlinkBundle.suggestedTasks.map((t) => ({
          id: t.id,
          title: t.title,
          detail: t.description,
          meta: `${t.sourceLabel} · Impact ${t.impact}/10 · Speed ${t.speed}/10 · ${t.effort}`,
          applied: t.alreadyAdded,
          actionLabel: 'Add to Matrix',
          onApply: () => onUpdateProfile((prev) => applyTaskSuggestionToProfile(prev, t)),
        }))}
        onApplyAll={() =>
          onUpdateProfile((prev) =>
            applyAllTaskSuggestionsToProfile(prev, interlinkBundle.suggestedTasks)
          )
        }
        applyAllLabel="Add All Tasks"
      />

      {/* Pro Mode Custom Scoring Weight Sliders */}
      {isPro && (
        <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Pro Scoring Weights
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              Adjust Impact vs. Speed weighting to dynamically re-rank tasks inside each quadrant.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <label className="flex items-center gap-2 text-xs font-mono-num text-slate-700 dark:text-slate-300">
              <span>Impact ×{impactWeight}</span>
              <input
                type="range"
                min={1}
                max={5}
                value={impactWeight}
                onChange={(e) => setWeights(Number(e.target.value), speedWeight)}
                className="w-24 accent-indigo-600"
              />
            </label>
            <label className="flex items-center gap-2 text-xs font-mono-num text-slate-700 dark:text-slate-300">
              <span>Speed ×{speedWeight}</span>
              <input
                type="range"
                min={1}
                max={5}
                value={speedWeight}
                onChange={(e) => setWeights(impactWeight, Number(e.target.value))}
                className="w-24 accent-indigo-600"
              />
            </label>
          </div>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter tasks by title or category..."
            className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
          />
        </div>

        <div className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg self-start">
          {(['all', 'active', 'completed'] as StatusFilter[]).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Matrix Buckets */}
      <div className={framework === '1-3-5' ? 'space-y-4' : 'auto-grid-lg gap-4'}>
        {buckets.map((bucket) => {
          const activeInBucket = bucket.tasks.filter((t) => !t.completed).length;
          return (
            <section
              key={bucket.id}
              className="cq-panel bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col min-w-0"
            >
              <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-baseline gap-2.5">
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {bucket.title}
                    </h2>
                    <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                      {bucket.capacity
                        ? `${activeInBucket}/${bucket.capacity} open`
                        : `${bucket.tasks.length} tasks`}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {bucket.subtitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setCreatingDefaults(bucket.defaultsForNew)}
                  aria-label={`Add task to ${bucket.title}`}
                  className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              {bucket.tasks.length === 0 ? (
                <div className="px-5 py-7 text-center">
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No tasks in this group.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {bucket.tasks.map((task) => (
                    <div
                      key={task.id}
                      className={`px-5 ${isPro ? 'py-2.5' : 'py-3.5'} flex items-start gap-3 group transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/30 ${
                        task.completed ? 'opacity-60' : ''
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleComplete(task.id)}
                        aria-label={task.completed ? 'Mark incomplete' : 'Mark complete'}
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                          task.completed
                            ? 'accent-bg border-transparent text-white'
                            : 'border-slate-300 dark:border-slate-600 hover:border-slate-500'
                        }`}
                      >
                        {task.completed && <Check className="w-3 h-3" />}
                      </button>

                      <div className="flex-1 min-w-0">
                        <p
                          className={`text-sm font-medium leading-snug ${
                            task.completed
                              ? 'line-through text-slate-500 dark:text-slate-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {task.title}
                        </p>
                        {task.description && !isPro && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 line-clamp-2">
                            {task.description}
                          </p>
                        )}
                        <div className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-num flex flex-wrap items-center gap-1.5">
                          <span>Impact {task.impact}/10</span>
                          <span aria-hidden="true">·</span>
                          <span>Speed {task.speed}/10</span>
                          {isPro && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="accent-text font-medium">
                                Wt {weightedScore(task).toFixed(1)}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{task.effort}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-sans">{task.category}</span>
                          {task.pinnedToday && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-sans font-medium accent-text">Pinned Today</span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => togglePin(task.id)}
                          title={task.pinnedToday ? 'Unpin from Daily Focus' : 'Pin to Daily Focus'}
                          aria-label="Toggle daily focus pin"
                          className={`p-1.5 rounded-md transition-colors ${
                            task.pinnedToday
                              ? 'accent-text accent-soft-bg'
                              : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Pin className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTask(task)}
                          title="Edit task"
                          aria-label={`Edit ${task.title}`}
                          className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => deleteTask(task.id)}
                          title="Delete task"
                          aria-label={`Delete ${task.title}`}
                          className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Create / Edit Task Modal */}
      {(editingTask || creatingDefaults) && (
        <TaskEditorModal
          initialTask={editingTask}
          defaults={creatingDefaults || undefined}
          phaseOptions={profile.roadmapPhases.map((p, idx) => ({
            index: idx,
            label: `${p.timeframe}: ${p.title}`,
          }))}
          onClose={() => {
            setEditingTask(null);
            setCreatingDefaults(null);
          }}
          onSave={(task, isNew) => saveTask(task, isNew)}
        />
      )}
    </div>
  );
}

interface TaskEditorModalProps {
  initialTask: TaskItem | null;
  defaults?: Partial<TaskItem>;
  phaseOptions: { index: number; label: string }[];
  onClose: () => void;
  onSave: (task: TaskItem, isNew: boolean) => void;
}

function TaskEditorModal({
  initialTask,
  defaults,
  phaseOptions,
  onClose,
  onSave,
}: TaskEditorModalProps) {
  const isNew = !initialTask;
  const [title, setTitle] = useState(initialTask?.title ?? '');
  const [description, setDescription] = useState(initialTask?.description ?? '');
  const [impact, setImpact] = useState(initialTask?.impact ?? defaults?.impact ?? 8);
  const [speed, setSpeed] = useState(initialTask?.speed ?? defaults?.speed ?? 8);
  const [urgent, setUrgent] = useState(initialTask?.urgent ?? defaults?.urgent ?? false);
  const [important, setImportant] = useState(initialTask?.important ?? defaults?.important ?? true);
  const [ruleTier, setRuleTier] = useState<'big' | 'medium' | 'small'>(
    initialTask?.ruleTier ?? defaults?.ruleTier ?? 'medium'
  );
  const [effort, setEffort] = useState(initialTask?.effort ?? '1h');
  const [category, setCategory] = useState(initialTask?.category ?? 'Execution');
  const [phaseIndex, setPhaseIndex] = useState(initialTask?.phaseIndex ?? 0);
  const [pinnedToday, setPinnedToday] = useState(initialTask?.pinnedToday ?? false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const task: TaskItem = {
      id: initialTask?.id ?? uid('task'),
      title: title.trim(),
      description: description.trim(),
      impact,
      speed,
      urgent,
      important,
      ruleTier,
      effort: effort.trim() || '1h',
      category: category.trim() || 'Core',
      phaseIndex,
      completed: initialTask?.completed ?? false,
      pinnedToday,
      createdAt: initialTask?.createdAt ?? new Date().toISOString(),
    };
    onSave(task, isNew);
  };

  return (
    <ModalPortal onEscape={onClose}>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-3 sm:p-4 pt-safe pb-safe pl-safe pr-safe"
        role="dialog"
        aria-modal="true"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-lg max-h-[88dvh] flex flex-col bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden"
        >
          <div className="sticky top-0 z-10 shrink-0 flex items-center justify-between px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {isNew ? 'Add Task' : 'Edit Task'}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close modal"
              className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 min-h-0 p-5 space-y-4 overflow-y-auto overscroll-contain">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Task title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Concrete, executable action"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Details / definition of done
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Optional context or target metric"
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 font-mono-num">
                Impact Score: {impact}/10
              </label>
              <input
                type="range"
                min={1}
                max={10}
                value={impact}
                onChange={(e) => setImpact(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1 font-mono-num">
                Speed Score: {speed}/10
              </label>
              <input
                type="range"
                min={1}
                max={10}
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="w-full accent-indigo-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                1-3-5 Tier
              </label>
              <select
                value={ruleTier}
                onChange={(e) => setRuleTier(e.target.value as 'big' | 'medium' | 'small')}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="big">1 Big Priority</option>
                <option value="medium">3 Medium</option>
                <option value="small">5 Small</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Effort
              </label>
              <input
                type="text"
                value={effort}
                onChange={(e) => setEffort(e.target.value)}
                placeholder="45m / 2h"
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Category
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Outreach"
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          {phaseOptions.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Roadmap Phase
              </label>
              <select
                value={phaseIndex}
                onChange={(e) => setPhaseIndex(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {phaseOptions.map((opt) => (
                  <option key={opt.index} value={opt.index}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-5 pt-1 text-xs text-slate-700 dark:text-slate-300">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={urgent}
                onChange={(e) => setUrgent(e.target.checked)}
                className="rounded border-slate-300"
              />
              Urgent
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={important}
                onChange={(e) => setImportant(e.target.checked)}
                className="rounded border-slate-300"
              />
              Important
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={pinnedToday}
                onChange={(e) => setPinnedToday(e.target.checked)}
                className="rounded border-slate-300"
              />
              Pin to Daily Focus
            </label>
          </div>
        </div>

        <div className="sticky bottom-0 z-10 shrink-0 flex items-center justify-end gap-2 px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-sm">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-1.5 text-xs font-medium text-white accent-bg rounded-lg"
          >
            {isNew ? 'Add Task' : 'Save Changes'}
          </button>
        </div>
        </form>
      </div>
    </ModalPortal>
  );
}
