import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

export const ADMIN_OWNER_EMAIL = 'sarafudaykumar@gmail.com';

interface CachedVerification {
  email: string;
  verified: boolean;
  expiresAt: number;
}

const TOKEN_CACHE_TTL_MS = 2 * 60 * 1000;
const verificationCache = new Map<string, CachedVerification>();
let cachedFirebaseApiKey: string | null | undefined;

function getFirebaseWebApiKey(): string | null {
  if (cachedFirebaseApiKey !== undefined) {
    return cachedFirebaseApiKey;
  }
  try {
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as { apiKey?: string };
      if (typeof parsed.apiKey === 'string' && parsed.apiKey.trim()) {
        cachedFirebaseApiKey = parsed.apiKey.trim();
        return cachedFirebaseApiKey;
      }
    }
  } catch {
    // Fallback below
  }
  const envKey = (process.env.VITE_FIREBASE_API_KEY || process.env.FIREBASE_API_KEY || '').trim();
  cachedFirebaseApiKey = envKey || null;
  return cachedFirebaseApiKey;
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function pruneCache(now: number): void {
  if (verificationCache.size <= 100) return;
  for (const [k, v] of verificationCache.entries()) {
    if (v.expiresAt <= now) {
      verificationCache.delete(k);
    }
  }
}

async function verifyFirebaseIdTokenOwner(idToken: string): Promise<{ ok: boolean; email?: string }> {
  const now = Date.now();
  const key = hashToken(idToken);
  const cached = verificationCache.get(key);
  if (cached && cached.expiresAt > now) {
    return { ok: cached.verified, email: cached.email };
  }

  const apiKey = getFirebaseWebApiKey();
  if (!apiKey) {
    return { ok: false };
  }

  try {
    const response = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!response.ok) {
      return { ok: false };
    }

    const data = (await response.json()) as {
      users?: Array<{
        email?: string;
        emailVerified?: boolean;
        disabled?: boolean;
        providerUserInfo?: Array<{ providerId?: string }>;
      }>;
    };

    const account = data.users?.[0];
    if (!account || account.disabled) {
      return { ok: false };
    }

    const email = (account.email || '').trim().toLowerCase();
    const isOwner = email === ADMIN_OWNER_EMAIL;
    const hasRealProvider =
      Array.isArray(account.providerUserInfo) && account.providerUserInfo.length > 0;
    const verified = isOwner && hasRealProvider && Boolean(account.emailVerified);

    pruneCache(now);
    verificationCache.set(key, {
      email,
      verified,
      expiresAt: now + TOKEN_CACHE_TTL_MS,
    });

    return { ok: verified, email };
  } catch {
    return { ok: false };
  }
}

export async function requireOwnerFirebaseAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): Promise<void> {
  const rawHeader = req.headers['x-firebase-id-token'];
  const idToken =
    typeof rawHeader === 'string'
      ? rawHeader.trim()
      : Array.isArray(rawHeader)
        ? (rawHeader[0] || '').trim()
        : '';

  if (!idToken || idToken.length < 40) {
    res.status(403).json({
      error: 'Access restricted to the verified application owner.',
    });
    return;
  }

  const result = await verifyFirebaseIdTokenOwner(idToken);
  if (!result.ok) {
    res.status(403).json({
      error: 'Access restricted to the verified application owner.',
    });
    return;
  }

  next();
}
