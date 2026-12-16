import React, { useState, useEffect, useMemo } from 'react';
import {
  X,
  Sun,
  Moon,
  Trash2,
  Download,
  Sparkles,
  Loader2,
  Check,
  Clock,
  ShieldCheck,
  HardDrive,
} from 'lucide-react';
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
  UiDesignStyle,
  VIEW_META,
  WorkspaceProfile,
  WorkspaceView,
} from '../types';
import { CURATED_UI_DESIGN_SYSTEMS } from '../data/uiDesignSystems';
import {
  DeadlineSuggestionResponse,
  suggestDeadlineWithAI,
} from '../services/aiClient';
import { compactWorkspaceProfile } from '../store/storage';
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
  'profile',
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
  const [uiDesignStyle, setUiDesignStyle] = useState<UiDesignStyle>(
    profile.preferences.uiDesignStyle || 'bento-flat'
  );
  const [defaultView, setDefaultView] = useState<WorkspaceView>(profile.preferences.defaultView);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [suggestingDeadline, setSuggestingDeadline] = useState(false);
  const [deadlineSuggestion, setDeadlineSuggestion] =
    useState<DeadlineSuggestionResponse | null>(null);
  const [deadlineSuggestError, setDeadlineSuggestError] = useState<string | null>(null);
  const [compactNotice, setCompactNotice] = useState<string | null>(null);

  const profileSizeKb = useMemo(() => {
    try {
      return Math.round((new Blob([JSON.stringify(profile)]).size / 1024) * 10) / 10;
    } catch {
      return 0;
    }
  }, [profile]);
  const storagePct = Math.min(100, Math.round((profileSizeKb / 800) * 100));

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
      setUiDesignStyle(profile.preferences.uiDesignStyle || 'bento-flat');
      setDefaultView(profile.preferences.defaultView);
      setConfirmDelete(false);
      setDeadlineSuggestion(null);
      setDeadlineSuggestError(null);
    }
  }, [isOpen, profile]);

  // Live preview selected UI design style while modal is open; restore saved style if cancelled
  useEffect(() => {
    if (!isOpen) return;
    document.documentElement.setAttribute('data-ui-style', uiDesignStyle);
    return () => {
      document.documentElement.setAttribute(
        'data-ui-style',
        profile.preferences.uiDesignStyle || 'bento-flat'
      );
    };
  }, [isOpen, uiDesignStyle, profile.preferences.uiDesignStyle]);

  if (!isOpen) return null;

  const handleSuggestDeadline = async () => {
    setSuggestingDeadline(true);
    setDeadlineSuggestError(null);
    try {
      const parsedSkills = skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const result = await suggestDeadlineWithAI({
        domain,
        currentRole: currentRole.trim(),
        targetRole: targetRole.trim(),
        yearsExperience: yearsExperience.trim(),
        skills: parsedSkills,
        rawProblem: profile.refinedProblemStatement || profile.rawProblem,
        constraints: constraints.trim(),
        experienceLevel,
      });
      setDeadlineSuggestion(result);
    } catch (err: unknown) {
      setDeadlineSuggestError(
        err instanceof Error ? err.message : 'Unable to suggest a deadline right now.'
      );
    } finally {
      setSuggestingDeadline(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSave({
      ...profile,
      name: name.trim() || profile.name,
      domain,
      currentRole: currentRole.trim(),
      targetRole: targetRole.trim(),
      yearsExperience: yearsExperience.trim(),
      skills: skillsText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      constraints: constraints.trim(),
      background: constraints.trim(),
      targetDeadline: targetDeadline.trim(),
      preferences: {
        ...profile.preferences,
        coachTone,
        prioritizationFramework: framework,
        experienceLevel,
        accentTheme,
        colorMode,
        uiDesignStyle,
        uiDesignStyleCustomized: true,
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
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="settings-target-deadline"
                  className="block text-xs font-medium text-slate-700 dark:text-slate-300"
                >
                  Target deadline <span className="text-slate-400 font-normal">(optional)</span>
                </label>
                <button
                  type="button"
                  onClick={handleSuggestDeadline}
                  disabled={suggestingDeadline}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold accent-text hover:underline disabled:opacity-50"
                >
                  {suggestingDeadline ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>{suggestingDeadline ? 'Estimating...' : 'AI Suggest'}</span>
                </button>
              </div>
              <div className="relative">
                <input
                  id="settings-target-deadline"
                  type="text"
                  value={targetDeadline}
                  onChange={(e) => setTargetDeadline(e.target.value)}
                  placeholder="Leave blank, type custom, or use AI Suggest"
                  className="w-full px-3 py-2 pr-8 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
                />
                {targetDeadline.trim() && (
                  <button
                    type="button"
                    onClick={() => setTargetDeadline('')}
                    aria-label="Clear target deadline"
                    title="Clear deadline"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {deadlineSuggestError && (
            <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              {deadlineSuggestError}
            </div>
          )}

          {deadlineSuggestion && (
            <div className="p-3.5 rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                    <Clock className="w-3.5 h-3.5 accent-text" />
                    <span>AI Deadline Suggestions</span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                    {deadlineSuggestion.rationale}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setDeadlineSuggestion(null)}
                  aria-label="Dismiss deadline suggestions"
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {deadlineSuggestion.options.map((opt) => {
                  const selected =
                    targetDeadline.trim().toLowerCase() === opt.timeframe.trim().toLowerCase();
                  const isRecommended =
                    opt.pace.toLowerCase().includes('balanced') ||
                    opt.timeframe.trim().toLowerCase() ===
                      deadlineSuggestion.recommendedDeadline.trim().toLowerCase();
                  return (
                    <button
                      key={`${opt.pace}-${opt.timeframe}`}
                      type="button"
                      onClick={() => setTargetDeadline(opt.timeframe)}
                      className={`p-2.5 rounded-lg border text-left transition-colors space-y-1 ${
                        selected
                          ? 'accent-solid-border bg-white dark:bg-slate-900 shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 hover:border-slate-300 dark:hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                          {opt.pace}
                          {isRecommended ? ' · Best fit' : ''}
                        </span>
                        {selected && <Check className="w-3 h-3 accent-text shrink-0" />}
                      </div>
                      <div className="text-xs font-bold font-mono-num text-slate-900 dark:text-slate-100">
                        {opt.timeframe}
                      </div>
                      <div className="text-[10px] font-mono-num text-slate-500">
                        {opt.weeklyHours}
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-snug">
                        {opt.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Click any option to apply it, type your own custom deadline above, or leave it blank.
              </p>
            </div>
          )}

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

          {/* Curated UI/UX Design Style Selector (Selected from Top 22 UI/UX Designs) */}
          <div className="space-y-2.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
                  UI/UX Design Style (Curated Best Fits from Top 22 Designs)
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Live preview across the entire app · Responsive, Grid, Card & Dark Mode discipline built into every preset.
                </p>
              </div>
              <span className="text-[11px] font-mono-num accent-text font-semibold">
                {CURATED_UI_DESIGN_SYSTEMS.find((s) => s.id === uiDesignStyle)?.name}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {CURATED_UI_DESIGN_SYSTEMS.map((style) => {
                const selected = uiDesignStyle === style.id;
                const isDarkPreview = colorMode === 'dark';
                return (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => setUiDesignStyle(style.id)}
                    className={`p-3 rounded-xl border text-left transition-colors space-y-1.5 ${
                      selected
                        ? 'accent-solid-border accent-soft-bg'
                        : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-5 h-5 rounded border shrink-0 flex items-center justify-center"
                          style={{
                            backgroundColor: isDarkPreview
                              ? style.previewSurface.darkCard
                              : style.previewSurface.lightCard,
                            borderColor: isDarkPreview
                              ? style.previewSurface.darkBorder
                              : style.previewSurface.lightBorder,
                          }}
                        >
                          <span
                            className="w-2 h-2 rounded-xs"
                            style={{ backgroundColor: ACCENT_META[accentTheme].swatch }}
                          />
                        </span>
                        <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {style.name}
                        </span>
                      </div>
                      {selected && <Check className="w-3.5 h-3.5 accent-text shrink-0" />}
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 truncate">
                      {style.sourceNumbers}
                    </div>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                      {style.tagline}
                    </p>
                    <p className="text-[10px] font-medium accent-text leading-snug">
                      {style.bestFor}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Storage Optimization, Security Policy & Master QA Report */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <HardDrive className="w-3.5 h-3.5 accent-text" />
                <span>Storage Footprint & Auto-Optimization</span>
              </div>
              <span className="text-[11px] font-mono-num text-slate-600 dark:text-slate-400">
                {profileSizeKb} KB / 800 KB cloud budget ({storagePct}%)
              </span>
            </div>
            <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full transition-all ${
                  storagePct >= 80
                    ? 'bg-rose-500'
                    : storagePct >= 50
                      ? 'bg-amber-500'
                      : 'bg-emerald-500'
                }`}
                style={{ width: `${Math.max(4, storagePct)}%` }}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  const compacted = compactWorkspaceProfile(profile);
                  onSave(compacted);
                  setCompactNotice('Trimmed older history snapshots to keep sync fast and lean.');
                  window.setTimeout(() => setCompactNotice(null), 3500);
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Sparkles className="w-3 h-3" />
                Optimize & Compact History
              </button>
            </div>
            {compactNotice && (
              <p className="text-[11px] text-emerald-600 dark:text-emerald-400">{compactNotice}</p>
            )}

            <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 flex items-start gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong>Privacy & Safety Policy:</strong> Your resumes, notes, and workspaces remain scoped to your browser or private signed-in account. All AI requests run through rate-limited server proxies with no hardcoded client keys and full export/delete control.
              </span>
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
