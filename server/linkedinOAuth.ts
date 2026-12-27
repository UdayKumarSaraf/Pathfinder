import crypto from 'node:crypto';
import type { Express, Request, Response } from 'express';

const LINKEDIN_AUTH_URL = 'https://www.linkedin.com/oauth/v2/authorization';
const LINKEDIN_TOKEN_URL = 'https://www.linkedin.com/oauth/v2/accessToken';
const LINKEDIN_USERINFO_URL = 'https://api.linkedin.com/v2/userinfo';
const LINKEDIN_SCOPE = 'openid profile email';
const CALLBACK_PATH = '/auth/linkedin/callback';

const STATE_COOKIE_NAME = 'pf_li_oauth_nonce';
const SESSION_COOKIE_NAME = 'pf_li_oauth_session';
const STATE_TTL_MS = 10 * 60 * 1000;
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_PENDING_STATES = 1000;
const MAX_SESSIONS = 5000;

interface PendingStateEntry {
  nonceHash: string;
  expiresAt: number;
}

export interface LinkedInProfileSession {
  accessToken: string;
  sub: string;
  name: string;
  email: string;
  picture: string;
  connectedAt: string;
  expiresAt: number;
}

const globalStore = globalThis as typeof globalThis & {
  __pfLinkedInPendingStates?: Map<string, PendingStateEntry>;
  __pfLinkedInSessions?: Map<string, LinkedInProfileSession>;
};

const pendingStates = (globalStore.__pfLinkedInPendingStates ??= new Map());
const sessions = (globalStore.__pfLinkedInSessions ??= new Map());

function getAppUrl(): string {
  const raw = process.env['APP_URL'] || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

function getExpectedOrigin(): string {
  return new URL(getAppUrl()).origin;
}

function getRedirectUri(): string {
  return `${getAppUrl()}${CALLBACK_PATH}`;
}

function isAllowedRequestOrigin(originHeader: string | undefined): boolean {
  if (!originHeader) return false;
  try {
    return originHeader === getExpectedOrigin();
  } catch {
    return false;
  }
}

function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header) return out;
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      out[key] = decodeURIComponent(val);
    } catch {
      out[key] = val;
    }
  }
  return out;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function createOAuthState(): { state: string; nonce: string } {
  const now = Date.now();
  for (const [k, v] of pendingStates.entries()) {
    if (v.expiresAt <= now) pendingStates.delete(k);
  }
  while (pendingStates.size >= MAX_PENDING_STATES) {
    const oldest = pendingStates.keys().next().value;
    if (!oldest) break;
    pendingStates.delete(oldest);
  }
  const state = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(32).toString('hex');
  pendingStates.set(state, {
    nonceHash: sha256Hex(nonce),
    expiresAt: now + STATE_TTL_MS,
  });
  return { state, nonce };
}

function consumeOAuthState(incomingState: string | undefined, cookieNonce: string | undefined): boolean {
  if (!incomingState || !cookieNonce) return false;
  const entry = pendingStates.get(incomingState);
  if (!entry) return false;
  pendingStates.delete(incomingState);
  if (entry.expiresAt <= Date.now()) return false;

  const expectedBuf = Buffer.from(entry.nonceHash, 'utf8');
  const actualBuf = Buffer.from(sha256Hex(cookieNonce), 'utf8');
  return expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
}

function getSession(sessionId: string | undefined): LinkedInProfileSession | null {
  if (!sessionId) return null;
  const entry = sessions.get(sessionId);
  if (!entry) return null;
  if (entry.expiresAt <= Date.now()) {
    sessions.delete(sessionId);
    return null;
  }
  return entry;
}

function saveSession(sessionId: string, data: LinkedInProfileSession): void {
  const now = Date.now();
  for (const [k, v] of sessions.entries()) {
    if (v.expiresAt <= now) sessions.delete(k);
  }
  while (sessions.size >= MAX_SESSIONS) {
    const oldest = sessions.keys().next().value;
    if (!oldest) break;
    sessions.delete(oldest);
  }
  sessions.set(sessionId, data);
}

function renderOAuthCallbackHtml(success: boolean, errorMessage?: string): string {
  const payload = success
    ? { type: 'LINKEDIN_OAUTH_SUCCESS' }
    : { type: 'LINKEDIN_OAUTH_ERROR', error: errorMessage || 'LinkedIn authentication failed.' };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const statusText = success
    ? 'LinkedIn connected successfully. This window will close automatically.'
    : 'LinkedIn connection failed. You can close this window and try again.';

  return `<!doctype html>
<html lang="en">
  <head><meta charset="utf-8" /><title>LinkedIn Connection</title></head>
  <body style="font-family:sans-serif;padding:24px;color:#0f172a;">
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          window.close();
        } else {
          window.location.href = '/jobs';
        }
      })();
    </script>
    <p>${statusText}</p>
  </body>
</html>`;
}

export function registerLinkedInOAuthRoutes(app: Express): void {
  const isHttps = () => {
    try {
      return new URL(getAppUrl()).protocol === 'https:';
    } catch {
      return false;
    }
  };

  const sessionCookieOpts = () => ({
    httpOnly: true,
    secure: isHttps(),
    sameSite: (isHttps() ? 'none' : 'lax') as 'none' | 'lax',
    path: '/',
  });

  const stateCookieOpts = () => ({
    httpOnly: true,
    secure: isHttps(),
    sameSite: (isHttps() ? 'none' : 'lax') as 'none' | 'lax',
    path: CALLBACK_PATH,
  });

  // 1. Check LinkedIn configuration & current session status
  app.get('/api/oauth/linkedin/status', (req: Request, res: Response) => {
    const configured = Boolean(
      process.env['LINKEDIN_CLIENT_ID']?.trim() && process.env['LINKEDIN_CLIENT_SECRET']?.trim()
    );
    const cookies = parseCookies(req.headers.cookie);
    const session = getSession(cookies[SESSION_COOKIE_NAME]);

    return res.json({
      configured,
      connected: Boolean(session),
      redirectUri: getRedirectUri(),
      profile: session
        ? {
            sub: session.sub,
            name: session.name,
            email: session.email,
            picture: session.picture,
            connectedAt: session.connectedAt,
          }
        : null,
    });
  });

  // 2. Return LinkedIn authorization URL & bind CSRF state to HttpOnly cookie
  app.get('/api/oauth/linkedin/url', (_req: Request, res: Response) => {
    const clientId = process.env['LINKEDIN_CLIENT_ID']?.trim();
    const clientSecret = process.env['LINKEDIN_CLIENT_SECRET']?.trim();
    if (!clientId || !clientSecret) {
      return res.status(500).json({
        error:
          'LinkedIn OAuth is not configured yet. Add LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET in Settings > Secrets.',
      });
    }

    const { state, nonce } = createOAuthState();
    res.cookie(STATE_COOKIE_NAME, nonce, {
      ...stateCookieOpts(),
      maxAge: STATE_TTL_MS,
    });

    const params = new URLSearchParams({
      response_type: 'code',
      client_id: clientId,
      redirect_uri: getRedirectUri(),
      state,
      scope: LINKEDIN_SCOPE,
    });

    return res.json({ url: `${LINKEDIN_AUTH_URL}?${params.toString()}` });
  });

  // 3. Callback handler (registered with and without trailing slash)
  const handleCallback = async (req: Request, res: Response) => {
    const cookies = parseCookies(req.headers.cookie);
    const cookieNonce = cookies[STATE_COOKIE_NAME];
    res.clearCookie(STATE_COOKIE_NAME, stateCookieOpts());

    const oauthError = typeof req.query['error'] === 'string' ? req.query['error'] : '';
    const oauthErrorDesc =
      typeof req.query['error_description'] === 'string' ? req.query['error_description'] : '';
    if (oauthError) {
      return res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, oauthErrorDesc || oauthError));
    }

    const code = typeof req.query['code'] === 'string' ? req.query['code'].trim() : '';
    const state = typeof req.query['state'] === 'string' ? req.query['state'].trim() : '';

    if (!code || !consumeOAuthState(state, cookieNonce)) {
      return res
        .status(400)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'Security state verification failed. Please retry.'));
    }

    const clientId = process.env['LINKEDIN_CLIENT_ID']?.trim();
    const clientSecret = process.env['LINKEDIN_CLIENT_SECRET']?.trim();
    if (!clientId || !clientSecret) {
      return res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'LinkedIn credentials missing on server.'));
    }

    try {
      const tokenBody = new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: getRedirectUri(),
      });

      const tokenRes = await fetch(LINKEDIN_TOKEN_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: tokenBody.toString(),
      });

      if (!tokenRes.ok) {
        const errText = await tokenRes.text().catch(() => '');
        return res
          .status(400)
          .type('html')
          .send(
            renderOAuthCallbackHtml(
              false,
              errText.slice(0, 180) || 'Failed to exchange LinkedIn authorization code.'
            )
          );
      }

      const tokenJson = (await tokenRes.json()) as {
        access_token?: string;
        expires_in?: number;
      };
      const accessToken = tokenJson.access_token || '';
      if (!accessToken) {
        return res
          .status(400)
          .type('html')
          .send(renderOAuthCallbackHtml(false, 'LinkedIn did not return an access token.'));
      }

      const profileRes = await fetch(LINKEDIN_USERINFO_URL, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (!profileRes.ok) {
        return res
          .status(400)
          .type('html')
          .send(renderOAuthCallbackHtml(false, 'Unable to read LinkedIn profile info.'));
      }

      const profile = (await profileRes.json()) as {
        sub?: string;
        name?: string;
        email?: string;
        picture?: string;
      };

      const sessionId = crypto.randomBytes(32).toString('hex');
      const ttlMs =
        typeof tokenJson.expires_in === 'number' && tokenJson.expires_in > 0
          ? Math.min(tokenJson.expires_in * 1000, SESSION_TTL_MS)
          : SESSION_TTL_MS;

      saveSession(sessionId, {
        accessToken,
        sub: String(profile.sub || ''),
        name: String(profile.name || 'LinkedIn Member'),
        email: String(profile.email || ''),
        picture:
          typeof profile.picture === 'string' && /^https:\/\//i.test(profile.picture)
            ? profile.picture
            : '',
        connectedAt: new Date().toISOString(),
        expiresAt: Date.now() + ttlMs,
      });

      res.cookie(SESSION_COOKIE_NAME, sessionId, {
        ...sessionCookieOpts(),
        maxAge: ttlMs,
      });

      return res.status(200).type('html').send(renderOAuthCallbackHtml(true));
    } catch {
      return res
        .status(500)
        .type('html')
        .send(renderOAuthCallbackHtml(false, 'Unexpected error connecting to LinkedIn.'));
    }
  };

  app.get(CALLBACK_PATH, handleCallback);
  app.get(`${CALLBACK_PATH}/`, handleCallback);

  // 4. Disconnect LinkedIn session (Origin-checked CSRF defense)
  app.post('/api/oauth/linkedin/logout', (req: Request, res: Response) => {
    const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
    if (isHttps() && !isAllowedRequestOrigin(originHeader)) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    const cookies = parseCookies(req.headers.cookie);
    const sid = cookies[SESSION_COOKIE_NAME];
    if (sid) sessions.delete(sid);
    res.clearCookie(SESSION_COOKIE_NAME, sessionCookieOpts());
    return res.json({ disconnected: true });
  });
}
