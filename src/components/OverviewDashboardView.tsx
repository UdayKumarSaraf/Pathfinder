import React, { useId, useMemo, useState } from 'react';
import {
  Brain,
  LayoutGrid,
  Network,
  CalendarRange,
  CheckSquare,
  GraduationCap,
  FolderGit2,
  Globe,
  FileSearch,
  Radio,
  Wind,
  ArrowRight,
  Star,
  AlertTriangle,
  CheckCircle2,
  Circle,
  Download,
  Activity,
  Target,
  Layers,
  TrendingUp,
  Clock,
  Sparkles,
  BookOpen,
  UserCircle2,
  Mail,
  Link2,
  Shield,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Settings2,
  FileUp,
  Search,
  ListChecks,
  Compass,
  FolderOpen,
  Lock,
} from 'lucide-react';
import {
  COACH_TONE_META,
  DOMAIN_META,
  FRAMEWORK_META,
  WorkspaceProfile,
  WorkspaceView,
} from '../types';
import { CURATED_COURSES } from '../data/coursesCatalog';
import { TOTAL_SECURITY_LESSONS } from '../data/wellKeptSecretsData';
import { downloadTextFile } from '../utils/workspaceHelpers';
import {
  computeWorkspaceGoalAudit,
  FeatureCompletionStatus,
  GoalStageId,
} from '../utils/goalStatusEngine';
import {
  applyAllMilestonesToProfile,
  applyAllMindMapBranchesToProfile,
  applyAllTaskSuggestionsToProfile,
  applyTrackerRowSuggestionToProfile,
  buildResumeInterlinkBundle,
  buildWorkspaceFieldsPatchFromResume,
  updateInterlinkSettings,
} from '../utils/resumeInterlink';

interface OverviewDashboardViewProps {
  profile: WorkspaceProfile;
  allProfiles: WorkspaceProfile[];
  onNavigateView: (view: WorkspaceView) => void;
  onSelectProfile: (id: string) => void;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onOpenWizard?: () => void;
  onRenameProfile?: (id: string, nextName: string) => void;
  onDeleteProfile?: (id: string) => void;
  onOpenSettings?: () => void;
  onOpenProjectDocs?: () => void;
  projectDocsLocked?: boolean;
}

interface FeatureCardItem {
  view: WorkspaceView;
  title: string;
  description: string;
  metric: string;
  progressPct: number;
  icon: React.ReactNode;
}

interface WorkspaceScoreBreakdown {
  overallScore: number;
  taskPct: number;
  roadmapPct: number;
  mustKnowRoadmapPct: number;
  learningPct: number;
  portfolioPct: number;
  interviewRiskPct: number;
  completedTasks: number;
  totalTasks: number;
  doneMilestones: number;
  totalMilestones: number;
  mustKnowDone: number;
  mustKnowTotal: number;
  openRisks: number;
  totalRisks: number;
  completedLessons: number;
  totalLessons: number;
  projectCount: number;
  deployedProjects: number;
  portfolioCount: number;
  interviewCount: number;
  avgInterviewScore: number | null;
}

function computeWorkspaceMetrics(profile: WorkspaceProfile): WorkspaceScoreBreakdown {
  const totalTasks = profile.tasks.length;
  const completedTasks = profile.tasks.filter((t) => t.completed).length;
  const taskPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  const allMilestones = profile.roadmapPhases.flatMap((p) => p.milestones);
  const totalMilestones = allMilestones.length;
  const doneMilestones = allMilestones.filter((m) => m.completed).length;
  const roadmapPct = totalMilestones > 0 ? Math.round((doneMilestones / totalMilestones) * 100) : 0;

  const mustKnowMilestones = allMilestones.filter((m) => m.importance === 'must-know');
  const mustKnowTotal = mustKnowMilestones.length;
  const mustKnowDone = mustKnowMilestones.filter((m) => m.completed).length;
  const mustKnowRoadmapPct =
    mustKnowTotal > 0 ? Math.round((mustKnowDone / mustKnowTotal) * 100) : roadmapPct;

  const allCourses = [...CURATED_COURSES, ...(profile.customCourses || [])];
  const totalLessons = allCourses.reduce(
    (sum, c) => sum + c.modules.reduce((mSum, m) => mSum + m.lessons.length, 0),
    0
  );
  const completedLessons = profile.completedLessonIds?.length || 0;
  const learningPct =
    totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0;

  const projects = profile.projects || [];
  const projectCount = projects.length;
  const deployedProjects = projects.filter(
    (p) => p.status === 'deployed' || p.status === 'ready'
  ).length;
  const portfolioCount = profile.savedPortfolio?.caseStudies.length || 0;
  const portfolioPct = Math.min(
    100,
    Math.round(
      (Math.min(projectCount, 3) / 3) * 50 +
        (Math.min(deployedProjects, 2) / 2) * 25 +
        (Math.min(portfolioCount, 2) / 2) * 25
    )
  );

  const totalRisks = profile.blindSpots.length;
  const openRisks = profile.blindSpots.filter((b) => !b.addressed).length;
  const riskMitigationPct =
    totalRisks > 0 ? Math.round(((totalRisks - openRisks) / totalRisks) * 100) : 0;

  const reports = profile.interviewReports || [];
  const interviewCount = reports.length;
  const avgInterviewScore =
    interviewCount > 0
      ? Math.round(reports.reduce((acc, r) => acc + (r.readinessScore || 0), 0) / interviewCount)
      : null;

  const interviewRiskPct =
    avgInterviewScore !== null && totalRisks > 0
      ? Math.round(avgInterviewScore * 0.65 + riskMitigationPct * 0.35)
      : avgInterviewScore !== null
        ? avgInterviewScore
        : totalRisks > 0
          ? riskMitigationPct
          : 0;

  // Weighted Overall Readiness Score (0-100)
  const overallScore = Math.round(
    taskPct * 0.3 +
      roadmapPct * 0.25 +
      portfolioPct * 0.2 +
      learningPct * 0.1 +
      interviewRiskPct * 0.15
  );

  return {
    overallScore,
    taskPct,
    roadmapPct,
    mustKnowRoadmapPct,
    learningPct,
    portfolioPct,
    interviewRiskPct,
    completedTasks,
    totalTasks,
    doneMilestones,
    totalMilestones,
    mustKnowDone,
    mustKnowTotal,
    openRisks,
    totalRisks,
    completedLessons,
    totalLessons,
    projectCount,
    deployedProjects,
    portfolioCount,
    interviewCount,
    avgInterviewScore,
  };
}

function RadialProgressGauge({
  value,
  size = 118,
  stroke = 10,
  label,
}: {
  value: number;
  size?: number;
  stroke?: number;
  label: string;
}) {
  const gradId = useId();
  const clamped = Math.max(0, Math.min(100, value));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const gradStart = clamped >= 75 ? '#34d399' : '#ff944d';
  const gradEnd = clamped >= 75 ? '#059669' : '#ff4155';

  return (
    <div
      className="neo-dial-bezel relative inline-flex items-center justify-center rounded-full p-2 shrink-0"
      style={{ width: size + 16, height: size + 16 }}
    >
      <div
        className="neo-dial-well relative inline-flex items-center justify-center rounded-full"
        style={{ width: size, height: size }}
      >
        <svg width={size} height={size} className="-rotate-90">
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor={gradStart} />
              <stop offset="100%" stopColor={gradEnd} />
            </linearGradient>
          </defs>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={stroke}
            className="text-slate-200/80 dark:text-slate-800"
          />
          {clamped > 0 && (
            <circle
              cx={size / 2}
              cy={size / 2}
              r={radius}
              fill="none"
              stroke={`url(#${gradId})`}
              strokeWidth={stroke}
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={dashOffset}
              className="transition-all duration-500"
            />
          )}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="font-mono-num text-xl font-bold text-slate-900 dark:text-slate-100">
            {clamped}%
          </span>
          <span className="text-[10px] font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {label}
          </span>
        </div>
      </div>
    </div>
  );
}

export function OverviewDashboardView({
  profile,
  allProfiles,
  onNavigateView,
  onSelectProfile,
  onUpdateProfile,
  onOpenWizard,
  onRenameProfile,
  onDeleteProfile,
  onOpenSettings,
  onOpenProjectDocs,
  projectDocsLocked = false,
}: OverviewDashboardViewProps) {
  const [dashboardTab, setDashboardTab] = useState<'monitor' | 'status-ledger' | 'directory'>(
    'monitor'
  );
  const [scopeMode, setScopeMode] = useState<'active' | 'all'>('active');
  const [ledgerStageFilter, setLedgerStageFilter] = useState<'all' | GoalStageId>('all');
  const [ledgerStatusFilter, setLedgerStatusFilter] = useState<
    'all' | 'needs-action' | FeatureCompletionStatus
  >('all');
  const [ledgerQuery, setLedgerQuery] = useState('');
  const [renamingWsId, setRenamingWsId] = useState<string | null>(null);
  const [renamingWsName, setRenamingWsName] = useState<string>('');
  const [confirmDeleteWsId, setConfirmDeleteWsId] = useState<string | null>(null);

  const commitWorkspaceRename = (id: string) => {
    const trimmed = renamingWsName.trim();
    if (trimmed && onRenameProfile) {
      onRenameProfile(id, trimmed);
    }
    setRenamingWsId(null);
  };

  const metrics = useMemo(() => computeWorkspaceMetrics(profile), [profile]);
  const goalAudit = useMemo(() => computeWorkspaceGoalAudit(profile), [profile]);

  const filteredLedgerFeatures = useMemo(() => {
    const q = ledgerQuery.trim().toLowerCase();
    return goalAudit.features.filter((item) => {
      if (ledgerStageFilter !== 'all' && item.stage !== ledgerStageFilter) return false;
      if (ledgerStatusFilter === 'needs-action' && item.progressPct >= 100) return false;
      if (
        ledgerStatusFilter !== 'all' &&
        ledgerStatusFilter !== 'needs-action' &&
        item.status !== ledgerStatusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.areaSummary.toLowerCase().includes(q) ||
        item.whereYouAre.toLowerCase().includes(q) ||
        item.toReach100.toLowerCase().includes(q)
      );
    });
  }, [goalAudit.features, ledgerStageFilter, ledgerStatusFilter, ledgerQuery]);

  const allProfilesBreakdown = useMemo(
    () =>
      allProfiles.map((p) => ({
        profile: p,
        metrics: computeWorkspaceMetrics(p),
        goalAudit: computeWorkspaceGoalAudit(p),
      })),
    [allProfiles]
  );

  const rollupTotals = useMemo(() => {
    const count = allProfilesBreakdown.length || 1;
    const avgScore = Math.round(
      allProfilesBreakdown.reduce((s, x) => s + x.metrics.overallScore, 0) / count
    );
    const avgGoalScore = Math.round(
      allProfilesBreakdown.reduce((s, x) => s + x.goalAudit.overallPct, 0) / count
    );
    const totalCompletedFeatures = allProfilesBreakdown.reduce(
      (s, x) => s + x.goalAudit.completedCount,
      0
    );
    const totalTasks = allProfilesBreakdown.reduce((s, x) => s + x.metrics.totalTasks, 0);
    const completedTasks = allProfilesBreakdown.reduce((s, x) => s + x.metrics.completedTasks, 0);
    const totalMilestones = allProfilesBreakdown.reduce((s, x) => s + x.metrics.totalMilestones, 0);
    const doneMilestones = allProfilesBreakdown.reduce((s, x) => s + x.metrics.doneMilestones, 0);
    const openRisks = allProfilesBreakdown.reduce((s, x) => s + x.metrics.openRisks, 0);
    const projects = allProfilesBreakdown.reduce((s, x) => s + x.metrics.projectCount, 0);
    const interviews = allProfilesBreakdown.reduce((s, x) => s + x.metrics.interviewCount, 0);
    const reframes = allProfiles.reduce((s, p) => s + p.brainDumpHistory.length, 0);
    return {
      avgScore,
      avgGoalScore,
      totalCompletedFeatures,
      totalTasks,
      completedTasks,
      totalMilestones,
      doneMilestones,
      openRisks,
      projects,
      interviews,
      reframes,
    };
  }, [allProfiles, allProfilesBreakdown]);

  // Priority Matrix quadrant distribution for visual monitoring
  const matrixDistribution = useMemo(() => {
    const pending = profile.tasks.filter((t) => !t.completed);
    const quickWins = pending.filter((t) => t.impact >= 7 && t.speed >= 7).length;
    const strategicBets = pending.filter((t) => t.impact >= 7 && t.speed < 7).length;
    const fillIns = pending.filter((t) => t.impact < 7 && t.speed >= 7).length;
    const defer = pending.filter((t) => t.impact < 7 && t.speed < 7).length;
    return [
      { label: 'High-Impact Quick Wins', count: quickWins, color: 'bg-emerald-500' },
      { label: 'Major Strategic Bets', count: strategicBets, color: 'bg-indigo-500' },
      { label: 'Fast Fill-Ins', count: fillIns, color: 'bg-amber-500' },
      { label: 'Low Priority / Defer', count: defer, color: 'bg-slate-400' },
    ];
  }, [profile.tasks]);

  // Top actionable tasks for quick check-off directly from the personal dashboard
  const focusQueue = useMemo(() => {
    const pinned = profile.tasks.filter((t) => t.pinnedToday && !t.completed);
    const highLeverage = profile.tasks
      .filter((t) => !t.completed && !t.pinnedToday)
      .sort((a, b) => b.impact + b.speed - (a.impact + a.speed));
    return [...pinned, ...highLeverage].slice(0, 5);
  }, [profile.tasks]);

  // Dynamic Attention Alerts / Next Best Actions computed from live workspace state
  const attentionAlerts = useMemo(() => {
    const alerts: {
      id: string;
      severity: 'high' | 'medium' | 'info';
      title: string;
      detail: string;
      ctaLabel: string;
      targetView: WorkspaceView;
    }[] = [];

    if (!profile.refinedProblemStatement?.trim()) {
      alerts.push({
        id: 'missing-north-star',
        severity: 'high',
        title: 'North Star Objective is empty',
        detail: 'Define your personalized goal or run a Brain Dump reframe to anchor all AI recommendations.',
        ctaLabel: 'Add Statement',
        targetView: 'brain-dump',
      });
    }
    if (metrics.openRisks > 0) {
      alerts.push({
        id: 'open-blind-spots',
        severity: 'high',
        title: `${metrics.openRisks} unaddressed blind spot${metrics.openRisks > 1 ? 's' : ''}`,
        detail: 'Review open risk mitigations or convert critical blockers into scored Priority Matrix tasks.',
        ctaLabel: 'Review Risks',
        targetView: 'brain-dump',
      });
    }
    if (metrics.mustKnowTotal > 0 && metrics.mustKnowDone < metrics.mustKnowTotal) {
      const remaining = metrics.mustKnowTotal - metrics.mustKnowDone;
      alerts.push({
        id: 'must-know-milestones',
        severity: 'medium',
        title: `${remaining} Must-Know roadmap milestone${remaining > 1 ? 's' : ''} remaining`,
        detail: 'Focus on non-negotiable role essentials first to stay ahead of your deadline.',
        ctaLabel: 'Open Roadmap',
        targetView: 'roadmap',
      });
    }
    if (metrics.interviewCount === 0) {
      alerts.push({
        id: 'no-interviews',
        severity: 'info',
        title: 'No mock or scenario interview logged yet',
        detail: 'Run a real-time scenario round to benchmark your readiness score and STAR answers.',
        ctaLabel: 'Start Interview',
        targetView: 'interview',
      });
    }
    if (metrics.projectCount === 0 || metrics.portfolioCount === 0) {
      alerts.push({
        id: 'portfolio-proof',
        severity: 'info',
        title: 'Publish proof-of-work to Portfolio Studio',
        detail: 'Build or customize a project and link it to your portfolio for recruiter-ready case studies.',
        ctaLabel: 'Open Projects',
        targetView: 'projects',
      });
    }

    return alerts.slice(0, 4);
  }, [profile.refinedProblemStatement, metrics]);

  const handleToggleQuickTask = (taskId: string) => {
    onUpdateProfile((prev) => ({
      ...prev,
      tasks: prev.tasks.map((t) => (t.id === taskId ? { ...t, completed: !t.completed } : t)),
      updatedAt: new Date().toISOString(),
    }));
  };

  const handleExportProgressReport = () => {
    const lines = [
      `# ${profile.name} — Full Goal & Workspace Readiness Report`,
      '',
      `- **Generated**: ${new Date().toLocaleString()}`,
      `- **Domain**: ${DOMAIN_META[profile.domain].label}`,
      `- **Target Role**: ${profile.targetRole || 'Not specified'}`,
      `- **Target Deadline**: ${profile.targetDeadline?.trim() || 'Not set'}`,
      `- **Overall Goal Readiness**: ${goalAudit.overallPct}% (${goalAudit.completedCount}/${goalAudit.totalFeatures} features at 100%)`,
      `- **Current Focus Phase**: ${goalAudit.phaseHeadline}`,
      '',
      '## 4-Stage Execution Pipeline',
      ...goalAudit.stages.map(
        (s) =>
          `- **${s.orderLabel} · ${s.title}**: ${s.progressPct}% (${s.completedCount}/${s.totalCount} modules complete)`
      ),
      '',
      '## All-Module Status & Next Actions for 100%',
      ...goalAudit.features.map(
        (f) =>
          `- **${f.title}** [${f.progressPct}%]: Where you are: ${f.whereYouAre} | For 100%: ${f.toReach100}`
      ),
      '',
      '## Roadmap Phase Breakdown',
      ...profile.roadmapPhases.map((phase) => {
        const done = phase.milestones.filter((m) => m.completed).length;
        return `- **${phase.timeframe} — ${phase.title}**: ${done}/${phase.milestones.length} milestones complete`;
      }),
      '',
      '## Next Priority Tasks',
      ...(focusQueue.length > 0
        ? focusQueue.map(
            (t) => `- [ ] ${t.title} (Impact ${t.impact}/10 · Speed ${t.speed}/10 · ${t.effort})`
          )
        : ['- All tasks completed!']),
    ];
    downloadTextFile(
      `${profile.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-progress-report.md`,
      lines.join('\n'),
      'text/markdown;charset=utf-8'
    );
  };

  const mustKnowNodes = profile.mindMapNodes.filter((n) => n.importance === 'must-know').length;
  const totalCourses = CURATED_COURSES.length + (profile.customCourses?.length || 0);

  const groups: { title: string; subtitle: string; items: FeatureCardItem[] }[] = [
    {
      title: '1. Plan & Map',
      subtitle: 'Turn raw thoughts into a prioritized roadmap and deep-dive topic map.',
      items: [
        {
          view: 'brain-dump',
          title: 'Brain Dump & Reframer',
          description: 'Multi-mode capture, voice dictation, blind-spot triage, and searchable Reframe Log.',
          metric: `${profile.brainDumpHistory.length} logs · ${metrics.openRisks} open risks`,
          progressPct:
            metrics.totalRisks > 0
              ? Math.round(((metrics.totalRisks - metrics.openRisks) / metrics.totalRisks) * 100)
              : profile.brainDumpHistory.length > 0
                ? 100
                : 0,
          icon: <Brain className="w-4 h-4" />,
        },
        {
          view: 'matrix',
          title: 'Priority Matrix',
          description: 'Score and triage tasks by Impact vs. Speed, Eisenhower, or the 1-3-5 Daily Rule.',
          metric: `${metrics.completedTasks}/${metrics.totalTasks} done`,
          progressPct: metrics.taskPct,
          icon: <LayoutGrid className="w-4 h-4" />,
        },
        {
          view: 'mind-map',
          title: 'Interactive Mind Map',
          description: 'Click any node for embedded deep-dive study guides or open its full dedicated Study Page.',
          metric: `${profile.mindMapNodes.length} nodes · ${mustKnowNodes} must-know`,
          progressPct: Math.min(100, Math.round((profile.mindMapNodes.length / 20) * 100)),
          icon: <Network className="w-4 h-4" />,
        },
        {
          view: 'roadmap',
          title: 'Execution Roadmap',
          description: 'Custom week-by-week timeline tailored to your role & skills with Must-Know essentials.',
          metric: `${metrics.doneMilestones}/${metrics.totalMilestones} milestones`,
          progressPct: metrics.roadmapPct,
          icon: <CalendarRange className="w-4 h-4" />,
        },
        {
          view: 'daily-focus',
          title: 'Daily Focus & Tracker',
          description: 'Execute Today’s Top Priorities and manage your custom execution table or Kanban board.',
          metric: `${profile.tracker.rows.length} tracked rows`,
          progressPct: Math.min(100, profile.tracker.rows.length * 15),
          icon: <CheckSquare className="w-4 h-4" />,
        },
      ],
    },
    {
      title: '2. Learn, Build & Deploy',
      subtitle: 'Master structured courses, build projects with free AI or your own code, and push to Git.',
      items: [
        {
          view: 'courses',
          title: 'Courses & Learning Hub',
          description: 'Detailed lessons, code examples, quick checks, and dual-mode capstone projects.',
          metric: `${totalCourses} courses · ${metrics.completedLessons} lessons done`,
          progressPct: metrics.learningPct,
          icon: <GraduationCap className="w-4 h-4" />,
        },
        {
          view: 'well-kept-secrets',
          title: 'Well-Kept Secrets Lab (Paid & Admin)',
          description: 'Interactive visual cryptography & cybersecurity course: 14 chapters, 80 animated lessons & 7 live sandboxes.',
          metric: `${(profile.completedSecretLessonIds || []).length}/${TOTAL_SECURITY_LESSONS} lessons mastered`,
          progressPct: Math.round(
            (((profile.completedSecretLessonIds || []).length || 0) / TOTAL_SECURITY_LESSONS) * 100
          ),
          icon: <Shield className="w-4 h-4" />,
        },
        {
          view: 'projects',
          title: 'Project Studio & Git Deploy',
          description: 'Customize templates or create projects, edit files, and deploy to GitHub/GitLab/Bitbucket.',
          metric: `${metrics.projectCount} projects`,
          progressPct: Math.min(100, metrics.projectCount * 35),
          icon: <FolderGit2 className="w-4 h-4" />,
        },
        {
          view: 'portfolio',
          title: 'Portfolio Studio',
          description: 'Curate case studies synced from your projects, preview live, and export standalone HTML.',
          metric: `${metrics.portfolioCount} case studies`,
          progressPct: Math.min(100, metrics.portfolioCount * 40),
          icon: <Globe className="w-4 h-4" />,
        },
      ],
    },
    {
      title: '3. Career, Live Interviews & Mindset',
      subtitle: 'Optimize your career profile & resumes, practice real-time scenario rounds, and stay calm under pressure.',
      items: [
        {
          view: 'profile',
          title: 'Career Profile & AI Resume Studio',
          description: 'Manage full profile details, multiple resumes & cover letters, role optimization, and JD-tailored AI Resume Builder with Harvard & global standards.',
          metric: `${profile.careerProfileHub?.documents?.length || 0} docs · ${profile.careerProfileHub?.tailoredResumes?.length || 0} tailored`,
          progressPct: Math.min(
            100,
            ((profile.careerProfileHub?.documents?.length || 0) > 0 ? 50 : 0) +
              (profile.careerProfileHub?.details?.headline ? 25 : 0) +
              ((profile.careerProfileHub?.tailoredResumes?.length || 0) > 0 ? 25 : 0)
          ),
          icon: <UserCircle2 className="w-4 h-4" />,
        },
        {
          view: 'ats',
          title: 'ATS Scanner & Outreach',
          description: 'Check live resume keyword coverage and generate tailored cover letters and recruiter notes.',
          metric: profile.atsVault ? `${profile.atsVault.region.split(' ')[0]} vault` : 'Not scanned yet',
          progressPct: profile.atsVault ? 100 : 0,
          icon: <FileSearch className="w-4 h-4" />,
        },
        {
          view: 'google-workspace',
          title: 'Google Workspace Suite',
          description: 'Sync Google Tasks, Keep Cloud Notes, Docs, Slides, Meet, Chat, Gmail, and Google Sheets.',
          metric:
            goalAudit.features.find((f) => f.id === 'google-workspace')?.whereYouAre ||
            'Personal & B2B Team Suite',
          progressPct:
            goalAudit.features.find((f) => f.id === 'google-workspace')?.progressPct ?? 0,
          icon: <Mail className="w-4 h-4" />,
        },
        {
          view: 'interview',
          title: 'Real-Time Scenario Interviews',
          description: 'Live escalating stakeholder scenarios with countdown timers, voice input, and STAR rewrites.',
          metric:
            metrics.avgInterviewScore !== null
              ? `${metrics.interviewCount} reports · Avg ${metrics.avgInterviewScore}%`
              : `${metrics.interviewCount} reports`,
          progressPct: metrics.avgInterviewScore ?? 0,
          icon: <Radio className="w-4 h-4" />,
        },
        {
          view: 'mindset',
          title: 'Mindset & Visualization',
          description: 'Grounded affirmations, 2-minute visualization scripts, and soothing Web Audio soundscapes.',
          metric: `${profile.mindset?.affirmations.length || 0} affirmations`,
          progressPct: (profile.mindset?.affirmations.length || 0) > 0 ? 100 : 0,
          icon: <Wind className="w-4 h-4" />,
        },
      ],
    },
  ];

  const totalDirectoryPages = groups.reduce((acc, g) => acc + g.items.length, 0);

  const pillarBars = [
    {
      label: 'Task Execution',
      value: metrics.taskPct,
      detail: `${metrics.completedTasks}/${metrics.totalTasks} tasks`,
      color: 'bg-indigo-500',
      view: 'matrix' as WorkspaceView,
    },
    {
      label: 'Roadmap Milestones',
      value: metrics.roadmapPct,
      detail: `${metrics.doneMilestones}/${metrics.totalMilestones} milestones`,
      color: 'bg-emerald-500',
      view: 'roadmap' as WorkspaceView,
    },
    {
      label: 'Must-Know Essentials',
      value: metrics.mustKnowRoadmapPct,
      detail: `${metrics.mustKnowDone}/${metrics.mustKnowTotal} must-know`,
      color: 'bg-amber-500',
      view: 'roadmap' as WorkspaceView,
    },
    {
      label: 'Portfolio & Projects',
      value: metrics.portfolioPct,
      detail: `${metrics.projectCount} projects · ${metrics.portfolioCount} case studies`,
      color: 'bg-sky-500',
      view: 'projects' as WorkspaceView,
    },
    {
      label: 'Courses & Study',
      value: metrics.learningPct,
      detail: `${metrics.completedLessons}/${metrics.totalLessons} lessons`,
      color: 'bg-violet-500',
      view: 'courses' as WorkspaceView,
    },
    {
      label: 'Risks & Interview Prep',
      value: metrics.interviewRiskPct,
      detail:
        metrics.totalRisks === 0 && metrics.interviewCount === 0
          ? 'No risks or interviews yet'
          : `${metrics.openRisks} open risks · ${metrics.interviewCount} interviews`,
      color: 'bg-rose-500',
      view: 'interview' as WorkspaceView,
    },
  ];

  const interlinkBundle = useMemo(() => buildResumeInterlinkBundle(profile), [profile]);
  const [interlinkFeedback, setInterlinkFeedback] = useState<string | null>(null);

  const handleSyncAllFromDashboard = () => {
    const pendingTotal = interlinkBundle.pendingCounts.total;
    onUpdateProfile((prev) => {
      let next = prev;
      if (interlinkBundle.settings.syncProfileFields && interlinkBundle.primaryResume?.content) {
        const patch = buildWorkspaceFieldsPatchFromResume(
          next,
          interlinkBundle.primaryResume.content,
          interlinkBundle.effectiveTargetRole
        );
        next = { ...next, ...patch };
      }
      next = applyAllTaskSuggestionsToProfile(next, interlinkBundle.suggestedTasks);
      next = applyAllMilestonesToProfile(next, interlinkBundle.suggestedMilestones);
      for (const row of interlinkBundle.suggestedTrackerRows) {
        if (!row.alreadyAdded) {
          next = applyTrackerRowSuggestionToProfile(next, row);
        }
      }
      next = applyAllMindMapBranchesToProfile(next, interlinkBundle.suggestedMindMapBranches);
      return updateInterlinkSettings(next, { lastSyncedAt: new Date().toISOString() });
    });
    setInterlinkFeedback(
      pendingTotal > 0
        ? `Synced ${pendingTotal} resume-linked suggestion(s) across Matrix, Roadmap, Tracker & Mind Map without overwriting custom entries.`
        : 'All resume-linked suggestions are already synced across your workspace.'
    );
    window.setTimeout(() => setInterlinkFeedback(null), 3500);
  };

  return (
    <div className="space-y-6">
      {/* ==================== TOP HEADER & VIEW SWITCHER ==================== */}
      <section className="cq-panel bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-5 min-w-0">
            <RadialProgressGauge
              value={scopeMode === 'all' ? rollupTotals.avgGoalScore : goalAudit.overallPct}
              label="Goal Ready"
            />
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold accent-text uppercase tracking-wide">
                  Goal &amp; Status Command Center
                </span>
                <span aria-hidden="true">·</span>
                <span>{DOMAIN_META[profile.domain].label}</span>
                {profile.targetDeadline?.trim() && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">Deadline: {profile.targetDeadline}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span>{COACH_TONE_META[profile.preferences.coachTone].shortLabel} Coach</span>
              </div>
              <h1 className="font-display fluid-h1 font-bold tracking-tight text-slate-900 dark:text-slate-100 break-words">
                {scopeMode === 'all'
                  ? `All Workspaces Rollup (${allProfiles.length})`
                  : profile.name}
              </h1>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2 max-w-2xl">
                {scopeMode === 'all'
                  ? `Monitoring execution health across ${allProfiles.length} workspaces, ${rollupTotals.totalTasks} tasks, ${rollupTotals.totalMilestones} roadmap milestones, and ${rollupTotals.projects} projects.`
                  : profile.refinedProblemStatement ||
                    profile.rawProblem ||
                    'No North Star statement set yet. Visit Brain Dump & Reframer to define your target objective.'}
              </p>
              {scopeMode === 'active' && (
                <div className="flex flex-wrap items-center gap-2 pt-1 text-xs font-mono-num text-slate-600 dark:text-slate-300">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                    {goalAudit.completedCount}/{goalAudit.totalFeatures} at 100%
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{goalAudit.inProgressCount} in progress</span>
                  <span aria-hidden="true">·</span>
                  <span>{goalAudit.notStartedCount} not started</span>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs">
              <button
                type="button"
                onClick={() => setScopeMode('active')}
                className={`px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                  scopeMode === 'active'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                Active Workspace
              </button>
              <button
                type="button"
                onClick={() => setScopeMode('all')}
                className={`px-2.5 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap ${
                  scopeMode === 'all'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-500'
                }`}
              >
                All ({allProfiles.length})
              </button>
            </div>

            {onOpenProjectDocs && (
              <button
                type="button"
                onClick={onOpenProjectDocs}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <FolderOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Project Docs (.zip)</span>
                {projectDocsLocked && <Lock className="w-3 h-3 text-amber-500 shrink-0" />}
              </button>
            )}

            <button
              type="button"
              onClick={handleExportProgressReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Export Report (.md)
            </button>
          </div>
        </div>

        {/* Where You Are & Fastest Path to 100% Banner */}
        {scopeMode === 'active' && (
          <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900 dark:text-slate-100">
                <Compass className="w-4 h-4 accent-text shrink-0" />
                <span>{goalAudit.phaseHeadline}</span>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                {goalAudit.phaseGuidance}
                {goalAudit.nextPrimaryAction && (
                  <>
                    {' '}
                    <strong className="text-slate-800 dark:text-slate-200">Next best move:</strong>{' '}
                    {goalAudit.nextPrimaryAction.toReach100}
                  </>
                )}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {goalAudit.nextPrimaryAction && (
                <button
                  type="button"
                  onClick={() => onNavigateView(goalAudit.nextPrimaryAction!.view)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold text-white accent-bg transition-colors whitespace-nowrap"
                >
                  <span>{goalAudit.nextPrimaryAction.nextCta}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setDashboardTab('status-ledger')}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                <ListChecks className="w-3.5 h-3.5 accent-text" />
                <span>All {goalAudit.totalFeatures} Statuses</span>
              </button>
            </div>
          </div>
        )}

        {/* Sub-view switcher: Command Center vs. All-Feature Status Ledger vs. Directory */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <div className="flex flex-wrap items-center gap-1">
            <button
              type="button"
              onClick={() => setDashboardTab('monitor')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                dashboardTab === 'monitor'
                  ? 'accent-soft-bg accent-text'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              Goal Command Center
            </button>
            <button
              type="button"
              onClick={() => setDashboardTab('status-ledger')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                dashboardTab === 'status-ledger'
                  ? 'accent-soft-bg accent-text'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              Full Status &amp; 100% Plan ({goalAudit.totalFeatures})
            </button>
            <button
              type="button"
              onClick={() => setDashboardTab('directory')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                dashboardTab === 'directory'
                  ? 'accent-soft-bg accent-text'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              All Workspace Pages ({totalDirectoryPages})
            </button>
          </div>
          <span className="hidden sm:inline text-[11px] font-mono-num text-slate-400">
            Framework: {FRAMEWORK_META[profile.preferences.prioritizationFramework].shortLabel} · Last updated{' '}
            {new Date(profile.updatedAt).toLocaleDateString()}
          </span>
        </div>
      </section>

      {/* ==================== RESUME-TO-WORKSPACE INTERLINK STATUS ==================== */}
      {scopeMode === 'active' && interlinkBundle.hasContext && (
        <section
          aria-label="Resume to Workspace Interlink"
          className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-3"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100">
                  <Link2 className="w-3.5 h-3.5 accent-text shrink-0" />
                  Resume-to-Workspace Interlink
                </span>
                <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                  {interlinkBundle.settings.autoSyncEnabled
                    ? 'Auto-suggestions active'
                    : 'Manual mode (paused)'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {interlinkBundle.primaryResume
                  ? `Linked Resume: ${interlinkBundle.primaryResume.title}`
                  : 'Linked Career Profile'}
                {interlinkBundle.effectiveTargetRole
                  ? ` · Target: ${interlinkBundle.effectiveTargetRole}`
                  : ''}
                {interlinkBundle.effectiveSkills.length > 0
                  ? ` · ${interlinkBundle.effectiveSkills.length} skills`
                  : ''}
                {interlinkBundle.gapSkills.length > 0
                  ? ` · ${interlinkBundle.gapSkills.length} gaps detected`
                  : ''}
                {interlinkBundle.lexiconAudit.wordCount > 0
                  ? ` · Verbs & Keywords: ${interlinkBundle.lexiconAudit.communicationScore}/100`
                  : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {interlinkBundle.settings.autoSyncEnabled &&
                interlinkBundle.pendingCounts.total > 0 && (
                  <button
                    type="button"
                    onClick={handleSyncAllFromDashboard}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg accent-bg text-white text-xs font-semibold hover:opacity-95 transition-opacity whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Sync All Pending ({interlinkBundle.pendingCounts.total})
                  </button>
                )}
              <button
                type="button"
                onClick={() =>
                  onUpdateProfile((prev) =>
                    updateInterlinkSettings(prev, {
                      autoSyncEnabled: !interlinkBundle.settings.autoSyncEnabled,
                    })
                  )
                }
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                {interlinkBundle.settings.autoSyncEnabled
                  ? 'Pause Auto-Suggestions'
                  : 'Enable Auto-Suggestions'}
              </button>
              <button
                type="button"
                onClick={() => onNavigateView('profile')}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
              >
                Profile Hub
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {interlinkFeedback && (
            <div className="text-xs text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg px-3 py-2">
              {interlinkFeedback}
            </div>
          )}

          {interlinkBundle.settings.autoSyncEnabled && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {(
                [
                  {
                    view: 'matrix' as WorkspaceView,
                    label: 'Priority Matrix',
                    pending: interlinkBundle.pendingCounts.matrix,
                    total: interlinkBundle.suggestedTasks.length,
                  },
                  {
                    view: 'roadmap' as WorkspaceView,
                    label: 'Execution Roadmap',
                    pending: interlinkBundle.pendingCounts.roadmap,
                    total: interlinkBundle.suggestedMilestones.length,
                  },
                  {
                    view: 'daily-focus' as WorkspaceView,
                    label: 'Daily Focus Tracker',
                    pending: interlinkBundle.pendingCounts.tracker,
                    total: interlinkBundle.suggestedTrackerRows.length,
                  },
                  {
                    view: 'mind-map' as WorkspaceView,
                    label: 'Mind Map',
                    pending: interlinkBundle.pendingCounts.mindMap,
                    total: interlinkBundle.suggestedMindMapBranches.length,
                  },
                ]
              ).map((slot) => (
                <button
                  key={slot.view}
                  type="button"
                  onClick={() => onNavigateView(slot.view)}
                  className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40 transition-colors"
                >
                  <div className="text-xs font-semibold text-slate-800 dark:text-slate-100 truncate">
                    {slot.label}
                  </div>
                  <div className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 mt-0.5">
                    {slot.pending > 0 ? `${slot.pending} ready` : `Synced (${slot.total})`}
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* ==================== TAB A: PERSONAL MONITORING ANALYTICS ==================== */}
      {dashboardTab === 'monitor' && (
        <div className="space-y-6">
          {/* 4-Stage Closed-Loop Execution Funnel (Core Idea of PathFinder Studio) */}
          {scopeMode === 'active' && (
            <section className="cq-panel bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="font-display fluid-h3 font-bold text-slate-900 dark:text-slate-100">
                    The 4-Stage Path to 100% Goal Execution
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 break-words">
                    How PathFinder Studio converts ambition into outcomes — click any stage to inspect its exact module checklist.
                  </p>
                </div>
                <span className="font-mono-num text-xs font-semibold accent-text shrink-0">
                  Overall: {goalAudit.overallPct}% Ready
                </span>
              </div>

              <div className="auto-grid-sm gap-3">
                {goalAudit.stages.map((stage) => (
                  <button
                    key={stage.id}
                    type="button"
                    onClick={() => {
                      setLedgerStageFilter(stage.id);
                      setLedgerStatusFilter('all');
                      setDashboardTab('status-ledger');
                    }}
                    className="text-left p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 hover:border-slate-300 dark:hover:border-slate-700 transition-colors flex flex-col justify-between gap-3 min-w-0"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-mono-num font-semibold accent-text">
                          {stage.orderLabel}
                        </span>
                        <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100">
                          {stage.progressPct}%
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100 break-words">
                        {stage.title}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed break-words">
                        {stage.purpose}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${
                            stage.progressPct >= 100 ? 'bg-emerald-500' : 'accent-bg'
                          }`}
                          style={{ width: `${stage.progressPct}%` }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                        <span>
                          {stage.completedCount}/{stage.totalCount} at 100%
                        </span>
                        <span className="accent-text font-sans font-semibold">
                          {stage.bottleneck ? 'Inspect gap →' : 'Complete ✓'}
                        </span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 4-Card Live KPI Row (All clickable to route to respective module) */}
          <section className="cq-panel auto-grid-sm gap-4">
            <button
              type="button"
              onClick={() => onNavigateView('matrix')}
              className="text-left bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-4 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Task Execution</span>
                <CheckSquare className="w-4 h-4 text-indigo-500" />
              </div>
              <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                {scopeMode === 'all'
                  ? `${rollupTotals.completedTasks}/${rollupTotals.totalTasks}`
                  : `${metrics.completedTasks}/${metrics.totalTasks}`}
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-indigo-500 rounded-full transition-all duration-300"
                  style={{
                    width: `${
                      scopeMode === 'all'
                        ? rollupTotals.totalTasks > 0
                          ? Math.round((rollupTotals.completedTasks / rollupTotals.totalTasks) * 100)
                          : 0
                        : metrics.taskPct
                    }%`,
                  }}
                />
              </div>
              <div className="text-[11px] text-slate-500 mt-1.5 flex items-center justify-between">
                <span>{profile.tasks.filter((t) => t.pinnedToday && !t.completed).length} pinned today</span>
                <span className="accent-text font-medium">Matrix →</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateView('roadmap')}
              className="text-left bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-4 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Roadmap Milestones</span>
                <CalendarRange className="w-4 h-4 text-emerald-500" />
              </div>
              <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                {scopeMode === 'all'
                  ? `${rollupTotals.doneMilestones}/${rollupTotals.totalMilestones}`
                  : `${metrics.doneMilestones}/${metrics.totalMilestones}`}
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-500 rounded-full transition-all duration-300"
                  style={{
                    width: `${
                      scopeMode === 'all'
                        ? rollupTotals.totalMilestones > 0
                          ? Math.round(
                              (rollupTotals.doneMilestones / rollupTotals.totalMilestones) * 100
                            )
                          : 0
                        : metrics.roadmapPct
                    }%`,
                  }}
                />
              </div>
              <div className="text-[11px] text-slate-500 mt-1.5 flex items-center justify-between">
                <span className="inline-flex items-center gap-1">
                  <Star className="w-3 h-3 text-amber-500" />
                  {metrics.mustKnowDone}/{metrics.mustKnowTotal} must-know
                </span>
                <span className="accent-text font-medium">Roadmap →</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateView('projects')}
              className="text-left bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-4 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Projects & Portfolio</span>
                <FolderGit2 className="w-4 h-4 text-sky-500" />
              </div>
              <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                {scopeMode === 'all' ? rollupTotals.projects : metrics.projectCount}
                <span className="text-sm font-normal text-slate-400 ml-1.5">builds</span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-sky-500 rounded-full transition-all duration-300"
                  style={{ width: `${metrics.portfolioPct}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500 mt-1.5 flex items-center justify-between">
                <span>{metrics.portfolioCount} portfolio case studies</span>
                <span className="accent-text font-medium">Studio →</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateView(metrics.openRisks > 0 ? 'brain-dump' : 'interview')}
              className="text-left bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-4 transition-colors"
            >
              <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                <span>Risks & Interviews</span>
                <Radio className="w-4 h-4 text-amber-500" />
              </div>
              <div className="font-mono-num text-2xl font-bold text-slate-900 dark:text-slate-100 mt-2">
                {scopeMode === 'all' ? rollupTotals.openRisks : metrics.openRisks}
                <span className="text-sm font-normal text-slate-400 ml-1.5">open risks</span>
              </div>
              <div className="mt-2 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-amber-500 rounded-full transition-all duration-300"
                  style={{ width: `${metrics.interviewRiskPct}%` }}
                />
              </div>
              <div className="text-[11px] text-slate-500 mt-1.5 flex items-center justify-between">
                <span>
                  {metrics.avgInterviewScore !== null
                    ? `Avg Interview: ${metrics.avgInterviewScore}%`
                    : `${scopeMode === 'all' ? rollupTotals.interviews : metrics.interviewCount} interviews logged`}
                </span>
                <span className="accent-text font-medium">Review →</span>
              </div>
            </button>
          </section>

          {/* 12-Col Main Analytics + Actionable Self-Monitoring Grid */}
          <section className="cq-panel grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT 7 COLS: Pillar Health + Roadmap Phase Progress + Matrix Load */}
            <div className="lg:col-span-7 min-w-0 space-y-6">
              {/* 6-Pillar Execution Health Chart */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Execution Health by Pillar
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Click any pillar to jump straight into that workflow.
                    </p>
                  </div>
                  <span className="font-mono-num text-xs font-semibold text-slate-700 dark:text-slate-200">
                    Composite: {metrics.overallScore}%
                  </span>
                </div>

                <div className="space-y-3">
                  {pillarBars.map((bar) => (
                    <button
                      key={bar.label}
                      type="button"
                      onClick={() => onNavigateView(bar.view)}
                      className="w-full text-left group space-y-1.5 p-2 -mx-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <div className="flex items-center justify-between text-xs gap-2">
                        <span className="font-medium text-slate-800 dark:text-slate-200 group-hover:accent-text">
                          {bar.label}
                        </span>
                        <span className="font-mono-num text-slate-500 dark:text-slate-400">
                          {bar.detail} · <strong className="text-slate-800 dark:text-slate-200">{bar.value}%</strong>
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-500 ${bar.color}`}
                          style={{ width: `${bar.value}%` }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Phase-by-Phase Roadmap Tracker */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      Roadmap Phase Progress
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Track completion across your custom role & skills execution phases.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateView('roadmap')}
                    className="text-xs font-semibold accent-text hover:underline"
                  >
                    Open Full Roadmap →
                  </button>
                </div>

                {profile.roadmapPhases.length > 0 ? (
                  <div className="space-y-3">
                    {profile.roadmapPhases.map((phase, idx) => {
                      const total = phase.milestones.length;
                      const done = phase.milestones.filter((m) => m.completed).length;
                      const pct = total > 0 ? Math.round((done / total) * 100) : 0;
                      const mustKnowPhase = phase.milestones.filter(
                        (m) => m.importance === 'must-know'
                      );
                      const mustKnowPhaseDone = mustKnowPhase.filter((m) => m.completed).length;
                      return (
                        <div
                          key={phase.id}
                          className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <span className="text-[11px] font-mono-num font-semibold uppercase tracking-wider accent-text">
                                Phase {idx + 1} · {phase.timeframe}
                              </span>
                              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {phase.title}
                              </div>
                            </div>
                            <div className="text-right font-mono-num text-xs">
                              <span className="font-bold text-slate-900 dark:text-slate-100">
                                {done}/{total}
                              </span>
                              <span className="text-slate-400 ml-1.5">({pct}%)</span>
                            </div>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full accent-bg rounded-full transition-all duration-300"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          {mustKnowPhase.length > 0 && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                              <Star className="w-3 h-3 text-amber-500" />
                              <span>
                                Must-Know essentials: {mustKnowPhaseDone}/{mustKnowPhase.length} completed
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    No roadmap phases generated yet. Open Execution Roadmap to build your custom plan.
                  </p>
                )}
              </div>

              {/* Pending Task Load Distribution */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Pending Task Matrix Distribution
                  </h2>
                  <span className="text-xs font-mono-num text-slate-500">
                    {metrics.totalTasks - metrics.completedTasks} remaining
                  </span>
                </div>
                <div className="auto-grid-sm gap-3">
                  {matrixDistribution.map((q) => (
                    <div
                      key={q.label}
                      className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${q.color}`} />
                        <span className="font-mono-num text-lg font-bold text-slate-900 dark:text-slate-100">
                          {q.count}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-tight break-words">
                        {q.label}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* RIGHT 5 COLS: Interactive Quick-Check Focus Queue + Attention Radar + Interview History */}
            <div className="lg:col-span-5 min-w-0 space-y-6">
              {/* Interactive Quick Focus Check-off */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Target className="w-4 h-4 accent-text" />
                      Today&apos;s Top Action Queue
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Check off tasks right here — your readiness score updates live.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateView('daily-focus')}
                    className="text-xs font-semibold accent-text hover:underline shrink-0"
                  >
                    Daily Focus →
                  </button>
                </div>

                {focusQueue.length > 0 ? (
                  (() => {
                    const isNeo =
                      (profile.preferences.uiDesignStyle || 'neomorphism') === 'neomorphism';
                    return (
                      <div
                        className={
                          isNeo
                            ? 'neo-dark-card neo-dashed-divider p-3.5 space-y-0.5'
                            : 'space-y-2'
                        }
                      >
                        {focusQueue.map((task, idx) => {
                          const letterBadge = String.fromCharCode(65 + idx);
                          return (
                            <div
                              key={task.id}
                              className={
                                isNeo
                                  ? 'py-2.5 px-1.5 flex items-center gap-3'
                                  : 'p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 flex items-start gap-2.5'
                              }
                            >
                              {isNeo ? (
                                <button
                                  type="button"
                                  onClick={() => handleToggleQuickTask(task.id)}
                                  aria-label={`Mark "${task.title}" as complete`}
                                  title="Click to complete task"
                                  className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0 transition-transform active:scale-95"
                                  style={{
                                    backgroundImage: task.completed
                                      ? 'linear-gradient(135deg, #10b981, #059669)'
                                      : 'linear-gradient(135deg, #ff944d, #ff4155)',
                                    boxShadow: '0 4px 10px rgba(255, 65, 85, 0.35)',
                                  }}
                                >
                                  {task.completed ? (
                                    <Check className="w-3.5 h-3.5" />
                                  ) : (
                                    letterBadge
                                  )}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleToggleQuickTask(task.id)}
                                  aria-label={`Mark "${task.title}" as complete`}
                                  className="mt-0.5 text-slate-400 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors shrink-0"
                                >
                                  {task.completed ? (
                                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                                  ) : (
                                    <Circle className="w-4 h-4" />
                                  )}
                                </button>
                              )}

                              <div className="min-w-0 flex-1">
                                <div
                                  className={`text-xs font-semibold leading-snug ${
                                    isNeo
                                      ? 'text-slate-100'
                                      : 'text-slate-900 dark:text-slate-100'
                                  }`}
                                >
                                  {task.title}
                                </div>
                                <div
                                  className={`flex flex-wrap items-center gap-2 mt-0.5 text-[11px] font-mono-num ${
                                    isNeo ? 'text-slate-400' : 'text-slate-500'
                                  }`}
                                >
                                  <span>Impact {task.impact}/10</span>
                                  <span>·</span>
                                  <span>Speed {task.speed}/10</span>
                                  {task.pinnedToday && (
                                    <span className="font-sans font-semibold text-orange-400">
                                      · Pinned
                                    </span>
                                  )}
                                </div>
                              </div>

                              {isNeo && (
                                <button
                                  type="button"
                                  onClick={() => handleToggleQuickTask(task.id)}
                                  aria-label={`Toggle completion for "${task.title}"`}
                                  className="text-right shrink-0 text-[11px] font-mono-num text-slate-300 hover:text-emerald-400 transition-colors"
                                >
                                  <div className="font-semibold">{task.effort}</div>
                                  <div className="text-[10px] text-slate-500">Mark done</div>
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()
                ) : metrics.totalTasks === 0 ? (
                  <div className="py-6 text-center space-y-1.5">
                    <Sparkles className="w-5 h-5 accent-text mx-auto" />
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      No tasks added yet
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Run a Brain Dump or add tasks in Priority Matrix to build your daily action queue.
                    </p>
                  </div>
                ) : (
                  <div className="py-6 text-center space-y-1">
                    <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                      All active tasks completed!
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Run a fresh Brain Dump or add new tasks in Priority Matrix.
                    </p>
                  </div>
                )}
              </div>

              {/* Action Plan to Reach 100% Readiness (Live Gap Engine) */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      Action Plan to Reach 100%
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Highest-impact steps remaining across your workspace.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setLedgerStageFilter('all');
                      setLedgerStatusFilter('needs-action');
                      setDashboardTab('status-ledger');
                    }}
                    className="text-xs font-semibold accent-text hover:underline shrink-0"
                  >
                    See All ({goalAudit.actionPlanTo100.length}) →
                  </button>
                </div>

                {goalAudit.actionPlanTo100.length > 0 ? (
                  <div className="space-y-2.5">
                    {goalAudit.actionPlanTo100.slice(0, 4).map((step) => (
                      <div
                        key={step.id}
                        className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/70 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {step.title}
                          </span>
                          <span className="font-mono-num text-[11px] font-semibold accent-text shrink-0">
                            {step.progressPct}% · +{Math.max(1, step.estimatedGainPct)}% boost
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                          {step.toReach100}
                        </p>
                        <button
                          type="button"
                          onClick={() => onNavigateView(step.view)}
                          className="inline-flex items-center gap-1 font-semibold accent-text hover:underline"
                        >
                          {step.nextCta}
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="py-5 text-center text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                    100% readiness achieved across all 15 PathFinder modules.
                  </div>
                )}

                {attentionAlerts.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      Risk &amp; Radar Flags ({attentionAlerts.length})
                    </div>
                    {attentionAlerts.map((alert) => (
                      <div
                        key={alert.id}
                        className={`p-3 rounded-lg border text-xs space-y-1.5 ${
                          alert.severity === 'high'
                            ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-900/70'
                            : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                            {alert.severity === 'high' ? (
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            ) : (
                              <TrendingUp className="w-3.5 h-3.5 accent-text shrink-0" />
                            )}
                            {alert.title}
                          </span>
                        </div>
                        <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                          {alert.detail}
                        </p>
                        <button
                          type="button"
                          onClick={() => onNavigateView(alert.targetView)}
                          className="inline-flex items-center gap-1 font-semibold accent-text hover:underline"
                        >
                          {alert.ctaLabel}
                          <ArrowRight className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Recent Interview Readiness History */}
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                    <Clock className="w-4 h-4 text-slate-400" />
                    Recent Activity & Interview Scores
                  </h2>
                  <button
                    type="button"
                    onClick={() => onNavigateView('interview')}
                    className="text-xs font-semibold accent-text hover:underline"
                  >
                    Practice →
                  </button>
                </div>

                {profile.interviewReports.length > 0 ? (
                  <div className="space-y-2">
                    {profile.interviewReports.slice(0, 4).map((rep) => (
                      <div
                        key={rep.id}
                        className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                            {rep.scenarioTitle || `${rep.track} interview`}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {new Date(rep.createdAt).toLocaleDateString()} · {rep.committeeVerdict}
                          </div>
                        </div>
                        <span
                          className={`font-mono-num font-bold px-2 py-0.5 rounded text-xs shrink-0 ${
                            rep.readinessScore >= 75
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                          }`}
                        >
                          {rep.readinessScore}%
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5" />
                      {profile.brainDumpHistory.length} reframes · {metrics.completedLessons} lessons done
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigateView('interview')}
                      className="font-semibold accent-text hover:underline shrink-0"
                    >
                      Run 1st Interview
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>

          {/* Multi-Workspace Comparison (Responsive cards on mobile/tablet + clean zero-overflow table on desktop) */}
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  All Personal Workspaces Comparison ({allProfiles.length})
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Track readiness across workspaces, rename or manage them, and switch in one tap.
                </p>
              </div>
              {onOpenWizard && (
                <button
                  type="button"
                  onClick={onOpenWizard}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-white accent-bg transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Workspace</span>
                </button>
              )}
            </div>

            {/* Mobile & Small Tablet Touch Cards (Zero horizontal scrollbar or clipped columns) */}
            <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
              {allProfilesBreakdown.map(({ profile: p, metrics: m, goalAudit: g }) => {
                const isCurrent = p.id === profile.id;
                const isRenaming = renamingWsId === p.id;
                const isConfirmDelete = confirmDeleteWsId === p.id;
                const hasResume =
                  Boolean(p.savedResumeText?.trim()) ||
                  Boolean(
                    p.careerProfileHub?.documents?.some((d) => d.kind === 'resume' && d.content.trim())
                  );
                const needsResumeStart = isCurrent && g.overallPct === 0 && !hasResume;

                return (
                  <div
                    key={p.id}
                    className={`p-4 space-y-3 ${
                      isCurrent ? 'bg-slate-50/70 dark:bg-slate-800/30' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {isRenaming ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={renamingWsName}
                              autoFocus
                              onChange={(e) => setRenamingWsName(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') commitWorkspaceRename(p.id);
                                if (e.key === 'Escape') setRenamingWsId(null);
                              }}
                              className="flex-1 min-w-0 px-2.5 py-1 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100"
                            />
                            <button
                              type="button"
                              onClick={() => commitWorkspaceRename(p.id)}
                              aria-label="Save name"
                              className="p-1.5 rounded-lg text-white accent-bg shrink-0"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingWsId(null)}
                              aria-label="Cancel rename"
                              className="p-1.5 rounded-lg text-slate-500 border border-slate-200 dark:border-slate-700 shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                              {p.name}
                            </span>
                            {isCurrent && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded accent-soft-bg accent-text shrink-0">
                                Active
                              </span>
                            )}
                            {onRenameProfile && (
                              <button
                                type="button"
                                onClick={() => {
                                  setConfirmDeleteWsId(null);
                                  setRenamingWsId(p.id);
                                  setRenamingWsName(p.name);
                                }}
                                aria-label={`Rename ${p.name}`}
                                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {p.targetRole || DOMAIN_META[p.domain].label}
                          {' · '}
                          {hasResume ? 'Resume linked' : 'No resume yet'}
                          {p.targetDeadline?.trim() ? ` · ${p.targetDeadline}` : ''}
                        </div>
                      </div>
                      <span className="font-mono-num font-bold text-sm text-slate-900 dark:text-slate-100 shrink-0">
                        {g.overallPct}%
                      </span>
                    </div>

                    <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full accent-bg rounded-full transition-all duration-500"
                        style={{ width: `${g.overallPct}%` }}
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">Tasks</div>
                        <div className="font-mono-num text-xs font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                          {m.completedTasks}/{m.totalTasks}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">Roadmap</div>
                        <div className="font-mono-num text-xs font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                          {m.doneMilestones}/{m.totalMilestones}
                        </div>
                      </div>
                      <div className="p-2 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800">
                        <div className="text-[10px] uppercase tracking-wider text-slate-400">Projects</div>
                        <div className="font-mono-num text-xs font-semibold text-slate-800 dark:text-slate-200 mt-0.5">
                          {m.projectCount}
                        </div>
                      </div>
                    </div>

                    {isConfirmDelete && onDeleteProfile ? (
                      <div className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900/60 text-xs">
                        <span className="text-red-700 dark:text-red-300 font-medium">
                          Delete "{p.name}"?
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteWsId(null)}
                            className="px-2.5 py-1 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProfile(p.id);
                              setConfirmDeleteWsId(null);
                            }}
                            className="px-2.5 py-1 rounded-md bg-red-600 text-white font-semibold"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        {isCurrent ? (
                          <button
                            type="button"
                            onClick={() =>
                              onNavigateView(needsResumeStart ? 'profile' : 'brain-dump')
                            }
                            className="flex-1 min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold accent-soft-bg accent-text rounded-lg"
                          >
                            {needsResumeStart ? (
                              <>
                                <FileUp className="w-3.5 h-3.5" />
                                <span>Upload Resume to Populate</span>
                              </>
                            ) : (
                              <>
                                <span>Continue in Workspace</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onSelectProfile(p.id)}
                            className="flex-1 min-h-[38px] inline-flex items-center justify-center px-3 py-2 text-xs font-semibold border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            Switch Workspace
                          </button>
                        )}
                        {onDeleteProfile && allProfiles.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteWsId(p.id)}
                            aria-label={`Delete ${p.name}`}
                            className="min-h-[38px] px-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Comparison Table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[600px] table-fixed text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4 font-semibold w-[32%]">Workspace</th>
                    <th className="py-2.5 px-3 font-semibold w-[18%]">Domain / Deadline</th>
                    <th className="py-2.5 px-3 font-semibold w-[16%]">Readiness</th>
                    <th className="py-2.5 px-3 font-semibold text-right w-[8%]">Tasks</th>
                    <th className="hidden lg:table-cell py-2.5 px-3 font-semibold text-right w-[9%]">
                      Roadmap
                    </th>
                    <th className="hidden lg:table-cell py-2.5 px-3 font-semibold text-right w-[7%]">
                      Projects
                    </th>
                    <th className="py-2.5 px-4 font-semibold text-right w-[18%] lg:w-[16%]">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {allProfilesBreakdown.map(({ profile: p, metrics: m, goalAudit: g }) => {
                    const isCurrent = p.id === profile.id;
                    const isRenaming = renamingWsId === p.id;
                    const isConfirmDelete = confirmDeleteWsId === p.id;
                    const hasResume =
                      Boolean(p.savedResumeText?.trim()) ||
                      Boolean(
                        p.careerProfileHub?.documents?.some(
                          (d) => d.kind === 'resume' && d.content.trim()
                        )
                      );
                    const needsResumeStart = isCurrent && g.overallPct === 0 && !hasResume;

                    return (
                      <tr
                        key={p.id}
                        className={
                          isCurrent
                            ? 'bg-slate-50/90 dark:bg-slate-800/40'
                            : 'hover:bg-slate-50/50 dark:hover:bg-slate-800/20'
                        }
                      >
                        <td className="py-3 px-4 min-w-0">
                          {isRenaming ? (
                            <div className="flex items-center gap-1.5">
                              <input
                                type="text"
                                value={renamingWsName}
                                autoFocus
                                onChange={(e) => setRenamingWsName(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') commitWorkspaceRename(p.id);
                                  if (e.key === 'Escape') setRenamingWsId(null);
                                }}
                                className="flex-1 min-w-0 px-2 py-1 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100"
                              />
                              <button
                                type="button"
                                onClick={() => commitWorkspaceRename(p.id)}
                                aria-label="Save name"
                                className="p-1 rounded text-white accent-bg shrink-0"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setRenamingWsId(null)}
                                aria-label="Cancel"
                                className="p-1 rounded text-slate-500 hover:bg-slate-200 dark:hover:bg-slate-800 shrink-0"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 min-w-0">
                              <span className="truncate">{p.name}</span>
                              {isCurrent && (
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded accent-soft-bg accent-text shrink-0">
                                  Active
                                </span>
                              )}
                              {onRenameProfile && (
                                <button
                                  type="button"
                                  title="Rename workspace"
                                  aria-label={`Rename ${p.name}`}
                                  onClick={() => {
                                    setConfirmDeleteWsId(null);
                                    setRenamingWsId(p.id);
                                    setRenamingWsName(p.name);
                                  }}
                                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded shrink-0"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          )}
                          <div className="text-[11px] text-slate-500 truncate mt-0.5">
                            {p.targetRole || DOMAIN_META[p.domain].label}
                            {' · '}
                            <span
                              className={
                                hasResume
                                  ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                                  : 'text-slate-400'
                              }
                            >
                              {hasResume ? 'Resume linked' : 'No resume yet'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                          <div className="truncate">{DOMAIN_META[p.domain].shortLabel}</div>
                          <div className="text-[11px] font-mono-num text-slate-400 truncate">
                            {p.targetDeadline?.trim() || 'No deadline set'}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                              <div
                                className="h-full accent-bg rounded-full transition-all duration-500"
                                style={{ width: `${g.overallPct}%` }}
                              />
                            </div>
                            <span className="font-mono-num font-bold text-slate-900 dark:text-slate-100 w-9 text-right shrink-0">
                              {g.overallPct}%
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono-num text-slate-600 dark:text-slate-300">
                          {m.completedTasks}/{m.totalTasks}
                        </td>
                        <td className="hidden lg:table-cell py-3 px-3 text-right font-mono-num text-slate-600 dark:text-slate-300">
                          {m.doneMilestones}/{m.totalMilestones}
                        </td>
                        <td className="hidden lg:table-cell py-3 px-3 text-right font-mono-num text-slate-600 dark:text-slate-300">
                          {m.projectCount}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {isConfirmDelete && onDeleteProfile ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteWsId(null)}
                                className="px-2 py-1 text-[11px] rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteProfile(p.id);
                                  setConfirmDeleteWsId(null);
                                }}
                                className="px-2 py-1 text-[11px] rounded bg-red-600 text-white font-semibold"
                              >
                                Delete
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {isCurrent ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onNavigateView(needsResumeStart ? 'profile' : 'brain-dump')
                                  }
                                  className="text-xs font-semibold accent-text hover:underline whitespace-nowrap"
                                >
                                  {needsResumeStart ? 'Upload Resume →' : 'Continue →'}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => onSelectProfile(p.id)}
                                  className="px-2.5 py-1 text-xs font-medium border border-slate-200 dark:border-slate-700 rounded-md hover:bg-white dark:hover:bg-slate-800 whitespace-nowrap"
                                >
                                  Switch
                                </button>
                              )}
                              {isCurrent && onOpenSettings && (
                                <button
                                  type="button"
                                  title="Workspace settings"
                                  aria-label="Workspace settings"
                                  onClick={onOpenSettings}
                                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded"
                                >
                                  <Settings2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {onDeleteProfile && allProfiles.length > 1 && (
                                <button
                                  type="button"
                                  title="Delete workspace"
                                  aria-label={`Delete ${p.name}`}
                                  onClick={() => setConfirmDeleteWsId(p.id)}
                                  className="p-1 text-slate-400 hover:text-red-600 rounded"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {allProfiles.length === 1 && onOpenWizard && (
              <div className="px-4 sm:px-5 py-2.5 bg-slate-50/70 dark:bg-slate-900/40 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  Tip: Create separate workspaces to compare different target roles, interview tracks, or sprints side by side.
                </span>
                <button
                  type="button"
                  onClick={onOpenWizard}
                  className="font-semibold accent-text hover:underline whitespace-nowrap"
                >
                  + Create 2nd Workspace
                </button>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB B: COMPLETE ALL-FEATURE STATUS LEDGER ==================== */}
      {dashboardTab === 'status-ledger' && (
        <div className="space-y-5">
          {/* Filter & Search Bar */}
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                  Complete Status Ledger · Where You Are &amp; How to Hit 100%
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Live status across every feature included in PathFinder Studio ({goalAudit.completedCount}/
                  {goalAudit.totalFeatures} complete).
                </p>
              </div>
              <div className="relative w-full md:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={ledgerQuery}
                  onChange={(e) => setLedgerQuery(e.target.value)}
                  placeholder="Search modules or actions…"
                  className="w-full pl-8 pr-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              {/* Stage Filter */}
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-lg text-xs">
                {(
                  [
                    { id: 'all', label: 'All Stages' },
                    { id: 'foundation', label: '01. Foundation' },
                    { id: 'planning', label: '02. Planning' },
                    { id: 'building', label: '03. Build & Learn' },
                    { id: 'launch', label: '04. Launch & Sync' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setLedgerStageFilter(s.id)}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                      ledgerStageFilter === s.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* Status Filter */}
              <div className="flex flex-wrap items-center gap-1 bg-slate-100 dark:bg-slate-900 p-1 rounded-lg text-xs">
                {(
                  [
                    { id: 'all', label: `All (${goalAudit.totalFeatures})` },
                    {
                      id: 'needs-action',
                      label: `Needs Action (${goalAudit.totalFeatures - goalAudit.completedCount})`,
                    },
                    { id: 'in-progress', label: `In Progress (${goalAudit.inProgressCount})` },
                    { id: 'not-started', label: `Not Started (${goalAudit.notStartedCount})` },
                    { id: 'completed', label: `100% Done (${goalAudit.completedCount})` },
                  ] as const
                ).map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setLedgerStatusFilter(st.id)}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors whitespace-nowrap ${
                      ledgerStatusFilter === st.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {st.label}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Ledger Content: Mobile Cards + Desktop Tabular Grid */}
          <section className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            {filteredLedgerFeatures.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  No features match the selected filters.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setLedgerStageFilter('all');
                    setLedgerStatusFilter('all');
                    setLedgerQuery('');
                  }}
                  className="text-xs font-semibold accent-text hover:underline"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <>
                {/* Mobile Touch Cards */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredLedgerFeatures.map((item) => (
                    <div key={item.id} className="p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-[11px] font-mono-num text-slate-500 dark:text-slate-400">
                            <span>
                              {goalAudit.stages.find((s) => s.id === item.stage)?.orderLabel}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{item.priority}</span>
                          </div>
                          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mt-0.5">
                            {item.title}
                          </h3>
                        </div>
                        <span
                          className={`font-mono-num text-sm font-bold shrink-0 ${
                            item.status === 'completed'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : item.status === 'in-progress'
                                ? 'accent-text'
                                : 'text-slate-500'
                          }`}
                        >
                          {item.progressPct}%
                        </span>
                      </div>

                      <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            item.status === 'completed' ? 'bg-emerald-500' : 'accent-bg'
                          }`}
                          style={{ width: `${item.progressPct}%` }}
                        />
                      </div>

                      <div className="space-y-1 text-xs">
                        <p className="text-slate-700 dark:text-slate-300">
                          <strong className="font-semibold">Now:</strong> {item.whereYouAre}
                        </p>
                        <p className="text-slate-600 dark:text-slate-400">
                          <strong className="font-semibold">To hit 100%:</strong> {item.toReach100}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => onNavigateView(item.view)}
                        className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold accent-soft-bg accent-text"
                      >
                        <span>{item.nextCta}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {/* Desktop Tabular Audit View */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 text-[11px] uppercase tracking-wider text-slate-500">
                        <th className="py-2.5 px-4 font-semibold w-[22%]">Feature &amp; Stage</th>
                        <th className="py-2.5 px-3 font-semibold w-[14%]">Progress</th>
                        <th className="py-2.5 px-3 font-semibold w-[25%]">Where You Are Now</th>
                        <th className="py-2.5 px-3 font-semibold w-[27%]">What To Do For 100%</th>
                        <th className="py-2.5 px-4 font-semibold text-right w-[12%]">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {filteredLedgerFeatures.map((item) => (
                        <tr
                          key={item.id}
                          className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30 transition-colors"
                        >
                          <td className="py-3 px-4 align-top">
                            <div className="font-semibold text-slate-900 dark:text-slate-100">
                              {item.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              {goalAudit.stages.find((s) => s.id === item.stage)?.orderLabel} ·{' '}
                              {item.priority}
                            </div>
                          </td>
                          <td className="py-3 px-3 align-top">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 rounded-full bg-slate-200/80 dark:bg-slate-800 overflow-hidden">
                                <div
                                  className={`h-full rounded-full ${
                                    item.status === 'completed' ? 'bg-emerald-500' : 'accent-bg'
                                  }`}
                                  style={{ width: `${item.progressPct}%` }}
                                />
                              </div>
                              <span
                                className={`font-mono-num font-bold w-9 text-right shrink-0 ${
                                  item.status === 'completed'
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-slate-900 dark:text-slate-100'
                                }`}
                              >
                                {item.progressPct}%
                              </span>
                            </div>
                            <div className="text-[11px] mt-1 flex items-center gap-1 text-slate-500 dark:text-slate-400">
                              {item.status === 'completed' ? (
                                <>
                                  <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />
                                  <span>100% Complete</span>
                                </>
                              ) : item.status === 'in-progress' ? (
                                <>
                                  <Activity className="w-3 h-3 accent-text shrink-0" />
                                  <span>In Progress</span>
                                </>
                              ) : (
                                <>
                                  <Circle className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span>Not Started</span>
                                </>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-3 align-top text-slate-700 dark:text-slate-300 leading-relaxed">
                            {item.whereYouAre}
                          </td>
                          <td className="py-3 px-3 align-top text-slate-600 dark:text-slate-400 leading-relaxed">
                            {item.toReach100}
                          </td>
                          <td className="py-3 px-4 align-top text-right">
                            <button
                              type="button"
                              onClick={() => onNavigateView(item.view)}
                              className="inline-flex items-center gap-1 font-semibold accent-text hover:underline whitespace-nowrap"
                            >
                              <span>{item.nextCta}</span>
                              <ArrowRight className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB C: WORKSPACE FEATURE DIRECTORY ==================== */}
      {dashboardTab === 'directory' && (
        <div className="space-y-7">
          {groups.map((group) => (
            <section key={group.title} className="cq-panel space-y-3">
              <div>
                <h2 className="font-display fluid-h3 font-bold text-slate-900 dark:text-slate-100">
                  {group.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 break-words">{group.subtitle}</p>
              </div>
              <div className="auto-grid gap-4">
                {group.items.map((item) => (
                  <button
                    key={item.view}
                    type="button"
                    onClick={() => onNavigateView(item.view)}
                    className="group bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 rounded-xl p-5 text-left flex flex-col justify-between gap-4 transition-colors min-w-0"
                  >
                    <div className="space-y-2.5 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="p-2 rounded-lg accent-soft-bg accent-text shrink-0">
                          {item.icon}
                        </span>
                        <span className="text-[11px] font-mono-num text-slate-500 dark:text-slate-400 truncate">
                          {item.metric}
                        </span>
                      </div>
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 break-words">
                        {item.title}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed break-words">
                        {item.description}
                      </p>
                      <div className="h-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full accent-bg rounded-full"
                          style={{ width: `${item.progressPct}%` }}
                        />
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold accent-text group-hover:underline">
                      Open Page
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
