import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Star,
  ExternalLink,
  Sparkles,
  Loader2,
  AlertCircle,
  Check,
  Copy,
  BookOpen,
  Code2,
  AlertTriangle,
  HelpCircle,
  ChevronDown,
  ChevronUp,
  Plus,
  Rocket,
  CheckSquare,
  ListChecks,
  GraduationCap,
  Shield,
  ArrowRight,
  FileText,
} from 'lucide-react';
import { MindMapNode, MindMapNodeDetail, TopicImportance, WorkspaceProfile } from '../types';
import { generateMindMapNodeDetailWithAI } from '../services/aiClient';
import { toSafeExternalUrl, uid } from '../utils/workspaceHelpers';
import { CURATED_COURSES } from '../data/coursesCatalog';
import {
  findConnectedCourseMatches,
  findMatchingSecurityLabTopic,
} from '../utils/mindMapHelpers';

interface MindMapNodeDetailPageProps {
  profile: WorkspaceProfile;
  nodeId: string;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onBackToMap: () => void;
  onSelectNode: (id: string) => void;
  onBuildProjectForTopic?: (topicTitle: string, topicNotes: string) => void;
  onOpenCourseLesson?: (courseId: string, lessonId?: string) => void;
  onCreateCourseForTopic?: (topicTitle: string, goalNote?: string) => void;
  onOpenSecurityLab?: (chapterId?: string) => void;
}

export function MindMapNodeDetailPage({
  profile,
  nodeId,
  onUpdateProfile,
  onBackToMap,
  onSelectNode,
  onBuildProjectForTopic,
  onOpenCourseLesson,
  onCreateCourseForTopic,
  onOpenSecurityLab,
}: MindMapNodeDetailPageProps) {
  const nodes = profile.mindMapNodes;
  const nodeMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);
  const node = nodeMap.get(nodeId) ?? nodes[0] ?? null;

  const [loadingDetail, setLoadingDetail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [revealedQuestions, setRevealedQuestions] = useState<Set<number>>(new Set());
  const [newCheckItem, setNewCheckItem] = useState('');

  const ancestorPath = useMemo(() => {
    if (!node) return [] as MindMapNode[];
    const path: MindMapNode[] = [];
    let cursor: MindMapNode | undefined = node;
    while (cursor) {
      path.unshift(cursor);
      cursor = cursor.parentId ? nodeMap.get(cursor.parentId) : undefined;
    }
    return path;
  }, [node, nodeMap]);

  const childNodes = useMemo(
    () => (node ? nodes.filter((n) => n.parentId === node.id) : []),
    [nodes, node]
  );

  const siblingNodes = useMemo(
    () =>
      node && node.parentId
        ? nodes.filter((n) => n.parentId === node.parentId && n.id !== node.id)
        : [],
    [nodes, node]
  );

  const allCourses = useMemo(
    () => [...(profile.customCourses || []), ...CURATED_COURSES],
    [profile.customCourses]
  );

  const connectedCourses = useMemo(() => {
    if (!node) return [];
    return findConnectedCourseMatches(
      node,
      ancestorPath.map((a) => a.label),
      allCourses,
      3
    );
  }, [node, ancestorPath, allCourses]);

  const securityLabMatch = useMemo(
    () => (node ? findMatchingSecurityLabTopic(node.label, node.notes) : null),
    [node]
  );

  const activeSources = useMemo(
    () =>
      (profile.mindMapSources || [])
        .filter((s) => s.enabled && s.content.trim().length > 0)
        .map((s) => ({ title: s.title, kind: s.kind, content: s.content })),
    [profile.mindMapSources]
  );

  if (!node) {
    return (
      <div className="p-8 text-center bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl space-y-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">Topic node not found.</p>
        <button
          type="button"
          onClick={onBackToMap}
          className="px-4 py-2 text-xs font-medium text-white accent-bg rounded-lg"
        >
          Back to Mind Map
        </button>
      </div>
    );
  }

  const updateNode = (patch: Partial<MindMapNode>) => {
    onUpdateProfile((prev) => ({
      ...prev,
      mindMapNodes: prev.mindMapNodes.map((n) => (n.id === node.id ? { ...n, ...patch } : n)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleGenerateDetail = async () => {
    setError(null);
    setLoadingDetail(true);
    try {
      const topCourse = connectedCourses[0];
      const res = await generateMindMapNodeDetailWithAI({
        nodeLabel: node.label,
        nodeNotes: node.notes,
        whyImportant: node.whyImportant,
        importance: node.importance,
        ancestorPath: ancestorPath.map((a) => a.label),
        sourceUrl: node.sourceUrl,
        profile,
        sources: activeSources,
        connectedCourseHint: topCourse
          ? `${topCourse.course.title} → ${topCourse.module.title} → ${topCourse.lesson.title}`
          : undefined,
      });

      const detail: MindMapNodeDetail = {
        overview: res.overview,
        courseBridgeExcerpt: res.courseBridgeExcerpt || '',
        sourceCitations: res.sourceCitations || [],
        keyConcepts: res.keyConcepts || [],
        prerequisites: res.prerequisites || [],
        pitfalls: res.pitfalls || [],
        codeOrExample: res.codeOrExample || '',
        interviewQuestions: res.interviewQuestions || [],
        resources: res.resources || [],
        practiceChecklist: (res.practiceChecklist || []).map((text) => ({
          id: uid('chk'),
          text,
          done: false,
        })),
        generatedAt: new Date().toISOString(),
      };

      updateNode({ detail });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate deep-dive study guide.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const toggleChecklistItem = (itemId: string) => {
    if (!node.detail) return;
    const nextList = node.detail.practiceChecklist.map((c) =>
      c.id === itemId ? { ...c, done: !c.done } : c
    );
    updateNode({ detail: { ...node.detail, practiceChecklist: nextList } });
  };

  const handleAddChecklistItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCheckItem.trim()) return;
    const existing: MindMapNodeDetail = node.detail || {
      overview: node.notes || '',
      keyConcepts: [],
      prerequisites: [],
      pitfalls: [],
      codeOrExample: '',
      interviewQuestions: [],
      resources: [],
      practiceChecklist: [],
    };
    updateNode({
      detail: {
        ...existing,
        practiceChecklist: [
          ...existing.practiceChecklist,
          { id: uid('chk'), text: newCheckItem.trim(), done: false },
        ],
      },
    });
    setNewCheckItem('');
  };

  const copyCode = async () => {
    if (!node.detail?.codeOrExample) return;
    try {
      await navigator.clipboard.writeText(node.detail.codeOrExample);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore
    }
  };

  const importance: TopicImportance = node.importance || 'recommended';
  const checklist = node.detail?.practiceChecklist || [];
  const completedChecks = checklist.filter((c) => c.done).length;

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Top Navigation & Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1.5 min-w-0">
          <button
            type="button"
            onClick={onBackToMap}
            className="inline-flex items-center gap-1.5 text-xs font-medium accent-text hover:underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Interactive Mind Map
          </button>

          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            {ancestorPath.map((item, idx) => (
              <React.Fragment key={item.id}>
                {idx > 0 && <span aria-hidden="true">/</span>}
                <button
                  type="button"
                  onClick={() => onSelectNode(item.id)}
                  className={
                    item.id === node.id
                      ? 'font-medium text-slate-900 dark:text-slate-100'
                      : 'hover:text-slate-900 dark:hover:text-slate-100'
                  }
                >
                  {item.label}
                </button>
              </React.Fragment>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onBuildProjectForTopic && (
            <button
              type="button"
              onClick={() => onBuildProjectForTopic(node.label, node.detail?.overview || node.notes)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Rocket className="w-3.5 h-3.5 accent-text" />
              Build Project for Topic
            </button>
          )}
          <button
            type="button"
            disabled={loadingDetail}
            onClick={handleGenerateDetail}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg transition-colors disabled:opacity-60 whitespace-nowrap"
          >
            {loadingDetail ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Generating Study Guide…
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                {node.detail ? 'Refresh Deep-Dive Guide' : 'Generate Full Deep-Dive Guide'}
              </>
            )}
          </button>
        </div>
      </div>

      {/* Hero Title + Priority & Rationale */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs font-medium">
            {importance === 'must-know' ? (
              <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-semibold">
                <Star className="w-3.5 h-3.5 fill-current" />
                Must-Know Core Foundation
              </span>
            ) : importance === 'recommended' ? (
              <span className="text-emerald-700 dark:text-emerald-300">Recommended Skill</span>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">Optional Deep Dive</span>
            )}
            <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">·</span>
            <span className="text-slate-500 dark:text-slate-400 font-mono-num">
              Depth {node.depth}
            </span>
          </div>

          {node.parentId !== null && (
            <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
              {(['must-know', 'recommended', 'optional'] as TopicImportance[]).map((tier) => (
                <button
                  key={tier}
                  type="button"
                  onClick={() => updateNode({ importance: tier })}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap ${
                    importance === tier
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {tier === 'must-know' ? '★ Must-Know' : tier === 'recommended' ? 'Recommended' : 'Optional'}
                </button>
              ))}
            </div>
          )}
        </div>

        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 dark:text-slate-100 text-balance">
          {node.label}
        </h1>

        {node.whyImportant && (
          <p className="text-sm text-amber-900 dark:text-amber-200 bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/50 rounded-lg px-4 py-3 leading-relaxed">
            <span className="font-semibold">Why it matters: </span>
            {node.whyImportant}
          </p>
        )}

        {error && (
          <div className="flex items-start gap-2 p-3 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 text-xs text-red-700 dark:text-red-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
      </section>

      {/* Connected Course Continuation & Interactive Lab Rerouting */}
      {(connectedCourses.length > 0 || securityLabMatch || onCreateCourseForTopic) && (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <GraduationCap className="w-4 h-4 accent-text" />
              Connected Course Material &amp; Continuation
            </h2>
            {onCreateCourseForTopic && (
              <button
                type="button"
                onClick={() =>
                  onCreateCourseForTopic(
                    node.label,
                    node.detail?.overview || node.whyImportant || node.notes
                  )
                }
                className="text-xs font-medium accent-text hover:underline"
              >
                + Build Dedicated Course for &ldquo;{node.label}&rdquo;
              </button>
            )}
          </div>

          {node.detail?.courseBridgeExcerpt && (
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Course Study Excerpt:{' '}
              </span>
              {node.detail.courseBridgeExcerpt}
            </div>
          )}

          {connectedCourses.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {connectedCourses.map((match) => (
                <div
                  key={`${match.course.id}-${match.lesson.id}`}
                  className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                      {match.course.title} · {match.module.title}
                    </div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {match.lesson.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-3 leading-relaxed">
                      {match.previewExcerpt}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {match.matchReason} · {match.lesson.duration}
                    </span>
                    {onOpenCourseLesson && (
                      <button
                        type="button"
                        onClick={() => onOpenCourseLesson(match.course.id, match.lesson.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white accent-bg rounded-lg whitespace-nowrap"
                      >
                        Continue Lesson
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-slate-600 dark:text-slate-400">
              No existing course lesson matches &ldquo;{node.label}&rdquo; directly yet — use the
              button above to generate a dedicated multi-module course in Courses Hub.
            </p>
          )}

          {securityLabMatch && onOpenSecurityLab && (
            <div className="p-4 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <Shield className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Well-Kept Secrets Visual Lab: {securityLabMatch.chapterTitle}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                    {securityLabMatch.reason}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenSecurityLab(securityLabMatch.chapterId)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white whitespace-nowrap"
              >
                Open Visual Security Lab
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>
      )}

      {/* Empty prompt if detailed guide not yet generated */}
      {!node.detail ? (
        <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-4">
          <BookOpen className="w-8 h-8 accent-text mx-auto" />
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Generate Complete Embedded Study Material
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Generate a full deep-dive technical overview, key mechanics, code examples,
              production pitfalls, interview Q&amp;A flashcards, curated resources, and a hands-on
              mastery checklist permanently saved to this mind map node.
            </p>
          </div>
          <button
            type="button"
            disabled={loadingDetail}
            onClick={handleGenerateDetail}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white accent-bg rounded-xl disabled:opacity-60"
          >
            {loadingDetail ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Building Detailed Guide…
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Generate Deep-Dive Study Guide (Free)
              </>
            )}
          </button>
        </section>
      ) : (
        <div className="space-y-6">
          {/* 1. Overview */}
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <BookOpen className="w-4 h-4 accent-text" />
              01. Detailed Technical Overview
            </h2>
            <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {node.detail.overview}
            </p>
            {node.detail.sourceCitations && node.detail.sourceCitations.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5" />
                  Grounded From Workspace Sources
                </div>
                <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                  {node.detail.sourceCitations.map((cite, idx) => (
                    <li key={idx}>• {cite}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* 2. Key Concepts */}
          {node.detail.keyConcepts.length > 0 && (
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                02. Core Mechanics &amp; Must-Know Sub-Concepts
              </h2>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {node.detail.keyConcepts.map((kc, idx) => (
                  <div key={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {idx + 1}. {kc.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                      {kc.explanation}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* 3. Prerequisites & Pitfalls */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <ListChecks className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                Prerequisites
              </h2>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                {node.detail.prerequisites.map((p, idx) => (
                  <li key={idx} className="leading-relaxed">
                    • {p}
                  </li>
                ))}
              </ul>
            </section>

            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                Common Production Pitfalls
              </h2>
              <ul className="space-y-2 text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                {node.detail.pitfalls.map((p, idx) => (
                  <li key={idx} className="leading-relaxed">
                    • {p}
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* 4. Code / Architecture Example */}
          {node.detail.codeOrExample && (
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Code2 className="w-4 h-4 accent-text" />
                  03. Practical Code / Architecture Pattern
                </h2>
                <button
                  type="button"
                  onClick={copyCode}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {copiedCode ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="p-4 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto leading-relaxed">
                <code>{node.detail.codeOrExample}</code>
              </pre>
            </section>
          )}

          {/* 5. Interactive Mastery Checklist */}
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <CheckSquare className="w-4 h-4 accent-text" />
                04. Hands-On Mastery Checklist
              </h2>
              <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                {completedChecks}/{checklist.length} verified
              </span>
            </div>

            <div className="space-y-2">
              {checklist.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => toggleChecklistItem(item.id)}
                  className="w-full flex items-start gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60 text-left transition-colors"
                >
                  <span
                    className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                      item.done
                        ? 'accent-bg border-transparent text-white'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {item.done && <Check className="w-3 h-3" />}
                  </span>
                  <span
                    className={`text-xs sm:text-sm leading-relaxed ${
                      item.done
                        ? 'line-through text-slate-500 dark:text-slate-400'
                        : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {item.text}
                  </span>
                </button>
              ))}
            </div>

            <form onSubmit={handleAddChecklistItem} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={newCheckItem}
                onChange={(e) => setNewCheckItem(e.target.value)}
                placeholder="Add your own hands-on verification step..."
                className="flex-1 min-w-0 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
              />
              <button
                type="submit"
                disabled={!newCheckItem.trim()}
                className="inline-flex items-center gap-1 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </form>
          </section>

          {/* 6. Interactive Interview Q&A Flashcards */}
          {node.detail.interviewQuestions.length > 0 && (
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <HelpCircle className="w-4 h-4 accent-text" />
                05. Interview Questions &amp; Senior Answers
              </h2>
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {node.detail.interviewQuestions.map((qa, idx) => {
                  const open = revealedQuestions.has(idx);
                  return (
                    <div key={idx} className="py-3.5 first:pt-0 last:pb-0">
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedQuestions((prev) => {
                            const next = new Set(prev);
                            if (next.has(idx)) next.delete(idx);
                            else next.add(idx);
                            return next;
                          })
                        }
                        className="w-full flex items-center justify-between gap-3 text-left"
                      >
                        <span className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          Q{idx + 1}. {qa.question}
                        </span>
                        {open ? (
                          <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                        )}
                      </button>
                      {open && (
                        <p className="mt-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 p-3.5 rounded-lg leading-relaxed">
                          {qa.strongAnswer}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* 7. Resources */}
          {node.detail.resources.length > 0 && (
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                06. Curated Free Documentation &amp; Guides
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {node.detail.resources.map((res, idx) => {
                  const safeUrl = toSafeExternalUrl(res.url);
                  if (!safeUrl) {
                    return (
                      <div
                        key={idx}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {res.title}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {res.type}
                          </div>
                        </div>
                      </div>
                    );
                  }
                  return (
                    <a
                      key={idx}
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 flex items-center justify-between gap-2 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {res.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {res.type} · {safeUrl}
                        </div>
                      </div>
                      <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </a>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Personal Study Notes */}
      <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
          Your Personal Notes on &ldquo;{node.label}&rdquo;
        </h2>
        <textarea
          rows={4}
          value={node.notes}
          onChange={(e) => updateNode({ notes: e.target.value })}
          placeholder="Add personal summaries, links, commands, or project ideas for this node..."
          className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring leading-relaxed"
        />
      </section>

      {/* Connected Child & Sibling Topics */}
      {(childNodes.length > 0 || siblingNodes.length > 0) && (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {childNodes.length > 0 && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Sub-Topics Under This Branch ({childNodes.length})
              </h3>
              <div className="space-y-2">
                {childNodes.map((child) => (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => onSelectNode(child.id)}
                    className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-left flex items-center justify-between gap-2 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <span className="truncate">{child.label}</span>
                    {child.importance === 'must-know' && (
                      <Star className="w-3 h-3 text-amber-500 fill-current shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          {siblingNodes.length > 0 && (
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
              <h3 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                Related Sibling Topics ({siblingNodes.length})
              </h3>
              <div className="space-y-2">
                {siblingNodes.map((sib) => (
                  <button
                    key={sib.id}
                    type="button"
                    onClick={() => onSelectNode(sib.id)}
                    className="w-full p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-left flex items-center justify-between gap-2 text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <span className="truncate">{sib.label}</span>
                    {sib.importance === 'must-know' && (
                      <Star className="w-3 h-3 text-amber-500 fill-current shrink-0" />
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
