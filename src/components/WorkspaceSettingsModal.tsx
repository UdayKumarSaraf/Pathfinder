import React, { useState, useEffect } from 'react';
import { X, Sun, Moon, Trash2, Download } from 'lucide-react';
import {
  ACCENT_META,
  AccentTheme,
  COACH_TONE_META,
  CoachTone,
  ColorMode,
  DOMAIN_META,
  DomainPreset,
  ExperienceLevel,
  FRAMEWORK_META,
  PrioritizationFramework,
  VIEW_META,
  WorkspaceProfile,
  WorkspaceView,
} from '../types';
import { exportWorkspaceAsMarkdown } from '../utils/workspaceHelpers';
import { ModalPortal } from './ModalPortal';

interface WorkspaceSettingsModalProps {
  isOpen: boolean;
  profile: WorkspaceProfile;
  canDelete: boolean;
  onClose: () => void;
  onSave: (updated: WorkspaceProfile) => void;
  onDelete: (id: string) => void;
}

const VIEWS: WorkspaceView[] = [
  'overview',
  'brain-dump',
  'matrix',
  'mind-map',
  'roadmap',
  'daily-focus',
  'courses',
  'projects',
  'portfolio',
  'ats',
  'interview',
  'mindset',
];

export function WorkspaceSettingsModal({
  isOpen,
  profile,
  canDelete,
  onClose,
  onSave,
  onDelete,
}: WorkspaceSettingsModalProps) {
  const [name, setName] = useState(profile.name);
  const [domain, setDomain] = useState<DomainPreset>(profile.domain);
  const [currentRole, setCurrentRole] = useState(profile.currentRole);
  const [targetRole, setTargetRole] = useState(profile.targetRole);
  const [yearsExperience, setYearsExperience] = useState(profile.yearsExperience);
  const [skillsText, setSkillsText] = useState(profile.skills.join(', '));
  const [constraints, setConstraints] = useState(profile.constraints || profile.background);
  const [targetDeadline, setTargetDeadline] = useState(profile.targetDeadline);
  const [coachTone, setCoachTone] = useState<CoachTone>(profile.preferences.coachTone);
  const [framework, setFramework] = useState<PrioritizationFramework>(
    profile.preferences.prioritizationFramework
  );
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>(
    profile.preferences.experienceLevel
  );
  const [accentTheme, setAccentTheme] = useState<AccentTheme>(profile.preferences.accentTheme);
  const [colorMode, setColorMode] = useState<ColorMode>(profile.preferences.colorMode);
  const [defaultView, setDefaultView] = useState<WorkspaceView>(profile.preferences.defaultView);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setName(profile.name);
      setDomain(profile.domain);
      setCurrentRole(profile.currentRole);
      setTargetRole(profile.targetRole);
      setYearsExperience(profile.yearsExperience);
      setSkillsText(profile.skills.join(', '));
      setConstraints(profile.constraints || profile.background);
      setTargetDeadline(profile.targetDeadline);
      setCoachTone(profile.preferences.coachTone);
      setFramework(profile.preferences.prioritizationFramework);
      setExperienceLevel(profile.preferences.experienceLevel);
      setAccentTheme(profile.preferences.accentTheme);
      setColorMode(profile.preferences.colorMode);
      setDefaultView(profile.preferences.defaultView);
      setConfirmDelete(false);
    }
  }, [isOpen, profile]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...profile,
      name: name.trim() || profile.name,
      domain,
      currentRole: currentRole.trim() || profile.currentRole,
      targetRole: targetRole.trim() || profile.targetRole,
      yearsExperience: yearsExperience.trim() || profile.yearsExperience,
      skills: skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      constraints: constraints.trim(),
      background: constraints.trim(),
      targetDeadline: targetDeadline.trim() || profile.targetDeadline,
      preferences: {
        ...profile.preferences,
        coachTone,
        prioritizationFramework: framework,
        experienceLevel,
        accentTheme,
        colorMode,
        defaultView,
      },
      updatedAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <ModalPortal onEscape={onClose}>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-3 sm:p-4 pt-safe pb-safe pl-safe pr-safe"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-modal-title"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <form
          onSubmit={handleSubmit}
          className="w-full max-w-xl max-h-[calc(100dvh-1.5rem)] flex flex-col bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden"
        >
          <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2
                id="settings-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Workspace Profile & Preferences
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Synced across ATS Studio, Mock Interviewer, Matrix, and localStorage
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close workspace settings"
              className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 min-h-0 p-4 sm:p-6 space-y-4 overflow-y-auto overscroll-contain">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Workspace name
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target deadline
              </label>
              <input
                type="text"
                value={targetDeadline}
                onChange={(e) => setTargetDeadline(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Current role
              </label>
              <input
                type="text"
                value={currentRole}
                onChange={(e) => setCurrentRole(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target role
              </label>
              <input
                type="text"
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Experience
              </label>
              <input
                type="text"
                value={yearsExperience}
                onChange={(e) => setYearsExperience(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Skills (comma-separated)
            </label>
            <input
              type="text"
              value={skillsText}
              onChange={(e) => setSkillsText(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Constraints (gap, notice period, visa, budget)
            </label>
            <textarea
              rows={2}
              value={constraints}
              onChange={(e) => setConstraints(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Domain preset
              </label>
              <select
                value={domain}
                onChange={(e) => setDomain(e.target.value as DomainPreset)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {(Object.keys(DOMAIN_META) as DomainPreset[]).map((k) => (
                  <option key={k} value={k}>
                    {DOMAIN_META[k].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Experience level
              </label>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value as ExperienceLevel)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="beginner">Beginner / Guided</option>
                <option value="pro">Pro / Power-User</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Default tab
              </label>
              <select
                value={defaultView}
                onChange={(e) => setDefaultView(e.target.value as WorkspaceView)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {VIEWS.map((v) => (
                  <option key={v} value={v}>
                    {VIEW_META[v].shortLabel}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                AI Coach tone
              </label>
              <select
                value={coachTone}
                onChange={(e) => setCoachTone(e.target.value as CoachTone)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {(Object.keys(COACH_TONE_META) as CoachTone[]).map((k) => (
                  <option key={k} value={k}>
                    {COACH_TONE_META[k].label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Prioritization framework
              </label>
              <select
                value={framework}
                onChange={(e) => setFramework(e.target.value as PrioritizationFramework)}
                className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                {(Object.keys(FRAMEWORK_META) as PrioritizationFramework[]).map((k) => (
                  <option key={k} value={k}>
                    {FRAMEWORK_META[k].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Accent theme
              </label>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(ACCENT_META) as AccentTheme[]).map((theme) => (
                  <button
                    key={theme}
                    type="button"
                    onClick={() => setAccentTheme(theme)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                      accentTheme === theme
                        ? 'border-slate-900 dark:border-slate-100 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: ACCENT_META[theme].swatch }}
                    />
                    {ACCENT_META[theme].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Color mode
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setColorMode('light')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    colorMode === 'light'
                      ? 'accent-solid-border accent-soft-bg text-slate-900 dark:text-slate-100'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  Light
                </button>
                <button
                  type="button"
                  onClick={() => setColorMode('dark')}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    colorMode === 'dark'
                      ? 'accent-solid-border accent-soft-bg text-slate-900 dark:text-slate-100'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  Dark
                </button>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => exportWorkspaceAsMarkdown(profile)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              <Download className="w-3.5 h-3.5" />
              Export Workspace as Markdown
            </button>

            {canDelete && (
              <div>
                {confirmDelete ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-400"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onDelete(profile.id);
                        onClose();
                      }}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg"
                    >
                      Confirm Delete
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900/60 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete Workspace
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="shrink-0 flex items-center justify-end gap-2.5 px-4 sm:px-6 py-3.5 sm:py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 rounded-lg"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="px-4 py-2 text-sm font-medium text-white accent-bg rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Save Preferences
          </button>
        </div>
        </form>
      </div>
    </ModalPortal>
  );
}
