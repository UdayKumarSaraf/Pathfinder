export type DomainPreset = 'career' | 'product' | 'skill' | 'custom';
export type CoachTone = 'strategist' | 'critic' | 'mentor';
export type PrioritizationFramework = 'impact-speed' | 'eisenhower' | '1-3-5';
export type ExperienceLevel = 'beginner' | 'pro';
export type AccentTheme = 'coral' | 'indigo' | 'emerald' | 'amber' | 'rose';
export type ColorMode = 'light' | 'dark';
export type UiDesignStyle =
  | 'bento-flat'
  | 'glass'
  | 'neomorphism'
  | 'skeuomorphic'
  | 'brutalism'
  | 'asymmetrical'
  | 'monochrome'
  | 'minimal-vintage';
export type WorkspaceView =
  | 'overview'
  | 'profile'
  | 'brain-dump'
  | 'matrix'
  | 'mind-map'
  | 'roadmap'
  | 'daily-focus'
  | 'courses'
  | 'well-kept-secrets'
  | 'projects'
  | 'portfolio'
  | 'ats'
  | 'jobs'
  | 'google-workspace'
  | 'interview'
  | 'mindset'
  | 'admin';

export interface WorkspacePreferences {
  coachTone: CoachTone;
  prioritizationFramework: PrioritizationFramework;
  experienceLevel: ExperienceLevel;
  accentTheme: AccentTheme;
  colorMode: ColorMode;
  uiDesignStyle?: UiDesignStyle;
  uiDesignStyleCustomized?: boolean;
  defaultView: WorkspaceView;
  impactWeight?: number; // Pro mode scoring weight (1-5)
  speedWeight?: number; // Pro mode scoring weight (1-5)
}

export interface BlindSpot {
  id: string;
  title: string;
  detail: string;
  mitigation: string;
  addressed: boolean;
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  impact: number; // 1-10
  speed: number; // 1-10
  urgent: boolean;
  important: boolean;
  ruleTier: 'big' | 'medium' | 'small';
  effort: string;
  category: string;
  phaseIndex: number;
  completed: boolean;
  pinnedToday: boolean;
  createdAt: string;
}

export type BrainDumpMode = 'unblock' | 'career-pivot' | 'project-breakdown' | 'skill-sprint';

export interface BrainDumpEntry {
  id: string;
  createdAt: string;
  mode?: BrainDumpMode;
  rawText: string;
  reframedSummary: string;
  coachingNote: string;
  blindSpots: Omit<BlindSpot, 'addressed'>[];
  suggestedTasks: Omit<TaskItem, 'id' | 'completed' | 'pinnedToday' | 'createdAt' | 'phaseIndex'>[];
}

export type TopicImportance = 'must-know' | 'recommended' | 'optional';

export interface CustomRoadmapMeta {
  targetRole: string;
  currentSkills: string[];
  targetSkills: string[];
  experienceLevel: string;
  timeline: string;
  generatedAt: string;
}

export interface MindMapNodeDetail {
  overview: string;
  keyConcepts: { title: string; explanation: string }[];
  prerequisites: string[];
  pitfalls: string[];
  codeOrExample: string;
  interviewQuestions: { question: string; strongAnswer: string }[];
  resources: { title: string; url: string; type: string }[];
  practiceChecklist: { id: string; text: string; done: boolean }[];
  courseBridgeExcerpt?: string;
  sourceCitations?: string[];
  generatedAt?: string;
}

export type MindMapSourceKind = 'resume' | 'course' | 'notes' | 'url' | 'file';

export interface MindMapSourceItem {
  id: string;
  kind: MindMapSourceKind;
  title: string;
  content: string;
  url?: string;
  courseId?: string;
  enabled: boolean;
  addedAt: string;
}

export interface MindMapNode {
  id: string;
  parentId: string | null;
  label: string;
  notes: string;
  x: number;
  y: number;
  depth: number;
  aiGenerated?: boolean;
  importance?: TopicImportance;
  whyImportant?: string;
  sourceUrl?: string;
  detail?: MindMapNodeDetail;
}

export interface RoadmapMilestone {
  id: string;
  title: string;
  estimatedTime?: string;
  completed: boolean;
  importance?: TopicImportance;
  whyImportant?: string;
  sourceUrl?: string;
}

export interface RoadmapPhase {
  id: string;
  title: string;
  timeframe: string;
  objective: string;
  milestones: RoadmapMilestone[];
}

export interface TrackerColumn {
  key: string;
  label: string;
  type: 'text' | 'status' | 'metric';
}

export interface TrackerRow {
  id: string;
  values: Record<string, string>;
}

export interface TrackerConfig {
  title: string;
  columns: TrackerColumn[];
  rows: TrackerRow[];
}

// ATS & Outreach Studio types
export interface AtsKeywordItem {
  term: string;
  priority: 'high' | 'medium' | string;
  why: string;
}

export interface AtsKeywordMatrix {
  role: string;
  region: string;
  coreTechnical: AtsKeywordItem[];
  architectureFrameworks: AtsKeywordItem[];
  businessImpact: AtsKeywordItem[];
  complianceRegional: AtsKeywordItem[];
  regionTips: string[];
}

export type OutreachAudience = 'recruiter-dm' | 'linkedin-note' | 'cold-email' | 'follow-up';

export interface RepoKitResult {
  folderStructure: string;
  readmeMarkdown: string;
  starterFiles: { filename: string; language: string; content: string }[];
  gitCommands: { command: string; note: string }[];
  deployGuides: { platform: string; steps: string[] }[];
  upgradeRoadmapV2: { title: string; impact: string; detail: string }[];
}

export interface PortfolioCaseStudy {
  id?: string;
  title: string;
  role: string;
  stack: string[];
  problem: string;
  solution: string;
  architecture: string;
  impactMetrics: string;
  repoUrl?: string;
  liveDemoUrl?: string;
}

export interface PortfolioSpec {
  displayName: string;
  heroHeadline: string;
  aboutBio: string;
  coreSkills: string[];
  contactEmail: string;
  githubUrl: string;
  linkedinUrl: string;
  caseStudies: PortfolioCaseStudy[];
}

// Project Studio & Version Control Deployment types
export type ProjectBuildMode = 'ai-assisted' | 'self-coded';
export type ProjectStatus = 'idea' | 'in-progress' | 'ready' | 'deployed';
export type GitProvider = 'github' | 'gitlab' | 'bitbucket' | 'azure-devops';

export interface ProjectCodeFile {
  filename: string;
  language: string;
  content: string;
}

export interface ProjectGitConfig {
  provider: GitProvider;
  username: string;
  repoName: string;
  branch: string;
  visibility: 'public' | 'private';
  commitMessage: string;
  liveDemoUrl?: string;
}

export interface UserProjectItem {
  id: string;
  title: string;
  tagline: string;
  category: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  buildMode: ProjectBuildMode;
  status: ProjectStatus;
  role: string;
  stack: string[];
  problem: string;
  solution: string;
  architecture: string;
  impactMetrics: string;
  features: string[];
  folderStructure: string;
  readmeMarkdown: string;
  files: ProjectCodeFile[];
  gitConfig?: ProjectGitConfig | null;
  addedToPortfolio: boolean;
  sourceCourseId?: string;
  sourceTemplateId?: string;
  sourceTemplateTitle?: string;
  createdAt: string;
  updatedAt: string;
}

// Courses & Learning Hub types
export interface CourseQuizItem {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface CourseLesson {
  id: string;
  title: string;
  duration: string;
  summary: string;
  contentMarkdown: string;
  codeExample?: string;
  keyTakeaways: string[];
  quiz?: CourseQuizItem;
}

export interface CourseModule {
  id: string;
  title: string;
  objective: string;
  lessons: CourseLesson[];
}

export interface CourseProjectIdea {
  id: string;
  title: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  description: string;
  stack: string[];
  acceptanceCriteria: string[];
  freeAiPrompt: string;
  selfCodedGuide: string;
}

export interface CourseItem {
  id: string;
  title: string;
  subtitle: string;
  category: string;
  level: 'Beginner' | 'Intermediate' | 'Advanced';
  estimatedHours: string;
  isCustom?: boolean;
  modules: CourseModule[];
  projects: CourseProjectIdea[];
}

// AI Mock Interviewer & Real-Time Scenario Simulator types
export type InterviewTrack = 'recruiter' | 'technical' | 'behavioral' | 'mixed' | 'scenario';
export type InterviewDifficulty = 'beginner' | 'senior';

export interface ScenarioSignalScores {
  decisionClarity: number;
  technicalDepth: number;
  stakeholderComposure: number;
  tradeoffRigor: number;
}

export interface ScenarioTurn {
  id: string;
  timestamp: string;
  elapsedSec: number;
  injectAlert: string;
  stakeholderRole: string;
  prompt: string;
  userResponse?: string;
  liveFeedback?: string;
  signals?: ScenarioSignalScores;
}

export interface InterviewQA {
  question: string;
  answer: string;
  isFollowUp?: boolean;
}

export interface StarRewrite {
  question: string;
  originalAnswer: string;
  critique: string;
  situation: string;
  task: string;
  action: string;
  result: string;
  polishedScript: string;
}

export interface InterviewReport {
  id: string;
  createdAt: string;
  track: InterviewTrack;
  difficulty: InterviewDifficulty;
  scenarioTitle?: string;
  readinessScore: number;
  committeeVerdict: string;
  executiveSummary: string;
  strengths: string[];
  blindSpotsCritique: string[];
  starRewrites: StarRewrite[];
}

// Mindset, Affirmations & Visualization Studio types
export type SoundscapePreset = 'rain' | 'ambient-pad' | 'binaural' | 'local-file' | 'silent';

export interface MindsetAffirmation {
  id: string;
  text: string;
  category: string;
  favorite: boolean;
  custom?: boolean;
}

export interface MindsetScript {
  id: string;
  title: string;
  milestoneFocus: string;
  script: string;
  favorite: boolean;
  createdAt: string;
}

export type MindsetVoiceName = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export interface MindsetStudioState {
  affirmations: MindsetAffirmation[];
  visualizationTitle: string;
  visualizationMilestone: string;
  visualizationScript: string;
  visualizationFavorite: boolean;
  savedVisualizations: MindsetScript[];
  calmResetScript: string;
  preferredPreset: SoundscapePreset;
  preferredLanguage?: string;
  scriptLanguage?: string;
  preferredVoice?: MindsetVoiceName;
  speakingRate: number;
  voiceVolume: number;
  ambienceVolume: number;
  sessionMinutes: 1 | 3 | 5;
}

// Google Workspace (Gmail & Google Sheets) metadata (never stores OAuth tokens)
export interface GmailOutreachRecord {
  id: string;
  type: 'sent' | 'draft';
  to: string;
  subject: string;
  snippet: string;
  gmailId?: string;
  timestamp: string;
}

export interface LinkedSheetRecord {
  spreadsheetId: string;
  title: string;
  url: string;
  sheetName: string;
  lastSyncedAt: string;
  lastRowCount: number;
}

export interface SheetSyncHistoryItem {
  id: string;
  action: 'export' | 'import' | 'create' | 'append';
  spreadsheetTitle: string;
  sheetName: string;
  rowCount: number;
  timestamp: string;
}

export interface GoogleWorkspaceMeta {
  linkedSheet?: LinkedSheetRecord | null;
  recentOutreachLogs: GmailOutreachRecord[];
  syncHistory: SheetSyncHistoryItem[];
}

export interface AssistantHistoryEntry {
  id: string;
  channel: 'ai-mode' | 'help';
  title: string;
  query: string;
  response: string;
  modeLabel: string;
  route: string;
  sources?: { title: string; uri: string }[];
  searchQueries?: string[];
  googleAiModeUrl?: string;
  ticketId?: string;
  escalated?: boolean;
  kept: boolean;
  createdAt: string;
}

// Career Profile, Resume & Cover Letter Vault, and AI Resume Builder types
export type CareerWorkMode = 'remote' | 'hybrid' | 'onsite' | 'flexible';
export type CareerDocumentKind = 'resume' | 'cover-letter';
export type ResumeTemplateStyle = 'harvard-classic' | 'modern-executive' | 'technical-impact';

export interface CareerExperienceItem {
  id: string;
  role: string;
  company: string;
  location: string;
  duration: string;
  highlights: string;
}

export interface CareerEducationItem {
  id: string;
  degree: string;
  institution: string;
  year: string;
  details: string;
}

export interface CareerProfileDetails {
  profilePhotoUrl?: string;
  fullName: string;
  preferredName?: string;
  pronouns?: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  timezone?: string;
  nationality?: string;
  dateOfBirth?: string;
  personalInterests?: string[];
  shortBio?: string;
  characterizationTraits?: string[];
  linkedinUrl: string;
  githubUrl: string;
  portfolioUrl: string;
  socialUrl?: string;
  currentRole: string;
  desiredRole: string;
  industry?: string;
  seniorityLevel?: string;
  yearsExperience: string;
  workMode: CareerWorkMode;
  targetLocations: string;
  workAuthorization: string;
  noticePeriod: string;
  expectedCompensation: string;
  summary: string;
  skills: string[];
  certifications: string[];
  languages: string[];
  experiences: CareerExperienceItem[];
  education: CareerEducationItem[];
}

export interface CareerDocumentItem {
  id: string;
  kind: CareerDocumentKind;
  title: string;
  targetRole: string;
  content: string;
  fileName?: string;
  isPrimary?: boolean;
  source?: 'uploaded' | 'manual' | 'ai-tailored';
  templateStyle?: ResumeTemplateStyle;
  targetCountry?: string;
  countryFormatId?: string;
  countryFormatName?: string;
  createdAt: string;
  updatedAt: string;
}

export interface InstitutionalKeywordItem {
  keyword: string;
  category: string;
  source: string;
  whyItMatters: string;
  alreadyPresent: boolean;
}

export interface ProfileOptimizationReport {
  id: string;
  createdAt: string;
  desiredRole: string;
  resumeTitle: string;
  coverLetterTitle?: string;
  overallMatchScore: number;
  executiveVerdict: string;
  roleAlignmentStrengths: string[];
  criticalGaps: string[];
  suggestedHeadline: string;
  suggestedSummary: string;
  suggestedSkillsToAdd: string[];
  profileActionItems: { area: string; recommendation: string; priority: 'high' | 'medium' | 'low' | string }[];
  resumeBulletRewrites: { original: string; improved: string; principle: string }[];
  coverLetterFeedback: string[];
  institutionalKeywords: InstitutionalKeywordItem[];
}

export interface TailoredResumeStructured {
  fullName: string;
  headline: string;
  contactLine: string;
  summary: string;
  coreSkills: string[];
  experience: {
    role: string;
    company: string;
    location: string;
    duration: string;
    bullets: string[];
  }[];
  education: {
    degree: string;
    institution: string;
    year: string;
    details: string;
  }[];
  projectsAndCertifications: string[];
}

export interface TailoredResumeDraft {
  id: string;
  createdAt: string;
  title: string;
  targetRole: string;
  companyName: string;
  targetCountry?: string;
  countryFormatId?: string;
  countryFormatName?: string;
  templateStyle: ResumeTemplateStyle;
  selectedInstitutions: string[];
  atsMatchBefore: number;
  atsMatchAfter: number;
  summaryOfChanges: string[];
  appliedKeywords: { keyword: string; source: string; whereUsed: string }[];
  missingJdKeywords: { keyword: string; source: string; guidance: string }[];
  structured: TailoredResumeStructured;
  markdownContent: string;
}

export interface LinkedInPostDraft {
  id: string;
  pillar: '70-expertise' | '20-engagement' | '10-wins';
  topic: string;
  content: string;
  wordCount: number;
  createdAt: string;
}

export interface LinkedInAuditAssets {
  headline?: string;
  about?: string;
  experienceBullets?: string[];
  bannerHooks?: string[];
  posts?: LinkedInPostDraft[];
}

export interface FutureSkillsAdvisorReport {
  id: string;
  createdAt: string;
  domain: string;
  yearsExperience: string;
  coreSkills: string[];
  totalWords: number;
  sourceStatusNote: string;
  futureDirection: { insight: string; evidenceBasis: 'Published Data' | 'Projection / Strategy' | string }[];
  currentSkillRelevance: {
    skill: string;
    relevance: 'High' | 'Medium' | 'Low' | string;
    reason: string;
  }[];
  futureSkillsTable: {
    skill: string;
    category: 'Technical' | 'AI-Related' | 'Soft Skill' | string;
    priority: 'Must Learn Now' | 'Learn Next' | 'Good to Have' | string;
    whyItMatters: string;
  }[];
  aiAdvantage: string[];
  humanAdvantage: string[];
  emergingRoles: { role: string; whyFits: string }[];
  top3Priorities: string[];
  markdownReport: string;
}

export interface WorkspaceInterlinkSettings {
  autoSyncEnabled: boolean;
  syncProfileFields: boolean;
  dismissedSuggestionIds: string[];
  lastSyncedAt?: string;
}

export interface CareerProfileHubState {
  details: CareerProfileDetails;
  documents: CareerDocumentItem[];
  lastOptimization?: ProfileOptimizationReport | null;
  optimizationHistory: ProfileOptimizationReport[];
  tailoredResumes: TailoredResumeDraft[];
  linkedInChecklist?: Record<string, boolean>;
  linkedInAssets?: LinkedInAuditAssets;
  futureSkillsReport?: FutureSkillsAdvisorReport | null;
  interlinkSettings?: WorkspaceInterlinkSettings;
}

export interface WorkspaceProfile {
  id: string;
  name: string;
  isSample?: boolean;
  domain: DomainPreset;
  currentRole: string;
  targetRole: string;
  yearsExperience: string;
  skills: string[];
  constraints: string;
  rawProblem: string;
  background: string;
  targetDeadline: string;
  refinedProblemStatement: string;
  preferences: WorkspacePreferences;
  blindSpots: BlindSpot[];
  brainDumpHistory: BrainDumpEntry[];
  tasks: TaskItem[];
  mindMapNodes: MindMapNode[];
  mindMapSources?: MindMapSourceItem[];
  mindMapLastReport?: { title: string; markdown: string; generatedAt: string } | null;
  roadmapPhases: RoadmapPhase[];
  customRoadmapMeta?: CustomRoadmapMeta | null;
  tracker: TrackerConfig;
  atsVault?: AtsKeywordMatrix | null;
  savedResumeText?: string;
  savedRepoKit?: RepoKitResult | null;
  savedPortfolio?: PortfolioSpec | null;
  projects?: UserProjectItem[];
  customCourses?: CourseItem[];
  completedLessonIds?: string[];
  completedSecretLessonIds?: string[];
  lessonNotes?: Record<string, string>;
  interviewReports: InterviewReport[];
  mindset?: MindsetStudioState;
  googleWorkspace?: GoogleWorkspaceMeta;
  assistantHistory?: AssistantHistoryEntry[];
  careerProfileHub?: CareerProfileHubState;
  jobHub?: JobHubState;
  createdAt: string;
  updatedAt: string;
}

// LinkedIn & Naukri Job Tracker & Sync Hub types
export type JobSource = 'linkedin' | 'naukri' | 'email' | 'manual' | 'other';
export type JobStage =
  | 'alert'
  | 'saved'
  | 'applied'
  | 'viewed'
  | 'interview'
  | 'offer'
  | 'rejected'
  | 'archived';
export type JobWorkMode = 'remote' | 'hybrid' | 'onsite' | 'unknown';

export interface TrackedJobItem {
  id: string;
  title: string;
  company: string;
  source: JobSource;
  stage: JobStage;
  location: string;
  workMode: JobWorkMode;
  salary?: string;
  url?: string;
  postedAt: string; // YYYY-MM-DD
  appliedAt?: string;
  followUpDate?: string;
  requiredSkills: string[];
  descriptionSnippet?: string;
  roleBucket?: string; // User's target role category
  recruiterName?: string;
  emailSubject?: string;
  gmailMessageId?: string;
  notes?: string;
  pushedToTracker?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface JobHubState {
  jobs: TrackedJobItem[];
  targetRoles: string[];
  selectedResumeId?: string; // '' = auto primary resume / profile
  lastGmailSyncAt?: string;
  lastGmailSyncSummary?: string;
  syncedGmailMessageIds?: string[];
}

export type JobHandoffTarget = 'tailor-resume' | 'ats-scan' | 'outreach' | 'interview';

export interface JobHandoffPayload {
  seq: number;
  target: JobHandoffTarget;
  jobId: string;
  title: string;
  company: string;
  location: string;
  source: JobSource;
  salary?: string;
  url?: string;
  requiredSkills: string[];
  descriptionText: string;
  recruiterName?: string;
}

export interface AppState {
  version: 2;
  activeProfileId: string;
  profiles: WorkspaceProfile[];
}

export const DOMAIN_META: Record<
  DomainPreset,
  {
    label: string;
    shortLabel: string;
    placeholderProblem: string;
    placeholderBackground: string;
    placeholderDeadline: string;
    placeholderRole: string;
    placeholderTarget: string;
  }
> = {
  career: {
    label: 'Career & Job Search',
    shortLabel: 'Career',
    placeholderProblem:
      'Transition from Attended RPA to Applied AI / Intelligent Automation Engineering roles and convert interviews into offers in 1–4 weeks across India & overseas.',
    placeholderBackground:
      '5.7 YOE Software Engineer (4.3 YOE Attended RPA), 4-month career gap, immediate joiner in India, open to EU/Germany visa sponsorship.',
    placeholderDeadline: '1–4 weeks',
    placeholderRole: 'Senior RPA / Software Engineer',
    placeholderTarget: 'Intelligent Automation / AI Agent Engineer',
  },
  product: {
    label: 'Software / AI Project Build',
    shortLabel: 'Project Build',
    placeholderProblem:
      'Build and launch a production-grade AI workflow copilot with clean GitHub repo, live demo, and first 10 pilot users.',
    placeholderBackground:
      'Solo builder with 15 hours/week available; $0 hosting budget using free tiers.',
    placeholderDeadline: '4–6 weeks',
    placeholderRole: 'Full-Stack / AI Builder',
    placeholderTarget: 'Shipped v1.0 Product & Portfolio Repo',
  },
  skill: {
    label: 'Skill & Certification Prep',
    shortLabel: 'Skill Prep',
    placeholderProblem:
      'Master Agentic AI systems and pass AWS Solutions Architect certification while shipping 2 verifiable portfolio projects.',
    placeholderBackground:
      '2 years cloud usage on the job, 90 minutes available daily before work.',
    placeholderDeadline: '8 weeks',
    placeholderRole: 'Mid-Level Software Engineer',
    placeholderTarget: 'Certified Cloud & AI Architect',
  },
  custom: {
    label: 'Custom Goal',
    shortLabel: 'Custom',
    placeholderProblem:
      'Describe your raw challenge, messy idea, or high-stakes execution sprint in your own words.',
    placeholderBackground:
      'Share your current experience, weekly hours available, budget, or key constraints.',
    placeholderDeadline: '30 days',
    placeholderRole: 'Current Role / Title',
    placeholderTarget: 'Target Outcome',
  },
};

export const COACH_TONE_META: Record<
  CoachTone,
  { label: string; shortLabel: string; description: string }
> = {
  strategist: {
    label: 'Action-Oriented Strategist',
    shortLabel: 'Strategist',
    description: 'Direct, high-leverage, zero fluff. Prioritizes the 20% of actions that move the needle fastest.',
  },
  critic: {
    label: "Devil's Advocate Critic",
    shortLabel: 'Critic',
    description: 'Stress-tests comforting assumptions, exposes blind spots, and demands hard evidence.',
  },
  mentor: {
    label: 'Supportive Mentor',
    shortLabel: 'Mentor',
    description: 'Calm, structured encouragement that turns overwhelming goals into steady daily momentum.',
  },
};

export const FRAMEWORK_META: Record<
  PrioritizationFramework,
  { label: string; shortLabel: string; description: string }
> = {
  'impact-speed': {
    label: 'Impact vs. Speed',
    shortLabel: 'Impact / Speed',
    description: 'Separates Quick Wins and Major Bets from low-leverage busywork using 1–10 scoring.',
  },
  eisenhower: {
    label: 'Eisenhower Matrix',
    shortLabel: 'Eisenhower',
    description: 'Triages tasks into Do First, Schedule, Delegate/Automate, and Eliminate quadrants.',
  },
  '1-3-5': {
    label: '1-3-5 Daily Rule',
    shortLabel: '1-3-5 Rule',
    description: 'Focuses execution on 1 Big priority, 3 Medium tasks, and 5 Small quick wins.',
  },
};

export const ACCENT_META: Record<AccentTheme, { label: string; swatch: string }> = {
  coral: { label: 'Coral Ember', swatch: '#ff5247' },
  indigo: { label: 'Indigo', swatch: '#4338ca' },
  emerald: { label: 'Emerald', swatch: '#047857' },
  amber: { label: 'Amber', swatch: '#b45309' },
  rose: { label: 'Rose', swatch: '#be123c' },
};

export const VIEW_META: Record<
  WorkspaceView,
  { label: string; shortLabel: string; beginnerHint: string; path: string }
> = {
  overview: {
    label: 'Workspace Overview',
    shortLabel: 'Overview',
    path: '/',
    beginnerHint:
      'Start here to see your progress at a glance and jump into any dedicated studio page without clutter.',
  },
  profile: {
    label: 'Career Profile & AI Resume Studio',
    shortLabel: 'Profile & Resumes',
    path: '/profile',
    beginnerHint:
      'Manage your full career profile, upload or edit multiple resumes and cover letters, get role-specific AI optimization advice, and build ATS-ready resumes tailored to Job Descriptions using Harvard & global institutional keyword standards.',
  },
  'brain-dump': {
    label: 'Brain Dump & Reframer',
    shortLabel: 'Brain Dump',
    path: '/brain-dump',
    beginnerHint:
      'Paste messy thoughts or doubts below. PathFinder rewrites them into a clear plan, catches blind spots, and lets you manage your Reframe Log.',
  },
  matrix: {
    label: 'Smart Priority Matrix',
    shortLabel: 'Priority Matrix',
    path: '/matrix',
    beginnerHint:
      'Focus on top-left Quick Wins first. Check off finished tasks or pin up to 3 to Today.',
  },
  'mind-map': {
    label: 'Interactive Mind Map',
    shortLabel: 'Mind Map',
    path: '/mind-map',
    beginnerHint:
      'Click any node to inspect embedded study notes or open its dedicated Full Study Page with code examples, interview Q&A, and checklists.',
  },
  roadmap: {
    label: 'Execution Roadmap',
    shortLabel: 'Roadmap',
    path: '/roadmap',
    beginnerHint:
      'Follow your chronological timeline and focus on the separately marked Must-Know Essentials first.',
  },
  'daily-focus': {
    label: 'Daily Focus & Tracker',
    shortLabel: 'Daily Focus',
    path: '/daily-focus',
    beginnerHint:
      'Execute Today’s Top 3 Priorities first, then track applications or milestones in Table or Kanban view.',
  },
  courses: {
    label: 'Courses & Learning Hub',
    shortLabel: 'Courses',
    path: '/courses',
    beginnerHint:
      'Study structured lessons with code examples and quick checks, then build hands-on course projects with free AI tools or your own coding skills.',
  },
  'well-kept-secrets': {
    label: 'Well-Kept Secrets · Visual Security Lab',
    shortLabel: 'Security Lab',
    path: '/well-kept-secrets',
    beginnerHint:
      'Step through interactive animated cryptography & cybersecurity diagrams across 14 chapters and 80 visual lessons with live cipher, hash, TLS, AI, and quantum playgrounds.',
  },
  projects: {
    label: 'Project Studio & Git Deploy',
    shortLabel: 'Projects & Git',
    path: '/projects',
    beginnerHint:
      'Pick a customizable project template or build your own from scratch, edit files, push to GitHub/GitLab/Bitbucket, and add it to your portfolio.',
  },
  portfolio: {
    label: 'Portfolio Studio',
    shortLabel: 'Portfolio',
    path: '/portfolio',
    beginnerHint:
      'Customize your live portfolio profile, curate case studies synced from your projects, and export a standalone HTML site.',
  },
  ats: {
    label: 'ATS & Outreach',
    shortLabel: 'ATS & Outreach',
    path: '/ats',
    beginnerHint:
      'Match your resume against regional ATS keywords and generate tailored cover letters and recruiter outreach messages.',
  },
  jobs: {
    label: 'LinkedIn & Naukri Jobs Hub',
    shortLabel: 'Jobs Hub',
    path: '/jobs',
    beginnerHint:
      'Connect LinkedIn, sync real job alerts and applications from Gmail, or paste/import LinkedIn & Naukri jobs. Every listing is categorized automatically by time, resume match, and target role.',
  },
  'google-workspace': {
    label: 'Google Workspace Suite',
    shortLabel: 'Workspace',
    path: '/google-workspace',
    beginnerHint:
      'Sign in with Google to sync Google Tasks, Keep Cloud Notes, Docs, Slides, Meet, Chat, Gmail, and Google Sheets across your personal or B2B organization workspace.',
  },
  interview: {
    label: 'Real-Time Interviews & STAR Coach',
    shortLabel: 'Interviews',
    path: '/interviews',
    beginnerHint:
      'Practice live real-time scenario simulations or structured 6-question mock interviews with voice input and STAR rewrites.',
  },
  mindset: {
    label: 'Mindset & Visualization',
    shortLabel: 'Mindset',
    path: '/mindset',
    beginnerHint:
      'Calm nerves with grounded affirmations, a 2-minute guided visualization, and peaceful browser-synthesized audio.',
  },
  admin: {
    label: 'Admin & System Monitor',
    shortLabel: 'Admin',
    path: '/admin',
    beginnerHint:
      'Monitor live backend health, API telemetry, workspace analytics, QA/UAT testing reports, and production GitHub deployment.',
  },
};
