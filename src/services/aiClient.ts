import {
  AtsKeywordMatrix,
  CareerProfileDetails,
  CoachTone,
  DomainPreset,
  InstitutionalKeywordItem,
  InterviewDifficulty,
  InterviewQA,
  InterviewReport,
  InterviewTrack,
  OutreachAudience,
  PortfolioSpec,
  PrioritizationFramework,
  RepoKitResult,
  ResumeTemplateStyle,
  TailoredResumeStructured,
  WorkspaceProfile,
} from '../types';
import { GeneratedWorkspacePayload } from '../utils/workspaceHelpers';

async function postJson<T>(url: string, body: unknown, timeoutMs = 75000): Promise<T> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error((data as { error?: string }).error || `Request failed (${response.status})`);
    }
    return data as T;
  } catch (err: unknown) {
    if ((err as { name?: string })?.name === 'AbortError') {
      throw new Error('The AI request timed out. Please try again.');
    }
    if (err instanceof TypeError && /fetch|network/i.test(err.message)) {
      throw new Error('Unable to reach the server. Please check your internet connection and retry.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

function buildProfileContext(profile: WorkspaceProfile) {
  return {
    name: profile.name,
    domain: profile.domain,
    currentRole: profile.currentRole,
    targetRole: profile.targetRole,
    yearsExperience: profile.yearsExperience,
    skills: profile.skills,
    constraints: profile.constraints,
    background: profile.background,
    targetDeadline: profile.targetDeadline,
    refinedProblemStatement: profile.refinedProblemStatement,
    coachTone: profile.preferences.coachTone,
    prioritizationFramework: profile.preferences.prioritizationFramework,
  };
}

export async function generateWorkspaceWithAI(params: {
  workspaceName: string;
  domain: DomainPreset;
  rawProblem: string;
  background: string;
  currentRole: string;
  targetRole: string;
  yearsExperience: string;
  skills: string[];
  constraints: string;
  targetDeadline: string;
  coachTone: CoachTone;
  prioritizationFramework: PrioritizationFramework;
}): Promise<GeneratedWorkspacePayload> {
  return postJson<GeneratedWorkspacePayload>('/api/ai/generate-workspace', params, 95000);
}

export interface DeadlineSuggestionOption {
  pace: 'Accelerated' | 'Balanced' | 'Steady' | string;
  timeframe: string;
  weeklyHours: string;
  summary: string;
}

export interface DeadlineSuggestionResponse {
  recommendedDeadline: string;
  rationale: string;
  options: DeadlineSuggestionOption[];
}

export async function suggestDeadlineWithAI(params: {
  domain: DomainPreset;
  currentRole?: string;
  targetRole?: string;
  yearsExperience?: string;
  skills?: string[];
  targetSkills?: string[];
  rawProblem?: string;
  constraints?: string;
  experienceLevel?: 'beginner' | 'pro';
}): Promise<DeadlineSuggestionResponse> {
  return postJson<DeadlineSuggestionResponse>('/api/ai/suggest-deadline', params);
}

export interface ReframeBrainDumpResponse {
  reframedSummary: string;
  coachingNote: string;
  blindSpots: { title: string; detail: string; mitigation: string }[];
  suggestedTasks: {
    title: string;
    description: string;
    impact: number;
    speed: number;
    urgent: boolean;
    important: boolean;
    ruleTier: 'big' | 'medium' | 'small';
    effort: string;
    category: string;
  }[];
}

export async function reframeBrainDumpWithAI(
  rawText: string,
  profile: WorkspaceProfile,
  thoughtMode?: string
): Promise<ReframeBrainDumpResponse> {
  return postJson<ReframeBrainDumpResponse>('/api/ai/reframe-braindump', {
    rawText,
    thoughtMode: thoughtMode || 'unblock',
    profileContext: buildProfileContext(profile),
  });
}

export interface ExpandNodeResponse {
  coachInsight: string;
  children: { label: string; notes: string }[];
}

export async function expandMindMapNodeWithAI(params: {
  nodeLabel: string;
  nodeNotes: string;
  ancestorPath: string[];
  existingChildren: string[];
  profile: WorkspaceProfile;
}): Promise<ExpandNodeResponse> {
  return postJson<ExpandNodeResponse>('/api/ai/expand-node', {
    nodeLabel: params.nodeLabel,
    nodeNotes: params.nodeNotes,
    ancestorPath: params.ancestorPath,
    existingChildren: params.existingChildren,
    profileContext: buildProfileContext(params.profile),
  });
}

export async function generateAtsKeywordsWithAI(params: {
  targetRole: string;
  targetRegion: string;
  proStrictness: boolean;
  profile: WorkspaceProfile;
}): Promise<AtsKeywordMatrix> {
  return postJson<AtsKeywordMatrix>('/api/ai/ats-keywords', {
    targetRole: params.targetRole,
    targetRegion: params.targetRegion,
    proStrictness: params.proStrictness,
    profileContext: buildProfileContext(params.profile),
  });
}

export interface AtsGapBulletsResponse {
  improvedSummary: string;
  bullets: { text: string; keywordsCovered: string[] }[];
}

export async function generateAtsGapBulletsWithAI(params: {
  resumeText: string;
  missingKeywords: string[];
  targetRole: string;
  targetRegion: string;
  profile: WorkspaceProfile;
}): Promise<AtsGapBulletsResponse> {
  return postJson<AtsGapBulletsResponse>('/api/ai/ats-gap-bullets', {
    resumeText: params.resumeText,
    missingKeywords: params.missingKeywords,
    targetRole: params.targetRole,
    targetRegion: params.targetRegion,
    profileContext: buildProfileContext(params.profile),
  });
}

export interface OutreachKitResponse {
  resumeSummary: string;
  quantifiedBullets: string[];
  coverLetter: string;
  outreachSubject: string;
  outreachMessage: string;
}

export async function generateOutreachKitWithAI(params: {
  jobDescription: string;
  audience: OutreachAudience;
  targetCompany: string;
  profile: WorkspaceProfile;
}): Promise<OutreachKitResponse> {
  return postJson<OutreachKitResponse>('/api/ai/outreach-kit', {
    jobDescription: params.jobDescription,
    audience: params.audience,
    targetCompany: params.targetCompany,
    profileContext: buildProfileContext(params.profile),
  });
}

export async function generateRepoKitWithAI(params: {
  projectName: string;
  projectSummary: string;
  techStack: string;
  includeCiDocker: boolean;
  profile: WorkspaceProfile;
}): Promise<RepoKitResult> {
  return postJson<RepoKitResult>('/api/ai/repo-kit', {
    projectName: params.projectName,
    projectSummary: params.projectSummary,
    techStack: params.techStack,
    includeCiDocker: params.includeCiDocker,
    profileContext: buildProfileContext(params.profile),
  }, 95000);
}

export async function generatePortfolioSpecWithAI(params: {
  displayName: string;
  headline: string;
  contactEmail: string;
  githubUrl: string;
  linkedinUrl: string;
  profile: WorkspaceProfile;
}): Promise<PortfolioSpec> {
  return postJson<PortfolioSpec>('/api/ai/portfolio-builder', {
    displayName: params.displayName,
    headline: params.headline,
    contactEmail: params.contactEmail,
    githubUrl: params.githubUrl,
    linkedinUrl: params.linkedinUrl,
    profileContext: {
      ...buildProfileContext(params.profile),
      roadmapPhases: params.profile.roadmapPhases,
      tasks: params.profile.tasks,
    },
  });
}

export interface InterviewStepResponse {
  interviewerReaction: string;
  isFollowUp: boolean;
  depthCheckNote: string;
  nextQuestion: string;
  focusTip: string;
}

export async function nextInterviewStepWithAI(params: {
  track: InterviewTrack;
  difficulty: InterviewDifficulty;
  history: InterviewQA[];
  questionNumber: number;
  totalQuestions: number;
  profile: WorkspaceProfile;
}): Promise<InterviewStepResponse> {
  return postJson<InterviewStepResponse>('/api/ai/interview-step', {
    track: params.track,
    difficulty: params.difficulty,
    history: params.history,
    questionNumber: params.questionNumber,
    totalQuestions: params.totalQuestions,
    profileContext: buildProfileContext(params.profile),
  });
}

export async function generateInterviewReportWithAI(params: {
  track: InterviewTrack;
  difficulty: InterviewDifficulty;
  history: InterviewQA[];
  profile: WorkspaceProfile;
}): Promise<Omit<InterviewReport, 'id' | 'createdAt' | 'track' | 'difficulty'>> {
  return postJson<Omit<InterviewReport, 'id' | 'createdAt' | 'track' | 'difficulty'>>(
    '/api/ai/interview-report',
    {
      track: params.track,
      difficulty: params.difficulty,
      history: params.history,
      profileContext: buildProfileContext(params.profile),
    },
    95000
  );
}

export interface MindsetSessionResponse {
  affirmations: { text: string; category: string }[];
  visualizationTitle: string;
  visualizationScript: string;
  calmResetScript: string;
  languageCode?: string;
}

export async function generateMindsetSessionWithAI(params: {
  milestoneFocus?: string;
  profile: WorkspaceProfile;
  languageCode?: string;
  languageLabel?: string;
}): Promise<MindsetSessionResponse> {
  return postJson<MindsetSessionResponse>('/api/ai/mindset-session', {
    milestoneFocus: params.milestoneFocus || '',
    languageCode: params.languageCode || 'en-US',
    languageLabel: params.languageLabel || 'English (US)',
    profileContext: buildProfileContext(params.profile),
  });
}

export async function translateMindsetSessionWithAI(params: {
  targetLanguageCode: string;
  targetLanguageLabel: string;
  affirmations: { id: string; text: string; category: string }[];
  visualizationTitle: string;
  visualizationScript: string;
  calmResetScript: string;
}): Promise<{
  affirmations: { id: string; text: string; category: string }[];
  visualizationTitle: string;
  visualizationScript: string;
  calmResetScript: string;
  languageCode: string;
}> {
  return postJson('/api/ai/mindset-translate', params);
}

export interface MindsetSpeechResponse {
  audioBase64: string;
  mimeType: string;
  spokenText: string;
  languageCode: string;
  voice: string;
}

export async function synthesizeMindsetSpeechWithAI(params: {
  text: string;
  languageCode: string;
  languageLabel: string;
  voice?: string;
  ensureLanguage?: boolean;
}): Promise<MindsetSpeechResponse> {
  return postJson<MindsetSpeechResponse>('/api/ai/mindset-tts', params, 95000);
}

export interface CustomRoleRoadmapResponse {
  blueprintSummary: string;
  meta: {
    targetRole: string;
    currentSkills: string[];
    targetSkills: string[];
    experienceLevel: string;
    timeline: string;
  };
  mindMap: {
    rootLabel: string;
    rootNotes: string;
    branches: {
      label: string;
      notes: string;
      importance: string;
      whyImportant: string;
      children: {
        label: string;
        notes: string;
        importance: string;
        whyImportant: string;
      }[];
    }[];
  };
  roadmapPhases: {
    title: string;
    timeframe: string;
    objective: string;
    milestones: {
      title: string;
      estimatedTime: string;
      importance: string;
      whyImportant: string;
    }[];
  }[];
}

export async function generateCustomRoleRoadmapWithAI(params: {
  targetRole: string;
  currentSkills: string[];
  targetSkills: string[];
  experienceLevel: string;
  timeline: string;
  focusNote?: string;
  profile: WorkspaceProfile;
}): Promise<CustomRoleRoadmapResponse> {
  return postJson<CustomRoleRoadmapResponse>('/api/ai/custom-role-roadmap', {
    targetRole: params.targetRole,
    currentSkills: params.currentSkills,
    targetSkills: params.targetSkills,
    experienceLevel: params.experienceLevel,
    timeline: params.timeline,
    focusNote: params.focusNote || '',
    profileContext: buildProfileContext(params.profile),
  }, 95000);
}

export interface MindMapNodeDetailResponse {
  overview: string;
  courseBridgeExcerpt?: string;
  sourceCitations?: string[];
  keyConcepts: { title: string; explanation: string }[];
  prerequisites: string[];
  pitfalls: string[];
  codeOrExample: string;
  interviewQuestions: { question: string; strongAnswer: string }[];
  resources: { title: string; url: string; type: string }[];
  practiceChecklist: string[];
}

export interface MindMapSourcePayload {
  title: string;
  kind: string;
  content: string;
  url?: string;
}

export async function generateMindMapNodeDetailWithAI(params: {
  nodeLabel: string;
  nodeNotes: string;
  whyImportant?: string;
  importance?: string;
  ancestorPath: string[];
  sourceUrl?: string;
  sources?: MindMapSourcePayload[];
  connectedCourseHint?: string;
  profile: WorkspaceProfile;
}): Promise<MindMapNodeDetailResponse> {
  return postJson<MindMapNodeDetailResponse>('/api/ai/mindmap-node-detail', {
    nodeLabel: params.nodeLabel,
    nodeNotes: params.nodeNotes,
    whyImportant: params.whyImportant || '',
    importance: params.importance || 'recommended',
    ancestorPath: params.ancestorPath,
    sourceUrl: params.sourceUrl || '',
    sources: params.sources || [],
    connectedCourseHint: params.connectedCourseHint || '',
    profileContext: buildProfileContext(params.profile),
  }, 95000);
}

export interface MindMapFromSourcesResponse {
  summary: string;
  mindMap: {
    rootLabel: string;
    rootNotes: string;
    branches: {
      label: string;
      notes: string;
      importance: string;
      whyImportant: string;
      children: {
        label: string;
        notes: string;
        importance: string;
        whyImportant: string;
      }[];
    }[];
  };
}

export async function generateMindMapFromSourcesWithAI(params: {
  focusTopic: string;
  sources: MindMapSourcePayload[];
  profile: WorkspaceProfile;
}): Promise<MindMapFromSourcesResponse> {
  return postJson<MindMapFromSourcesResponse>('/api/ai/mindmap-from-sources', {
    focusTopic: params.focusTopic,
    sources: params.sources,
    profileContext: buildProfileContext(params.profile),
  }, 95000);
}

export interface MindMapReportResponse {
  title: string;
  markdown: string;
  generatedAt: string;
}

export async function generateMindMapReportWithAI(params: {
  rootLabel: string;
  outlineText: string;
  sources: { title: string; kind: string }[];
  connectedCourses: string[];
  profile: WorkspaceProfile;
}): Promise<MindMapReportResponse> {
  return postJson<MindMapReportResponse>('/api/ai/mindmap-report', {
    rootLabel: params.rootLabel,
    outlineText: params.outlineText,
    sources: params.sources,
    connectedCourses: params.connectedCourses,
    profileContext: buildProfileContext(params.profile),
  }, 95000);
}

export interface ProjectScaffoldResponse {
  title: string;
  tagline: string;
  role: string;
  stack: string[];
  problem: string;
  solution: string;
  architecture: string;
  impactMetrics: string;
  features: string[];
  folderStructure: string;
  readmeMarkdown: string;
  files: { filename: string; language: string; content: string }[];
}

export async function generateProjectScaffoldWithAI(params: {
  title: string;
  ideaDescription: string;
  category: string;
  stack: string[];
  customRequirements?: string;
  profile: WorkspaceProfile;
}): Promise<ProjectScaffoldResponse> {
  return postJson<ProjectScaffoldResponse>('/api/ai/project-scaffold', {
    title: params.title,
    ideaDescription: params.ideaDescription,
    category: params.category,
    stack: params.stack,
    customRequirements: params.customRequirements || '',
    profileContext: buildProfileContext(params.profile),
  }, 95000);
}

export interface GeneratedCourseResponse {
  title: string;
  subtitle: string;
  category: string;
  estimatedHours: string;
  modules: {
    title: string;
    objective: string;
    lessons: {
      title: string;
      duration: string;
      summary: string;
      contentMarkdown: string;
      codeExample: string;
      keyTakeaways: string[];
      quiz: {
        question: string;
        options: string[];
        correctIndex: number;
        explanation: string;
      };
    }[];
  }[];
  projects: {
    title: string;
    difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
    description: string;
    stack: string[];
    acceptanceCriteria: string[];
    freeAiPrompt: string;
    selfCodedGuide: string;
  }[];
}

export async function generateCourseWithAI(params: {
  topic: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  goalNote?: string;
  profile: WorkspaceProfile;
}): Promise<GeneratedCourseResponse> {
  return postJson<GeneratedCourseResponse>('/api/ai/generate-course', {
    topic: params.topic,
    level: params.level,
    goalNote: params.goalNote || '',
    profileContext: buildProfileContext(params.profile),
  }, 95000);
}

export interface ScenarioStepResponse {
  injectAlert: string;
  stakeholderRole: string;
  nextPrompt: string;
  liveFeedback: string;
  signals: {
    decisionClarity: number;
    technicalDepth: number;
    stakeholderComposure: number;
    tradeoffRigor: number;
  };
  coachingTip: string;
}

export async function nextScenarioStepWithAI(params: {
  scenarioTitle: string;
  scenarioBrief: string;
  difficulty: InterviewDifficulty;
  turnNumber: number;
  totalTurns: number;
  turns: {
    injectAlert: string;
    stakeholderRole: string;
    prompt: string;
    userResponse?: string;
  }[];
  profile: WorkspaceProfile;
}): Promise<ScenarioStepResponse> {
  return postJson<ScenarioStepResponse>('/api/ai/scenario-interview-step', {
    scenarioTitle: params.scenarioTitle,
    scenarioBrief: params.scenarioBrief,
    difficulty: params.difficulty,
    turnNumber: params.turnNumber,
    totalTurns: params.totalTurns,
    turns: params.turns,
    profileContext: buildProfileContext(params.profile),
  });
}

export interface ExtractDocumentResponse {
  extractedText: string;
  suggestedTitle: string;
  parsedProfile?: Partial<CareerProfileDetails> & {
    experiences?: {
      role: string;
      company: string;
      location: string;
      duration: string;
      highlights: string;
    }[];
    education?: {
      degree: string;
      institution: string;
      year: string;
      details: string;
    }[];
  };
}

export async function extractDocumentTextWithAI(params: {
  fileName: string;
  mimeType: string;
  base64Data: string;
  extractProfileFields?: boolean;
}): Promise<ExtractDocumentResponse> {
  return postJson<ExtractDocumentResponse>('/api/ai/extract-document-text', params, 95000);
}

export interface OptimizeProfileResumeResponse {
  overallMatchScore: number;
  executiveVerdict: string;
  roleAlignmentStrengths: string[];
  criticalGaps: string[];
  suggestedHeadline: string;
  suggestedSummary: string;
  suggestedSkillsToAdd: string[];
  profileActionItems: { area: string; recommendation: string; priority: string }[];
  resumeBulletRewrites: { original: string; improved: string; principle: string }[];
  coverLetterFeedback: string[];
  institutionalKeywords: InstitutionalKeywordItem[];
}

export async function optimizeProfileResumeWithAI(params: {
  desiredRole: string;
  resumeText?: string;
  coverLetterText?: string;
  profileDetails: CareerProfileDetails;
  coachTone?: CoachTone;
}): Promise<OptimizeProfileResumeResponse> {
  return postJson<OptimizeProfileResumeResponse>('/api/ai/optimize-profile-resume', params, 95000);
}

export interface BuildTailoredResumeResponse {
  title: string;
  atsMatchBefore: number;
  atsMatchAfter: number;
  summaryOfChanges: string[];
  appliedKeywords: { keyword: string; source: string; whereUsed: string }[];
  missingJdKeywords: { keyword: string; source: string; guidance: string }[];
  structured: TailoredResumeStructured;
  markdownContent: string;
}

export async function buildTailoredResumeWithAI(params: {
  targetRole: string;
  companyName?: string;
  jobDescription: string;
  baseResumeText?: string;
  profileDetails: CareerProfileDetails;
  institutions: string[];
  templateStyle: ResumeTemplateStyle;
  targetCountry?: string;
  countryFormatId?: string;
  countryFormatName?: string;
  countryFormatGuidelines?: string;
  customKeywords?: string[];
}): Promise<BuildTailoredResumeResponse> {
  return postJson<BuildTailoredResumeResponse>('/api/ai/build-tailored-resume', params, 95000);
}

export interface DynamicStaticResumeResponse {
  mode: 'dynamic' | 'static';
  modeLabel: string;
  targetCountryUsed: string;
  contactInfo: string;
  professionalSummary: string;
  workExperienceText: string;
  projectsText: string;
  skillsText: string;
  certificationsText: string;
  educationText: string;
  optionalAddOnsText: string;
  extractedKeywords: string[];
  quantifiedBulletsPct: number;
  grammarAndToneNotes: string[];
  markdownResume: string;
  sectionWordCounts: {
    contactInfo: number;
    professionalSummary: number;
    workExperience: number;
    projects: number;
    skills: number;
    certifications: number;
    education: number;
    optionalAddOns: number;
  };
  totalWordCount: number;
  withinTargetBudget: boolean;
}

export async function buildDynamicOrStaticResumeWithAI(params: {
  mode: 'dynamic' | 'static';
  oldCvText?: string;
  jobDescription?: string;
  targetCountry?: string;
  targetRole?: string;
  profileDetails?: CareerProfileDetails;
}): Promise<DynamicStaticResumeResponse> {
  return postJson<DynamicStaticResumeResponse>('/api/ai/build-dynamic-static-resume', params, 95000);
}

export interface XyzCoverLetterResponse {
  subjectLine: string;
  coverLetterText: string;
  xyzHighlights: { xWhat: string; yHow: string; zResult: string }[];
  clichesAvoided: string[];
  wordCount: number;
  withinBudget: boolean;
}

export async function generateXyzCoverLetterWithAI(params: {
  resumeText?: string;
  jobDescription?: string;
  targetRole?: string;
  companyName?: string;
  targetCountry?: string;
  profileDetails?: CareerProfileDetails;
}): Promise<XyzCoverLetterResponse> {
  return postJson<XyzCoverLetterResponse>('/api/ai/generate-xyz-cover-letter', params);
}

export interface LinkedInProfilePackResponse {
  action: 'profile-pack';
  headline: string;
  aboutSection: string;
  aboutWordCount: number;
  experienceBullets: string[];
  bannerHooks: string[];
  networkingMessage: string;
}

export interface LinkedInPostWriterResponse {
  action: 'post-writer';
  hookLine: string;
  postContent: string;
  hashtags: string[];
  bestPostingTip: string;
  wordCount: number;
}

export async function generateLinkedInProfilePackWithAI(params: {
  resumeText?: string;
  targetRole?: string;
  techStack?: string;
  profileDetails?: CareerProfileDetails;
}): Promise<LinkedInProfilePackResponse> {
  return postJson<LinkedInProfilePackResponse>('/api/ai/linkedin-studio', {
    action: 'profile-pack',
    ...params,
  });
}

export async function generateLinkedInPostWithAI(params: {
  targetRole?: string;
  techStack?: string;
  postPillar: '70-expertise' | '20-engagement' | '10-wins';
  postTopic?: string;
  profileDetails?: CareerProfileDetails;
}): Promise<LinkedInPostWriterResponse> {
  return postJson<LinkedInPostWriterResponse>('/api/ai/linkedin-studio', {
    action: 'post-writer',
    ...params,
  });
}

export async function generateFutureSkillsAdvisorWithAI(params: {
  domain: string;
  yearsExperience?: string;
  coreSkills: string[];
  targetMarket?: string;
}): Promise<import('../types').FutureSkillsAdvisorReport> {
  return postJson<import('../types').FutureSkillsAdvisorReport>(
    '/api/ai/future-skills-advisor',
    params,
    95000
  );
}

export interface ParsedJobItemDto {
  title: string;
  company: string;
  source: 'linkedin' | 'naukri' | 'email' | 'manual' | 'other';
  stage: 'alert' | 'saved' | 'applied' | 'viewed' | 'interview' | 'offer' | 'rejected' | 'archived';
  location: string;
  workMode: 'remote' | 'hybrid' | 'onsite' | 'unknown';
  salary: string;
  postedAt: string;
  url: string;
  requiredSkills: string[];
  descriptionSnippet: string;
  suggestedRoleBucket: string;
  recruiterName: string;
  emailSubject: string;
}

export async function parseJobsWithAI(params: {
  rawText?: string;
  sourceHint?: string;
  targetRoles?: string[];
  resumeSkills?: string[];
  items?: { subject: string; from: string; date: string; body: string }[];
}): Promise<{ jobs: ParsedJobItemDto[]; skippedCount: number }> {
  return postJson<{ jobs: ParsedJobItemDto[]; skippedCount: number }>(
    '/api/ai/parse-jobs',
    params,
    95000
  );
}
