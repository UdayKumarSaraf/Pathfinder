import { CURATED_COURSES } from '../data/coursesCatalog';
import { TOTAL_SECURITY_LESSONS } from '../data/wellKeptSecretsData';
import { WorkspaceProfile, WorkspaceView } from '../types';

export type GoalStageId = 'foundation' | 'planning' | 'building' | 'launch';
export type FeatureCompletionStatus = 'completed' | 'in-progress' | 'not-started';

export interface FeatureStatusItem {
  id: string;
  stage: GoalStageId;
  view: WorkspaceView;
  title: string;
  areaSummary: string;
  status: FeatureCompletionStatus;
  progressPct: number;
  whereYouAre: string;
  toReach100: string;
  nextCta: string;
  priority: 'Critical' | 'High' | 'Supporting';
  estimatedGainPct: number;
}

export interface GoalStageSummary {
  id: GoalStageId;
  orderLabel: string;
  title: string;
  purpose: string;
  progressPct: number;
  completedCount: number;
  totalCount: number;
  bottleneck: FeatureStatusItem | null;
}

export interface WorkspaceGoalAudit {
  overallPct: number;
  completedCount: number;
  inProgressCount: number;
  notStartedCount: number;
  totalFeatures: number;
  phaseHeadline: string;
  phaseGuidance: string;
  nextPrimaryAction: FeatureStatusItem | null;
  stages: GoalStageSummary[];
  features: FeatureStatusItem[];
  actionPlanTo100: FeatureStatusItem[];
}

function classifyStatus(pct: number): FeatureCompletionStatus {
  if (pct >= 100) return 'completed';
  if (pct > 0) return 'in-progress';
  return 'not-started';
}

export function computeWorkspaceGoalAudit(profile: WorkspaceProfile): WorkspaceGoalAudit {
  const hub = profile.careerProfileHub;
  const skills = profile.skills || [];
  const hasObjective = Boolean(profile.refinedProblemStatement?.trim() || profile.rawProblem?.trim());
  const hasTargetRole = Boolean(profile.targetRole?.trim());
  const hasDeadline = Boolean(profile.targetDeadline?.trim());
  const hasSkills = skills.length >= 3;

  // 1. North Star & Goal Clarity
  const clarityScore =
    (hasObjective ? 40 : 0) +
    (hasTargetRole ? 25 : 0) +
    (hasDeadline ? 15 : 0) +
    (hasSkills ? 20 : Math.min(15, skills.length * 5));
  const clarityMissing: string[] = [];
  if (!hasObjective) clarityMissing.push('define a North Star statement');
  if (!hasTargetRole) clarityMissing.push('set your target role');
  if (!hasDeadline) clarityMissing.push('set a target deadline');
  if (!hasSkills) clarityMissing.push('list at least 3 core skills');

  // 2. Career Profile & AI Resume Studio
  const docsCount = hub?.documents?.length || 0;
  const hasSavedResume =
    Boolean(profile.savedResumeText?.trim()) ||
    Boolean(hub?.documents?.some((d) => d.kind === 'resume' && d.content.trim()));
  const tailoredCount = hub?.tailoredResumes?.length || 0;
  const hasOptimization = Boolean(hub?.lastOptimization);
  const hasDetails = Boolean(hub?.details?.headline?.trim() && hub?.details?.summary?.trim());
  const linkedInDone = Object.values(hub?.linkedInChecklist || {}).filter(Boolean).length;
  const hasLinkedInAssets = Boolean(hub?.linkedInAssets?.headline || hub?.linkedInAssets?.about);
  const hasFutureSkills = Boolean(hub?.futureSkillsReport);

  const profilePct = Math.min(
    100,
    (hasDetails ? 20 : hub?.details?.headline?.trim() ? 10 : 0) +
      (hasSavedResume ? 30 : 0) +
      (hasOptimization ? 15 : 0) +
      (tailoredCount > 0 ? 20 : 0) +
      (linkedInDone >= 3 || hasLinkedInAssets ? 10 : linkedInDone > 0 ? 5 : 0) +
      (hasFutureSkills ? 5 : 0)
  );
  const profileMissing: string[] = [];
  if (!hasSavedResume) profileMissing.push('upload or paste a base resume');
  if (!hasDetails) profileMissing.push('complete headline & career summary');
  if (!hasOptimization) profileMissing.push('run role-specific profile optimization');
  if (tailoredCount === 0) profileMissing.push('generate 1 JD-tailored ATS resume');
  if (linkedInDone < 3 && !hasLinkedInAssets) profileMissing.push('complete LinkedIn branding assets');

  // 3. Brain Dump & Blind-Spot Mitigation
  const brainDumps = profile.brainDumpHistory || [];
  const blindSpots = profile.blindSpots || [];
  const reframeCount = brainDumps.length;
  const totalRisks = blindSpots.length;
  const openRisks = blindSpots.filter((b) => !b.addressed).length;
  const addressedRisks = totalRisks - openRisks;
  const brainDumpPct =
    reframeCount === 0 && totalRisks === 0
      ? 0
      : Math.min(
          100,
          (reframeCount > 0 ? 40 : 0) +
            (totalRisks > 0 ? Math.round((addressedRisks / totalRisks) * 60) : 60)
        );

  // 4. Smart Priority Matrix
  const tasks = profile.tasks || [];
  const totalTasks = tasks.length;
  const completedTasks = tasks.filter((t) => t.completed).length;
  const pendingQuickWins = tasks.filter(
    (t) => !t.completed && t.impact >= 7 && t.speed >= 7
  ).length;
  const matrixPct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

  // 5. Interactive Mind Map & Study Guides
  const nodes = profile.mindMapNodes || [];
  const nodeCount = nodes.length;
  const mustKnowNodes = nodes.filter((n) => n.importance === 'must-know');
  const detailedNodes = nodes.filter((n) => Boolean(n.detail)).length;
  const checklistItems = nodes.flatMap((n) => n.detail?.practiceChecklist || []);
  const checklistDone = checklistItems.filter((c) => c.done).length;
  const mindMapPct =
    nodeCount === 0
      ? 0
      : Math.min(
          100,
          Math.round(
            Math.min(1, nodeCount / 8) * 35 +
              Math.min(1, detailedNodes / Math.max(1, Math.min(4, nodeCount))) * 35 +
              (checklistItems.length > 0
                ? (checklistDone / checklistItems.length) * 30
                : detailedNodes > 0
                  ? 10
                  : 0)
          )
        );

  // 6. Execution Roadmap
  const allMilestones = (profile.roadmapPhases || []).flatMap((p) => p.milestones || []);
  const totalMilestones = allMilestones.length;
  const doneMilestones = allMilestones.filter((m) => m.completed).length;
  const mustKnowMilestones = allMilestones.filter((m) => m.importance === 'must-know');
  const mustKnowOpen = mustKnowMilestones.filter((m) => !m.completed).length;
  const roadmapPct = totalMilestones > 0 ? Math.round((doneMilestones / totalMilestones) * 100) : 0;

  // 7. Daily Focus & Execution Tracker
  const pinnedOpen = tasks.filter((t) => t.pinnedToday && !t.completed).length;
  const pinnedTotal = tasks.filter((t) => t.pinnedToday).length;
  const trackerRows = profile.tracker?.rows || [];
  const trackerCompletedRows = trackerRows.filter((row) =>
    Object.values(row.values || {}).some((val) =>
      /\b(done|completed|offer|shipped|deployed|hired|published|accepted)\b/i.test(String(val))
    )
  ).length;
  const dailyFocusPct =
    trackerRows.length === 0 && pinnedTotal === 0
      ? 0
      : Math.min(
          100,
          Math.round(
            (trackerRows.length > 0
              ? 40 + (trackerCompletedRows / Math.max(1, trackerRows.length)) * 35
              : 0) + (pinnedTotal > 0 ? 25 : 0)
          )
        );

  // 8. Courses & Learning Hub
  const allCourses = [...CURATED_COURSES, ...(profile.customCourses || [])];
  const totalLessons = allCourses.reduce(
    (sum, c) => sum + c.modules.reduce((mSum, m) => mSum + m.lessons.length, 0),
    0
  );
  const completedLessons = profile.completedLessonIds?.length || 0;
  const coursesPct =
    totalLessons > 0 ? Math.min(100, Math.round((completedLessons / totalLessons) * 100)) : 0;

  // 9. Well-Kept Secrets Security Lab
  const secretDone = profile.completedSecretLessonIds?.length || 0;
  const secretPct =
    TOTAL_SECURITY_LESSONS > 0
      ? Math.min(100, Math.round((secretDone / TOTAL_SECURITY_LESSONS) * 100))
      : 0;

  // 10. Project Studio & Git Deploy
  const projects = profile.projects || [];
  const readyOrDeployed = projects.filter(
    (p) => p.status === 'deployed' || p.status === 'ready'
  ).length;
  const gitConfigured = projects.filter((p) => Boolean(p.gitConfig?.repoName)).length;
  const projectsPct = Math.min(
    100,
    Math.round(
      Math.min(1, projects.length / 2) * 40 +
        Math.min(1, readyOrDeployed / 2) * 40 +
        Math.min(1, gitConfigured / 1) * 20
    )
  );

  // 11. Portfolio Studio
  const caseStudiesCount = profile.savedPortfolio?.caseStudies?.length || 0;
  const hasPortfolioBio = Boolean(
    profile.savedPortfolio?.heroHeadline?.trim() && profile.savedPortfolio?.aboutBio?.trim()
  );
  const portfolioPct = Math.min(
    100,
    (hasPortfolioBio ? 30 : 0) + Math.min(70, caseStudiesCount * 35)
  );

  // 12. ATS Scanner & Outreach
  const hasAtsVault = Boolean(profile.atsVault);
  const outreachLogs = profile.googleWorkspace?.recentOutreachLogs?.length || 0;
  const atsPct = Math.min(100, (hasAtsVault ? 65 : 0) + (tailoredCount > 0 ? 20 : 0) + (outreachLogs > 0 ? 15 : 0));

  // 13. Google Workspace Suite
  const hasLinkedSheet = Boolean(profile.googleWorkspace?.linkedSheet?.spreadsheetId);
  const syncCount = profile.googleWorkspace?.syncHistory?.length || 0;
  const wsSignals = (hasLinkedSheet ? 45 : 0) + Math.min(30, outreachLogs * 15) + Math.min(25, syncCount * 10);
  const googleWsPct = Math.min(100, wsSignals);

  // 14. Real-Time Interviews & STAR Coach
  const interviews = profile.interviewReports || [];
  const avgInterview =
    interviews.length > 0
      ? Math.round(interviews.reduce((s, r) => s + (r.readinessScore || 0), 0) / interviews.length)
      : null;
  const interviewPct =
    interviews.length === 0
      ? 0
      : avgInterview !== null && avgInterview >= 75
        ? 100
        : Math.min(95, Math.max(25, avgInterview ?? 40));

  // 15. Mindset & Calm Visualization
  const affCount = profile.mindset?.affirmations?.length || 0;
  const favAffCount = profile.mindset?.affirmations?.filter((a) => a.favorite).length || 0;
  const vizCount = profile.mindset?.savedVisualizations?.length || 0;
  const mindsetPct = Math.min(
    100,
    (affCount > 0 ? 40 : 0) +
      (favAffCount > 0 ? 20 : 0) +
      (profile.mindset?.visualizationScript?.trim() ? 25 : 0) +
      (vizCount > 0 ? 15 : 0)
  );

  const features: FeatureStatusItem[] = [
    // STAGE 1: FOUNDATION
    {
      id: 'goal-clarity',
      stage: 'foundation',
      view: 'brain-dump',
      title: 'North Star Goal & Role Scope',
      areaSummary: 'Problem statement, target role, deadline, and core skill baseline',
      status: classifyStatus(clarityScore),
      progressPct: clarityScore,
      whereYouAre: `${hasObjective ? 'Objective defined' : 'No objective yet'} · ${
        hasTargetRole ? profile.targetRole : 'No target role'
      } · ${skills.length} skills`,
      toReach100:
        clarityMissing.length === 0
          ? 'Goal foundation is locked in across every studio.'
          : `Action: ${clarityMissing.join(', ')}.`,
      nextCta: clarityScore >= 100 ? 'Refine Goal' : 'Set North Star',
      priority: 'Critical',
      estimatedGainPct: Math.max(0, Math.round(((100 - clarityScore) / 100) * 8)),
    },
    {
      id: 'profile-resume',
      stage: 'foundation',
      view: 'profile',
      title: 'Career Profile, Resumes & LinkedIn',
      areaSummary: 'Master profile details, resume vault, LinkedIn audit, and JD tailoring',
      status: classifyStatus(profilePct),
      progressPct: profilePct,
      whereYouAre: `${docsCount} document${docsCount === 1 ? '' : 's'} · ${tailoredCount} tailored · ${linkedInDone} LinkedIn items`,
      toReach100:
        profileMissing.length === 0
          ? 'Profile, base resume, optimization, and LinkedIn brand are 100% ready.'
          : `Action: ${profileMissing.slice(0, 2).join(' & ')}.`,
      nextCta: hasSavedResume ? 'Tailor & Optimize' : 'Upload Resume',
      priority: 'Critical',
      estimatedGainPct: Math.max(0, Math.round(((100 - profilePct) / 100) * 14)),
    },
    {
      id: 'brain-dump-risks',
      stage: 'foundation',
      view: 'brain-dump',
      title: 'Brain Dump & Blind-Spot Radar',
      areaSummary: 'Reframed blockers and mitigated execution risks',
      status: classifyStatus(brainDumpPct),
      progressPct: brainDumpPct,
      whereYouAre: `${reframeCount} reframe log${reframeCount === 1 ? '' : 's'} · ${addressedRisks}/${totalRisks} risks mitigated`,
      toReach100:
        reframeCount === 0
          ? 'Run 1 Brain Dump to uncover hidden blockers and generate scored tasks.'
          : openRisks > 0
            ? `Address ${openRisks} remaining blind spot${openRisks > 1 ? 's' : ''} so nothing derails your sprint.`
            : 'All captured blind spots are mitigated.',
      nextCta: openRisks > 0 ? 'Resolve Blind Spots' : 'Run Brain Dump',
      priority: openRisks > 0 ? 'High' : 'Supporting',
      estimatedGainPct: Math.max(0, Math.round(((100 - brainDumpPct) / 100) * 7)),
    },

    // STAGE 2: PLANNING & ARCHITECTURE
    {
      id: 'priority-matrix',
      stage: 'planning',
      view: 'matrix',
      title: 'Smart Priority Matrix',
      areaSummary: 'Impact vs. Speed task triage and daily execution',
      status: classifyStatus(matrixPct),
      progressPct: matrixPct,
      whereYouAre: `${completedTasks}/${totalTasks} tasks complete · ${pendingQuickWins} quick wins open`,
      toReach100:
        totalTasks === 0
          ? 'Add or sync tasks from your Resume/Brain Dump to start prioritizing.'
          : completedTasks < totalTasks
            ? `Complete ${totalTasks - completedTasks} open task${
                totalTasks - completedTasks > 1 ? 's' : ''
              } (start with ${pendingQuickWins} Quick Wins).`
            : 'All queued tasks completed.',
      nextCta: pendingQuickWins > 0 ? 'Clear Quick Wins' : 'Open Matrix',
      priority: 'Critical',
      estimatedGainPct: Math.max(0, Math.round(((100 - matrixPct) / 100) * 14)),
    },
    {
      id: 'execution-roadmap',
      stage: 'planning',
      view: 'roadmap',
      title: 'Execution Roadmap',
      areaSummary: 'Chronological phases and Must-Know milestone checklist',
      status: classifyStatus(roadmapPct),
      progressPct: roadmapPct,
      whereYouAre: `${doneMilestones}/${totalMilestones} milestones done · ${mustKnowOpen} Must-Know open`,
      toReach100:
        totalMilestones === 0
          ? 'Generate a custom roadmap tailored to your role and deadline.'
          : mustKnowOpen > 0
            ? `Finish ${mustKnowOpen} Must-Know milestone${mustKnowOpen > 1 ? 's' : ''} first, then clear remaining phase steps.`
            : doneMilestones < totalMilestones
              ? `Finish the final ${totalMilestones - doneMilestones} optional milestone${totalMilestones - doneMilestones > 1 ? 's' : ''}.`
              : 'All roadmap phases 100% completed.',
      nextCta: mustKnowOpen > 0 ? 'Complete Must-Knows' : 'Open Roadmap',
      priority: 'Critical',
      estimatedGainPct: Math.max(0, Math.round(((100 - roadmapPct) / 100) * 14)),
    },
    {
      id: 'mind-map',
      stage: 'planning',
      view: 'mind-map',
      title: 'Interactive Mind Map & Study Notes',
      areaSummary: 'Skill tree nodes, deep-dive study guides, and practice checklists',
      status: classifyStatus(mindMapPct),
      progressPct: mindMapPct,
      whereYouAre: `${nodeCount} nodes (${mustKnowNodes.length} must-know) · ${detailedNodes} guides · ${checklistDone}/${checklistItems.length} drills`,
      toReach100:
        nodeCount === 0
          ? 'Build a skill Mind Map from your target role or uploaded resume.'
          : detailedNodes < Math.min(4, nodeCount)
            ? `Open ${Math.min(4, nodeCount) - detailedNodes} core node(s) to generate study guides & check off practice drills.`
            : checklistItems.length > checklistDone
              ? `Check off ${checklistItems.length - checklistDone} remaining node practice checklist item(s).`
              : 'Core Mind Map guides and practice drills mastered.',
      nextCta: 'Study Mind Map',
      priority: 'High',
      estimatedGainPct: Math.max(0, Math.round(((100 - mindMapPct) / 100) * 6)),
    },
    {
      id: 'daily-focus',
      stage: 'planning',
      view: 'daily-focus',
      title: 'Daily Focus & Execution Tracker',
      areaSummary: 'Top daily pins and application/sprint tracker table',
      status: classifyStatus(dailyFocusPct),
      progressPct: dailyFocusPct,
      whereYouAre: `${pinnedOpen} pinned today · ${trackerCompletedRows}/${trackerRows.length} tracker rows completed`,
      toReach100:
        trackerRows.length === 0
          ? 'Log your target applications or weekly sprint items in the Tracker and pin up to 3 tasks for today.'
          : dailyFocusPct < 100
            ? `Pin daily top tasks and advance open tracker rows to Done / Shipped / Offer.`
            : 'Daily focus and tracker cadence at 100%.',
      nextCta: 'Track Today',
      priority: 'High',
      estimatedGainPct: Math.max(0, Math.round(((100 - dailyFocusPct) / 100) * 6)),
    },

    // STAGE 3: LEARNING, SECURITY & PROOF-OF-WORK
    {
      id: 'courses-hub',
      stage: 'building',
      view: 'courses',
      title: 'Courses & Learning Hub',
      areaSummary: 'Structured curriculum lessons, quizzes, and capstones',
      status: classifyStatus(coursesPct),
      progressPct: coursesPct,
      whereYouAre: `${completedLessons}/${totalLessons} lessons done across ${allCourses.length} courses`,
      toReach100:
        completedLessons < totalLessons
          ? `Complete targeted lessons & quizzes relevant to ${profile.targetRole || 'your role'}.`
          : 'All course lessons completed!',
      nextCta: 'Resume Study',
      priority: 'Supporting',
      estimatedGainPct: Math.max(0, Math.round(((100 - coursesPct) / 100) * 5)),
    },
    {
      id: 'security-lab',
      stage: 'building',
      view: 'well-kept-secrets',
      title: 'Well-Kept Secrets · Security Lab',
      areaSummary: 'Interactive cryptography, TLS, Auth, AI, and security labs',
      status: classifyStatus(secretPct),
      progressPct: secretPct,
      whereYouAre: `${secretDone}/${TOTAL_SECURITY_LESSONS} visual security lessons completed`,
      toReach100:
        secretDone < TOTAL_SECURITY_LESSONS
          ? `Complete hands-on security & auth lessons (${TOTAL_SECURITY_LESSONS - secretDone} left) for system design mastery.`
          : 'All 80 visual security lessons mastered!',
      nextCta: 'Open Security Lab',
      priority: 'Supporting',
      estimatedGainPct: Math.max(0, Math.round(((100 - secretPct) / 100) * 4)),
    },
    {
      id: 'projects-git',
      stage: 'building',
      view: 'projects',
      title: 'Project Studio & Git Deploy',
      areaSummary: 'Verifiable builds pushed to GitHub/GitLab/Bitbucket',
      status: classifyStatus(projectsPct),
      progressPct: projectsPct,
      whereYouAre: `${projects.length} project${projects.length === 1 ? '' : 's'} · ${readyOrDeployed} ready/deployed · ${gitConfigured} Git-linked`,
      toReach100:
        projects.length < 2
          ? `Build ${2 - projects.length} role-aligned project${2 - projects.length > 1 ? 's' : ''} and mark Ready/Deployed with Git repo config.`
          : readyOrDeployed < 2
            ? 'Advance your builds to Ready or Deployed status and configure Git repository details.'
            : 'Configure Git deployment details on at least 1 project.',
      nextCta: projects.length === 0 ? 'Create Project' : 'Ship & Deploy',
      priority: 'Critical',
      estimatedGainPct: Math.max(0, Math.round(((100 - projectsPct) / 100) * 10)),
    },
    {
      id: 'portfolio-studio',
      stage: 'building',
      view: 'portfolio',
      title: 'Portfolio Studio',
      areaSummary: 'Recruiter-ready case studies and standalone HTML showcase',
      status: classifyStatus(portfolioPct),
      progressPct: portfolioPct,
      whereYouAre: `${caseStudiesCount} case stud${caseStudiesCount === 1 ? 'y' : 'ies'} · ${hasPortfolioBio ? 'Bio set' : 'Bio missing'}`,
      toReach100:
        caseStudiesCount < 2 || !hasPortfolioBio
          ? `Set your hero bio and publish ${Math.max(0, 2 - caseStudiesCount)} more case study from Project Studio.`
          : 'Portfolio showcase is complete and export-ready.',
      nextCta: 'Curate Portfolio',
      priority: 'High',
      estimatedGainPct: Math.max(0, Math.round(((100 - portfolioPct) / 100) * 6)),
    },

    // STAGE 4: MARKET LAUNCH, WORKSPACE & PEAK PERFORMANCE
    {
      id: 'ats-outreach',
      stage: 'launch',
      view: 'ats',
      title: 'ATS Scanner & Outreach',
      areaSummary: 'Regional keyword gap audit, cover letters & recruiter messages',
      status: classifyStatus(atsPct),
      progressPct: atsPct,
      whereYouAre: hasAtsVault
        ? `ATS Matrix built (${profile.atsVault?.region}) · ${outreachLogs} outreach sent`
        : 'No regional ATS scan run yet',
      toReach100:
        !hasAtsVault
          ? 'Run your resume through the ATS Keyword Matrix & generate tailored outreach copy.'
          : outreachLogs === 0
            ? 'Generate and log your first recruiter DM or cold email.'
            : 'ATS keywords and outreach messages are battle-tested.',
      nextCta: hasAtsVault ? 'Generate Outreach' : 'Run ATS Scan',
      priority: 'High',
      estimatedGainPct: Math.max(0, Math.round(((100 - atsPct) / 100) * 7)),
    },
    {
      id: 'google-workspace',
      stage: 'launch',
      view: 'google-workspace',
      title: 'Google Workspace Suite',
      areaSummary: 'Sync Tasks, Notes, Docs/Slides, Meet, Chat, Gmail & Sheets',
      status: classifyStatus(googleWsPct),
      progressPct: googleWsPct,
      whereYouAre: `${hasLinkedSheet ? 'Sheet linked' : 'No sheet linked'} · ${outreachLogs} Gmail logs · ${syncCount} syncs`,
      toReach100:
        googleWsPct < 100
          ? 'Connect Google account to link a tracker Sheet, sync Tasks/Notes, or log Gmail outreach.'
          : 'Google Workspace execution pipeline is actively synced.',
      nextCta: 'Open Suite',
      priority: 'Supporting',
      estimatedGainPct: Math.max(0, Math.round(((100 - googleWsPct) / 100) * 4)),
    },
    {
      id: 'interviews',
      stage: 'launch',
      view: 'interview',
      title: 'Real-Time Interviews & STAR Coach',
      areaSummary: 'Live pressure scenarios, mock rounds & 75%+ committee readiness',
      status: classifyStatus(interviewPct),
      progressPct: interviewPct,
      whereYouAre:
        interviews.length > 0
          ? `${interviews.length} session${interviews.length === 1 ? '' : 's'} · Avg score ${avgInterview}%`
          : '0 interview rounds completed yet',
      toReach100:
        interviews.length === 0
          ? 'Complete a real-time scenario or mock interview round to benchmark your readiness.'
          : avgInterview !== null && avgInterview < 75
            ? `Raise average score from ${avgInterview}% to 75%+ using STAR rewrites.`
            : 'Interview readiness benchmark (75%+) achieved!',
      nextCta: interviews.length === 0 ? 'Start 1st Round' : 'Practice Again',
      priority: 'Critical',
      estimatedGainPct: Math.max(0, Math.round(((100 - interviewPct) / 100) * 10)),
    },
    {
      id: 'mindset-calm',
      stage: 'launch',
      view: 'mindset',
      title: 'Mindset & Calm Visualization',
      areaSummary: 'Grounded affirmations, 2-min rehearsal & focus soundscapes',
      status: classifyStatus(mindsetPct),
      progressPct: mindsetPct,
      whereYouAre: `${affCount} affirmations (${favAffCount} starred) · ${vizCount} saved scripts`,
      toReach100:
        mindsetPct < 100
          ? 'Star favorite affirmations and save a milestone visualization rehearsal for interview day.'
          : 'Mental composure toolkit is locked and ready.',
      nextCta: 'Open Mindset',
      priority: 'Supporting',
      estimatedGainPct: Math.max(0, Math.round(((100 - mindsetPct) / 100) * 3)),
    },
  ];

  const stageDefs: { id: GoalStageId; orderLabel: string; title: string; purpose: string }[] = [
    {
      id: 'foundation',
      orderLabel: 'Stage 01',
      title: 'Foundation & Positioning',
      purpose: 'Anchor your North Star goal, resume vault, LinkedIn, and blind-spot mitigations.',
    },
    {
      id: 'planning',
      orderLabel: 'Stage 02',
      title: 'Plan & Execution Cadence',
      purpose: 'Convert ambition into scored Quick Wins, Must-Know milestones, and Mind Map drills.',
    },
    {
      id: 'building',
      orderLabel: 'Stage 03',
      title: 'Skill Mastery & Proof',
      purpose: 'Build technical fluency, ship verifiable Git projects, and publish Portfolio case studies.',
    },
    {
      id: 'launch',
      orderLabel: 'Stage 04',
      title: 'Outreach, Sync & Perform',
      purpose: 'Pass ATS keyword checks, connect Google Workspace, pass 75%+ mock rounds, and stay calm.',
    },
  ];

  const stages: GoalStageSummary[] = stageDefs.map((def) => {
    const stageItems = features.filter((f) => f.stage === def.id);
    const avg = Math.round(
      stageItems.reduce((sum, f) => sum + f.progressPct, 0) / Math.max(1, stageItems.length)
    );
    const completedCount = stageItems.filter((f) => f.status === 'completed').length;
    const bottleneck =
      [...stageItems]
        .filter((f) => f.status !== 'completed')
        .sort((a, b) => a.progressPct - b.progressPct)[0] || null;
    return {
      ...def,
      progressPct: avg,
      completedCount,
      totalCount: stageItems.length,
      bottleneck,
    };
  });

  const completedCount = features.filter((f) => f.status === 'completed').length;
  const inProgressCount = features.filter((f) => f.status === 'in-progress').length;
  const notStartedCount = features.filter((f) => f.status === 'not-started').length;

  // Overall weighted readiness across all 4 stages (Foundation 25%, Planning 30%, Building 25%, Launch 20%)
  const overallPct = Math.round(
    stages[0].progressPct * 0.25 +
      stages[1].progressPct * 0.3 +
      stages[2].progressPct * 0.25 +
      stages[3].progressPct * 0.2
  );

  // Ranked Path-to-100 Action Plan (Critical first, then highest remaining gap)
  const priorityRank = { Critical: 3, High: 2, Supporting: 1 };
  const actionPlanTo100 = [...features]
    .filter((f) => f.progressPct < 100)
    .sort((a, b) => {
      const rankDiff = priorityRank[b.priority] - priorityRank[a.priority];
      if (rankDiff !== 0) return rankDiff;
      return b.estimatedGainPct - a.estimatedGainPct;
    });

  const nextPrimaryAction = actionPlanTo100[0] || null;

  let phaseHeadline = 'Ready to Launch — Stay Consistent';
  let phaseGuidance =
    'Your workspace is operating at peak coverage. Focus on high-signal interviews and recruiter outreach.';

  if (overallPct >= 95) {
    phaseHeadline = '100% Execution Peak Achieved';
    phaseGuidance =
      'Every core pillar across planning, proof-of-work, and live readiness is in place. Maintain daily execution cadence.';
  } else if (stages[0].progressPct < 60) {
    phaseHeadline = 'Phase 1 Focus: Lock In Your Foundation & Resume';
    phaseGuidance =
      'Clarify your North Star statement, upload your base resume, and mitigate open blind spots before scaling applications.';
  } else if (stages[1].progressPct < 65) {
    phaseHeadline = 'Phase 2 Focus: Execute Must-Know Milestones & Quick Wins';
    phaseGuidance =
      'Clear your top-impact Quick Wins in the Priority Matrix and complete Must-Know Roadmap milestones.';
  } else if (stages[2].progressPct < 60) {
    phaseHeadline = 'Phase 3 Focus: Ship Verifiable Projects & Portfolio Proof';
    phaseGuidance =
      'Turn skills into shipped repositories and published Portfolio case studies to stand out to hiring teams.';
  } else {
    phaseHeadline = 'Phase 4 Focus: ATS Tuning, Outreach & Interview Readiness';
    phaseGuidance =
      'Run ATS keyword audits, sync your daily pipeline to Google Workspace, and target 75%+ in Scenario Interviews.';
  }

  return {
    overallPct,
    completedCount,
    inProgressCount,
    notStartedCount,
    totalFeatures: features.length,
    phaseHeadline,
    phaseGuidance,
    nextPrimaryAction,
    stages,
    features,
    actionPlanTo100,
  };
}
