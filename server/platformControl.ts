import express from 'express';
import crypto from 'crypto';
import { execFile } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { GoogleGenAI, Type } from '@google/genai';
import { requireOwnerFirebaseAuth } from './ownerAuth.ts';
import type {
  AdminPortalUserInfo,
  EffectiveUserEntitlement,
  FeatureControl,
  FeatureKey,
  LaunchMode,
  PlanQuotaConfig,
  PlanTier,
  PlatformConfig,
  SupportMessage,
  SupportTicket,
  UserPlanOverride,
} from '../src/types/platform';

function resolveWritableDataDir(): string {
  const candidates = [
    path.resolve(process.cwd(), 'data'),
    path.join(os.tmpdir(), 'pathfinder-studio-data'),
  ];
  for (const dir of candidates) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.accessSync(dir, fs.constants.W_OK);
      return dir;
    } catch {
      // Try next writable candidate
    }
  }
  return path.join(os.tmpdir(), 'pathfinder-studio-data');
}

const DATA_DIR = resolveWritableDataDir();
const CONFIG_FILE_PATH = path.resolve(DATA_DIR, 'platform-config.json');

const ADMIN_OWNER_EMAIL = 'sarafudaykumar@gmail.com';
const MODEL_NAME = 'gemini-3.5-flash-lite';
const PORTAL_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const AUTH_RATE_LIMIT_MAX = 12;
const AUTH_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_SUPPORT_TICKETS = 200;

function safeParseSupportAiJson<T>(raw: string, fallback: T): T {
  const trimmed = (raw || '').trim();
  if (!trimmed) return fallback;
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = (fenced ? fenced[1] : trimmed).trim();
  const tryParse = (s: string): T | null => {
    try {
      return JSON.parse(s) as T;
    } catch {
      try {
        return JSON.parse(s.replace(/,\s*([}\]])/g, '$1')) as T;
      } catch {
        return null;
      }
    }
  };
  const direct = tryParse(candidate);
  if (direct !== null) return direct;
  const firstObj = candidate.indexOf('{');
  const lastObj = candidate.lastIndexOf('}');
  if (firstObj !== -1 && lastObj > firstObj) {
    const sliced = tryParse(candidate.slice(firstObj, lastObj + 1));
    if (sliced !== null) return sliced;
  }
  return fallback;
}

interface StoredAdminAccount {
  id: string;
  fullName: string;
  email: string;
  role: 'super-admin' | 'admin';
  saltHex: string;
  hashHex: string;
  createdAt: string;
  lastLoginAt: string;
}

interface PortalSession {
  token: string;
  admin: AdminPortalUserInfo;
  createdAt: number;
  expiresAt: number;
  ip: string;
}

interface PersistedPlatformStore {
  config: PlatformConfig;
  userOverrides: UserPlanOverride[];
  supportTickets: SupportTicket[];
}

function createDefaultPlatformConfig(): PlatformConfig {
  const now = new Date().toISOString();
  return {
    version: 1,
    updatedAt: now,
    launchMode: 'free-beta',
    launchBannerText:
      'Launch Beta Active — All Pro features are unlocked free while we gather early feedback.',
    showPricingInApp: true,
    features: {
      'brain-dump': {
        key: 'brain-dump',
        label: 'Brain Dump & AI Reframer',
        category: 'Core Planning',
        description: 'Turn messy thoughts into clear statements, blind spots, and scored tasks.',
        enabledFree: true,
        enabledPaid: true,
        enabled: true,
        tier: 'free',
      },
      matrix: {
        key: 'matrix',
        label: 'Smart Priority Matrix',
        category: 'Core Planning',
        description: 'Impact vs Speed, Eisenhower, and 1-3-5 Daily Rule task prioritization.',
        enabledFree: true,
        enabledPaid: true,
        enabled: true,
        tier: 'free',
      },
      'mind-map': {
        key: 'mind-map',
        label: 'Interactive Mind Map + AI Deep-Dive',
        category: 'Core Planning',
        description: 'Zoomable node canvas with AI node expansion and full study pages.',
        enabledFree: true,
        enabledPaid: true,
        enabled: true,
        tier: 'free',
      },
      roadmap: {
        key: 'roadmap',
        label: 'Custom Role & Skills Roadmap',
        category: 'Core Planning',
        description: 'Personalized multi-week execution roadmap with Must-Know essentials.',
        enabledFree: false,
        enabledPaid: true,
        enabled: true,
        tier: 'paid',
      },
      'daily-focus': {
        key: 'daily-focus',
        label: 'Daily Focus & Execution Tracker',
        category: 'Core Planning',
        description: 'Top 3 daily priorities plus adaptive Kanban & Table pipeline tracker.',
        enabledFree: true,
        enabledPaid: true,
        enabled: true,
        tier: 'free',
      },
      courses: {
        key: 'courses',
        label: 'Courses & Learning Hub',
        category: 'Learn & Build',
        description: 'Structured learning tracks, quizzes, and hands-on capstone project builders.',
        enabledFree: true,
        enabledPaid: true,
        enabled: true,
        tier: 'free',
      },
      'well-kept-secrets': {
        key: 'well-kept-secrets',
        label: 'Well-Kept Secrets · Visual Security Lab',
        category: 'Learn & Build',
        description:
          'Interactive 14-chapter, 80-lesson visual cryptography & cybersecurity academy with animated step-through diagrams and live sandboxes (Paid & Admin).',
        enabledFree: false,
        enabledPaid: true,
        enabled: true,
        tier: 'paid',
      },
      projects: {
        key: 'projects',
        label: 'Projects Studio & Git Deploy',
        category: 'Learn & Build',
        description: 'Build custom portfolio projects with AI or self-coding and push to Git.',
        enabledFree: false,
        enabledPaid: true,
        enabled: true,
        tier: 'paid',
      },
      portfolio: {
        key: 'portfolio',
        label: 'Portfolio Studio & HTML Export',
        category: 'Learn & Build',
        description: 'Generate case studies and export a standalone portfolio website.',
        enabledFree: false,
        enabledPaid: true,
        enabled: true,
        tier: 'paid',
      },
      ats: {
        key: 'ats',
        label: 'Global ATS Scanner & Outreach Kit',
        category: 'Career & AI',
        description: 'Region-specific ATS keyword matrix, gap bullets, cover letters, and DMs.',
        enabledFree: false,
        enabledPaid: true,
        enabled: true,
        tier: 'paid',
      },
      interview: {
        key: 'interview',
        label: 'Real-Time Scenario & Mock Interviews',
        category: 'Career & AI',
        description: 'Multi-turn live workplace scenarios and 6-question STAR mock coaching.',
        enabledFree: false,
        enabledPaid: true,
        enabled: true,
        tier: 'paid',
      },
      mindset: {
        key: 'mindset',
        label: 'Mindset, Affirmations & Calm Audio',
        category: 'Career & AI',
        description: 'Personalized confidence scripts with zero-cost browser soundscape player.',
        enabledFree: true,
        enabledPaid: true,
        enabled: true,
        tier: 'free',
      },
      'ai-support': {
        key: 'ai-support',
        label: '24/7 AI Support & Google AI Mode (Gemini Free)',
        category: 'Support',
        description:
          'Live AI help desk plus Google AI Mode (web-grounded Gemini Flash & Gemini Free fast chat) included free on all plans.',
        enabledFree: true,
        enabledPaid: true,
        enabled: true,
        tier: 'free',
      },
      'project-docs': {
        key: 'project-docs',
        label: 'End-to-End Project Documentation & ZIP',
        category: 'Learn & Build',
        description:
          'Complete enterprise SDLC project folder (BRD, SRS, PDD, SDD, TDD, All Testing & Deployment ZIP) for Paid/Premium plans (max 2 downloads/user; unlimited for Admin).',
        enabledFree: false,
        enabledPaid: true,
        enabled: true,
        tier: 'paid',
      },
    },
    plans: {
      free: {
        tier: 'free',
        name: 'Starter Free Core',
        tagline: 'Generous free forever core: Jobs Hub, 1-Click Clipper, Salary Normalizer, Offer Comparator, PDF/.docx export & Shareable QR Link.',
        priceUsdMonthly: 0,
        priceInrMonthly: 0,
        priceUsdLifetime: 0,
        priceInrLifetime: 0,
        annualDiscountPct: 0,
        maxWorkspaces: 3,
        dailyAiReframes: 8,
        monthlyCustomRoadmaps: 3,
        monthlyMockInterviews: 3,
        monthlyAtsScans: 6,
        maxPortfolioProjects: 3,
        proModeEnabled: false,
        cloudSyncEnabled: false,
        prioritySupport: false,
        ctaLabel: 'Continue Free Forever',
        upgradeUrl: '',
      },
      pro: {
        tier: 'pro',
        name: 'Pro Accelerator',
        tagline: 'India-first pricing (vs $29–$50/mo global tools): AI resumes, Speech-Coached mock interviews, ATS & full automation.',
        priceUsdMonthly: 9,
        priceInrMonthly: 299,
        priceUsdLifetime: 49,
        priceInrLifetime: 3999,
        annualDiscountPct: 30,
        maxWorkspaces: 25,
        dailyAiReframes: 100,
        monthlyCustomRoadmaps: 50,
        monthlyMockInterviews: 60,
        monthlyAtsScans: 100,
        maxPortfolioProjects: 25,
        proModeEnabled: true,
        cloudSyncEnabled: true,
        prioritySupport: true,
        ctaLabel: 'Upgrade to Pro',
        upgradeUrl: `mailto:${ADMIN_OWNER_EMAIL}?subject=PathFinder%20Studio%20Pro%20Upgrade`,
      },
      enterprise: {
        tier: 'enterprise',
        name: 'Team & Career Cohort',
        tagline: 'Built for bootcamps, placement cells, and mentoring cohorts with unlimited quotas and priority human support.',
        priceUsdMonthly: 29,
        priceInrMonthly: 1499,
        annualDiscountPct: 25,
        maxWorkspaces: -1,
        dailyAiReframes: -1,
        monthlyCustomRoadmaps: -1,
        monthlyMockInterviews: -1,
        monthlyAtsScans: -1,
        maxPortfolioProjects: -1,
        proModeEnabled: true,
        cloudSyncEnabled: true,
        prioritySupport: true,
        ctaLabel: 'Contact for Cohort Access',
        upgradeUrl: `mailto:${ADMIN_OWNER_EMAIL}?subject=PathFinder%20Studio%20Cohort%20Inquiry`,
      },
    },
    supportAgent: {
      enabled: true,
      agentName: 'PathFinder AI Support',
      welcomeMessage:
        'Hi! I am your live PathFinder Studio AI Support Agent. Ask me how to use any feature, compare Free vs. Pro plans, install the app on mobile or desktop, or escalate a question directly to the admin.',
      tone: 'friendly-concise',
      supportEmail: ADMIN_OWNER_EMAIL,
      customFaqs: [
        {
          id: 'faq_install',
          question: 'How do I install PathFinder Studio on my phone or computer?',
          answer:
            'Click the "Install App" button in the top header (or sidebar). On Android/Chrome/Edge it installs in 1 click. On iPhone/iPad Safari, tap the Share icon and choose "Add to Home Screen".',
        },
        {
          id: 'faq_storage',
          question: 'Where is my workspace data stored?',
          answer:
            'Your workspaces are saved instantly in local browser storage at zero cost, and you can sign in with Google or Email to sync across devices or export a JSON backup anytime.',
        },
        {
          id: 'faq_upgrade',
          question: 'How do Free and Pro versions work?',
          answer:
            'Admins control Free and Pro feature access in real time. During Launch Beta, all features can be explored free; in Freemium mode, Pro unlocks higher AI limits, Custom Roadmaps, ATS Outreach, Portfolio Exports, and Real-Time Interviews.',
        },
      ],
    },
  };
}

function createDefaultUserOverrides(): UserPlanOverride[] {
  return [
    {
      email: ADMIN_OWNER_EMAIL,
      displayName: 'Uday Kumar Saraf (Owner)',
      tier: 'enterprise',
      status: 'active',
      bonusAiCredits: 999,
      note: 'Platform Founder & Super Admin',
      updatedAt: new Date().toISOString(),
    },
  ];
}

// ============================================================================
// SAFE NON-SECRET PERSISTENCE (Strictly confined inside /data directory)
// ============================================================================
function loadPersistedStore(): PersistedPlatformStore {
  try {
    if (
      CONFIG_FILE_PATH.startsWith(DATA_DIR + path.sep) &&
      fs.existsSync(CONFIG_FILE_PATH)
    ) {
      const raw = fs.readFileSync(CONFIG_FILE_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<PersistedPlatformStore>;
      const defaults = createDefaultPlatformConfig();
      const mergedFeatures = { ...defaults.features };
      if (parsed.config?.features) {
        for (const key of Object.keys(defaults.features) as FeatureKey[]) {
          const saved = parsed.config.features[key];
          if (saved) {
            const legacyEnabled =
              typeof saved.enabled === 'boolean' ? saved.enabled : defaults.features[key].enabled;
            const legacyTier =
              saved.tier === 'paid' || saved.tier === 'free'
                ? saved.tier
                : defaults.features[key].tier;
            const enabledFree =
              typeof saved.enabledFree === 'boolean'
                ? saved.enabledFree
                : legacyEnabled && legacyTier === 'free';
            const enabledPaid =
              typeof saved.enabledPaid === 'boolean' ? saved.enabledPaid : legacyEnabled;
            mergedFeatures[key] = {
              ...defaults.features[key],
              ...saved,
              key,
              enabledFree,
              enabledPaid,
              enabled: enabledFree || enabledPaid,
              tier: enabledFree ? 'free' : 'paid',
            };
          }
        }
      }
      const mergedPlans = {
        free: { ...defaults.plans.free, ...(parsed.config?.plans?.free || {}), tier: 'free' as const },
        pro: { ...defaults.plans.pro, ...(parsed.config?.plans?.pro || {}), tier: 'pro' as const },
        enterprise: {
          ...defaults.plans.enterprise,
          ...(parsed.config?.plans?.enterprise || {}),
          tier: 'enterprise' as const,
        },
      };
      return {
        config: {
          ...defaults,
          ...(parsed.config || {}),
          features: mergedFeatures,
          plans: mergedPlans,
          supportAgent: {
            ...defaults.supportAgent,
            ...(parsed.config?.supportAgent || {}),
          },
        },
        userOverrides: Array.isArray(parsed.userOverrides)
          ? parsed.userOverrides
          : createDefaultUserOverrides(),
        supportTickets: Array.isArray(parsed.supportTickets) ? parsed.supportTickets.slice(0, MAX_SUPPORT_TICKETS) : [],
      };
    }
  } catch (err) {
    console.warn('Platform store fallback to defaults:', err);
  }
  return {
    config: createDefaultPlatformConfig(),
    userOverrides: createDefaultUserOverrides(),
    supportTickets: [],
  };
}

function persistStore(store: PersistedPlatformStore): void {
  try {
    if (!CONFIG_FILE_PATH.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(CONFIG_FILE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.warn('Could not persist platform config to disk:', err);
  }
}

// ============================================================================
// VALIDATION & SECURITY HELPERS
// ============================================================================
function cleanStr(val: unknown, maxLen = 200): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function cleanMultiline(val: unknown, maxLen = 2000): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

function cleanInt(val: unknown, min: number, max: number, fallback: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254;
}

function isSafeUrlOrEmpty(url: string): boolean {
  if (!url) return true;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    trimmed.startsWith('mailto:')
  );
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function hashPassword(password: string): { saltHex: string; hashHex: string } {
  const saltHex = crypto.randomBytes(16).toString('hex');
  const hashHex = crypto.scryptSync(password, saltHex, 64).toString('hex');
  return { saltHex, hashHex };
}

function verifyPasswordHash(password: string, saltHex: string, hashHex: string): boolean {
  const derived = crypto.scryptSync(password, saltHex, 64);
  const stored = Buffer.from(hashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

// ============================================================================
// MAIN REGISTRATION FUNCTION
// ============================================================================
export function registerPlatformControlRoutes(
  app: express.Application,
  deps: {
    getAiClient: () => GoogleGenAI;
    generateWithRetry: <T>(fn: () => Promise<T>, maxRetries?: number) => Promise<T>;
    extractErrorDetails: (err: unknown) => { status: number; message: string };
    serverStartedAt: number;
  }
) {
  const store = loadPersistedStore();
  const portalAccounts = new Map<string, StoredAdminAccount>(); // keyed by lowercase email
  const portalSessions = new Map<string, PortalSession>();
  const authAttempts = new Map<string, { count: number; resetAt: number }>();
  const sseClients = new Set<express.Response>();
  let totalAiSupportReplies = 0;

  function getEnvPasscode(): string {
    return (process.env.ADMIN_PASSCODE || '').trim();
  }

  function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
    const now = Date.now();
    const current = authAttempts.get(ip);
    if (!current || now > current.resetAt) {
      authAttempts.set(ip, { count: 1, resetAt: now + AUTH_RATE_LIMIT_WINDOW_MS });
      return { allowed: true };
    }
    if (current.count >= AUTH_RATE_LIMIT_MAX) {
      return { allowed: false, retryAfterSec: Math.ceil((current.resetAt - now) / 1000) };
    }
    current.count += 1;
    return { allowed: true };
  }

  function extractBearer(req: express.Request): string | null {
    const authHeader = req.headers.authorization;
    if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      return null;
    }
    const token = authHeader.slice(7).trim();
    return token.length >= 32 ? token : null;
  }

  function getValidPortalSession(req: express.Request): PortalSession | null {
    const token = extractBearer(req);
    if (!token) return null;
    const session = portalSessions.get(token);
    if (!session || session.expiresAt <= Date.now()) {
      if (session) portalSessions.delete(token);
      return null;
    }
    return session;
  }

  function createPortalSession(admin: AdminPortalUserInfo, ip: string): PortalSession {
    const now = Date.now();
    for (const [key, s] of portalSessions.entries()) {
      if (s.expiresAt <= now) portalSessions.delete(key);
    }
    const token = crypto.randomBytes(32).toString('hex');
    const session: PortalSession = {
      token,
      admin,
      createdAt: now,
      expiresAt: now + PORTAL_SESSION_TTL_MS,
      ip,
    };
    portalSessions.set(token, session);
    return session;
  }

  function requirePortalAuth(
    req: express.Request,
    res: express.Response,
    next: express.NextFunction
  ): void {
    const session = getValidPortalSession(req);
    if (!session) {
      res.status(401).json({ error: 'Admin Portal authentication required. Please sign in.' });
      return;
    }
    (req as express.Request & { portalSession?: PortalSession }).portalSession = session;
    next();
  }

  function broadcastSseEvent(eventType: 'config_updated' | 'ticket_updated', payload: unknown): number {
    const dataStr = `event: ${eventType}\ndata: ${JSON.stringify(payload)}\n\n`;
    let delivered = 0;
    for (const client of Array.from(sseClients)) {
      try {
        client.write(dataStr);
        delivered += 1;
      } catch {
        sseClients.delete(client);
      }
    }
    return delivered;
  }

  function resolveUserEntitlement(emailRaw?: string): EffectiveUserEntitlement {
    const email = (emailRaw || '').trim().toLowerCase();
    const override = email
      ? store.userOverrides.find((u) => u.email.toLowerCase() === email)
      : undefined;
    const tier: PlanTier = override ? override.tier : 'free';
    const status = override ? override.status : 'active';
    const bonusAiCredits = override ? override.bonusAiCredits : 0;
    const isBetaAllAccess = store.config.launchMode === 'free-beta';
    const effectivePlanTier: PlanTier = isBetaAllAccess && tier === 'free' ? 'pro' : tier;
    return {
      tier,
      status,
      bonusAiCredits,
      isBetaAllAccess,
      planConfig: store.config.plans[effectivePlanTier] || store.config.plans.free,
    };
  }

  function toPublicAdminInfo(acc: StoredAdminAccount): AdminPortalUserInfo {
    return {
      id: acc.id,
      fullName: acc.fullName,
      email: acc.email,
      role: acc.role,
      createdAt: acc.createdAt,
      lastLoginAt: acc.lastLoginAt,
    };
  }

  // Keep SSE connections alive with periodic comment heartbeats
  setInterval(() => {
    for (const client of Array.from(sseClients)) {
      try {
        client.write(': heartbeat\n\n');
      } catch {
        sseClients.delete(client);
      }
    }
  }, 25000).unref();

  // ==========================================================================
  // 1. PUBLIC REAL-TIME PLATFORM CONFIG & SSE STREAM
  // ==========================================================================
  app.get('/api/platform/config', (req, res) => {
    const email = typeof req.query.email === 'string' ? req.query.email : '';
    const entitlement = resolveUserEntitlement(email);
    return res.json({
      config: store.config,
      entitlement,
    });
  });

  app.get('/api/platform/config/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    sseClients.add(res);
    res.write(
      `event: connected\ndata: ${JSON.stringify({
        version: store.config.version,
        updatedAt: store.config.updatedAt,
        launchMode: store.config.launchMode,
      })}\n\n`
    );

    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  // ==========================================================================
  // 2. SEPARATE ADMIN PORTAL AUTHENTICATION (OWNER-ONLY SERVER-SIDE ENFORCEMENT)
  // ==========================================================================
  app.use('/api/admin-portal', requireOwnerFirebaseAuth);

  app.get('/api/admin-portal/auth/status', (req, res) => {
    const session = getValidPortalSession(req);
    return res.json({
      hasAccounts: portalAccounts.size > 0,
      envPasscodeConfigured: Boolean(getEnvPasscode()),
      authenticated: Boolean(session),
      admin: session ? session.admin : null,
      ownerEmail: ADMIN_OWNER_EMAIL,
    });
  });

  app.post('/api/admin-portal/auth/signup', (req, res) => {
    const ip = req.ip || 'unknown';
    const rate = checkRateLimit(ip);
    if (!rate.allowed) {
      return res
        .status(429)
        .json({ error: `Too many admin portal attempts. Retry in ${rate.retryAfterSec}s.` });
    }

    const fullName = cleanStr(req.body?.fullName, 100);
    const email = cleanStr(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const accessCode = typeof req.body?.accessCode === 'string' ? req.body.accessCode.trim() : '';

    if (fullName.length < 2) {
      return res.status(400).json({ error: 'Please enter your full name (at least 2 characters).' });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please enter a valid admin email address.' });
    }
    if (email !== ADMIN_OWNER_EMAIL) {
      return res.status(403).json({
        error: 'Admin Portal registration is restricted exclusively to the application owner.',
      });
    }
    if (password.length < 8 || password.length > 128) {
      return res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
    }
    if (portalAccounts.has(email)) {
      return res
        .status(409)
        .json({ error: 'An Admin Portal account with this email already exists. Please log in.' });
    }

    const envPass = getEnvPasscode();
    const callerSession = getValidPortalSession(req);
    const isBootstrapAllowed = !envPass && portalAccounts.size === 0;

    if (!isBootstrapAllowed && !callerSession) {
      if (!envPass) {
        return res.status(403).json({
          error:
            'Primary Admin account already exists. Ask an existing Super Admin to sign in or configure ADMIN_PASSCODE in Settings > Secrets.',
        });
      }
      if (!accessCode || !timingSafeCompareStrings(accessCode, envPass)) {
        return res.status(403).json({
          error:
            'Valid Master Admin Passcode (ADMIN_PASSCODE) is required to register a new Admin Portal account.',
        });
      }
    }

    const { saltHex, hashHex } = hashPassword(password);
    const now = new Date().toISOString();
    const account: StoredAdminAccount = {
      id: `adm_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`,
      fullName,
      email,
      role: portalAccounts.size === 0 || email === ADMIN_OWNER_EMAIL ? 'super-admin' : 'admin',
      saltHex,
      hashHex,
      createdAt: now,
      lastLoginAt: now,
    };
    portalAccounts.set(email, account);

    const publicInfo = toPublicAdminInfo(account);
    const session = createPortalSession(publicInfo, ip);
    return res.status(201).json({
      token: session.token,
      expiresAt: new Date(session.expiresAt).toISOString(),
      admin: publicInfo,
    });
  });

  app.post('/api/admin-portal/auth/login', (req, res) => {
    const ip = req.ip || 'unknown';
    const rate = checkRateLimit(ip);
    if (!rate.allowed) {
      return res
        .status(429)
        .json({ error: `Too many admin login attempts. Retry in ${rate.retryAfterSec}s.` });
    }

    const email = cleanStr(req.body?.email, 254).toLowerCase();
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const masterPasscode =
      typeof req.body?.masterPasscode === 'string' ? req.body.masterPasscode.trim() : '';

    // Mode A: Owner Master Passcode quick sign-in
    if (masterPasscode) {
      const envPass = getEnvPasscode();
      if (!envPass) {
        return res.status(400).json({
          error:
            'ADMIN_PASSCODE is not set in environment secrets yet. Use the Sign Up tab to create your Admin account.',
        });
      }
      if (!timingSafeCompareStrings(masterPasscode, envPass)) {
        return res.status(401).json({ error: 'Invalid Master Admin Passcode.' });
      }
      const now = new Date().toISOString();
      const ownerInfo: AdminPortalUserInfo = {
        id: 'adm_owner_env',
        fullName: 'Uday Kumar Saraf',
        email: ADMIN_OWNER_EMAIL,
        role: 'super-admin',
        createdAt: new Date(deps.serverStartedAt).toISOString(),
        lastLoginAt: now,
      };
      const session = createPortalSession(ownerInfo, ip);
      return res.json({
        token: session.token,
        expiresAt: new Date(session.expiresAt).toISOString(),
        admin: ownerInfo,
      });
    }

    // Mode B: Admin Portal Email + Password Login
    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required.' });
    }
    const account = portalAccounts.get(email);
    if (!account || !verifyPasswordHash(password, account.saltHex, account.hashHex)) {
      return res.status(401).json({ error: 'Invalid admin email or password.' });
    }

    account.lastLoginAt = new Date().toISOString();
    const publicInfo = toPublicAdminInfo(account);
    const session = createPortalSession(publicInfo, ip);
    return res.json({
      token: session.token,
      expiresAt: new Date(session.expiresAt).toISOString(),
      admin: publicInfo,
    });
  });

  app.post('/api/admin-portal/auth/logout', (req, res) => {
    const token = extractBearer(req);
    if (token) {
      portalSessions.delete(token);
    }
    return res.json({ loggedOut: true });
  });

  // ==========================================================================
  // 3. ADMIN PORTAL PROTECTED MANAGEMENT ROUTES
  // ==========================================================================
  app.get('/api/admin-portal/dashboard', requirePortalAuth, (_req, res) => {
    const escalatedOpenTickets = store.supportTickets.filter(
      (t) => t.status === 'escalated' || t.status === 'open'
    ).length;

    return res.json({
      config: store.config,
      userOverrides: store.userOverrides,
      supportTickets: store.supportTickets,
      adminAccounts: Array.from(portalAccounts.values()).map(toPublicAdminInfo),
      realtime: {
        connectedClientsCount: sseClients.size,
        activePortalSessions: portalSessions.size,
        totalAiSupportReplies,
        escalatedOpenTickets,
        serverUptimeSec: Math.floor((Date.now() - deps.serverStartedAt) / 1000),
      },
    });
  });

  app.put('/api/admin-portal/config', requirePortalAuth, (req, res) => {
    const incoming = req.body?.config as Partial<PlatformConfig> | undefined;
    if (!incoming || typeof incoming !== 'object') {
      return res.status(400).json({ error: 'Invalid platform configuration payload.' });
    }

    const allowedLaunchModes: LaunchMode[] = ['free-beta', 'freemium', 'invite-only'];
    const nextLaunchMode: LaunchMode = allowedLaunchModes.includes(incoming.launchMode as LaunchMode)
      ? (incoming.launchMode as LaunchMode)
      : store.config.launchMode;

    // Sanitize & merge feature flags (independent Free & Paid enablement)
    const nextFeatures: Record<FeatureKey, FeatureControl> = { ...store.config.features };
    if (incoming.features && typeof incoming.features === 'object') {
      for (const key of Object.keys(store.config.features) as FeatureKey[]) {
        const candidate = incoming.features[key];
        const cur = store.config.features[key];
        if (candidate && typeof candidate === 'object') {
          const hasExplicitSplit =
            typeof candidate.enabledFree === 'boolean' || typeof candidate.enabledPaid === 'boolean';
          const enabledFree = hasExplicitSplit
            ? typeof candidate.enabledFree === 'boolean'
              ? candidate.enabledFree
              : cur.enabledFree
            : typeof candidate.enabled === 'boolean'
              ? candidate.enabled && (candidate.tier ?? cur.tier) === 'free'
              : cur.enabledFree;
          const enabledPaid = hasExplicitSplit
            ? typeof candidate.enabledPaid === 'boolean'
              ? candidate.enabledPaid
              : cur.enabledPaid
            : typeof candidate.enabled === 'boolean'
              ? candidate.enabled
              : cur.enabledPaid;

          nextFeatures[key] = {
            ...cur,
            enabledFree,
            enabledPaid,
            enabled: enabledFree || enabledPaid,
            tier: enabledFree ? 'free' : 'paid',
            description: cleanStr(candidate.description, 220) || cur.description,
          };
        }
      }
    }

    // Sanitize & merge plans (Free, Pro, Enterprise)
    const nextPlans: Record<PlanTier, PlanQuotaConfig> = { ...store.config.plans };
    if (incoming.plans && typeof incoming.plans === 'object') {
      for (const tier of ['free', 'pro', 'enterprise'] as PlanTier[]) {
        const p = incoming.plans[tier];
        const cur = store.config.plans[tier];
        if (p && typeof p === 'object') {
          const upgradeUrlRaw = cleanStr(p.upgradeUrl, 300);
          nextPlans[tier] = {
            tier,
            name: cleanStr(p.name, 60) || cur.name,
            tagline: cleanStr(p.tagline, 200) || cur.tagline,
            priceUsdMonthly: tier === 'free' ? 0 : cleanInt(p.priceUsdMonthly, 0, 9999, cur.priceUsdMonthly),
            priceInrMonthly: tier === 'free' ? 0 : cleanInt(p.priceInrMonthly, 0, 999999, cur.priceInrMonthly),
            annualDiscountPct: cleanInt(p.annualDiscountPct, 0, 80, cur.annualDiscountPct),
            maxWorkspaces: cleanInt(p.maxWorkspaces, -1, 1000, cur.maxWorkspaces),
            dailyAiReframes: cleanInt(p.dailyAiReframes, -1, 10000, cur.dailyAiReframes),
            monthlyCustomRoadmaps: cleanInt(p.monthlyCustomRoadmaps, -1, 5000, cur.monthlyCustomRoadmaps),
            monthlyMockInterviews: cleanInt(p.monthlyMockInterviews, -1, 5000, cur.monthlyMockInterviews),
            monthlyAtsScans: cleanInt(p.monthlyAtsScans, -1, 5000, cur.monthlyAtsScans),
            maxPortfolioProjects: cleanInt(p.maxPortfolioProjects, -1, 1000, cur.maxPortfolioProjects),
            proModeEnabled: typeof p.proModeEnabled === 'boolean' ? p.proModeEnabled : cur.proModeEnabled,
            cloudSyncEnabled: typeof p.cloudSyncEnabled === 'boolean' ? p.cloudSyncEnabled : cur.cloudSyncEnabled,
            prioritySupport: typeof p.prioritySupport === 'boolean' ? p.prioritySupport : cur.prioritySupport,
            ctaLabel: cleanStr(p.ctaLabel, 60) || cur.ctaLabel,
            upgradeUrl: isSafeUrlOrEmpty(upgradeUrlRaw) ? upgradeUrlRaw : cur.upgradeUrl,
          };
        }
      }
    }

    // Sanitize AI Support Agent config
    const curSupport = store.config.supportAgent;
    const inSupport = incoming.supportAgent;
    const allowedTones = ['friendly-concise', 'technical-expert', 'executive-support'] as const;
    const nextSupport = inSupport
      ? {
          enabled: typeof inSupport.enabled === 'boolean' ? inSupport.enabled : curSupport.enabled,
          agentName: cleanStr(inSupport.agentName, 60) || curSupport.agentName,
          welcomeMessage: cleanMultiline(inSupport.welcomeMessage, 400) || curSupport.welcomeMessage,
          tone: allowedTones.includes(inSupport.tone as (typeof allowedTones)[number])
            ? inSupport.tone
            : curSupport.tone,
          supportEmail: isValidEmail(cleanStr(inSupport.supportEmail, 254))
            ? cleanStr(inSupport.supportEmail, 254)
            : curSupport.supportEmail,
          customFaqs: Array.isArray(inSupport.customFaqs)
            ? inSupport.customFaqs
                .slice(0, 20)
                .map((f, idx) => ({
                  id: cleanStr(f?.id, 40) || `faq_${idx + 1}`,
                  question: cleanStr(f?.question, 180),
                  answer: cleanMultiline(f?.answer, 600),
                }))
                .filter((f) => f.question && f.answer)
            : curSupport.customFaqs,
        }
      : curSupport;

    store.config = {
      version: store.config.version + 1,
      updatedAt: new Date().toISOString(),
      launchMode: nextLaunchMode,
      launchBannerText:
        cleanStr(incoming.launchBannerText, 220) || store.config.launchBannerText,
      showPricingInApp:
        typeof incoming.showPricingInApp === 'boolean'
          ? incoming.showPricingInApp
          : store.config.showPricingInApp,
      features: nextFeatures,
      plans: nextPlans,
      supportAgent: nextSupport,
    };

    persistStore(store);
    const broadcastCount = broadcastSseEvent('config_updated', {
      version: store.config.version,
      updatedAt: store.config.updatedAt,
      launchMode: store.config.launchMode,
    });

    return res.json({ config: store.config, broadcastCount });
  });

  app.post('/api/admin-portal/users', requirePortalAuth, (req, res) => {
    const email = cleanStr(req.body?.email, 254).toLowerCase();
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: 'Please provide a valid user email address.' });
    }
    const allowedTiers: PlanTier[] = ['free', 'pro', 'enterprise'];
    const tier: PlanTier = allowedTiers.includes(req.body?.tier) ? req.body.tier : 'free';
    const status = req.body?.status === 'suspended' ? 'suspended' : 'active';
    const bonusAiCredits = cleanInt(req.body?.bonusAiCredits, 0, 100000, 0);
    const displayName = cleanStr(req.body?.displayName, 100) || email.split('@')[0];
    const note = cleanStr(req.body?.note, 200);

    const nextRecord: UserPlanOverride = {
      email,
      displayName,
      tier,
      status,
      bonusAiCredits,
      note,
      updatedAt: new Date().toISOString(),
    };

    const existingIdx = store.userOverrides.findIndex((u) => u.email.toLowerCase() === email);
    if (existingIdx >= 0) {
      store.userOverrides[existingIdx] = nextRecord;
    } else {
      store.userOverrides.unshift(nextRecord);
    }

    persistStore(store);
    broadcastSseEvent('config_updated', {
      version: store.config.version,
      updatedAt: new Date().toISOString(),
      reason: 'user_plan_override',
    });

    return res.json({ userOverrides: store.userOverrides });
  });

  app.delete('/api/admin-portal/users/:email', requirePortalAuth, (req, res) => {
    let rawEmail = req.params.email || '';
    try {
      rawEmail = decodeURIComponent(rawEmail);
    } catch {
      return res.status(400).json({ error: 'Malformed email parameter.' });
    }
    const targetEmail = cleanStr(rawEmail, 254).toLowerCase();
    if (!targetEmail) {
      return res.status(400).json({ error: 'Email parameter is required.' });
    }
    store.userOverrides = store.userOverrides.filter((u) => u.email.toLowerCase() !== targetEmail);
    persistStore(store);
    broadcastSseEvent('config_updated', {
      version: store.config.version,
      updatedAt: new Date().toISOString(),
      reason: 'user_plan_removed',
    });
    return res.json({ userOverrides: store.userOverrides });
  });

  app.post('/api/admin-portal/tickets/:id/reply', requirePortalAuth, (req, res) => {
    const ticketId = cleanStr(req.params.id, 64);
    const replyText = cleanMultiline(req.body?.replyText, 2000);
    if (!replyText) {
      return res.status(400).json({ error: 'Reply text cannot be empty.' });
    }
    const ticket = store.supportTickets.find((t) => t.id === ticketId);
    if (!ticket) {
      return res.status(404).json({ error: 'Support ticket not found.' });
    }

    const session = (req as express.Request & { portalSession?: PortalSession }).portalSession;
    const msg: SupportMessage = {
      id: `msg_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
      sender: 'admin',
      senderName: session?.admin.fullName || 'Platform Admin',
      text: replyText,
      timestamp: new Date().toISOString(),
    };

    ticket.messages.push(msg);
    ticket.status =
      req.body?.status === 'closed' || req.body?.status === 'admin-replied'
        ? req.body.status
        : 'admin-replied';
    ticket.updatedAt = msg.timestamp;

    persistStore(store);
    broadcastSseEvent('ticket_updated', {
      ticketId: ticket.id,
      sessionId: ticket.sessionId,
      status: ticket.status,
      updatedAt: ticket.updatedAt,
    });

    return res.json({ ticket });
  });

  app.patch('/api/admin-portal/tickets/:id/status', requirePortalAuth, (req, res) => {
    const ticketId = cleanStr(req.params.id, 64);
    const allowed: SupportTicket['status'][] = [
      'open',
      'ai-resolved',
      'escalated',
      'admin-replied',
      'closed',
    ];
    const nextStatus = allowed.includes(req.body?.status) ? req.body.status : null;
    if (!nextStatus) {
      return res.status(400).json({ error: 'Invalid ticket status.' });
    }
    const ticket = store.supportTickets.find((t) => t.id === ticketId);
    if (!ticket) {
      return res.status(404).json({ error: 'Support ticket not found.' });
    }
    ticket.status = nextStatus;
    ticket.updatedAt = new Date().toISOString();
    persistStore(store);
    broadcastSseEvent('ticket_updated', {
      ticketId: ticket.id,
      sessionId: ticket.sessionId,
      status: ticket.status,
      updatedAt: ticket.updatedAt,
    });
    return res.json({ ticket });
  });

  // ==========================================================================
  // 3B. OWNER-ONLY PRIVATE QA EXCEL WORKBOOK & DATED TEST RUNNER
  // ==========================================================================
  const qaReportsDir = path.resolve(process.cwd(), 'data', 'qa-reports');
  const qaWorkbookPath = path.join(qaReportsDir, 'PathFinder-Studio-Master-QA-Report.xlsx');
  const qaHistoryPath = path.join(qaReportsDir, 'qa-run-history.json');
  const qaScriptPath = path.resolve(process.cwd(), 'scripts', 'runQaSuiteAndExportExcel.mjs');
  let qaRunInFlight = false;

  const readQaWorkbookMeta = () => {
    const exists = fs.existsSync(qaWorkbookPath);
    const stat = exists ? fs.statSync(qaWorkbookPath) : null;
    let history: {
      runDate: string;
      executedAt: string;
      totalCases: number;
      passed: number;
      failed: number;
      passRate: string;
      status: string;
      sheetsCount: number;
    }[] = [];
    if (fs.existsSync(qaHistoryPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(qaHistoryPath, 'utf8'));
        if (Array.isArray(parsed)) history = parsed;
      } catch {
        history = [];
      }
    }
    const latest = history[0] || null;
    const dateTag = latest?.runDate || (stat ? stat.mtime.toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));
    return {
      available: exists,
      fileName: `PathFinder-Studio-Master-QA-Report-${dateTag}.xlsx`,
      fileSizeBytes: stat?.size || 0,
      lastUpdatedAt: latest?.executedAt || stat?.mtime.toISOString() || null,
      lastRunDate: dateTag,
      sheets: [
        'Executive Summary',
        'Test Run History',
        'Test Scenarios',
        'Unit Tests',
        'Functional Tests',
        'End-to-End Tests',
        'Regression Tests',
        'A_B Testing',
        'UAT',
        'Manual QA Checklist',
      ],
      latestSummary: latest
        ? {
            totalCases: latest.totalCases,
            passed: latest.passed,
            failed: latest.failed,
            passRate: latest.passRate,
            status: latest.status,
          }
        : null,
      history: history.slice(0, 25),
    };
  };

  app.get('/api/admin-portal/qa-workbook/meta', requirePortalAuth, (_req, res) => {
    return res.json(readQaWorkbookMeta());
  });

  app.get('/api/admin-portal/qa-workbook/download', requirePortalAuth, (_req, res) => {
    if (!fs.existsSync(qaWorkbookPath)) {
      return res.status(404).json({
        error: 'QA workbook has not been generated yet. Click "Run Live QA Suite & Update Sheet" first.',
      });
    }
    const meta = readQaWorkbookMeta();
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader('Content-Disposition', `attachment; filename="${meta.fileName}"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.sendFile(qaWorkbookPath);
  });

  app.post('/api/admin-portal/qa-workbook/run', requirePortalAuth, (_req, res) => {
    if (qaRunInFlight) {
      return res.status(409).json({
        error: 'A QA test run is already in progress. Please wait a moment for it to finish.',
      });
    }
    if (!fs.existsSync(qaScriptPath)) {
      return res.status(500).json({ error: 'QA test runner script not found on server.' });
    }
    qaRunInFlight = true;
    const port = Number(process.env.PORT) || 3000;
    execFile(
      process.execPath,
      [qaScriptPath],
      {
        cwd: process.cwd(),
        timeout: 120000,
        env: { ...process.env, QA_BASE_URL: `http://127.0.0.1:${port}` },
      },
      (err) => {
        qaRunInFlight = false;
        const meta = readQaWorkbookMeta();
        if (err && !meta.available) {
          return res.status(500).json({ error: 'QA suite execution failed to produce workbook.' });
        }
        return res.json(meta);
      }
    );
  });

  // ==========================================================================
  // 4. REAL-TIME AI SUPPORT AGENT & USER ESCALATION ROUTES
  // ==========================================================================
  app.post('/api/support/chat', async (req, res) => {
    try {
      if (!store.config.supportAgent.enabled || !store.config.features['ai-support'].enabled) {
        return res.status(503).json({
          error: 'AI Support Agent is temporarily paused by the administrator.',
        });
      }

      const message = cleanMultiline(req.body?.message, 1500);
      if (!message) {
        return res.status(400).json({ error: 'Please type a support question.' });
      }

      const sessionId = cleanStr(req.body?.sessionId || 'anon', 64) || 'anon';
      const userEmail = cleanStr(req.body?.userEmail || '', 254).toLowerCase();
      const userName = cleanStr(req.body?.userName || 'Guest User', 80) || 'Guest User';
      const currentRoute = cleanStr(req.body?.currentRoute || '/', 80) || '/';
      const incomingTicketId = cleanStr(req.body?.ticketId || '', 64);
      const history = Array.isArray(req.body?.history) ? req.body.history.slice(-8) : [];

      const entitlement = resolveUserEntitlement(userEmail);
      const freeFeatures = Object.values(store.config.features)
        .filter((f) =>
          store.config.launchMode === 'free-beta' ? f.enabledFree || f.enabledPaid : f.enabledFree
        )
        .map((f) => f.label);
      const paidFeatures = Object.values(store.config.features)
        .filter((f) => f.enabledPaid)
        .map((f) => f.label);
      const disabledFeatures = Object.values(store.config.features)
        .filter((f) => !f.enabledFree && !f.enabledPaid)
        .map((f) => f.label);

      const faqsText = store.config.supportAgent.customFaqs
        .map((f) => `Q: ${f.question}\nA: ${f.answer}`)
        .join('\n\n');

      const historyText = history
        .map(
          (m: { sender?: string; text?: string }) =>
            `${m?.sender === 'user' ? 'User' : 'Support'}: ${cleanMultiline(m?.text || '', 400)}`
        )
        .join('\n');

      const toneGuide =
        store.config.supportAgent.tone === 'technical-expert'
          ? 'Respond like a senior solutions engineer: precise, step-by-step, clear.'
          : store.config.supportAgent.tone === 'executive-support'
            ? 'Respond with calm, executive customer-success clarity: concise, solution-first, empathetic.'
            : 'Respond in a warm, friendly, concise, plain-English support style (2–4 short sentences or crisp bullets).';

      const prompt = `You are "${store.config.supportAgent.agentName}", the real-time AI Support Agent for PathFinder Studio.

LIVE PLATFORM CONFIGURATION (Absolute Truth — always reflect these exact current rules):
- Current Launch Mode: ${store.config.launchMode} (${store.config.launchMode === 'free-beta' ? 'All Pro features are currently unlocked FREE during Launch Beta!' : store.config.launchMode === 'freemium' ? 'Freemium enforced: Free users get Free features & quotas; Pro unlocks Paid features & higher quotas.' : 'Invite-Only mode active.'})
- User's Current Plan Tier: ${entitlement.tier.toUpperCase()} (${entitlement.isBetaAllAccess ? 'Beta All-Access active' : 'Standard tier enforcement'})
- User's Current Page: ${currentRoute}
- Enabled Free Features: ${freeFeatures.join(', ') || 'None'}
- Pro / Paid Tier Features: ${paidFeatures.join(', ') || 'None'}
- Currently Disabled Features: ${disabledFeatures.join(', ') || 'None'}
- Free Plan Limits: ${store.config.plans.free.maxWorkspaces} workspaces, ${store.config.plans.free.dailyAiReframes} daily AI reframes, ${store.config.plans.free.monthlyCustomRoadmaps} custom roadmaps/mo, ${store.config.plans.free.monthlyMockInterviews} mock interviews/mo, ${store.config.plans.free.monthlyAtsScans} ATS scans/mo ($0 / ₹0).
- Pro Plan Pricing & Limits: $${store.config.plans.pro.priceUsdMonthly}/mo or ₹${store.config.plans.pro.priceInrMonthly}/mo (${store.config.plans.pro.annualDiscountPct}% off annually) — ${store.config.plans.pro.maxWorkspaces} workspaces, ${store.config.plans.pro.dailyAiReframes} daily AI reframes, ${store.config.plans.pro.monthlyCustomRoadmaps} custom roadmaps/mo, ${store.config.plans.pro.monthlyMockInterviews} mock interviews/mo, ${store.config.plans.pro.monthlyAtsScans} ATS scans/mo, Cloud Sync & Pro Mode shortcuts.
- Enterprise / Team Plan: $${store.config.plans.enterprise.priceUsdMonthly}/mo or ₹${store.config.plans.enterprise.priceInrMonthly}/mo (Unlimited workspaces & AI usage, priority support).
- Admin Support Email: ${store.config.supportAgent.supportEmail}
- App Navigation Routes available to suggest:
  / (Workspace Overview & Personal Dashboard), /profile (Career Profile, Resume & Cover Letter Vault, AI Profile Optimizer & AI Resume Builder), /brain-dump (Brain Dump & Reframer), /matrix (Priority Matrix), /mind-map (Interactive Mind Map), /roadmap (Custom Role & Skills Roadmap), /daily-focus (Daily Focus & Tracker), /courses (Courses & Learning Hub), /projects (Projects Studio & Git Deploy), /portfolio (Portfolio Studio), /ats (ATS Scanner & Outreach), /google-workspace (Gmail & Google Sheets Sync), /interviews (Real-Time Interviews), /mindset (Mindset & Calm Audio).

ADMIN CUSTOM KNOWLEDGE BASE FAQS:
${faqsText || 'None'}

RECENT CONVERSATION:
${historyText || '(First message in session)'}

LATEST USER QUESTION:
"""
${message}
"""

INSTRUCTIONS:
1. Give a direct, accurate, genuinely helpful answer grounded strictly in the live config above (never mention external third-party roadmap websites, never expose API keys or admin passcodes).
2. Provide 1–3 optional suggestedActions (short button labels) that help the user take immediate action:
   - Use route (e.g. "/roadmap", "/brain-dump", "/ats", "/interviews") to jump to a page, OR
   - Use action: "pricing" (open Free vs Pro pricing modal), "install" (open device install guide), or "escalate" (send ticket to Admin).
3. Set shouldEscalate: true ONLY if the user asks for billing/refund help, manual Pro activation, reports a broken bug, or explicitly asks to speak to the admin/human.`;

      const ai = deps.getAiClient();
      const response = await deps.generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction: `${toneGuide} Never fabricate features not in PathFinder Studio. Keep answers scannable and actionable.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: { type: Type.STRING },
                shouldEscalate: { type: Type.BOOLEAN },
                suggestedActions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      route: { type: Type.STRING },
                      action: { type: Type.STRING },
                    },
                    required: ['label'],
                  },
                },
              },
              required: ['reply', 'shouldEscalate', 'suggestedActions'],
            },
          },
        })
      );

      const parsed = safeParseSupportAiJson<{
        reply?: string;
        shouldEscalate?: boolean;
        suggestedActions?: { label: string; route?: string; action?: string }[];
      }>(response.text ?? '{}', {
        reply: (response.text ?? '').trim().slice(0, 1800) || undefined,
        shouldEscalate: false,
        suggestedActions: [],
      });

      const safeReply =
        cleanMultiline(parsed.reply || '', 1800) ||
        'I am here to help with PathFinder Studio features, plans, or installation. Could you share a bit more detail?';

      const allowedActions = new Set(['pricing', 'install', 'escalate']);
      const safeActions = Array.isArray(parsed.suggestedActions)
        ? parsed.suggestedActions
            .slice(0, 3)
            .map((a) => ({
              label: cleanStr(a.label, 42),
              ...(typeof a.route === 'string' && a.route.startsWith('/')
                ? { route: cleanStr(a.route, 40) }
                : {}),
              ...(typeof a.action === 'string' && allowedActions.has(a.action)
                ? { action: a.action as 'pricing' | 'install' | 'escalate' }
                : {}),
            }))
            .filter((a) => a.label)
        : [];

      // Log/append to live support ticket record for Admin Portal monitoring
      const now = new Date().toISOString();
      let ticket = incomingTicketId
        ? store.supportTickets.find((t) => t.id === incomingTicketId && t.sessionId === sessionId)
        : undefined;

      const userMsg: SupportMessage = {
        id: `msg_${Date.now().toString(36)}_u`,
        sender: 'user',
        senderName: userName,
        text: message,
        timestamp: now,
      };
      const aiMsg: SupportMessage = {
        id: `msg_${Date.now().toString(36)}_a`,
        sender: 'ai',
        senderName: store.config.supportAgent.agentName,
        text: safeReply,
        timestamp: now,
        suggestedActions: safeActions,
      };

      if (!ticket) {
        ticket = {
          id: `tkt_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
          sessionId,
          userEmail: userEmail || 'guest@local',
          userName,
          userTier: entitlement.tier,
          subject: message.slice(0, 80),
          currentRoute,
          status: parsed.shouldEscalate ? 'escalated' : 'ai-resolved',
          messages: [userMsg, aiMsg],
          createdAt: now,
          updatedAt: now,
        };
        store.supportTickets.unshift(ticket);
        if (store.supportTickets.length > MAX_SUPPORT_TICKETS) {
          store.supportTickets.length = MAX_SUPPORT_TICKETS;
        }
      } else {
        ticket.messages.push(userMsg, aiMsg);
        ticket.updatedAt = now;
        if (parsed.shouldEscalate && ticket.status !== 'admin-replied') {
          ticket.status = 'escalated';
        }
      }

      totalAiSupportReplies += 1;
      persistStore(store);

      return res.json({
        reply: safeReply,
        suggestedActions: safeActions,
        shouldEscalate: Boolean(parsed.shouldEscalate),
        ticketId: ticket.id,
      });
    } catch (err: unknown) {
      const { status, message } = deps.extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  app.post('/api/support/escalate', (req, res) => {
    const sessionId = cleanStr(req.body?.sessionId || 'anon', 64) || 'anon';
    const rawSubject = cleanStr(req.body?.subject || '', 120);
    const summary = cleanMultiline(req.body?.summary || '', 1500);
    const userEmail = cleanStr(req.body?.userEmail || 'guest@local', 254).toLowerCase();
    const userName = cleanStr(req.body?.userName || 'Guest User', 80) || 'Guest User';
    const currentRoute = cleanStr(req.body?.currentRoute || '/', 80) || '/';
    const existingId = cleanStr(req.body?.ticketId || '', 64);

    if (!rawSubject && !summary) {
      return res.status(400).json({ error: 'Please provide details to escalate to the admin.' });
    }
    const subject = rawSubject || 'User Support Escalation';

    const now = new Date().toISOString();
    const entitlement = resolveUserEntitlement(userEmail);
    let ticket = existingId
      ? store.supportTickets.find((t) => t.id === existingId && t.sessionId === sessionId)
      : undefined;

    if (ticket) {
      ticket.status = 'escalated';
      ticket.userEmail = userEmail || ticket.userEmail;
      ticket.userName = userName || ticket.userName;
      ticket.updatedAt = now;
      if (summary) {
        ticket.messages.push({
          id: `msg_${Date.now().toString(36)}_esc`,
          sender: 'user',
          senderName: userName,
          text: `[Escalated to Admin] ${summary}`,
          timestamp: now,
        });
      }
    } else {
      ticket = {
        id: `tkt_${Date.now().toString(36)}_${crypto.randomBytes(2).toString('hex')}`,
        sessionId,
        userEmail: userEmail || 'guest@local',
        userName,
        userTier: entitlement.tier,
        subject: subject || summary.slice(0, 80),
        currentRoute,
        status: 'escalated',
        messages: [
          {
            id: `msg_${Date.now().toString(36)}_esc`,
            sender: 'user',
            senderName: userName,
            text: summary || subject,
            timestamp: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };
      store.supportTickets.unshift(ticket);
      if (store.supportTickets.length > MAX_SUPPORT_TICKETS) {
        store.supportTickets.length = MAX_SUPPORT_TICKETS;
      }
    }

    persistStore(store);
    broadcastSseEvent('ticket_updated', {
      ticketId: ticket.id,
      sessionId: ticket.sessionId,
      status: ticket.status,
      updatedAt: ticket.updatedAt,
    });

    return res.status(201).json({ ticket });
  });

  app.get('/api/support/tickets', (req, res) => {
    const sessionId = cleanStr(req.query.sessionId || '', 64);
    if (!sessionId) {
      return res.json({ tickets: [] });
    }
    const mine = store.supportTickets
      .filter((t) => t.sessionId === sessionId)
      .slice(0, 15);
    return res.json({ tickets: mine });
  });

  return {
    resolveUserEntitlement,
    getPlatformConfig: () => store.config,
    isPortalBearerValid: (req: express.Request) => Boolean(getValidPortalSession(req)),
  };
}
