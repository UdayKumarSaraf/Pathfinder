import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Cpu,
  FlaskConical,
  GitBranch,
  Lock,
  Pause,
  Play,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { WorkspaceProfile } from '../types';
import {
  PLAYGROUND_DIRECTORY,
  SecurityChapter,
  SecurityLesson,
  SecurityPlaygroundId,
  TOTAL_SECURITY_LESSONS,
  WELL_KEPT_SECRETS_CHAPTERS,
} from '../data/wellKeptSecretsData';
import { WellKeptSecretsPlayground } from './WellKeptSecretsPlaygrounds';
import { uid } from '../utils/workspaceHelpers';

interface WellKeptSecretsViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  initialChapterId?: string | null;
  onNavigateToMindMap?: () => void;
}

export function WellKeptSecretsView({
  profile,
  onUpdateProfile,
  initialChapterId,
  onNavigateToMindMap,
}: WellKeptSecretsViewProps) {
  const [mode, setMode] = useState<'course' | 'playgrounds'>('course');
  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    initialChapterId || WELL_KEPT_SECRETS_CHAPTERS[0].id
  );
  const [selectedLessonId, setSelectedLessonId] = useState<string>(
    WELL_KEPT_SECRETS_CHAPTERS[0].lessons[0].id
  );
  const [expandedChapters, setExpandedChapters] = useState<Set<string>>(
    () => new Set([initialChapterId || WELL_KEPT_SECRETS_CHAPTERS[0].id])
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [diagramStepIdx, setDiagramStepIdx] = useState(0);
  const [isPlayingDiagram, setIsPlayingDiagram] = useState(false);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [activeStandalonePlayground, setActiveStandalonePlayground] =
    useState<SecurityPlaygroundId>('hash');
  const [mindMapAddedNotice, setMindMapAddedNotice] = useState<string | null>(null);
  const [mobileSection, setMobileSection] = useState<'nav' | 'content'>('content');

  const completedSet = useMemo(
    () => new Set(profile.completedSecretLessonIds || []),
    [profile.completedSecretLessonIds]
  );

  // Sync deep-link from Mind Map or external navigation
  useEffect(() => {
    if (!initialChapterId) return;
    const ch = WELL_KEPT_SECRETS_CHAPTERS.find((c) => c.id === initialChapterId);
    if (ch) {
      setMode('course');
      setSelectedChapterId(ch.id);
      setSelectedLessonId(ch.lessons[0].id);
      setExpandedChapters((prev) => new Set(prev).add(ch.id));
      setDiagramStepIdx(0);
      setSelectedAnswer(null);
      setIsPlayingDiagram(false);
    }
  }, [initialChapterId]);

  const flatLessons = useMemo(
    () =>
      WELL_KEPT_SECRETS_CHAPTERS.flatMap((ch) =>
        ch.lessons.map((lesson) => ({ chapter: ch, lesson }))
      ),
    []
  );

  const currentChapter: SecurityChapter = useMemo(
    () =>
      WELL_KEPT_SECRETS_CHAPTERS.find((c) => c.id === selectedChapterId) ??
      WELL_KEPT_SECRETS_CHAPTERS[0],
    [selectedChapterId]
  );

  const currentLesson: SecurityLesson = useMemo(
    () =>
      currentChapter.lessons.find((l) => l.id === selectedLessonId) ??
      currentChapter.lessons[0],
    [currentChapter, selectedLessonId]
  );

  const currentFlatIndex = useMemo(
    () => flatLessons.findIndex((item) => item.lesson.id === currentLesson.id),
    [flatLessons, currentLesson.id]
  );

  // Auto-advance interactive diagram when Play is active
  useEffect(() => {
    if (!isPlayingDiagram) return;
    const total = currentLesson.visualSteps.length;
    const timer = window.setInterval(() => {
      setDiagramStepIdx((prev) => (prev + 1) % total);
    }, 2600);
    return () => window.clearInterval(timer);
  }, [isPlayingDiagram, currentLesson.id, currentLesson.visualSteps.length]);

  const selectLesson = (chapterId: string, lessonId: string) => {
    setMode('course');
    setSelectedChapterId(chapterId);
    setSelectedLessonId(lessonId);
    setExpandedChapters((prev) => new Set(prev).add(chapterId));
    setDiagramStepIdx(0);
    setIsPlayingDiagram(false);
    setSelectedAnswer(null);
  };

  const toggleLessonComplete = (lessonId: string) => {
    onUpdateProfile((prev) => {
      const existing = new Set(prev.completedSecretLessonIds || []);
      if (existing.has(lessonId)) existing.delete(lessonId);
      else existing.add(lessonId);
      return {
        ...prev,
        completedSecretLessonIds: Array.from(existing),
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const markLessonComplete = (lessonId: string) => {
    if (completedSet.has(lessonId)) return;
    onUpdateProfile((prev) => ({
      ...prev,
      completedSecretLessonIds: Array.from(
        new Set([...(prev.completedSecretLessonIds || []), lessonId])
      ),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleAddChapterToMindMap = () => {
    onUpdateProfile((prev) => {
      const rootNode = prev.mindMapNodes.find((n) => n.parentId === null) ?? prev.mindMapNodes[0];
      const parentId = rootNode?.id ?? null;
      const chapterLabel = `Security Lab: ${currentChapter.title}`;
      const existingBranch = prev.mindMapNodes.find(
        (n) => n.label.toLowerCase() === chapterLabel.toLowerCase()
      );
      if (existingBranch) {
        return prev;
      }

      const branchId = uid('node');
      const baseX = (rootNode?.x ?? 0) + 280;
      const baseY = (rootNode?.y ?? 0) + 220;

      const branchNode = {
        id: branchId,
        label: chapterLabel,
        notes: currentChapter.subtitle,
        parentId,
        x: baseX,
        y: baseY,
        depth: 1,
        importance: 'must-know' as const,
        whyImportant: `Core cryptography & security pillar from Well-Kept Secrets Ch. ${currentChapter.number}.`,
      };

      const lessonNodes = currentChapter.lessons.slice(0, 5).map((lesson, idx) => ({
        id: uid('node'),
        label: lesson.title,
        notes: `${lesson.summary} Defense: ${lesson.defenseTakeaway}`,
        parentId: branchId,
        x: baseX + 260,
        y: baseY + (idx - 2) * 85,
        depth: 2,
        importance: (idx < 2 ? 'must-know' : 'recommended') as 'must-know' | 'recommended',
        whyImportant: lesson.defenseTakeaway,
      }));

      return {
        ...prev,
        mindMapNodes: [...prev.mindMapNodes, branchNode, ...lessonNodes],
        updatedAt: new Date().toISOString(),
      };
    });

    setMindMapAddedNotice(
      `Added "${currentChapter.title}" and its core lessons to your Mind Map.`
    );
    window.setTimeout(() => setMindMapAddedNotice(null), 4000);
  };

  const categories = [
    'All',
    'Foundations',
    'Web & Networks',
    'Identity & Software',
    'Money & Infrastructure',
    'AI & Quantum Future',
  ];

  const filteredChapters = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return WELL_KEPT_SECRETS_CHAPTERS.filter((ch) => {
      if (categoryFilter !== 'All' && ch.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        ch.title.toLowerCase().includes(q) ||
        ch.subtitle.toLowerCase().includes(q) ||
        ch.lessons.some(
          (l) => l.title.toLowerCase().includes(q) || l.summary.toLowerCase().includes(q)
        )
      );
    });
  }, [searchQuery, categoryFilter]);

  const activeStep =
    currentLesson.visualSteps[diagramStepIdx] ?? currentLesson.visualSteps[0];

  const masteryPct = Math.round((completedSet.size / TOTAL_SECURITY_LESSONS) * 100);
  const isCurrentDone = completedSet.has(currentLesson.id);

  const packetStyle = useMemo(() => {
    switch (activeStep.packetState) {
      case 'compromised':
        return {
          stroke: '#ef4444',
          bg: 'bg-red-50 dark:bg-red-950/50 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200',
          label: 'Exposed / Compromised',
        };
      case 'encrypted':
        return {
          stroke: '#4f46e5',
          bg: 'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-300 dark:border-indigo-800 text-indigo-800 dark:text-indigo-200',
          label: 'Cryptographically Protected',
        };
      case 'verified':
        return {
          stroke: '#10b981',
          bg: 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200',
          label: 'Verified Defense Invariant',
        };
      case 'quantum':
        return {
          stroke: '#8b5cf6',
          bg: 'bg-violet-50 dark:bg-violet-950/50 border-violet-300 dark:border-violet-800 text-violet-800 dark:text-violet-200',
          label: 'Quantum / Post-Quantum Layer',
        };
      default:
        return {
          stroke: '#f59e0b',
          bg: 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-200',
          label: 'Unprotected Baseline',
        };
    }
  }, [activeStep.packetState]);

  return (
    <div className="space-y-5 cq-panel">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display fluid-h1 font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2 break-words">
              <Shield className="w-5 h-5 accent-text shrink-0" />
              Well-Kept Secrets · Visual Security Lab
            </h1>
            <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
              14 Chapters · {TOTAL_SECURITY_LESSONS} Interactive Lessons · 7 Live Playgrounds
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            How encryption, HTTPS, Wi-Fi, passkeys, banking rails, AI prompt-injection defenses, and
            post-quantum cryptography actually work — taught visually with animated diagrams and
            hands-on crypto sandboxes.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMode('course')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                mode === 'course'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              14-Chapter Curriculum
            </button>
            <button
              type="button"
              onClick={() => setMode('playgrounds')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md ${
                mode === 'playgrounds'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <FlaskConical className="w-3.5 h-3.5" />
              All 7 Live Playgrounds
            </button>
          </div>

          <div className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center gap-2.5">
            <div className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
              Mastery
            </div>
            <div className="w-20 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div className="h-full accent-bg" style={{ width: `${masteryPct}%` }} />
            </div>
            <span className="text-xs font-mono-num font-semibold text-slate-900 dark:text-slate-100">
              {completedSet.size}/{TOTAL_SECURITY_LESSONS}
            </span>
          </div>
        </div>
      </div>

      {mindMapAddedNotice && (
        <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-900 dark:text-emerald-200">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {mindMapAddedNotice}
          </span>
          {onNavigateToMindMap && (
            <button
              type="button"
              onClick={onNavigateToMindMap}
              className="font-semibold underline hover:no-underline"
            >
              Open Mind Map →
            </button>
          )}
        </div>
      )}

      {mode === 'playgrounds' ? (
        <div className="space-y-4">
          <div className="lg:hidden grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMobileSection('nav')}
              className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mobileSection === 'nav'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              7 Playgrounds
            </button>
            <button
              type="button"
              onClick={() => setMobileSection('content')}
              className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mobileSection === 'content'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Active Sandbox
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className={`lg:col-span-4 min-w-0 space-y-2 ${mobileSection === 'nav' ? 'block' : 'hidden lg:block'}`}>
              {PLAYGROUND_DIRECTORY.map((pg) => (
                <button
                  key={pg.id}
                  type="button"
                  onClick={() => {
                    setActiveStandalonePlayground(pg.id);
                    setMobileSection('content');
                  }}
                  className={`w-full p-3.5 rounded-xl border text-left transition-colors ${
                    activeStandalonePlayground === pg.id
                      ? 'border-indigo-500 bg-indigo-50/60 dark:bg-indigo-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-slate-900/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {pg.title}
                    </span>
                    <span className="text-[10px] font-mono-num text-slate-500 dark:text-slate-400 shrink-0">
                      {pg.chapterRef}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-1">
                    {pg.subtitle}
                  </p>
                </button>
              ))}
            </div>
            <div className={`lg:col-span-8 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 ${mobileSection === 'content' ? 'block' : 'hidden lg:block'}`}>
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  {PLAYGROUND_DIRECTORY.find((p) => p.id === activeStandalonePlayground)?.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {PLAYGROUND_DIRECTORY.find((p) => p.id === activeStandalonePlayground)?.subtitle}
                </p>
              </div>
              <WellKeptSecretsPlayground playgroundId={activeStandalonePlayground} />
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="lg:hidden grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setMobileSection('nav')}
              className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mobileSection === 'nav'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              14 Chapters
            </button>
            <button
              type="button"
              onClick={() => setMobileSection('content')}
              className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                mobileSection === 'content'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Lesson & Lab
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Rail: 14-Chapter / 80-Lesson Navigator */}
          <aside className={`lg:col-span-4 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3 lg:sticky lg:top-20 lg:max-h-[calc(100dvh-10rem)] flex-col ${mobileSection === 'nav' ? 'flex' : 'hidden lg:flex'}`}>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search 14 chapters & 80 lessons..."
                className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="flex flex-wrap gap-1">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors ${
                    categoryFilter === cat
                      ? 'accent-bg text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto space-y-2 pr-1">
              {filteredChapters.map((ch) => {
                const isOpen = expandedChapters.has(ch.id) || searchQuery.trim().length > 0;
                const chDoneCount = ch.lessons.filter((l) => completedSet.has(l.id)).length;
                return (
                  <div
                    key={ch.id}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedChapters((prev) => {
                          const next = new Set(prev);
                          if (next.has(ch.id)) next.delete(ch.id);
                          else next.add(ch.id);
                          return next;
                        })
                      }
                      className={`w-full px-3 py-2.5 flex items-center justify-between gap-2 text-left transition-colors ${
                        ch.id === currentChapter.id
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                          : 'bg-slate-50/60 dark:bg-slate-900/40 hover:bg-slate-100/80 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="text-[10px] font-mono-num font-semibold text-indigo-600 dark:text-indigo-400">
                          CH {String(ch.number).padStart(2, '0')} · {ch.category}
                        </div>
                        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {ch.title}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-[10px] font-mono-num text-slate-500 dark:text-slate-400">
                          {chDoneCount}/{ch.lessons.length}
                        </span>
                        {isOpen ? (
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
                        )}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800/80 bg-white dark:bg-[#111827]">
                        {ch.lessons.map((lesson) => {
                          const active = lesson.id === currentLesson.id;
                          const done = completedSet.has(lesson.id);
                          return (
                            <button
                              key={lesson.id}
                              type="button"
                              onClick={() => {
                                selectLesson(ch.id, lesson.id);
                                setMobileSection('content');
                              }}
                              className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition-colors ${
                                active
                                  ? 'bg-indigo-600/10 dark:bg-indigo-500/20 text-indigo-900 dark:text-indigo-200 font-semibold'
                                  : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-900/50'
                              }`}
                            >
                              <span className="truncate">
                                <span className="font-mono-num text-[10px] text-slate-400 mr-1.5">
                                  {String(lesson.number).padStart(2, '0')}
                                </span>
                                {lesson.title}
                              </span>
                              {done && (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Main Interactive Lesson Canvas */}
          <main className={`lg:col-span-8 space-y-5 min-w-0 ${mobileSection === 'content' ? 'block' : 'hidden lg:block'}`}>
            {/* Lesson Hero Card */}
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="text-xs font-mono-num text-indigo-600 dark:text-indigo-400 font-semibold">
                  Chapter {String(currentChapter.number).padStart(2, '0')} · {currentChapter.title}{' '}
                  · Lesson {currentLesson.number} of {TOTAL_SECURITY_LESSONS}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAddChapterToMindMap}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <GitBranch className="w-3.5 h-3.5 accent-text" />
                    Add Chapter to Mind Map
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleLessonComplete(currentLesson.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                      isCurrentDone
                        ? 'bg-emerald-600 text-white'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {isCurrentDone ? 'Mastered' : 'Mark Mastered'}
                  </button>
                </div>
              </div>

              <div className="min-w-0">
                <h2 className="font-display fluid-h2 font-bold text-slate-900 dark:text-slate-100 break-words">
                  {currentLesson.title}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                  {currentLesson.summary}
                </p>
              </div>

              {/* Animated Step-Through Visual Diagram Player */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/70 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Interactive Visual Walkthrough
                    </div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {activeStep.stageTitle}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingDiagram(false);
                        setDiagramStepIdx((prev) =>
                          prev === 0 ? currentLesson.visualSteps.length - 1 : prev - 1
                        );
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                      title="Previous step"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsPlayingDiagram((p) => !p)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg accent-bg text-white text-xs font-semibold"
                    >
                      {isPlayingDiagram ? (
                        <>
                          <Pause className="w-3.5 h-3.5" />
                          Pause
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5" />
                          Animate
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsPlayingDiagram(false);
                        setDiagramStepIdx(
                          (prev) => (prev + 1) % currentLesson.visualSteps.length
                        );
                      }}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200"
                      title="Next step"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Visual Flow Stage */}
                <div className="grid grid-cols-1 md:grid-cols-11 gap-3 items-center">
                  <div className="md:col-span-3 p-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Origin
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {activeStep.leftActor}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {activeStep.leftDetail}
                    </div>
                  </div>

                  <div className="md:col-span-5 flex flex-col items-center gap-2 py-2">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {activeStep.middleLabel}
                    </div>
                    <svg
                      viewBox="0 0 280 34"
                      className="w-full max-w-[280px] h-8 overflow-visible"
                      aria-hidden="true"
                    >
                      <line
                        x1="8"
                        y1="17"
                        x2="262"
                        y2="17"
                        stroke={packetStyle.stroke}
                        strokeWidth="2.5"
                        strokeDasharray={activeStep.packetState === 'compromised' ? '5 5' : 'none'}
                      />
                      <polygon
                        points="262,11 274,17 262,23"
                        fill={packetStyle.stroke}
                      />
                      <circle cx="140" cy="17" r="6" fill={packetStyle.stroke}>
                        <animate
                          attributeName="cx"
                          values="22;252;22"
                          dur="2.8s"
                          repeatCount="indefinite"
                        />
                      </circle>
                    </svg>
                    <div
                      className={`px-3 py-1.5 rounded-lg border text-xs font-mono font-medium text-center max-w-full break-words ${packetStyle.bg}`}
                    >
                      {activeStep.packetLabel}
                    </div>
                    <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {packetStyle.label}
                    </div>
                  </div>

                  <div className="md:col-span-3 p-3.5 rounded-xl bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 space-y-1">
                    <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Target / Verifier
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {activeStep.rightActor}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {activeStep.rightDetail}
                    </div>
                  </div>
                </div>

                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed bg-white dark:bg-[#111827] p-3.5 rounded-lg border border-slate-200 dark:border-slate-800">
                  {activeStep.caption}
                </p>

                <div className="flex flex-wrap items-center gap-1.5">
                  {currentLesson.visualSteps.map((step, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setIsPlayingDiagram(false);
                        setDiagramStepIdx(idx);
                      }}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                        diagramStepIdx === idx
                          ? 'accent-bg text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Step {idx + 1}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Core Mechanism / Attack / Defense Breakdown */}
            <div className="auto-grid-sm">
              <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                  How It Works
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {currentLesson.coreMechanism}
                </p>
              </section>

              <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-red-600 dark:text-red-400" />
                  How It Breaks
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {currentLesson.attackVector}
                </p>
              </section>

              <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  Production Defense
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {currentLesson.defenseTakeaway}
                </p>
              </section>
            </div>

            {/* Embedded Live Interactive Playground */}
            {currentLesson.playgroundId && (
              <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <FlaskConical className="w-4 h-4 accent-text" />
                      Hands-On Interactive Sandbox:{' '}
                      {
                        PLAYGROUND_DIRECTORY.find((p) => p.id === currentLesson.playgroundId)
                          ?.title
                      }
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Experiment live to build intuition — all math and Web Crypto digests run
                      directly in your browser.
                    </p>
                  </div>
                </div>
                <WellKeptSecretsPlayground playgroundId={currentLesson.playgroundId} />
              </section>
            )}

            {/* Real-World Case Question */}
            <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 accent-text" />
                  Real-World Case Check
                </h3>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  Answer correctly to mark lesson mastered
                </span>
              </div>

              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {currentLesson.caseQuestion.prompt}
              </p>

              <div className="space-y-2">
                {currentLesson.caseQuestion.options.map((opt, idx) => {
                  const chosen = selectedAnswer === idx;
                  const isCorrect = idx === currentLesson.caseQuestion.correctIndex;
                  const showResult = selectedAnswer !== null;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setSelectedAnswer(idx);
                        if (idx === currentLesson.caseQuestion.correctIndex) {
                          markLessonComplete(currentLesson.id);
                        }
                      }}
                      className={`w-full p-3 rounded-xl border text-left text-xs sm:text-sm transition-colors ${
                        showResult && isCorrect
                          ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-200 font-medium'
                          : showResult && chosen && !isCorrect
                          ? 'border-red-400 bg-red-50/70 dark:bg-red-950/30 text-red-950 dark:text-red-200'
                          : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/60 text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      <span className="font-mono-num font-semibold mr-2">
                        {String.fromCharCode(65 + idx)}.
                      </span>
                      {opt}
                    </button>
                  );
                })}
              </div>

              {selectedAnswer !== null && (
                <div
                  className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                    selectedAnswer === currentLesson.caseQuestion.correctIndex
                      ? 'border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/20 text-emerald-900 dark:text-emerald-200'
                      : 'border-amber-200 dark:border-amber-900/60 bg-amber-50/60 dark:bg-amber-950/20 text-amber-900 dark:text-amber-200'
                  }`}
                >
                  <strong>
                    {selectedAnswer === currentLesson.caseQuestion.correctIndex
                      ? 'Correct! '
                      : 'Not quite — '}
                  </strong>
                  {currentLesson.caseQuestion.explanation}
                </div>
              )}
            </section>

            {/* Bottom Prev / Next Lesson Bar */}
            <div className="flex items-center justify-between gap-3 pt-1">
              <button
                type="button"
                disabled={currentFlatIndex <= 0}
                onClick={() => {
                  const prev = flatLessons[currentFlatIndex - 1];
                  if (prev) selectLesson(prev.chapter.id, prev.lesson.id);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111827] text-xs font-medium text-slate-700 dark:text-slate-200 disabled:opacity-40"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Previous Lesson
              </button>

              <span className="text-xs font-mono-num text-slate-500 dark:text-slate-400">
                <Lock className="w-3 h-3 inline mr-1" />
                Lesson {currentLesson.number} / {TOTAL_SECURITY_LESSONS}
              </span>

              <button
                type="button"
                disabled={currentFlatIndex >= flatLessons.length - 1}
                onClick={() => {
                  const next = flatLessons[currentFlatIndex + 1];
                  if (next) selectLesson(next.chapter.id, next.lesson.id);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl accent-bg text-white text-xs font-semibold disabled:opacity-40"
              >
                Next Lesson
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </main>
          </div>
        </div>
      )}
    </div>
  );
}
