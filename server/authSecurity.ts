import express from 'express';
import { validateEmailAddress, validateFullName } from '../src/utils/authSecurity.ts';

interface RateBucket {
  count: number;
  resetAt: number;
}

interface FailureBucket {
  failures: number;
  lockoutLevel: number;
  lockedUntil: number;
}

const PRECHECK_WINDOW_MS = 15 * 60 * 1000;
const PRECHECK_MAX_REQUESTS = 25;
const MAX_CONSECUTIVE_FAILURES = 5;

const ipBuckets = new Map<string, RateBucket>();
const loginFailureBuckets = new Map<string, FailureBucket>();

function getClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || 'unknown';
}

function consumeRateLimit(map: Map<string, RateBucket>, key: string, max: number, windowMs: number): {
  allowed: boolean;
  retryAfterSec: number;
} {
  const now = Date.now();
  if (map.size > 1000) {
    for (const [k, b] of map.entries()) {
      if (b.resetAt <= now) map.delete(k);
    }
  }
  const existing = map.get(key);
  if (!existing || existing.resetAt <= now) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSec: 0 };
  }
  if (existing.count >= max) {
    return {
      allowed: false,
      retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }
  existing.count += 1;
  return { allowed: true, retryAfterSec: 0 };
}

export function registerAuthSecurityRoutes(app: express.Express): void {
  app.post('/api/auth/precheck', (req, res) => {
    const ip = getClientIp(req);
    const rate = consumeRateLimit(ipBuckets, ip, PRECHECK_MAX_REQUESTS, PRECHECK_WINDOW_MS);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      return res.status(429).json({
        error: `Too many authentication requests from this network. Please retry in ${rate.retryAfterSec}s.`,
      });
    }

    const action = req.body?.action;
    if (action !== 'signup' && action !== 'login' && action !== 'reset') {
      return res.status(400).json({ error: 'Invalid authentication action.' });
    }

    const rawEmail = typeof req.body?.email === 'string' ? req.body.email : '';
    const emailCheck = validateEmailAddress(rawEmail, {
      blockDisposable: action === 'signup' || action === 'reset',
    });
    if (!emailCheck.valid) {
      return res.status(400).json({
        error: emailCheck.error || 'Please enter a valid email address.',
      });
    }

    if (action === 'signup') {
      const rawName = typeof req.body?.name === 'string' ? req.body.name : '';
      const nameCheck = validateFullName(rawName);
      if (!nameCheck.valid) {
        return res.status(400).json({
          error: nameCheck.error || 'Please enter your full name.',
        });
      }
    }

    if (action === 'login') {
      const failKey = `${ip}:${emailCheck.normalized}`;
      const bucket = loginFailureBuckets.get(failKey);
      if (bucket && bucket.lockedUntil > Date.now()) {
        const retryAfterSec = Math.max(1, Math.ceil((bucket.lockedUntil - Date.now()) / 1000));
        res.setHeader('Retry-After', String(retryAfterSec));
        return res.status(429).json({
          error: `Too many failed sign-in attempts for this account. Please wait ${retryAfterSec}s or reset your password.`,
        });
      }
    }

    return res.json({
      allowed: true,
      normalizedEmail: emailCheck.normalized,
    });
  });

  app.post('/api/auth/login-failure', (req, res) => {
    const ip = getClientIp(req);
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email : '';
    const normalized = rawEmail.trim().toLowerCase().slice(0, 254);
    if (!normalized || !normalized.includes('@')) {
      return res.json({ recorded: false });
    }

    const failKey = `${ip}:${normalized}`;
    const now = Date.now();
    if (loginFailureBuckets.size > 1000) {
      for (const [k, b] of loginFailureBuckets.entries()) {
        if (b.lockedUntil <= now - PRECHECK_WINDOW_MS) {
          loginFailureBuckets.delete(k);
        }
      }
    }

    const prev = loginFailureBuckets.get(failKey) || {
      failures: 0,
      lockoutLevel: 0,
      lockedUntil: 0,
    };
    const nextFailures = prev.failures + 1;
    if (nextFailures >= MAX_CONSECUTIVE_FAILURES) {
      const nextLevel = Math.min(3, prev.lockoutLevel + 1);
      const durations = [60, 180, 300];
      const lockSec = durations[nextLevel - 1] || 300;
      loginFailureBuckets.set(failKey, {
        failures: 0,
        lockoutLevel: nextLevel,
        lockedUntil: now + lockSec * 1000,
      });
      return res.json({ recorded: true, lockedSeconds: lockSec });
    }

    loginFailureBuckets.set(failKey, {
      failures: nextFailures,
      lockoutLevel: prev.lockoutLevel,
      lockedUntil: prev.lockedUntil,
    });
    return res.json({ recorded: true, lockedSeconds: 0 });
  });
}
