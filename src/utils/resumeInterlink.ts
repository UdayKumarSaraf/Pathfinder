import {
  BrainDumpMode,
  CareerDocumentItem,
  CareerProfileHubState,
  MindMapNode,
  RoadmapPhase,
  TaskItem,
  TopicImportance,
  TrackerRow,
  WorkspaceInterlinkSettings,
  WorkspaceProfile,
} from '../types';
import { createEmptyCareerProfileHub } from '../store/storage';
import { autoLayoutMindMap, uid } from './workspaceHelpers';
import {
  analyzeCareerTextWithLexicon,
  LexiconTextAuditResult,
} from '../data/careerLexiconData';

export interface LocalResumeSignals {
  skills: string[];
  email: string;
  phone: string;
  linkedinUrl: string;
  githubUrl: string;
  yearsExperience: string;
  headlineHint: string;
  hasMetrics: boolean;
  wordCount: number;
}

export interface SuggestedMatrixTask {
  id: string;
  title: string;
  description: string;
  impact: number;
  speed: number;
  urgent: boolean;
  important: boolean;
  ruleTier: 'big' | 'medium' | 'small';
  effort: string;
  category: string;
  sourceLabel: string;
  alreadyAdded: boolean;
}

export interface SuggestedRoadmapMilestone {
  id: string;
  text: string;
  estimatedTime: string;
  importance: TopicImportance;
  suggestedPhaseTitle: string;
  sourceLabel: string;
  alreadyAdded: boolean;
}

export interface SuggestedTrackerRow {
  id: string;
  title: string;
  status: string;
  category: string;
  metric: string;
  notes: string;
  alreadyAdded: boolean;
}

export interface SuggestedMindMapBranch {
  id: string;
  label: string;
  notes: string;
  importance: TopicImportance;
  children: { label: string; notes: string; importance: TopicImportance }[];
  alreadyAdded: boolean;
}

export interface SuggestedProjectIdea {
  id: string;
  title: string;
  summary: string;
  techStack: string[];
  gapAddressed: string;
}

export interface ResumeInterlinkBundle {
  hasContext: boolean;
  hasResume: boolean;
  primaryResume: CareerDocumentItem | null;
  primaryCoverLetter: CareerDocumentItem | null;
  effectiveName: string;
  effectiveTargetRole: string;
  effectiveCurrentRole: string;
  effectiveYearsExperience: string;
  effectiveSkills: string[];
  gapSkills: string[];
  detectedSignals: LocalResumeSignals;
  lexiconAudit: LexiconTextAuditResult;
  settings: WorkspaceInterlinkSettings;
  suggestedTasks: SuggestedMatrixTask[];
  suggestedMilestones: SuggestedRoadmapMilestone[];
  suggestedTrackerRows: SuggestedTrackerRow[];
  suggestedMindMapBranches: SuggestedMindMapBranch[];
  suggestedBrainDumpPrompts: {
    id: string;
    label: string;
    prompt: string;
    mode: BrainDumpMode;
  }[];
  recommendedCourseKeywords: string[];
  suggestedCustomCourseTopic: string;
  suggestedProjectIdeas: SuggestedProjectIdea[];
  portfolioAutofill: {
    displayName: string;
    heroHeadline: string;
    aboutBio: string;
    coreSkills: string[];
    contactEmail: string;
    githubUrl: string;
    linkedinUrl: string;
  };
  interviewAutofill: {
    targetRole: string;
    scenarioTitle: string;
    scenarioBrief: string;
    focusQuestions: string[];
  };
  mindsetAutofill: {
    milestoneFocus: string;
    affirmations: { id: string; text: string; category: string }[];
  };
  pendingCounts: {
    matrix: number;
    roadmap: number;
    tracker: number;
    mindMap: number;
    total: number;
  };
}

const KNOWN_SKILLS_CATALOG: string[] = [
  'TypeScript',
  'JavaScript',
  'Python',
  'Java',
  'C#',
  'Go',
  'Rust',
  'SQL',
  'PostgreSQL',
  'MySQL',
  'MongoDB',
  'Redis',
  'React',
  'Next.js',
  'Vue',
  'Angular',
  'Node.js',
  'Express',
  'FastAPI',
  'Django',
  'Spring Boot',
  'GraphQL',
  'REST APIs',
  'Tailwind CSS',
  'HTML/CSS',
  'AWS',
  'Azure',
  'Google Cloud',
  'GCP',
  'Docker',
  'Kubernetes',
  'Terraform',
  'CI/CD',
  'GitHub Actions',
  'Linux',
  'Microservices',
  'System Design',
  'Machine Learning',
  'Deep Learning',
  'PyTorch',
  'TensorFlow',
  'LLMs',
  'Generative AI',
  'RAG',
  'LangChain',
  'Prompt Engineering',
  'AI Agents',
  'Vector Databases',
  'NLP',
  'Data Engineering',
  'Apache Spark',
  'Snowflake',
  'dbt',
  'Airflow',
  'Power BI',
  'Tableau',
  'Pandas',
  'UiPath',
  'Automation Anywhere',
  'Blue Prism',
  'Power Automate',
  'RPA',
  'Intelligent Automation',
  'Playwright',
  'Selenium',
  'Cypress',
  'QA Automation',
  'Cybersecurity',
  'Network Security',
  'SD-WAN',
  'Zero Trust',
  'IAM',
  'Product Management',
  'Agile',
  'Scrum',
  'Stakeholder Management',
  'Forward Deployed Engineering',
  'Solutions Architecture',
  'Customer Engineering',
  'DevOps',
  'SRE',
  'Observability',
  'OpenTelemetry',
  'Firebase',
  'Supabase',
  'Figma',
  'UX Research',
  'Git',
];

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeTitleKey(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function extractLocalSignalsFromResume(text: string): LocalResumeSignals {
  const clean = (text || '').trim();
  if (!clean) {
    return {
      skills: [],
      email: '',
      phone: '',
      linkedinUrl: '',
      githubUrl: '',
      yearsExperience: '',
      headlineHint: '',
      hasMetrics: false,
      wordCount: 0,
    };
  }

  const matchedSkills: string[] = [];
  for (const skill of KNOWN_SKILLS_CATALOG) {
    const pattern = new RegExp(`(^|[^a-zA-Z0-9+#])${escapeRegExp(skill)}([^a-zA-Z0-9+#]|$)`, 'i');
    if (pattern.test(clean)) {
      matchedSkills.push(skill);
    }
  }

  const emailMatch = clean.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  const phoneMatch = clean.match(/(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}/);
  const linkedinMatch = clean.match(/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/in\/[a-zA-Z0-9_-]+/i);
  const githubMatch = clean.match(/(?:https?:\/\/)?(?:www\.)?github\.com\/[a-zA-Z0-9_-]+/i);
  const yearsMatch = clean.match(/(\d{1,2}\+?\s*(?:years?|yrs?)\s*(?:of\s+)?(?:experience|exp)?)/i);

  const lines = clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 2 && l.length < 95);
  const headlineHint =
    lines.find(
      (l) =>
        /(engineer|developer|architect|manager|analyst|scientist|consultant|specialist|lead|director|designer|fde)/i.test(
          l
        ) && !/@/.test(l)
    ) || '';

  const hasMetrics = /(\d+%|\$\d+|\d+x|\d+\+\s*(?:users|clients|servers|bots|pipelines|projects|days|hours))/i.test(
    clean
  );
  const wordCount = clean.split(/\s+/).filter(Boolean).length;

  return {
    skills: matchedSkills.slice(0, 24),
    email: emailMatch ? emailMatch[0] : '',
    phone: phoneMatch ? phoneMatch[0].trim() : '',
    linkedinUrl: linkedinMatch
      ? linkedinMatch[0].startsWith('http')
        ? linkedinMatch[0]
        : `https://${linkedinMatch[0]}`
      : '',
    githubUrl: githubMatch
      ? githubMatch[0].startsWith('http')
        ? githubMatch[0]
        : `https://${githubMatch[0]}`
      : '',
    yearsExperience: yearsMatch ? yearsMatch[1].replace(/\s+/g, ' ').trim() : '',
    headlineHint: headlineHint.replace(/^[•\-*|]+\s*/, '').trim(),
    hasMetrics,
    wordCount,
  };
}

export function getInterlinkSettings(profile: WorkspaceProfile): WorkspaceInterlinkSettings {
  const s = profile.careerProfileHub?.interlinkSettings;
  return {
    autoSyncEnabled: typeof s?.autoSyncEnabled === 'boolean' ? s.autoSyncEnabled : true,
    syncProfileFields: typeof s?.syncProfileFields === 'boolean' ? s.syncProfileFields : true,
    dismissedSuggestionIds: Array.isArray(s?.dismissedSuggestionIds)
      ? s.dismissedSuggestionIds
      : [],
    lastSyncedAt: s?.lastSyncedAt,
  };
}

export function getPrimaryResumeDoc(profile: WorkspaceProfile): CareerDocumentItem | null {
  const docs = profile.careerProfileHub?.documents || [];
  const resumes = docs.filter((d) => d.kind === 'resume');
  return resumes.find((d) => d.isPrimary) || resumes[0] || null;
}

export function getPrimaryCoverLetterDoc(profile: WorkspaceProfile): CareerDocumentItem | null {
  const docs = profile.careerProfileHub?.documents || [];
  const letters = docs.filter((d) => d.kind === 'cover-letter');
  return letters.find((d) => d.isPrimary) || letters[0] || null;
}

function dedupeStrings(items: string[], max = 24): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const clean = (item || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

export function buildResumeInterlinkBundle(profile: WorkspaceProfile): ResumeInterlinkBundle {
  const hub = profile.careerProfileHub;
  const details = hub?.details;
  const primaryResume = getPrimaryResumeDoc(profile);
  const primaryCoverLetter = getPrimaryCoverLetterDoc(profile);
  const resumeText = (primaryResume?.content || profile.savedResumeText || '').trim();
  const detectedSignals = extractLocalSignalsFromResume(resumeText);
  const settings = getInterlinkSettings(profile);
  const dismissed = new Set(settings.dismissedSuggestionIds);

  const effectiveTargetRole = (
    details?.desiredRole ||
    primaryResume?.targetRole ||
    hub?.lastOptimization?.desiredRole ||
    profile.targetRole ||
    ''
  ).trim();

  const lexiconAudit = analyzeCareerTextWithLexicon(
    resumeText || details?.summary || '',
    effectiveTargetRole
  );

  const effectiveCurrentRole = (
    details?.currentRole ||
    profile.currentRole ||
    detectedSignals.headlineHint ||
    ''
  ).trim();

  const effectiveYearsExperience = (
    details?.yearsExperience ||
    profile.yearsExperience ||
    detectedSignals.yearsExperience ||
    ''
  ).trim();

  const effectiveName = (details?.fullName || profile.name.replace(/'s Workspace$/i, '') || '').trim();

  const effectiveSkills = dedupeStrings(
    [
      ...(details?.skills || []),
      ...(profile.skills || []),
      ...detectedSignals.skills,
    ],
    24
  );

  const hasResume = Boolean(resumeText);
  const hasContext = Boolean(
    hasResume ||
      effectiveTargetRole ||
      effectiveSkills.length > 0 ||
      hub?.lastOptimization ||
      hub?.futureSkillsReport
  );

  // Derive skill gaps from Optimization Report, Future Skills Advisor, or ATS Vault
  const optMissingKeywords = (hub?.lastOptimization?.institutionalKeywords || [])
    .filter((k) => !k.alreadyPresent)
    .map((k) => k.keyword);
  const optSuggestedSkills = hub?.lastOptimization?.suggestedSkillsToAdd || [];
  const futureMustLearn = (hub?.futureSkillsReport?.futureSkillsTable || [])
    .filter((r) => /must|next/i.test(r.priority))
    .map((r) => r.skill);
  const allAtsItems = profile.atsVault
    ? [
        ...(profile.atsVault.coreTechnical || []),
        ...(profile.atsVault.architectureFrameworks || []),
        ...(profile.atsVault.businessImpact || []),
        ...(profile.atsVault.complianceRegional || []),
      ]
    : [];
  const normalizedResumeLower = (primaryResume?.content || profile.savedResumeText || '').toLowerCase();
  const atsMissing = allAtsItems
    .filter((k) => k.term && !normalizedResumeLower.includes(k.term.toLowerCase()))
    .map((k) => k.term);

  const lowerExisting = new Set(effectiveSkills.map((s) => s.toLowerCase()));
  const rawGaps = dedupeStrings(
    [...optSuggestedSkills, ...optMissingKeywords, ...futureMustLearn, ...atsMissing],
    12
  ).filter((g) => !lowerExisting.has(g.toLowerCase()));

  // Fallback intelligent role-aligned gap skills when resume exists but AI optimizer hasn't run yet
  const roleLower = `${effectiveTargetRole} ${effectiveCurrentRole}`.toLowerCase();
  const inferredRoleGaps: string[] = [];
  if (rawGaps.length === 0 && hasContext) {
    if (/(ai|ml|llm|agent|fde|forward deployed)/i.test(roleLower)) {
      inferredRoleGaps.push('RAG Evaluation & Guardrails', 'Agentic Tool Calling', 'System Design & Production Observability');
    } else if (/(rpa|automation|uipath)/i.test(roleLower)) {
      inferredRoleGaps.push('API-First AI Agents', 'Python FastAPI Microservices', 'LLM Document Processing');
    } else if (/(product|pm)/i.test(roleLower)) {
      inferredRoleGaps.push('AI Product Metrics & Evals', 'SQL Cohort Analytics', 'Executive PRDs & ROI Framing');
    } else if (/(data|analytics)/i.test(roleLower)) {
      inferredRoleGaps.push('dbt & Modern Data Stack', 'SQL Performance Tuning', 'Executive Storytelling');
    } else if (/(cloud|devops|sre|security)/i.test(roleLower)) {
      inferredRoleGaps.push('Terraform IaC', 'Kubernetes Reliability', 'Zero-Trust Observability');
    } else {
      inferredRoleGaps.push('System Design & Scalability', 'Quantified Impact Case Studies', 'Production Testing & CI/CD');
    }
  }
  const gapSkills = rawGaps.length > 0 ? rawGaps : inferredRoleGaps.filter((g) => !lowerExisting.has(g.toLowerCase()));

  // Existing normalized keys for deduplication
  const existingTaskKeys = new Set(profile.tasks.map((t) => normalizeTitleKey(t.title)));
  const existingMilestoneKeys = new Set(
    profile.roadmapPhases.flatMap((p) => p.milestones.map((m) => normalizeTitleKey(m.title)))
  );
  const existingMindMapKeys = new Set(profile.mindMapNodes.map((n) => normalizeTitleKey(n.label)));
  const existingTrackerText = new Set(
    profile.tracker.rows.map((r) => normalizeTitleKey(Object.values(r.values || {}).join(' ')))
  );

  const roleLabel = effectiveTargetRole || effectiveCurrentRole || 'Target Role';

  // 1. Priority Matrix Suggested Tasks
  const rawTasks: Omit<SuggestedMatrixTask, 'alreadyAdded'>[] = [];

  if (hub?.lastOptimization?.profileActionItems?.length) {
    hub.lastOptimization.profileActionItems.slice(0, 4).forEach((item, idx) => {
      const isHigh = String(item.priority).toLowerCase() === 'high';
      rawTasks.push({
        id: `resume-opt-action-${idx}-${normalizeTitleKey(item.area).slice(0, 24)}`,
        title: `${item.area}: ${item.recommendation.slice(0, 72)}${item.recommendation.length > 72 ? '…' : ''}`,
        description: item.recommendation,
        impact: isHigh ? 9 : 8,
        speed: isHigh ? 8 : 6,
        urgent: isHigh,
        important: true,
        ruleTier: isHigh ? 'big' : 'medium',
        effort: isHigh ? '60m' : '45m',
        category: 'Resume Optimization',
        sourceLabel: 'AI Profile Audit',
      });
    });
  }

  if (
    hasResume &&
    (lexiconAudit.weakOpenersFound.length > 0 || lexiconAudit.clichesFound.length > 0)
  ) {
    const firstWeak = lexiconAudit.weakOpenersFound[0];
    const firstCliche = lexiconAudit.clichesFound[0];
    const upgradeSummary = firstWeak
      ? `Replace passive "${firstWeak.weakPhrase.trim()}" with ${firstWeak.strongAlternatives.slice(0, 3).join(', ')}`
      : `Remove cliché "${firstCliche?.phrase}" with verifiable outcomes`;
    rawTasks.push({
      id: 'resume-lexicon-verbs-cliches',
      title: `Upgrade ${lexiconAudit.weakOpenersFound.length + lexiconAudit.clichesFound.length} passive/cliché phrases with strong Action Verbs`,
      description: `${upgradeSummary} (Ted Rogers 6–7s scan · Action Verb + Task + Outcome). Open Career Profile Studio → Verbs & Keywords tab for 1-click rewrites.`,
      impact: 9,
      speed: 9,
      urgent: true,
      important: true,
      ruleTier: 'big',
      effort: '30m',
      category: 'Action Verbs',
      sourceLabel: 'Lexicon Audit',
    });
  }

  if (hasResume && (!detectedSignals.hasMetrics || lexiconAudit.metricRatioPct < 40)) {
    rawTasks.push({
      id: 'resume-quantify-metrics',
      title: `Quantify 50% of bullets in "${primaryResume?.title || 'Primary Resume'}" with metrics`,
      description:
        'Convert duty-based bullets into Action Verb + Task + Outcome metrics (% saved, users supported, latency reduced) per PwC, Goldman Sachs & university recruiter standards.',
      impact: 9,
      speed: 9,
      urgent: true,
      important: true,
      ruleTier: 'big',
      effort: '45m',
      category: 'Resume & ATS',
      sourceLabel: 'Resume Audit',
    });
  }

  if (hasContext && gapSkills.length > 0) {
    gapSkills.slice(0, 2).forEach((gap, idx) => {
      rawTasks.push({
        id: `resume-gap-skill-${idx}-${normalizeTitleKey(gap).slice(0, 24)}`,
        title: `Close "${gap}" skill gap for ${roleLabel}`,
        description: `Build hands-on proof covering ${gap} and add a measurable outcome bullet to your resume and portfolio.`,
        impact: 9,
        speed: idx === 0 ? 7 : 6,
        urgent: idx === 0,
        important: true,
        ruleTier: idx === 0 ? 'big' : 'medium',
        effort: '2h',
        category: 'Skill Gap',
        sourceLabel: 'Resume Gap Analysis',
      });
    });
  }

  if (hasResume && !details?.githubUrl && !detectedSignals.githubUrl && !profile.savedPortfolio) {
    rawTasks.push({
      id: 'resume-proof-portfolio',
      title: `Publish live portfolio & proof-of-work for ${roleLabel}`,
      description:
        'Connect 1–2 real-world projects from Projects Studio into Portfolio Studio and link them in your resume contact header.',
      impact: 8,
      speed: 7,
      urgent: false,
      important: true,
      ruleTier: 'medium',
      effort: '90m',
      category: 'Portfolio',
      sourceLabel: 'Resume Proof Check',
    });
  }

  if (hasResume) {
    rawTasks.push({
      id: `resume-ats-tailor-${normalizeTitleKey(roleLabel).slice(0, 20)}`,
      title: `Run ATS keyword scan & outreach kit for ${roleLabel}`,
      description:
        'Benchmark your primary resume against live job descriptions and generate tailored recruiter DMs + cover letter.',
      impact: 8,
      speed: 9,
      urgent: true,
      important: true,
      ruleTier: 'small',
      effort: '25m',
      category: 'ATS & Outreach',
      sourceLabel: 'Primary Resume',
    });
  }

  const suggestedTasks: SuggestedMatrixTask[] = rawTasks
    .filter((t) => !dismissed.has(t.id))
    .map((t) => ({
      ...t,
      alreadyAdded: existingTaskKeys.has(normalizeTitleKey(t.title)),
    }));

  // 2. Execution Roadmap Suggested Milestones
  const rawMilestones: Omit<SuggestedRoadmapMilestone, 'alreadyAdded'>[] = [];
  if (hasContext) {
    rawMilestones.push({
      id: `rm-resume-align-${normalizeTitleKey(roleLabel).slice(0, 20)}`,
      text: `Align primary resume & LinkedIn headline to ${roleLabel} (550–650 ATS-safe words)`,
      estimatedTime: '2 hrs',
      importance: 'must-know',
      suggestedPhaseTitle: 'Phase 1 · Resume & Positioning Alignment',
      sourceLabel: 'Primary Resume',
    });
    gapSkills.slice(0, 3).forEach((gap, idx) => {
      rawMilestones.push({
        id: `rm-gap-${idx}-${normalizeTitleKey(gap).slice(0, 24)}`,
        text: `Master ${gap} and ship a verifiable mini-deliverable`,
        estimatedTime: '4 hrs',
        importance: idx < 2 ? 'must-know' : 'recommended',
        suggestedPhaseTitle: 'Phase 2 · Resume Skill-Gap Closure',
        sourceLabel: 'Detected Skill Gap',
      });
    });
    rawMilestones.push({
      id: `rm-interview-loop-${normalizeTitleKey(roleLabel).slice(0, 20)}`,
      text: `Complete 2 full mock interview loops defending ${effectiveSkills.slice(0, 3).join(', ') || roleLabel} stories`,
      estimatedTime: '2 hrs',
      importance: 'recommended',
      suggestedPhaseTitle: 'Phase 3 · Interview & Outreach Execution',
      sourceLabel: 'Career Transition Plan',
    });
  }

  const suggestedMilestones: SuggestedRoadmapMilestone[] = rawMilestones
    .filter((m) => !dismissed.has(m.id))
    .map((m) => ({
      ...m,
      alreadyAdded: existingMilestoneKeys.has(normalizeTitleKey(m.text)),
    }));

  // 3. Daily Focus Tracker Suggested Rows
  const rawTrackerRows: Omit<SuggestedTrackerRow, 'alreadyAdded'>[] = [];
  if (hasContext) {
    rawTrackerRows.push({
      id: `trk-resume-audit-${normalizeTitleKey(roleLabel).slice(0, 18)}`,
      title: `Audit & tailor "${primaryResume?.title || 'Primary Resume'}" for ${roleLabel}`,
      status: 'Active',
      category: 'Resume',
      metric: hub?.lastOptimization ? `${hub.lastOptimization.overallMatchScore}%` : 'Target 85%+',
      notes: gapSkills.length > 0 ? `Add proof for: ${gapSkills.slice(0, 3).join(', ')}` : 'Quantify impact bullets',
    });
    if (gapSkills[0]) {
      rawTrackerRows.push({
        id: `trk-gap-proof-${normalizeTitleKey(gapSkills[0]).slice(0, 18)}`,
        title: `Build portfolio proof for ${gapSkills[0]}`,
        status: 'Queued',
        category: 'Skill Gap',
        metric: '1 Project',
        notes: `Closes top resume gap for ${roleLabel}`,
      });
    }
    rawTrackerRows.push({
      id: `trk-mock-prep-${normalizeTitleKey(roleLabel).slice(0, 18)}`,
      title: `Practice ${roleLabel} technical & STAR interview round`,
      status: 'Queued',
      category: 'Interview',
      metric: '6 Qs',
      notes: `Highlight ${effectiveSkills.slice(0, 3).join(', ') || 'core strengths'}`,
    });
  }

  const suggestedTrackerRows: SuggestedTrackerRow[] = rawTrackerRows
    .filter((r) => !dismissed.has(r.id))
    .map((r) => ({
      ...r,
      alreadyAdded: existingTrackerText.has(normalizeTitleKey(r.title)),
    }));

  // 4. Mind Map Branches
  const rawMindMapBranches: Omit<SuggestedMindMapBranch, 'alreadyAdded'>[] = [];
  if (hasContext) {
    if (effectiveSkills.length > 0) {
      rawMindMapBranches.push({
        id: 'mm-resume-strengths',
        label: `Resume Strengths (${effectiveSkills.slice(0, 3).join(', ')})`,
        notes: `Core capabilities detected from your resume and career profile: ${effectiveSkills.slice(0, 10).join(', ')}.`,
        importance: 'recommended',
        children: effectiveSkills.slice(0, 4).map((skill) => ({
          label: skill,
          notes: `Leverage ${skill} with quantified STAR stories and measurable impact metrics.`,
          importance: 'recommended' as TopicImportance,
        })),
      });
    }
    if (gapSkills.length > 0) {
      rawMindMapBranches.push({
        id: 'mm-resume-gaps',
        label: `Skill Gaps for ${roleLabel}`,
        notes: `High-priority keywords & capabilities to add for ${roleLabel}: ${gapSkills.join(', ')}.`,
        importance: 'must-know',
        children: gapSkills.slice(0, 4).map((gap) => ({
          label: gap,
          notes: `Target gap identified from resume/role analysis. Study fundamentals and build 1 proof project.`,
          importance: 'must-know' as TopicImportance,
        })),
      });
    }
    if (hasResume) {
      rawMindMapBranches.push({
        id: 'mm-lexicon-verbs',
        label: `Harvard OCS Verbs & Role Keywords (${lexiconAudit.communicationScore}/100)`,
        notes: `Recommended power verbs for ${lexiconAudit.matchedRolePackTitle}: ${lexiconAudit.recommendedPowerVerbs.slice(0, 6).join(', ')}.`,
        importance: 'recommended',
        children: [
          {
            label: `Power Verbs: ${lexiconAudit.recommendedPowerVerbs.slice(0, 3).join(', ')}`,
            notes: `Open every resume & interview bullet with high-agency ownership verbs (${lexiconAudit.recommendedPowerVerbs.join(', ')}).`,
            importance: 'must-know' as TopicImportance,
          },
          {
            label:
              lexiconAudit.missingRoleKeywords.length > 0
                ? `Keywords to Weave: ${lexiconAudit.missingRoleKeywords.slice(0, 2).map((k) => k.term).join(', ')}`
                : 'Institutional Keywords Covered',
            notes: lexiconAudit.topFixes.join(' '),
            importance: 'recommended' as TopicImportance,
          },
        ],
      });
    }
  }

  const suggestedMindMapBranches: SuggestedMindMapBranch[] = rawMindMapBranches
    .filter((b) => !dismissed.has(b.id))
    .map((b) => ({
      ...b,
      alreadyAdded: existingMindMapKeys.has(normalizeTitleKey(b.label)),
    }));

  // 5. Brain Dump Personalized Starter Prompts
  const suggestedBrainDumpPrompts: ResumeInterlinkBundle['suggestedBrainDumpPrompts'] = hasContext
    ? [
        {
          id: 'bd-transition',
          label: `Position my ${effectiveCurrentRole || 'background'} for ${roleLabel}`,
          mode: 'career-pivot',
          prompt: `Based on my resume (${effectiveSkills.slice(0, 6).join(', ') || 'my experience'}${effectiveYearsExperience ? `, ${effectiveYearsExperience}` : ''}), I want to transition into ${roleLabel}. My main gaps right now are ${gapSkills.slice(0, 3).join(', ') || 'proving senior impact'}. Help me clarify the blind spots and top 3 execution moves.`,
        },
        {
          id: 'bd-gaps',
          label: `Close ${gapSkills[0] || 'top skill'} gap fast`,
          mode: 'skill-sprint',
          prompt: `My resume is missing strong proof for ${gapSkills.slice(0, 3).join(', ') || 'key target role skills'}. Design a focused learning & build plan I can execute without getting overwhelmed.`,
        },
        {
          id: 'bd-unblock',
          label: 'Unblock shortlisting & interviews',
          mode: 'unblock',
          prompt: `I added my resume targeting ${roleLabel}, and I want to make sure recruiters shortlist me instead of filtering me out. What are the biggest positioning flaws and highest-leverage fixes this week?`,
        },
      ]
    : [];

  // 6. Courses & Projects Recommendations
  const recommendedCourseKeywords = dedupeStrings(
    [
      ...gapSkills,
      ...effectiveSkills.slice(0, 6),
      ...roleLabel.split(/[\s/,&-]+/).filter((w) => w.length > 2),
    ],
    14
  );

  const suggestedCustomCourseTopic = effectiveTargetRole
    ? `${effectiveTargetRole}: Mastering ${gapSkills.slice(0, 2).join(' & ') || effectiveSkills.slice(0, 2).join(' & ') || 'Production Systems'}`
    : gapSkills[0]
      ? `Hands-On ${gapSkills[0]} Production Mastery`
      : '';

  const suggestedProjectIdeas: SuggestedProjectIdea[] = hasContext
    ? [
        {
          id: 'proj-gap-flagship',
          title: `${roleLabel} — ${gapSkills[0] || 'Production'} Proof System`,
          summary: `End-to-end production project demonstrating ${gapSkills.slice(0, 2).join(' + ') || 'core architecture'} paired with your existing ${effectiveSkills.slice(0, 2).join(' & ') || 'engineering'} strengths.`,
          techStack: dedupeStrings([...effectiveSkills.slice(0, 3), ...gapSkills.slice(0, 2)], 5),
          gapAddressed: gapSkills[0] || 'Role-specific production proof',
        },
        {
          id: 'proj-metrics-case',
          title: `Real-World Benchmark & Observability Dashboard for ${roleLabel}`,
          summary: `Interactive proof-of-work app with automated evals, latency/cost telemetry, and a README case study you can cite directly on your resume.`,
          techStack: dedupeStrings(['TypeScript', ...effectiveSkills.slice(0, 2), ...gapSkills.slice(1, 2)], 4),
          gapAddressed: 'Quantified business & engineering impact',
        },
      ]
    : [];

  // 7. Portfolio Autofill
  const portfolioAutofill = {
    displayName: effectiveName || profile.name,
    heroHeadline:
      details?.headline ||
      hub?.lastOptimization?.suggestedHeadline ||
      `${roleLabel}${effectiveYearsExperience ? ` · ${effectiveYearsExperience}` : ''}`,
    aboutBio:
      details?.summary ||
      hub?.lastOptimization?.suggestedSummary ||
      (hasResume
        ? `${effectiveCurrentRole || roleLabel} skilled in ${effectiveSkills.slice(0, 6).join(', ')}. Focused on delivering measurable outcomes for ${roleLabel} roles.`
        : profile.refinedProblemStatement || profile.background || ''),
    coreSkills: effectiveSkills.slice(0, 12),
    contactEmail: details?.email || detectedSignals.email || '',
    githubUrl: details?.githubUrl || detectedSignals.githubUrl || '',
    linkedinUrl: details?.linkedinUrl || detectedSignals.linkedinUrl || '',
  };

  // 8. Interview Autofill
  const interviewAutofill = {
    targetRole: roleLabel,
    scenarioTitle: `${roleLabel} — Live Resume & Gap Defense`,
    scenarioBrief: `Hiring panel interview for ${roleLabel}. You are defending real projects from your resume (${effectiveSkills.slice(0, 5).join(', ') || 'your background'}) while the panel probes depth on ${gapSkills.slice(0, 2).join(' and ') || 'system trade-offs and measurable ROI'}.`,
    focusQuestions: [
      `Walk me through your highest-impact achievement as a ${effectiveCurrentRole || 'practitioner'} and how it maps to ${roleLabel}.`,
      gapSkills[0]
        ? `How would you architect a production solution using ${gapSkills[0]} under tight SLA constraints?`
        : `Describe a production trade-off where you improved reliability or reduced cost measurably.`,
      `Tell me about a time stakeholders pushed back on your technical direction and how you aligned them.`,
    ],
  };

  // 9. Mindset Autofill
  const mindsetAutofill = {
    milestoneFocus: effectiveTargetRole
      ? `Landing my next ${effectiveTargetRole} offer with calm authority`
      : 'Executing my career roadmap with calm, measurable focus',
    affirmations: hasContext
      ? [
          {
            id: 'mindset-strength',
            category: 'Resume Confidence',
            text: `My hands-on experience in ${effectiveSkills.slice(0, 3).join(', ') || 'solving complex problems'} already delivers real business value for ${roleLabel} teams.`,
          },
          {
            id: 'mindset-gap',
            category: 'Growth Focus',
            text: `Every hour I invest in mastering ${gapSkills[0] || 'my target craft'} compounds into undeniable interview readiness.`,
          },
        ]
      : [],
  };

  const pendingMatrix = suggestedTasks.filter((t) => !t.alreadyAdded).length;
  const pendingRoadmap = suggestedMilestones.filter((m) => !m.alreadyAdded).length;
  const pendingTracker = suggestedTrackerRows.filter((r) => !r.alreadyAdded).length;
  const pendingMindMap = suggestedMindMapBranches.filter((b) => !b.alreadyAdded).length;

  return {
    hasContext,
    hasResume,
    primaryResume,
    primaryCoverLetter,
    effectiveName,
    effectiveTargetRole,
    effectiveCurrentRole,
    effectiveYearsExperience,
    effectiveSkills,
    gapSkills,
    detectedSignals,
    lexiconAudit,
    settings,
    suggestedTasks,
    suggestedMilestones,
    suggestedTrackerRows,
    suggestedMindMapBranches,
    suggestedBrainDumpPrompts,
    recommendedCourseKeywords,
    suggestedCustomCourseTopic,
    suggestedProjectIdeas,
    portfolioAutofill,
    interviewAutofill,
    mindsetAutofill,
    pendingCounts: {
      matrix: pendingMatrix,
      roadmap: pendingRoadmap,
      tracker: pendingTracker,
      mindMap: pendingMindMap,
      total: pendingMatrix + pendingRoadmap + pendingTracker + pendingMindMap,
    },
  };
}

// ============================================================================
// SAFE, DEDUPLICATED, USER-CONTROLLED PROFILE UPDATERS
// ============================================================================

function ensureHub(prev: WorkspaceProfile): CareerProfileHubState {
  return prev.careerProfileHub || createEmptyCareerProfileHub(prev.name);
}

export function updateInterlinkSettings(
  prev: WorkspaceProfile,
  patch: Partial<WorkspaceInterlinkSettings>
): WorkspaceProfile {
  const hub = ensureHub(prev);
  const current = getInterlinkSettings(prev);
  return {
    ...prev,
    careerProfileHub: {
      ...hub,
      interlinkSettings: {
        ...current,
        ...patch,
      },
    },
    updatedAt: new Date().toISOString(),
  };
}

export function dismissInterlinkSuggestion(
  prev: WorkspaceProfile,
  suggestionId: string
): WorkspaceProfile {
  const current = getInterlinkSettings(prev);
  if (current.dismissedSuggestionIds.includes(suggestionId)) return prev;
  return updateInterlinkSettings(prev, {
    dismissedSuggestionIds: [...current.dismissedSuggestionIds, suggestionId],
  });
}

export function restoreDismissedInterlinkSuggestions(prev: WorkspaceProfile): WorkspaceProfile {
  return updateInterlinkSettings(prev, { dismissedSuggestionIds: [] });
}

/**
 * Non-destructively syncs extracted resume signals & career details into core workspace fields
 * while preserving user-entered custom values unless fillEmptyOnly is false.
 */
export function buildWorkspaceFieldsPatchFromResume(
  prev: WorkspaceProfile,
  resumeText: string,
  targetRoleHint?: string
): Partial<WorkspaceProfile> {
  const signals = extractLocalSignalsFromResume(resumeText);
  const hub = ensureHub(prev);
  const details = hub.details;
  const settings = getInterlinkSettings(prev);

  const patch: Partial<WorkspaceProfile> = {
    savedResumeText: resumeText,
  };

  if (!settings.syncProfileFields) {
    return patch;
  }

  const mergedSkills = dedupeStrings(
    [...(prev.skills || []), ...(details.skills || []), ...signals.skills],
    24
  );
  if (mergedSkills.length > 0) {
    patch.skills = mergedSkills;
  }

  if (!prev.targetRole.trim() && (targetRoleHint?.trim() || details.desiredRole.trim())) {
    patch.targetRole = (targetRoleHint || details.desiredRole).trim();
  }
  if (!prev.currentRole.trim() && (details.currentRole.trim() || signals.headlineHint)) {
    patch.currentRole = (details.currentRole || signals.headlineHint).trim();
  }
  if (!prev.yearsExperience.trim() && (details.yearsExperience.trim() || signals.yearsExperience)) {
    patch.yearsExperience = (details.yearsExperience || signals.yearsExperience).trim();
  }
  if (!prev.background.trim() && details.summary.trim()) {
    patch.background = details.summary.trim();
  }

  return patch;
}

export function applyTaskSuggestionToProfile(
  prev: WorkspaceProfile,
  suggestion: SuggestedMatrixTask
): WorkspaceProfile {
  const key = normalizeTitleKey(suggestion.title);
  if (prev.tasks.some((t) => normalizeTitleKey(t.title) === key)) {
    return prev;
  }
  const newTask: TaskItem = {
    id: uid('task'),
    title: suggestion.title,
    description: suggestion.description,
    impact: suggestion.impact,
    speed: suggestion.speed,
    urgent: suggestion.urgent,
    important: suggestion.important,
    ruleTier: suggestion.ruleTier,
    effort: suggestion.effort,
    category: suggestion.category,
    phaseIndex: 0,
    completed: false,
    pinnedToday: suggestion.urgent,
    createdAt: new Date().toISOString(),
  };
  return {
    ...prev,
    tasks: [newTask, ...prev.tasks],
    updatedAt: new Date().toISOString(),
  };
}

export function applyAllTaskSuggestionsToProfile(
  prev: WorkspaceProfile,
  suggestions: SuggestedMatrixTask[]
): WorkspaceProfile {
  let next = prev;
  for (const s of suggestions) {
    if (!s.alreadyAdded) {
      next = applyTaskSuggestionToProfile(next, s);
    }
  }
  return next;
}

export function applyMilestoneSuggestionToProfile(
  prev: WorkspaceProfile,
  suggestion: SuggestedRoadmapMilestone
): WorkspaceProfile {
  const key = normalizeTitleKey(suggestion.text);
  const exists = prev.roadmapPhases.some((p) =>
    p.milestones.some((m) => normalizeTitleKey(m.title) === key)
  );
  if (exists) return prev;

  const newMilestone = {
    id: uid('ms'),
    title: suggestion.text,
    estimatedTime: suggestion.estimatedTime,
    completed: false,
    importance: suggestion.importance,
  };

  if (prev.roadmapPhases.length === 0) {
    const phase: RoadmapPhase = {
      id: uid('phase'),
      timeframe: 'Weeks 1–2',
      title: suggestion.suggestedPhaseTitle,
      objective: 'Resume-aligned milestones to close gaps and accelerate shortlisting.',
      milestones: [newMilestone],
    };
    return {
      ...prev,
      roadmapPhases: [phase],
      updatedAt: new Date().toISOString(),
    };
  }

  // Match an existing Resume-Linked phase or append into the first phase
  const targetIdx = prev.roadmapPhases.findIndex((p) =>
    p.title.toLowerCase().includes('resume')
  );
  const insertIdx = targetIdx >= 0 ? targetIdx : 0;

  return {
    ...prev,
    roadmapPhases: prev.roadmapPhases.map((p, idx) =>
      idx === insertIdx ? { ...p, milestones: [...p.milestones, newMilestone] } : p
    ),
    updatedAt: new Date().toISOString(),
  };
}

export function applyAllMilestonesToProfile(
  prev: WorkspaceProfile,
  suggestions: SuggestedRoadmapMilestone[]
): WorkspaceProfile {
  let next = prev;
  for (const m of suggestions) {
    if (!m.alreadyAdded) {
      next = applyMilestoneSuggestionToProfile(next, m);
    }
  }
  return next;
}

export function applyTrackerRowSuggestionToProfile(
  prev: WorkspaceProfile,
  suggestion: SuggestedTrackerRow
): WorkspaceProfile {
  const key = normalizeTitleKey(suggestion.title);
  const exists = prev.tracker.rows.some((r) =>
    normalizeTitleKey(Object.values(r.values || {}).join(' ')).includes(key)
  );
  if (exists) return prev;

  const values: Record<string, string> = {};
  prev.tracker.columns.forEach((col, idx) => {
    const labelLower = col.label.toLowerCase();
    if (idx === 0) {
      values[col.key] = suggestion.title;
    } else if (col.type === 'status' || labelLower.includes('status') || labelLower.includes('stage')) {
      values[col.key] = suggestion.status;
    } else if (col.type === 'metric' || labelLower.includes('score') || labelLower.includes('metric') || labelLower.includes('target')) {
      values[col.key] = suggestion.metric;
    } else if (labelLower.includes('note') || labelLower.includes('next') || labelLower.includes('action')) {
      values[col.key] = suggestion.notes;
    } else if (labelLower.includes('category') || labelLower.includes('type') || labelLower.includes('track')) {
      values[col.key] = suggestion.category;
    } else {
      values[col.key] = idx === 1 ? suggestion.category : suggestion.notes;
    }
  });

  const newRow: TrackerRow = {
    id: uid('row'),
    values,
  };

  return {
    ...prev,
    tracker: {
      ...prev.tracker,
      rows: [newRow, ...prev.tracker.rows],
    },
    updatedAt: new Date().toISOString(),
  };
}

export function applyMindMapBranchToProfile(
  prev: WorkspaceProfile,
  branch: SuggestedMindMapBranch
): WorkspaceProfile {
  const key = normalizeTitleKey(branch.label);
  if (prev.mindMapNodes.some((n) => normalizeTitleKey(n.label) === key)) {
    return prev;
  }

  let nodes = [...prev.mindMapNodes];
  const existingRoot = nodes.find((n) => n.parentId === null);
  const rootNode: MindMapNode = existingRoot || {
    id: uid('node'),
    label: prev.targetRole || prev.name || 'Career Strategy',
    notes: 'Workspace root goal',
    parentId: null,
    x: 420,
    y: 80,
    depth: 0,
    importance: 'must-know',
  };
  if (!existingRoot) {
    nodes = [rootNode];
  }

  const branchNode: MindMapNode = {
    id: uid('node'),
    label: branch.label,
    notes: branch.notes,
    parentId: rootNode.id,
    x: rootNode.x,
    y: rootNode.y + 150,
    depth: 1,
    importance: branch.importance,
  };

  const childNodes: MindMapNode[] = branch.children.map((ch) => ({
    id: uid('node'),
    label: ch.label,
    notes: ch.notes,
    parentId: branchNode.id,
    x: branchNode.x,
    y: branchNode.y + 130,
    depth: 2,
    importance: ch.importance,
  }));

  const laidOut = autoLayoutMindMap([...nodes, branchNode, ...childNodes]);
  return {
    ...prev,
    mindMapNodes: laidOut,
    updatedAt: new Date().toISOString(),
  };
}

export function applyAllMindMapBranchesToProfile(
  prev: WorkspaceProfile,
  branches: SuggestedMindMapBranch[]
): WorkspaceProfile {
  let next = prev;
  for (const b of branches) {
    if (!b.alreadyAdded) {
      next = applyMindMapBranchToProfile(next, b);
    }
  }
  return next;
}

export interface ParsedResumeProfilePayload {
  fullName?: string;
  headline?: string;
  email?: string;
  phone?: string;
  location?: string;
  linkedinUrl?: string;
  githubUrl?: string;
  portfolioUrl?: string;
  currentRole?: string;
  desiredRole?: string;
  yearsExperience?: string;
  summary?: string;
  skills?: string[];
  certifications?: string[];
  experiences?: {
    id?: string;
    role: string;
    company: string;
    location: string;
    duration: string;
    highlights: string;
  }[];
  education?: {
    id?: string;
    degree: string;
    institution: string;
    year: string;
    details: string;
  }[];
}

const RESUME_AUTO_PREFIX = 'resume_auto_';

/**
 * Resets ALL profile, resume, and resume-derived workspace data to a completely clean state
 * when the user removes their added resume (preserving UI preferences and course progress).
 */
export function resetWorkspaceDataOnResumeRemoval(
  prev: WorkspaceProfile,
  options?: { keepCoverLetters?: boolean }
): WorkspaceProfile {
  const now = new Date().toISOString();
  const prevHub = ensureHub(prev);
  const keptDocs = options?.keepCoverLetters
    ? prevHub.documents.filter((d) => d.kind !== 'resume')
    : [];
  const emptyHub = createEmptyCareerProfileHub('');

  const isLegacySampleName = /sample|rpa to ai career sprint/i.test(prev.name || '');
  const nextWorkspaceName = isLegacySampleName ? 'My Career Workspace' : prev.name;

  return {
    ...prev,
    name: nextWorkspaceName,
    rawProblem: '',
    refinedProblemStatement: '',
    background: '',
    currentRole: '',
    targetRole: '',
    yearsExperience: '',
    skills: [],
    constraints: '',
    targetDeadline: '',
    blindSpots: [],
    tasks: [],
    mindMapNodes: [],
    mindMapSources: [],
    mindMapLastReport: undefined,
    roadmapPhases: [],
    customRoadmapMeta: null,
    tracker: {
      ...prev.tracker,
      rows: [],
    },
    brainDumpHistory: [],
    atsVault: null,
    savedResumeText: '',
    savedRepoKit: null,
    savedPortfolio: null,
    projects: [],
    interviewReports: [],
    assistantHistory: [],
    careerProfileHub: {
      ...emptyHub,
      documents: keptDocs,
    },
    mindset: prev.mindset
      ? {
          ...prev.mindset,
          affirmations: [],
          visualizationTitle: '',
          visualizationMilestone: '',
          visualizationScript: '',
          visualizationFavorite: false,
          savedVisualizations: [],
          calmResetScript: '',
        }
      : undefined,
    updatedAt: now,
  };
}

/**
 * Whenever a resume is uploaded, added, updated, or promoted to Primary,
 * actively updates Career Profile details, core workspace fields, Mind Map source,
 * and replaces any previous auto-synced resume suggestions across Matrix, Roadmap,
 * Daily Focus Tracker, and Mind Map — while preserving the user's own manual items.
 */
export function applyResumeDataUpdateToWorkspace(
  prev: WorkspaceProfile,
  params: {
    doc: CareerDocumentItem;
    parsedProfile?: ParsedResumeProfilePayload | null;
    nextDocuments?: CareerDocumentItem[];
  }
): WorkspaceProfile {
  const now = new Date().toISOString();
  const prevHub = ensureHub(prev);
  const prevDetails = prevHub.details;
  const { doc, parsedProfile } = params;
  const cleanText = (doc.content || '').trim();
  const signals = extractLocalSignalsFromResume(cleanText);

  const extractedSkills = dedupeStrings(
    [...(parsedProfile?.skills || []), ...signals.skills],
    24
  );
  const extractedCerts = dedupeStrings(parsedProfile?.certifications || [], 16);

  const nextExperiences =
    parsedProfile?.experiences && parsedProfile.experiences.length > 0
      ? parsedProfile.experiences.map((e) => ({
          id: e.id || uid('exp'),
          role: e.role || '',
          company: e.company || '',
          location: e.location || '',
          duration: e.duration || '',
          highlights: e.highlights || '',
        }))
      : [];

  const nextEducation =
    parsedProfile?.education && parsedProfile.education.length > 0
      ? parsedProfile.education.map((e) => ({
          id: e.id || uid('edu'),
          degree: e.degree || '',
          institution: e.institution || '',
          year: e.year || '',
          details: e.details || '',
        }))
      : [];

  const resolvedCurrentRole = (
    parsedProfile?.currentRole ||
    signals.headlineHint ||
    ''
  ).trim();
  const resolvedDesiredRole = (
    doc.targetRole ||
    parsedProfile?.desiredRole ||
    resolvedCurrentRole ||
    ''
  ).trim();
  const resolvedHeadline = (
    parsedProfile?.headline ||
    signals.headlineHint ||
    resolvedDesiredRole ||
    ''
  ).trim();
  const resolvedYears = (
    parsedProfile?.yearsExperience ||
    signals.yearsExperience ||
    ''
  ).trim();

  // Actively replace profile fields with the newly added resume's extracted data
  const updatedDetails = {
    ...prevDetails,
    fullName: (parsedProfile?.fullName || '').trim() || prevDetails.fullName,
    headline: resolvedHeadline,
    email: (parsedProfile?.email || signals.email || '').trim(),
    phone: (parsedProfile?.phone || signals.phone || '').trim(),
    location: (parsedProfile?.location || '').trim(),
    linkedinUrl: (parsedProfile?.linkedinUrl || signals.linkedinUrl || '').trim(),
    githubUrl: (parsedProfile?.githubUrl || signals.githubUrl || '').trim(),
    portfolioUrl: (parsedProfile?.portfolioUrl || '').trim(),
    currentRole: resolvedCurrentRole,
    desiredRole: resolvedDesiredRole,
    yearsExperience: resolvedYears,
    summary: (parsedProfile?.summary || '').trim(),
    skills: extractedSkills,
    certifications: extractedCerts,
    experiences: parsedProfile ? nextExperiences : prevDetails.experiences,
    education: parsedProfile ? nextEducation : prevDetails.education,
  };

  // Ensure doc is primary in documents list
  const baseDocs = params.nextDocuments ?? prevHub.documents;
  const existsInList = baseDocs.some((d) => d.id === doc.id);
  const nextDocs: CareerDocumentItem[] = (
    existsInList
      ? baseDocs.map((d) =>
          d.id === doc.id
            ? { ...doc, isPrimary: true, updatedAt: now }
            : d.kind === 'resume'
              ? { ...d, isPrimary: false }
              : d
        )
      : [
          { ...doc, isPrimary: true, updatedAt: now },
          ...baseDocs.map((d) => (d.kind === 'resume' ? { ...d, isPrimary: false } : d)),
        ]
  );

  // Strip previous auto-synced resume artifacts so old resume data never lingers
  const cleanedTasks = prev.tasks.filter((t) => !t.id.startsWith(RESUME_AUTO_PREFIX));
  const cleanedPhases = prev.roadmapPhases
    .map((ph) => ({
      ...ph,
      milestones: ph.milestones.filter((m) => !m.id.startsWith(RESUME_AUTO_PREFIX)),
    }))
    .filter((ph) => !(ph.id.startsWith(RESUME_AUTO_PREFIX) && ph.milestones.length === 0));
  const cleanedTrackerRows = prev.tracker.rows.filter(
    (r) => !r.id.startsWith(RESUME_AUTO_PREFIX)
  );
  const cleanedMindMapNodes = prev.mindMapNodes.filter(
    (n) => !n.id.startsWith(RESUME_AUTO_PREFIX)
  );

  // Keep or refresh Primary Resume source in Mind Map Sources
  const nonResumeSources = (prev.mindMapSources || []).filter(
    (s) => s.id !== `${RESUME_AUTO_PREFIX}source_resume`
  );
  const nextMindMapSources = cleanText
    ? [
        {
          id: `${RESUME_AUTO_PREFIX}source_resume`,
          title: `Primary Resume: ${doc.title}`,
          kind: 'resume' as const,
          content: cleanText.slice(0, 12000),
          enabled: true,
          addedAt: now,
        },
        ...nonResumeSources,
      ]
    : nonResumeSources;

  const settings = getInterlinkSettings(prev);

  // Intermediate profile with updated resume, profile fields, and cleared stale caches
  let nextProfile: WorkspaceProfile = {
    ...prev,
    savedResumeText: cleanText,
    currentRole: resolvedCurrentRole,
    targetRole: resolvedDesiredRole,
    yearsExperience: resolvedYears,
    skills: extractedSkills,
    background: updatedDetails.summary || (resolvedCurrentRole ? `${resolvedCurrentRole}${resolvedYears ? ` (${resolvedYears})` : ''}` : ''),
    tasks: cleanedTasks,
    roadmapPhases: cleanedPhases,
    tracker: {
      ...prev.tracker,
      rows: cleanedTrackerRows,
    },
    mindMapNodes: cleanedMindMapNodes,
    mindMapSources: nextMindMapSources,
    atsVault: null,
    savedPortfolio: null,
    careerProfileHub: {
      ...prevHub,
      details: updatedDetails,
      documents: nextDocs,
      lastOptimization: null,
      futureSkillsReport: null,
      interlinkSettings: {
        ...settings,
        dismissedSuggestionIds: [],
        lastSyncedAt: now,
      },
    },
    updatedAt: now,
  };

  // Automatically populate fresh resume-linked items across Matrix, Roadmap, Tracker & Mind Map
  if (settings.autoSyncEnabled && cleanText) {
    const freshBundle = buildResumeInterlinkBundle(nextProfile);

    // 1. Fresh Priority Matrix tasks
    const newTasks: TaskItem[] = freshBundle.suggestedTasks
      .filter((s) => !s.alreadyAdded)
      .map((s, idx) => ({
        id: `${RESUME_AUTO_PREFIX}task_${idx}_${Date.now()}`,
        title: s.title,
        description: s.description,
        impact: s.impact,
        speed: s.speed,
        urgent: s.urgent,
        important: s.important,
        ruleTier: s.ruleTier,
        effort: s.effort,
        category: s.category,
        phaseIndex: 0,
        completed: false,
        pinnedToday: s.urgent,
        createdAt: now,
      }));

    // 2. Fresh Execution Roadmap milestones
    const newMilestones = freshBundle.suggestedMilestones
      .filter((m) => !m.alreadyAdded)
      .map((m, idx) => ({
        id: `${RESUME_AUTO_PREFIX}ms_${idx}_${Date.now()}`,
        title: m.text,
        estimatedTime: m.estimatedTime,
        completed: false,
        importance: m.importance,
      }));

    let nextPhases = [...nextProfile.roadmapPhases];
    if (newMilestones.length > 0) {
      if (nextPhases.length === 0) {
        nextPhases = [
          {
            id: `${RESUME_AUTO_PREFIX}phase_${Date.now()}`,
            timeframe: 'Weeks 1–2',
            title: `Phase 1 · ${resolvedDesiredRole || 'Resume'} Alignment & Gap Closure`,
            objective: `Execute high-leverage milestones derived from "${doc.title}".`,
            milestones: newMilestones,
          },
        ];
      } else {
        const resumePhaseIdx = nextPhases.findIndex(
          (p) => p.id.startsWith(RESUME_AUTO_PREFIX) || p.title.toLowerCase().includes('resume')
        );
        const targetIdx = resumePhaseIdx >= 0 ? resumePhaseIdx : 0;
        nextPhases = nextPhases.map((p, i) =>
          i === targetIdx ? { ...p, milestones: [...p.milestones, ...newMilestones] } : p
        );
      }
    }

    // 3. Fresh Daily Focus Tracker rows
    const newTrackerRows: TrackerRow[] = freshBundle.suggestedTrackerRows
      .filter((r) => !r.alreadyAdded)
      .map((r, idx) => {
        const values: Record<string, string> = {};
        nextProfile.tracker.columns.forEach((col, cIdx) => {
          const labelLower = col.label.toLowerCase();
          if (cIdx === 0) values[col.key] = r.title;
          else if (col.type === 'status' || labelLower.includes('status') || labelLower.includes('stage'))
            values[col.key] = r.status;
          else if (col.type === 'metric' || labelLower.includes('score') || labelLower.includes('metric'))
            values[col.key] = r.metric;
          else if (labelLower.includes('note') || labelLower.includes('next') || labelLower.includes('action'))
            values[col.key] = r.notes;
          else if (labelLower.includes('category') || labelLower.includes('type') || labelLower.includes('track'))
            values[col.key] = r.category;
          else values[col.key] = cIdx === 1 ? r.category : r.notes;
        });
        return {
          id: `${RESUME_AUTO_PREFIX}row_${idx}_${Date.now()}`,
          values,
        };
      });

    // 4. Fresh Mind Map root/branches
    let nextNodes = [...nextProfile.mindMapNodes];
    let existingRoot = nextNodes.find((n) => n.parentId === null);
    if (!existingRoot && freshBundle.suggestedMindMapBranches.length > 0) {
      existingRoot = {
        id: `${RESUME_AUTO_PREFIX}root_${Date.now()}`,
        label: resolvedDesiredRole || resolvedCurrentRole || doc.title || 'Career Strategy',
        notes: updatedDetails.summary || `Generated from ${doc.title}`,
        parentId: null,
        x: 420,
        y: 80,
        depth: 0,
        importance: 'must-know',
      };
      nextNodes.push(existingRoot);
    } else if (existingRoot && existingRoot.id.startsWith(RESUME_AUTO_PREFIX)) {
      existingRoot = {
        ...existingRoot,
        label: resolvedDesiredRole || resolvedCurrentRole || doc.title || existingRoot.label,
      };
      nextNodes = nextNodes.map((n) => (n.id === existingRoot!.id ? existingRoot! : n));
    }

    if (existingRoot) {
      freshBundle.suggestedMindMapBranches.forEach((br, bIdx) => {
        if (br.alreadyAdded) return;
        const brId = `${RESUME_AUTO_PREFIX}br_${bIdx}_${Date.now()}`;
        nextNodes.push({
          id: brId,
          label: br.label,
          notes: br.notes,
          parentId: existingRoot!.id,
          x: existingRoot!.x,
          y: existingRoot!.y + 150,
          depth: 1,
          importance: br.importance,
        });
        br.children.forEach((ch, cIdx) => {
          nextNodes.push({
            id: `${RESUME_AUTO_PREFIX}ch_${bIdx}_${cIdx}_${Date.now()}`,
            label: ch.label,
            notes: ch.notes,
            parentId: brId,
            x: existingRoot!.x + 220,
            y: existingRoot!.y + 260,
            depth: 2,
            importance: ch.importance,
          });
        });
      });
    }

    nextProfile = {
      ...nextProfile,
      tasks: [...newTasks, ...nextProfile.tasks],
      roadmapPhases: nextPhases,
      tracker: {
        ...nextProfile.tracker,
        rows: [...newTrackerRows, ...nextProfile.tracker.rows],
      },
      mindMapNodes: nextNodes.length > 0 ? autoLayoutMindMap(nextNodes) : [],
    };
  }

  const isLegacySampleOrGenericName =
    /sample|rpa to ai career sprint/i.test(nextProfile.name || '') ||
    /^my (career )?workspace$/i.test((nextProfile.name || '').trim());
  if (
    isLegacySampleOrGenericName &&
    (resolvedDesiredRole || resolvedCurrentRole || updatedDetails.fullName)
  ) {
    nextProfile = {
      ...nextProfile,
      name: resolvedDesiredRole
        ? `${resolvedDesiredRole} Sprint`
        : resolvedCurrentRole
          ? `${resolvedCurrentRole} Workspace`
          : `${updatedDetails.fullName}'s Workspace`,
    };
  }

  return nextProfile;
}

