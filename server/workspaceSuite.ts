import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { EffectiveUserEntitlement, PlanTier } from '../src/types/platform';

export type WorkspaceSuiteTier = 'guest' | 'free' | 'pro' | 'team' | 'enterprise';
export type OrgRole = 'owner' | 'admin' | 'member' | 'guest';

export interface WorkspaceCapabilities {
  tier: WorkspaceSuiteTier;
  dbWritesAllowed: boolean;
  maxLinkedResources: number; // -1 unlimited
  maxTaskLists: number; // -1 unlimited
  smartTaskExtraction: boolean;
  keepTwoWaySync: boolean;
  docsSlidesGeneration: boolean;
  docsSlidesCoEdit: boolean;
  meetScheduledMilestones: boolean;
  maxChatWebhooks: number; // -1 unlimited
  chatRestSpaces: boolean;
  orgCollaborativeFeatures: boolean;
}

export interface VerifiedFirebaseUser {
  authenticated: boolean;
  isAnonymous: boolean;
  uid: string;
  email: string;
  displayName: string;
}

const ADMIN_OWNER_EMAIL = 'sarafudaykumar@gmail.com';
const METADATA_CACHE_TTL_MS = 5 * 60 * 1000; // 5-minute TTL metadata cache
const IDENTITY_CACHE_TTL_MS = 2 * 60 * 1000;

interface CachedIdentity {
  user: VerifiedFirebaseUser;
  expiresAt: number;
}

interface MetadataCacheEntry {
  data: unknown;
  cachedAt: number;
  expiresAt: number;
}

const identityCache = new Map<string, CachedIdentity>();
const metadataCache = new Map<string, MetadataCacheEntry>();
let cachedApiKey: string | null | undefined;

function getFirebaseApiKey(): string | null {
  if (cachedApiKey !== undefined) return cachedApiKey;
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: string };
      if (typeof parsed.apiKey === 'string' && parsed.apiKey.trim()) {
        cachedApiKey = parsed.apiKey.trim();
        return cachedApiKey;
      }
    }
  } catch {
    // Fallback below
  }
  const envKey = (process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || '').trim();
  cachedApiKey = envKey || null;
  return cachedApiKey;
}

function hashKey(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

async function resolveFirebaseIdentity(idToken: string | null): Promise<VerifiedFirebaseUser> {
  const guestResult: VerifiedFirebaseUser = {
    authenticated: false,
    isAnonymous: true,
    uid: '',
    email: '',
    displayName: 'Guest',
  };
  if (!idToken || idToken.length < 40) return guestResult;

  const now = Date.now();
  const key = hashKey(idToken);
  const cached = identityCache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }

  const apiKey = getFirebaseApiKey();
  if (!apiKey) return guestResult;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return guestResult;
    const data = (await res.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        displayName?: string;
        emailVerified?: boolean;
        disabled?: boolean;
        providerUserInfo?: Array<{ providerId?: string }>;
      }>;
    };
    const account = data.users?.[0];
    if (!account || account.disabled || !account.localId) return guestResult;

    const providers = Array.isArray(account.providerUserInfo) ? account.providerUserInfo : [];
    const isAnonymous = providers.length === 0 && !account.email;
    const emailVerified =
      Boolean(account.emailVerified) || providers.some((p) => p.providerId === 'google.com');
    const verified: VerifiedFirebaseUser = {
      authenticated: !isAnonymous && emailVerified,
      isAnonymous,
      uid: account.localId,
      email: (account.email || '').trim().toLowerCase(),
      displayName: (account.displayName || account.email?.split('@')[0] || 'User').slice(0, 120),
    };

    if (identityCache.size > 200) {
      for (const [k, v] of identityCache.entries()) {
        if (v.expiresAt <= now) identityCache.delete(k);
      }
    }
    identityCache.set(key, { user: verified, expiresAt: now + IDENTITY_CACHE_TTL_MS });
    return verified;
  } catch {
    return guestResult;
  }
}

export function buildCapabilitiesForTier(
  tier: WorkspaceSuiteTier,
  orgRole?: OrgRole
): WorkspaceCapabilities {
  if (tier === 'guest') {
    return {
      tier: 'guest',
      dbWritesAllowed: false,
      maxLinkedResources: 0,
      maxTaskLists: 0,
      smartTaskExtraction: false,
      keepTwoWaySync: false,
      docsSlidesGeneration: false,
      docsSlidesCoEdit: false,
      meetScheduledMilestones: false,
      maxChatWebhooks: 0,
      chatRestSpaces: false,
      orgCollaborativeFeatures: false,
    };
  }
  if (tier === 'free') {
    return {
      tier: 'free',
      dbWritesAllowed: true,
      maxLinkedResources: 10,
      maxTaskLists: 1,
      smartTaskExtraction: false,
      keepTwoWaySync: false,
      docsSlidesGeneration: false,
      docsSlidesCoEdit: false,
      meetScheduledMilestones: false,
      maxChatWebhooks: 1,
      chatRestSpaces: false,
      orgCollaborativeFeatures: false,
    };
  }
  if (tier === 'pro') {
    return {
      tier: 'pro',
      dbWritesAllowed: true,
      maxLinkedResources: -1,
      maxTaskLists: -1,
      smartTaskExtraction: true,
      keepTwoWaySync: true,
      docsSlidesGeneration: true,
      docsSlidesCoEdit: true,
      meetScheduledMilestones: true,
      maxChatWebhooks: -1,
      chatRestSpaces: false,
      orgCollaborativeFeatures: false,
    };
  }

  // team | enterprise (B2B multi-tenant org; org guest is read-only)
  const canEdit = orgRole !== 'guest';
  return {
    tier,
    dbWritesAllowed: canEdit,
    maxLinkedResources: -1,
    maxTaskLists: -1,
    smartTaskExtraction: canEdit,
    keepTwoWaySync: canEdit,
    docsSlidesGeneration: canEdit,
    docsSlidesCoEdit: canEdit,
    meetScheduledMilestones: canEdit,
    maxChatWebhooks: canEdit ? -1 : 0,
    chatRestSpaces: true,
    orgCollaborativeFeatures: true,
  };
}

function resolveTierFromRequest(
  user: VerifiedFirebaseUser,
  req: express.Request,
  resolveUserEntitlement: (email?: string) => EffectiveUserEntitlement
): { tier: WorkspaceSuiteTier; orgId: string | null; orgRole: OrgRole | undefined } {
  const previewHeader =
    typeof req.headers['x-workspace-tier-preview'] === 'string'
      ? req.headers['x-workspace-tier-preview'].trim().toLowerCase()
      : '';
  const activeOrgHeader =
    typeof req.headers['x-active-org-id'] === 'string'
      ? req.headers['x-active-org-id'].trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128)
      : '';
  const orgRoleHeaderRaw =
    typeof req.headers['x-active-org-role'] === 'string'
      ? req.headers['x-active-org-role'].trim().toLowerCase()
      : '';
  const orgRole: OrgRole | undefined =
    orgRoleHeaderRaw === 'owner' ||
    orgRoleHeaderRaw === 'admin' ||
    orgRoleHeaderRaw === 'member' ||
    orgRoleHeaderRaw === 'guest'
      ? orgRoleHeaderRaw
      : undefined;

  const isOwner = Boolean(user.authenticated && user.email === ADMIN_OWNER_EMAIL);
  const allowedTiers: WorkspaceSuiteTier[] = ['guest', 'free', 'pro', 'team', 'enterprise'];
  if (isOwner && allowedTiers.includes(previewHeader as WorkspaceSuiteTier)) {
    const previewTier = previewHeader as WorkspaceSuiteTier;
    return {
      tier: previewTier,
      orgId: previewTier === 'team' || previewTier === 'enterprise' ? activeOrgHeader || 'preview_org' : null,
      orgRole: previewTier === 'team' || previewTier === 'enterprise' ? orgRole || 'owner' : undefined,
    };
  }

  if (!user.authenticated || user.isAnonymous) {
    return { tier: 'guest', orgId: null, orgRole: undefined };
  }

  const ent = resolveUserEntitlement(user.email);
  const baseTier: PlanTier = ent.tier || 'free';

  if (activeOrgHeader) {
    return {
      tier: baseTier === 'enterprise' ? 'enterprise' : 'team',
      orgId: activeOrgHeader,
      orgRole: orgRole || 'member',
    };
  }

  if (baseTier === 'enterprise') {
    return { tier: 'enterprise', orgId: null, orgRole: undefined };
  }
  if (baseTier === 'pro') {
    return { tier: 'pro', orgId: null, orgRole: undefined };
  }
  return { tier: 'free', orgId: null, orgRole: undefined };
}

/**
 * SSRF-hardened validator for Google Chat Incoming Webhooks.
 * Strictly requires HTTPS to chat.googleapis.com/v1/spaces/{space}/messages with no private IP bypasses.
 */
export function validateGoogleChatWebhookUrl(rawUrl: string): { valid: boolean; reason?: string; cleanUrl?: string } {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { valid: false, reason: 'Webhook URL is required.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, reason: 'Malformed webhook URL.' };
  }
  if (parsed.protocol !== 'https:') {
    return { valid: false, reason: 'Google Chat webhooks must use HTTPS.' };
  }
  if (parsed.hostname.toLowerCase() !== 'chat.googleapis.com') {
    return {
      valid: false,
      reason: 'Only official chat.googleapis.com incoming webhooks are allowed.',
    };
  }
  if (parsed.port && parsed.port !== '443') {
    return { valid: false, reason: 'Custom ports are not permitted.' };
  }
  if (!/^\/v1\/spaces\/[a-zA-Z0-9_\-]+\/messages$/.test(parsed.pathname)) {
    return {
      valid: false,
      reason: 'Webhook path must match /v1/spaces/<space>/messages.',
    };
  }
  if (!parsed.searchParams.get('key') || !parsed.searchParams.get('token')) {
    return {
      valid: false,
      reason: 'Webhook URL must include Google Chat key and token query parameters.',
    };
  }
  return { valid: true, cleanUrl: parsed.toString() };
}

export interface ExtractedSmartTask {
  title: string;
  dueIso: string | null;
  dueLabel: string;
  priority: 'high' | 'normal';
  assigneeHint: string | null;
  notes: string;
}

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

const WEEKDAY_MAP: Record<string, number> = {
  sunday: 0, sun: 0,
  monday: 1, mon: 1,
  tuesday: 2, tue: 2,
  wednesday: 3, wed: 3,
  thursday: 4, thu: 4,
  friday: 5, fri: 5,
  saturday: 6, sat: 6,
};

export function extractSmartTasksFromNoteText(rawText: string, refDate = new Date()): ExtractedSmartTask[] {
  const lines = (rawText || '')
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)]|\[\s*[xX ]?\s*\])\s*/, '').trim())
    .filter((l) => l.length >= 4);

  const actionPattern =
    /^(?:follow up|send|schedule|prepare|build|create|review|update|draft|share|fix|deploy|submit|call|meet|email|sync|finalize|research|write|complete|finish|todo|action|next)\b|\b(?:due|by|before|tomorrow|today|eod|next\s+(?:week|mon|tue|wed|thu|fri|sat|sun)|in\s+\d+\s+days?|\d{4}-\d{2}-\d{2})\b/i;

  const candidates = lines.filter((line) => actionPattern.test(line));
  const working = (candidates.length > 0 ? candidates : lines).slice(0, 12);

  return working.map((line) => {
    const lower = line.toLowerCase();
    let targetDate: Date | null = null;
    let dueLabel = 'No due date detected';

    const isoMatch = line.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
    const inDaysMatch = lower.match(/\bin\s+(\d{1,2})\s+days?\b/);
    const monthMatch = lower.match(
      /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})\b/
    );
    const weekdayMatch = lower.match(
      /\b(?:next|on|this)?\s*(sunday|sun|monday|mon|tuesday|tue|wednesday|wed|thursday|thu|friday|fri|saturday|sat)\b/
    );

    if (isoMatch) {
      const parsed = new Date(`${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T17:00:00.000Z`);
      if (!Number.isNaN(parsed.getTime())) {
        targetDate = parsed;
        dueLabel = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
      }
    } else if (/\b(?:today|eod|end of day)\b/.test(lower)) {
      targetDate = new Date(refDate);
      targetDate.setUTCHours(17, 0, 0, 0);
      dueLabel = 'Today';
    } else if (/\btomorrow\b/.test(lower)) {
      targetDate = new Date(refDate);
      targetDate.setUTCDate(targetDate.getUTCDate() + 1);
      targetDate.setUTCHours(17, 0, 0, 0);
      dueLabel = 'Tomorrow';
    } else if (inDaysMatch) {
      const days = Math.min(60, Math.max(1, Number(inDaysMatch[1])));
      targetDate = new Date(refDate);
      targetDate.setUTCDate(targetDate.getUTCDate() + days);
      targetDate.setUTCHours(17, 0, 0, 0);
      dueLabel = `In ${days} day${days === 1 ? '' : 's'}`;
    } else if (/\bnext week\b/.test(lower)) {
      targetDate = new Date(refDate);
      targetDate.setUTCDate(targetDate.getUTCDate() + 7);
      targetDate.setUTCHours(17, 0, 0, 0);
      dueLabel = 'Next week';
    } else if (weekdayMatch) {
      const desired = WEEKDAY_MAP[weekdayMatch[1]];
      if (desired !== undefined) {
        targetDate = new Date(refDate);
        const cur = targetDate.getUTCDay();
        let diff = (desired - cur + 7) % 7;
        if (diff === 0) diff = 7;
        targetDate.setUTCDate(targetDate.getUTCDate() + diff);
        targetDate.setUTCHours(17, 0, 0, 0);
        dueLabel = weekdayMatch[0].trim();
      }
    } else if (monthMatch) {
      const monthIdx = MONTH_MAP[monthMatch[1]];
      const dayNum = Number(monthMatch[2]);
      if (monthIdx !== undefined && dayNum >= 1 && dayNum <= 31) {
        targetDate = new Date(Date.UTC(refDate.getUTCFullYear(), monthIdx, dayNum, 17, 0, 0));
        if (targetDate.getTime() < refDate.getTime() - 24 * 3600 * 1000) {
          targetDate.setUTCFullYear(targetDate.getUTCFullYear() + 1);
        }
        dueLabel = `${monthMatch[1]} ${dayNum}`;
      }
    }

    const assigneeMatch = line.match(/@([a-zA-Z0-9._-]{2,40})/);
    const priority: 'high' | 'normal' = /\b(urgent|asap|p0|critical|high priority|must)\b/.test(lower)
      ? 'high'
      : 'normal';

    return {
      title: line.slice(0, 180),
      dueIso: targetDate ? targetDate.toISOString() : null,
      dueLabel,
      priority,
      assigneeHint: assigneeMatch ? assigneeMatch[1] : null,
      notes: `Extracted automatically from note (${dueLabel})`,
    };
  });
}

function getIdTokenFromReq(req: express.Request): string | null {
  const rawX = req.headers['x-firebase-id-token'];
  if (typeof rawX === 'string' && rawX.trim().length >= 40) return rawX.trim();
  const auth = req.headers.authorization;
  if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
    const val = auth.slice(7).trim();
    if (val.length >= 40) return val;
  }
  return null;
}

export function registerWorkspaceSuiteRoutes(
  app: express.Application,
  deps: {
    resolveUserEntitlement: (email?: string) => EffectiveUserEntitlement;
  }
) {
  // 1. Live Entitlement & Tenant Capability Check
  app.get('/api/workspace/entitlement', async (req, res) => {
    const idToken = getIdTokenFromReq(req);
    const user = await resolveFirebaseIdentity(idToken);
    const resolved = resolveTierFromRequest(user, req, deps.resolveUserEntitlement);
    const capabilities = buildCapabilitiesForTier(resolved.tier, resolved.orgRole);

    return res.json({
      user: {
        authenticated: user.authenticated,
        isAnonymous: user.isAnonymous,
        uid: user.authenticated ? user.uid : null,
        email: user.authenticated ? user.email : null,
        isOwner: user.authenticated && user.email === ADMIN_OWNER_EMAIL,
      },
      orgId: resolved.orgId,
      orgRole: resolved.orgRole || null,
      capabilities,
      metadataCacheTtlSec: Math.round(METADATA_CACHE_TTL_MS / 1000),
    });
  });

  // 2. SSRF-Safe Outbound Google Chat Webhook Relay (Free: 1 webhook; Pro/Team/Enterprise: multi-webhook)
  app.post('/api/workspace/chat/webhook', async (req, res) => {
    const idToken = getIdTokenFromReq(req);
    const user = await resolveFirebaseIdentity(idToken);
    const resolved = resolveTierFromRequest(user, req, deps.resolveUserEntitlement);
    const capabilities = buildCapabilitiesForTier(resolved.tier, resolved.orgRole);

    if (capabilities.maxChatWebhooks === 0) {
      return res.status(403).json({
        error:
          resolved.tier === 'guest'
            ? 'Sign in with a standard Google or Email account to send Google Chat webhook alerts.'
            : 'Your current role does not permit sending Google Chat webhooks.',
      });
    }

    const webhookUrl = typeof req.body?.webhookUrl === 'string' ? req.body.webhookUrl : '';
    const messageText =
      typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 3500) : '';
    const configuredWebhookCount = Number(req.body?.configuredWebhookCount ?? 1);

    if (capabilities.maxChatWebhooks > 0 && configuredWebhookCount > capabilities.maxChatWebhooks) {
      return res.status(403).json({
        error: `Free accounts are limited to ${capabilities.maxChatWebhooks} Google Chat webhook. Upgrade to Pro for multi-webhook automation.`,
      });
    }

    if (!messageText) {
      return res.status(400).json({ error: 'Message text cannot be empty.' });
    }

    const validation = validateGoogleChatWebhookUrl(webhookUrl);
    if (!validation.valid || !validation.cleanUrl) {
      return res.status(400).json({ error: validation.reason || 'Invalid Google Chat webhook URL.' });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const chatRes = await fetch(validation.cleanUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json; charset=UTF-8' },
        body: JSON.stringify({ text: messageText }),
        redirect: 'error',
        signal: controller.signal,
      });

      const bodyText = await chatRes.text().catch(() => '');
      if (!chatRes.ok) {
        return res.status(chatRes.status).json({
          error: `Google Chat webhook rejected message (${chatRes.status}). Check your webhook URL and space permissions.`,
          detail: bodyText.slice(0, 240),
        });
      }
      return res.json({
        delivered: true,
        status: chatRes.status,
        deliveredAt: new Date().toISOString(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to deliver webhook.';
      return res.status(502).json({ error: `Webhook delivery error: ${msg}` });
    } finally {
      clearTimeout(timer);
    }
  });

  // 3. Smart Due-Date & Task Extractor (Pro / Team / Enterprise)
  app.post('/api/workspace/extract-tasks', async (req, res) => {
    const idToken = getIdTokenFromReq(req);
    const user = await resolveFirebaseIdentity(idToken);
    const resolved = resolveTierFromRequest(user, req, deps.resolveUserEntitlement);
    const capabilities = buildCapabilitiesForTier(resolved.tier, resolved.orgRole);

    if (!capabilities.smartTaskExtraction) {
      return res.status(403).json({
        error: 'Smart note-to-task and due-date extraction requires Pro or Team/Enterprise tier.',
      });
    }

    const text = typeof req.body?.text === 'string' ? req.body.text.slice(0, 8000) : '';
    if (!text.trim()) {
      return res.status(400).json({ error: 'Provide note text or meeting summary to extract tasks.' });
    }

    const tasks = extractSmartTasksFromNoteText(text);
    return res.json({
      extractedCount: tasks.length,
      tasks,
    });
  });

  // 4. Short-Lived 5-Minute Metadata Cache (non-secret metadata only; never OAuth tokens)
  app.get('/api/workspace/metadata-cache', async (req, res) => {
    const idToken = getIdTokenFromReq(req);
    const user = await resolveFirebaseIdentity(idToken);
    if (!user.authenticated) {
      return res.json({ hit: false, data: null });
    }
    const provider = String(req.query.provider || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 32);
    const tenantScope = String(req.query.scope || 'personal').replace(/[^a-z0-9_-]/gi, '').slice(0, 128);
    if (!provider) return res.status(400).json({ error: 'Provider is required.' });

    const key = `${user.uid}:${tenantScope}:${provider}`;
    const entry = metadataCache.get(key);
    const now = Date.now();
    if (!entry || entry.expiresAt <= now) {
      if (entry) metadataCache.delete(key);
      return res.json({ hit: false, data: null });
    }
    return res.json({
      hit: true,
      cachedAt: new Date(entry.cachedAt).toISOString(),
      expiresAt: new Date(entry.expiresAt).toISOString(),
      data: entry.data,
    });
  });

  app.post('/api/workspace/metadata-cache', async (req, res) => {
    const idToken = getIdTokenFromReq(req);
    const user = await resolveFirebaseIdentity(idToken);
    if (!user.authenticated) {
      return res.json({ stored: false, reason: 'guest-bypass' });
    }
    const provider = String(req.body?.provider || '').replace(/[^a-z0-9_-]/gi, '').slice(0, 32);
    const tenantScope = String(req.body?.scope || 'personal').replace(/[^a-z0-9_-]/gi, '').slice(0, 128);
    const data = req.body?.data;
    if (!provider || data === undefined) {
      return res.status(400).json({ error: 'Provider and metadata are required.' });
    }

    const now = Date.now();
    if (metadataCache.size > 300) {
      for (const [k, v] of metadataCache.entries()) {
        if (v.expiresAt <= now) metadataCache.delete(k);
      }
    }
    const key = `${user.uid}:${tenantScope}:${provider}`;
    metadataCache.set(key, {
      data,
      cachedAt: now,
      expiresAt: now + METADATA_CACHE_TTL_MS,
    });
    return res.json({
      stored: true,
      expiresAt: new Date(now + METADATA_CACHE_TTL_MS).toISOString(),
    });
  });
}
