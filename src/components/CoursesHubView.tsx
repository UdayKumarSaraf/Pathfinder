import React, { useEffect, useMemo, useState } from 'react';
import {
  GraduationCap,
  BookOpen,
  CheckCircle2,
  Circle,
  Sparkles,
  Code2,
  Wrench,
  Copy,
  Check,
  ArrowLeft,
  ArrowRight,
  GitBranch,
  Loader2,
  Plus,
  Trash2,
  FolderGit2,
  Network,
  Map,
  Compass,
  ArrowUp,
  ArrowDown,
  RefreshCw,
} from 'lucide-react';
import {
  CourseItem,
  CourseProjectIdea,
  MindMapNode,
  ProjectBuildMode,
  RoadmapPhase,
  UserProjectItem,
  WorkspaceProfile,
} from '../types';
import {
  CURATED_COURSES,
  FUTURE_ROLE_BLUEPRINTS,
  FutureRoleCourseBlueprint,
} from '../data/coursesCatalog';
import { generateCourseWithAI, generateProjectScaffoldWithAI } from '../services/aiClient';
import { buildResumeInterlinkBundle } from '../utils/resumeInterlink';
import { InterlinkStripItem, ResumeInterlinkStrip } from './ResumeInterlinkStrip';

interface CoursesHubViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onOpenProjectInStudio: (projectId: string) => void;
  initialCourseId?: string | null;
  initialLessonId?: string | null;
  initialGeneratorTopic?: string | null;
  initialGeneratorGoal?: string | null;
  navigationSeq?: number;
}

type CourseReaderTab = 'lessons' | 'mindmap-roadmap' | 'projects';

interface CustomizerBranch {
  id: string;
  branch: string;
  mustKnow: boolean;
  enabled: boolean;
  topics: { label: string; enabled: boolean }[];
}

interface CustomizerWeek {
  week: string;
  milestone: string;
  deliverable: string;
  enabled: boolean;
}

function slugifyRepo(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 44) || 'course-project'
  );
}

type CourseLevelFilter = 'All' | 'Beginner' | 'Intermediate' | 'Advanced';

const LEVEL_META: Record<
  'Beginner' | 'Intermediate' | 'Advanced',
  { label: string; shortLabel: string; badgeClass: string }
> = {
  Beginner: {
    label: 'Beginner',
    shortLabel: 'Beginner',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
  },
  Intermediate: {
    label: 'Mid-Level / Intermediate',
    shortLabel: 'Mid-Level · Intermediate',
    badgeClass:
      'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
  },
  Advanced: {
    label: 'Pro / Expert',
    shortLabel: 'Pro / Expert',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
  },
};

export function CoursesHubView({
  profile,
  onUpdateProfile,
  onOpenProjectInStudio,
  initialCourseId,
  initialLessonId,
  initialGeneratorTopic,
  initialGeneratorGoal,
  navigationSeq,
}: CoursesHubViewProps) {
  const allCourses = useMemo(
    () => [...(profile.customCourses || []), ...CURATED_COURSES],
    [profile.customCourses]
  );

  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);

  const resumeMatchedCourses = useMemo(() => {
    if (!interlinkBundle.hasContext || interlinkBundle.recommendedCourseKeywords.length === 0) {
      return [];
    }
    const keywords = interlinkBundle.recommendedCourseKeywords.map((k) => k.toLowerCase());
    return allCourses
      .map((course) => {
        const haystack = [
          course.title,
          course.subtitle,
          course.category,
          ...course.modules.map((m) => `${m.title} ${m.objective}`),
        ]
          .join(' ')
          .toLowerCase();
        let score = 0;
        for (const kw of keywords) {
          if (kw.length >= 2 && haystack.includes(kw)) score += 1;
        }
        return { course, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 3)
      .map((entry) => entry.course);
  }, [allCourses, interlinkBundle]);

  const completedLessonIds = profile.completedLessonIds || [];
  const lessonNotes = profile.lessonNotes || {};

  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [readerTab, setReaderTab] = useState<CourseReaderTab>('lessons');
  const [lessonsMobilePane, setLessonsMobilePane] = useState<'syllabus' | 'reader'>('reader');
  const [mapMobilePane, setMapMobilePane] = useState<'mindmap' | 'roadmap'>('mindmap');
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [quizSelection, setQuizSelection] = useState<Record<string, number>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [levelFilter, setLevelFilter] = useState<CourseLevelFilter>('All');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');

  // Generate Custom AI Course + Mind Map & Roadmap Customizer state
  const [showGenerator, setShowGenerator] = useState(false);
  const [selectedBlueprintId, setSelectedBlueprintId] = useState<string>(
    FUTURE_ROLE_BLUEPRINTS[0]?.id || ''
  );
  const [genTopic, setGenTopic] = useState(FUTURE_ROLE_BLUEPRINTS[0]?.roleTitle || '');
  const [genLevel, setGenLevel] = useState<'Beginner' | 'Intermediate' | 'Advanced'>(
    FUTURE_ROLE_BLUEPRINTS[0]?.level || 'Intermediate'
  );
  const [genGoal, setGenGoal] = useState(FUTURE_ROLE_BLUEPRINTS[0]?.summary || '');
  const [customizerMode, setCustomizerMode] = useState<'mindmap' | 'roadmap'>('mindmap');
  const [customBranches, setCustomBranches] = useState<CustomizerBranch[]>(() =>
    (FUTURE_ROLE_BLUEPRINTS[0]?.mindMapBranches || []).map((b, idx) => ({
      id: `br_${idx}`,
      branch: b.branch,
      mustKnow: b.mustKnow,
      enabled: true,
      topics: b.topics.map((t) => ({ label: t, enabled: true })),
    }))
  );
  const [customWeeks, setCustomWeeks] = useState<CustomizerWeek[]>(() =>
    (FUTURE_ROLE_BLUEPRINTS[0]?.roadmapWeeks || []).map((w) => ({
      ...w,
      enabled: true,
    }))
  );
  const [newBranchName, setNewBranchName] = useState('');
  const [newTopicInputs, setNewTopicInputs] = useState<Record<string, string>>({});
  const [genLoading, setGenLoading] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  // Sync deep-links from Interactive Mind Map (continue matching course/lesson or build dedicated custom course)
  useEffect(() => {
    if (!navigationSeq) return;
    if (initialCourseId) {
      const targetCourse = allCourses.find((c) => c.id === initialCourseId);
      if (targetCourse) {
        setShowGenerator(false);
        setActiveCourseId(targetCourse.id);
        setReaderTab('lessons');
        setLessonsMobilePane('reader');
        const allCourseLessons = targetCourse.modules.flatMap((m) => m.lessons);
        const targetLesson =
          (initialLessonId && allCourseLessons.find((l) => l.id === initialLessonId)) ||
          allCourseLessons[0];
        if (targetLesson) {
          setActiveLessonId(targetLesson.id);
        }
      }
      return;
    }
    if (initialGeneratorTopic) {
      setActiveCourseId(null);
      setShowGenerator(true);
      setGenTopic(initialGeneratorTopic);
      if (initialGeneratorGoal) {
        setGenGoal(initialGeneratorGoal);
      }
      setCustomBranches([
        {
          id: `br_mm_0`,
          branch: `${initialGeneratorTopic} Core Foundations`,
          mustKnow: true,
          enabled: true,
          topics: [
            { label: `${initialGeneratorTopic} Mental Model & Setup`, enabled: true },
            { label: 'Production Architecture & Key Patterns', enabled: true },
          ],
        },
        {
          id: `br_mm_1`,
          branch: 'Real-World Scenarios & Debugging',
          mustKnow: true,
          enabled: true,
          topics: [
            { label: 'Common Failure Modes & Safeguards', enabled: true },
            { label: 'Verification, Testing & Deployment', enabled: true },
          ],
        },
      ]);
    }
  }, [
    navigationSeq,
    initialCourseId,
    initialLessonId,
    initialGeneratorTopic,
    initialGeneratorGoal,
    allCourses,
  ]);

  const applyBlueprint = (bp: FutureRoleCourseBlueprint) => {
    setSelectedBlueprintId(bp.id);
    setGenTopic(bp.roleTitle);
    setGenLevel(bp.level);
    setGenGoal(bp.summary);
    setCustomBranches(
      bp.mindMapBranches.map((b, idx) => ({
        id: `br_${bp.id}_${idx}`,
        branch: b.branch,
        mustKnow: b.mustKnow,
        enabled: true,
        topics: b.topics.map((t) => ({ label: t, enabled: true })),
      }))
    );
    setCustomWeeks(bp.roadmapWeeks.map((w) => ({ ...w, enabled: true })));
  };

  const handleAddCustomBranch = () => {
    const clean = newBranchName.trim();
    if (!clean) return;
    setCustomBranches((prev) => [
      ...prev,
      {
        id: `br_custom_${Date.now()}`,
        branch: clean,
        mustKnow: true,
        enabled: true,
        topics: [{ label: `${clean} Fundamentals`, enabled: true }],
      },
    ]);
    setNewBranchName('');
  };

  const handleAddTopicToBranch = (branchId: string) => {
    const text = (newTopicInputs[branchId] || '').trim();
    if (!text) return;
    setCustomBranches((prev) =>
      prev.map((b) =>
        b.id === branchId
          ? { ...b, enabled: true, topics: [...b.topics, { label: text, enabled: true }] }
          : b
      )
    );
    setNewTopicInputs((prev) => ({ ...prev, [branchId]: '' }));
  };

  const handleBuildInstantBlueprintCourse = () => {
    const topicTitle = genTopic.trim();
    if (!topicTitle) return;
    const activeBranches = customBranches.filter(
      (b) => b.enabled && b.topics.some((t) => t.enabled)
    );
    const activeWeeks = customWeeks.filter((w) => w.enabled);
    const baseId = `course_custom_${Date.now()}`;
    const modules = (
      activeBranches.length > 0
        ? activeBranches
        : [
            {
              id: 'br_default',
              branch: `${topicTitle} Core Foundations`,
              mustKnow: true,
              enabled: true,
              topics: [{ label: 'Architecture & Production Workflow', enabled: true }],
            },
          ]
    ).map((br, mIdx) => {
      const enabledTopics = br.topics.filter((t) => t.enabled);
      const linkedWeek = activeWeeks[mIdx];
      return {
        id: `${baseId}_m${mIdx}`,
        title: `Module ${mIdx + 1}: ${br.branch}${br.mustKnow ? ' (Must-Know)' : ' (Optional)'}`,
        objective: linkedWeek
          ? `${linkedWeek.week} Milestone: ${linkedWeek.milestone} — Deliverable: ${linkedWeek.deliverable}`
          : `Master ${br.branch} with practical production patterns and measurable verification.`,
        lessons: enabledTopics.map((tp, lIdx) => ({
          id: `${baseId}_m${mIdx}_l${lIdx}`,
          title: tp.label,
          duration: '20 min',
          summary: `Hands-on engineering breakdown of ${tp.label} within ${topicTitle}.`,
          contentMarkdown: `### Why ${tp.label} Matters for ${topicTitle}\n\nThis custom lesson was generated from your visual Mind Map & Roadmap branch **${br.branch}**.\n\n1. **Core Problem:** Identify real-world failure modes and production constraints when implementing ${tp.label}.\n2. **Design Pattern:** Build an observable, testable workflow with clear inputs, typed boundaries, and rollback safety.\n3. **Verification:** Benchmark latency, edge-case accuracy, and stakeholder ROI before shipping.\n\n${genGoal.trim() ? `**Target Goal Focus:** ${genGoal.trim()}` : ''}`,
          keyTakeaways: [
            `Map ${tp.label} directly to a measurable business or engineering KPI.`,
            `Document failure modes, fallback paths, and verification tests.`,
            linkedWeek
              ? `Target deliverable for ${linkedWeek.week}: ${linkedWeek.deliverable}`
              : `Add a working artifact to your Project Studio repository.`,
          ],
        })),
      };
    });

    const newCourse: CourseItem = {
      id: baseId,
      title: topicTitle,
      subtitle:
        genGoal.trim() ||
        `Visual Mind-Map & Roadmap customized ${genLevel} learning track (${modules.length} modules).`,
      category: 'Future Roles & Custom Tracks',
      level: genLevel,
      estimatedHours: `${Math.max(2, modules.length * 2)} hrs`,
      isCustom: true,
      modules,
      projects: [
        {
          id: `${baseId}_p0`,
          title: `${topicTitle} — Production Capstone`,
          difficulty: genLevel,
          description:
            activeWeeks.length > 0
              ? `Deliver all customized roadmap milestones: ${activeWeeks.map((w) => `${w.week}: ${w.deliverable}`).join(' | ')}`
              : `Build an end-to-end portfolio implementation proving mastery of ${topicTitle}.`,
          stack: activeBranches.slice(0, 4).map((b) => b.branch),
          acceptanceCriteria: activeWeeks.length
            ? activeWeeks.map((w) => `${w.week} (${w.milestone}): ${w.deliverable}`)
            : [
                'Clean modular implementation with typed boundaries',
                'Automated verification tests for edge cases',
                'Architecture README and Git deployment',
              ],
          freeAiPrompt: `Scaffold a production capstone for ${topicTitle} covering ${activeBranches.map((b) => b.branch).join(', ')}.`,
          selfCodedGuide: `Follow your customized roadmap milestones step-by-step, committing each verified milestone to Git.`,
        },
      ],
    };

    onUpdateProfile((prev) => ({
      ...prev,
      customCourses: [newCourse, ...(prev.customCourses || [])],
      updatedAt: new Date().toISOString(),
    }));
    setShowGenerator(false);
    setActiveCourseId(newCourse.id);
    setReaderTab('mindmap-roadmap');
    setActiveLessonId(newCourse.modules[0]?.lessons[0]?.id || null);
  };

  const handleMoveCustomModule = (courseId: string, modIdx: number, direction: -1 | 1) => {
    onUpdateProfile((prev) => ({
      ...prev,
      customCourses: (prev.customCourses || []).map((c) => {
        if (c.id !== courseId) return c;
        const target = modIdx + direction;
        if (target < 0 || target >= c.modules.length) return c;
        const nextMods = [...c.modules];
        const [moved] = nextMods.splice(modIdx, 1);
        nextMods.splice(target, 0, moved);
        return { ...c, modules: nextMods };
      }),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleSyncCourseToWorkspace = (course: CourseItem) => {
    const now = new Date().toISOString();
    const coursePrefix = `course_sync_${course.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 18)}`;

    onUpdateProfile((prev) => {
      const existingNodes = (prev.mindMapNodes || []).filter(
        (n) => !n.id.startsWith(coursePrefix)
      );
      const existingPhases = (prev.roadmapPhases || []).filter(
        (p) => !p.id.startsWith(coursePrefix)
      );

      const rootId = `${coursePrefix}_root`;
      const newNodes: MindMapNode[] = [
        {
          id: rootId,
          label: course.title,
          parentId: null,
          x: 420,
          y: 120,
          depth: 0,
          importance: 'must-know',
          whyImportant: course.subtitle,
          notes: `Synced from Courses Hub (${course.level} · ${course.estimatedHours}).`,
        },
      ];

      const newPhases: RoadmapPhase[] = course.modules.map((mod, mIdx) => {
        const modNodeId = `${coursePrefix}_m${mIdx}`;
        const modX = 160 + mIdx * 260;
        const modY = 260;
        newNodes.push({
          id: modNodeId,
          label: mod.title,
          parentId: rootId,
          x: modX,
          y: modY,
          depth: 1,
          importance: mIdx < 2 ? 'must-know' : 'optional',
          whyImportant: mod.objective,
          notes: mod.objective,
        });

        mod.lessons.forEach((les, lIdx) => {
          newNodes.push({
            id: `${coursePrefix}_m${mIdx}_l${lIdx}`,
            label: les.title,
            parentId: modNodeId,
            x: modX - 40 + (lIdx % 2) * 120,
            y: modY + 120 + Math.floor(lIdx / 2) * 90,
            depth: 2,
            importance: mIdx < 2 ? 'must-know' : 'optional',
            whyImportant: les.summary,
            notes: les.keyTakeaways.join(' • '),
          });
        });

        return {
          id: `${coursePrefix}_ph${mIdx}`,
          title: `${course.title.slice(0, 26)} — ${mod.title}`,
          timeframe: `Week ${mIdx + 1}`,
          objective: mod.objective,
          milestones: mod.lessons.map((les, lIdx) => ({
            id: `${coursePrefix}_ms_${mIdx}_${lIdx}`,
            title: les.title,
            estimatedTime: les.duration || '20 min',
            completed: completedLessonIds.includes(les.id),
            importance: mIdx < 2 ? 'must-know' : 'optional',
            whyImportant: les.keyTakeaways[0] || mod.objective,
          })),
        };
      });

      return {
        ...prev,
        mindMapNodes: [...existingNodes, ...newNodes],
        roadmapPhases: [...existingPhases, ...newPhases],
        updatedAt: now,
      };
    });

    setSyncNotice(`Synced "${course.title}" (${course.modules.length} modules) into your Workspace Mind Map & Execution Roadmap.`);
    window.setTimeout(() => setSyncNotice(null), 4000);
  };

  // Course Project Launcher state (Free AI vs Own Coding Skills)
  const [launchingIdeaId, setLaunchingIdeaId] = useState<string | null>(null);
  const [projectLaunchError, setProjectLaunchError] = useState<string | null>(null);
  const [customProjTitle, setCustomProjTitle] = useState('');
  const [customProjDesc, setCustomProjDesc] = useState('');
  const [customProjStack, setCustomProjStack] = useState(
    profile.skills.slice(0, 4).join(', ') || 'TypeScript, Python, React'
  );
  const [customProjMode, setCustomProjMode] = useState<ProjectBuildMode>('ai-assisted');

  const activeCourse = useMemo(
    () => allCourses.find((c) => c.id === activeCourseId) || null,
    [allCourses, activeCourseId]
  );

  const flattenedLessons = useMemo(() => {
    if (!activeCourse) return [];
    return activeCourse.modules.flatMap((mod) =>
      mod.lessons.map((lesson) => ({ ...lesson, moduleTitle: mod.title }))
    );
  }, [activeCourse]);

  const currentLesson = useMemo(() => {
    if (flattenedLessons.length === 0) return null;
    return flattenedLessons.find((l) => l.id === activeLessonId) || flattenedLessons[0];
  }, [flattenedLessons, activeLessonId]);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(allCourses.map((c) => c.category)))],
    [allCourses]
  );

  const levelCounts = useMemo(
    () => ({
      All: allCourses.length,
      Beginner: allCourses.filter((c) => c.level === 'Beginner').length,
      Intermediate: allCourses.filter((c) => c.level === 'Intermediate').length,
      Advanced: allCourses.filter((c) => c.level === 'Advanced').length,
    }),
    [allCourses]
  );

  const filteredCourses = useMemo(
    () =>
      allCourses.filter((c) => {
        const matchesLevel = levelFilter === 'All' || c.level === levelFilter;
        const matchesCategory = categoryFilter === 'All' || c.category === categoryFilter;
        return matchesLevel && matchesCategory;
      }),
    [allCourses, levelFilter, categoryFilter]
  );

  const getCourseProgress = (course: CourseItem) => {
    const total = course.modules.reduce((acc, m) => acc + m.lessons.length, 0);
    if (total === 0) return { done: 0, total: 0, pct: 0 };
    const done = course.modules.reduce(
      (acc, m) => acc + m.lessons.filter((l) => completedLessonIds.includes(l.id)).length,
      0
    );
    return { done, total, pct: Math.round((done / total) * 100) };
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((c) => (c === key ? null : c)), 1800);
    } catch {
      // ignore
    }
  };

  const toggleLessonComplete = (lessonId: string) => {
    onUpdateProfile((prev) => {
      const current = prev.completedLessonIds || [];
      const exists = current.includes(lessonId);
      return {
        ...prev,
        completedLessonIds: exists
          ? current.filter((id) => id !== lessonId)
          : [...current, lessonId],
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const updateLessonNote = (lessonId: string, note: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      lessonNotes: {
        ...(prev.lessonNotes || {}),
        [lessonId]: note,
      },
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleGenerateCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!genTopic.trim()) return;
    setGenLoading(true);
    setGenError(null);
    try {
      const selectedBranchSpec = customBranches
        .filter((b) => b.enabled)
        .map(
          (b) =>
            `${b.branch} (${b.mustKnow ? 'Must-Know' : 'Optional'}): ${b.topics
              .filter((t) => t.enabled)
              .map((t) => t.label)
              .join(', ')}`
        )
        .filter(Boolean)
        .join(' | ');
      const selectedRoadmapSpec = customWeeks
        .filter((w) => w.enabled)
        .map((w) => `${w.week}: ${w.milestone} (${w.deliverable})`)
        .join(' | ');
      const enrichedGoal = [
        genGoal.trim(),
        selectedBranchSpec ? `Mind Map Branches: ${selectedBranchSpec}` : '',
        selectedRoadmapSpec ? `Roadmap Milestones: ${selectedRoadmapSpec}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      const res = await generateCourseWithAI({
        topic: genTopic.trim(),
        level: genLevel,
        goalNote: enrichedGoal,
        profile,
      });
      const baseId = `course_custom_${Date.now()}`;
      const newCourse: CourseItem = {
        id: baseId,
        title: res.title || genTopic.trim(),
        subtitle: res.subtitle || `Custom ${genLevel} learning track`,
        category: res.category || 'Custom Track',
        level: genLevel,
        estimatedHours: res.estimatedHours || '4 hrs',
        isCustom: true,
        modules: (res.modules || []).map((mod, mIdx) => ({
          id: `${baseId}_m${mIdx}`,
          title: mod.title,
          objective: mod.objective,
          lessons: (mod.lessons || []).map((les, lIdx) => ({
            id: `${baseId}_m${mIdx}_l${lIdx}`,
            title: les.title,
            duration: les.duration || '20 min',
            summary: les.summary,
            contentMarkdown: les.contentMarkdown,
            codeExample: les.codeExample,
            keyTakeaways: les.keyTakeaways || [],
            quiz: les.quiz
              ? {
                  id: `${baseId}_q_${mIdx}_${lIdx}`,
                  question: les.quiz.question,
                  options: les.quiz.options || [],
                  correctIndex: les.quiz.correctIndex ?? 0,
                  explanation: les.quiz.explanation || '',
                }
              : undefined,
          })),
        })),
        projects: (res.projects || []).map((p, pIdx) => ({
          id: `${baseId}_p${pIdx}`,
          title: p.title,
          difficulty: p.difficulty || genLevel,
          description: p.description,
          stack: p.stack || [],
          acceptanceCriteria: p.acceptanceCriteria || [],
          freeAiPrompt: p.freeAiPrompt,
          selfCodedGuide: p.selfCodedGuide,
        })),
      };

      onUpdateProfile((prev) => ({
        ...prev,
        customCourses: [newCourse, ...(prev.customCourses || [])],
        updatedAt: new Date().toISOString(),
      }));
      setShowGenerator(false);
      setGenTopic('');
      setGenGoal('');
      setActiveCourseId(newCourse.id);
      setReaderTab('lessons');
      setActiveLessonId(newCourse.modules[0]?.lessons[0]?.id || null);
    } catch (err) {
      setGenError(err instanceof Error ? err.message : 'Failed to generate custom course.');
    } finally {
      setGenLoading(false);
    }
  };

  const handleDeleteCustomCourse = (courseId: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      customCourses: (prev.customCourses || []).filter((c) => c.id !== courseId),
      updatedAt: new Date().toISOString(),
    }));
    if (activeCourseId === courseId) {
      setActiveCourseId(null);
    }
  };

  const launchProjectIntoStudio = async (params: {
    ideaKey: string;
    title: string;
    description: string;
    stack: string[];
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
    mode: ProjectBuildMode;
    acceptanceCriteria?: string[];
    guideOrPrompt?: string;
    courseId: string;
    category: string;
  }) => {
    setLaunchingIdeaId(`${params.ideaKey}_${params.mode}`);
    setProjectLaunchError(null);
    const now = new Date().toISOString();
    const usernameHint =
      profile.savedPortfolio?.githubUrl?.replace(/\/$/, '').split('/').pop() || 'your-username';

    try {
      if (params.mode === 'self-coded') {
        const selfProject: UserProjectItem = {
          id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          title: params.title,
          tagline: params.description.slice(0, 120),
          category: params.category,
          difficulty: params.difficulty,
          buildMode: 'self-coded',
          status: 'in-progress',
          role: profile.targetRole || 'Software Engineer',
          stack: params.stack.length > 0 ? params.stack : ['TypeScript', 'Node.js'],
          problem: params.description,
          solution:
            params.guideOrPrompt ||
            'Self-coded capstone built from the course acceptance criteria and engineering guide.',
          architecture: 'Modular architecture designed and coded by hand — customize as you build.',
          impactMetrics: 'Add benchmark latency, test coverage, and reliability metrics once built.',
          features:
            params.acceptanceCriteria && params.acceptanceCriteria.length > 0
              ? params.acceptanceCriteria
              : ['Core implementation', 'Unit tests', 'Clean README & Git deploy'],
          folderStructure: `${slugifyRepo(params.title)}/\n├── src/\n│   └── main.ts\n├── tests/\n└── README.md`,
          readmeMarkdown: `# ${params.title}\n\n${params.description}\n\n## Acceptance Criteria\n${(
            params.acceptanceCriteria || []
          )
            .map((c) => `- [ ] ${c}`)
            .join('\n')}\n\n## Self-Coded Build Guide\n${params.guideOrPrompt || ''}\n`,
          files: [
            {
              filename: 'src/main.ts',
              language: 'typescript',
              content: `// ${params.title}\n// Course Capstone — Own Coding Skills Mode\n// Guide: ${params.guideOrPrompt || 'Implement acceptance criteria step by step'}\n\nexport function run() {\n  console.log('Start coding ${params.title} here');\n}\n\nrun();\n`,
            },
          ],
          gitConfig: {
            provider: 'github',
            username: usernameHint,
            repoName: slugifyRepo(params.title),
            branch: 'main',
            visibility: 'public',
            commitMessage: `feat: self-coded capstone ${params.title}`,
            liveDemoUrl: '',
          },
          addedToPortfolio: false,
          sourceCourseId: params.courseId,
          createdAt: now,
          updatedAt: now,
        };

        onUpdateProfile((prev) => ({
          ...prev,
          projects: [selfProject, ...(prev.projects || [])],
          updatedAt: now,
        }));
        onOpenProjectInStudio(selfProject.id);
        return;
      }

      // Free AI Tools scaffold
      const scaffold = await generateProjectScaffoldWithAI({
        title: params.title,
        ideaDescription: params.description,
        category: params.category,
        stack: params.stack,
        customRequirements: params.guideOrPrompt || (params.acceptanceCriteria || []).join('; '),
        profile,
      });

      const aiProject: UserProjectItem = {
        id: `proj_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: scaffold.title || params.title,
        tagline: scaffold.tagline || params.description.slice(0, 120),
        category: params.category,
        difficulty: params.difficulty,
        buildMode: 'ai-assisted',
        status: 'in-progress',
        role: scaffold.role || profile.targetRole || 'Builder',
        stack: scaffold.stack?.length ? scaffold.stack : params.stack,
        problem: scaffold.problem,
        solution: scaffold.solution,
        architecture: scaffold.architecture,
        impactMetrics: scaffold.impactMetrics,
        features: scaffold.features || params.acceptanceCriteria || [],
        folderStructure: scaffold.folderStructure,
        readmeMarkdown: scaffold.readmeMarkdown,
        files: scaffold.files || [],
        gitConfig: {
          provider: 'github',
          username: usernameHint,
          repoName: slugifyRepo(scaffold.title || params.title),
          branch: 'main',
          visibility: 'public',
          commitMessage: `feat: AI-scaffolded course project ${scaffold.title || params.title}`,
          liveDemoUrl: '',
        },
        addedToPortfolio: false,
        sourceCourseId: params.courseId,
        createdAt: now,
        updatedAt: now,
      };

      onUpdateProfile((prev) => ({
        ...prev,
        projects: [aiProject, ...(prev.projects || [])],
        updatedAt: now,
      }));
      onOpenProjectInStudio(aiProject.id);
    } catch (err) {
      setProjectLaunchError(
        err instanceof Error ? err.message : 'Failed to create course project.'
      );
    } finally {
      setLaunchingIdeaId(null);
    }
  };

  // ==================== DEDICATED COURSE READER PAGE ====================
  if (activeCourse) {
    const progress = getCourseProgress(activeCourse);
    const currentIdx = currentLesson
      ? flattenedLessons.findIndex((l) => l.id === currentLesson.id)
      : -1;
    const prevLesson = currentIdx > 0 ? flattenedLessons[currentIdx - 1] : null;
    const nextLesson =
      currentIdx >= 0 && currentIdx < flattenedLessons.length - 1
        ? flattenedLessons[currentIdx + 1]
        : null;

    const courseLinkedProjects = (profile.projects || []).filter(
      (p) => p.sourceCourseId === activeCourse.id
    );

    return (
      <div className="space-y-6 cq-panel">
        {/* Course Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-start gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveCourseId(null)}
              className="mt-0.5 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              All Courses
            </button>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span>{activeCourse.category}</span>
                <span>·</span>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-semibold ${LEVEL_META[activeCourse.level].badgeClass}`}
                >
                  {LEVEL_META[activeCourse.level].shortLabel}
                </span>
                <span>·</span>
                <span className="font-mono-num">{activeCourse.estimatedHours}</span>
              </div>
              <h1 className="font-display fluid-h2 font-bold text-slate-900 dark:text-slate-100 mt-0.5 break-words">
                {activeCourse.title}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0 max-w-full">
            <div className="text-right">
              <div className="text-xs font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                {progress.pct}% completed ({progress.done}/{progress.total})
              </div>
              <div className="w-36 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden mt-1">
                <div
                  className="h-full accent-bg transition-all"
                  style={{ width: `${progress.pct}%` }}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-full">
              <button
                type="button"
                onClick={() => setReaderTab('lessons')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  readerTab === 'lessons'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                Learning Material
              </button>
              <button
                type="button"
                onClick={() => setReaderTab('mindmap-roadmap')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  readerTab === 'mindmap-roadmap'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <Network className="w-3.5 h-3.5" />
                Mind Map & Roadmap
              </button>
              <button
                type="button"
                onClick={() => setReaderTab('projects')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap ${
                  readerTab === 'projects'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                <FolderGit2 className="w-3.5 h-3.5" />
                Projects & Git ({activeCourse.projects.length})
              </button>
            </div>
          </div>
        </div>

        {syncNotice && (
          <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
            <span>{syncNotice}</span>
            <button
              type="button"
              onClick={() => setSyncNotice(null)}
              className="font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* TAB: INTERACTIVE MIND MAP & ROADMAP VIEW */}
        {readerTab === 'mindmap-roadmap' && (
          <div className="space-y-6">
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Visual Mind Map & Execution Roadmap
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                  Click any branch lesson to jump straight into learning, reorder custom modules, or sync this entire track into your main Workspace Mind Map & Roadmap.
                </p>
              </div>
              <button
                type="button"
                onClick={() => handleSyncCourseToWorkspace(activeCourse)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white accent-bg rounded-lg whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Sync to Workspace Roadmap & Mind Map
              </button>
            </div>

            <div
              role="tablist"
              aria-label="Course map and roadmap views"
              className="lg:hidden grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mapMobilePane === 'mindmap'}
                onClick={() => setMapMobilePane('mindmap')}
                className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  mapMobilePane === 'mindmap'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Course Mind Map
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mapMobilePane === 'roadmap'}
                onClick={() => setMapMobilePane('roadmap')}
                className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  mapMobilePane === 'roadmap'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Roadmap Timeline
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: Visual Mind Map Tree */}
              <div
                className={`lg:col-span-7 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 ${
                  mapMobilePane === 'mindmap' ? 'block' : 'hidden lg:block'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Network className="w-4 h-4 accent-text" />
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Course Knowledge Mind Map
                    </h3>
                  </div>
                  <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                    {activeCourse.modules.length} branches · {progress.total} nodes
                  </span>
                </div>

                {/* Root Course Node */}
                <div className="p-3.5 rounded-xl border-2 accent-border accent-soft-bg">
                  <div className="text-[11px] font-semibold uppercase tracking-wide accent-text">
                    Root Track · {LEVEL_META[activeCourse.level].shortLabel}
                  </div>
                  <div className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                    {activeCourse.title}
                  </div>
                </div>

                {/* Branches */}
                <div className="space-y-3 pl-3 sm:pl-5 border-l-2 border-slate-200 dark:border-slate-700">
                  {activeCourse.modules.map((mod, mIdx) => {
                    const modDone = mod.lessons.filter((l) => completedLessonIds.includes(l.id)).length;
                    return (
                      <div
                        key={mod.id}
                        className="relative p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-3"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs font-display font-semibold text-slate-900 dark:text-slate-100">
                                {mod.title}
                              </span>
                              <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                                ({modDone}/{mod.lessons.length} done)
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {mod.objective}
                            </p>
                          </div>
                          {activeCourse.isCustom && (
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                disabled={mIdx === 0}
                                onClick={() => handleMoveCustomModule(activeCourse.id, mIdx, -1)}
                                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30"
                                title="Move module up"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={mIdx === activeCourse.modules.length - 1}
                                onClick={() => handleMoveCustomModule(activeCourse.id, mIdx, 1)}
                                className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-30"
                                title="Move module down"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="auto-grid-sm gap-2">
                          {mod.lessons.map((les) => {
                            const isDone = completedLessonIds.includes(les.id);
                            return (
                              <button
                                key={les.id}
                                type="button"
                                onClick={() => {
                                  setActiveLessonId(les.id);
                                  setReaderTab('lessons');
                                  setLessonsMobilePane('reader');
                                }}
                                className={`flex items-start gap-2 p-2.5 rounded-lg border text-left transition-colors ${
                                  isDone
                                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/70 text-emerald-900 dark:text-emerald-100'
                                    : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-indigo-400 dark:hover:border-indigo-500 text-slate-800 dark:text-slate-200'
                                }`}
                              >
                                {isDone ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />
                                ) : (
                                  <Circle className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                                )}
                                <div className="min-w-0">
                                  <div className="text-xs font-medium leading-snug">{les.title}</div>
                                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono-num mt-0.5">
                                    {les.duration}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Right: Execution Roadmap Timeline */}
              <div
                className={`lg:col-span-5 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 ${
                  mapMobilePane === 'roadmap' ? 'block' : 'hidden lg:block'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Map className="w-4 h-4 accent-text" />
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Chronological Execution Roadmap
                  </h3>
                </div>

                <div className="space-y-4">
                  {activeCourse.modules.map((mod, idx) => {
                    const modDone = mod.lessons.filter((l) => completedLessonIds.includes(l.id)).length;
                    const pct = mod.lessons.length
                      ? Math.round((modDone / mod.lessons.length) * 100)
                      : 0;
                    return (
                      <div
                        key={mod.id}
                        className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-mono-num font-semibold accent-text">
                            Phase {idx + 1} · Week {idx + 1}
                          </span>
                          <span className="font-mono-num text-[11px] text-slate-500 dark:text-slate-400">
                            {pct}% complete
                          </span>
                        </div>
                        <div className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {mod.title}
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">{mod.objective}</p>
                        <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                          <div className="h-full accent-bg" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}

                  {activeCourse.projects.length > 0 && (
                    <div className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-900/60 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-2">
                      <div className="text-xs font-mono-num font-semibold accent-text">
                        Final Milestone · Capstone Ship
                      </div>
                      <div className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {activeCourse.projects[0].title}
                      </div>
                      <button
                        type="button"
                        onClick={() => setReaderTab('projects')}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold accent-text hover:underline"
                      >
                        Open Project & Git Deploy
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 1: DETAILED LEARNING MATERIALS */}
        {readerTab === 'lessons' && currentLesson && (
          <div className="space-y-4">
            <div
              role="tablist"
              aria-label="Course reader panels"
              className="lg:hidden grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
            >
              <button
                type="button"
                role="tab"
                aria-selected={lessonsMobilePane === 'syllabus'}
                onClick={() => setLessonsMobilePane('syllabus')}
                className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors ${
                  lessonsMobilePane === 'syllabus'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Syllabus ({flattenedLessons.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={lessonsMobilePane === 'reader'}
                onClick={() => setLessonsMobilePane('reader')}
                className={`px-3 py-2 text-xs font-semibold rounded-lg transition-colors truncate ${
                  lessonsMobilePane === 'reader'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Lesson Reader
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Syllabus Outline */}
              <aside
                className={`lg:col-span-4 min-w-0 space-y-4 ${
                  lessonsMobilePane === 'syllabus' ? 'block' : 'hidden lg:block'
                }`}
              >
                {activeCourse.modules.map((mod) => (
                  <div
                    key={mod.id}
                    className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5"
                  >
                    <div>
                      <h3 className="font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
                        {mod.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {mod.objective}
                      </p>
                    </div>
                    <div className="space-y-1">
                      {mod.lessons.map((les) => {
                        const isDone = completedLessonIds.includes(les.id);
                        const isCurrent = currentLesson.id === les.id;
                        return (
                          <button
                            key={les.id}
                            type="button"
                            onClick={() => {
                              setActiveLessonId(les.id);
                              setLessonsMobilePane('reader');
                            }}
                            className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-lg text-left transition-colors ${
                              isCurrent
                                ? 'accent-soft-bg accent-text font-semibold'
                                : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                            }`}
                          >
                            {isDone ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                            ) : (
                              <Circle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs leading-snug">{les.title}</div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                                {les.duration}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2">
                  <h4 className="font-display text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Ready to Build & Ship?
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Apply this course immediately by building a hands-on project (using Free AI tools or your own coding skills) and deploying to Git.
                  </p>
                  <button
                    type="button"
                    onClick={() => setReaderTab('projects')}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white accent-bg rounded-lg"
                  >
                    <GitBranch className="w-3.5 h-3.5" />
                    Open Course Projects & Git Deploy
                  </button>
                </div>
              </aside>

              {/* Lesson Body */}
              <article
                className={`lg:col-span-8 min-w-0 space-y-5 ${
                  lessonsMobilePane === 'reader' ? 'block' : 'hidden lg:block'
                }`}
              >
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {currentLesson.moduleTitle} · {currentLesson.duration}
                    </p>
                    <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100 mt-1">
                      {currentLesson.title}
                    </h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5">
                      {currentLesson.summary}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleLessonComplete(currentLesson.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                      completedLessonIds.includes(currentLesson.id)
                        ? 'bg-emerald-600 border-emerald-600 text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {completedLessonIds.includes(currentLesson.id)
                      ? 'Completed'
                      : 'Mark Complete'}
                  </button>
                </div>

                {/* Detailed Learning Material */}
                <div className="space-y-3 text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {currentLesson.contentMarkdown}
                </div>

                {/* Code Example */}
                {currentLesson.codeExample && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                        Reference Implementation / Pattern
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(currentLesson.id, currentLesson.codeExample || '')}
                        className="inline-flex items-center gap-1 text-xs accent-text hover:underline"
                      >
                        {copiedKey === currentLesson.id ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedKey === currentLesson.id ? 'Copied' : 'Copy Code'}
                      </button>
                    </div>
                    <pre className="p-4 text-xs font-mono leading-relaxed bg-slate-950 text-slate-100 rounded-xl overflow-x-auto border border-slate-800">
                      {currentLesson.codeExample}
                    </pre>
                  </div>
                )}

                {/* Key Takeaways */}
                {currentLesson.keyTakeaways.length > 0 && (
                  <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      Key Takeaways to Remember
                    </h3>
                    <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                      {currentLesson.keyTakeaways.map((tk, idx) => (
                        <li key={idx}>• {tk}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Interactive Knowledge Check Quiz */}
                {currentLesson.quiz && (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wide accent-text">
                      Quick Concept Check
                    </h3>
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      {currentLesson.quiz.question}
                    </p>
                    <div className="space-y-2">
                      {currentLesson.quiz.options.map((opt, idx) => {
                        const picked = quizSelection[currentLesson.quiz!.id];
                        const answered = picked !== undefined;
                        const isPicked = picked === idx;
                        const isCorrect = idx === currentLesson.quiz!.correctIndex;
                        let style =
                          'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50 text-slate-700 dark:text-slate-300';
                        if (answered) {
                          if (isCorrect) {
                            style =
                              'border-emerald-500 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-200';
                          } else if (isPicked && !isCorrect) {
                            style =
                              'border-rose-500 bg-rose-50 dark:bg-rose-950/40 text-rose-800 dark:text-rose-200';
                          }
                        }
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() =>
                              setQuizSelection((prev) => ({
                                ...prev,
                                [currentLesson.quiz!.id]: idx,
                              }))
                            }
                            className={`w-full px-3.5 py-2.5 text-xs text-left rounded-lg border transition-colors ${style}`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {quizSelection[currentLesson.quiz.id] !== undefined && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900 p-3 rounded-lg">
                        <strong>Explanation:</strong> {currentLesson.quiz.explanation}
                      </p>
                    )}
                  </div>
                )}

                {/* Personal Study Notes */}
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-slate-900 dark:text-slate-100">
                    Your Personal Study Notes (auto-saved)
                  </label>
                  <textarea
                    rows={3}
                    value={lessonNotes[currentLesson.id] || ''}
                    onChange={(e) => updateLessonNote(currentLesson.id, e.target.value)}
                    placeholder="Jot down interview talking points, commands, or ideas for your course project..."
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                  />
                </div>

                {/* Prev / Next Navigation */}
                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={!prevLesson}
                    onClick={() => prevLesson && setActiveLessonId(prevLesson.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 disabled:opacity-40"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Previous Lesson
                  </button>
                  {nextLesson ? (
                    <button
                      type="button"
                      onClick={() => setActiveLessonId(nextLesson.id)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white accent-bg rounded-lg"
                    >
                      Next Lesson
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setReaderTab('projects')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white accent-bg rounded-lg"
                    >
                      Build Capstone Project
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </article>
            </div>
          </div>
        )}

        {/* TAB 2: HANDS-ON PROJECTS (FREE AI OR OWN CODING SKILLS) + GIT DEPLOY */}
        {readerTab === 'projects' && (
          <div className="space-y-6">
            {projectLaunchError && (
              <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300">
                {projectLaunchError}
              </div>
            )}

            {/* Existing Projects Created From This Course */}
            {courseLinkedProjects.length > 0 && (
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Your Active Projects for This Course
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {courseLinkedProjects.map((proj) => (
                    <div
                      key={proj.id}
                      className="py-2.5 first:pt-0 last:pb-0 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          {proj.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {proj.buildMode === 'ai-assisted'
                            ? 'Built with Free AI Tools'
                            : 'Built with Own Coding Skills'}{' '}
                          · Status: {proj.status}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenProjectInStudio(proj.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white accent-bg rounded-lg whitespace-nowrap"
                      >
                        <GitBranch className="w-3.5 h-3.5" />
                        Open in Project Studio & Deploy to Git
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Guided Course Project Ideas */}
            <div className="space-y-3">
              <div>
                <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Course Capstone Project Ideas
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Launch any idea using <strong>completely free AI scaffolding</strong> or <strong>your own coding skills</strong>, then edit files, sync to Portfolio, and deploy to GitHub/GitLab/Bitbucket.
                </p>
              </div>

              <div className="auto-grid gap-4">
                {activeCourse.projects.map((idea: CourseProjectIdea) => {
                  const aiBusy = launchingIdeaId === `${idea.id}_ai-assisted`;
                  const selfBusy = launchingIdeaId === `${idea.id}_self-coded`;
                  return (
                    <div
                      key={idea.id}
                      className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono">{idea.stack.join(' · ')}</span>
                          <span className="shrink-0">{idea.difficulty}</span>
                        </div>
                        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                          {idea.title}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                          {idea.description}
                        </p>

                        <div className="space-y-1">
                          <h4 className="text-[11px] font-semibold text-slate-800 dark:text-slate-200">
                            Acceptance Criteria
                          </h4>
                          <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-400">
                            {idea.acceptanceCriteria.map((ac, idx) => (
                              <li key={idx}>• {ac}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 space-y-1">
                          <p>
                            <strong className="text-slate-800 dark:text-slate-200">
                              Own Coding Skills Path:
                            </strong>{' '}
                            {idea.selfCodedGuide}
                          </p>
                        </div>
                      </div>

                      <div className="auto-grid-sm gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                        <button
                          type="button"
                          disabled={Boolean(launchingIdeaId)}
                          onClick={() =>
                            launchProjectIntoStudio({
                              ideaKey: idea.id,
                              title: idea.title,
                              description: idea.description,
                              stack: idea.stack,
                              difficulty: idea.difficulty,
                              mode: 'ai-assisted',
                              acceptanceCriteria: idea.acceptanceCriteria,
                              guideOrPrompt: idea.freeAiPrompt,
                              courseId: activeCourse.id,
                              category: activeCourse.category,
                            })
                          }
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white accent-bg rounded-lg disabled:opacity-50 whitespace-nowrap"
                        >
                          {aiBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5" />
                          )}
                          {aiBusy ? 'Scaffolding…' : 'Build with Free AI'}
                        </button>

                        <button
                          type="button"
                          disabled={Boolean(launchingIdeaId)}
                          onClick={() =>
                            launchProjectIntoStudio({
                              ideaKey: idea.id,
                              title: idea.title,
                              description: idea.description,
                              stack: idea.stack,
                              difficulty: idea.difficulty,
                              mode: 'self-coded',
                              acceptanceCriteria: idea.acceptanceCriteria,
                              guideOrPrompt: idea.selfCodedGuide,
                              courseId: activeCourse.id,
                              category: activeCourse.category,
                            })
                          }
                          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap"
                        >
                          {selfBusy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Code2 className="w-3.5 h-3.5" />
                          )}
                          Code It Myself
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Create Your Own Course Project */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!customProjTitle.trim()) return;
                launchProjectIntoStudio({
                  ideaKey: 'custom-course-proj',
                  title: customProjTitle.trim(),
                  description: customProjDesc.trim() || customProjTitle.trim(),
                  stack: customProjStack
                    .split(',')
                    .map((s) => s.trim())
                    .filter(Boolean),
                  difficulty: activeCourse.level,
                  mode: customProjMode,
                  courseId: activeCourse.id,
                  category: activeCourse.category,
                });
              }}
              className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
            >
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                  Or Create Your Own Project for This Course
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Design your own idea, pick Free AI Tools or Own Coding Skills, and ship it straight to Version Control (GitHub / GitLab / Bitbucket).
                </p>
              </div>

              <div className="auto-grid-sm gap-3">
                <input
                  type="text"
                  required
                  value={customProjTitle}
                  onChange={(e) => setCustomProjTitle(e.target.value)}
                  placeholder="Your custom project title"
                  className="px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                />
                <input
                  type="text"
                  value={customProjStack}
                  onChange={(e) => setCustomProjStack(e.target.value)}
                  placeholder="Tech stack (comma-separated)"
                  className="px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>

              <textarea
                rows={2}
                required
                value={customProjDesc}
                onChange={(e) => setCustomProjDesc(e.target.value)}
                placeholder="Describe what your custom course project builds and proves..."
                className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
              />

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCustomProjMode('ai-assisted')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ${
                      customProjMode === 'ai-assisted'
                        ? 'accent-border accent-soft-bg accent-text'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Free AI Tools
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomProjMode('self-coded')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border ${
                      customProjMode === 'self-coded'
                        ? 'accent-border accent-soft-bg accent-text'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    Own Coding Skills
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={Boolean(launchingIdeaId) || !customProjTitle.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white accent-bg rounded-lg disabled:opacity-50"
                >
                  {launchingIdeaId?.startsWith('custom-course-proj') ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <GitBranch className="w-3.5 h-3.5" />
                  )}
                  Launch Project & Prepare Git Deploy
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    );
  }

  // ==================== COURSES CATALOG PAGE ====================
  return (
    <div className="space-y-6 cq-panel">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display fluid-h1 font-bold tracking-tight text-slate-900 dark:text-slate-100 break-words">
            Courses & Hands-On Learning Hub
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Structured lessons with code examples and quick checks, paired with buildable capstone projects (using Free AI tools or your own coding skills) and Git deployment.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowGenerator((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white accent-bg rounded-lg whitespace-nowrap shrink-0 self-start lg:self-auto"
        >
          <Plus className="w-3.5 h-3.5" />
          Generate Custom Course
        </button>
      </div>

      {/* Resume-Linked Course Suggestions (Optional & User-Controlled) */}
      {(() => {
        const dismissed = new Set(interlinkBundle.settings.dismissedSuggestionIds);
        const courseItems: InterlinkStripItem[] = [];
        if (interlinkBundle.suggestedCustomCourseTopic && !dismissed.has('course-custom-topic')) {
          courseItems.push({
            id: 'course-custom-topic',
            title: `Custom Course: ${interlinkBundle.suggestedCustomCourseTopic}`,
            detail: `Pre-fills the Mind Map & Roadmap Course Customizer using your target role (${interlinkBundle.effectiveTargetRole || 'Career Goal'}) and identified skill gaps.`,
            meta: interlinkBundle.gapSkills.length > 0
              ? `Focus gaps: ${interlinkBundle.gapSkills.slice(0, 4).join(', ')}`
              : 'Tailored to your linked resume',
            actionLabel: 'Open in Customizer',
            onApply: () => {
              setGenTopic(interlinkBundle.suggestedCustomCourseTopic);
              setGenGoal(
                interlinkBundle.gapSkills.length > 0
                  ? `Bridge key resume skill gaps (${interlinkBundle.gapSkills.slice(0, 4).join(', ')}) for ${interlinkBundle.effectiveTargetRole || 'my target role'} with real-world labs.`
                  : `Advance practical mastery for ${interlinkBundle.effectiveTargetRole || 'my target role'} based on my linked resume.`
              );
              setShowGenerator(true);
            },
          });
        }
        resumeMatchedCourses.forEach((course) => {
          const itemId = `course-match-${course.id}`;
          if (dismissed.has(itemId)) return;
          const totalLessons = course.modules.reduce((sum, m) => sum + m.lessons.length, 0);
          courseItems.push({
            id: itemId,
            title: course.title,
            detail: course.subtitle,
            meta: `${course.category} · ${LEVEL_META[course.level].shortLabel} · ${totalLessons} lessons`,
            actionLabel: 'Open Course',
            onApply: () => {
              setActiveCourseId(course.id);
              setActiveLessonId(course.modules[0]?.lessons[0]?.id || null);
              setReaderTab('lessons');
            },
          });
        });

        return (
          <ResumeInterlinkStrip
            profile={profile}
            bundle={interlinkBundle}
            onUpdateProfile={onUpdateProfile}
            featureLabel="Courses"
            subtitle="Matched from your resume skills and target role gaps — pick any course or keep browsing freely"
            items={courseItems}
          />
        );
      })()}

      {/* Mind Map & Roadmap Custom Course Studio */}
      {showGenerator && (
        <form
          onSubmit={handleGenerateCourse}
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Compass className="w-4 h-4 accent-text" />
                Visual Mind Map & Roadmap Course Customizer
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Start from a researched Future Role Blueprint (FDE, AI Evals, Agentic MCP, FinOps SRE, AI Governance) or enter any topic, toggle branches & weekly milestones, then generate.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGenerator(false)}
              className="px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-200"
            >
              Close
            </button>
          </div>

          {/* Future Role Blueprint Presets */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              1. Pick a Researched Future Role Blueprint (or customize from scratch below)
            </div>
            <div className="auto-grid-sm gap-2">
              {FUTURE_ROLE_BLUEPRINTS.map((bp) => {
                const selected = selectedBlueprintId === bp.id;
                return (
                  <button
                    key={bp.id}
                    type="button"
                    onClick={() => applyBlueprint(bp)}
                    className={`p-3 rounded-xl border text-left transition-colors space-y-1 ${
                      selected
                        ? 'accent-border accent-soft-bg'
                        : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                    }`}
                  >
                    <div className="text-[10px] font-mono-num text-slate-500 dark:text-slate-400">
                      {bp.horizon}
                    </div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 leading-snug">
                      {bp.roleTitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Core Course Inputs */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Course Topic or Future Role
              </label>
              <input
                type="text"
                required
                value={genTopic}
                onChange={(e) => setGenTopic(e.target.value)}
                placeholder="e.g. Forward Deployed Engineer (FDE), AI Evals, Kubernetes..."
                className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Depth Level
              </label>
              <select
                value={genLevel}
                onChange={(e) =>
                  setGenLevel(e.target.value as 'Beginner' | 'Intermediate' | 'Advanced')
                }
                className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
              >
                <option value="Beginner">Beginner</option>
                <option value="Intermediate">Mid-Level / Intermediate</option>
                <option value="Advanced">Pro / Expert</option>
              </select>
            </div>
            <div className="md:col-span-4">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                Goal / Real-World Pain Point Focus
              </label>
              <input
                type="text"
                value={genGoal}
                onChange={(e) => setGenGoal(e.target.value)}
                placeholder="e.g. Ship a client-ready FDE pilot + interview prep"
                className="w-full px-3.5 py-2 text-sm bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 accent-ring"
              />
            </div>
          </div>

          {/* Step 2: Mind Map vs Roadmap Interactive Customizer */}
          <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                2. Customize Your Syllabus Visually (Toggle Must-Know Branches & Roadmap Milestones)
              </span>
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setCustomizerMode('mindmap')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md ${
                    customizerMode === 'mindmap'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Network className="w-3.5 h-3.5" />
                  Mind Map View
                </button>
                <button
                  type="button"
                  onClick={() => setCustomizerMode('roadmap')}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md ${
                    customizerMode === 'roadmap'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  <Map className="w-3.5 h-3.5" />
                  Roadmap Timeline
                </button>
              </div>
            </div>

            {customizerMode === 'mindmap' ? (
              <div className="space-y-3">
                <div className="auto-grid gap-3">
                  {customBranches.map((br) => (
                    <div
                      key={br.id}
                      className={`p-3.5 rounded-xl border space-y-2.5 transition-opacity ${
                        br.enabled
                          ? 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                          : 'bg-slate-50/40 dark:bg-slate-900/30 border-slate-200/60 dark:border-slate-800/60 opacity-60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={br.enabled}
                            onChange={() =>
                              setCustomBranches((prev) =>
                                prev.map((item) =>
                                  item.id === br.id ? { ...item, enabled: !item.enabled } : item
                                )
                              )
                            }
                            className="rounded border-slate-300"
                          />
                          <span>{br.branch}</span>
                        </label>
                        <button
                          type="button"
                          onClick={() =>
                            setCustomBranches((prev) =>
                              prev.map((item) =>
                                item.id === br.id ? { ...item, mustKnow: !item.mustKnow } : item
                              )
                            )
                          }
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border ${
                            br.mustKnow
                              ? 'border-emerald-300 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40'
                              : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {br.mustKnow ? 'Must-Know' : 'Optional'}
                        </button>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {br.topics.map((tp, tIdx) => (
                          <button
                            key={tIdx}
                            type="button"
                            onClick={() =>
                              setCustomBranches((prev) =>
                                prev.map((item) =>
                                  item.id === br.id
                                    ? {
                                        ...item,
                                        topics: item.topics.map((sub, sIdx) =>
                                          sIdx === tIdx ? { ...sub, enabled: !sub.enabled } : sub
                                        ),
                                      }
                                    : item
                                )
                              )
                            }
                            className={`px-2.5 py-1 text-[11px] rounded-md border transition-colors ${
                              tp.enabled && br.enabled
                                ? 'accent-border accent-soft-bg accent-text font-medium'
                                : 'border-slate-200 dark:border-slate-700 text-slate-400 line-through'
                            }`}
                          >
                            {tp.label}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1.5 pt-1">
                        <input
                          type="text"
                          value={newTopicInputs[br.id] || ''}
                          onChange={(e) =>
                            setNewTopicInputs((prev) => ({ ...prev, [br.id]: e.target.value }))
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleAddTopicToBranch(br.id);
                            }
                          }}
                          placeholder="Add sub-topic node..."
                          className="flex-1 px-2.5 py-1 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddTopicToBranch(br.id)}
                          className="px-2 py-1 text-xs font-medium rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add New Branch */}
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    value={newBranchName}
                    onChange={(e) => setNewBranchName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomBranch();
                      }
                    }}
                    placeholder="Add a custom Mind Map branch (e.g. HIPAA Compliance, Rust Edge Runtime)..."
                    className="flex-1 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomBranch}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Mind Map Branch
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {customWeeks.map((wk, idx) => (
                  <div
                    key={idx}
                    className={`p-3 rounded-xl border grid grid-cols-1 sm:grid-cols-12 gap-2 items-center ${
                      wk.enabled
                        ? 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                        : 'opacity-55 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <label className="sm:col-span-2 inline-flex items-center gap-2 text-xs font-mono-num font-semibold text-slate-900 dark:text-slate-100">
                      <input
                        type="checkbox"
                        checked={wk.enabled}
                        onChange={() =>
                          setCustomWeeks((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, enabled: !item.enabled } : item
                            )
                          )
                        }
                      />
                      {wk.week}
                    </label>
                    <input
                      type="text"
                      value={wk.milestone}
                      onChange={(e) =>
                        setCustomWeeks((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, milestone: e.target.value } : item
                          )
                        )
                      }
                      className="sm:col-span-4 px-2.5 py-1.5 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                    />
                    <input
                      type="text"
                      value={wk.deliverable}
                      onChange={(e) =>
                        setCustomWeeks((prev) =>
                          prev.map((item, i) =>
                            i === idx ? { ...item, deliverable: e.target.value } : item
                          )
                        )
                      }
                      className="sm:col-span-6 px-2.5 py-1.5 text-xs bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                    />
                  </div>
                ))}
              </div>
            )}
          </div>

          {genError && <p className="text-xs text-rose-600 dark:text-rose-400">{genError}</p>}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="submit"
              disabled={genLoading || !genTopic.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-50 min-h-[40px]"
            >
              {genLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Building AI Syllabus & Projects…
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  Generate Full AI Course From Mind Map
                </>
              )}
            </button>
            <button
              type="button"
              disabled={genLoading || !genTopic.trim()}
              onClick={handleBuildInstantBlueprintCourse}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 min-h-[40px]"
            >
              <Network className="w-3.5 h-3.5" />
              Create Instant Course From Selected Branches
            </button>
          </div>
        </form>
      )}

      {/* Skill Level Filter Tabs (Beginner, Mid-Level / Intermediate, Pro / Expert) */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: 'All', label: `All Levels (${levelCounts.All})` },
              { id: 'Beginner', label: `Beginner (${levelCounts.Beginner})` },
              { id: 'Intermediate', label: `Mid-Level / Intermediate (${levelCounts.Intermediate})` },
              { id: 'Advanced', label: `Pro / Expert (${levelCounts.Advanced})` },
            ] as { id: CourseLevelFilter; label: string }[]
          ).map((lvl) => (
            <button
              key={lvl.id}
              type="button"
              onClick={() => setLevelFilter(lvl.id)}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
                levelFilter === lvl.id
                  ? 'accent-bg text-white border-transparent shadow-xs'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
              }`}
            >
              {lvl.label}
            </button>
          ))}
        </div>

        {/* Category Filter */}
        <div className="flex flex-wrap items-center gap-2">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap ${
                categoryFilter === cat
                  ? 'accent-border accent-soft-bg accent-text'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] text-slate-600 dark:text-slate-400'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Course Cards */}
      {filteredCourses.length === 0 ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-8 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No courses match this skill level and category combination.
          </p>
          <button
            type="button"
            onClick={() => {
              setLevelFilter('All');
              setCategoryFilter('All');
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white accent-bg rounded-lg"
          >
            Reset Filters
          </button>
        </div>
      ) : (
      <div className="auto-grid gap-4">
        {filteredCourses.map((course) => {
          const prog = getCourseProgress(course);
          return (
            <div
              key={course.id}
              className="min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[10px] font-semibold ${LEVEL_META[course.level].badgeClass}`}
                    >
                      {LEVEL_META[course.level].shortLabel}
                    </span>
                    <span>
                      {course.category}
                      {course.isCustom ? ' · Custom' : ''}
                    </span>
                  </div>
                  <span className="font-mono-num">
                    {course.estimatedHours} · {prog.total} lessons
                  </span>
                </div>

                <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                  {course.title}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {course.subtitle}
                </p>

                <div className="space-y-1 pt-1">
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono-num">
                    <span>Progress</span>
                    <span>
                      {prog.done}/{prog.total} lessons ({prog.pct}%)
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full accent-bg transition-all"
                      style={{ width: `${prog.pct}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  {course.projects.length} capstone project{course.projects.length === 1 ? '' : 's'} · Free AI or Self-Coded
                </span>

                <div className="flex items-center gap-2">
                  {course.isCustom && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomCourse(course.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg"
                      title="Delete custom course"
                      aria-label="Delete custom course"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCourseId(course.id);
                      setReaderTab('lessons');
                      setActiveLessonId(course.modules[0]?.lessons[0]?.id || null);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white accent-bg rounded-lg whitespace-nowrap"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    {prog.done > 0 ? 'Continue Course' : 'Start Learning'}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}
    </div>
  );
}
