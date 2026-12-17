import React, { useMemo, useState } from 'react';
import {
  Check,
  Plus,
  Trash2,
  ChevronDown,
  ChevronRight,
  Star,
  Sparkles,
} from 'lucide-react';
import { RoadmapPhase, TopicImportance, WorkspaceProfile } from '../types';
import {
  autoLayoutMindMap,
  buildMindMapNodesFromTree,
  buildRoadmapPhasesFromPayload,
  normalizeImportance,
  uid,
} from '../utils/workspaceHelpers';
import { CustomRoleRoadmapResponse } from '../services/aiClient';
import {
  CustomRoadmapGeneratorModal,
  RoadmapApplyMode,
} from './CustomRoadmapGeneratorModal';
import {
  applyAllMilestonesToProfile,
  applyMilestoneSuggestionToProfile,
  buildResumeInterlinkBundle,
} from '../utils/resumeInterlink';
import { ResumeInterlinkStrip } from './ResumeInterlinkStrip';

interface RoadmapViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
}

const IMPORTANCE_LABEL: Record<TopicImportance, string> = {
  'must-know': 'Must-Know',
  recommended: 'Recommended',
  optional: 'Optional',
};

export function RoadmapView({ profile, onUpdateProfile }: RoadmapViewProps) {
  const [newMilestoneText, setNewMilestoneText] = useState<Record<string, string>>({});
  const [newMilestoneTime, setNewMilestoneTime] = useState<Record<string, string>>({});
  const [newMilestoneImportance, setNewMilestoneImportance] = useState<
    Record<string, TopicImportance>
  >({});
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(new Set());
  const [importanceFilter, setImportanceFilter] = useState<'all' | TopicImportance>('all');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [blueprintNotice, setBlueprintNotice] = useState<string | null>(null);

  const [showAddPhase, setShowAddPhase] = useState(false);
  const [phaseTimeframe, setPhaseTimeframe] = useState('');
  const [phaseTitle, setPhaseTitle] = useState('');
  const [phaseObjective, setPhaseObjective] = useState('');

  const totalMilestones = profile.roadmapPhases.reduce((acc, p) => acc + p.milestones.length, 0);
  const completedMilestones = profile.roadmapPhases.reduce(
    (acc, p) => acc + p.milestones.filter((m) => m.completed).length,
    0
  );
  const overallPercent =
    totalMilestones === 0 ? 0 : Math.round((completedMilestones / totalMilestones) * 100);

  // Separate list of all Must-Know essentials across every phase
  const mustKnowEssentials = useMemo(() => {
    const items: {
      phaseId: string;
      phaseTimeframe: string;
      milestone: RoadmapPhase['milestones'][number];
    }[] = [];
    for (const phase of profile.roadmapPhases) {
      for (const ms of phase.milestones) {
        if (ms.importance === 'must-know') {
          items.push({ phaseId: phase.id, phaseTimeframe: phase.timeframe, milestone: ms });
        }
      }
    }
    return items;
  }, [profile.roadmapPhases]);

  const mustKnowDone = mustKnowEssentials.filter((item) => item.milestone.completed).length;

  const toggleCollapse = (phaseId: string) => {
    setCollapsedIds((prev) => {
      const next = new Set(prev);
      if (next.has(phaseId)) next.delete(phaseId);
      else next.add(phaseId);
      return next;
    });
  };

  const toggleMilestone = (phaseId: string, milestoneId: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      roadmapPhases: prev.roadmapPhases.map((p) =>
        p.id === phaseId
          ? {
              ...p,
              milestones: p.milestones.map((m) =>
                m.id === milestoneId ? { ...m, completed: !m.completed } : m
              ),
            }
          : p
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const cycleMilestoneImportance = (phaseId: string, milestoneId: string) => {
    const order: TopicImportance[] = ['must-know', 'recommended', 'optional'];
    onUpdateProfile((prev) => ({
      ...prev,
      roadmapPhases: prev.roadmapPhases.map((p) =>
        p.id === phaseId
          ? {
              ...p,
              milestones: p.milestones.map((m) => {
                if (m.id !== milestoneId) return m;
                const curr = m.importance || 'recommended';
                const next = order[(order.indexOf(curr) + 1) % order.length];
                return { ...m, importance: next };
              }),
            }
          : p
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const addMilestone = (phaseId: string, e: React.FormEvent) => {
    e.preventDefault();
    const text = (newMilestoneText[phaseId] || '').trim();
    if (!text) return;
    const est = (newMilestoneTime[phaseId] || '').trim() || '1h';
    const imp = newMilestoneImportance[phaseId] || 'recommended';
    onUpdateProfile((prev) => ({
      ...prev,
      roadmapPhases: prev.roadmapPhases.map((p) =>
        p.id === phaseId
          ? {
              ...p,
              milestones: [
                ...p.milestones,
                {
                  id: uid('ms'),
                  title: text,
                  estimatedTime: est,
                  completed: false,
                  importance: imp,
                },
              ],
            }
          : p
      ),
      updatedAt: new Date().toISOString(),
    }));
    setNewMilestoneText((prev) => ({ ...prev, [phaseId]: '' }));
    setNewMilestoneTime((prev) => ({ ...prev, [phaseId]: '' }));
  };

  const deleteMilestone = (phaseId: string, milestoneId: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      roadmapPhases: prev.roadmapPhases.map((p) =>
        p.id === phaseId
          ? { ...p, milestones: p.milestones.filter((m) => m.id !== milestoneId) }
          : p
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleAddPhase = (e: React.FormEvent) => {
    e.preventDefault();
    if (!phaseTitle.trim()) return;
    const newPhase: RoadmapPhase = {
      id: uid('phase'),
      timeframe: phaseTimeframe.trim() || `Phase ${profile.roadmapPhases.length + 1}`,
      title: phaseTitle.trim(),
      objective: phaseObjective.trim(),
      milestones: [],
    };
    onUpdateProfile((prev) => ({
      ...prev,
      roadmapPhases: [...prev.roadmapPhases, newPhase],
      updatedAt: new Date().toISOString(),
    }));
    setPhaseTimeframe('');
    setPhaseTitle('');
    setPhaseObjective('');
    setShowAddPhase(false);
  };

  const deletePhase = (phaseId: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      roadmapPhases: prev.roadmapPhases.filter((p) => p.id !== phaseId),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleApplyCustomRoadmap = (
    result: CustomRoleRoadmapResponse,
    applyMode: RoadmapApplyMode
  ) => {
    const customMeta = {
      targetRole: result.meta.targetRole,
      currentSkills: result.meta.currentSkills,
      targetSkills: result.meta.targetSkills,
      experienceLevel: result.meta.experienceLevel,
      timeline: result.meta.timeline,
      generatedAt: new Date().toISOString(),
    };

    const nextMindMap = buildMindMapNodesFromTree(result.mindMap, result.meta.targetRole);
    const nextPhases = buildRoadmapPhasesFromPayload(result.roadmapPhases);

    onUpdateProfile((prev) => {
      let updatedNodes = prev.mindMapNodes;
      let updatedPhases = prev.roadmapPhases;

      if (applyMode === 'replace-both' || applyMode === 'replace-mindmap') {
        updatedNodes = nextMindMap;
      } else if (applyMode === 'merge-mindmap') {
        const root = prev.mindMapNodes.find((n) => n.parentId === null) ?? prev.mindMapNodes[0];
        if (root) {
          const branchId = uid('node');
          const extras = [
            {
              id: branchId,
              parentId: root.id,
              label: `${result.meta.targetRole} Track`,
              notes: result.blueprintSummary,
              x: 0,
              y: 0,
              depth: 1,
              importance: 'must-know' as const,
              aiGenerated: true,
            },
            ...(result.mindMap.branches || []).map((b) => ({
              id: uid('node'),
              parentId: branchId,
              label: b.label,
              notes: b.notes,
              x: 0,
              y: 0,
              depth: 2,
              importance: normalizeImportance(b.importance),
              whyImportant: b.whyImportant,
              aiGenerated: true,
            })),
          ];
          updatedNodes = autoLayoutMindMap([...prev.mindMapNodes, ...extras]);
        }
      }

      if (applyMode === 'replace-both' || applyMode === 'replace-roadmap') {
        updatedPhases = nextPhases;
      }

      return {
        ...prev,
        mindMapNodes: updatedNodes,
        roadmapPhases: updatedPhases,
        customRoadmapMeta: customMeta,
        updatedAt: new Date().toISOString(),
      };
    });

    setBlueprintNotice(result.blueprintSummary);
  };

  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);

  return (
    <div className="space-y-6">
      {/* Header & Overall Progress */}
      <section className="cq-panel pb-5 border-b border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="fluid-h2 font-semibold text-slate-900 dark:text-slate-100 break-words">
                Detailed Execution Roadmap
              </h1>
              {profile.customRoadmapMeta?.targetRole && (
                <span className="text-xs font-mono-num accent-text">
                  · Tailored for {profile.customRoadmapMeta.targetRole}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono-num">
              {profile.targetDeadline?.trim() ? `Target deadline: ${profile.targetDeadline} · ` : ''}
              {profile.roadmapPhases.length} phases · {completedMilestones}/{totalMilestones}{' '}
              milestones complete · {mustKnowDone}/{mustKnowEssentials.length} Must-Know done
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPickerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white accent-bg rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Build Role &amp; Skills Roadmap
            </button>
            <button
              type="button"
              onClick={() => setShowAddPhase((s) => !s)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Phase
            </button>
          </div>
        </div>

        {/* Resume-Linked Roadmap Milestones (User Controlled) */}
        <ResumeInterlinkStrip
          profile={profile}
          bundle={interlinkBundle}
          onUpdateProfile={onUpdateProfile}
          featureLabel="Execution Roadmap"
          subtitle="Add resume-aligned milestones into your phases or build a full custom role roadmap."
          items={interlinkBundle.suggestedMilestones.map((m) => ({
            id: m.id,
            title: m.text,
            meta: `${m.sourceLabel} · ${IMPORTANCE_LABEL[m.importance]} · ${m.estimatedTime}`,
            applied: m.alreadyAdded,
            actionLabel: 'Add Milestone',
            onApply: () => onUpdateProfile((prev) => applyMilestoneSuggestionToProfile(prev, m)),
          }))}
          onApplyAll={() =>
            onUpdateProfile((prev) =>
              applyAllMilestonesToProfile(prev, interlinkBundle.suggestedMilestones)
            )
          }
          applyAllLabel="Add All Milestones"
        />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-700 dark:text-slate-300">
              Overall Roadmap Completion
            </span>
            <span className="font-mono-num font-medium text-slate-900 dark:text-slate-100">
              {overallPercent}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
            <div
              className="h-full accent-bg rounded-full transition-all duration-300"
              style={{ width: `${overallPercent}%` }}
            />
          </div>
        </div>
      </section>

      {blueprintNotice && (
        <div className="p-3.5 rounded-xl accent-soft-bg border accent-border flex items-start justify-between gap-3 text-xs text-slate-800 dark:text-slate-200">
          <p className="leading-relaxed">
            <strong className="accent-text">Custom Role &amp; Skills Roadmap Ready: </strong>
            {blueprintNotice}
          </p>
          <button
            type="button"
            onClick={() => setBlueprintNotice(null)}
            className="text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* ================= SEPARATE MUST-KNOW ESSENTIALS CHECKLIST ================= */}
      {mustKnowEssentials.length > 0 && (
        <section className="cq-panel bg-white dark:bg-[#111827] border border-amber-300/80 dark:border-amber-700/60 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Star className="w-4 h-4 text-amber-500 fill-current" />
                Must-Know Essentials &amp; Critical Checkpoints (Marked Separately)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                High-leverage topics you must not skip — synced live with your chronological phases below.
              </p>
            </div>
            <span className="text-xs font-mono-num font-semibold text-amber-700 dark:text-amber-300">
              {mustKnowDone}/{mustKnowEssentials.length} complete
            </span>
          </div>

          <div className="auto-grid gap-3">
            {mustKnowEssentials.map(({ phaseId, phaseTimeframe, milestone }) => (
              <div
                key={`mk-${milestone.id}`}
                className="p-3 rounded-xl bg-amber-50/40 dark:bg-amber-950/20 border border-amber-200/70 dark:border-amber-800/40 flex items-start gap-2.5 min-w-0"
              >
                <button
                  type="button"
                  onClick={() => toggleMilestone(phaseId, milestone.id)}
                  className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                    milestone.completed
                      ? 'bg-amber-600 border-transparent text-white'
                      : 'border-amber-400 dark:border-amber-600 bg-white dark:bg-slate-900'
                  }`}
                >
                  {milestone.completed && <Check className="w-3 h-3" />}
                </button>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold leading-snug ${
                        milestone.completed
                          ? 'line-through text-slate-400 dark:text-slate-500'
                          : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {milestone.title}
                    </span>
                    <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 shrink-0">
                      {phaseTimeframe}
                    </span>
                  </div>
                  {milestone.whyImportant && (
                    <p className="text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
                      {milestone.whyImportant}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
          {(
            [
              { id: 'all', label: 'All Milestones' },
              { id: 'must-know', label: '★ Must-Know Only' },
              { id: 'recommended', label: 'Recommended' },
              { id: 'optional', label: 'Optional' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setImportanceFilter(f.id)}
              className={`px-3 py-1 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                importanceFilter === f.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Tip: Click the star on any milestone to cycle Must-Know / Recommended / Optional
        </span>
      </div>

      {showAddPhase && (
        <form
          onSubmit={handleAddPhase}
          className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={phaseTimeframe}
              onChange={(e) => setPhaseTimeframe(e.target.value)}
              placeholder="Timeframe (e.g. Week 5)"
              className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
            />
            <input
              type="text"
              required
              value={phaseTitle}
              onChange={(e) => setPhaseTitle(e.target.value)}
              placeholder="Phase title"
              className="sm:col-span-2 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
            />
          </div>
          <input
            type="text"
            value={phaseObjective}
            onChange={(e) => setPhaseObjective(e.target.value)}
            placeholder="Core objective for this phase"
            className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddPhase(false)}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-1.5 text-xs font-medium text-white accent-bg rounded-lg"
            >
              Create Phase
            </button>
          </div>
        </form>
      )}

      {/* Timeline Phases with Collapsible Checklists */}
      {profile.roadmapPhases.length === 0 ? (
        <div className="p-10 text-center rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827]">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No roadmap phases yet. Generate a custom Role &amp; Skills roadmap or click Add Phase above.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {profile.roadmapPhases.map((phase, index) => {
            const done = phase.milestones.filter((m) => m.completed).length;
            const total = phase.milestones.length;
            const pct = total === 0 ? 0 : Math.round((done / total) * 100);
            const linkedTasks = profile.tasks.filter((t) => t.phaseIndex === index);
            const isCollapsed = collapsedIds.has(phase.id);

            const visibleMilestones = phase.milestones.filter((m) => {
              if (importanceFilter === 'all') return true;
              return (m.importance || 'recommended') === importanceFilter;
            });

            return (
              <section
                key={phase.id}
                className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden"
              >
                <div className="p-5 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-start justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => toggleCollapse(phase.id)}
                      className="flex items-start gap-2.5 text-left flex-1 min-w-0"
                    >
                      <span className="mt-1 text-slate-400 shrink-0">
                        {isCollapsed ? (
                          <ChevronRight className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs font-mono-num text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
                          <span>0{index + 1}.</span>
                          <span>{phase.timeframe}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            {done}/{total} milestones ({pct}%)
                          </span>
                        </div>
                        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                          {phase.title}
                        </h2>
                        {phase.objective && (
                          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-3xl">
                            {phase.objective}
                          </p>
                        )}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => deletePhase(phase.id)}
                      aria-label={`Delete ${phase.title}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 dark:hover:text-red-400 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="mt-4 h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full accent-bg rounded-full transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-slate-800">
                    <div className="lg:col-span-7 p-5 space-y-3">
                      <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        Milestone Checklist
                      </h3>

                      {visibleMilestones.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                          No milestones match the selected priority filter in this phase.
                        </p>
                      ) : (
                        <ul className="space-y-3">
                          {visibleMilestones.map((ms) => {
                            const imp: TopicImportance = ms.importance || 'recommended';
                            return (
                              <li
                                key={ms.id}
                                className="flex items-start justify-between gap-3 group"
                              >
                                <div className="flex items-start gap-2.5 flex-1 min-w-0">
                                  <button
                                    type="button"
                                    onClick={() => toggleMilestone(phase.id, ms.id)}
                                    className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                      ms.completed
                                        ? 'accent-bg border-transparent text-white'
                                        : 'border-slate-300 dark:border-slate-600 hover:border-slate-400'
                                    }`}
                                  >
                                    {ms.completed && <Check className="w-3 h-3" />}
                                  </button>
                                  <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                                      <span
                                        className={`text-sm leading-snug ${
                                          ms.completed
                                            ? 'line-through text-slate-400 dark:text-slate-500'
                                            : 'text-slate-800 dark:text-slate-200'
                                        }`}
                                      >
                                        {ms.title}
                                      </span>
                                      <span
                                        className={`text-[11px] font-medium ${
                                          imp === 'must-know'
                                            ? 'text-amber-700 dark:text-amber-300 font-semibold'
                                            : imp === 'recommended'
                                              ? 'text-emerald-700 dark:text-emerald-400'
                                              : 'text-slate-400 dark:text-slate-500'
                                        }`}
                                      >
                                        {imp === 'must-know' ? '★ Must-Know' : IMPORTANCE_LABEL[imp]}
                                      </span>
                                    </div>
                                    {ms.whyImportant && (
                                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                                        {ms.whyImportant}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-1.5 shrink-0">
                                  {ms.estimatedTime && (
                                    <span className="text-xs font-mono-num text-slate-400">
                                      {ms.estimatedTime}
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => cycleMilestoneImportance(phase.id, ms.id)}
                                    title="Cycle priority: Must-Know / Recommended / Optional"
                                    className={`p-1 rounded transition-colors ${
                                      imp === 'must-know'
                                        ? 'text-amber-500'
                                        : 'text-slate-300 dark:text-slate-600 hover:text-amber-500'
                                    }`}
                                  >
                                    <Star
                                      className={`w-3.5 h-3.5 ${imp === 'must-know' ? 'fill-current' : ''}`}
                                    />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => deleteMilestone(phase.id, ms.id)}
                                    aria-label={`Remove milestone ${ms.title}`}
                                    className="p-1 text-slate-400 opacity-0 group-hover:opacity-100 focus:opacity-100 hover:text-red-600 transition-opacity"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </li>
                            );
                          })}
                        </ul>
                      )}

                      <form
                        onSubmit={(e) => addMilestone(phase.id, e)}
                        className="pt-2 flex flex-wrap sm:flex-nowrap items-center gap-2"
                      >
                        <input
                          type="text"
                          value={newMilestoneText[phase.id] || ''}
                          onChange={(e) =>
                            setNewMilestoneText((prev) => ({ ...prev, [phase.id]: e.target.value }))
                          }
                          placeholder="Add milestone checkpoint..."
                          className="flex-1 min-w-0 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                        />
                        <select
                          value={newMilestoneImportance[phase.id] || 'recommended'}
                          onChange={(e) =>
                            setNewMilestoneImportance((prev) => ({
                              ...prev,
                              [phase.id]: e.target.value as TopicImportance,
                            }))
                          }
                          className="px-2 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                        >
                          <option value="must-know">★ Must-Know</option>
                          <option value="recommended">Recommended</option>
                          <option value="optional">Optional</option>
                        </select>
                        <input
                          type="text"
                          value={newMilestoneTime[phase.id] || ''}
                          onChange={(e) =>
                            setNewMilestoneTime((prev) => ({ ...prev, [phase.id]: e.target.value }))
                          }
                          placeholder="Est. (45m)"
                          className="w-20 px-2.5 py-1.5 text-xs font-mono-num rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                        />
                        <button
                          type="submit"
                          disabled={!(newMilestoneText[phase.id] || '').trim()}
                          className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                        >
                          Add
                        </button>
                      </form>
                    </div>

                    <div className="lg:col-span-5 p-5 bg-slate-50/50 dark:bg-slate-900/30 space-y-3">
                      <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300 font-mono-num">
                        Linked Matrix Tasks ({linkedTasks.length})
                      </h3>
                      {linkedTasks.length === 0 ? (
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Assign tasks to this phase from the Smart Priority Matrix.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {linkedTasks.map((task) => (
                            <li
                              key={task.id}
                              className="flex items-start justify-between gap-2 text-xs"
                            >
                              <span
                                className={
                                  task.completed
                                    ? 'line-through text-slate-400 dark:text-slate-500'
                                    : 'text-slate-700 dark:text-slate-300'
                                }
                              >
                                {task.title}
                              </span>
                              <span className="font-mono-num text-slate-400 shrink-0">
                                {task.effort}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* Custom Role & Skills Roadmap Generator Modal */}
      <CustomRoadmapGeneratorModal
        isOpen={pickerOpen}
        defaultApplyMode="replace-both"
        profile={profile}
        onClose={() => setPickerOpen(false)}
        onGenerated={handleApplyCustomRoadmap}
      />
    </div>
  );
}
