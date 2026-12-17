import React, { useMemo, useState } from 'react';
import { ModalPortal } from './ModalPortal';
import {
  Check,
  Plus,
  Trash2,
  Search,
  Columns,
  Download,
  PinOff,
  X,
  Table2,
  KanbanSquare,
  FileSpreadsheet,
} from 'lucide-react';
import {
  FRAMEWORK_META,
  TaskItem,
  TrackerColumn,
  TrackerRow,
  WorkspaceProfile,
} from '../types';
import { uid } from '../utils/workspaceHelpers';
import { useAuth } from '../context/AuthContext';
import {
  WorkspaceApiError,
  buildSheetMatrixFromWorkspace,
  writeSheetValues,
} from '../services/googleWorkspace';
import { WorkspaceConfirmModal, WorkspaceConfirmSpec } from './WorkspaceConfirmModal';
import {
  applyTrackerRowSuggestionToProfile,
  buildResumeInterlinkBundle,
} from '../utils/resumeInterlink';
import { ResumeInterlinkStrip } from './ResumeInterlinkStrip';

interface DailyFocusTrackerViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onOpenGoogleSheets?: () => void;
  onShowToast?: (text: string, type?: 'success' | 'error') => void;
}

const DEFAULT_STATUS_OPTIONS = [
  'Queued',
  'Active',
  'Applied',
  'Screening',
  'Interviewing',
  'In Progress',
  'Blocked',
  'Done',
];

function getStatusTextClass(val: string): string {
  const lower = val.toLowerCase();
  if (lower.includes('done') || lower.includes('offer') || lower.includes('shipped') || lower.includes('passed')) {
    return 'text-emerald-700 dark:text-emerald-400 font-medium';
  }
  if (lower.includes('interview') || lower.includes('active') || lower.includes('progress')) {
    return 'accent-text font-medium';
  }
  if (lower.includes('block') || lower.includes('overdue') || lower.includes('reject')) {
    return 'text-red-600 dark:text-red-400 font-medium';
  }
  if (lower.includes('screen') || lower.includes('wait') || lower.includes('review')) {
    return 'text-amber-700 dark:text-amber-400 font-medium';
  }
  return 'text-slate-600 dark:text-slate-400';
}

export function DailyFocusTrackerView({
  profile,
  onUpdateProfile,
  onOpenGoogleSheets,
  onShowToast,
}: DailyFocusTrackerViewProps) {
  const { googleAccessToken, hasGoogleWorkspaceAccess, clearGoogleAccessToken } = useAuth();
  const [quickTaskTitle, setQuickTaskTitle] = useState('');
  const [tableSearch, setTableSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [trackerMode, setTrackerMode] = useState<'table' | 'kanban'>('table');
  const [showColumnModal, setShowColumnModal] = useState(false);
  const [sheetConfirmSpec, setSheetConfirmSpec] = useState<WorkspaceConfirmSpec | null>(null);
  const [sheetSyncBusy, setSheetSyncBusy] = useState(false);

  const [newColLabel, setNewColLabel] = useState('');
  const [newColType, setNewColType] = useState<'text' | 'status' | 'metric'>('text');

  const linkedSheet = profile.googleWorkspace?.linkedSheet || null;

  const handleQuickSheetsClick = () => {
    if (!hasGoogleWorkspaceAccess || !linkedSheet) {
      onOpenGoogleSheets?.();
      return;
    }
    const matrix = buildSheetMatrixFromWorkspace(profile, 'tracker');
    setSheetConfirmSpec({
      title: 'Sync Tracker to Linked Google Sheet?',
      description:
        'Clears and updates your linked Google Sheet tab with the current Daily Focus Tracker columns and rows.',
      impactLabel: 'Overwrites Linked Sheet Tab',
      tone: 'warning',
      details: [
        { label: 'Spreadsheet', value: linkedSheet.title },
        { label: 'Target Tab', value: linkedSheet.sheetName },
        { label: 'Rows & Columns', value: `${profile.tracker.rows.length} rows × ${profile.tracker.columns.length} columns` },
      ],
      previewLabel: 'Header Columns',
      previewText: (matrix[0] || []).join('  |  '),
      confirmLabel: 'Confirm & Sync Sheet',
    });
  };

  const executeLinkedSheetSync = async () => {
    if (!googleAccessToken || !linkedSheet) return;
    setSheetSyncBusy(true);
    try {
      const matrix = buildSheetMatrixFromWorkspace(profile, 'tracker');
      await writeSheetValues(
        googleAccessToken,
        linkedSheet.spreadsheetId,
        linkedSheet.sheetName,
        matrix
      );
      const now = new Date().toISOString();
      onUpdateProfile((prev) => {
        const gw = prev.googleWorkspace || { linkedSheet: null, recentOutreachLogs: [], syncHistory: [] };
        return {
          ...prev,
          googleWorkspace: {
            ...gw,
            linkedSheet: {
              ...linkedSheet,
              lastSyncedAt: now,
              lastRowCount: profile.tracker.rows.length,
            },
            syncHistory: [
              {
                id: uid('sync'),
                action: 'export' as const,
                spreadsheetTitle: linkedSheet.title,
                sheetName: linkedSheet.sheetName,
                rowCount: profile.tracker.rows.length,
                timestamp: now,
              },
              ...gw.syncHistory,
            ].slice(0, 15),
          },
          updatedAt: now,
        };
      });
      setSheetConfirmSpec(null);
      onShowToast?.(`Synced ${profile.tracker.rows.length} rows to "${linkedSheet.title}"`);
    } catch (err) {
      if (err instanceof WorkspaceApiError && err.isAuthError) {
        clearGoogleAccessToken();
        onShowToast?.('Google session expired — reconnect in Gmail & Sheets.', 'error');
      } else {
        onShowToast?.(
          err instanceof Error ? err.message : 'Failed to sync with Google Sheets.',
          'error'
        );
      }
      setSheetConfirmSpec(null);
    } finally {
      setSheetSyncBusy(false);
    }
  };

  // Highlight Today's Top 3 Priorities to prevent overwhelm
  const top3Priorities = useMemo(() => {
    const pinned = profile.tasks.filter((t) => t.pinnedToday);
    const pinnedIds = new Set(pinned.map((t) => t.id));
    const rankedRemaining = profile.tasks
      .filter((t) => !t.completed && !pinnedIds.has(t.id))
      .sort((a, b) => {
        if (profile.preferences.prioritizationFramework === '1-3-5') {
          const order = { big: 0, medium: 1, small: 2 };
          return order[a.ruleTier] - order[b.ruleTier];
        }
        if (profile.preferences.prioritizationFramework === 'eisenhower') {
          const score = (t: TaskItem) => (t.important ? 2 : 0) + (t.urgent ? 1 : 0);
          return score(b) - score(a);
        }
        return b.impact * 2 + b.speed - (a.impact * 2 + a.speed);
      });

    return [...pinned, ...rankedRemaining].slice(0, 3);
  }, [profile.tasks, profile.preferences.prioritizationFramework]);

  const completedToday = top3Priorities.filter((t) => t.completed).length;

  const statusColumn = useMemo(
    () => profile.tracker.columns.find((c) => c.type === 'status') ?? null,
    [profile.tracker.columns]
  );

  const primaryTextColumns = useMemo(
    () => profile.tracker.columns.filter((c) => c.type !== 'status'),
    [profile.tracker.columns]
  );

  const uniqueStatuses = useMemo(() => {
    if (!statusColumn) return [];
    const set = new Set<string>();
    profile.tracker.rows.forEach((r) => {
      const v = (r.values[statusColumn.key] || '').trim();
      if (v) set.add(v);
    });
    return Array.from(set);
  }, [profile.tracker.rows, statusColumn]);

  const kanbanLanes = useMemo(() => {
    const base =
      profile.domain === 'career'
        ? ['Queued', 'Applied', 'Screening', 'Interviewing', 'Done']
        : ['Queued', 'Active', 'In Progress', 'Blocked', 'Done'];
    const merged = Array.from(new Set([...base, ...uniqueStatuses]));
    return merged;
  }, [profile.domain, uniqueStatuses]);

  const filteredRows = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return profile.tracker.rows.filter((row) => {
      if (statusFilter !== 'all' && statusColumn) {
        if ((row.values[statusColumn.key] || '').trim() !== statusFilter) return false;
      }
      if (!q) return true;
      return Object.values(row.values).some((v) => v.toLowerCase().includes(q));
    });
  }, [profile.tracker.rows, tableSearch, statusFilter, statusColumn]);

  const toggleTask = (taskId: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const unpinTask = (taskId: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, pinnedToday: false } : t)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleQuickAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTaskTitle.trim()) return;
    const newTask: TaskItem = {
      id: uid('task'),
      title: quickTaskTitle.trim(),
      description: '',
      impact: 8,
      speed: 9,
      urgent: true,
      important: true,
      ruleTier: 'small',
      effort: '30m',
      category: 'Daily Focus',
      phaseIndex: 0,
      completed: false,
      pinnedToday: true,
      createdAt: new Date().toISOString(),
    };
    onUpdateProfile((prev) => ({
      ...prev,
      tasks: [newTask, ...prev.tasks],
      updatedAt: new Date().toISOString(),
    }));
    setQuickTaskTitle('');
  };

  const updateCell = (rowId: string, colKey: string, value: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      tracker: {
        ...prev.tracker,
        rows: prev.tracker.rows.map((r) =>
          r.id === rowId ? { ...r, values: { ...r.values, [colKey]: value } } : r
        ),
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const addRow = (initialStatus?: string) => {
    const values: Record<string, string> = {};
    for (const col of profile.tracker.columns) {
      values[col.key] =
        col.type === 'status'
          ? initialStatus || 'Active'
          : col.type === 'metric'
            ? '1'
            : col.key === 'portal'
              ? 'LinkedIn'
              : '';
    }
    const newRow: TrackerRow = { id: uid('row'), values };
    onUpdateProfile((prev) => ({
      ...prev,
      tracker: {
        ...prev.tracker,
        rows: [newRow, ...prev.tracker.rows],
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const deleteRow = (rowId: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      tracker: {
        ...prev.tracker,
        rows: prev.tracker.rows.filter((r) => r.id !== rowId),
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const addColumn = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColLabel.trim()) return;
    const key =
      newColLabel
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_|_$/g, '') || uid('col');
    const col: TrackerColumn = {
      key: profile.tracker.columns.some((c) => c.key === key)
        ? `${key}_${Date.now().toString(36).slice(-3)}`
        : key,
      label: newColLabel.trim(),
      type: newColType,
    };
    onUpdateProfile((prev) => ({
      ...prev,
      tracker: {
        ...prev.tracker,
        columns: [...prev.tracker.columns, col],
      },
      updatedAt: new Date().toISOString(),
    }));
    setNewColLabel('');
  };

  const renameColumn = (key: string, label: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      tracker: {
        ...prev.tracker,
        columns: prev.tracker.columns.map((c) => (c.key === key ? { ...c, label } : c)),
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const deleteColumn = (key: string) => {
    if (profile.tracker.columns.length <= 1) return;
    onUpdateProfile((prev) => ({
      ...prev,
      tracker: {
        ...prev.tracker,
        columns: prev.tracker.columns.filter((c) => c.key !== key),
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const exportCsv = () => {
    const cols = profile.tracker.columns;
    const escapeCell = (v: string) => `"${(v || '').replace(/"/g, '""')}"`;
    const header = cols.map((c) => escapeCell(c.label)).join(',');
    const body = profile.tracker.rows
      .map((r) => cols.map((c) => escapeCell(r.values[c.key] || '')).join(','))
      .join('\n');
    const blob = new Blob([`${header}\n${body}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-tracker.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);

  return (
    <div className="space-y-8 cq-panel">
      {/* Section 1: Today's Top 3 Priorities */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h1 className="fluid-h1 font-semibold text-slate-900 dark:text-slate-100 break-words">
              Daily Focus & Smart Tracker
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-num">
              Today&apos;s Top 3 Priorities ({completedToday}/{top3Priorities.length} done) ·{' '}
              {FRAMEWORK_META[profile.preferences.prioritizationFramework].label}
            </p>
          </div>
        </div>

        {/* Resume-Linked Tracker Suggestions (User Controlled) */}
        <ResumeInterlinkStrip
          profile={profile}
          bundle={interlinkBundle}
          onUpdateProfile={onUpdateProfile}
          featureLabel="Daily Focus Tracker"
          subtitle="Add resume-aligned pipeline rows into your tracker or keep your custom rows."
          items={interlinkBundle.suggestedTrackerRows.map((row) => ({
            id: row.id,
            title: row.title,
            detail: row.notes,
            meta: `${row.category} · Status: ${row.status} · Target: ${row.metric}`,
            applied: row.alreadyAdded,
            actionLabel: 'Add to Tracker',
            onApply: () => {
              onUpdateProfile((prev) => applyTrackerRowSuggestionToProfile(prev, row));
              onShowToast?.('Added resume-linked item to tracker');
            },
          }))}
          onApplyAll={() => {
            onUpdateProfile((prev) => {
              let next = prev;
              for (const row of interlinkBundle.suggestedTrackerRows) {
                if (!row.alreadyAdded) {
                  next = applyTrackerRowSuggestionToProfile(next, row);
                }
              }
              return next;
            });
            onShowToast?.('Added resume-linked items to tracker');
          }}
          applyAllLabel="Add All to Tracker"
        />

        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Today&apos;s Top 3 Priorities
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Capped at 3 high-leverage items to eliminate overwhelm.
              </p>
            </div>
            <form onSubmit={handleQuickAddTask} className="flex items-center gap-2 w-full sm:w-auto">
              <input
                type="text"
                value={quickTaskTitle}
                onChange={(e) => setQuickTaskTitle(e.target.value)}
                placeholder="Quick-add focus task..."
                className="flex-1 sm:w-60 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
              />
              <button
                type="submit"
                disabled={!quickTaskTitle.trim()}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white accent-bg rounded-lg disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Pin Today
              </button>
            </form>
          </div>

          {top3Priorities.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500 dark:text-slate-400">
              No active priorities yet. Add a quick focus task above or pin items from the Smart Priority Matrix.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {top3Priorities.map((task, idx) => (
                <div
                  key={task.id}
                  className={`px-5 py-3.5 flex items-start justify-between gap-3 ${
                    task.completed ? 'opacity-60' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => toggleTask(task.id)}
                    className="flex items-start gap-3 text-left flex-1 min-w-0"
                  >
                    <span
                      className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                        task.completed
                          ? 'accent-bg border-transparent text-white'
                          : 'border-slate-300 dark:border-slate-600'
                      }`}
                    >
                      {task.completed && <Check className="w-3 h-3" />}
                    </span>
                    <div className="min-w-0 break-words">
                      <p
                        className={`text-sm font-medium ${
                          task.completed
                            ? 'line-through text-slate-500 dark:text-slate-400'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        <span className="font-mono-num text-xs text-slate-400 mr-2">0{idx + 1}.</span>
                        {task.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num pl-6">
                        Impact {task.impact}/10 · Speed {task.speed}/10 · {task.effort} ·{' '}
                        <span className="font-sans">{task.category}</span>
                      </p>
                    </div>
                  </button>

                  {task.pinnedToday && (
                    <button
                      type="button"
                      onClick={() => unpinTask(task.id)}
                      title="Unpin from Today"
                      aria-label={`Unpin ${task.title}`}
                      className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                    >
                      <PinOff className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Section 2: Smart Table / Kanban Tracker */}
      <section className="space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {profile.tracker.title}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono-num">
              {filteredRows.length} of {profile.tracker.rows.length} entries · Switch between Table and Kanban anytime
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Table / Kanban Toggle */}
            <div
              className="inline-flex items-center p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg border border-slate-200/80 dark:border-slate-700/80"
              role="group"
              aria-label="Tracker layout"
            >
              <button
                type="button"
                onClick={() => setTrackerMode('table')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  trackerMode === 'table'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Table2 className="w-3.5 h-3.5" />
                Table
              </button>
              <button
                type="button"
                onClick={() => setTrackerMode('kanban')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  trackerMode === 'kanban'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <KanbanSquare className="w-3.5 h-3.5" />
                Kanban
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowColumnModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Columns className="w-3.5 h-3.5" />
              Columns
            </button>
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleQuickSheetsClick}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/60 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              {hasGoogleWorkspaceAccess && linkedSheet ? 'Sync Sheet' : 'Google Sheets'}
            </button>
            <button
              type="button"
              onClick={() => addRow()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white accent-bg rounded-lg whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Row
            </button>
          </div>
        </div>

        {/* Search & Status Filter */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={tableSearch}
              onChange={(e) => setTableSearch(e.target.value)}
              placeholder="Search portals, companies, roles..."
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          {trackerMode === 'table' && uniqueStatuses.length > 0 && (
            <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                  statusFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                All
              </button>
              {uniqueStatuses.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                    statusFilter === st
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Table View vs Kanban Board */}
        {trackerMode === 'table' || !statusColumn ? (
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl sm:rounded-xl overflow-hidden">
            {/* Mobile Touch Card Stack */}
            <div className="sm:hidden divide-y divide-slate-200 dark:divide-slate-800">
              {filteredRows.length === 0 ? (
                <div className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  No matching tracker entries. Tap Add Row to log your first entry.
                </div>
              ) : (
                filteredRows.map((row, rowIndex) => (
                  <div key={row.id} className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 font-mono-num">
                        Entry #{rowIndex + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => deleteRow(row.id)}
                        aria-label="Delete row"
                        className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5">
                      {profile.tracker.columns.map((col) => {
                        const val = row.values[col.key] ?? '';
                        if (col.type === 'status') {
                          const options = Array.from(
                            new Set([val, ...DEFAULT_STATUS_OPTIONS].filter(Boolean))
                          );
                          return (
                            <label key={col.key} className="block space-y-1">
                              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                                {col.label}
                              </span>
                              <select
                                value={val}
                                onChange={(e) => updateCell(row.id, col.key, e.target.value)}
                                className={`w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-medium outline-none ${getStatusTextClass(val)}`}
                              >
                                {options.map((opt) => (
                                  <option
                                    key={opt}
                                    value={opt}
                                    className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                                  >
                                    {opt}
                                  </option>
                                ))}
                              </select>
                            </label>
                          );
                        }
                        return (
                          <label key={col.key} className="block space-y-1">
                            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                              {col.label}
                            </span>
                            <input
                              type="text"
                              value={val}
                              onChange={(e) => updateCell(row.id, col.key, e.target.value)}
                              placeholder="Enter value..."
                              className={`w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 outline-none focus:border-indigo-500 ${
                                col.type === 'metric' ? 'font-mono-num' : ''
                              }`}
                            />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop Spreadsheet Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/50">
                    {profile.tracker.columns.map((col) => (
                      <th
                        key={col.key}
                        className={`px-4 py-3 text-xs font-semibold text-slate-600 dark:text-slate-400 whitespace-nowrap ${
                          col.type === 'metric' ? 'text-right' : 'text-left'
                        }`}
                      >
                        {col.label}
                      </th>
                    ))}
                    <th className="px-3 py-3 w-10" aria-label="Row actions" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={profile.tracker.columns.length + 1}
                        className="px-4 py-10 text-center text-xs text-slate-500 dark:text-slate-400"
                      >
                        No matching tracker entries. Click Add Row to log your first entry.
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((row) => (
                      <tr
                        key={row.id}
                        className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
                      >
                        {profile.tracker.columns.map((col) => {
                          const val = row.values[col.key] ?? '';
                          if (col.type === 'status') {
                            const options = Array.from(
                              new Set([val, ...DEFAULT_STATUS_OPTIONS].filter(Boolean))
                            );
                            return (
                              <td key={col.key} className="px-3 py-2 whitespace-nowrap">
                                <select
                                  value={val}
                                  onChange={(e) => updateCell(row.id, col.key, e.target.value)}
                                  aria-label={col.label}
                                  className={`bg-transparent text-xs py-1 px-1.5 rounded border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-slate-300 dark:focus:border-slate-600 focus:bg-white dark:focus:bg-slate-900 outline-none cursor-pointer ${getStatusTextClass(val)}`}
                                >
                                  {options.map((opt) => (
                                    <option
                                      key={opt}
                                      value={opt}
                                      className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                                    >
                                      {opt}
                                    </option>
                                  ))}
                                </select>
                              </td>
                            );
                          }

                          return (
                            <td
                              key={col.key}
                              className={`px-3 py-2 ${col.type === 'metric' ? 'w-24' : 'min-w-[140px]'}`}
                            >
                              <input
                                type="text"
                                value={val}
                                onChange={(e) => updateCell(row.id, col.key, e.target.value)}
                                aria-label={col.label}
                                placeholder="—"
                                className={`w-full bg-transparent text-xs py-1 px-1.5 rounded border border-transparent hover:border-slate-200 dark:hover:border-slate-700 focus:border-slate-300 dark:focus:border-slate-600 focus:bg-white dark:focus:bg-slate-900 outline-none text-slate-800 dark:text-slate-200 placeholder:text-slate-300 dark:placeholder:text-slate-700 ${
                                  col.type === 'metric' ? 'text-right font-mono-num' : ''
                                }`}
                              />
                            </td>
                          );
                        })}
                        <td className="px-2 py-2 text-right">
                          <button
                            type="button"
                            onClick={() => deleteRow(row.id)}
                            aria-label="Delete row"
                            className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="auto-grid-sm">
            {kanbanLanes.map((lane) => {
              const laneRows = filteredRows.filter(
                (r) => (r.values[statusColumn.key] || 'Queued').trim() === lane
              );
              return (
                <div
                  key={lane}
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl flex flex-col min-h-[240px] min-w-0"
                >
                  <div className="px-3.5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2">
                      <span className={`text-xs font-semibold ${getStatusTextClass(lane)}`}>
                        {lane}
                      </span>
                      <span className="text-xs font-mono-num text-slate-400">
                        {laneRows.length}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => addRow(lane)}
                      aria-label={`Add entry in ${lane}`}
                      className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="p-2.5 space-y-2.5 flex-1">
                    {laneRows.length === 0 ? (
                      <p className="text-[11px] text-slate-400 text-center py-6">No items</p>
                    ) : (
                      laneRows.map((row) => {
                        const titleCol = primaryTextColumns[0];
                        const subCol = primaryTextColumns[1];
                        const extraCols = primaryTextColumns.slice(2);
                        return (
                          <div
                            key={row.id}
                            className="p-3 rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/60 space-y-1.5"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                                {(titleCol && row.values[titleCol.key]) || 'Untitled entry'}
                              </p>
                              <button
                                type="button"
                                onClick={() => deleteRow(row.id)}
                                aria-label="Delete item"
                                className="p-0.5 text-slate-400 hover:text-red-500 shrink-0"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                            {subCol && row.values[subCol.key] && (
                              <p className="text-[11px] text-slate-600 dark:text-slate-400">
                                {row.values[subCol.key]}
                              </p>
                            )}
                            {extraCols.map(
                              (c) =>
                                row.values[c.key] && (
                                  <p
                                    key={c.key}
                                    className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2"
                                  >
                                    <span className="font-medium">{c.label}: </span>
                                    {row.values[c.key]}
                                  </p>
                                )
                            )}
                            <div className="pt-1.5 border-t border-slate-200/60 dark:border-slate-800">
                              <select
                                value={row.values[statusColumn.key] || lane}
                                onChange={(e) =>
                                  updateCell(row.id, statusColumn.key, e.target.value)
                                }
                                aria-label="Move status"
                                className="w-full text-[11px] py-1 px-1.5 rounded bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                              >
                                {kanbanLanes.map((opt) => (
                                  <option key={opt} value={opt}>
                                    Move to: {opt}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Column Customization Modal */}
      {showColumnModal && (
        <ModalPortal onEscape={() => setShowColumnModal(false)}>
          <div
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-3 sm:p-4 pt-safe pb-safe pl-safe pr-safe"
            role="dialog"
            aria-modal="true"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowColumnModal(false);
            }}
          >
            <div className="w-full max-w-md max-h-[88dvh] flex flex-col bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden">
              <div className="sticky top-0 z-10 shrink-0 flex items-center justify-between px-5 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Customize Tracker Columns
                </h3>
                <button
                  type="button"
                  onClick={() => setShowColumnModal(false)}
                  aria-label="Close column settings"
                  className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex-1 min-h-0 p-5 space-y-4 overflow-y-auto overscroll-contain">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Tracker table title
                </label>
                <input
                  type="text"
                  value={profile.tracker.title}
                  onChange={(e) =>
                    onUpdateProfile((prev) => ({
                      ...prev,
                      tracker: { ...prev.tracker, title: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Active columns ({profile.tracker.columns.length})
                </span>
                {profile.tracker.columns.map((col) => (
                  <div key={col.key} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={col.label}
                      onChange={(e) => renameColumn(col.key, e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                    />
                    <span className="text-[11px] font-mono-num text-slate-400 w-14 text-center">
                      {col.type}
                    </span>
                    <button
                      type="button"
                      onClick={() => deleteColumn(col.key)}
                      disabled={profile.tracker.columns.length <= 1}
                      aria-label={`Delete column ${col.label}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 disabled:opacity-30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <form
                onSubmit={addColumn}
                className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5"
              >
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Add new column
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newColLabel}
                    onChange={(e) => setNewColLabel(e.target.value)}
                    placeholder="Column name (e.g. Visa Status)"
                    className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                  <select
                    value={newColType}
                    onChange={(e) => setNewColType(e.target.value as 'text' | 'status' | 'metric')}
                    className="px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  >
                    <option value="text">Text</option>
                    <option value="metric">Number</option>
                    <option value="status">Status</option>
                  </select>
                  <button
                    type="submit"
                    disabled={!newColLabel.trim()}
                    className="px-3 py-1.5 text-xs font-medium text-white accent-bg rounded-lg disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    Add
                  </button>
                </div>
              </form>
            </div>

            <div className="sticky bottom-0 z-10 shrink-0 flex justify-end px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/95 dark:bg-slate-900/95 backdrop-blur-xs">
              <button
                type="button"
                onClick={() => setShowColumnModal(false)}
                className="px-4 py-1.5 text-xs font-medium text-white accent-bg rounded-lg"
              >
                Done
              </button>
            </div>
            </div>
          </div>
        </ModalPortal>
      )}

      <WorkspaceConfirmModal
        spec={sheetConfirmSpec}
        busy={sheetSyncBusy}
        onCancel={() => {
          if (!sheetSyncBusy) setSheetConfirmSpec(null);
        }}
        onConfirm={executeLinkedSheetSync}
      />
    </div>
  );
}
