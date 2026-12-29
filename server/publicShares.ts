import type { Express, Request, Response } from 'express';
import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';

export type PublicShareKind = 'portfolio' | 'resume';

export interface PublicShareCaseStudy {
  title: string;
  role: string;
  impact: string;
  summary: string;
  stack: string[];
  liveUrl?: string;
  repoUrl?: string;
}

export interface PublicShareSection {
  heading: string;
  bullets: string[];
}

export interface PublicShareData {
  slug: string;
  kind: PublicShareKind;
  title: string;
  subtitle: string;
  location: string;
  summary: string;
  skills: string[];
  contactEmail?: string;
  githubUrl?: string;
  linkedinUrl?: string;
  websiteUrl?: string;
  caseStudies: PublicShareCaseStudy[];
  sections: PublicShareSection[];
  views: number;
  lastViewedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface StoredPublicShareRecord extends PublicShareData {
  manageTokenHash: string;
}

interface ShareStoreFile {
  version: 1;
  records: Record<string, StoredPublicShareRecord>;
}

const SLUG_RE = /^[a-z0-9][a-z0-9-]{2,47}$/;
const RESERVED_SLUGS = new Set([
  'admin',
  'admin-app',
  'admin-portal',
  'api',
  'auth',
  'login',
  'signin',
  'signup',
  'register',
  'reset',
  'jobs',
  'profile',
  'ats',
  'interview',
  'portfolio',
  'settings',
]);
const MAX_STORED_SHARES = 1000;
const VIEW_COOLDOWN_MS = 15_000;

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
      // try next candidate
    }
  }
  return path.join(os.tmpdir(), 'pathfinder-studio-data');
}

const DATA_DIR = resolveWritableDataDir();
const SHARES_FILE_PATH = path.resolve(DATA_DIR, 'public-shares.json');

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

function safeTokenEquals(providedRaw: string, storedHashHex: string): boolean {
  if (!providedRaw || !storedHashHex || storedHashHex.length !== 64) return false;
  try {
    const providedHash = Buffer.from(hashToken(providedRaw), 'hex');
    const storedHash = Buffer.from(storedHashHex, 'hex');
    if (providedHash.length !== storedHash.length) return false;
    return crypto.timingSafeEqual(providedHash, storedHash);
  } catch {
    return false;
  }
}

function sanitizeText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function sanitizeExternalUrl(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 600) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function sanitizeEmail(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim().slice(0, 180);
  if (!trimmed) return undefined;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed) ? trimmed : undefined;
}

function sanitizeSlug(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function readStore(): ShareStoreFile {
  try {
    if (!SHARES_FILE_PATH.startsWith(DATA_DIR + path.sep)) {
      return { version: 1, records: {} };
    }
    if (!fs.existsSync(SHARES_FILE_PATH)) {
      return { version: 1, records: {} };
    }
    const parsed = JSON.parse(fs.readFileSync(SHARES_FILE_PATH, 'utf8'));
    if (parsed && typeof parsed === 'object' && parsed.records && typeof parsed.records === 'object') {
      return { version: 1, records: parsed.records };
    }
  } catch {
    // start fresh on corrupt JSON
  }
  return { version: 1, records: {} };
}

function writeStore(store: ShareStoreFile): void {
  if (!SHARES_FILE_PATH.startsWith(DATA_DIR + path.sep)) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpPath = path.resolve(DATA_DIR, `public-shares.${process.pid}.${Date.now()}.tmp`);
  if (!tmpPath.startsWith(DATA_DIR + path.sep)) return;
  fs.writeFileSync(tmpPath, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmpPath, SHARES_FILE_PATH);
}

function toPublicView(rec: StoredPublicShareRecord): PublicShareData {
  return {
    slug: rec.slug,
    kind: rec.kind,
    title: rec.title,
    subtitle: rec.subtitle,
    location: rec.location,
    summary: rec.summary,
    skills: rec.skills,
    contactEmail: rec.contactEmail,
    githubUrl: rec.githubUrl,
    linkedinUrl: rec.linkedinUrl,
    websiteUrl: rec.websiteUrl,
    caseStudies: rec.caseStudies,
    sections: rec.sections,
    views: rec.views,
    lastViewedAt: rec.lastViewedAt,
    createdAt: rec.createdAt,
    updatedAt: rec.updatedAt,
  };
}

export function normalizeSharePayloadInput(body: Record<string, unknown>): {
  error?: string;
  slug: string;
  data?: Omit<PublicShareData, 'slug' | 'views' | 'lastViewedAt' | 'createdAt' | 'updatedAt'>;
} {
  const slug = sanitizeSlug(body.slug);
  if (!SLUG_RE.test(slug)) {
    return {
      slug,
      error: 'Custom link slug must be 3–48 characters using lowercase letters, numbers, or hyphens.',
    };
  }
  if (RESERVED_SLUGS.has(slug)) {
    return { slug, error: 'That link slug is reserved. Please pick another.' };
  }

  const kind: PublicShareKind = body.kind === 'resume' ? 'resume' : 'portfolio';
  const title = sanitizeText(body.title, 140);
  if (!title) {
    return { slug, error: 'A display title is required to publish a share link.' };
  }

  const skills = Array.isArray(body.skills)
    ? body.skills
        .filter((s): s is string => typeof s === 'string')
        .map((s) => s.trim().slice(0, 48))
        .filter(Boolean)
        .slice(0, 40)
    : [];

  const caseStudies: PublicShareCaseStudy[] = Array.isArray(body.caseStudies)
    ? body.caseStudies
        .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
        .slice(0, 12)
        .map((cs) => ({
          title: sanitizeText(cs.title, 120),
          role: sanitizeText(cs.role, 80),
          impact: sanitizeText(cs.impact, 220),
          summary: sanitizeText(cs.summary, 900),
          stack: Array.isArray(cs.stack)
            ? cs.stack
                .filter((x): x is string => typeof x === 'string')
                .map((x) => x.trim().slice(0, 40))
                .filter(Boolean)
                .slice(0, 12)
            : [],
          liveUrl: sanitizeExternalUrl(cs.liveUrl),
          repoUrl: sanitizeExternalUrl(cs.repoUrl),
        }))
        .filter((cs) => cs.title.length > 0)
    : [];

  const sections: PublicShareSection[] = Array.isArray(body.sections)
    ? body.sections
        .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object')
        .slice(0, 14)
        .map((sec) => ({
          heading: sanitizeText(sec.heading, 120),
          bullets: Array.isArray(sec.bullets)
            ? sec.bullets
                .filter((b): b is string => typeof b === 'string')
                .map((b) => b.trim().slice(0, 420))
                .filter(Boolean)
                .slice(0, 20)
            : [],
        }))
        .filter((sec) => sec.heading.length > 0 || sec.bullets.length > 0)
    : [];

  return {
    slug,
    data: {
      kind,
      title,
      subtitle: sanitizeText(body.subtitle, 180),
      location: sanitizeText(body.location, 100),
      summary: sanitizeText(body.summary, 1800),
      skills,
      contactEmail: sanitizeEmail(body.contactEmail),
      githubUrl: sanitizeExternalUrl(body.githubUrl),
      linkedinUrl: sanitizeExternalUrl(body.linkedinUrl),
      websiteUrl: sanitizeExternalUrl(body.websiteUrl),
      caseStudies,
      sections,
    },
  };
}

export function registerPublicShareRoutes(app: Express): void {
  const viewCooldowns = new Map<string, number>();

  const pruneCooldowns = (now: number) => {
    if (viewCooldowns.size < 500) return;
    for (const [k, ts] of viewCooldowns.entries()) {
      if (now - ts > VIEW_COOLDOWN_MS * 4) viewCooldowns.delete(k);
    }
  };

  const resolveRequestOrigin = (req: Request): string => {
    const protoHeader = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
    const proto = protoHeader === 'https' ? 'https' : 'http';
    const hostHeader = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000')
      .split(',')[0]
      .trim();
    return `${proto}://${hostHeader}`;
  };

  app.post('/api/public-shares', (req: Request, res: Response) => {
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const parsed = normalizeSharePayloadInput(body);
    if (parsed.error || !parsed.data) {
      res.status(400).json({ error: parsed.error || 'Invalid share payload.' });
      return;
    }

    const store = readStore();
    const existing = store.records[parsed.slug];
    const nowIso = new Date().toISOString();

    if (existing) {
      const providedToken = String(req.headers['x-share-manage-token'] || '');
      if (!safeTokenEquals(providedToken, existing.manageTokenHash)) {
        res.status(403).json({
          error: 'That custom slug is already published. Choose a different slug or update from the original browser.',
        });
        return;
      }

      const updated: StoredPublicShareRecord = {
        ...existing,
        ...parsed.data,
        slug: parsed.slug,
        updatedAt: nowIso,
      };
      store.records[parsed.slug] = updated;
      writeStore(store);

      res.json({
        slug: updated.slug,
        shareUrl: `${resolveRequestOrigin(req)}/s/${updated.slug}`,
        views: updated.views,
        lastViewedAt: updated.lastViewedAt,
        updatedAt: updated.updatedAt,
        manageToken: providedToken,
      });
      return;
    }

    const keys = Object.keys(store.records);
    if (keys.length >= MAX_STORED_SHARES) {
      // Evict oldest unviewed/earliest created record safely to bound disk growth
      const oldest = keys.sort(
        (a, b) =>
          Date.parse(store.records[a].updatedAt || store.records[a].createdAt) -
          Date.parse(store.records[b].updatedAt || store.records[b].createdAt)
      )[0];
      if (oldest) delete store.records[oldest];
    }

    const manageToken = crypto.randomBytes(24).toString('base64url');
    const created: StoredPublicShareRecord = {
      ...parsed.data,
      slug: parsed.slug,
      views: 0,
      lastViewedAt: null,
      createdAt: nowIso,
      updatedAt: nowIso,
      manageTokenHash: hashToken(manageToken),
    };
    store.records[parsed.slug] = created;
    writeStore(store);

    res.status(201).json({
      slug: created.slug,
      shareUrl: `${resolveRequestOrigin(req)}/s/${created.slug}`,
      views: 0,
      lastViewedAt: null,
      updatedAt: created.updatedAt,
      manageToken,
    });
  });

  app.get('/api/public-shares/:slug/stats', (req: Request, res: Response) => {
    const slug = sanitizeSlug(req.params.slug);
    if (!SLUG_RE.test(slug)) {
      res.status(400).json({ error: 'Invalid share slug.' });
      return;
    }
    const store = readStore();
    const rec = store.records[slug];
    if (!rec) {
      res.status(404).json({ error: 'Share link not found.' });
      return;
    }
    res.json({
      slug: rec.slug,
      kind: rec.kind,
      title: rec.title,
      views: rec.views,
      lastViewedAt: rec.lastViewedAt,
      updatedAt: rec.updatedAt,
    });
  });

  app.get('/api/public-shares/:slug', (req: Request, res: Response) => {
    const slug = sanitizeSlug(req.params.slug);
    if (!SLUG_RE.test(slug)) {
      res.status(400).json({ error: 'Invalid share slug.' });
      return;
    }
    const store = readStore();
    const rec = store.records[slug];
    if (!rec) {
      res.status(404).json({ error: 'This shared page is unavailable or was unpublished.' });
      return;
    }

    const previewOnly = String(req.query.preview || '') === '1';
    if (!previewOnly) {
      const now = Date.now();
      pruneCooldowns(now);
      const clientIp = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
        .split(',')[0]
        .trim();
      const cooldownKey = `${slug}:${hashToken(clientIp).slice(0, 16)}`;
      const lastHit = viewCooldowns.get(cooldownKey) || 0;
      if (now - lastHit >= VIEW_COOLDOWN_MS) {
        viewCooldowns.set(cooldownKey, now);
        rec.views = (rec.views || 0) + 1;
        rec.lastViewedAt = new Date(now).toISOString();
        store.records[slug] = rec;
        writeStore(store);
      }
    }

    res.json(toPublicView(rec));
  });

  app.delete('/api/public-shares/:slug', (req: Request, res: Response) => {
    const slug = sanitizeSlug(req.params.slug);
    if (!SLUG_RE.test(slug)) {
      res.status(400).json({ error: 'Invalid share slug.' });
      return;
    }
    const store = readStore();
    const rec = store.records[slug];
    if (!rec) {
      res.status(404).json({ error: 'Share link not found.' });
      return;
    }
    const providedToken = String(req.headers['x-share-manage-token'] || '');
    if (!safeTokenEquals(providedToken, rec.manageTokenHash)) {
      res.status(403).json({ error: 'You are not authorized to unpublish this link.' });
      return;
    }
    delete store.records[slug];
    writeStore(store);
    res.json({ deleted: true, slug });
  });
}
