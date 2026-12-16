import React, { useState } from 'react';
import {
  X,
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Briefcase,
  Rocket,
  GraduationCap,
  Compass,
  Sun,
  Moon,
  AlertCircle,
  Sparkles,
  Clock,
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
  VIEW_META,
  WorkspaceProfile,
  WorkspaceView,
} from '../types';
import {
  DeadlineSuggestionResponse,
  generateWorkspaceWithAI,
  suggestDeadlineWithAI,
} from '../services/aiClient';
import { buildProfileFromGeneration } from '../utils/workspaceHelpers';
import { ModalPortal } from './ModalPortal';

interface OnboardingWizardProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (profile: WorkspaceProfile) => void;
  defaultColorMode: ColorMode;
}

const DOMAIN_ICONS: Record<DomainPreset, React.ReactNode> = {
  career: <Briefcase className="w-4 h-4" />,
  product: <Rocket className="w-4 h-4" />,
  skill: <GraduationCap className="w-4 h-4" />,
  custom: <Compass className="w-4 h-4" />,
};

const LANDING_VIEWS: WorkspaceView[] = [
  'overview',
  'profile',
  'brain-dump',
  'mind-map',
  'roadmap',
  'daily-focus',
  'courses',
  'projects',
  'ats',
  'interview',
  'mindset',
];

export function OnboardingWizard({
  isOpen,
  onClose,
  onCreated,
  defaultColorMode,
}: OnboardingWizardProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [domain, setDomain] = useState<DomainPreset>('career');
  const [workspaceName, setWorkspaceName] = useState('');
  const [currentRole, setCurrentRole] = useState('');
  const [targetRole, setTargetRole] = useState('');
  const [yearsExperience, setYearsExperience] = useState('');
  const [skillsInput, setSkillsInput] = useState('');
  const [targetSkillsInput, setTargetSkillsInput] = useState('');
  const [rawProblem, setRawProblem] = useState('');
  const [constraints, setConstraints] = useState('');
  const [targetDeadline, setTargetDeadline] = useState('');

  const [coachTone, setCoachTone] = useState<CoachTone>('strategist');
  const [prioritizationFramework, setPrioritizationFramework] =
    useState<PrioritizationFramework>('impact-speed');
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel>('beginner');

  const [accentTheme, setAccentTheme] = useState<AccentTheme>('indigo');
  const [colorMode, setColorMode] = useState<ColorMode>(defaultColorMode);
  const [defaultView, setDefaultView] = useState<WorkspaceView>('brain-dump');

  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStage, setGenerationStage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [suggestingDeadline, setSuggestingDeadline] = useState(false);
  const [deadlineSuggestion, setDeadlineSuggestion] =
    useState<DeadlineSuggestionResponse | null>(null);
  const [deadlineSuggestError, setDeadlineSuggestError] = useState<string | null>(null);

  if (!isOpen) return null;

  const domainMeta = DOMAIN_META[domain];
  const canProceedStep1 = rawProblem.trim().length >= 10;

  const handleDomainSelect = (preset: DomainPreset) => {
    setDomain(preset);
    setDeadlineSuggestion(null);
  };

  const handleSuggestDeadline = async () => {
    setSuggestingDeadline(true);
    setDeadlineSuggestError(null);
    try {
      const parsedSkills = skillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const parsedTargetSkills = targetSkillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const result = await suggestDeadlineWithAI({
        domain,
        currentRole: currentRole.trim(),
        targetRole: targetRole.trim(),
        yearsExperience: yearsExperience.trim(),
        skills: parsedSkills,
        targetSkills: parsedTargetSkills,
        rawProblem: rawProblem.trim(),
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

  const handleGenerate = async () => {
    if (!canProceedStep1) {
      setStep(1);
      setError('Please enter your raw pain points or goal (at least 10 characters).');
      return;
    }

    setError(null);
    setIsGenerating(true);
    const stages = [
      'Reframing problem statement and surfacing 5 hidden blind spots...',
      'Scoring tasks (Impact 1–10 & Speed) for your framework...',
      'Structuring interactive mind map and week-by-week roadmap...',
      'Configuring adaptive tracker and career/project workspace...',
    ];
    let stageIdx = 0;
    setGenerationStage(stages[0]);
    const interval = window.setInterval(() => {
      stageIdx = Math.min(stageIdx + 1, stages.length - 1);
      setGenerationStage(stages[stageIdx]);
    }, 2200);

    try {
      const resolvedName =
        workspaceName.trim() ||
        `${targetRole.trim() || DOMAIN_META[domain].shortLabel} Sprint`;
      const parsedSkills = skillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const parsedTargetSkills = targetSkillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      const combinedSkills = Array.from(new Set([...parsedSkills, ...parsedTargetSkills]));

      const generated = await generateWorkspaceWithAI({
        workspaceName: resolvedName,
        domain,
        rawProblem: rawProblem.trim(),
        background: `${currentRole.trim()} ${yearsExperience.trim()} ${constraints.trim()}`.trim(),
        currentRole: currentRole.trim() || domainMeta.placeholderRole,
        targetRole: targetRole.trim() || domainMeta.placeholderTarget,
        yearsExperience: yearsExperience.trim() || 'Not specified',
        skills: combinedSkills,
        constraints: constraints.trim(),
        targetDeadline: targetDeadline.trim(),
        coachTone,
        prioritizationFramework,
      });

      const newProfile = buildProfileFromGeneration(
        {
          name: resolvedName,
          domain,
          currentRole: currentRole.trim() || domainMeta.placeholderRole,
          targetRole: targetRole.trim() || domainMeta.placeholderTarget,
          yearsExperience: yearsExperience.trim() || 'Not specified',
          skills: combinedSkills,
          constraints: constraints.trim(),
          rawProblem: rawProblem.trim(),
          background: constraints.trim(),
          targetDeadline: targetDeadline.trim(),
          customRoadmapMeta: {
            targetRole: targetRole.trim() || domainMeta.placeholderTarget,
            currentSkills: parsedSkills,
            targetSkills: parsedTargetSkills,
            experienceLevel: yearsExperience.trim() || 'Custom',
            timeline: targetDeadline.trim() || 'Flexible',
            generatedAt: new Date().toISOString(),
          },
          preferences: {
            coachTone,
            prioritizationFramework,
            experienceLevel,
            accentTheme,
            colorMode,
            uiDesignStyle: 'neomorphism',
            uiDesignStyleCustomized: false,
            defaultView,
            impactWeight: 3,
            speedWeight: 2,
          },
        },
        generated
      );

      onCreated(newProfile);
      setStep(1);
      setWorkspaceName('');
      setCurrentRole('');
      setTargetRole('');
      setYearsExperience('');
      setSkillsInput('');
      setTargetSkillsInput('');
      setRawProblem('');
      setConstraints('');
      setTargetDeadline('');
      setDeadlineSuggestion(null);
      setDeadlineSuggestError(null);
      setError(null);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Unable to generate workspace. Please try again.'
      );
    } finally {
      window.clearInterval(interval);
      setIsGenerating(false);
      setGenerationStage('');
    }
  };

  return (
    <ModalPortal onEscape={isGenerating ? undefined : onClose}>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-3 sm:p-4 pt-safe pb-safe pl-safe pr-safe"
        role="dialog"
        aria-modal="true"
        aria-labelledby="wizard-title"
      >
        <div className="w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] flex flex-col bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl shadow-2xl overflow-hidden">
          <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <p className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                Step {step} of 3 · New Custom Workspace
              </p>
              <h2
                id="wizard-title"
                className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100 mt-0.5"
              >
                {step === 1 && 'Goal & Background'}
                {step === 2 && 'AI Coach, Prioritization & Experience Level'}
                {step === 3 && 'Visual Theme & Landing View'}
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={isGenerating}
              aria-label="Close setup wizard"
              className="p-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors disabled:opacity-40"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="shrink-0 grid grid-cols-3 h-1 bg-slate-100 dark:bg-slate-800">
            <div className="accent-bg transition-opacity duration-200 opacity-100" />
            <div
              className={`accent-bg transition-opacity duration-200 ${step >= 2 ? 'opacity-100' : 'opacity-0'}`}
            />
            <div
              className={`accent-bg transition-opacity duration-200 ${step >= 3 ? 'opacity-100' : 'opacity-0'}`}
            />
          </div>

          <div className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto overscroll-contain">
          {error && (
            <div className="mb-5 flex items-start gap-2.5 p-3.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-sm text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {isGenerating ? (
            <div className="py-14 flex flex-col items-center justify-center text-center">
              <Loader2 className="w-8 h-8 animate-spin accent-text mb-4" />
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Building your personalized PathFinder workspace
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 max-w-md">
                {generationStage}
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-4">
                {COACH_TONE_META[coachTone].label} · {FRAMEWORK_META[prioritizationFramework].label} ·{' '}
                {experienceLevel === 'beginner' ? 'Guided Mode' : 'Pro Mode'}
              </p>
            </div>
          ) : step === 1 ? (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-2">
                  Select a goal preset
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(Object.keys(DOMAIN_META) as DomainPreset[]).map((key) => {
                    const active = domain === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => handleDomainSelect(key)}
                        className={`flex items-center gap-3 p-3 rounded-lg border text-left transition-colors ${
                          active
                            ? 'accent-solid-border accent-soft-bg text-slate-900 dark:text-slate-100'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <span className={active ? 'accent-text' : 'text-slate-400'}>
                          {DOMAIN_ICONS[key]}
                        </span>
                        <span className="text-sm font-medium">{DOMAIN_META[key].label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label htmlFor="ws-name" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Workspace name
                  </label>
                  <input
                    id="ws-name"
                    type="text"
                    value={workspaceName}
                    onChange={(e) => setWorkspaceName(e.target.value)}
                    placeholder={`e.g., ${domainMeta.shortLabel} Sprint`}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="ws-deadline" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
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
                      <span>{suggestingDeadline ? 'Suggesting...' : 'AI Suggest'}</span>
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="ws-deadline"
                      type="text"
                      value={targetDeadline}
                      onChange={(e) => setTargetDeadline(e.target.value)}
                      placeholder="Custom deadline or use AI Suggest"
                      className="w-full px-3 py-2 pr-8 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
                    />
                    {targetDeadline.trim() && (
                      <button
                        type="button"
                        onClick={() => setTargetDeadline('')}
                        aria-label="Clear target deadline"
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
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
                        <span>AI Recommended Deadlines</span>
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
                    Pick a suggested pace, type your own custom deadline, or leave blank for a flexible plan.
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
                    placeholder={domainMeta.placeholderRole}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Target role / outcome
                  </label>
                  <input
                    type="text"
                    value={targetRole}
                    onChange={(e) => setTargetRole(e.target.value)}
                    placeholder={domainMeta.placeholderTarget}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Years of experience
                  </label>
                  <input
                    type="text"
                    value={yearsExperience}
                    onChange={(e) => setYearsExperience(e.target.value)}
                    placeholder="e.g., 5.7 years"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Core skills (comma-separated)
                  </label>
                  <input
                    type="text"
                    value={skillsInput}
                    onChange={(e) => setSkillsInput(e.target.value)}
                    placeholder="Python, RPA, FastAPI, SQL, LangGraph, React"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Skills to master for your custom roadmap (optional)
                  </label>
                  <input
                    type="text"
                    value={targetSkillsInput}
                    onChange={(e) => setTargetSkillsInput(e.target.value)}
                    placeholder="RAG Evals, System Design, Docker, CI/CD"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="ws-problem" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Raw pain points, ideas, or goal <span className="text-red-500">*</span>
                </label>
                <textarea
                  id="ws-problem"
                  rows={3}
                  value={rawProblem}
                  onChange={(e) => setRawProblem(e.target.value)}
                  placeholder={domainMeta.placeholderProblem}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring resize-y"
                />
              </div>

              <div>
                <label htmlFor="ws-background" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Constraints (notice period, career gap, budget, relocation / visa needs)
                </label>
                <textarea
                  id="ws-background"
                  rows={2}
                  value={constraints}
                  onChange={(e) => setConstraints(e.target.value)}
                  placeholder={domainMeta.placeholderBackground}
                  className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 accent-ring resize-y"
                />
              </div>
            </div>
          ) : step === 2 ? (
            <div className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-2">
                  Experience level
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setExperienceLevel('beginner')}
                    className={`p-3.5 rounded-lg border text-left transition-colors ${
                      experienceLevel === 'beginner'
                        ? 'accent-solid-border accent-soft-bg'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Beginner / Guided Mode
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      Plain-English labels, Next Best Action tips, and starter prompts.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setExperienceLevel('pro')}
                    className={`p-3.5 rounded-lg border text-left transition-colors ${
                      experienceLevel === 'pro'
                        ? 'accent-solid-border accent-soft-bg'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                    }`}
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Pro / Power-User Mode
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                      Compact density, shortcuts, custom scoring weights, and deep ATS/Repo options.
                    </p>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-2">
                  AI Coach personality
                </label>
                <div className="space-y-2">
                  {(Object.keys(COACH_TONE_META) as CoachTone[]).map((tone) => {
                    const active = coachTone === tone;
                    return (
                      <button
                        key={tone}
                        type="button"
                        onClick={() => setCoachTone(tone)}
                        className={`w-full flex items-start justify-between gap-4 p-3 rounded-lg border text-left transition-colors ${
                          active
                            ? 'accent-solid-border accent-soft-bg'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {COACH_TONE_META[tone].label}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                            {COACH_TONE_META[tone].description}
                          </p>
                        </div>
                        {active && <Check className="w-4 h-4 accent-text shrink-0 mt-0.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-2">
                  Prioritization framework
                </label>
                <div className="space-y-2">
                  {(Object.keys(FRAMEWORK_META) as PrioritizationFramework[]).map((fw) => {
                    const active = prioritizationFramework === fw;
                    return (
                      <button
                        key={fw}
                        type="button"
                        onClick={() => setPrioritizationFramework(fw)}
                        className={`w-full flex items-start justify-between gap-4 p-3 rounded-lg border text-left transition-colors ${
                          active
                            ? 'accent-solid-border accent-soft-bg'
                            : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <div>
                          <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {FRAMEWORK_META[fw].label}
                          </div>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                            {FRAMEWORK_META[fw].description}
                          </p>
                        </div>
                        {active && <Check className="w-4 h-4 accent-text shrink-0 mt-0.5" />}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-2.5">
                  Accent theme
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {(Object.keys(ACCENT_META) as AccentTheme[]).map((theme) => {
                    const active = accentTheme === theme;
                    return (
                      <button
                        key={theme}
                        type="button"
                        onClick={() => setAccentTheme(theme)}
                        className={`flex items-center gap-2.5 px-3.5 py-3 rounded-lg border text-sm font-medium transition-colors ${
                          active
                            ? 'border-slate-900 dark:border-slate-100 bg-slate-50 dark:bg-slate-800/80 text-slate-900 dark:text-slate-100'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <span
                          className="w-4 h-4 rounded-full shrink-0"
                          style={{ backgroundColor: ACCENT_META[theme].swatch }}
                        />
                        <span>{ACCENT_META[theme].label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-2.5">
                  Appearance mode
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setColorMode('light')}
                    className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border text-sm font-medium transition-colors ${
                      colorMode === 'light'
                        ? 'accent-solid-border accent-soft-bg text-slate-900 dark:text-slate-100'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                    }`}
                  >
                    <Sun className="w-4 h-4" />
                    <span>Light mode</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setColorMode('dark')}
                    className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border text-sm font-medium transition-colors ${
                      colorMode === 'dark'
                        ? 'accent-solid-border accent-soft-bg text-slate-900 dark:text-slate-100'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300'
                    }`}
                  >
                    <Moon className="w-4 h-4" />
                    <span>Dark mode</span>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-800 dark:text-slate-200 mb-2.5">
                  Default landing view
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  {LANDING_VIEWS.map((view) => {
                    const active = defaultView === view;
                    return (
                      <button
                        key={view}
                        type="button"
                        onClick={() => setDefaultView(view)}
                        className={`flex items-center justify-between px-3.5 py-3 rounded-lg border text-sm font-medium transition-colors ${
                          active
                            ? 'accent-solid-border accent-soft-bg text-slate-900 dark:text-slate-100'
                            : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                        }`}
                      >
                        <span>{VIEW_META[view].shortLabel}</span>
                        {active && <Check className="w-4 h-4 accent-text" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Compact Summary */}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                <p className="font-medium text-slate-700 dark:text-slate-300">Ready to generate</p>
                <p>
                  {DOMAIN_META[domain].label} · Target: {targetDeadline.trim() || 'Flexible (no fixed deadline)'} ·{' '}
                  {COACH_TONE_META[coachTone].shortLabel} · {FRAMEWORK_META[prioritizationFramework].label}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="shrink-0 flex items-center justify-between px-4 sm:px-6 py-3.5 sm:py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40">
          {step > 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => (s === 3 ? 2 : 1))}
              disabled={isGenerating}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
          ) : (
            <button
              type="button"
              onClick={onClose}
              disabled={isGenerating}
              className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              Cancel
            </button>
          )}

          {step < 3 ? (
            <button
              type="button"
              onClick={() => {
                if (step === 1 && !canProceedStep1) {
                  setError('Please describe your raw problem statement or goal (at least 10 characters).');
                  return;
                }
                setError(null);
                setStep((s) => (s === 1 ? 2 : 3));
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white accent-bg rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              Continue
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white accent-bg rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Generating...
                </>
              ) : (
                'Generate My Custom Workspace'
              )}
            </button>
          )}
        </div>
      </div>
      </div>
    </ModalPortal>
  );
}
