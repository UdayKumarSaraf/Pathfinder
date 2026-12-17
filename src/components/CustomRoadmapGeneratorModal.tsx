import React, { useEffect, useMemo, useState } from 'react';
import {
  X,
  Loader2,
  Sparkles,
  AlertCircle,
  Target,
  Wrench,
  Clock,
  Check,
  Plus,
} from 'lucide-react';
import {
  CustomRoleRoadmapResponse,
  DeadlineSuggestionResponse,
  generateCustomRoleRoadmapWithAI,
  suggestDeadlineWithAI,
} from '../services/aiClient';
import { WorkspaceProfile } from '../types';
import { ModalPortal } from './ModalPortal';
import { buildResumeInterlinkBundle } from '../utils/resumeInterlink';

export type RoadmapApplyMode =
  | 'replace-both'
  | 'replace-mindmap'
  | 'replace-roadmap'
  | 'merge-mindmap';

interface CustomRoadmapGeneratorModalProps {
  isOpen: boolean;
  defaultApplyMode: RoadmapApplyMode;
  profile: WorkspaceProfile;
  onClose: () => void;
  onGenerated: (result: CustomRoleRoadmapResponse, applyMode: RoadmapApplyMode) => void;
}

const ROLE_QUICK_PRESETS: {
  role: string;
  suggestedTargetSkills: string[];
}[] = [
  {
    role: 'AI & Agentic Systems Engineer',
    suggestedTargetSkills: ['LLM Orchestration', 'RAG & Hybrid Search', 'Structured Outputs', 'Agent Evals', 'FastAPI'],
  },
  {
    role: 'Full-Stack TypeScript Engineer',
    suggestedTargetSkills: ['React 19', 'TypeScript', 'Node.js & Express', 'PostgreSQL', 'CI/CD & Testing'],
  },
  {
    role: 'Backend & Distributed Systems Engineer',
    suggestedTargetSkills: ['API Architecture', 'Caching & Queues', 'Observability', 'Database Indexing', 'System Design'],
  },
  {
    role: 'Cloud & DevOps Architect',
    suggestedTargetSkills: ['Docker & Containers', 'Kubernetes', 'Terraform IaC', 'GitHub Actions', 'Cloud Security'],
  },
  {
    role: 'Data & Machine Learning Engineer',
    suggestedTargetSkills: ['Python & SQL', 'Data Pipelines', 'Feature Engineering', 'Model Deployment', 'MLOps'],
  },
  {
    role: 'Intelligent Automation Engineer',
    suggestedTargetSkills: ['Python Automation', 'Document AI', 'Human-in-the-Loop Agents', 'REST Integrations', 'SLA Telemetry'],
  },
];

const EXPERIENCE_LEVELS = [
  'Entry / Transitioning',
  'Mid-Level (2–4 yrs)',
  'Senior (5+ yrs)',
  'Staff / Architect',
];

export function CustomRoadmapGeneratorModal({
  isOpen,
  defaultApplyMode,
  profile,
  onClose,
  onGenerated,
}: CustomRoadmapGeneratorModalProps) {
  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);

  const [targetRole, setTargetRole] = useState(
    profile.customRoadmapMeta?.targetRole ||
      interlinkBundle.effectiveTargetRole ||
      profile.targetRole ||
      ''
  );
  const [currentSkillsText, setCurrentSkillsText] = useState(
    (profile.customRoadmapMeta?.currentSkills?.length
      ? profile.customRoadmapMeta.currentSkills
      : interlinkBundle.effectiveSkills.length
        ? interlinkBundle.effectiveSkills
        : profile.skills || []
    ).join(', ')
  );
  const [targetSkillsText, setTargetSkillsText] = useState(
    (profile.customRoadmapMeta?.targetSkills?.length
      ? profile.customRoadmapMeta.targetSkills
      : interlinkBundle.gapSkills
    ).join(', ')
  );
  const [experienceLevel, setExperienceLevel] = useState(
    profile.customRoadmapMeta?.experienceLevel || 'Senior (5+ yrs)'
  );
  const [timeline, setTimeline] = useState(
    profile.customRoadmapMeta?.timeline || profile.targetDeadline || ''
  );
  const [focusNote, setFocusNote] = useState('');

  // Refresh defaults from resume when modal opens if user hasn't filled custom values
  useEffect(() => {
    if (!isOpen) return;
    if (!targetRole.trim() && interlinkBundle.effectiveTargetRole) {
      setTargetRole(interlinkBundle.effectiveTargetRole);
    }
    if (!currentSkillsText.trim() && interlinkBundle.effectiveSkills.length > 0) {
      setCurrentSkillsText(interlinkBundle.effectiveSkills.join(', '));
    }
    if (!targetSkillsText.trim() && interlinkBundle.gapSkills.length > 0) {
      setTargetSkillsText(interlinkBundle.gapSkills.join(', '));
    }
  }, [isOpen, interlinkBundle]);
  const [applyMode, setApplyMode] = useState<RoadmapApplyMode>(defaultApplyMode);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [suggestingDeadline, setSuggestingDeadline] = useState(false);
  const [deadlineSuggestion, setDeadlineSuggestion] =
    useState<DeadlineSuggestionResponse | null>(null);
  const [deadlineSuggestError, setDeadlineSuggestError] = useState<string | null>(null);

  if (!isOpen) return null;

  const parseCommaList = (val: string) =>
    val
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

  const handleApplyPreset = (preset: (typeof ROLE_QUICK_PRESETS)[number]) => {
    setTargetRole(preset.role);
    setTargetSkillsText(preset.suggestedTargetSkills.join(', '));
  };

  const handleAddSuggestedSkill = (skill: string) => {
    const existing = parseCommaList(targetSkillsText);
    if (existing.some((s) => s.toLowerCase() === skill.toLowerCase())) return;
    setTargetSkillsText([...existing, skill].join(', '));
  };

  const handleSuggestTimeline = async () => {
    setSuggestingDeadline(true);
    setDeadlineSuggestError(null);
    try {
      const result = await suggestDeadlineWithAI({
        domain: profile.domain,
        currentRole: profile.currentRole,
        targetRole: targetRole.trim(),
        yearsExperience: experienceLevel,
        skills: parseCommaList(currentSkillsText),
        targetSkills: parseCommaList(targetSkillsText),
        rawProblem: focusNote.trim() || profile.refinedProblemStatement || profile.rawProblem,
        constraints: profile.constraints || profile.background,
        experienceLevel: profile.preferences.experienceLevel,
      });
      setDeadlineSuggestion(result);
    } catch (err: unknown) {
      setDeadlineSuggestError(
        err instanceof Error ? err.message : 'Unable to suggest a timeline right now.'
      );
    } finally {
      setSuggestingDeadline(false);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedRole = targetRole.trim();
    if (!cleanedRole) {
      setError('Please enter the Target Role or Specialization for your custom roadmap.');
      return;
    }

    const currentSkills = parseCommaList(currentSkillsText);
    const targetSkills = parseCommaList(targetSkillsText);
    if (currentSkills.length === 0 && targetSkills.length === 0) {
      setError('Add at least one current skill or target skill so the roadmap can be tailored.');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const result = await generateCustomRoleRoadmapWithAI({
        targetRole: cleanedRole,
        currentSkills,
        targetSkills,
        experienceLevel,
        timeline: timeline.trim() || profile.targetDeadline?.trim() || 'Flexible pace',
        focusNote: focusNote.trim(),
        profile,
      });
      onGenerated(result, applyMode);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to generate your custom role & skills roadmap.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <ModalPortal onEscape={loading ? undefined : onClose}>
      <div
        className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/70 p-3 sm:p-4 pt-safe pb-safe pl-safe pr-safe backdrop-blur-xs"
        role="dialog"
        aria-modal="true"
        aria-label="Build Custom Role and Skills Roadmap"
        onClick={(e) => {
          if (e.target === e.currentTarget && !loading) onClose();
        }}
      >
        <div className="w-full max-w-3xl max-h-[88dvh] flex flex-col bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl overflow-hidden">
          {/* Header */}
          <div className="shrink-0 sticky top-0 z-10 bg-white dark:bg-[#111827] px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-xs font-mono-num accent-text">
                <span>Role &amp; Skill Gap Architect</span>
                <span>·</span>
                <span>Tailored Mind Map &amp; Timeline</span>
              </div>
              <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                Generate Custom Role &amp; Skills Roadmap
              </h2>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              aria-label="Close custom roadmap builder"
              className="p-2 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 rounded-lg"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form id="custom-roadmap-form" onSubmit={handleGenerate} className="flex-1 min-h-0 p-4 sm:p-6 space-y-5 overflow-y-auto overscroll-contain">
          {/* Quick Role Starting Points */}
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Quick role templates (optional — click to prefill, then customize freely)
            </label>
            <div className="auto-grid-sm gap-2">
              {ROLE_QUICK_PRESETS.map((preset) => {
                const isActive = targetRole.trim().toLowerCase() === preset.role.toLowerCase();
                return (
                  <button
                    key={preset.role}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className={`p-2.5 rounded-xl border text-left transition-colors ${
                      isActive
                        ? 'accent-solid-border accent-soft-bg'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {preset.role}
                      </span>
                      {isActive && <Check className="w-3.5 h-3.5 accent-text shrink-0" />}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {preset.suggestedTargetSkills.slice(0, 3).join(' · ')}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Core Role + Timeline + Level */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-6 min-w-0">
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                <Target className="w-3.5 h-3.5 accent-text" />
                Target Role / Goal Track <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={targetRole}
                onChange={(e) => setTargetRole(e.target.value)}
                placeholder="e.g. Senior Applied AI & Automation Engineer"
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>

            <div className="sm:col-span-3 min-w-0">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Target Level
              </label>
              <select
                value={experienceLevel}
                onChange={(e) => setExperienceLevel(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
              >
                {EXPERIENCE_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-3 min-w-0">
              <div className="flex items-center justify-between gap-1 mb-1">
                <label className="flex items-center gap-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                  <Clock className="w-3.5 h-3.5 text-slate-400" />
                  Timeline
                </label>
                <button
                  type="button"
                  onClick={handleSuggestTimeline}
                  disabled={suggestingDeadline}
                  className="inline-flex items-center gap-0.5 text-[11px] font-semibold accent-text hover:underline disabled:opacity-50"
                >
                  {suggestingDeadline ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  <span>{suggestingDeadline ? '...' : 'AI Suggest'}</span>
                </button>
              </div>
              <div className="relative">
                <input
                  type="text"
                  value={timeline}
                  onChange={(e) => setTimeline(e.target.value)}
                  placeholder="Optional / custom"
                  className="w-full px-3 py-2 pr-7 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                />
                {timeline.trim() && (
                  <button
                    type="button"
                    onClick={() => setTimeline('')}
                    aria-label="Clear timeline"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    <X className="w-3 h-3" />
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
            <div className="p-3 rounded-xl border border-indigo-200/80 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  <strong className="text-slate-900 dark:text-slate-100">AI Timeline Suggestion: </strong>
                  {deadlineSuggestion.rationale}
                </p>
                <button
                  type="button"
                  onClick={() => setDeadlineSuggestion(null)}
                  aria-label="Dismiss timeline suggestions"
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="auto-grid-sm gap-2">
                {deadlineSuggestion.options.map((opt) => {
                  const selected =
                    timeline.trim().toLowerCase() === opt.timeframe.trim().toLowerCase();
                  return (
                    <button
                      key={`${opt.pace}-${opt.timeframe}`}
                      type="button"
                      onClick={() => setTimeline(opt.timeframe)}
                      className={`p-2 rounded-lg border text-left transition-colors ${
                        selected
                          ? 'accent-solid-border bg-white dark:bg-slate-900'
                          : 'border-slate-200 dark:border-slate-700 bg-white/80 dark:bg-slate-900/70 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[10px] font-semibold uppercase text-slate-500">
                        <span>{opt.pace}</span>
                        {selected && <Check className="w-3 h-3 accent-text" />}
                      </div>
                      <div className="text-xs font-bold font-mono-num text-slate-900 dark:text-slate-100 mt-0.5">
                        {opt.timeframe} <span className="font-normal text-[10px] text-slate-400">({opt.weeklyHours})</span>
                      </div>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {opt.summary}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Current Skills vs Target Skills to Bridge */}
          <div className="auto-grid-sm gap-3.5 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="min-w-0">
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                <Wrench className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                Your Existing Skills (comma-separated)
              </label>
              <textarea
                rows={3}
                value={currentSkillsText}
                onChange={(e) => setCurrentSkillsText(e.target.value)}
                placeholder="e.g. Python, Attended RPA, SQL, REST APIs, Git"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring resize-none"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                We skip beginner basics you already know and connect them to your target role.
              </p>
            </div>

            <div>
              <label className="flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                <Sparkles className="w-3.5 h-3.5 accent-text" />
                Target Skills &amp; Gaps to Master (comma-separated)
              </label>
              <textarea
                rows={3}
                value={targetSkillsText}
                onChange={(e) => setTargetSkillsText(e.target.value)}
                placeholder="e.g. LangGraph, RAG Evals, Guardrails, Docker, System Design"
                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring resize-none"
              />
              <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                {['System Design', 'RAG & Evals', 'CI/CD', 'TypeScript', 'Docker'].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleAddSuggestedSkill(chip)}
                    className="inline-flex items-center gap-0.5 text-[11px] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700"
                  >
                    <Plus className="w-2.5 h-2.5" />
                    {chip}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Focus Note */}
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Specific focus, project proof, or interview priorities (optional)
            </label>
            <input
              type="text"
              value={focusNote}
              onChange={(e) => setFocusNote(e.target.value)}
              placeholder="e.g. Emphasize hands-on portfolio projects, production reliability, and senior interview Must-Knows"
              className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>

          {/* Apply Mode */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-slate-700 dark:text-slate-300">
              How should this custom roadmap be applied to your workspace?
            </div>
            <div className="auto-grid-sm gap-2 text-xs">
              {(
                [
                  {
                    id: 'replace-both',
                    label: 'Sync Mind Map + Execution Roadmap',
                    desc: 'Rebuilds both views around your role & skill gap with Must-Know markers',
                  },
                  {
                    id: 'merge-mindmap',
                    label: 'Add as Branch to Current Mind Map',
                    desc: 'Keeps existing nodes and attaches this role/skill track as a new branch',
                  },
                  {
                    id: 'replace-mindmap',
                    label: 'Update Interactive Mind Map Only',
                    desc: 'Rebuilds Mind Map nodes while keeping your current Roadmap timeline',
                  },
                  {
                    id: 'replace-roadmap',
                    label: 'Update Execution Roadmap Only',
                    desc: 'Rebuilds phased milestones & Must-Know essentials while keeping Mind Map',
                  },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setApplyMode(opt.id)}
                  className={`p-2.5 rounded-lg border text-left transition-colors ${
                    applyMode === opt.id
                      ? 'accent-solid-border accent-soft-bg'
                      : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }`}
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">
                    {opt.label}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {opt.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          </form>

          {/* Sticky Footer */}
          <div className="shrink-0 sticky bottom-0 z-10 px-4 sm:px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-slate-500 dark:text-slate-400">
              Custom-generated from your exact role, existing stack, and skill gaps.
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                disabled={loading}
                className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
              >
                Cancel
              </button>
              <button
                type="submit"
                form="custom-roadmap-form"
                disabled={loading || !targetRole.trim()}
                className="inline-flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white accent-bg rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Architecting Custom Roadmap…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Generate Custom Roadmap
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
}
