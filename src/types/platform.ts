export type LaunchMode = 'free-beta' | 'freemium' | 'invite-only';

export type PlanTier = 'free' | 'pro' | 'enterprise';

export type FeatureKey =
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
  | 'interview'
  | 'mindset'
  | 'ai-support'
  | 'project-docs';

export interface FeatureControl {
  key: FeatureKey;
  label: string;
  category: 'Core Planning' | 'Learn & Build' | 'Career & AI' | 'Support';
  description: string;
  enabledFree: boolean;
  enabledPaid: boolean;
  enabled: boolean;
  tier: 'free' | 'paid';
}

export interface PlanQuotaConfig {
  tier: PlanTier;
  name: string;
  tagline: string;
  priceUsdMonthly: number;
  priceInrMonthly: number;
  priceUsdLifetime?: number;
  priceInrLifetime?: number;
  annualDiscountPct: number;
  maxWorkspaces: number; // -1 = unlimited
  dailyAiReframes: number; // -1 = unlimited
  monthlyCustomRoadmaps: number; // -1 = unlimited
  monthlyMockInterviews: number; // -1 = unlimited
  monthlyAtsScans: number; // -1 = unlimited
  maxPortfolioProjects: number; // -1 = unlimited
  proModeEnabled: boolean;
  cloudSyncEnabled: boolean;
  prioritySupport: boolean;
  ctaLabel: string;
  upgradeUrl: string;
}

export interface SupportAgentConfig {
  enabled: boolean;
  agentName: string;
  welcomeMessage: string;
  tone: 'friendly-concise' | 'technical-expert' | 'executive-support';
  supportEmail: string;
  customFaqs: { id: string; question: string; answer: string }[];
}

export interface PlatformConfig {
  version: number;
  updatedAt: string;
  launchMode: LaunchMode;
  launchBannerText: string;
  showPricingInApp: boolean;
  features: Record<FeatureKey, FeatureControl>;
  plans: Record<PlanTier, PlanQuotaConfig>;
  supportAgent: SupportAgentConfig;
}

export interface UserPlanOverride {
  email: string;
  displayName: string;
  tier: PlanTier;
  status: 'active' | 'suspended';
  bonusAiCredits: number;
  note: string;
  updatedAt: string;
}

export interface EffectiveUserEntitlement {
  tier: PlanTier;
  status: 'active' | 'suspended';
  bonusAiCredits: number;
  isBetaAllAccess: boolean;
  planConfig: PlanQuotaConfig;
}

export interface SupportMessage {
  id: string;
  sender: 'user' | 'ai' | 'admin';
  senderName: string;
  text: string;
  timestamp: string;
  suggestedActions?: { label: string; route?: string; action?: 'pricing' | 'install' | 'escalate' }[];
}

export interface SupportTicket {
  id: string;
  sessionId: string;
  userEmail: string;
  userName: string;
  userTier: PlanTier;
  subject: string;
  currentRoute: string;
  status: 'open' | 'ai-resolved' | 'escalated' | 'admin-replied' | 'closed';
  messages: SupportMessage[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminPortalUserInfo {
  id: string;
  fullName: string;
  email: string;
  role: 'super-admin' | 'admin';
  createdAt: string;
  lastLoginAt: string;
}

export interface AdminPortalAuthStatus {
  hasAccounts: boolean;
  envPasscodeConfigured: boolean;
  authenticated: boolean;
  admin: AdminPortalUserInfo | null;
  ownerEmail: string;
}

export interface AdminPortalDashboardData {
  config: PlatformConfig;
  userOverrides: UserPlanOverride[];
  supportTickets: SupportTicket[];
  adminAccounts: AdminPortalUserInfo[];
  realtime: {
    connectedClientsCount: number;
    activePortalSessions: number;
    totalAiSupportReplies: number;
    escalatedOpenTickets: number;
    serverUptimeSec: number;
  };
}
