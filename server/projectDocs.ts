import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import JSZip from 'jszip';
import { requireOwnerFirebaseAuth } from './ownerAuth.ts';
import type { EffectiveUserEntitlement, PlatformConfig } from '../src/types/platform';

export interface ProjectDocFileEntry {
  id: string;
  name: string;
  title: string;
  relativePath: string;
  sectionId: string;
  sizeBytes: number;
  lineCount: number;
}

export interface ProjectDocSection {
  id: string;
  folder: string;
  title: string;
  files: ProjectDocFileEntry[];
}

export interface ProjectDocsAccessInfo {
  allowed: boolean;
  isAdmin: boolean;
  tier: string;
  email: string;
  downloadsUsed: number;
  maxDownloads: number | null; // null = unlimited (Admin)
  remainingDownloads: number | null; // null = unlimited (Admin)
  reason?: string;
  code?: 'PAID_PLAN_REQUIRED' | 'DOWNLOAD_LIMIT_REACHED' | 'FEATURE_DISABLED' | 'ACCOUNT_SUSPENDED';
}

interface DocsQuotaRecord {
  key: string;
  email: string;
  uid: string;
  downloadsUsed: number;
  lastDownloadedAt: string;
}

interface ProjectDocsOptions {
  resolveUserEntitlement: (email?: string) => EffectiveUserEntitlement;
  getPlatformConfig: () => PlatformConfig;
  isPortalBearerValid?: (req: express.Request) => boolean;
  isMonitorBearerValid?: (req: express.Request) => boolean;
}

const ADMIN_OWNER_EMAIL = 'sarafudaykumar@gmail.com';
const MAX_PAID_USER_DOWNLOADS = 2;
const IDENTITY_CACHE_TTL_MS = 2 * 60 * 1000;

interface VerifiedIdentity {
  authenticated: boolean;
  isAnonymous: boolean;
  uid: string;
  email: string;
}

const identityCache = new Map<string, { user: VerifiedIdentity; expiresAt: number }>();
let cachedApiKey: string | null | undefined;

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
const QUOTA_FILE_PATH = path.resolve(DATA_DIR, 'project-docs-downloads.json');

function loadQuotaStore(): Record<string, DocsQuotaRecord> {
  try {
    if (fs.existsSync(QUOTA_FILE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(QUOTA_FILE_PATH, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        return parsed as Record<string, DocsQuotaRecord>;
      }
    }
  } catch {
    // Fallback to empty quota store
  }
  return {};
}

function saveQuotaStore(store: Record<string, DocsQuotaRecord>): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(QUOTA_FILE_PATH, JSON.stringify(store, null, 2), 'utf8');
  } catch (err) {
    console.warn('Unable to persist project-docs download quota:', err);
  }
}

const quotaStore: Record<string, DocsQuotaRecord> = loadQuotaStore();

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

async function verifyFirebaseIdToken(idToken: string | null): Promise<VerifiedIdentity> {
  const guest: VerifiedIdentity = { authenticated: false, isAnonymous: true, uid: '', email: '' };
  if (!idToken || idToken.length < 40) return guest;

  const now = Date.now();
  const hash = crypto.createHash('sha256').update(idToken).digest('hex');
  const cached = identityCache.get(hash);
  if (cached && cached.expiresAt > now) {
    return cached.user;
  }

  const apiKey = getFirebaseApiKey();
  if (!apiKey) return guest;

  try {
    const res = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!res.ok) return guest;
    const data = (await res.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        emailVerified?: boolean;
        disabled?: boolean;
        providerUserInfo?: Array<{ providerId?: string }>;
      }>;
    };
    const account = data.users?.[0];
    if (!account || account.disabled || !account.localId) return guest;

    const providers = Array.isArray(account.providerUserInfo) ? account.providerUserInfo : [];
    const isAnonymous = providers.length === 0 && !account.email;
    const emailVerified = Boolean(account.emailVerified) || providers.some((p) => p.providerId === 'google.com');
    const verified: VerifiedIdentity = {
      authenticated: !isAnonymous && emailVerified,
      isAnonymous,
      uid: account.localId,
      email: (account.email || '').trim().toLowerCase(),
    };

    if (identityCache.size > 200) {
      for (const [k, v] of identityCache.entries()) {
        if (v.expiresAt <= now) identityCache.delete(k);
      }
    }
    identityCache.set(hash, { user: verified, expiresAt: now + IDENTITY_CACHE_TTL_MS });
    return verified;
  } catch {
    return guest;
  }
}

const REFERENCE_ARTIFACTS: { sourceRel: string; targetRel: string; title: string }[] = [
  {
    sourceRel: 'docs/ARCHITECTURE.md',
    targetRel: '06-Reference-Artifacts/ARCHITECTURE.md',
    title: 'High-Level System Architecture & API Reference',
  },
  {
    sourceRel: 'docs/QA_UAT_TESTING_REPORT.md',
    targetRel: '06-Reference-Artifacts/QA_UAT_TESTING_REPORT.md',
    title: 'Live QA & UAT Execution Report (22/22 E2E + 52/52 Master QA Verified)',
  },
  {
    sourceRel: 'docs/GITHUB_DEPLOY.md',
    targetRel: '06-Reference-Artifacts/GITHUB_DEPLOY.md',
    title: 'GitHub Deployment Guide',
  },
  {
    sourceRel: 'security_spec.md',
    targetRel: '06-Reference-Artifacts/security_spec.md',
    title: 'Firestore Security Specification & Dirty Dozen',
  },
  {
    sourceRel: 'firebase-blueprint.json',
    targetRel: '06-Reference-Artifacts/firebase-blueprint.json',
    title: 'Firestore Multi-Tenant Data Blueprint JSON',
  },
  {
    sourceRel: 'firestore.rules',
    targetRel: '06-Reference-Artifacts/firestore.rules',
    title: 'Production Firestore Security Rules',
  },
  {
    sourceRel: 'render.yaml',
    targetRel: '06-Reference-Artifacts/render.yaml',
    title: 'Render Production Deployment Manifest',
  },
  {
    sourceRel: '.env.example',
    targetRel: '06-Reference-Artifacts/.env.example',
    title: 'Environment Variables Template',
  },
];

const SECTION_META: Record<string, { title: string; order: number }> = {
  root: { title: '00 — Master Project Index', order: 0 },
  '01-Business-Analysis-and-Initiation': {
    title: '01 — Business Analysis & Initiation',
    order: 1,
  },
  '02-Requirements-Gathering-and-Specification': {
    title: '02 — Requirements Gathering & SRS/RTM',
    order: 2,
  },
  '03-Product-System-and-Technical-Design': {
    title: '03 — Product, System & Technical Design (PDD / SDD / TDD)',
    order: 3,
  },
  '04-Testing-and-Quality-Assurance': {
    title: '04 — Testing & Quality Assurance (All Test Types)',
    order: 4,
  },
  '05-Deployment-Release-and-Operations': {
    title: '05 — Deployment, CI/CD & Operations Runbooks',
    order: 5,
  },
  '06-Reference-Artifacts': {
    title: '06 — Engineering Reference & Config Artifacts',
    order: 6,
  },
};

function extractHeadingOrLabel(content: string, fallbackName: string): string {
  const headingMatch = content.match(/^#\s+(.+)$/m);
  if (headingMatch && headingMatch[1]) {
    return headingMatch[1].trim();
  }
  return fallbackName.replace(/^\d+_/, '').replace(/\.(md|json|yaml|rules|example)$/i, '').replace(/_/g, ' ');
}

function getDocsRootDir(): string {
  return path.resolve(process.cwd(), 'project-documentation');
}

function buildAllDocEntries(): {
  sections: ProjectDocSection[];
  pathMap: Map<string, { absolutePath: string; entry: ProjectDocFileEntry }>;
} {
  const rootDir = getDocsRootDir();
  const pathMap = new Map<string, { absolutePath: string; entry: ProjectDocFileEntry }>();
  const sectionBuckets = new Map<string, ProjectDocFileEntry[]>();

  const pushEntry = (sectionId: string, absolutePath: string, relativePath: string, explicitTitle?: string) => {
    if (!fs.existsSync(absolutePath)) return;
    const stat = fs.statSync(absolutePath);
    if (!stat.isFile()) return;
    const raw = fs.readFileSync(absolutePath, 'utf8');
    const name = path.posix.basename(relativePath);
    const title = explicitTitle || extractHeadingOrLabel(raw, name);
    const entry: ProjectDocFileEntry = {
      id: relativePath,
      name,
      title,
      relativePath,
      sectionId,
      sizeBytes: stat.size,
      lineCount: raw.split(/\r?\n/).length,
    };
    pathMap.set(relativePath, { absolutePath, entry });
    const list = sectionBuckets.get(sectionId) || [];
    list.push(entry);
    sectionBuckets.set(sectionId, list);
  };

  if (fs.existsSync(rootDir)) {
    const topItems = fs.readdirSync(rootDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const item of topItems) {
      if (item.isFile()) {
        pushEntry('root', path.join(rootDir, item.name), item.name);
      } else if (item.isDirectory()) {
        const subDir = path.join(rootDir, item.name);
        const subFiles = fs
          .readdirSync(subDir, { withFileTypes: true })
          .filter((f) => f.isFile())
          .sort((a, b) => a.name.localeCompare(b.name));
        for (const f of subFiles) {
          pushEntry(item.name, path.join(subDir, f.name), `${item.name}/${f.name}`);
        }
      }
    }
  }

  for (const ref of REFERENCE_ARTIFACTS) {
    const abs = path.resolve(process.cwd(), ref.sourceRel);
    pushEntry('06-Reference-Artifacts', abs, ref.targetRel, ref.title);
  }

  const sections: ProjectDocSection[] = Array.from(sectionBuckets.entries())
    .map(([id, files]) => {
      const meta = SECTION_META[id] || { title: id, order: 99 };
      return {
        id,
        folder: id === 'root' ? '/' : id,
        title: meta.title,
        files,
      };
    })
    .sort((a, b) => (SECTION_META[a.id]?.order ?? 99) - (SECTION_META[b.id]?.order ?? 99));

  return { sections, pathMap };
}

export function registerProjectDocsRoutes(app: express.Express, options: ProjectDocsOptions): void {
  const { resolveUserEntitlement, getPlatformConfig, isPortalBearerValid, isMonitorBearerValid } = options;

  async function resolveDocsAccess(req: express.Request): Promise<{
    access: ProjectDocsAccessInfo;
    quotaKey: string;
    uid: string;
  }> {
    const rawHeader = req.headers['x-firebase-id-token'];
    const idToken =
      typeof rawHeader === 'string'
        ? rawHeader.trim()
        : Array.isArray(rawHeader)
          ? (rawHeader[0] || '').trim()
          : null;

    const verified = await verifyFirebaseIdToken(idToken);
    const hasAdminBearer = Boolean(
      isPortalBearerValid?.(req) || isMonitorBearerValid?.(req)
    );
    const isAdmin =
      hasAdminBearer || (verified.authenticated && verified.email === ADMIN_OWNER_EMAIL);

    if (isAdmin) {
      const adminKey = `email:${ADMIN_OWNER_EMAIL}`;
      const existing = quotaStore[adminKey];
      return {
        quotaKey: adminKey,
        uid: verified.uid || 'owner',
        access: {
          allowed: true,
          isAdmin: true,
          tier: 'enterprise',
          email: verified.email || ADMIN_OWNER_EMAIL,
          downloadsUsed: existing?.downloadsUsed || 0,
          maxDownloads: null,
          remainingDownloads: null,
        },
      };
    }

    if (!verified.authenticated || verified.isAnonymous || !verified.email) {
      return {
        quotaKey: '',
        uid: '',
        access: {
          allowed: false,
          isAdmin: false,
          tier: 'guest',
          email: '',
          downloadsUsed: 0,
          maxDownloads: MAX_PAID_USER_DOWNLOADS,
          remainingDownloads: 0,
          code: 'PAID_PLAN_REQUIRED',
          reason:
            'End-to-End Project Documentation & ZIP downloads are available exclusively on Paid/Premium plans (Pro or Enterprise). Please sign in with a Paid account.',
        },
      };
    }

    const entitlement = resolveUserEntitlement(verified.email);
    const config = getPlatformConfig();
    const feature = config.features['project-docs'];
    const quotaKey = verified.email ? `email:${verified.email}` : `uid:${verified.uid}`;
    const existing = quotaStore[quotaKey];
    const downloadsUsed = existing?.downloadsUsed || 0;
    const remainingDownloads = Math.max(0, MAX_PAID_USER_DOWNLOADS - downloadsUsed);

    if (entitlement.status === 'suspended') {
      return {
        quotaKey,
        uid: verified.uid,
        access: {
          allowed: false,
          isAdmin: false,
          tier: entitlement.tier,
          email: verified.email,
          downloadsUsed,
          maxDownloads: MAX_PAID_USER_DOWNLOADS,
          remainingDownloads,
          code: 'ACCOUNT_SUSPENDED',
          reason: 'Your workspace access is currently suspended by an administrator.',
        },
      };
    }

    const isPaidTier = entitlement.tier === 'pro' || entitlement.tier === 'enterprise';
    const freeEnabled = Boolean(feature?.enabledFree);
    const paidEnabled = feature ? Boolean(feature.enabledPaid) : true;

    if (!isPaidTier && !freeEnabled) {
      return {
        quotaKey,
        uid: verified.uid,
        access: {
          allowed: false,
          isAdmin: false,
          tier: entitlement.tier,
          email: verified.email,
          downloadsUsed,
          maxDownloads: MAX_PAID_USER_DOWNLOADS,
          remainingDownloads,
          code: 'PAID_PLAN_REQUIRED',
          reason:
            'End-to-End Project Documentation & ZIP downloads are exclusive to Paid / Premium versions (Pro & Enterprise). Upgrade your plan to unlock up to 2 downloads.',
        },
      };
    }

    if (isPaidTier && !paidEnabled) {
      return {
        quotaKey,
        uid: verified.uid,
        access: {
          allowed: false,
          isAdmin: false,
          tier: entitlement.tier,
          email: verified.email,
          downloadsUsed,
          maxDownloads: MAX_PAID_USER_DOWNLOADS,
          remainingDownloads,
          code: 'FEATURE_DISABLED',
          reason: 'End-to-End Project Documentation is temporarily paused by the administrator.',
        },
      };
    }

    return {
      quotaKey,
      uid: verified.uid,
      access: {
        allowed: true,
        isAdmin: false,
        tier: entitlement.tier,
        email: verified.email,
        downloadsUsed,
        maxDownloads: MAX_PAID_USER_DOWNLOADS,
        remainingDownloads,
      },
    };
  }

  function recordUserDownload(
    quotaKey: string,
    email: string,
    uid: string
  ): { downloadsUsed: number; remainingDownloads: number } {
    const current = quotaStore[quotaKey]?.downloadsUsed || 0;
    const nextCount = current + 1;
    quotaStore[quotaKey] = {
      key: quotaKey,
      email,
      uid,
      downloadsUsed: nextCount,
      lastDownloadedAt: new Date().toISOString(),
    };
    saveQuotaStore(quotaStore);
    return {
      downloadsUsed: nextCount,
      remainingDownloads: Math.max(0, MAX_PAID_USER_DOWNLOADS - nextCount),
    };
  }

  app.get('/api/docs/manifest', async (req, res) => {
    try {
      const { access } = await resolveDocsAccess(req);
      if (!access.allowed) {
        return res.status(403).json({
          error: access.reason || 'Paid plan required to access project documentation.',
          code: access.code || 'PAID_PLAN_REQUIRED',
          access,
        });
      }

      const { sections, pathMap } = buildAllDocEntries();
      const totalBytes = Array.from(pathMap.values()).reduce((sum, item) => sum + item.entry.sizeBytes, 0);
      res.json({
        projectName: 'PathFinder Studio',
        bundleFolderName: 'PathFinder-Studio-Project-Documentation',
        bundleZipName: 'PathFinder-Studio-Project-Documentation.zip',
        totalFiles: pathMap.size,
        totalBytes,
        access,
        sections,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load documentation manifest.',
      });
    }
  });

  app.get('/api/docs/file', async (req, res) => {
    const { access, quotaKey, uid } = await resolveDocsAccess(req);
    if (!access.allowed) {
      return res.status(403).json({
        error: access.reason || 'Paid plan required to view project documentation.',
        code: access.code || 'PAID_PLAN_REQUIRED',
        access,
      });
    }

    const reqPath = typeof req.query.path === 'string' ? req.query.path.trim() : '';
    const asDownload = req.query.download === '1' || req.query.download === 'true';
    if (!reqPath || reqPath.includes('..') || path.isAbsolute(reqPath)) {
      return res.status(400).json({ error: 'Invalid documentation path requested.' });
    }

    const { pathMap } = buildAllDocEntries();
    const matched = pathMap.get(reqPath);
    if (!matched) {
      return res.status(404).json({ error: 'Document not found.' });
    }

    if (asDownload) {
      if (!access.isAdmin && access.downloadsUsed >= MAX_PAID_USER_DOWNLOADS) {
        return res.status(403).json({
          error: `Download limit reached (${MAX_PAID_USER_DOWNLOADS} of ${MAX_PAID_USER_DOWNLOADS} downloads used). Admin accounts have unlimited downloads.`,
          code: 'DOWNLOAD_LIMIT_REACHED',
          access,
        });
      }

      const updated = recordUserDownload(quotaKey, access.email, uid);
      res.setHeader('X-Docs-Downloads-Used', String(updated.downloadsUsed));
      res.setHeader(
        'X-Docs-Downloads-Remaining',
        access.isAdmin ? 'unlimited' : String(updated.remainingDownloads)
      );
      const content = fs.readFileSync(matched.absolutePath, 'utf8');
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${matched.entry.name}"`);
      return res.send(content);
    }

    const content = fs.readFileSync(matched.absolutePath, 'utf8');
    res.json({
      ...matched.entry,
      access,
      content,
    });
  });

  app.get('/api/docs/download-project-bundle', async (req, res) => {
    try {
      const { access, quotaKey, uid } = await resolveDocsAccess(req);
      if (!access.allowed) {
        return res.status(403).json({
          error: access.reason || 'Paid plan required to download project documentation.',
          code: access.code || 'PAID_PLAN_REQUIRED',
          access,
        });
      }

      if (!access.isAdmin && access.downloadsUsed >= MAX_PAID_USER_DOWNLOADS) {
        return res.status(403).json({
          error: `Download limit reached (${MAX_PAID_USER_DOWNLOADS} of ${MAX_PAID_USER_DOWNLOADS} downloads used for this account). Contact Admin for additional access.`,
          code: 'DOWNLOAD_LIMIT_REACHED',
          access,
        });
      }

      const { pathMap } = buildAllDocEntries();
      if (pathMap.size === 0) {
        return res.status(404).json({ error: 'No project documentation files found to bundle.' });
      }

      const zip = new JSZip();
      const rootFolder = zip.folder('PathFinder-Studio-Project-Documentation');
      if (!rootFolder) {
        return res.status(500).json({ error: 'Failed to initialize ZIP bundle folder.' });
      }

      for (const [relativePath, { absolutePath }] of pathMap.entries()) {
        const content = fs.readFileSync(absolutePath, 'utf8');
        rootFolder.file(relativePath, content);
      }

      const buffer = await zip.generateAsync({
        type: 'nodebuffer',
        compression: 'DEFLATE',
        compressionOptions: { level: 6 },
      });

      const updated = recordUserDownload(quotaKey, access.email, uid);
      res.setHeader('X-Docs-Downloads-Used', String(updated.downloadsUsed));
      res.setHeader(
        'X-Docs-Downloads-Remaining',
        access.isAdmin ? 'unlimited' : String(updated.remainingDownloads)
      );
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="PathFinder-Studio-Project-Documentation.zip"'
      );
      res.setHeader('Content-Length', String(buffer.length));
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to generate ZIP archive.',
      });
    }
  });

  // Owner-only endpoint to inspect or reset a user's download counter
  app.post('/api/docs/admin/reset-quota', requireOwnerFirebaseAuth, (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (!email) {
      return res.status(400).json({ error: 'Target user email is required.' });
    }
    const key = `email:${email}`;
    delete quotaStore[key];
    saveQuotaStore(quotaStore);
    return res.json({ ok: true, resetEmail: email });
  });
}
