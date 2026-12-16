import React, { useState, useRef, useEffect } from 'react';
import {
  ChevronDown,
  Plus,
  Settings2,
  Download,
  Upload,
  Check,
  Sun,
  Moon,
  FileText,
  Pencil,
  Trash2,
  X,
  Compass,
  Sliders,
} from 'lucide-react';
import {
  ACCENT_META,
  COACH_TONE_META,
  FRAMEWORK_META,
  WorkspaceProfile,
} from '../types';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileSwitcherProps {
  profiles: WorkspaceProfile[];
  activeProfile: WorkspaceProfile;
  onSelectProfile: (id: string) => void;
  onRenameProfile?: (id: string, nextName: string) => void;
  onDeleteProfile?: (id: string) => void;
  onSetExperienceLevel?: (level: 'beginner' | 'pro') => void;
  onOpenWizard: () => void;
  onOpenSettings: () => void;
  onToggleColorMode: () => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onImportJson: (file: File) => void;
}

function getQuickReadinessPct(p: WorkspaceProfile): number {
  const totalTasks = p.tasks.length;
  const doneTasks = p.tasks.filter((t) => t.completed).length;
  const milestones = p.roadmapPhases.flatMap((ph) => ph.milestones);
  const doneMilestones = milestones.filter((m) => m.completed).length;
  const hasResume =
    Boolean(p.savedResumeText?.trim()) ||
    Boolean(p.careerProfileHub?.documents?.some((d) => d.kind === 'resume' && d.content.trim()));
  const taskScore = totalTasks > 0 ? (doneTasks / totalTasks) * 45 : 0;
  const roadScore = milestones.length > 0 ? (doneMilestones / milestones.length) * 35 : 0;
  const resumeScore = hasResume ? 20 : 0;
  return Math.min(100, Math.round(taskScore + roadScore + resumeScore));
}

export function ProfileSwitcher({
  profiles,
  activeProfile,
  onSelectProfile,
  onRenameProfile,
  onDeleteProfile,
  onSetExperienceLevel,
  onOpenWizard,
  onOpenSettings,
  onToggleColorMode,
  onExportJson,
  onExportMarkdown,
  onImportJson,
}: ProfileSwitcherProps) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingName, setEditingName] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setEditingId(null);
        setConfirmDeleteId(null);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setEditingId(null);
        setConfirmDeleteId(null);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, []);

  const commitRename = (id: string) => {
    const trimmed = editingName.trim();
    if (trimmed && onRenameProfile) {
      onRenameProfile(id, trimmed);
    }
    setEditingId(null);
  };

  const isPro = activeProfile.preferences.experienceLevel === 'pro';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="menu"
        title={activeProfile.name}
        className="inline-flex items-center gap-1.5 sm:gap-2 min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-medium text-slate-800 dark:text-slate-100 transition-colors max-w-[120px] sm:max-w-[164px] xl:max-w-[208px] whitespace-nowrap shrink-0 accent-ring"
      >
        <span
          className="w-2.5 h-2.5 rounded-full shrink-0"
          style={{ backgroundColor: ACCENT_META[activeProfile.preferences.accentTheme].swatch }}
          aria-hidden="true"
        />
        <span className="truncate">{activeProfile.name}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div
          role="menu"
          className="absolute right-0 mt-2 w-[min(320px,calc(100vw-1.5rem))] max-h-[min(82dvh,540px)] overflow-y-auto bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl z-50"
        >
          {/* Workspaces Header + Quick New */}
          <div className="p-2.5">
            <div className="px-2 pb-1.5 flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Workspaces ({profiles.length})
              </span>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenWizard();
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold accent-text hover:underline"
              >
                <Plus className="w-3.5 h-3.5" />
                New
              </button>
            </div>

            <div className="max-h-52 overflow-y-auto space-y-1">
              {profiles.map((p) => {
                const isActive = p.id === activeProfile.id;
                const isEditing = editingId === p.id;
                const isConfirmDelete = confirmDeleteId === p.id;
                const pct = getQuickReadinessPct(p);

                if (isEditing) {
                  return (
                    <div
                      key={p.id}
                      className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
                    >
                      <input
                        type="text"
                        value={editingName}
                        autoFocus
                        onChange={(e) => setEditingName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') commitRename(p.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        className="flex-1 min-w-0 px-2 py-1 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 outline-none"
                        placeholder="Workspace name"
                      />
                      <button
                        type="button"
                        onClick={() => commitRename(p.id)}
                        aria-label="Save workspace name"
                        className="p-1 rounded-md text-white accent-bg shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel rename"
                        className="p-1 rounded-md text-slate-500 hover:bg-slate-200/70 dark:hover:bg-slate-800 shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={p.id}
                    className={`group rounded-lg transition-colors ${
                      isActive
                        ? 'accent-soft-bg text-slate-900 dark:text-slate-100'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 px-2.5 py-2">
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          onSelectProfile(p.id);
                          setOpen(false);
                        }}
                        className="flex-1 min-w-0 text-left"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: ACCENT_META[p.preferences.accentTheme].swatch }}
                          />
                          <span className="text-xs sm:text-sm font-semibold truncate">{p.name}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 pl-4 mt-0.5 truncate">
                          <span>{COACH_TONE_META[p.preferences.coachTone].shortLabel}</span>
                          <span>·</span>
                          <span>{FRAMEWORK_META[p.preferences.prioritizationFramework].shortLabel}</span>
                          <span>·</span>
                          <span className="font-mono-num">{pct}%</span>
                        </div>
                      </button>

                      <div className="flex items-center gap-0.5 shrink-0">
                        {onRenameProfile && (
                          <button
                            type="button"
                            title="Rename workspace"
                            aria-label={`Rename ${p.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteId(null);
                              setEditingId(p.id);
                              setEditingName(p.name);
                            }}
                            className="p-1 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-white/70 dark:hover:bg-slate-800"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onDeleteProfile && profiles.length > 1 && (
                          <button
                            type="button"
                            title="Delete workspace"
                            aria-label={`Delete ${p.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingId(null);
                              setConfirmDeleteId(isConfirmDelete ? null : p.id);
                            }}
                            className="p-1 rounded-md text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-white/70 dark:hover:bg-slate-800"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {isActive && <Check className="w-4 h-4 accent-text ml-0.5 shrink-0" />}
                      </div>
                    </div>

                    {isConfirmDelete && onDeleteProfile && (
                      <div className="px-2.5 pb-2 pt-0.5 flex items-center justify-between gap-2 text-[11px]">
                        <span className="text-red-600 dark:text-red-400 font-medium">
                          Delete this workspace?
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProfile(p.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2 py-0.5 rounded bg-red-600 text-white font-semibold"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Mode & Workspace Actions */}
          <div className="border-t border-slate-200 dark:border-slate-800 p-2 space-y-1">
            {onSetExperienceLevel && (
              <div className="xl:hidden flex items-center justify-between gap-2 px-2 py-1">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                  Workspace Mode
                </span>
                <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg">
                  <button
                    type="button"
                    onClick={() => onSetExperienceLevel('beginner')}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                      !isPro
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Compass className="w-3 h-3" />
                    Guided
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetExperienceLevel('pro')}
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium ${
                      isPro
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-500'
                    }`}
                  >
                    <Sliders className="w-3 h-3" />
                    Pro
                  </button>
                </div>
              </div>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onOpenWizard();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-xs sm:text-sm font-medium accent-text accent-soft-bg-hover transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Create Custom Workspace</span>
            </button>

            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onOpenSettings();
                }}
                className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
              >
                <Settings2 className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                <span className="truncate">Settings &amp; UI Style</span>
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={onToggleColorMode}
                className="flex items-center gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors"
              >
                {activeProfile.preferences.colorMode === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 shrink-0 text-amber-500" />
                    <span className="truncate">Light Mode</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">Dark Mode</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Backup, Export & App Install */}
          <div className="border-t border-slate-200 dark:border-slate-800 p-2 space-y-1.5">
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onExportJson();
                  setOpen(false);
                }}
                title="Export workspace backup as JSON"
                className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Download className="w-3 h-3 shrink-0" />
                <span>JSON</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => fileInputRef.current?.click()}
                title="Import workspace backup from JSON"
                className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <Upload className="w-3 h-3 shrink-0" />
                <span>Import</span>
              </button>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onExportMarkdown();
                  setOpen(false);
                }}
                title="Export active plan as Markdown"
                className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg text-[11px] font-medium text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
              >
                <FileText className="w-3 h-3 shrink-0" />
                <span>Plan .md</span>
              </button>
            </div>

            <PWAInstallButton />

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportJson(file);
                  setOpen(false);
                }
                e.target.value = '';
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
