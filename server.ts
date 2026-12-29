import 'dotenv/config';
import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { registerPlatformControlRoutes } from './server/platformControl.ts';
import { registerWorkspaceSuiteRoutes } from './server/workspaceSuite.ts';
import { registerProjectDocsRoutes } from './server/projectDocs.ts';
import { registerAuthSecurityRoutes } from './server/authSecurity.ts';
import { registerLinkedInOAuthRoutes } from './server/linkedinOAuth.ts';
import { registerJobHubAiRoutes } from './server/jobHubAi.ts';
import { registerPublicShareRoutes } from './server/publicShares.ts';
import { requireOwnerFirebaseAuth } from './server/ownerAuth.ts';
import {
  analyzeCareerTextWithLexicon,
  buildAiPromptLexiconContext,
} from './src/data/careerLexiconData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';
const FREE_LITE_MODEL_NAME = 'gemini-3.5-flash-lite';
const SERVER_STARTED_AT = Date.now();
const ADMIN_OWNER_EMAIL = 'sarafudaykumar@gmail.com';

function normalizeAiJsonText(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '{}';
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    JSON.parse(candidate);
    return candidate;
  } catch {
    const firstObj = candidate.indexOf('{');
    const lastObj = candidate.lastIndexOf('}');
    if (firstObj !== -1 && lastObj > firstObj) {
      const sliced = candidate.slice(firstObj, lastObj + 1);
      try {
        JSON.parse(sliced);
        return sliced;
      } catch {
        // Fall through
      }
    }
    const firstArr = candidate.indexOf('[');
    const lastArr = candidate.lastIndexOf(']');
    if (firstArr !== -1 && lastArr > firstArr) {
      const sliced = candidate.slice(firstArr, lastArr + 1);
      try {
        JSON.parse(sliced);
        return sliced;
      } catch {
        // Fall through
      }
    }
    return candidate;
  }
}

function repairJsonControlCharsAndCommas(input: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (escaped) {
      out += ch;
      escaped = false;
      continue;
    }
    if (ch === '\\' && inString) {
      out += ch;
      escaped = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      out += ch;
      continue;
    }
    if (inString) {
      if (ch === '\n') {
        out += '\\n';
        continue;
      }
      if (ch === '\r') {
        out += '\\r';
        continue;
      }
      if (ch === '\t') {
        out += '\\t';
        continue;
      }
    }
    out += ch;
  }
  return out.replace(/,\s*([}\]])/g, '$1');
}

function safeParseAiJson<T = any>(raw: string, fallback?: T): T {
  const cleaned = normalizeAiJsonText(raw || '');
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const repaired = repairJsonControlCharsAndCommas(cleaned);
    try {
      return JSON.parse(repaired) as T;
    } catch (err) {
      const firstObj = repaired.indexOf('{');
      const lastObj = repaired.lastIndexOf('}');
      if (firstObj !== -1 && lastObj > firstObj) {
        try {
          return JSON.parse(repaired.slice(firstObj, lastObj + 1)) as T;
        } catch {
          // continue
        }
      }
      const firstArr = repaired.indexOf('[');
      const lastArr = repaired.lastIndexOf(']');
      if (firstArr !== -1 && lastArr > firstArr) {
        try {
          return JSON.parse(repaired.slice(firstArr, lastArr + 1)) as T;
        } catch {
          // continue
        }
      }
      if (fallback !== undefined) {
        return fallback;
      }
      throw err;
    }
  }
}

function getErrorStatusCode(err: unknown): number {
  const e = err as { statusCode?: number; status?: number; code?: number; message?: string };
  if (typeof e?.statusCode === 'number') return e.statusCode;
  if (typeof e?.status === 'number') return e.status;
  if (typeof e?.code === 'number') return e.code;
  const msg = typeof e?.message === 'string' ? e.message : '';
  if (msg.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(msg) as { error?: { code?: number } };
      if (typeof parsed?.error?.code === 'number') return parsed.error.code;
    } catch {
      // ignore
    }
  }
  if (/503|UNAVAILABLE|high demand/i.test(msg)) return 503;
  if (/429|RESOURCE_EXHAUSTED/i.test(msg)) return 429;
  if (/504|DEADLINE_EXCEEDED|timed out/i.test(msg)) return 504;
  return 500;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject(Object.assign(new Error(`${label} timed out. Please try again.`), { statusCode: 504 }));
      }, ms);
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

let primaryModelCooldownUntil = 0;

function convertGenAiSchemaToJsonSchema(schema: unknown): unknown {
  if (!schema || typeof schema !== 'object') return schema;
  if (Array.isArray(schema)) return schema.map(convertGenAiSchemaToJsonSchema);
  const src = schema as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(src)) {
    if (key === 'type' && typeof val === 'string') {
      out[key] = val.toLowerCase();
    } else if (key === 'properties' && val && typeof val === 'object') {
      const nextProps: Record<string, unknown> = {};
      for (const [pk, pv] of Object.entries(val as Record<string, unknown>)) {
        nextProps[pk] = convertGenAiSchemaToJsonSchema(pv);
      }
      out[key] = nextProps;
    } else if (key === 'items') {
      out[key] = convertGenAiSchemaToJsonSchema(val);
    } else {
      out[key] = val;
    }
  }
  return out;
}

function resolveLanguageLabel(code: string, provided?: unknown): string {
  if (typeof provided === 'string' && provided.trim()) return provided.trim();
  const normalized = (code || '').trim();
  if (!normalized) return 'English (US)';
  try {
    const display = new Intl.DisplayNames(['en'], { type: 'language' });
    const name = display.of(normalized) || display.of(normalized.split('-')[0]);
    if (name) return `${name} (${normalized})`;
  } catch {
    // fallback below
  }
  return normalized;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(
      new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets.'),
      { statusCode: 503 }
    );
  }
  const client = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  // Wrap generateContent with timeout protection, automatic fallback from primary Flash
  // to Flash Lite (and Interactions API on 503 spikes), and safe JSON fence normalization.
  const rawGenerateContent = client.models.generateContent.bind(client.models);
  client.models.generateContent = (async (params: Parameters<typeof rawGenerateContent>[0]) => {
    const reqObj = params as {
      model?: string;
      contents?: unknown;
      config?: {
        systemInstruction?: string;
        responseMimeType?: string;
        responseSchema?: unknown;
        tools?: unknown[];
        thinkingConfig?: unknown;
      };
    };
    const isJsonRequested = reqObj?.config?.responseMimeType === 'application/json';
    const hasTools = Array.isArray(reqObj?.config?.tools) && reqObj.config.tools.length > 0;
    const isPrimaryModel = reqObj?.model === MODEL_NAME;

    const normalizeResponse = <R extends { text?: string }>(resp: R): R => {
      if (!isJsonRequested || typeof resp?.text !== 'string') return resp;
      const cleaned = normalizeAiJsonText(resp.text);
      if (cleaned === resp.text) return resp;
      return Object.create(
        Object.getPrototypeOf(resp),
        {
          ...Object.getOwnPropertyDescriptors(resp),
          text: { value: cleaned, enumerable: true, configurable: true },
        }
      ) as R;
    };

    const runInteractionsFallback = async () => {
      if (hasTools) {
        return null;
      }

      let interactionInput: unknown = null;
      if (typeof reqObj.contents === 'string') {
        interactionInput = reqObj.contents;
      } else if (Array.isArray(reqObj.contents)) {
        const blocks: Array<Record<string, unknown>> = [];
        for (const turn of reqObj.contents as Array<{
          parts?: Array<{
            text?: string;
            inlineData?: { mimeType?: string; data?: string };
          }>;
        }>) {
          if (!turn || !Array.isArray(turn.parts)) continue;
          for (const part of turn.parts) {
            if (typeof part?.text === 'string' && part.text.trim()) {
              blocks.push({ type: 'text', text: part.text });
            } else if (part?.inlineData?.data && part?.inlineData?.mimeType) {
              const mime = part.inlineData.mimeType;
              blocks.push(
                mime.startsWith('image/')
                  ? { type: 'image', mime_type: mime, data: part.inlineData.data }
                  : { type: 'document', mime_type: mime, data: part.inlineData.data }
              );
            }
          }
        }
        if (blocks.length === 0) return null;
        interactionInput = blocks.every((b) => b.type === 'text')
          ? blocks.map((b) => String(b.text || '')).join('\n\n')
          : blocks;
      } else {
        return null;
      }

      const interactionsAi = getInteractionsAiClient();
      const responseFormat = isJsonRequested
        ? {
            type: 'text' as const,
            mime_type: 'application/json' as const,
            ...(reqObj.config?.responseSchema
              ? { schema: convertGenAiSchemaToJsonSchema(reqObj.config.responseSchema) as Record<string, unknown> }
              : {}),
          }
        : undefined;
      const interaction = await withTimeout(
        interactionsAi.interactions.create({
          model: FREE_LITE_MODEL_NAME,
          input: interactionInput as Parameters<typeof interactionsAi.interactions.create>[0]['input'],
          ...(typeof reqObj.config?.systemInstruction === 'string'
            ? { system_instruction: reqObj.config.systemInstruction }
            : {}),
          generation_config: { thinking_level: 'minimal' },
          ...(responseFormat ? { response_format: responseFormat } : {}),
          store: false,
        }),
        60000,
        'Gemini interactions fallback request'
      );
      const rawText = interaction.output_text ?? (isJsonRequested ? '{}' : '');
      const text = isJsonRequested ? normalizeAiJsonText(rawText) : rawText;
      return { text } as Awaited<ReturnType<typeof rawGenerateContent>>;
    };

    const callStartedAt = Date.now();
    const runFallback = async () => {
      const fallbackConfig = reqObj.config ? { ...reqObj.config } : undefined;
      if (fallbackConfig && 'thinkingConfig' in fallbackConfig) {
        delete fallbackConfig.thinkingConfig;
      }
      const fallbackParams = {
        ...params,
        model: FREE_LITE_MODEL_NAME,
        ...(fallbackConfig ? { config: fallbackConfig } : {}),
      } as Parameters<typeof rawGenerateContent>[0];

      try {
        const fallbackResp = await withTimeout(
          rawGenerateContent(fallbackParams),
          65000,
          'Gemini fallback request'
        );
        return normalizeResponse(fallbackResp);
      } catch (fallbackErr: unknown) {
        const fbStatus = getErrorStatusCode(fallbackErr);
        const withinBudget = Date.now() - callStartedAt < 95000;
        if (withinBudget && (fbStatus === 503 || fbStatus === 500 || fbStatus === 502 || fbStatus === 504)) {
          const interResp = await runInteractionsFallback();
          if (interResp) return interResp;
        }
        throw fallbackErr;
      }
    };

    // If primary model recently returned 429/503/timeout, route straight to Flash Lite during cooldown
    if (isPrimaryModel && !hasTools && Date.now() < primaryModelCooldownUntil) {
      return runFallback();
    }

    const effectiveParams =
      isPrimaryModel && !hasTools && !reqObj.config?.thinkingConfig
        ? ({
            ...params,
            config: {
              ...(reqObj.config || {}),
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            },
          } as Parameters<typeof rawGenerateContent>[0])
        : params;

    try {
      const resp = await withTimeout(
        rawGenerateContent(effectiveParams),
        isPrimaryModel && !hasTools ? 20000 : 65000,
        'Gemini request'
      );
      return normalizeResponse(resp);
    } catch (err: unknown) {
      const status = getErrorStatusCode(err);
      const isTransient =
        status === 429 || status === 500 || status === 502 || status === 503 || status === 504;

      if (isPrimaryModel && !hasTools && isTransient) {
        primaryModelCooldownUntil = Date.now() + (status === 429 ? 30 : 2) * 60 * 1000;
        return runFallback();
      }

      if (!isPrimaryModel && !hasTools && (status === 503 || status === 500 || status === 502 || status === 504)) {
        const interResp = await runInteractionsFallback();
        if (interResp) return interResp;
      }

      throw err;
    }
  }) as typeof client.models.generateContent;

  return client;
}

const audioAiSingleton: GoogleGenAI | null = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const interactionsAiSingleton: GoogleGenAI | null = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

let dynamicAudioAi: GoogleGenAI | null = audioAiSingleton;
let dynamicInteractionsAi: GoogleGenAI | null = interactionsAiSingleton;

function getAudioAiClient(): GoogleGenAI {
  if (dynamicAudioAi) return dynamicAudioAi;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(
      new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets.'),
      { statusCode: 503 }
    );
  }
  dynamicAudioAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return dynamicAudioAi;
}

function getInteractionsAiClient(): GoogleGenAI {
  if (dynamicInteractionsAi) return dynamicInteractionsAi;
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw Object.assign(
      new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets.'),
      { statusCode: 503 }
    );
  }
  dynamicInteractionsAi = new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
  return dynamicInteractionsAi;
}

function coachTonePrompt(tone: string): string {
  switch (tone) {
    case 'critic':
      return "Adopt the persona of a sharp Devil's Advocate Critic: challenge comforting assumptions, expose hidden risks and scope creep, ask hard questions, and push for evidence over wishful thinking. Stay constructive and concrete, never vague.";
    case 'mentor':
      return 'Adopt the persona of a Supportive Mentor: steady, encouraging, pragmatic, and empathetic. Acknowledge real constraints, break intimidating hurdles into calm momentum-building steps, and highlight transferable strengths.';
    case 'strategist':
    default:
      return 'Adopt the persona of an Action-Oriented Strategist: crisp, direct, high-leverage, zero fluff. Focus relentlessly on the 20% of actions that move the needle within the target deadline, with clear sequencing and measurable outcomes.';
  }
}

function frameworkPrompt(framework: string): string {
  switch (framework) {
    case 'eisenhower':
      return 'Eisenhower Matrix (urgent vs. important quadrants)';
    case '1-3-5':
      return '1-3-5 Daily Rule (1 big priority, 3 medium priorities, 5 small quick-win tasks)';
    case 'impact-speed':
    default:
      return 'Impact vs. Speed Matrix (scoring each task 1-5 on Impact and 1-5 on Speed to execute)';
  }
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err: unknown) {
      lastError = err;
      const status = getErrorStatusCode(err);
      const retryable = status === 429 || status === 500 || status === 502 || status === 503;
      if (!retryable || attempt === maxRetries) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 250);
      const delay = Math.min(2800, 700 * Math.pow(2, attempt)) + jitter;
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastError;
}

function extractErrorDetails(err: unknown): { status: number; message: string } {
  const e = err as { statusCode?: number; status?: number; message?: string };
  let status = getErrorStatusCode(err);
  let rawMessage = e?.message || 'An unexpected error occurred while communicating with Gemini.';

  // Unwrap JSON-encoded SDK error strings so users never see raw JSON payloads
  if (rawMessage.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMessage) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (parsed?.error?.message) {
        rawMessage = parsed.error.message;
      }
      if (typeof parsed?.error?.code === 'number') {
        status = parsed.error.code;
      }
    } catch {
      // Keep rawMessage
    }
  }

  if (status === 403 || rawMessage.includes('API_KEY_INVALID') || rawMessage.includes('PERMISSION_DENIED')) {
    return {
      status: 403,
      message: 'Gemini API key error. Please check your GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      message: 'AI demand limit reached momentarily. Please wait a few seconds and try again.',
    };
  }
  if (status === 503 || /high demand|UNAVAILABLE/i.test(rawMessage)) {
    return {
      status: 503,
      message: 'The AI service is briefly experiencing high demand. Please retry in a moment.',
    };
  }
  if (status === 504 || /timed out|DEADLINE_EXCEEDED/i.test(rawMessage)) {
    return {
      status: 504,
      message: 'The AI request took too long to respond. Please try again with a slightly shorter input.',
    };
  }
  if (err instanceof SyntaxError || /Unexpected token|JSON/i.test(rawMessage)) {
    return {
      status: 502,
      message: 'Received an incomplete AI response. Please try generating again.',
    };
  }
  return {
    status: typeof status === 'number' && status >= 400 && status < 600 ? status : 500,
    message: rawMessage,
  };
}

// ============================================================================
// BACKEND MONITORING, TELEMETRY & SECURE ADMIN AUTH ENGINE
// ============================================================================
interface RequestLogEntry {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  isAi: boolean;
  errorHint?: string;
}

interface EndpointMetric {
  path: string;
  method: string;
  calls: number;
  errors: number;
  totalDurationMs: number;
  maxDurationMs: number;
  lastStatus: number;
  lastCalledAt: string;
  latencies: number[];
}

interface ClientTelemetryEvent {
  id: string;
  timestamp: string;
  type: 'page_view' | 'client_error' | 'workspace_snapshot' | 'feature_action';
  route: string;
  message: string;
  sessionId: string;
  meta?: Record<string, string | number | boolean>;
}

interface WorkspaceAuditSnapshot {
  sessionId: string;
  updatedAt: string;
  profileCount: number;
  activeDomain: string;
  activeTargetRole: string;
  tasksTotal: number;
  tasksCompleted: number;
  blindSpotsOpen: number;
  mindMapNodes: number;
  roadmapMilestonesTotal: number;
  roadmapMilestonesDone: number;
  reframeLogsCount: number;
  projectsCount: number;
  interviewsCount: number;
  completedLessonsCount: number;
  experienceLevel: string;
  authState: string;
}

const MAX_REQUEST_LOGS = 500;
const MAX_TELEMETRY_EVENTS = 300;
const MAX_CLIENT_ERRORS = 150;
const MAX_SNAPSHOTS = 60;

const requestLogs: RequestLogEntry[] = [];
const endpointMetrics = new Map<string, EndpointMetric>();
const telemetryEvents: ClientTelemetryEvent[] = [];
const clientErrorLogs: ClientTelemetryEvent[] = [];
const workspaceSnapshots = new Map<string, WorkspaceAuditSnapshot>();
const routeVisitCounts = new Map<string, number>();

let totalApiRequests = 0;
let totalApiErrors = 0;
let totalAiRequests = 0;
let totalAiErrors = 0;

// Admin Auth State (Zero hardcoded secrets — env passcode OR one-time first-run claim)
interface AdminSession {
  token: string;
  createdAt: number;
  expiresAt: number;
  ip: string;
}

interface ClaimedPasscodeRecord {
  saltHex: string;
  hashHex: string;
  claimedAt: string;
}

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const adminSessions = new Map<string, AdminSession>();
let claimedPasscode: ClaimedPasscodeRecord | null = null;

// Simple sliding-window IP rate limiter for admin login/setup
const authAttemptTracker = new Map<string, { count: number; resetAt: number }>();
const AUTH_RATE_LIMIT_MAX = 12;
const AUTH_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

function checkAuthRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const entry = authAttemptTracker.get(ip);
  if (!entry || now > entry.resetAt) {
    authAttemptTracker.set(ip, { count: 1, resetAt: now + AUTH_RATE_LIMIT_WINDOW_MS });
    return { allowed: true };
  }
  if (entry.count >= AUTH_RATE_LIMIT_MAX) {
    return { allowed: false, retryAfterSec: Math.ceil((entry.resetAt - now) / 1000) };
  }
  entry.count += 1;
  return { allowed: true };
}

function getEnvAdminPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function isAdminConfigured(): boolean {
  return Boolean(getEnvAdminPasscode()) || claimedPasscode !== null;
}

function timingSafeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function verifyAdminPasscode(candidate: string): boolean {
  const envPass = getEnvAdminPasscode();
  if (envPass) {
    return timingSafeCompareStrings(candidate, envPass);
  }
  if (!claimedPasscode) return false;
  const derived = crypto.scryptSync(candidate, claimedPasscode.saltHex, 64);
  const stored = Buffer.from(claimedPasscode.hashHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function createAdminSession(ip: string): AdminSession {
  const now = Date.now();
  // Prune expired sessions
  for (const [k, s] of adminSessions.entries()) {
    if (s.expiresAt <= now) adminSessions.delete(k);
  }
  const token = crypto.randomBytes(32).toString('hex');
  const session: AdminSession = {
    token,
    createdAt: now,
    expiresAt: now + ADMIN_SESSION_TTL_MS,
    ip,
  };
  adminSessions.set(token, session);
  return session;
}

function extractBearerToken(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') return null;
  if (!header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length >= 32 ? token : null;
}

function requireAdminAuth(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Admin authentication required.' });
    return;
  }
  const session = adminSessions.get(token);
  if (!session || session.expiresAt <= Date.now()) {
    if (session) adminSessions.delete(token);
    res.status(401).json({ error: 'Admin session expired or invalid. Please sign in again.' });
    return;
  }
  next();
}

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[idx];
}

function sanitizeShortText(val: unknown, maxLen = 160): string {
  if (typeof val !== 'string') return '';
  return val.replace(/[\r\n\t]+/g, ' ').trim().slice(0, maxLen);
}

function sanitizeNumber(val: unknown, min = 0, max = 100000): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function thoughtModePrompt(mode: string): string {
  switch (mode) {
    case 'career-pivot':
      return 'Framing Lens: Career Transition & Job Search. Translate anxieties, gaps, or scattered job ideas into crisp positioning, recruiter-ready proof points, and immediate high-ROI application or networking actions.';
    case 'project-breakdown':
      return 'Framing Lens: Technical Project & Architecture Breakdown. Convert raw product/engineering thoughts into clear MVP scope, technical risk mitigations, architecture milestones, and shippable engineering tasks.';
    case 'skill-sprint':
      return 'Framing Lens: Focused Skill & Interview Sprint. Separate non-negotiable high-signal skills from distractions, highlight learning blind spots, and sequence hands-on practice tasks.';
    case 'unblock':
    default:
      return 'Framing Lens: Unblock & Clarify Overwhelm. Cut through mental clutter, isolate the true bottleneck, expose hidden assumptions, and produce concrete next steps that build immediate momentum.';
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '8mb' }));

  // Allow Firebase OAuth / Google Workspace popups to communicate cleanly across mobile & desktop browsers
  app.use((_req, res, next) => {
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    next();
  });

  // Live Server Telemetry Middleware for all /api/* endpoints
  app.use('/api', (req, res, next) => {
    const start = Date.now();
    const cleanPath = req.originalUrl.split('?')[0];
    const isAdminPoll = cleanPath === '/api/admin/overview';

    res.on('finish', () => {
      const durationMs = Math.max(1, Date.now() - start);
      const statusCode = res.statusCode;
      const isAi = cleanPath.startsWith('/api/ai/');

      if (!isAdminPoll) {
        totalApiRequests += 1;
        if (statusCode >= 400) totalApiErrors += 1;
        if (isAi) {
          totalAiRequests += 1;
          if (statusCode >= 400) totalAiErrors += 1;
        }

        const key = `${req.method} ${cleanPath}`;
        const existing = endpointMetrics.get(key) || {
          path: cleanPath,
          method: req.method,
          calls: 0,
          errors: 0,
          totalDurationMs: 0,
          maxDurationMs: 0,
          lastStatus: statusCode,
          lastCalledAt: new Date().toISOString(),
          latencies: [],
        };
        existing.calls += 1;
        if (statusCode >= 400) existing.errors += 1;
        existing.totalDurationMs += durationMs;
        existing.maxDurationMs = Math.max(existing.maxDurationMs, durationMs);
        existing.lastStatus = statusCode;
        existing.lastCalledAt = new Date().toISOString();
        existing.latencies.push(durationMs);
        if (existing.latencies.length > 100) existing.latencies.shift();
        endpointMetrics.set(key, existing);

        requestLogs.unshift({
          id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          timestamp: new Date().toISOString(),
          method: req.method,
          path: cleanPath,
          statusCode,
          durationMs,
          isAi,
          errorHint: statusCode >= 400 ? `HTTP ${statusCode}` : undefined,
        });
        if (requestLogs.length > MAX_REQUEST_LOGS) {
          requestLogs.length = MAX_REQUEST_LOGS;
        }
      }
    });

    next();
  });

  // Security headers (iframe-safe: intentionally omits X-Frame-Options)
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=()');
    next();
  });

  // Sliding-window rate limiter for AI routes (60 req / 5 min per client IP)
  const aiRateWindowMs = 5 * 60 * 1000;
  const aiRateLimitMax = 60;
  const aiRateBuckets = new Map<string, number[]>();
  app.use('/api/ai', (req, res, next) => {
    const ip =
      String(req.headers['x-forwarded-for'] || '')
        .split(',')[0]
        .trim() ||
      req.ip ||
      'local';
    const now = Date.now();
    const recent = (aiRateBuckets.get(ip) || []).filter((ts) => now - ts < aiRateWindowMs);
    if (recent.length >= aiRateLimitMax) {
      const retrySec = Math.max(1, Math.ceil((aiRateWindowMs - (now - recent[0])) / 1000));
      res.setHeader('Retry-After', String(retrySec));
      return res.status(429).json({
        error: `Too many AI requests in a short window. Please wait ${retrySec}s and try again.`,
      });
    }
    recent.push(now);
    aiRateBuckets.set(ip, recent);
    if (aiRateBuckets.size > 1000) {
      for (const [k, list] of aiRateBuckets.entries()) {
        if (list.every((ts) => now - ts >= aiRateWindowMs)) aiRateBuckets.delete(k);
      }
    }
    next();
  });

  // Public Health Endpoint (safe non-sensitive readiness probe)
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'pathfinder-studio',
      uptimeSec: Math.floor((Date.now() - SERVER_STARTED_AT) / 1000),
      timestamp: new Date().toISOString(),
    });
  });

  // Public Validated Client Telemetry Beacon (page views, runtime errors, anonymized workspace counters)
  app.post('/api/telemetry/event', (req, res) => {
    try {
      const body = req.body ?? {};
      const allowedTypes = new Set(['page_view', 'client_error', 'workspace_snapshot', 'feature_action']);
      const type = typeof body.type === 'string' && allowedTypes.has(body.type) ? body.type : null;
      if (!type) {
        return res.status(400).json({ error: 'Invalid telemetry event type.' });
      }

      const sessionId = sanitizeShortText(body.sessionId || 'anon', 48) || 'anon';
      const route = sanitizeShortText(body.route || '/', 80) || '/';
      const message = sanitizeShortText(body.message || '', 280);
      const nowIso = new Date().toISOString();

      if (type === 'page_view') {
        routeVisitCounts.set(route, (routeVisitCounts.get(route) || 0) + 1);
      }

      if (type === 'workspace_snapshot' && body.snapshot && typeof body.snapshot === 'object') {
        const s = body.snapshot as Record<string, unknown>;
        const record: WorkspaceAuditSnapshot = {
          sessionId,
          updatedAt: nowIso,
          profileCount: sanitizeNumber(s.profileCount, 0, 500),
          activeDomain: sanitizeShortText(s.activeDomain || 'custom', 40),
          activeTargetRole: sanitizeShortText(s.activeTargetRole || 'Unspecified', 80),
          tasksTotal: sanitizeNumber(s.tasksTotal, 0, 10000),
          tasksCompleted: sanitizeNumber(s.tasksCompleted, 0, 10000),
          blindSpotsOpen: sanitizeNumber(s.blindSpotsOpen, 0, 5000),
          mindMapNodes: sanitizeNumber(s.mindMapNodes, 0, 5000),
          roadmapMilestonesTotal: sanitizeNumber(s.roadmapMilestonesTotal, 0, 5000),
          roadmapMilestonesDone: sanitizeNumber(s.roadmapMilestonesDone, 0, 5000),
          reframeLogsCount: sanitizeNumber(s.reframeLogsCount, 0, 5000),
          projectsCount: sanitizeNumber(s.projectsCount, 0, 500),
          interviewsCount: sanitizeNumber(s.interviewsCount, 0, 500),
          completedLessonsCount: sanitizeNumber(s.completedLessonsCount, 0, 500),
          experienceLevel: sanitizeShortText(s.experienceLevel || 'beginner', 24),
          authState: sanitizeShortText(s.authState || 'guest', 32),
        };
        workspaceSnapshots.set(sessionId, record);
        if (workspaceSnapshots.size > MAX_SNAPSHOTS) {
          const oldestKey = workspaceSnapshots.keys().next().value;
          if (oldestKey) workspaceSnapshots.delete(oldestKey);
        }
      }

      const eventRecord: ClientTelemetryEvent = {
        id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        timestamp: nowIso,
        type: type as ClientTelemetryEvent['type'],
        route,
        message: message || type,
        sessionId,
      };

      telemetryEvents.unshift(eventRecord);
      if (telemetryEvents.length > MAX_TELEMETRY_EVENTS) {
        telemetryEvents.length = MAX_TELEMETRY_EVENTS;
      }

      if (type === 'client_error') {
        clientErrorLogs.unshift(eventRecord);
        if (clientErrorLogs.length > MAX_CLIENT_ERRORS) {
          clientErrorLogs.length = MAX_CLIENT_ERRORS;
        }
      }

      return res.status(202).json({ accepted: true });
    } catch {
      return res.status(400).json({ error: 'Malformed telemetry payload.' });
    }
  });

  // ============================================================================
  // SECURE ADMIN AUTH & MONITORING ROUTES (OWNER-ONLY SERVER-SIDE ENFORCEMENT)
  // ============================================================================
  app.use('/api/admin', requireOwnerFirebaseAuth);

  app.get('/api/admin/auth/status', (req, res) => {
    const token = extractBearerToken(req);
    const session = token ? adminSessions.get(token) : undefined;
    const authenticated = Boolean(session && session.expiresAt > Date.now());
    const envConfigured = Boolean(getEnvAdminPasscode());

    return res.json({
      configured: isAdminConfigured(),
      mode: envConfigured ? 'env-secret' : claimedPasscode ? 'claimed-session' : 'needs-setup',
      authenticated,
      ownerEmail: ADMIN_OWNER_EMAIL,
      activeSessionsCount: adminSessions.size,
    });
  });

  app.post('/api/admin/auth/setup', (req, res) => {
    const ip = req.ip || 'unknown';
    const rate = checkAuthRateLimit(ip);
    if (!rate.allowed) {
      return res
        .status(429)
        .json({ error: `Too many admin auth attempts. Retry in ${rate.retryAfterSec}s.` });
    }

    if (isAdminConfigured()) {
      return res
        .status(409)
        .json({ error: 'Admin passcode is already configured. Please sign in.' });
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 8 || passcode.length > 128) {
      return res
        .status(400)
        .json({ error: 'Choose an admin passcode between 8 and 128 characters.' });
    }

    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = crypto.scryptSync(passcode, saltHex, 64).toString('hex');
    claimedPasscode = {
      saltHex,
      hashHex,
      claimedAt: new Date().toISOString(),
    };

    const session = createAdminSession(ip);
    return res.status(201).json({
      token: session.token,
      expiresAt: new Date(session.expiresAt).toISOString(),
      mode: 'claimed-session',
    });
  });

  app.post('/api/admin/auth/login', (req, res) => {
    const ip = req.ip || 'unknown';
    const rate = checkAuthRateLimit(ip);
    if (!rate.allowed) {
      return res
        .status(429)
        .json({ error: `Too many admin login attempts. Retry in ${rate.retryAfterSec}s.` });
    }

    if (!isAdminConfigured()) {
      return res
        .status(400)
        .json({ error: 'Admin passcode has not been initialized yet. Complete first-run setup.' });
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      return res.status(400).json({ error: 'Passcode is required.' });
    }

    if (!verifyAdminPasscode(passcode)) {
      return res.status(401).json({ error: 'Invalid admin passcode.' });
    }

    const session = createAdminSession(ip);
    return res.json({
      token: session.token,
      expiresAt: new Date(session.expiresAt).toISOString(),
      mode: getEnvAdminPasscode() ? 'env-secret' : 'claimed-session',
    });
  });

  app.post('/api/admin/auth/logout', (req, res) => {
    const token = extractBearerToken(req);
    if (token) {
      adminSessions.delete(token);
    }
    return res.json({ loggedOut: true });
  });

  app.get('/api/admin/overview', requireAdminAuth, (_req, res) => {
    const mem = process.memoryUsage();
    const uptimeSec = Math.floor((Date.now() - SERVER_STARTED_AT) / 1000);
    const allAiLatencies: number[] = [];
    const endpointSummary = Array.from(endpointMetrics.values())
      .map((m) => {
        if (m.path.startsWith('/api/ai/')) {
          allAiLatencies.push(...m.latencies);
        }
        return {
          method: m.method,
          path: m.path,
          calls: m.calls,
          errors: m.errors,
          errorRatePct: m.calls > 0 ? Number(((m.errors / m.calls) * 100).toFixed(1)) : 0,
          avgDurationMs: m.calls > 0 ? Math.round(m.totalDurationMs / m.calls) : 0,
          p95DurationMs: percentile(m.latencies, 95),
          maxDurationMs: m.maxDurationMs,
          lastStatus: m.lastStatus,
          lastCalledAt: m.lastCalledAt,
        };
      })
      .sort((a, b) => b.calls - a.calls);

    const routeBreakdown = Array.from(routeVisitCounts.entries())
      .map(([route, visits]) => ({ route, visits }))
      .sort((a, b) => b.visits - a.visits);

    const snapshots = Array.from(workspaceSnapshots.values()).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    );

    const aggregateWorkspaces = snapshots.reduce(
      (acc, s) => {
        acc.sessions += 1;
        acc.totalProfiles += s.profileCount;
        acc.totalTasks += s.tasksTotal;
        acc.completedTasks += s.tasksCompleted;
        acc.totalProjects += s.projectsCount;
        acc.totalInterviews += s.interviewsCount;
        acc.totalReframes += s.reframeLogsCount;
        acc.totalCompletedLessons += s.completedLessonsCount;
        return acc;
      },
      {
        sessions: 0,
        totalProfiles: 0,
        totalTasks: 0,
        completedTasks: 0,
        totalProjects: 0,
        totalInterviews: 0,
        totalReframes: 0,
        totalCompletedLessons: 0,
      }
    );

    return res.json({
      generatedAt: new Date().toISOString(),
      system: {
        status: totalApiErrors > 0 && totalApiRequests > 0 && totalApiErrors / totalApiRequests > 0.25 ? 'degraded' : 'healthy',
        uptimeSec,
        startedAt: new Date(SERVER_STARTED_AT).toISOString(),
        nodeVersion: process.version,
        platform: `${os.platform()} ${os.arch()}`,
        environment: process.env.NODE_ENV || 'development',
        modelName: MODEL_NAME,
        memory: {
          rssMb: Number((mem.rss / 1024 / 1024).toFixed(1)),
          heapUsedMb: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
          heapTotalMb: Number((mem.heapTotal / 1024 / 1024).toFixed(1)),
          systemFreeMb: Number((os.freemem() / 1024 / 1024).toFixed(0)),
          systemTotalMb: Number((os.totalmem() / 1024 / 1024).toFixed(0)),
        },
        readiness: {
          geminiApiKeyConfigured: Boolean(process.env.GEMINI_API_KEY),
          adminPasscodeEnvConfigured: Boolean(getEnvAdminPasscode()),
          appUrlConfigured: Boolean(process.env.APP_URL),
          firebaseProjectConfigured: true,
          ownerEmail: ADMIN_OWNER_EMAIL,
        },
      },
      metrics: {
        totalApiRequests,
        totalApiErrors,
        apiErrorRatePct:
          totalApiRequests > 0 ? Number(((totalApiErrors / totalApiRequests) * 100).toFixed(1)) : 0,
        totalAiRequests,
        totalAiErrors,
        aiErrorRatePct:
          totalAiRequests > 0 ? Number(((totalAiErrors / totalAiRequests) * 100).toFixed(1)) : 0,
        aiLatencyP50Ms: percentile(allAiLatencies, 50),
        aiLatencyP95Ms: percentile(allAiLatencies, 95),
        activeAdminSessions: adminSessions.size,
        clientErrorCount: clientErrorLogs.length,
      },
      endpoints: endpointSummary,
      recentRequests: requestLogs.slice(0, 120),
      clientErrors: clientErrorLogs.slice(0, 60),
      telemetryEvents: telemetryEvents.slice(0, 80),
      routeBreakdown,
      workspaceAggregates: aggregateWorkspaces,
      workspaceSnapshots: snapshots.slice(0, 30),
    });
  });

  app.post('/api/admin/logs/clear', requireAdminAuth, (req, res) => {
    const scope = typeof req.body?.scope === 'string' ? req.body.scope : 'all';
    if (scope === 'requests' || scope === 'all') {
      requestLogs.length = 0;
      endpointMetrics.clear();
      totalApiRequests = 0;
      totalApiErrors = 0;
      totalAiRequests = 0;
      totalAiErrors = 0;
    }
    if (scope === 'telemetry' || scope === 'all') {
      telemetryEvents.length = 0;
      clientErrorLogs.length = 0;
      routeVisitCounts.clear();
    }
    return res.json({ cleared: true, scope, timestamp: new Date().toISOString() });
  });

  app.get('/api/admin/qa-workbook/download', requireAdminAuth, (_req, res) => {
    const qaDir = path.resolve(process.cwd(), 'data', 'qa-reports');
    const wbPath = path.join(qaDir, 'PathFinder-Studio-Master-QA-Report.xlsx');
    if (!fs.existsSync(wbPath)) {
      return res.status(404).json({
        error: 'QA Excel workbook is not available yet. Run the QA suite from the Admin Portal.',
      });
    }
    let dateTag = new Date().toISOString().slice(0, 10);
    try {
      const hist = JSON.parse(fs.readFileSync(path.join(qaDir, 'qa-run-history.json'), 'utf8'));
      if (Array.isArray(hist) && hist[0]?.runDate) dateTag = hist[0].runDate;
    } catch {
      // use today's date
    }
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
    );
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="PathFinder-Studio-Master-QA-Report-${dateTag}.xlsx"`
    );
    res.setHeader('Cache-Control', 'no-store');
    return res.sendFile(wbPath);
  });

  // Register Separate Admin Portal Auth, Live Feature/Plan Engine & AI Support Agent
  const platformControl = registerPlatformControlRoutes(app, {
    getAiClient,
    generateWithRetry,
    extractErrorDetails,
    serverStartedAt: SERVER_STARTED_AT,
  });

  // Register Tier-Gated Google Workspace Suite Entitlements, Chat Webhook Relay & Metadata Cache
  registerWorkspaceSuiteRoutes(app, {
    resolveUserEntitlement: platformControl.resolveUserEntitlement,
  });

  // Register Auth Security Precheck & Progressive Lockout Endpoints
  registerAuthSecurityRoutes(app);

  // Register Official LinkedIn OAuth 2.0 / OpenID Connect & AI Job Parsing Routes
  registerLinkedInOAuthRoutes(app);
  registerJobHubAiRoutes(app, {
    getAiClient,
    extractErrorDetails,
  });
  registerPublicShareRoutes(app);

  // Register End-to-End SDLC Project Documentation Browser & ZIP Bundle Download (Paid/Premium max 2 downloads; Admin unlimited)
  registerProjectDocsRoutes(app, {
    resolveUserEntitlement: platformControl.resolveUserEntitlement,
    getPlatformConfig: platformControl.getPlatformConfig,
    isPortalBearerValid: platformControl.isPortalBearerValid,
    isMonitorBearerValid: (req) => {
      const token = extractBearerToken(req);
      const session = token ? adminSessions.get(token) : undefined;
      return Boolean(session && session.expiresAt > Date.now());
    },
  });

  // 1. Generate complete custom workspace from onboarding wizard
  app.post('/api/ai/generate-workspace', async (req, res) => {
    try {
      const {
        workspaceName,
        domain,
        rawProblem,
        background,
        currentRole,
        targetRole,
        yearsExperience,
        skills,
        constraints,
        targetDeadline,
        coachTone,
        prioritizationFramework,
      } = req.body ?? {};

      if (!rawProblem || typeof rawProblem !== 'string') {
        return res.status(400).json({ error: 'Please provide your raw problem statement or goal.' });
      }

      const ai = getAiClient();

      const prompt = `Create a complete, high-signal execution workspace for the user below.

Workspace Name: ${workspaceName || 'Custom Workspace'}
Domain: ${domain || 'custom'}
Current Role / Experience: ${currentRole || 'Not specified'} (${yearsExperience || 'Not specified'})
Target Role / Outcome: ${targetRole || 'Not specified'}
Key Skills: ${Array.isArray(skills) ? skills.join(', ') : skills || 'Not specified'}
Constraints (notice period, gap, budget, visa): ${constraints || background || 'Not specified'}
Additional Background: ${background || 'Not specified'}
Target Deadline: ${targetDeadline?.trim() || 'Flexible pace (no fixed deadline)'}
Primary Prioritization Framework: ${frameworkPrompt(prioritizationFramework)}
Custom Roadmap Focus: Tailor the Mind Map branches, Roadmap milestones, and Must-Know markers strictly to the user's Target Role and Key Skills.
Raw Problem Statement / Goal:
"""
${rawProblem}
"""

Requirements:
1. refinedProblemStatement: Rewrite their messy goal into a crisp 2-3 sentence strategic objective anchored to their background, constraints, and target deadline.
2. blindSpots: Identify exactly 5 specific, realistic hidden blind spots tailored to their exact constraints (not generic advice). Each needs title, detail, and concrete mitigation.
3. tasks: Create 9 concrete, immediately executable tasks spanning the full goal. Score every task realistically:
   - impact (integer 1-10, where 10 = highest leverage)
   - speed (integer 1-10, where 10 = fastest to execute)
   - urgent (boolean)
   - important (boolean)
   - ruleTier ('big' | 'medium' | 'small' — include at least 1 'big', 3 'medium', and 5 'small')
   - effort (short string like "45m", "2h", "1 day")
   - phaseIndex (integer 0 to 3 mapping to roadmapPhases)
   - category (short 1-2 word label)
4. mindMap: Build a structured mind map tree around a concise rootLabel (3-5 words). Provide 4-5 main branches, each with label, brief notes, importance ('must-know' | 'recommended' | 'optional'), whyImportant (1 short sentence), and 3 concrete child nodes (label, notes, importance, whyImportant). Clearly separate critical 'must-know' foundations from 'recommended' and 'optional' topics.
5. roadmapPhases: Create 3 or 4 chronological phases/weeks tailored to their target deadline ("${targetDeadline?.trim() || 'Flexible pace'}"). Each phase has title, timeframe (e.g. "Week 1", "Days 1-7"), objective, and 3-5 concrete milestone checklist items with title, estimatedTime (e.g. "45m", "2h"), importance ('must-know' | 'recommended' | 'optional'), and whyImportant.
6. tracker: Design an adaptive execution tracker table customized to their domain ("${domain || 'custom'}"):
   - title: Clear tracker title (e.g. "Job Portals & Application Pipeline" for job seekers, "Milestone & Stack Tracker" for project builders)
   - columns: 5 column definitions ({ key, label, type: 'text' | 'status' | 'metric' }). Include exactly ONE column with type 'status'. For career, include Portal (LinkedIn, Naukri, StepStone, Other), Role, Status, Next Step.
   - rows: 5 realistic starter rows tailored to the user's goal. Each row has cells as an array of { key, value }.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction: `${coachTonePrompt(coachTone)} Return clean, domain-specific, practical output with zero fluff or filler placeholders.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                refinedProblemStatement: { type: Type.STRING },
                blindSpots: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      detail: { type: Type.STRING },
                      mitigation: { type: Type.STRING },
                    },
                    required: ['title', 'detail', 'mitigation'],
                  },
                },
                tasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      description: { type: Type.STRING },
                      impact: { type: Type.INTEGER },
                      speed: { type: Type.INTEGER },
                      urgent: { type: Type.BOOLEAN },
                      important: { type: Type.BOOLEAN },
                      ruleTier: { type: Type.STRING },
                      effort: { type: Type.STRING },
                      phaseIndex: { type: Type.INTEGER },
                      category: { type: Type.STRING },
                    },
                    required: [
                      'title',
                      'description',
                      'impact',
                      'speed',
                      'urgent',
                      'important',
                      'ruleTier',
                      'effort',
                      'phaseIndex',
                      'category',
                    ],
                  },
                },
                mindMap: {
                  type: Type.OBJECT,
                  properties: {
                    rootLabel: { type: Type.STRING },
                    rootNotes: { type: Type.STRING },
                    branches: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          label: { type: Type.STRING },
                          notes: { type: Type.STRING },
                          importance: { type: Type.STRING },
                          whyImportant: { type: Type.STRING },
                          children: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                label: { type: Type.STRING },
                                notes: { type: Type.STRING },
                                importance: { type: Type.STRING },
                                whyImportant: { type: Type.STRING },
                              },
                              required: ['label', 'notes', 'importance', 'whyImportant'],
                            },
                          },
                        },
                        required: ['label', 'notes', 'importance', 'whyImportant', 'children'],
                      },
                    },
                  },
                  required: ['rootLabel', 'rootNotes', 'branches'],
                },
                roadmapPhases: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      timeframe: { type: Type.STRING },
                      objective: { type: Type.STRING },
                      milestones: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            title: { type: Type.STRING },
                            estimatedTime: { type: Type.STRING },
                            importance: { type: Type.STRING },
                            whyImportant: { type: Type.STRING },
                          },
                          required: ['title', 'estimatedTime', 'importance', 'whyImportant'],
                        },
                      },
                    },
                    required: ['title', 'timeframe', 'objective', 'milestones'],
                  },
                },
                tracker: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    columns: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          key: { type: Type.STRING },
                          label: { type: Type.STRING },
                          type: { type: Type.STRING },
                        },
                        required: ['key', 'label', 'type'],
                      },
                    },
                    rows: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          cells: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                key: { type: Type.STRING },
                                value: { type: Type.STRING },
                              },
                              required: ['key', 'value'],
                            },
                          },
                        },
                        required: ['cells'],
                      },
                    },
                  },
                  required: ['title', 'columns', 'rows'],
                },
              },
              required: [
                'refinedProblemStatement',
                'blindSpots',
                'tasks',
                'mindMap',
                'roadmapPhases',
                'tracker',
              ],
            },
          },
        })
      );

      const text = (response.text ?? '{}').trim();
      const parsed = safeParseAiJson(text);
      return res.json(parsed);
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 1b. AI-powered Target Deadline Suggestion based on requirement selections
  app.post('/api/ai/suggest-deadline', async (req, res) => {
    try {
      const {
        domain,
        currentRole,
        targetRole,
        yearsExperience,
        skills,
        targetSkills,
        rawProblem,
        constraints,
        experienceLevel,
      } = req.body ?? {};

      const ai = getAiClient();
      const skillsList = Array.isArray(skills) ? skills.filter(Boolean).join(', ') : String(skills || '');
      const targetSkillsList = Array.isArray(targetSkills)
        ? targetSkills.filter(Boolean).join(', ')
        : String(targetSkills || '');

      const prompt = `You are a pragmatic execution and career planning strategist. Recommend realistic target deadlines tailored strictly to the user's selected requirements below.

User Requirement Selections:
- Domain: ${domain || 'career'}
- Current Role: ${currentRole || 'Not specified'}
- Target Role / Outcome: ${targetRole || 'Not specified'}
- Years of Experience: ${yearsExperience || 'Not specified'}
- Existing Skills: ${skillsList || 'Not specified'}
- Skills to Master / Gaps: ${targetSkillsList || 'Not specified'}
- Experience Mode: ${experienceLevel || 'beginner'}
- Goal / Problem Statement: ${rawProblem || 'Not specified'}
- Constraints (notice period, hours available, budget, gap, visa): ${constraints || 'Not specified'}

Return JSON with:
1. recommendedDeadline: A concise, crisp timeframe string (e.g. "6 weeks", "30 days", "8 weeks", "3 months") that matches the Balanced option.
2. rationale: 1-2 concrete sentences explaining why this timeframe fits their domain, skill gap, experience level, and constraints.
3. options: Exactly 3 realistic pace options in order:
   - pace: "Accelerated" (aggressive focused sprint)
   - pace: "Balanced" (recommended realistic pace — its timeframe must match recommendedDeadline)
   - pace: "Steady" (sustainable part-time / low-burnout pace)
   Each option needs:
   - pace: "Accelerated" | "Balanced" | "Steady"
   - timeframe: short label like "3 weeks", "6 weeks", "10 weeks"
   - weeklyHours: estimated commitment like "15–20 hrs/wk"
   - summary: 1 crisp sentence explaining what this pace prioritizes.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FREE_LITE_MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'Give realistic, grounded timeline estimates calibrated to actual skill-gap depth and constraints. Never invent fake metrics or fluffy encouragement.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                recommendedDeadline: { type: Type.STRING },
                rationale: { type: Type.STRING },
                options: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      pace: { type: Type.STRING },
                      timeframe: { type: Type.STRING },
                      weeklyHours: { type: Type.STRING },
                      summary: { type: Type.STRING },
                    },
                    required: ['pace', 'timeframe', 'weeklyHours', 'summary'],
                  },
                },
              },
              required: ['recommendedDeadline', 'rationale', 'options'],
            },
          },
        })
      );

      const text = (response.text ?? '{}').trim();
      const parsed = safeParseAiJson(text);
      return res.json(parsed);
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // Helper: extract plain text from a .docx buffer using Node built-in zlib
  async function extractTextFromDocxBuffer(buf: Buffer): Promise<string> {
    const zlib = await import('node:zlib');
    const EOCD_SIG = 0x06054b50;
    const CD_SIG = 0x02014b50;
    const LFH_SIG = 0x04034b50;

    const decodeWordXml = (xml: string) =>
      xml
        .replace(/<w:tab\b[^>]*\/>/g, '\t')
        .replace(/<w:br\b[^>]*\/>/g, '\n')
        .replace(/<\/w:p>/g, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/\n{3,}/g, '\n\n')
        .trim();

    let eocdOffset = -1;
    for (let i = Math.max(0, buf.length - 65557); i <= buf.length - 22; i++) {
      if (buf.readUInt32LE(i) === EOCD_SIG) {
        eocdOffset = i;
      }
    }

    if (eocdOffset >= 0) {
      const cdSize = buf.readUInt32LE(eocdOffset + 12);
      const cdOffset = buf.readUInt32LE(eocdOffset + 16);
      let pos = cdOffset;
      const cdEnd = Math.min(buf.length, cdOffset + cdSize);

      while (pos + 46 <= cdEnd && buf.readUInt32LE(pos) === CD_SIG) {
        const compressionMethod = buf.readUInt16LE(pos + 10);
        const compressedSize = buf.readUInt32LE(pos + 20);
        const nameLen = buf.readUInt16LE(pos + 28);
        const extraLen = buf.readUInt16LE(pos + 30);
        const commentLen = buf.readUInt16LE(pos + 32);
        const localHeaderOffset = buf.readUInt32LE(pos + 42);
        const entryName = buf.toString('utf8', pos + 46, pos + 46 + nameLen);

        if (entryName === 'word/document.xml' && localHeaderOffset + 30 <= buf.length) {
          if (buf.readUInt32LE(localHeaderOffset) === LFH_SIG) {
            const lfhNameLen = buf.readUInt16LE(localHeaderOffset + 26);
            const lfhExtraLen = buf.readUInt16LE(localHeaderOffset + 28);
            const dataStart = localHeaderOffset + 30 + lfhNameLen + lfhExtraLen;
            const slice = buf.subarray(dataStart, dataStart + compressedSize);
            let xml = '';
            if (compressionMethod === 0) {
              xml = slice.toString('utf8');
            } else if (compressionMethod === 8) {
              xml = zlib.inflateRawSync(slice).toString('utf8');
            }
            if (xml) return decodeWordXml(xml);
          }
        }
        pos += 46 + nameLen + extraLen + commentLen;
      }
    }

    // Fallback: scan local file headers if central directory is absent
    let scanPos = 0;
    while (scanPos + 30 <= buf.length && buf.readUInt32LE(scanPos) === LFH_SIG) {
      const compressionMethod = buf.readUInt16LE(scanPos + 8);
      const compressedSize = buf.readUInt32LE(scanPos + 18);
      const nameLen = buf.readUInt16LE(scanPos + 26);
      const extraLen = buf.readUInt16LE(scanPos + 28);
      const entryName = buf.toString('utf8', scanPos + 30, scanPos + 30 + nameLen);
      const dataStart = scanPos + 30 + nameLen + extraLen;
      if (entryName === 'word/document.xml' && compressedSize > 0 && dataStart + compressedSize <= buf.length) {
        const slice = buf.subarray(dataStart, dataStart + compressedSize);
        const xml =
          compressionMethod === 0
            ? slice.toString('utf8')
            : compressionMethod === 8
              ? zlib.inflateRawSync(slice).toString('utf8')
              : '';
        if (xml) return decodeWordXml(xml);
      }
      if (compressedSize === 0) break;
      scanPos = dataStart + compressedSize;
    }
    return '';
  }

  // 1c. Extract clean text + optional structured profile fields from an uploaded Resume or Cover Letter (PDF, DOCX, image, text)
  app.post('/api/ai/extract-document-text', async (req, res) => {
    let directPlainText = '';
    try {
      const { fileName, mimeType, base64Data, extractProfileFields } = req.body ?? {};
      if (!base64Data || typeof base64Data !== 'string') {
        return res.status(400).json({ error: 'Missing file content for extraction.' });
      }
      if (base64Data.length > 6_000_000) {
        return res.status(413).json({ error: 'File is too large. Please upload a file under 4 MB.' });
      }

      const lowerName = typeof fileName === 'string' ? fileName.toLowerCase() : '';
      const isDocx =
        lowerName.endsWith('.docx') ||
        mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
      const isPlainText =
        (typeof mimeType === 'string' && mimeType.startsWith('text/')) ||
        lowerName.endsWith('.txt') ||
        lowerName.endsWith('.md') ||
        lowerName.endsWith('.markdown');

      if (isDocx) {
        try {
          directPlainText = await extractTextFromDocxBuffer(Buffer.from(base64Data, 'base64'));
        } catch {
          directPlainText = '';
        }
        if (!directPlainText) {
          return res.status(400).json({
            error: 'Could not read text from that .docx file. Please try exporting it as PDF or TXT.',
          });
        }
      } else if (isPlainText) {
        directPlainText = Buffer.from(base64Data, 'base64').toString('utf8').trim();
      }

      const safeMime =
        typeof mimeType === 'string' &&
        (mimeType === 'application/pdf' || mimeType.startsWith('image/'))
          ? mimeType
          : 'application/pdf';

      const ai = getAiClient();
      const prompt = extractProfileFields
        ? `Extract the complete, accurate plain text of this document (${fileName || 'resume'}) preserving sections and bullet points. Also extract every profile detail explicitly present in the document (including desiredRole if stated or clearly implied by headline/objective; leave empty strings/arrays for fields not present — never invent details).`
        : `Extract the complete, accurate plain text of this document (${fileName || 'document'}) preserving section headings, dates, and bullet points without omitting or inventing anything.`;

      const requestContents = directPlainText
        ? `${prompt}\n\nDOCUMENT TEXT:\n${directPlainText.slice(0, 32000)}`
        : [
            {
              role: 'user',
              parts: [
                { text: prompt },
                { inlineData: { mimeType: safeMime, data: base64Data } },
              ],
            },
          ];

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FREE_LITE_MODEL_NAME,
          contents: requestContents,
          config: {
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                extractedText: { type: Type.STRING },
                suggestedTitle: { type: Type.STRING },
                parsedProfile: {
                  type: Type.OBJECT,
                  properties: {
                    fullName: { type: Type.STRING },
                    headline: { type: Type.STRING },
                    email: { type: Type.STRING },
                    phone: { type: Type.STRING },
                    location: { type: Type.STRING },
                    linkedinUrl: { type: Type.STRING },
                    githubUrl: { type: Type.STRING },
                    portfolioUrl: { type: Type.STRING },
                    currentRole: { type: Type.STRING },
                    desiredRole: { type: Type.STRING },
                    yearsExperience: { type: Type.STRING },
                    summary: { type: Type.STRING },
                    skills: { type: Type.ARRAY, items: { type: Type.STRING } },
                    certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
                    experiences: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          role: { type: Type.STRING },
                          company: { type: Type.STRING },
                          location: { type: Type.STRING },
                          duration: { type: Type.STRING },
                          highlights: { type: Type.STRING },
                        },
                        required: ['role', 'company', 'location', 'duration', 'highlights'],
                      },
                    },
                    education: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          degree: { type: Type.STRING },
                          institution: { type: Type.STRING },
                          year: { type: Type.STRING },
                          details: { type: Type.STRING },
                        },
                        required: ['degree', 'institution', 'year', 'details'],
                      },
                    },
                  },
                  required: [
                    'fullName',
                    'headline',
                    'email',
                    'phone',
                    'location',
                    'linkedinUrl',
                    'githubUrl',
                    'portfolioUrl',
                    'currentRole',
                    'desiredRole',
                    'yearsExperience',
                    'summary',
                    'skills',
                    'certifications',
                    'experiences',
                    'education',
                  ],
                },
              },
              required: ['extractedText', 'suggestedTitle'],
            },
          },
        })
      );

      const text = (response.text ?? '{}').trim();
      const parsed = safeParseAiJson<Record<string, any>>(text);
      return res.json({
        ...parsed,
        extractedText: parsed.extractedText || directPlainText,
      });
    } catch (err: unknown) {
      if (directPlainText) {
        const cleanFileName =
          typeof req.body?.fileName === 'string'
            ? req.body.fileName.replace(/\.[^.]+$/, '')
            : 'Uploaded Resume';
        const lines = directPlainText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean);
        const emailMatch = directPlainText.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
        const phoneMatch = directPlainText.match(/(?:\+?\d[\d\s().-]{7,}\d)/);
        const linkedinMatch = directPlainText.match(/https?:\/\/(?:www\.)?linkedin\.com\/[^\s)]+/i);
        const githubMatch = directPlainText.match(/https?:\/\/(?:www\.)?github\.com\/[^\s)]+/i);
        const yearsMatch = directPlainText.match(/(\d+\+?\s*(?:years?|yrs?))\s+(?:of\s+)?(?:experience|exp)/i);
        const commonSkills = [
          'Python', 'TypeScript', 'JavaScript', 'React', 'Node.js', 'FastAPI', 'SQL',
          'PostgreSQL', 'Docker', 'Kubernetes', 'AWS', 'GCP', 'Azure', 'UiPath', 'RPA',
          'LangChain', 'LLM', 'RAG', 'Git', 'CI/CD', 'REST APIs', 'Java', 'Go', 'Terraform',
        ];
        const lowerText = directPlainText.toLowerCase();
        const foundSkills = commonSkills.filter((sk) => lowerText.includes(sk.toLowerCase()));
        return res.json({
          extractedText: directPlainText,
          suggestedTitle: cleanFileName,
          ...(req.body?.extractProfileFields
            ? {
                parsedProfile: {
                  fullName: lines[0] && lines[0].length < 60 && !lines[0].includes('@') ? lines[0] : '',
                  headline: '',
                  email: emailMatch ? emailMatch[0] : '',
                  phone: phoneMatch ? phoneMatch[0].trim() : '',
                  location: '',
                  linkedinUrl: linkedinMatch ? linkedinMatch[0] : '',
                  githubUrl: githubMatch ? githubMatch[0] : '',
                  portfolioUrl: '',
                  currentRole: '',
                  desiredRole: '',
                  yearsExperience: yearsMatch ? yearsMatch[1] : '',
                  summary: '',
                  skills: foundSkills,
                  certifications: [],
                  experiences: [],
                  education: [],
                },
              }
            : {}),
        });
      }
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 1d. Optimize User Profile, Resume & Cover Letter against Desired Role using Institutional Standards
  app.post('/api/ai/optimize-profile-resume', async (req, res) => {
    try {
      const {
        desiredRole,
        resumeText,
        coverLetterText,
        profileDetails,
        coachTone,
      } = req.body ?? {};

      const cleanDesiredRole = String(desiredRole || profileDetails?.desiredRole || '').trim();
      const cleanResume = String(resumeText || '').trim();
      const cleanCoverLetter = String(coverLetterText || '').trim();

      if (!cleanDesiredRole) {
        return res.status(400).json({ error: 'Please specify a Desired Role to optimize toward.' });
      }
      if (!cleanResume && !profileDetails?.summary && !(profileDetails?.experiences?.length > 0)) {
        return res.status(400).json({
          error: 'Please add a resume or fill in your profile details before running optimization.',
        });
      }

      const lexiconAudit = analyzeCareerTextWithLexicon(
        [cleanResume, cleanCoverLetter, profileDetails?.summary || ''].filter(Boolean).join('\n'),
        cleanDesiredRole
      );
      const lexiconGuidance = buildAiPromptLexiconContext({ targetRole: cleanDesiredRole });

      const ai = getAiClient();
      const prompt = `Analyze this candidate's Profile, Resume, and Cover Letter against their Desired Role using recognized global institutional career & competency standards:
- Harvard Office of Career Services (OCS) Resume & Action-Verb Guidelines
- O*NET (U.S. Dept. of Labor) Occupational Competency Taxonomy
- World Economic Forum (WEF) Future of Jobs Skills Taxonomy
- IEEE / ACM / ISO Industry Competency Standards
- SHRM / PMI Global HR & Delivery Competency Frameworks

${lexiconGuidance}

LOCAL LEXICON DIAGNOSTIC SNAPSHOT:
- Strong Action Verbs Already Detected: ${lexiconAudit.strongVerbsFound.slice(0, 12).map((v) => v.verb).join(', ') || 'Few/none'}
- Weak/Passive Phrases Flagged: ${lexiconAudit.weakOpenersFound.map((w) => `"${w.weakPhrase.trim()}"`).join(', ') || 'None'}
- Clichés Flagged: ${lexiconAudit.clichesFound.map((c) => `"${c.phrase}"`).join(', ') || 'None'}
- Quantified Statements Ratio: ${lexiconAudit.metricRatioPct}% (${lexiconAudit.quantifiedLineCount}/${lexiconAudit.lineCount} lines)

Desired Role: ${cleanDesiredRole}

User Profile Snapshot:
${JSON.stringify(profileDetails || {}, null, 2).slice(0, 6000)}

Primary Resume Content:
"""
${cleanResume.slice(0, 12000) || '(No resume text provided — evaluate from profile snapshot)'}
"""

Cover Letter Content:
"""
${cleanCoverLetter.slice(0, 5000) || '(No cover letter provided)'}
"""

Deliver strictly grounded, truthful optimization guidance (NEVER invent fake employers, degrees, or fabricated metrics — use "[X%]" placeholders when suggesting metric additions):
1. overallMatchScore: integer 0–100 assessing current readiness & positioning for "${cleanDesiredRole}".
2. executiveVerdict: 2-3 sharp sentences explaining how hiring managers & ATS systems currently perceive this profile.
3. roleAlignmentStrengths: 4 concrete strengths already evidenced in their background.
4. criticalGaps: 4-5 specific gaps (missing keywords, unquantified bullets, positioning mismatches, or structural issues).
5. suggestedHeadline: 1 high-impact LinkedIn/Profile headline tailored to "${cleanDesiredRole}".
6. suggestedSummary: crisp 3-sentence professional summary grounded strictly in their real background.
7. suggestedSkillsToAdd: 6-10 role-relevant skills to verify and highlight (prioritizing skills adjacent to their real background).
8. profileActionItems: 4-5 prioritized actions ({ area, recommendation, priority: 'high' | 'medium' | 'low' }).
9. resumeBulletRewrites: 3-4 concrete before-and-after bullet improvements ({ original, improved, principle }) following Harvard OCS Action-Verb + Context + Quantified Impact standards.
10. coverLetterFeedback: 3-4 targeted cover letter suggestions (or a sharp 3-point blueprint if no cover letter was attached).
11. institutionalKeywords: 10-14 high-signal keywords for "${cleanDesiredRole}" citing exact authoritative sources (e.g., "Harvard OCS Action-Verb Guide", "O*NET Occupational Taxonomy", "World Economic Forum Skills Taxonomy", "IEEE/ACM Computing Standards", "SHRM Competency Model"). Mark alreadyPresent accurately by checking the resume/profile text.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FREE_LITE_MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction: `${coachTonePrompt(coachTone || 'strategist')} Ground every recommendation in the user's real background and legitimate institutional career frameworks. Never fabricate credentials.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                overallMatchScore: { type: Type.INTEGER },
                executiveVerdict: { type: Type.STRING },
                roleAlignmentStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                criticalGaps: { type: Type.ARRAY, items: { type: Type.STRING } },
                suggestedHeadline: { type: Type.STRING },
                suggestedSummary: { type: Type.STRING },
                suggestedSkillsToAdd: { type: Type.ARRAY, items: { type: Type.STRING } },
                profileActionItems: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      area: { type: Type.STRING },
                      recommendation: { type: Type.STRING },
                      priority: { type: Type.STRING },
                    },
                    required: ['area', 'recommendation', 'priority'],
                  },
                },
                resumeBulletRewrites: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      original: { type: Type.STRING },
                      improved: { type: Type.STRING },
                      principle: { type: Type.STRING },
                    },
                    required: ['original', 'improved', 'principle'],
                  },
                },
                coverLetterFeedback: { type: Type.ARRAY, items: { type: Type.STRING } },
                institutionalKeywords: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      keyword: { type: Type.STRING },
                      category: { type: Type.STRING },
                      source: { type: Type.STRING },
                      whyItMatters: { type: Type.STRING },
                      alreadyPresent: { type: Type.BOOLEAN },
                    },
                    required: ['keyword', 'category', 'source', 'whyItMatters', 'alreadyPresent'],
                  },
                },
              },
              required: [
                'overallMatchScore',
                'executiveVerdict',
                'roleAlignmentStrengths',
                'criticalGaps',
                'suggestedHeadline',
                'suggestedSummary',
                'suggestedSkillsToAdd',
                'profileActionItems',
                'resumeBulletRewrites',
                'coverLetterFeedback',
                'institutionalKeywords',
              ],
            },
          },
        })
      );

      const text = (response.text ?? '{}').trim();
      const parsed = safeParseAiJson(text);
      return res.json(parsed);
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 1e. AI Resume Builder tailored to Job Description + Legitimate Institutional Keyword Frameworks
  app.post('/api/ai/build-tailored-resume', async (req, res) => {
    try {
      const {
        targetRole,
        companyName,
        jobDescription,
        baseResumeText,
        profileDetails,
        institutions,
        templateStyle,
        targetCountry,
        countryFormatId,
        countryFormatName,
        countryFormatGuidelines,
        customKeywords,
      } = req.body ?? {};

      const cleanJd = String(jobDescription || '').trim();
      const cleanRole = String(targetRole || profileDetails?.desiredRole || '').trim();
      const cleanBaseResume = String(baseResumeText || '').trim();
      const cleanCountry = String(targetCountry || '').trim().slice(0, 120);
      const cleanFormatName = String(countryFormatName || '').trim().slice(0, 140);
      const cleanFormatId = String(countryFormatId || '').trim().slice(0, 80);
      const cleanCountryRules = String(countryFormatGuidelines || '').trim().slice(0, 2400);

      if (!cleanJd && !cleanRole) {
        return res.status(400).json({
          error: 'Please provide a Job Description or Desired Role to tailor your resume.',
        });
      }
      if (
        !cleanBaseResume &&
        !profileDetails?.fullName &&
        !(profileDetails?.experiences?.length > 0) &&
        !(profileDetails?.skills?.length > 0)
      ) {
        return res.status(400).json({
          error: 'Please fill in your Career Profile or select/paste a base resume first.',
        });
      }

      const selectedInstitutions: string[] =
        Array.isArray(institutions) && institutions.length > 0
          ? institutions
          : [
              'Harvard Office of Career Services (OCS)',
              'O*NET Occupational Taxonomy',
              'World Economic Forum (WEF) Skills Taxonomy',
            ];

      const lexiconGuidance = buildAiPromptLexiconContext({ targetRole: cleanRole });
      const ai = getAiClient();
      const countryComplianceBlock = cleanCountryRules
        ? `\nTarget Country & Institutional Resume Format Standard:\n${cleanCountryRules}\n`
        : cleanCountry || cleanFormatName
          ? `\nTarget Country: ${cleanCountry || 'Global / Remote'}\nSelected Resume Format: ${cleanFormatName || cleanFormatId || templateStyle || 'harvard-classic'}\n`
          : '';
      const prompt = `You are an elite Executive Career Architect and ATS Resume Engineer. Build a complete, ATS-optimized, strictly truthful resume/CV tailored to the target Job Description, target country/location, and selected authoritative institutional format.

${lexiconGuidance}

Selected Legitimate Institutional Standards & Keyword Taxonomies:
${selectedInstitutions.map((inst) => `- ${inst}`).join('\n')}
${countryComplianceBlock}
Target Role: ${cleanRole || 'Inferred from Job Description'}
Target Company: ${companyName || 'Not specified'}
Target Location / Country: ${cleanCountry || 'Global / Remote'}
Resume Style Template: ${cleanFormatName || templateStyle || 'harvard-classic'}
Extra User Keywords to Include (if truthful): ${Array.isArray(customKeywords) ? customKeywords.join(', ') : customKeywords || 'None'}

Target Job Description:
"""
${cleanJd.slice(0, 10000) || '(Tailor to target role and selected institutional competency frameworks)'}
"""

Candidate Structured Profile:
${JSON.stringify(profileDetails || {}, null, 2).slice(0, 6000)}

Candidate Base Resume:
"""
${cleanBaseResume.slice(0, 12000) || '(Use structured profile details above)'}
"""

CRITICAL TRUTHFULNESS & COUNTRY-COMPLIANCE RULES:
1. NEVER fabricate employers, job titles, degrees, dates, certifications, visas, nationalities, or fake metrics. Only use facts from the Candidate Profile and Base Resume.
2. Follow the selected country's English spelling variant (e.g., British/ANZ English for UK, Ireland, Australia, New Zealand; US English for United States), date formatting (e.g., MM/YYYY gap-free for Germany/Switzerland/Europass; strictly uniform YYYY/MM for Japan), and local document terminology (Resume vs CV vs Lebenslauf vs Shokumu Keirekisho).
3. Strictly respect personal data & anti-discrimination compliance: for photo-free markets (US, Canada, UK, Ireland, Australia, New Zealand, Singapore, India MNC, Brazil), NEVER include DOB, age, gender, marital status, race, NRIC/SIN/CPF, or photo placeholders. For markets where visa status, CEFR/JLPT language levels, or referees are standard (EU/Germany/Switzerland/UAE/Japan/Australia/NZ), include ONLY truthful facts from the profile or concise bracketed cues like "[Add CEFR level, e.g., B2]" or "Referees available upon request".
4. Lead every bullet with a strong action verb, show scope/tools, and quantify impact (if an impact metric is missing from source text, insert a bracketed cue like "[Add metric: e.g., X% reduction]" rather than inventing a fake number).
5. Weave exact high-value keywords from the Job Description AND the selected authoritative institutional standards naturally into the Summary, Core Skills, and Experience bullets where honestly supported by the candidate's background.
6. For important JD or institutional keywords that are NOT evidenced in the candidate's real background, DO NOT falsely claim them—list them in missingJdKeywords with honest guidance on how to bridge or verify them.
7. Produce concise structured JSON sections preserving 100% factual accuracy.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FREE_LITE_MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'Build crisp, single-column ATS-gold resumes and CVs adhering to the selected country hiring standard and institutional frameworks (Harvard MCS, Cambridge Careers, Oxford, Stanford, Europass, Make it in Germany, SEEK, MyCareersFuture, LinkedIn). Preserve 100% factual integrity.',
            maxOutputTokens: 2800,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                atsMatchBefore: { type: Type.INTEGER },
                atsMatchAfter: { type: Type.INTEGER },
                summaryOfChanges: { type: Type.ARRAY, items: { type: Type.STRING } },
                appliedKeywords: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      keyword: { type: Type.STRING },
                      source: { type: Type.STRING },
                      whereUsed: { type: Type.STRING },
                    },
                    required: ['keyword', 'source', 'whereUsed'],
                  },
                },
                missingJdKeywords: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      keyword: { type: Type.STRING },
                      source: { type: Type.STRING },
                      guidance: { type: Type.STRING },
                    },
                    required: ['keyword', 'source', 'guidance'],
                  },
                },
                structured: {
                  type: Type.OBJECT,
                  properties: {
                    fullName: { type: Type.STRING },
                    headline: { type: Type.STRING },
                    contactLine: { type: Type.STRING },
                    summary: { type: Type.STRING },
                    coreSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                    experience: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          role: { type: Type.STRING },
                          company: { type: Type.STRING },
                          location: { type: Type.STRING },
                          duration: { type: Type.STRING },
                          bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                        },
                        required: ['role', 'company', 'location', 'duration', 'bullets'],
                      },
                    },
                    education: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          degree: { type: Type.STRING },
                          institution: { type: Type.STRING },
                          year: { type: Type.STRING },
                          details: { type: Type.STRING },
                        },
                        required: ['degree', 'institution', 'year', 'details'],
                      },
                    },
                    projectsAndCertifications: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: [
                    'fullName',
                    'headline',
                    'contactLine',
                    'summary',
                    'coreSkills',
                    'experience',
                    'education',
                    'projectsAndCertifications',
                  ],
                },
              },
              required: [
                'title',
                'atsMatchBefore',
                'atsMatchAfter',
                'summaryOfChanges',
                'appliedKeywords',
                'missingJdKeywords',
                'structured',
              ],
            },
          },
        })
      );

      const text = (response.text ?? '{}').trim();
      const parsed = safeParseAiJson<Record<string, any>>(text);
      const st = parsed.structured || {};
      const expMd = Array.isArray(st.experience)
        ? st.experience
            .map(
              (ex: any) =>
                `### ${ex.role || ''} — ${ex.company || ''}${ex.location ? ` (${ex.location})` : ''}${ex.duration ? ` | ${ex.duration}` : ''}\n${Array.isArray(ex.bullets) ? ex.bullets.map((b: string) => `- ${b}`).join('\n') : ''}`
            )
            .join('\n\n')
        : '';
      const eduMd = Array.isArray(st.education)
        ? st.education
            .map(
              (ed: any) =>
                `- **${ed.degree || ''}**, ${ed.institution || ''}${ed.year ? ` (${ed.year})` : ''}${ed.details ? ` — ${ed.details}` : ''}`
            )
            .join('\n')
        : '';
      const synthesizedMd = [
        st.fullName ? `# ${st.fullName}` : '',
        st.headline ? `**${st.headline}**` : '',
        st.contactLine || '',
        st.summary ? `## Professional Summary\n${st.summary}` : '',
        Array.isArray(st.coreSkills) && st.coreSkills.length > 0
          ? `## Core Skills\n${st.coreSkills.join(' · ')}`
          : '',
        expMd ? `## Experience\n${expMd}` : '',
        eduMd ? `## Education\n${eduMd}` : '',
        Array.isArray(st.projectsAndCertifications) && st.projectsAndCertifications.length > 0
          ? `## Projects & Certifications\n${st.projectsAndCertifications.map((p: string) => `- ${p}`).join('\n')}`
          : '',
      ]
        .filter(Boolean)
        .join('\n\n');
      const markdownContent = String(parsed.markdownContent || synthesizedMd).trim();
      return res.json({
        ...parsed,
        markdownContent,
      });
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // Helper to count words accurately server-side
  const countWordsExact = (val: unknown): number => {
    if (typeof val !== 'string') return 0;
    const cleaned = val
      .replace(/[#*_`>|~]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned ? cleaned.split(' ').length : 0;
  };

  // 1f. Dynamic Country-Tailored Resume (500-600w) & Static General Portal Resume (<=590w)
  app.post('/api/ai/build-dynamic-static-resume', async (req, res) => {
    try {
      const { mode, oldCvText, jobDescription, targetCountry, targetRole, profileDetails } =
        req.body ?? {};
      const cleanMode = mode === 'static' ? 'static' : 'dynamic';
      const cleanCv = String(oldCvText || '').trim();
      const cleanJd = String(jobDescription || '').trim();
      const cleanCountry = String(targetCountry || 'EU (Default Clean EU Style)').trim();
      const cleanRole = String(targetRole || profileDetails?.desiredRole || '').trim();

      if (!cleanCv && !profileDetails?.fullName && !(profileDetails?.experiences?.length > 0)) {
        return res.status(400).json({
          error: 'Please paste your existing CV or fill in your Career Profile details first.',
        });
      }
      if (cleanMode === 'dynamic' && !cleanJd && !cleanRole) {
        return res.status(400).json({
          error: 'Dynamic mode requires a Job Description or target role.',
        });
      }

      const lexiconGuidance = buildAiPromptLexiconContext({
        targetRole: cleanRole,
        regionHint: cleanCountry,
        includeRegionalRules: cleanMode === 'dynamic',
      });
      const ai = getAiClient();
      const prompt =
        cleanMode === 'dynamic'
          ? `You are a senior international hiring specialist and ATS resume strategist.
${lexiconGuidance}

Follow this exact 3-step workflow:
Step 1: Read and understand the candidate's OLD CV / Profile below without fabricating any employers, dates, degrees, or unrealistic metrics.
Step 2: Study the Job Description (JD) and extract high-weightage keywords, tools, responsibilities, and soft skills.
Step 3: Write a clean, ATS-optimized, human-sounding resume tailored for Target Country: ${cleanCountry} (if unlisted, follow that country's common style; when unsure default to a clean EU-style resume).

STRICT RULES & WORD BUDGETS (Target Total: 500–600 words):
1. Contact Information: Full name, phone, email, LinkedIn profile, current location (City, Country). No photos, no tables, no icons.
2. Professional Summary (MAX 50 words): X years of experience in domain; skilled in 3 top JD skills; delivered quantifiable result at last company; MUST end with "Open to relocation."
3. Work Experience (MAX 350 words): Reverse chronological order. Latest role: 5–6 outcome bullets. Earlier roles: 3–4 concise points. Every bullet follows Action -> Skill -> Result. At least 50% of bullets MUST include numbers/metrics. If exact numbers are missing in source CV, use conservative phrasing ("approximately", "around", "over", "more than") — never invent unrealistic numbers.
4. Skills (MAX 50 words): Technical + soft skills from JD, comma-separated, no generic fluff.
5. Education (MAX 50 words): Degree, institution, location, dates in MM/YYYY format.
6. Certifications & Training (MAX 50 words): Issuing org + date (if not certified, write "XYZ trained").
7. Optional Add-Ons (MAX 50 words): Relevant awards, projects with links, or languages only if relevant.
8. Perform a strict Grammar, Spelling, and Human-Tone check: simple, confident, collaborative, zero AI clichés.

Target Role: ${cleanRole || 'Inferred from JD'}
Target Country: ${cleanCountry}

OLD CV:
"""
${cleanCv.slice(0, 12000) || JSON.stringify(profileDetails || {}, null, 2).slice(0, 6000)}
"""

JOB DESCRIPTION:
"""
${cleanJd.slice(0, 10000) || '(Use Target Role hiring patterns for ' + cleanCountry + ')'}
"""`
          : `You are an expert international ATS resume architect. Create a ONE-TIME GENERAL (STATIC) RESUME designed for LinkedIn and global job portals (NOT tailored to a single JD), targeting roles across APAC (India, Singapore, Australia), EMEA (Germany, UK, Netherlands, UAE), and US/Canada.

STRICT RULES & WORD BUDGETS (MUST stay under 590 words total):
1. Research & include 15–25 high-frequency industry keywords matching the candidate's real domain, tools, and target role.
2. Professional Summary (40–50 words): Broad, confident, international tone, clearly indicating openness to relocation/remote opportunities.
3. Work Experience (MAX 350 words): Reverse chronological, 4–5 bullets for latest role, 3–4 for previous roles. Every bullet follows Action -> Skill -> Outcome. At least 40–50% of bullets contain realistic metrics using "approximately", "around", "over", or "more than" where source numbers aren't exact.
4. Skills (40–50 words): Dedicated ATS-scannable technical + domain + soft skills section.
5. Education (MAX 50 words): Degree, institution, dates (MM/YYYY).
6. Certifications & Training (MAX 50 words) + Optional Add-Ons (MAX 40 words).
7. Clean single-column ATS format (no tables, no images, no URLs inside bullets, no columns). Run full Grammar, Spelling, and Human-Tone check.

Target Role / Domain: ${cleanRole || 'Software / Cloud / AI Engineer'}

OLD CV / PROFILE:
"""
${cleanCv.slice(0, 12000) || JSON.stringify(profileDetails || {}, null, 2).slice(0, 6000)}
"""`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FREE_LITE_MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'Produce concise, 100% ATS-safe, human-sounding resumes strictly obeying section word budgets. Never fabricate employment history.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                modeLabel: { type: Type.STRING },
                targetCountryUsed: { type: Type.STRING },
                contactInfo: { type: Type.STRING },
                professionalSummary: { type: Type.STRING },
                workExperienceText: { type: Type.STRING },
                projectsText: { type: Type.STRING },
                skillsText: { type: Type.STRING },
                certificationsText: { type: Type.STRING },
                educationText: { type: Type.STRING },
                optionalAddOnsText: { type: Type.STRING },
                extractedKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
                quantifiedBulletsPct: { type: Type.INTEGER },
                grammarAndToneNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'modeLabel',
                'targetCountryUsed',
                'contactInfo',
                'professionalSummary',
                'workExperienceText',
                'projectsText',
                'skillsText',
                'certificationsText',
                'educationText',
                'optionalAddOnsText',
                'extractedKeywords',
                'quantifiedBulletsPct',
                'grammarAndToneNotes',
              ],
            },
          },
        })
      );

      const parsed = safeParseAiJson<Record<string, any>>(response.text ?? '{}');
      const synthesizedMarkdown = [
        parsed.contactInfo ? `${parsed.contactInfo}` : '',
        parsed.professionalSummary ? `## Professional Summary\n${parsed.professionalSummary}` : '',
        parsed.workExperienceText ? `## Work Experience\n${parsed.workExperienceText}` : '',
        parsed.projectsText ? `## Projects\n${parsed.projectsText}` : '',
        parsed.skillsText ? `## Skills\n${parsed.skillsText}` : '',
        parsed.certificationsText ? `## Certifications & Training\n${parsed.certificationsText}` : '',
        parsed.educationText ? `## Education\n${parsed.educationText}` : '',
        parsed.optionalAddOnsText ? `## Additional Highlights\n${parsed.optionalAddOnsText}` : '',
      ]
        .filter((s) => s && s.trim())
        .join('\n\n');
      const markdownResume = String(parsed.markdownResume || synthesizedMarkdown).trim();

      const sectionWordCounts = {
        contactInfo: countWordsExact(parsed.contactInfo),
        professionalSummary: countWordsExact(parsed.professionalSummary),
        workExperience: countWordsExact(parsed.workExperienceText),
        projects: countWordsExact(parsed.projectsText),
        skills: countWordsExact(parsed.skillsText),
        certifications: countWordsExact(parsed.certificationsText),
        education: countWordsExact(parsed.educationText),
        optionalAddOns: countWordsExact(parsed.optionalAddOnsText),
      };
      const totalWordCount =
        Object.values(sectionWordCounts).reduce((a, b) => a + b, 0) ||
        countWordsExact(markdownResume);

      return res.json({
        ...parsed,
        markdownResume,
        mode: cleanMode,
        sectionWordCounts,
        totalWordCount,
        withinTargetBudget:
          cleanMode === 'dynamic'
            ? totalWordCount >= 420 && totalWordCount <= 650
            : totalWordCount >= 350 && totalWordCount <= 600,
      });
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 1g. XYZ Method Cover Letter Generator (220-250 words)
  app.post('/api/ai/generate-xyz-cover-letter', async (req, res) => {
    try {
      const { resumeText, jobDescription, targetRole, companyName, targetCountry, profileDetails } =
        req.body ?? {};
      const cleanResume = String(resumeText || '').trim();
      const cleanJd = String(jobDescription || '').trim();
      const cleanRole = String(targetRole || profileDetails?.desiredRole || '').trim();

      if (!cleanResume && !profileDetails?.fullName) {
        return res.status(400).json({
          error: 'Please paste your resume or fill in your Career Profile first.',
        });
      }

      const lexiconGuidance = buildAiPromptLexiconContext({
        targetRole: cleanRole,
        regionHint: String(targetCountry || ''),
        includeRegionalRules: Boolean(targetCountry),
      });
      const ai = getAiClient();
      const prompt = `Write a concise, genuine, human-sounding Cover Letter using the XYZ Method:
- X = What you did
- Y = How you did it
- Z = Measurable result

${lexiconGuidance}

STRICT RULES:
1. Total length MUST be 220–250 words.
2. Include a clear 2-sentence opening explaining why this role at ${companyName || 'the company'} aligns with the candidate's experience.
3. Include 2–3 short, sharp XYZ bullet points showing real accomplishments from the resume.
4. Clearly mention openness to relocation (${targetCountry ? `including ${targetCountry}` : 'internationally / locally'}).
5. Natural, confident, humble human tone — STRICTLY AVOID robotic clichés ("hardworking", "go-getter", "passionate self-starter", "think outside the box", "synergy", "hit the ground running").
6. Never invent fake achievements or companies.

Target Role: ${cleanRole || 'Target Role'}
Company: ${companyName || 'Hiring Team'}
Target Country: ${targetCountry || 'International / Local'}

Candidate Resume / Profile:
"""
${cleanResume.slice(0, 9000) || JSON.stringify(profileDetails || {}, null, 2).slice(0, 5000)}
"""

Job Description:
"""
${cleanJd.slice(0, 8000) || '(Align with Target Role above)'}
"""`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FREE_LITE_MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'Write natural, concise 220-250 word XYZ-method cover letters with zero corporate clichés.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                subjectLine: { type: Type.STRING },
                coverLetterText: { type: Type.STRING },
                xyzHighlights: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      xWhat: { type: Type.STRING },
                      yHow: { type: Type.STRING },
                      zResult: { type: Type.STRING },
                    },
                    required: ['xWhat', 'yHow', 'zResult'],
                  },
                },
                clichesAvoided: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['subjectLine', 'coverLetterText', 'xyzHighlights', 'clichesAvoided'],
            },
          },
        })
      );

      const parsed = safeParseAiJson<Record<string, any>>(response.text ?? '{}');
      const wordCount = countWordsExact(parsed.coverLetterText);
      return res.json({
        ...parsed,
        wordCount,
        withinBudget: wordCount >= 195 && wordCount <= 275,
      });
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 1h. LinkedIn 12-Step Audit Studio & 70-20-10 Post Generator
  app.post('/api/ai/linkedin-studio', async (req, res) => {
    try {
      const { action, resumeText, targetRole, techStack, postPillar, postTopic, profileDetails } =
        req.body ?? {};
      const cleanAction = action === 'post-writer' ? 'post-writer' : 'profile-pack';
      const cleanRole = String(targetRole || profileDetails?.desiredRole || 'Cloud & AI Engineer').trim();
      const cleanStack = String(
        techStack || (Array.isArray(profileDetails?.skills) ? profileDetails.skills.slice(0, 6).join(', ') : '')
      ).trim();

      const ai = getAiClient();

      if (cleanAction === 'post-writer') {
        const pillarDesc =
          postPillar === '20-engagement'
            ? '20% Engagement & Community (thoughtful industry question, poll idea, or practical tradeoff debate)'
            : postPillar === '10-wins'
              ? '10% Personal Wins & Milestones (humble, transparent story of a project shipped, cert earned, or lesson learned)'
              : '70% Expertise & Learning (clear hands-on lesson, architecture takeaway, or production troubleshooting tip)';

        const postLexicon = buildAiPromptLexiconContext({ targetRole: cleanRole });
        const prompt = `Write a high-value, human-sounding LinkedIn post (200–300 words) for a ${cleanRole}.
Content Pillar (70-20-10 Framework): ${pillarDesc}
Tech Stack / Domain: ${cleanStack || cleanRole}
Topic / Angle: ${String(postTopic || 'Real-world production lesson and practical architecture takeaway').trim()}
${postLexicon}

Rules:
- Hook in the first 2 lines (curious, specific, zero clickbait).
- Short scannable paragraphs or 3–4 crisp bullets.
- End with 1 genuine conversation-starting question + 3–5 focused hashtags.
- Sound like an experienced practitioner sharing a real insight — zero banned AI clichés or empty hype.`;

        const response = await generateWithRetry(() =>
          ai.models.generateContent({
            model: FREE_LITE_MODEL_NAME,
            contents: prompt,
            config: {
              systemInstruction: 'Write concise, authentic 200-300 word LinkedIn posts following the 70-20-10 rule.',
              responseMimeType: 'application/json',
              responseSchema: {
                type: Type.OBJECT,
                properties: {
                  hookLine: { type: Type.STRING },
                  postContent: { type: Type.STRING },
                  hashtags: { type: Type.ARRAY, items: { type: Type.STRING } },
                  bestPostingTip: { type: Type.STRING },
                },
                required: ['hookLine', 'postContent', 'hashtags', 'bestPostingTip'],
              },
            },
          })
        );

        const parsed = safeParseAiJson<Record<string, any>>(response.text ?? '{}');
        return res.json({
          action: 'post-writer',
          ...parsed,
          wordCount: countWordsExact(parsed.postContent),
        });
      }

      // Default: profile-pack (Headline + 150-200w About + Experience Impact Bullets + Banner Hooks)
      const linkedinLexicon = buildAiPromptLexiconContext({ targetRole: cleanRole });
      const prompt = `Generate a high-converting LinkedIn Profile Upgrade Pack based on the 12-Step LinkedIn Self-Audit methodology.
Target Role: ${cleanRole}
Core Tech Stack: ${cleanStack || 'Modern Cloud, Automation, AI'}
${linkedinLexicon}
Resume / Profile Background:
"""
${String(resumeText || '').slice(0, 8000) || JSON.stringify(profileDetails || {}, null, 2).slice(0, 5000)}
"""

Deliver:
1. headline: Formula "[Target Role] | [Top 3–4 Technologies] | [Quantified Impact Value]" (max 210 chars).
2. aboutSection: 150–200 words, first-person human voice covering who you are, what problems you solve, top technical strengths, measurable proof, and clear call-to-action ("Open to roles & relocation").
3. experienceBullets: 4 crisp impact bullets (Action -> Skill -> Result) ready to paste under the latest LinkedIn role.
4. bannerHooks: 3 short plug-and-play LinkedIn banner taglines (under 10 words each).
5. networkingMessage: A respectful 3-sentence recruiter/peer connection note.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FREE_LITE_MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'Craft crisp, recruiter-searchable LinkedIn profile copy strictly grounded in the candidate background.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                headline: { type: Type.STRING },
                aboutSection: { type: Type.STRING },
                experienceBullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                bannerHooks: { type: Type.ARRAY, items: { type: Type.STRING } },
                networkingMessage: { type: Type.STRING },
              },
              required: [
                'headline',
                'aboutSection',
                'experienceBullets',
                'bannerHooks',
                'networkingMessage',
              ],
            },
          },
        })
      );

      const parsed = safeParseAiJson<Record<string, any>>(response.text ?? '{}');
      return res.json({
        action: 'profile-pack',
        ...parsed,
        aboutWordCount: countWordsExact(parsed.aboutSection),
      });
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 1i. Global Career & Future Skills Advisor (<= 600 words, WEF 2025 / WEF 2027 availability transparency / Layoffs.fyi)
  app.post('/api/ai/future-skills-advisor', async (req, res) => {
    try {
      const { domain, yearsExperience, coreSkills, targetMarket } = req.body ?? {};
      const cleanDomain = String(domain || '').trim();
      const cleanYears = String(yearsExperience || '').trim();
      const cleanSkills: string[] = Array.isArray(coreSkills)
        ? coreSkills.map((s) => String(s).trim()).filter(Boolean)
        : String(coreSkills || '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);

      if (!cleanDomain || cleanSkills.length === 0) {
        return res.status(400).json({
          error: 'Please enter your current IT domain and at least 1 core technical skill.',
        });
      }

      const ai = getAiClient();
      const prompt = `You are a Global Career & Future Skills Advisor specializing in IT, Cloud, Infrastructure, Software Engineering, and AI Transformation.

Analyze this candidate profile:
- Current IT Domain: ${cleanDomain}
- Years of Experience: ${cleanYears || 'Not specified'}
- Top Core Technical Skills: ${cleanSkills.join(', ')}
- Target Market: ${targetMarket || 'Global (EU, APAC, US, India)'}

Benchmark Sources to Compare & Reference Honestly:
1. WEF Future of Jobs Report 2025 (https://www.weforum.org/publications/the-future-of-jobs-report-2025) — published dataset showing AI/Big Data, Networks & Cybersecurity, Technological Literacy, Resilience, and Analytical Thinking among the fastest-growing skills through 2030.
2. WEF Future of Jobs Report 2027 (https://www.weforum.org/publications/the-future-of-jobs-report-2027) — IMPORTANT TRANSPARENCY RULE: Explicitly state in sourceStatusNote that WEF Future of Jobs is published biennially and the 2027 edition is not yet published as verified data; never fabricate 2027 statistics—clearly separate published 2025/historical data from 2027–2030 strategic projections!
3. Global Tech Layoff Trends (https://layoffs.fyi/) — historical consolidation of routine support/manual ops roles vs. sustained hiring for AI reliability, cloud security, and forward-deployed engineering.
4. Current global market demand for automation, AI evaluation, FinOps, and platform architecture.

STRICT OUTPUT RULES:
- Keep the ENTIRE combined report concise, practical, and under 600 words total!
- Strictly separate "Published Data" vs "Projection / Strategy" in futureDirection.
- Deliver all 6 required sections:
  1. futureDirection: Exactly 5 short, specific insights on how this domain will evolve over 3–5 years.
  2. currentSkillRelevance: Evaluate EVERY core skill listed by the candidate with relevance ("High", "Medium", or "Low") and a 1-sentence reason.
  3. futureSkillsTable: 6–8 prioritized future skills across categories ("Technical", "AI-Related", "Soft Skill") and priorities ("Must Learn Now", "Learn Next", "Good to Have") with concise whyItMatters.
  4. aiAdvantage: Exactly 3 practical ways to use AI in daily work right now to become 2–3x more productive.
  5. humanAdvantage: Exactly 3 uniquely human areas AI cannot replace in this domain.
  6. emergingRoles: Exactly 3 high-growth emerging roles (e.g., Forward Deployed Engineer, AI Evals Engineer, Agentic Systems Architect, AI FinOps SRE, Sovereign AI Governance Engineer, or domain-native equivalents) + top3Priorities (exact 3 starting steps).`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FREE_LITE_MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'Act as a rigorous, transparent Global Career & Future Skills Advisor. Never invent unpublished 2027 report figures; separate verified published trends from strategic projections. Keep total output under 600 words.',
            maxOutputTokens: 2800,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                sourceStatusNote: { type: Type.STRING },
                futureDirection: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      insight: { type: Type.STRING },
                      evidenceBasis: { type: Type.STRING },
                    },
                    required: ['insight', 'evidenceBasis'],
                  },
                },
                currentSkillRelevance: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      skill: { type: Type.STRING },
                      relevance: { type: Type.STRING },
                      reason: { type: Type.STRING },
                    },
                    required: ['skill', 'relevance', 'reason'],
                  },
                },
                futureSkillsTable: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      skill: { type: Type.STRING },
                      category: { type: Type.STRING },
                      priority: { type: Type.STRING },
                      whyItMatters: { type: Type.STRING },
                    },
                    required: ['skill', 'category', 'priority', 'whyItMatters'],
                  },
                },
                aiAdvantage: { type: Type.ARRAY, items: { type: Type.STRING } },
                humanAdvantage: { type: Type.ARRAY, items: { type: Type.STRING } },
                emergingRoles: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      role: { type: Type.STRING },
                      whyFits: { type: Type.STRING },
                    },
                    required: ['role', 'whyFits'],
                  },
                },
                top3Priorities: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'sourceStatusNote',
                'futureDirection',
                'currentSkillRelevance',
                'futureSkillsTable',
                'aiAdvantage',
                'humanAdvantage',
                'emergingRoles',
                'top3Priorities',
              ],
            },
          },
        })
      );

      const parsed = safeParseAiJson<Record<string, any>>(response.text ?? '{}');
      const synthesizedMarkdownReport = [
        `# Global Future Skills Brief — ${cleanDomain}`,
        parsed.sourceStatusNote ? `> ${parsed.sourceStatusNote}` : '',
        '## 1. Future Direction (Published Data vs. Projections)',
        ...(Array.isArray(parsed.futureDirection)
          ? parsed.futureDirection.map((d: any) => `- **[${d.evidenceBasis || 'Projection'}]** ${d.insight}`)
          : []),
        '## 2. Current Skill Relevance',
        ...(Array.isArray(parsed.currentSkillRelevance)
          ? parsed.currentSkillRelevance.map((s: any) => `- **${s.skill}** (${s.relevance}): ${s.reason}`)
          : []),
        '## 3. Priority Future Skills',
        '| Skill | Category | Priority | Why It Matters |',
        '|---|---|---|---|',
        ...(Array.isArray(parsed.futureSkillsTable)
          ? parsed.futureSkillsTable.map((r: any) => `| ${r.skill} | ${r.category} | ${r.priority} | ${r.whyItMatters} |`)
          : []),
        '## 4. AI Advantage (Daily Multiplier)',
        ...(Array.isArray(parsed.aiAdvantage) ? parsed.aiAdvantage.map((a: any) => `- ${a}`) : []),
        '## 5. Human Advantage',
        ...(Array.isArray(parsed.humanAdvantage) ? parsed.humanAdvantage.map((h: any) => `- ${h}`) : []),
        '## 6. Emerging Roles & Top 3 Starting Steps',
        ...(Array.isArray(parsed.emergingRoles)
          ? parsed.emergingRoles.map((r: any) => `- **${r.role}**: ${r.whyFits}`)
          : []),
        ...(Array.isArray(parsed.top3Priorities)
          ? parsed.top3Priorities.map((p: any, idx: number) => `${idx + 1}. ${p}`)
          : []),
        'Sources: https://www.weforum.org/publications/the-future-of-jobs-report-2025 | https://layoffs.fyi/',
      ]
        .filter(Boolean)
        .join('\n\n');
      const markdownReport = String(parsed.markdownReport || synthesizedMarkdownReport);

      return res.json({
        id: `fskills_${Date.now()}`,
        createdAt: new Date().toISOString(),
        domain: cleanDomain,
        yearsExperience: cleanYears || 'Unspecified',
        coreSkills: cleanSkills,
        totalWords: countWordsExact(markdownReport),
        ...parsed,
        markdownReport,
      });
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 2. Reframe messy brain dump thoughts into clarity, blind spots, and scored tasks (Impact 1-10, Speed 1-10)
  app.post('/api/ai/reframe-braindump', async (req, res) => {
    try {
      const { rawText, thoughtMode, profileContext } = req.body ?? {};
      if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
        return res.status(400).json({ error: 'Please paste some thoughts to reframe.' });
      }

      const ai = getAiClient();
      const tone = profileContext?.coachTone || 'strategist';
      const framework = profileContext?.prioritizationFramework || 'impact-speed';
      const activeMode = typeof thoughtMode === 'string' ? thoughtMode : 'unblock';

      const brainLexicon = buildAiPromptLexiconContext({
        targetRole: profileContext?.targetRole || profileContext?.name,
      });

      const prompt = `Analyze the user's messy brain dump below in the context of their active workspace.

Active Workspace Context:
- Workspace: ${profileContext?.name || 'Workspace'}
- Domain: ${profileContext?.domain || 'custom'}
- Background & Constraints: ${profileContext?.background || 'Not specified'}
- Target Deadline: ${profileContext?.targetDeadline || 'Not specified'}
- Current Problem Statement: ${profileContext?.refinedProblemStatement || 'Not specified'}
- Active Prioritization Framework: ${frameworkPrompt(framework)}
- ${thoughtModePrompt(activeMode)}
${brainLexicon}

Messy Brain Dump:
"""
${rawText}
"""

Deliver:
1. reframedSummary: A crisp 2-3 sentence Problem Statement turning their messy thoughts into an actionable framing aligned with the active framing lens.
2. coachingNote: A 2-3 sentence direct coaching perspective written distinctly in your assigned persona.
3. blindSpots: 3-4 sharp blind spots or things they missed (title, detail, mitigation).
4. suggestedTasks: 4 concrete, scored tasks extracted from these thoughts with impact (integer 1-10), speed (integer 1-10), urgent (boolean), important (boolean), ruleTier ('big' | 'medium' | 'small'), effort (short string), category (1-2 words), and description.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FREE_LITE_MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction: `${coachTonePrompt(tone)} Be crisp, grounded in the user's specific constraints, and avoid generic platitudes.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reframedSummary: { type: Type.STRING },
                coachingNote: { type: Type.STRING },
                blindSpots: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      detail: { type: Type.STRING },
                      mitigation: { type: Type.STRING },
                    },
                    required: ['title', 'detail', 'mitigation'],
                  },
                },
                suggestedTasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      description: { type: Type.STRING },
                      impact: { type: Type.INTEGER },
                      speed: { type: Type.INTEGER },
                      urgent: { type: Type.BOOLEAN },
                      important: { type: Type.BOOLEAN },
                      ruleTier: { type: Type.STRING },
                      effort: { type: Type.STRING },
                      category: { type: Type.STRING },
                    },
                    required: [
                      'title',
                      'description',
                      'impact',
                      'speed',
                      'urgent',
                      'important',
                      'ruleTier',
                      'effort',
                      'category',
                    ],
                  },
                },
              },
              required: ['reframedSummary', 'coachingNote', 'blindSpots', 'suggestedTasks'],
            },
          },
        })
      );

      const text = (response.text ?? '{}').trim();
      return res.json(safeParseAiJson(text));
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 3. Expand a Mind Map node with AI using the user's chosen AI Coach tone
  app.post('/api/ai/expand-node', async (req, res) => {
    try {
      const { nodeLabel, nodeNotes, ancestorPath, existingChildren, profileContext } = req.body ?? {};
      if (!nodeLabel || typeof nodeLabel !== 'string') {
        return res.status(400).json({ error: 'A selected node label is required.' });
      }

      const ai = getAiClient();
      const tone = profileContext?.coachTone || 'strategist';

      const prompt = `Expand the selected mind map node into 3 or 4 sharp, non-overlapping child nodes.

Workspace Context:
- Workspace: ${profileContext?.name || 'Workspace'}
- Domain: ${profileContext?.domain || 'custom'}
- Background: ${profileContext?.background || 'Not specified'}
- Target Deadline: ${profileContext?.targetDeadline || 'Not specified'}
- Objective: ${profileContext?.refinedProblemStatement || 'Not specified'}

Node Path from Root: ${(ancestorPath || []).join(' > ')}
Selected Node: "${nodeLabel}"
Node Notes: ${nodeNotes || 'None'}
Existing Children (do NOT duplicate): ${(existingChildren || []).join(', ') || 'None'}

Return 3 to 4 actionable child nodes, each with a concise label (3-6 words) and a practical 1-2 sentence note reflecting your assigned AI Coach tone.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction: `${coachTonePrompt(tone)} Keep mind map node labels punchy and scannable (under 6 words) and notes highly actionable.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                coachInsight: { type: Type.STRING },
                children: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      notes: { type: Type.STRING },
                    },
                    required: ['label', 'notes'],
                  },
                },
              },
              required: ['coachInsight', 'children'],
            },
          },
        })
      );

      const text = (response.text ?? '{}').trim();
      return res.json(safeParseAiJson(text));
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 4. Tab 6.1: Global Role-Specific ATS Keyword Matrix
  app.post('/api/ai/ats-keywords', async (req, res) => {
    try {
      const { targetRole, targetRegion, proStrictness, profileContext } = req.body ?? {};
      if (!targetRole || typeof targetRole !== 'string') {
        return res.status(400).json({ error: 'Please specify a Target Job Role.' });
      }

      const atsLexicon = buildAiPromptLexiconContext({
        targetRole,
        regionHint: targetRegion || 'India - Naukri/LinkedIn',
        includeRegionalRules: true,
      });
      const ai = getAiClient();
      const prompt = `Generate a comprehensive, region-accurate Global ATS Keyword Matrix recognized by major ATS parsers (Workday, Greenhouse, Lever, Naukri Resdex, StepStone, LinkedIn Recruiter) for:

Target Role: ${targetRole}
Target Region & Portals: ${targetRegion || 'India - Naukri/LinkedIn'}
Candidate Context: ${profileContext?.currentRole || ''} | ${profileContext?.yearsExperience || ''} | Constraints: ${profileContext?.constraints || ''}
Strictness Mode: ${proStrictness ? 'Pro Deep-Dive (include niche parser synonyms & exact technical tokens)' : 'Standard High-Signal'}

${atsLexicon}

Return 4 categories with 6-8 high-signal keywords each (every keyword has term, priority: 'high' | 'medium', and 1 concise phrase <=12 words explaining why ATS/recruiters search for it):
1. coreTechnical: Core Technical & Tools
2. architectureFrameworks: Architecture, Frameworks & Methodologies
3. businessImpact: Business Impact & Leadership Action Verbs
4. complianceRegional: Certifications & Regional Compliance (e.g. GDPR, ISO 27001, Immediate Joiner, EU Blue Card, Notice Period Buyout, etc. tailored to ${targetRegion})
Also provide regionTips: 3 concise ATS parsing tips specific to ${targetRegion}.`;

      const keywordSchema = {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            term: { type: Type.STRING },
            priority: { type: Type.STRING },
            why: { type: Type.STRING },
          },
          required: ['term', 'priority', 'why'],
        },
      };

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FREE_LITE_MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a global technical recruiting systems architect specializing in ATS parsing rules across India, EU/DACH, US/UK, and MENA hiring markets. Provide exact, realistic, concise terms—never fluff.',
            maxOutputTokens: 3200,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                role: { type: Type.STRING },
                region: { type: Type.STRING },
                coreTechnical: keywordSchema,
                architectureFrameworks: keywordSchema,
                businessImpact: keywordSchema,
                complianceRegional: keywordSchema,
                regionTips: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'role',
                'region',
                'coreTechnical',
                'architectureFrameworks',
                'businessImpact',
                'complianceRegional',
                'regionTips',
              ],
            },
          },
        })
      );

      return res.json(safeParseAiJson(response.text ?? '{}'));
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 5. Tab 6.1b: Generate Natural Resume Bullets Weaving In Missing ATS Keywords
  app.post('/api/ai/ats-gap-bullets', async (req, res) => {
    try {
      const { resumeText, missingKeywords, targetRole, targetRegion, profileContext } = req.body ?? {};
      if (!Array.isArray(missingKeywords) || missingKeywords.length === 0) {
        return res.status(400).json({ error: 'No missing keywords provided.' });
      }

      const bulletLexicon = buildAiPromptLexiconContext({
        targetRole: targetRole || profileContext?.targetRole,
        regionHint: targetRegion,
        includeRegionalRules: Boolean(targetRegion),
      });
      const ai = getAiClient();
      const prompt = `A candidate targeting "${targetRole || 'Senior Engineer'}" (${targetRegion || 'Global'}) scanned their resume and is missing these high-priority ATS keywords:
Missing Keywords: ${missingKeywords.slice(0, 15).join(', ')}

${bulletLexicon}

Candidate Profile:
- Current Role: ${profileContext?.currentRole || 'Software Engineer'} (${profileContext?.yearsExperience || ''})
- Background: ${profileContext?.background || ''}
- Skills: ${(profileContext?.skills || []).join(', ')}

Resume Excerpt:
"""
${String(resumeText || '').slice(0, 3000)}
"""

Generate 5 natural, credible, non-stuffed resume bullet points leading with strong Harvard OCS action verbs (with quantified impact placeholders like [X%] only where not already in resume) that authentically integrate the missing keywords. Also include a 2-sentence improved professional summary weaving in the top missing skills without any banned clichés.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a senior executive resume writer. Never keyword-stuff or fabricate fake employers. Write crisp, verifiable, impact-first resume bullets that pass both ATS parsers and staff engineers.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                improvedSummary: { type: Type.STRING },
                bullets: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      text: { type: Type.STRING },
                      keywordsCovered: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                    required: ['text', 'keywordsCovered'],
                  },
                },
              },
              required: ['improvedSummary', 'bullets'],
            },
          },
        })
      );

      return res.json(safeParseAiJson(response.text ?? '{}'));
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 6. Tab 6.2: ATS Resume Summary, Quantified Bullets, Cover Letter & Recruiter Outreach Generator
  app.post('/api/ai/outreach-kit', async (req, res) => {
    try {
      const { jobDescription, audience, targetCompany, profileContext } = req.body ?? {};
      if (!jobDescription || typeof jobDescription !== 'string' || !jobDescription.trim()) {
        return res.status(400).json({ error: 'Please paste a Job Description first.' });
      }

      const ai = getAiClient();
      const audienceInstructions: Record<string, string> = {
        'recruiter-dm': 'Recruiter InMail / DM (concise 80-120 words, clear role fit, immediate joiner or visa framing, single CTA)',
        'linkedin-note': 'LinkedIn Connection Note — MUST be strictly under 290 characters total (hard LinkedIn 300-character limit)',
        'cold-email': 'Cold Email to Hiring Manager (crisp subject line + 3 short paragraphs highlighting a concrete proof point and 15-min chat ask)',
        'follow-up': 'Polite, high-signal Follow-Up Message (re-stating value and referencing a specific project or skill from the JD)',
      };

      const outreachLexicon = buildAiPromptLexiconContext({ targetRole: profileContext?.targetRole });
      const prompt = `Create a tailored application & outreach kit for the Job Description below.

${outreachLexicon}

Target Company: ${targetCompany || 'Hiring Team'}
Outreach Format: ${audienceInstructions[audience] || audienceInstructions['recruiter-dm']}

Candidate Profile:
- Name / Workspace: ${profileContext?.name || ''}
- Current Role & Experience: ${profileContext?.currentRole || ''} (${profileContext?.yearsExperience || ''})
- Target Role: ${profileContext?.targetRole || ''}
- Skills: ${(profileContext?.skills || []).join(', ')}
- Constraints & Situation (frame tactfully and confidently, never defensively): ${profileContext?.constraints || profileContext?.background || ''}

Job Description:
"""
${jobDescription.slice(0, 5000)}
"""

Generate:
1. resumeSummary: 3-line ATS-aligned summary tailored to this exact JD.
2. quantifiedBullets: 5 strong, quantified resume bullets matching the JD's top priorities.
3. coverLetter: Concise, persuasive cover letter (220-300 words) that bridges their experience to the role and tactfully frames any career gap, immediate availability, or visa sponsorship if mentioned in constraints.
4. outreachSubject: Subject line (for email/InMail; short label for DM/note).
5. outreachMessage: Ready-to-send outreach message strictly adhering to the selected Outreach Format (${audience === 'linkedin-note' ? 'STRICTLY UNDER 290 CHARACTERS' : 'concise and human'}).`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction: `${coachTonePrompt(profileContext?.coachTone || 'strategist')} Write like a confident senior engineer—never sycophantic, never defensive about career gaps or relocation.`,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                resumeSummary: { type: Type.STRING },
                quantifiedBullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                coverLetter: { type: Type.STRING },
                outreachSubject: { type: Type.STRING },
                outreachMessage: { type: Type.STRING },
              },
              required: [
                'resumeSummary',
                'quantifiedBullets',
                'coverLetter',
                'outreachSubject',
                'outreachMessage',
              ],
            },
          },
        })
      );

      return res.json(safeParseAiJson(response.text ?? '{}'));
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 7. Tab 6.3: GitHub / GitLab Repo & Project Upgrade Kit
  app.post('/api/ai/repo-kit', async (req, res) => {
    try {
      const { projectName, projectSummary, techStack, includeCiDocker, profileContext } = req.body ?? {};
      if (!projectName || typeof projectName !== 'string') {
        return res.status(400).json({ error: 'Please enter a project name or idea.' });
      }

      const ai = getAiClient();
      const prompt = `Generate a production-ready GitHub / GitLab Repo & Project Upgrade Kit for:

Project Name: ${projectName}
Project Description / Goal: ${projectSummary || profileContext?.refinedProblemStatement || ''}
Preferred Tech Stack: ${techStack || (profileContext?.skills || []).slice(0, 6).join(', ') || 'Python, FastAPI, TypeScript, React'}
Include CI/CD + Docker Pro Config: ${includeCiDocker ? 'Yes' : 'No'}
Builder Profile: ${profileContext?.currentRole || 'Software Engineer'} (${profileContext?.yearsExperience || ''})

Provide:
1. folderStructure: Clean ASCII directory tree showing modular architecture.
2. readmeMarkdown: Complete, polished README.md including project overview, ASCII architecture flow diagram, tech stack badges (shields.io markdown), quickstart setup commands, and evaluation/impact metrics section.
3. starterFiles: 3 realistic, runnable starter code files ({ filename, language, content }) — e.g. main app/agent entry point, config/schema file, and test/Dockerfile/workflow file.
4. gitCommands: Array of exact copy-paste git CLI commands with short explanation ({ command, note }) covering git init, branch main, add, commit, remote add, and push.
5. deployGuides: Array of 3 free deployment guides for GitHub Pages, Cloudflare Pages, and Vercel ({ platform, steps: string[] }).
6. upgradeRoadmapV2: 5 concrete v2.0 modernization upgrades ({ title, impact, detail }) to elevate this repo from MVP to senior portfolio standard.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a Principal Software Architect helping engineers ship clean, recruiter-ready open-source portfolio repositories with zero boilerplate bloat.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                folderStructure: { type: Type.STRING },
                readmeMarkdown: { type: Type.STRING },
                starterFiles: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      filename: { type: Type.STRING },
                      language: { type: Type.STRING },
                      content: { type: Type.STRING },
                    },
                    required: ['filename', 'language', 'content'],
                  },
                },
                gitCommands: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      command: { type: Type.STRING },
                      note: { type: Type.STRING },
                    },
                    required: ['command', 'note'],
                  },
                },
                deployGuides: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      platform: { type: Type.STRING },
                      steps: { type: Type.ARRAY, items: { type: Type.STRING } },
                    },
                    required: ['platform', 'steps'],
                  },
                },
                upgradeRoadmapV2: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      impact: { type: Type.STRING },
                      detail: { type: Type.STRING },
                    },
                    required: ['title', 'impact', 'detail'],
                  },
                },
              },
              required: [
                'folderStructure',
                'readmeMarkdown',
                'starterFiles',
                'gitCommands',
                'deployGuides',
                'upgradeRoadmapV2',
              ],
            },
          },
        })
      );

      return res.json(safeParseAiJson(response.text ?? '{}'));
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 8. Tab 6.4: One-Click Portfolio Case Studies Generator
  app.post('/api/ai/portfolio-builder', async (req, res) => {
    try {
      const { displayName, headline, contactEmail, githubUrl, linkedinUrl, profileContext } = req.body ?? {};
      const ai = getAiClient();

      const portfolioLexicon = buildAiPromptLexiconContext({ targetRole: profileContext?.targetRole });
      const prompt = `Transform this user's workspace, background, roadmap, and projects into a compelling personal portfolio specification with 3 structured engineering/product case studies.

${portfolioLexicon}

Candidate Name: ${displayName || 'Portfolio Owner'}
Current Role & Experience: ${profileContext?.currentRole || 'Software Engineer'} (${profileContext?.yearsExperience || ''})
Target Role: ${profileContext?.targetRole || ''}
Headline Hint: ${headline || ''}
Skills: ${(profileContext?.skills || []).join(', ')}
Workspace Objective: ${profileContext?.refinedProblemStatement || ''}
Roadmap Phases & Milestones: ${JSON.stringify(profileContext?.roadmapPhases || []).slice(0, 2000)}
Top Tasks / Projects: ${JSON.stringify((profileContext?.tasks || []).slice(0, 8).map((t: { title: string; description: string }) => ({ title: t.title, description: t.description })))}

Generate:
1. heroHeadline: Sharp 1-line positioning headline.
2. aboutBio: Crisp 3-sentence bio highlighting domain depth and execution speed with strong action verbs and zero clichés.
3. coreSkills: 8-12 concise skills.
4. caseStudies: 3 distinct, concrete case studies following Problem -> Solution -> Architecture -> Business Impact ({ title, role, stack: string[], problem, solution, architecture, impactMetrics }).`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You craft crisp, technical portfolio case studies for senior engineers and builders. Be specific, architectural, and outcome-oriented.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                heroHeadline: { type: Type.STRING },
                aboutBio: { type: Type.STRING },
                coreSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
                caseStudies: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      role: { type: Type.STRING },
                      stack: { type: Type.ARRAY, items: { type: Type.STRING } },
                      problem: { type: Type.STRING },
                      solution: { type: Type.STRING },
                      architecture: { type: Type.STRING },
                      impactMetrics: { type: Type.STRING },
                    },
                    required: [
                      'title',
                      'role',
                      'stack',
                      'problem',
                      'solution',
                      'architecture',
                      'impactMetrics',
                    ],
                  },
                },
              },
              required: ['heroHeadline', 'aboutBio', 'coreSkills', 'caseStudies'],
            },
          },
        })
      );

      const parsed = safeParseAiJson<Record<string, any>>(response.text ?? '{}');
      return res.json({
        ...parsed,
        displayName: displayName || 'Portfolio Owner',
        contactEmail: contactEmail || '',
        githubUrl: githubUrl || '',
        linkedinUrl: linkedinUrl || '',
      });
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 9. Tab 7.1: Adaptive 6-Question AI Mock Interviewer Step
  app.post('/api/ai/interview-step', async (req, res) => {
    try {
      const { track, difficulty, history, questionNumber, totalQuestions, profileContext } = req.body ?? {};
      const ai = getAiClient();
      const qNum = Number(questionNumber) || 1;
      const total = Number(totalQuestions) || 6;

      const trackLabels: Record<string, string> = {
        recruiter: 'Recruiter & Career Gap Screen (motivation, career transition, gap explanation, immediate availability, visa/relocation, compensation alignment)',
        technical: 'Technical Scenario Deep-Dive (architecture, debugging, system design, reliability, hands-on tools & trade-offs)',
        behavioral: 'Behavioral & Leadership Panel (conflict resolution, ambiguity, cross-functional ownership, mentoring, failure recovery)',
        mixed: 'Full Mixed Loop (combining recruiter positioning, technical architecture deep-dive, and senior behavioral scenarios)',
      };

      const diffPrompt =
        difficulty === 'senior'
          ? 'Senior / Bar-Raiser interviewer: demanding, expects crisp architectural trade-offs, quantified metrics, and zero hand-waving. Probe vagueness directly.'
          : 'Beginner / Warm-Up interviewer: supportive, structured, encourages clarity and helps the candidate practice articulating metrics without intimidation.';

      const transcript = Array.isArray(history)
        ? history
            .map(
              (h: { question: string; answer: string }, i: number) =>
                `Q${i + 1}: ${h.question}\nCandidate Answer: ${h.answer}`
            )
            .join('\n\n')
        : '';

      const interviewLexicon = buildAiPromptLexiconContext({
        targetRole: profileContext?.targetRole,
      });

      const prompt =
        qNum === 1
          ? `Start Question 1 of ${total} for this mock interview.

Interview Track: ${trackLabels[track] || trackLabels.mixed}
Difficulty: ${diffPrompt}
Candidate Context:
- Current Role: ${profileContext?.currentRole || 'Software Engineer'} (${profileContext?.yearsExperience || ''})
- Target Role: ${profileContext?.targetRole || 'Senior AI / Software Engineer'}
- Skills: ${(profileContext?.skills || []).join(', ')}
- Constraints / Background: ${profileContext?.constraints || profileContext?.background || ''}
${interviewLexicon}

Return:
- interviewerReaction: Warm, realistic 1-2 sentence opening welcoming the candidate.
- isFollowUp: false
- depthCheckNote: ""
- nextQuestion: A crisp, realistic Question 1 tailored specifically to their background and the chosen track.
- focusTip: A brief 1-sentence coaching hint mentioning high-agency STAR action verbs and metrics.`
          : `Evaluate the candidate's latest answer and generate Question ${qNum} of ${total}.

Interview Track: ${trackLabels[track] || trackLabels.mixed}
Difficulty: ${diffPrompt}
Candidate Context:
- Current Role: ${profileContext?.currentRole || 'Software Engineer'} (${profileContext?.yearsExperience || ''})
- Target Role: ${profileContext?.targetRole || 'Senior AI / Software Engineer'}
- Skills: ${(profileContext?.skills || []).join(', ')}
- Constraints / Background: ${profileContext?.constraints || profileContext?.background || ''}
${interviewLexicon}

Transcript So Far:
${transcript}

Instructions:
1. Check if the latest answer uses passive phrasing ("worked on", "helped", "we did") or lacks concrete metrics/trade-offs.
2. If the latest answer is noticeably vague or missing numbers, set isFollowUp=true and ask a sharp, realistic follow-up probing question on the same topic; otherwise set isFollowUp=false and move to the next distinct topic for Question ${qNum} of ${total}.
3. interviewerReaction: Realistic 1-2 sentence spoken response acknowledging their answer before asking the next question.
4. depthCheckNote: Short 1-line private note explaining whether ownership verbs, metrics, and depth were strong or needed probing.
5. nextQuestion: The exact next question to ask.
6. focusTip: Brief 1-sentence hint suggesting concrete ownership verbs and metrics for the upcoming answer.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You are an experienced, realistic hiring manager conducting a live structured interview. Ask one focused question at a time—never stack 3 questions in one turn.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                interviewerReaction: { type: Type.STRING },
                isFollowUp: { type: Type.BOOLEAN },
                depthCheckNote: { type: Type.STRING },
                nextQuestion: { type: Type.STRING },
                focusTip: { type: Type.STRING },
              },
              required: [
                'interviewerReaction',
                'isFollowUp',
                'depthCheckNote',
                'nextQuestion',
                'focusTip',
              ],
            },
          },
        })
      );

      return res.json(safeParseAiJson(response.text ?? '{}'));
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 10. Tab 7.2: Post-Interview Readiness Report & STAR Story Transformer
  app.post('/api/ai/interview-report', async (req, res) => {
    try {
      const { track, difficulty, history, profileContext } = req.body ?? {};
      if (!Array.isArray(history) || history.length === 0) {
        return res.status(400).json({ error: 'Interview transcript is required to generate a report.' });
      }

      const ai = getAiClient();
      const transcript = history
        .map(
          (h: { question: string; answer: string }, i: number) =>
            `Q${i + 1}: ${h.question}\nCandidate Answer: ${h.answer}`
        )
        .join('\n\n');

      const interviewLexicon = buildAiPromptLexiconContext({ targetRole: profileContext?.targetRole });
      const prompt = `Generate a thorough Post-Interview Hire Readiness Report & STAR/CAR Story Transformation for the session below.

${interviewLexicon}

Track: ${track}
Difficulty: ${difficulty}
Candidate Context:
- Current Role: ${profileContext?.currentRole || 'Software Engineer'} (${profileContext?.yearsExperience || ''})
- Target Role: ${profileContext?.targetRole || 'Senior Engineer'}
- Skills: ${(profileContext?.skills || []).join(', ')}
- Constraints / Background: ${profileContext?.constraints || profileContext?.background || ''}

Full Interview Q&A Transcript:
${transcript}

Deliver:
1. readinessScore: Honest integer from 0 to 100 reflecting actual answer quality, metrics, clarity, and senior ownership.
2. committeeVerdict: Short realistic hiring committee verdict (e.g. "Strong Hire", "Hire", "Lean Hire — Needs Stronger Metrics", "No Hire Yet — Calibration Needed").
3. executiveSummary: 2-3 sentence overall debrief.
4. strengths: 3-4 concrete strengths observed in their answers.
5. blindSpotsCritique: 3-4 specific communication blind spots (explicitly flagging passive phrasing like "responsible for/worked on/helped", missing metrics, rambling structure, or defensive career-gap framing where applicable).
6. starRewrites: For EVERY question in the transcript (matching exact order), rewrite the candidate's answer into a persuasive, authentic STAR story grounded in their real experience:
   - question: original question
   - originalAnswer: candidate's original answer
   - critique: 1-2 sentence diagnostic of what weakened the original answer
   - situation: concise Situation
   - task: concise Task / ownership
   - action: concrete technical/strategic Action leading with strong individual Harvard OCS action verbs ("Architected", "Diagnosed", "Led")
   - result: Quantified Result (use realistic bracketed metric prompts like "[e.g., 42% faster]" only if candidate omitted numbers)
   - polishedScript: Natural, confident 3-4 sentence spoken script they can practice aloud.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a Principal Hiring Committee Bar-Raiser and executive interview coach. Give candid, constructive, actionable feedback and transform rough answers into compelling, authentic STAR stories.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                readinessScore: { type: Type.INTEGER },
                committeeVerdict: { type: Type.STRING },
                executiveSummary: { type: Type.STRING },
                strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
                blindSpotsCritique: { type: Type.ARRAY, items: { type: Type.STRING } },
                starRewrites: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question: { type: Type.STRING },
                      originalAnswer: { type: Type.STRING },
                      critique: { type: Type.STRING },
                      situation: { type: Type.STRING },
                      task: { type: Type.STRING },
                      action: { type: Type.STRING },
                      result: { type: Type.STRING },
                      polishedScript: { type: Type.STRING },
                    },
                    required: [
                      'question',
                      'originalAnswer',
                      'critique',
                      'situation',
                      'task',
                      'action',
                      'result',
                      'polishedScript',
                    ],
                  },
                },
              },
              required: [
                'readinessScore',
                'committeeVerdict',
                'executiveSummary',
                'strengths',
                'blindSpotsCritique',
                'starRewrites',
              ],
            },
          },
        })
      );

      return res.json(safeParseAiJson(response.text ?? '{}'));
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 11. Tab 8: Personalized Mindset, Grounded Affirmations & 2-Minute Guided Visualization
  app.post('/api/ai/mindset-session', async (req, res) => {
    try {
      const { milestoneFocus, profileContext, languageCode, languageLabel } = req.body ?? {};
      const targetLangCode =
        typeof languageCode === 'string' && languageCode.trim() ? languageCode.trim() : 'en-US';
      const targetLangLabel = resolveLanguageLabel(targetLangCode, languageLabel);
      const interactionsAi = getInteractionsAiClient();

      const languageDirective = `STRICT LANGUAGE REQUIREMENT:
Write 100% of EVERY output field (every affirmation text, category, visualizationTitle, visualizationScript, and calmResetScript) strictly in ${targetLangLabel} (locale: ${targetLangCode}) using its natural native script and idiomatic calm phrasing. Do NOT mix in English sentences or fall back to English unless ${targetLangLabel} is English.`;

      const prompt = `Create a deeply grounded, calm, zero-cliche mindset and visualization session tailored to this person's real profile and upcoming milestone.

${languageDirective}

User Profile:
- Workspace: ${profileContext?.name || 'Execution Sprint'}
- Domain: ${profileContext?.domain || 'career'}
- Current Role & Experience: ${profileContext?.currentRole || 'Professional'} (${profileContext?.yearsExperience || 'experienced'})
- Target Role / Goal: ${profileContext?.targetRole || profileContext?.name || 'Next Milestone'}
- Core Strengths & Skills: ${(profileContext?.skills || []).join(', ') || 'Problem solving and delivery'}
- Real Constraints / Pressures (honor gently and frame as strength, never ignore): ${profileContext?.constraints || profileContext?.background || 'Time and execution pressure'}
- Target Deadline: ${profileContext?.targetDeadline || 'Upcoming weeks'}
- Specific Next Milestone Focus: ${milestoneFocus || 'Walking into the next high-stakes interview or milestone review with calm clarity'}

Generate (ALL strictly in ${targetLangLabel}):
1. affirmations: Exactly 5 grounded, first-person confidence affirmations ({ text, category }). Anchor them in their real years of experience, resilience through gaps or pivots, and steady clarity under pressure. Keep each 1 concise calm sentence—realistic, respectful, and believable.
2. visualizationTitle: A calm, inspiring 4-7 word title for the guided visualization.
3. visualizationScript: A calm spoken-word Guided Visualization Script (140-180 words) written for soothing voice narration. Use gentle pacing, breath anchors, sensory grounding, and vivid mental rehearsal of their specific milestone with natural sentence pauses.
4. calmResetScript: A focused 60-second Pre-Interview Calm Reset spoken script (65-85 words) combining 3 slow breath cues with 2 concrete confidence anchors tailored to their experience.`;

      const interaction = await generateWithRetry(
        () =>
          withTimeout(
            interactionsAi.interactions.create({
              model: FREE_LITE_MODEL_NAME,
              input: prompt,
              system_instruction: `You are a grounded executive performance psychologist and mindfulness coach fluent in ${targetLangLabel}. Your language is warm, serene, evidence-based, and realistic—honoring real experience and calming performance anxiety without empty hype. Always output 100% in ${targetLangLabel} using its native script.`,
              generation_config: { thinking_level: 'minimal' },
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: {
                  type: 'object',
                  properties: {
                    affirmations: {
                      type: 'array',
                      items: {
                        type: 'object',
                        properties: {
                          text: { type: 'string' },
                          category: { type: 'string' },
                        },
                        required: ['text', 'category'],
                      },
                    },
                    visualizationTitle: { type: 'string' },
                    visualizationScript: { type: 'string' },
                    calmResetScript: { type: 'string' },
                  },
                  required: [
                    'affirmations',
                    'visualizationTitle',
                    'visualizationScript',
                    'calmResetScript',
                  ],
                },
              },
              store: false,
            }),
            60000,
            'Mindset session generation'
          ),
        1
      );

      const parsed = safeParseAiJson<Record<string, any>>(interaction.output_text ?? '{}');
      return res.json({ ...parsed, languageCode: targetLangCode });
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 11b. Translate existing Mindset scripts & affirmations strictly into the user's chosen language
  app.post('/api/ai/mindset-translate', async (req, res) => {
    try {
      const {
        targetLanguageCode,
        targetLanguageLabel,
        affirmations,
        visualizationTitle,
        visualizationScript,
        calmResetScript,
      } = req.body ?? {};

      const langCode =
        typeof targetLanguageCode === 'string' && targetLanguageCode.trim()
          ? targetLanguageCode.trim()
          : 'en-US';
      const langLabel = resolveLanguageLabel(langCode, targetLanguageLabel);

      const safeAffs = Array.isArray(affirmations)
        ? affirmations
            .filter((a) => a && typeof a.text === 'string' && a.text.trim())
            .map((a) => ({
              id: String(a.id || ''),
              text: String(a.text),
              category: String(a.category || 'Confidence'),
            }))
        : [];

      const interactionsAi = getInteractionsAiClient();
      const interaction = await generateWithRetry(() =>
        withTimeout(
          interactionsAi.interactions.create({
            model: FREE_LITE_MODEL_NAME,
            input: `Translate and naturally adapt every single field of this mindfulness & visualization session into ${langLabel} (${langCode}) using its native script.

Rules:
- Every word of the output MUST be strictly in ${langLabel} (never leave English behind unless ${langLabel} is English).
- Preserve the exact IDs for all affirmations.
- Keep the tone calm, warm, natural, and suitable for soothing spoken narration with gentle breathing pauses.
- If a source field is empty, return an empty string for that field.

Source JSON:
${JSON.stringify({
  affirmations: safeAffs,
  visualizationTitle: String(visualizationTitle || ''),
  visualizationScript: String(visualizationScript || ''),
  calmResetScript: String(calmResetScript || ''),
})}`,
            system_instruction: `You are a native-level mindfulness translator and voice-script adapter for ${langLabel}. Output strictly valid JSON matching the requested schema, with 100% of text written naturally in ${langLabel} using its native script.`,
            generation_config: { thinking_level: 'minimal' },
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  affirmations: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        text: { type: 'string' },
                        category: { type: 'string' },
                      },
                      required: ['id', 'text', 'category'],
                    },
                  },
                  visualizationTitle: { type: 'string' },
                  visualizationScript: { type: 'string' },
                  calmResetScript: { type: 'string' },
                },
                required: [
                  'affirmations',
                  'visualizationTitle',
                  'visualizationScript',
                  'calmResetScript',
                ],
              },
            },
            store: false,
          }),
          45000,
          'Mindset translation'
        )
      );

      const parsed = safeParseAiJson<Record<string, any>>(interaction.output_text ?? '{}');
      return res.json({
        ...parsed,
        languageCode: langCode,
      });
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 11c. Strict Native-Language TTS Narration via Gemini 3.8 Flash Lite TTS (v1beta audioAi)
  app.post('/api/ai/mindset-tts', async (req, res) => {
    try {
      const { text, languageCode, languageLabel, voice, ensureLanguage } = req.body ?? {};
      const rawText = typeof text === 'string' ? text.trim() : '';
      if (!rawText) {
        return res.status(400).json({ error: 'No narration text provided.' });
      }

      const langCode =
        typeof languageCode === 'string' && languageCode.trim() ? languageCode.trim() : 'en-US';
      const langLabel = resolveLanguageLabel(langCode, languageLabel);
      const allowedVoices = new Set(['Kore', 'Zephyr', 'Puck', 'Charon', 'Fenrir']);
      const chosenVoice =
        typeof voice === 'string' && allowedVoices.has(voice) ? voice : 'Kore';

      let spokenText = rawText.slice(0, 3200);

      // Guarantee the text to be spoken is 100% in the user's chosen language before TTS
      if (ensureLanguage !== false) {
        const interactionsAi = getInteractionsAiClient();
        const translationTurn = await generateWithRetry(() =>
          withTimeout(
            interactionsAi.interactions.create({
              model: FREE_LITE_MODEL_NAME,
              input: `Target language: ${langLabel} (${langCode}).
If the text below is ALREADY written 100% in ${langLabel} (using its native script), return it verbatim with no changes.
Otherwise, translate and naturally adapt the entire text into warm, calm, spoken ${langLabel} (using its native script, with zero English words remaining unless the target language is English).
Return ONLY the final spoken text — no quotes, no commentary, no labels.

Text:
${spokenText}`,
              system_instruction: `You ensure spoken meditation scripts are strictly 100% in ${langLabel}. Output only the clean spoken text.`,
              generation_config: { thinking_level: 'minimal' },
              store: false,
            }),
            35000,
            'Language verification'
          )
        );
        const translated = (translationTurn.output_text ?? '').trim();
        if (translated) {
          spokenText = translated.slice(0, 3200);
        }
      }

      const audioAi = getAudioAiClient();
      const callTts = async (includeLanguageHint: boolean) => {
        const speechCfg = includeLanguageHint
          ? [{ language: langCode, voice: chosenVoice }]
          : [{ voice: chosenVoice }];

        return withTimeout(
          audioAi.interactions.create({
            model: 'gemini-3.8-flash-lite-tts',
            input: [
              {
                type: 'text',
                text: spokenText,
                annotations: [
                  {
                    type: 'speech_metadata',
                    style: `Warm, calm, soothing mindfulness narrator speaking naturally and fluently in ${langLabel} at a relaxed, reassuring pace`,
                  },
                ],
              },
            ],
            response_format: { type: 'audio' },
            generation_config: {
              speech_config: speechCfg,
            },
            store: false,
          }),
          40000,
          'Mindset TTS audio generation'
        );
      };

      let ttsInteraction;
      try {
        ttsInteraction = await generateWithRetry(() => callTts(true), 1);
      } catch (ttsErr: unknown) {
        const status = getErrorStatusCode(ttsErr);
        // Some regional BCP-47 locales are spoken natively from their native script without an explicit language hint
        if (status === 400) {
          ttsInteraction = await generateWithRetry(() => callTts(false), 1);
        } else {
          throw ttsErr;
        }
      }

      const audio = ttsInteraction.output_audio;
      if (!audio?.data) {
        return res
          .status(502)
          .json({ error: `Could not synthesize calm audio in ${langLabel}. Please try again.` });
      }

      return res.json({
        audioBase64: audio.data,
        mimeType: audio.mime_type || 'audio/wav',
        spokenText,
        languageCode: langCode,
        voice: chosenVoice,
      });
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 12. Custom Role & Skills Roadmap Generator (Builds bespoke Mind Map & Phased Roadmap with Must-Know markers)
  app.post('/api/ai/custom-role-roadmap', async (req, res) => {
    try {
      const {
        targetRole,
        currentSkills,
        targetSkills,
        experienceLevel,
        timeline,
        focusNote,
        profileContext,
      } = req.body ?? {};

      const roleClean = typeof targetRole === 'string' ? targetRole.trim() : '';
      if (!roleClean) {
        return res.status(400).json({ error: 'Please enter a target role to generate your custom roadmap.' });
      }

      const currentSkillsArr: string[] = Array.isArray(currentSkills)
        ? currentSkills.map((s) => String(s).trim()).filter(Boolean).slice(0, 25)
        : [];
      const targetSkillsArr: string[] = Array.isArray(targetSkills)
        ? targetSkills.map((s) => String(s).trim()).filter(Boolean).slice(0, 25)
        : [];

      const effectiveTimeline =
        (typeof timeline === 'string' && timeline.trim()) ||
        profileContext?.targetDeadline ||
        '4 weeks';
      const effectiveLevel =
        typeof experienceLevel === 'string' && experienceLevel.trim()
          ? experienceLevel.trim()
          : 'mid-to-senior';

      const ai = getAiClient();

      const prompt = `Build a deeply personalized, production-grade Mind Map and Phased Execution Roadmap tailored strictly to this user's Target Role and Skill Gap Profile.

Target Role: ${roleClean}
Target Experience Level: ${effectiveLevel}
Execution Timeline: ${effectiveTimeline}
Existing / Transferable Skills (leverage and bridge from these—do not waste time re-teaching basics they already know): ${currentSkillsArr.join(', ') || (profileContext?.skills || []).join(', ') || 'General software fundamentals'}
Target Skills to Master (prioritize these prominently in branches and milestones): ${targetSkillsArr.join(', ') || 'Core production stack for ' + roleClean}

Additional User Workspace Context:
- Current Role & Experience: ${profileContext?.currentRole || 'Professional'} (${profileContext?.yearsExperience || 'Not specified'})
- Constraints: ${profileContext?.constraints || profileContext?.background || 'Not specified'}
- Specific Focus Request: ${focusNote || 'Bridge existing skills into the target role cleanly, spotlighting non-negotiable Must-Know essentials separately.'}

CRITICAL IMPORTANCE CLASSIFICATION:
Classify EVERY branch, child node, and roadmap milestone with:
- importance:
  - "must-know": Non-negotiable core fundamentals & high-frequency interview/production requirements for ${roleClean} (roughly 35-45% of items — highlighted in a dedicated Must-Know Essentials view)
  - "recommended": Strong supporting skills and real-world architecture tools (roughly 35-45% of items)
  - "optional": Nice-to-have deep dives, niche alternatives, or later-stage specializations (roughly 15-20% of items)
- whyImportant: 1 short crisp sentence (<=14 words) explaining WHY this topic matters for ${roleClean} or when it can be deferred.

Return:
1. blueprintSummary: 2 crisp sentences explaining how this custom roadmap bridges their existing skills into ${roleClean} within ${effectiveTimeline}.
2. mindMap:
   - rootLabel: Concise title (e.g. "${roleClean} Roadmap")
   - rootNotes: 1-sentence scope summary tailored to their skills and timeline
   - branches: 4 to 5 major core pillars tailored to ${roleClean} and their target skills, each with label, concise 1-sentence notes (<=16 words), importance, whyImportant, and 3 concrete child sub-topics (each with label, concise 1-sentence notes <=16 words, importance, whyImportant).
3. roadmapPhases: 4 chronological execution phases fitted to "${effectiveTimeline}", each with title, timeframe, objective, and 3 specific milestones (title, estimatedTime, importance, whyImportant). Every phase must clearly identify its "must-know" milestones.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FREE_LITE_MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction: `${coachTonePrompt(profileContext?.coachTone || 'strategist')} You are a Principal Career & Curriculum Architect building bespoke role-and-skill-based mind maps and execution roadmaps. Never reference third-party roadmap websites; synthesize directly from real-world production expectations and the user's skill profile. Keep descriptions concise and concrete.`,
            maxOutputTokens: 4096,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                blueprintSummary: { type: Type.STRING },
                mindMap: {
                  type: Type.OBJECT,
                  properties: {
                    rootLabel: { type: Type.STRING },
                    rootNotes: { type: Type.STRING },
                    branches: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          label: { type: Type.STRING },
                          notes: { type: Type.STRING },
                          importance: { type: Type.STRING },
                          whyImportant: { type: Type.STRING },
                          children: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                label: { type: Type.STRING },
                                notes: { type: Type.STRING },
                                importance: { type: Type.STRING },
                                whyImportant: { type: Type.STRING },
                              },
                              required: ['label', 'notes', 'importance', 'whyImportant'],
                            },
                          },
                        },
                        required: ['label', 'notes', 'importance', 'whyImportant', 'children'],
                      },
                    },
                  },
                  required: ['rootLabel', 'rootNotes', 'branches'],
                },
                roadmapPhases: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      timeframe: { type: Type.STRING },
                      objective: { type: Type.STRING },
                      milestones: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            title: { type: Type.STRING },
                            estimatedTime: { type: Type.STRING },
                            importance: { type: Type.STRING },
                            whyImportant: { type: Type.STRING },
                          },
                          required: ['title', 'estimatedTime', 'importance', 'whyImportant'],
                        },
                      },
                    },
                    required: ['title', 'timeframe', 'objective', 'milestones'],
                  },
                },
              },
              required: ['blueprintSummary', 'mindMap', 'roadmapPhases'],
            },
          },
        })
      );

      const parsed = safeParseAiJson<Record<string, any>>(response.text ?? '{}');
      return res.json({
        ...parsed,
        meta: {
          targetRole: roleClean,
          experienceLevel: effectiveLevel,
          timeline: effectiveTimeline,
          skillsUsed: Array.from(new Set([...currentSkillsArr, ...targetSkillsArr])),
          generatedAt: new Date().toISOString(),
        },
      });
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 13. Mind Map Deep-Dive Study Guide Generator (NotebookLM-style source-grounded deep dive + course continuation)
  app.post('/api/ai/mindmap-node-detail', async (req, res) => {
    try {
      const {
        nodeLabel,
        nodeNotes,
        whyImportant,
        importance,
        ancestorPath,
        sources,
        connectedCourseHint,
        profileContext,
      } = req.body ?? {};
      if (!nodeLabel || typeof nodeLabel !== 'string') {
        return res.status(400).json({ error: 'Node label is required.' });
      }

      const sourceList = Array.isArray(sources) ? sources.slice(0, 6) : [];
      const sourceBlock =
        sourceList.length > 0
          ? sourceList
              .map(
                (s: { title?: string; kind?: string; content?: string; url?: string }, idx: number) =>
                  `[Source ${idx + 1}: ${String(s.title || 'Resource').slice(0, 80)} (${s.kind || 'notes'})] ${String(s.content || s.url || '').slice(0, 1100)}`
              )
              .join('\n')
          : 'No extra user sources attached (use authoritative engineering knowledge + learner profile).';

      const courseHintText =
        connectedCourseHint && typeof connectedCourseHint === 'string'
          ? connectedCourseHint.slice(0, 600)
          : 'None matched yet.';

      const ai = getAiClient();
      const prompt = `Create a crisp, high-signal study briefing and continuation guide for this clicked Mind Map node.

Topic Node: "${nodeLabel}"
Importance Tier: ${importance || 'recommended'}
Why Important: ${whyImportant || 'Not specified'}
Existing Notes: ${nodeNotes || 'None'}
Mind Map Path: ${(ancestorPath || []).join(' > ') || nodeLabel}
Learner Context: ${profileContext?.currentRole || 'Engineer'} -> ${profileContext?.targetRole || 'Target Role'} (Deadline: ${profileContext?.targetDeadline || '4 weeks'})
Connected Course Material Available in App: ${courseHintText}

Optional Attached User Sources:
${sourceBlock}

Generate:
1. overview: Clear, crisp 1-paragraph technical explanation covering what "${nodeLabel}" is, how it works in real production systems for ${profileContext?.targetRole || 'the target role'}, and how it connects to the parent topic.
2. courseBridgeExcerpt: A crisp 3-4 sentence learning teaser teaching the essential foundational concept right here, then noting what deeper lessons await in the connected course material.
3. sourceCitations: 1-3 short citation notes referencing attached sources or authoritative docs (array of strings).
4. keyConcepts: 3-4 essential sub-concepts ({ title, explanation }) explaining concrete mechanics concisely.
5. prerequisites: 3 foundational concepts or tools to know beforehand.
6. pitfalls: 3 common real-world mistakes, anti-patterns, or debugging traps.
7. codeOrExample: A concise runnable code snippet or architecture config illustrating best practices for "${nodeLabel}".
8. interviewQuestions: 2-3 realistic technical or scenario interview questions ({ question, strongAnswer }) with concise senior-level answers.
9. resources: 3 high-signal free learning resources ({ title, url, type }) using real official documentation URLs (e.g. MDN, Python docs, FastAPI docs, React docs, PostgreSQL docs, AWS/Kubernetes docs).
10. practiceChecklist: 3-4 hands-on verification tasks (array of strings) the learner can check off to prove mastery.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FREE_LITE_MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a Principal Engineer and technical educator writing concise, high-density, source-grounded study guides for interactive mind maps.',
            maxOutputTokens: 2800,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                overview: { type: Type.STRING },
                courseBridgeExcerpt: { type: Type.STRING },
                sourceCitations: { type: Type.ARRAY, items: { type: Type.STRING } },
                keyConcepts: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      explanation: { type: Type.STRING },
                    },
                    required: ['title', 'explanation'],
                  },
                },
                prerequisites: { type: Type.ARRAY, items: { type: Type.STRING } },
                pitfalls: { type: Type.ARRAY, items: { type: Type.STRING } },
                codeOrExample: { type: Type.STRING },
                interviewQuestions: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question: { type: Type.STRING },
                      strongAnswer: { type: Type.STRING },
                    },
                    required: ['question', 'strongAnswer'],
                  },
                },
                resources: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      url: { type: Type.STRING },
                      type: { type: Type.STRING },
                    },
                    required: ['title', 'url', 'type'],
                  },
                },
                practiceChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: [
                'overview',
                'courseBridgeExcerpt',
                'sourceCitations',
                'keyConcepts',
                'prerequisites',
                'pitfalls',
                'codeOrExample',
                'interviewQuestions',
                'resources',
                'practiceChecklist',
              ],
            },
          },
        })
      );

      return res.json(safeParseAiJson(response.text ?? '{}'));
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 13b. NotebookLM-Style Multi-Source Mind Map Synthesizer
  app.post('/api/ai/mindmap-from-sources', async (req, res) => {
    try {
      const { focusTopic, sources, profileContext } = req.body ?? {};
      const cleanTopic = typeof focusTopic === 'string' ? focusTopic.trim() : '';
      const sourceList = Array.isArray(sources) ? sources.slice(0, 8) : [];

      if (!cleanTopic && sourceList.length === 0) {
        return res.status(400).json({ error: 'Provide a focus topic or attach at least one source.' });
      }

      const sourceBlock =
        sourceList.length > 0
          ? sourceList
              .map(
                (s: { title?: string; kind?: string; content?: string; url?: string }, idx: number) =>
                  `[Source ${idx + 1}: ${String(s.title || 'Untitled').slice(0, 80)} (${s.kind || 'notes'})]\n${String(s.content || s.url || '').slice(0, 1800)}`
              )
              .join('\n\n')
          : 'No custom sources attached — synthesize from authoritative industry curriculum for the focus topic.';

      const ai = getAiClient();
      const prompt = `Build a NotebookLM-style interactive hierarchical knowledge Mind Map.

Focus Topic / Role: ${cleanTopic || profileContext?.targetRole || 'Career & Technical Mastery'}
Learner Context: ${profileContext?.currentRole || 'Engineer'} -> ${profileContext?.targetRole || cleanTopic || 'Target Role'} (Skills: ${(profileContext?.skills || []).slice(0, 10).join(', ') || 'General'})

Selected Sources to Ground the Mind Map:
${sourceBlock}

Requirements:
- Return a crisp root node + 5 to 6 top-level domain branches + 3 to 4 concrete child topics per branch (including specific technologies, languages like Python/TypeScript/SQL, architectures, protocols, and real-world workflows so clicking any node leads to deep study material and connected courses).
- Mark critical skills as "must-know", standard ones as "recommended", and stretch topics as "optional".
- Keep labels concise (2–5 words) like Google NotebookLM mind map nodes so the horizontal tree is clean and scannable.
- Put rich 1-2 sentence explanations in notes and production/interview significance in whyImportant.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a Knowledge Architect creating clean, scannable NotebookLM-style interactive mind maps grounded in user sources and engineering reality.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                summary: { type: Type.STRING },
                mindMap: {
                  type: Type.OBJECT,
                  properties: {
                    rootLabel: { type: Type.STRING },
                    rootNotes: { type: Type.STRING },
                    branches: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          label: { type: Type.STRING },
                          notes: { type: Type.STRING },
                          importance: { type: Type.STRING },
                          whyImportant: { type: Type.STRING },
                          children: {
                            type: Type.ARRAY,
                            items: {
                              type: Type.OBJECT,
                              properties: {
                                label: { type: Type.STRING },
                                notes: { type: Type.STRING },
                                importance: { type: Type.STRING },
                                whyImportant: { type: Type.STRING },
                              },
                              required: ['label', 'notes', 'importance', 'whyImportant'],
                            },
                          },
                        },
                        required: ['label', 'notes', 'importance', 'whyImportant', 'children'],
                      },
                    },
                  },
                  required: ['rootLabel', 'rootNotes', 'branches'],
                },
              },
              required: ['summary', 'mindMap'],
            },
          },
        })
      );

      return res.json(safeParseAiJson(response.text ?? '{}'));
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 13c. Detailed Mind Map Report / Executive Study Document Generator
  app.post('/api/ai/mindmap-report', async (req, res) => {
    try {
      const { rootLabel, outlineText, sources, connectedCourses, profileContext } = req.body ?? {};
      if (!outlineText || typeof outlineText !== 'string') {
        return res.status(400).json({ error: 'Mind map outline is required to generate a report.' });
      }

      const sourceSummary = Array.isArray(sources) && sources.length > 0
        ? sources.map((s: { title?: string; kind?: string }) => `- ${s.title} (${s.kind})`).join('\n')
        : '- Workspace Knowledge Graph';

      const coursesSummary = Array.isArray(connectedCourses) && connectedCourses.length > 0
        ? connectedCourses.map((c: string) => `- ${c}`).join('\n')
        : '- Custom & Curated Courses Hub';

      const ai = getAiClient();
      const prompt = `Synthesize a comprehensive, publication-grade Study Briefing & Executive Report Document from this interactive Mind Map (in the style of a Google NotebookLM Briefing Document).

Mind Map Topic: ${rootLabel || profileContext?.targetRole || 'Knowledge Map'}
Target Role: ${profileContext?.targetRole || 'Not specified'}
Attached Sources:
${sourceSummary}

Connected Courses in Workspace:
${coursesSummary}

Complete Mind Map Hierarchy & Node Notes:
${outlineText.slice(0, 12000)}

Write a clear, structured Markdown report containing:
# [Document Title]
## 1. Executive Summary & Core Thesis
## 2. Architecture & Domain Map (How the Branches Interconnect)
## 3. Branch-by-Branch Deep Study Breakdown (covering key concepts, practical workflows, and Must-Know priorities)
## 4. Critical Gaps, Common Pitfalls & Interview Readiness Checks
## 5. Connected Course Continuation Path (mapping branches to the available courses and recommended next lessons)
## 6. Source Grounding & 14-Day Execution Checklist

Use clean Markdown headings, crisp bullet points, bold terminology, and actionable engineering insights. Do not wrap the response in code fences.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a Principal Engineer and technical writer producing crisp, high-signal NotebookLM-style study briefing documents in clean Markdown.',
          },
        })
      );

      const markdown = (response.text ?? '').trim();
      return res.json({
        title: `${rootLabel || 'Mind Map'} — Comprehensive Study Report`,
        markdown,
        generatedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 14. Customizable Project & Portfolio Scaffold Generator (Free AI-Assisted Mode)
  app.post('/api/ai/project-scaffold', async (req, res) => {
    try {
      const { title, ideaDescription, category, stack, customRequirements, profileContext } = req.body ?? {};
      if (!title && !ideaDescription) {
        return res.status(400).json({ error: 'Please provide a project title or description.' });
      }

      const projectLexicon = buildAiPromptLexiconContext({ targetRole: profileContext?.targetRole });
      const ai = getAiClient();
      const prompt = `Design a complete, recruiter-ready portfolio project scaffold that the user can customize, edit, push to Git, and showcase in their portfolio.

${projectLexicon}

Project Title: ${title || 'Custom Portfolio Project'}
Category: ${category || 'Full-Stack / AI'}
Idea / Goal: ${ideaDescription || title}
Preferred Tech Stack: ${Array.isArray(stack) ? stack.join(', ') : stack || (profileContext?.skills || []).slice(0, 6).join(', ') || 'TypeScript, React, Node.js'}
Custom User Requirements: ${customRequirements || 'Clean modular architecture, free-tier deployable, verifiable impact metrics.'}
Builder Context: ${profileContext?.currentRole || 'Software Engineer'} targeting ${profileContext?.targetRole || 'Senior Engineer'}

Return:
1. title: Crisp, memorable project title.
2. tagline: 1-sentence value proposition.
3. role: Role title for portfolio case study (e.g. "Lead AI Engineer & Architect").
4. stack: Array of 5-7 concrete technologies.
5. problem: 2-3 sentence real-world problem statement.
6. solution: 2-3 sentence engineered solution summary led by strong action verbs.
7. architecture: Concrete architecture breakdown (components, data flow, reliability/evals).
8. impactMetrics: Realistic measurable outcome/benchmark statement (use clear benchmark targets if new build).
9. features: 5-6 concrete user-facing & technical features.
10. folderStructure: Clean ASCII directory tree.
11. readmeMarkdown: Complete production-grade README.md with setup steps, architecture diagram, and deployment guide.
12. files: 4 realistic, clean starter code files ({ filename, language, content }) — e.g. entry point, core logic module, config/package file, and CI workflow or test file.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a Staff Software Architect helping builders create genuine, customizable, Git-ready portfolio projects with clean runnable starter code.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                tagline: { type: Type.STRING },
                role: { type: Type.STRING },
                stack: { type: Type.ARRAY, items: { type: Type.STRING } },
                problem: { type: Type.STRING },
                solution: { type: Type.STRING },
                architecture: { type: Type.STRING },
                impactMetrics: { type: Type.STRING },
                features: { type: Type.ARRAY, items: { type: Type.STRING } },
                folderStructure: { type: Type.STRING },
                readmeMarkdown: { type: Type.STRING },
                files: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      filename: { type: Type.STRING },
                      language: { type: Type.STRING },
                      content: { type: Type.STRING },
                    },
                    required: ['filename', 'language', 'content'],
                  },
                },
              },
              required: [
                'title',
                'tagline',
                'role',
                'stack',
                'problem',
                'solution',
                'architecture',
                'impactMetrics',
                'features',
                'folderStructure',
                'readmeMarkdown',
                'files',
              ],
            },
          },
        })
      );

      return res.json(safeParseAiJson(response.text ?? '{}'));
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 15. Custom Structured Course & Dual-Mode Hands-On Projects Generator
  app.post('/api/ai/generate-course', async (req, res) => {
    try {
      const { topic, level, goalNote, profileContext } = req.body ?? {};
      if (!topic || typeof topic !== 'string') {
        return res.status(400).json({ error: 'Please specify a course topic or technology.' });
      }

      const ai = getAiClient();
      const prompt = `Create a thorough, practical, self-paced mini-course on "${topic}" (Level: ${level || 'Intermediate'}).

Learner Context: ${profileContext?.currentRole || 'Developer'} aiming for ${profileContext?.targetRole || topic}.
Custom Goal Focus: ${goalNote || 'Practical mastery with real-world architecture, runnable examples, and portfolio projects.'}

Generate:
1. title: Clear course title.
2. subtitle: 1-sentence practical outcome statement.
3. category: Short domain category (e.g. "AI Engineering", "Full-Stack", "Cloud & DevOps", "Data").
4. estimatedHours: e.g. "6 hours".
5. modules: Exactly 3 progressive modules, each with:
   - title, objective
   - lessons: 2 detailed lessons per module (6 total), each with:
     - title, duration (e.g. "25 min"), summary
     - contentMarkdown: Rich, clear multi-paragraph learning explanation covering mental models, real production design, and step-by-step walkthrough.
     - codeExample: Clean annotated code or command example.
     - keyTakeaways: 3 crisp bullet takeaways.
     - quiz: 1 multiple-choice check ({ question, options (4 choices), correctIndex (0-3), explanation }).
6. projects: 2 hands-on capstone project ideas ({ title, difficulty, description, stack, acceptanceCriteria (4 items), freeAiPrompt (a complete prompt the learner can run in free AI tools to scaffold/build it), selfCodedGuide (step-by-step build instructions for coding it from scratch using their own skills) }).`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You are a Principal Curriculum Designer creating clear, practical, code-backed engineering courses with hands-on projects suitable for both free AI-assisted building and pure manual coding.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                subtitle: { type: Type.STRING },
                category: { type: Type.STRING },
                estimatedHours: { type: Type.STRING },
                modules: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      objective: { type: Type.STRING },
                      lessons: {
                        type: Type.ARRAY,
                        items: {
                          type: Type.OBJECT,
                          properties: {
                            title: { type: Type.STRING },
                            duration: { type: Type.STRING },
                            summary: { type: Type.STRING },
                            contentMarkdown: { type: Type.STRING },
                            codeExample: { type: Type.STRING },
                            keyTakeaways: { type: Type.ARRAY, items: { type: Type.STRING } },
                            quiz: {
                              type: Type.OBJECT,
                              properties: {
                                question: { type: Type.STRING },
                                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                                correctIndex: { type: Type.INTEGER },
                                explanation: { type: Type.STRING },
                              },
                              required: ['question', 'options', 'correctIndex', 'explanation'],
                            },
                          },
                          required: [
                            'title',
                            'duration',
                            'summary',
                            'contentMarkdown',
                            'codeExample',
                            'keyTakeaways',
                            'quiz',
                          ],
                        },
                      },
                    },
                    required: ['title', 'objective', 'lessons'],
                  },
                },
                projects: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      difficulty: { type: Type.STRING },
                      description: { type: Type.STRING },
                      stack: { type: Type.ARRAY, items: { type: Type.STRING } },
                      acceptanceCriteria: { type: Type.ARRAY, items: { type: Type.STRING } },
                      freeAiPrompt: { type: Type.STRING },
                      selfCodedGuide: { type: Type.STRING },
                    },
                    required: [
                      'title',
                      'difficulty',
                      'description',
                      'stack',
                      'acceptanceCriteria',
                      'freeAiPrompt',
                      'selfCodedGuide',
                    ],
                  },
                },
              },
              required: ['title', 'subtitle', 'category', 'estimatedHours', 'modules', 'projects'],
            },
          },
        })
      );

      return res.json(safeParseAiJson(response.text ?? '{}'));
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // 16. Real-Time Scenario-Based Interview Simulator Step (Dynamic live escalations & signal scoring)
  app.post('/api/ai/scenario-interview-step', async (req, res) => {
    try {
      const {
        scenarioTitle,
        scenarioBrief,
        difficulty,
        turnNumber,
        totalTurns,
        turns,
        profileContext,
      } = req.body ?? {};
      if (!scenarioTitle) {
        return res.status(400).json({ error: 'Scenario title is required.' });
      }

      const ai = getAiClient();
      const tNum = Number(turnNumber) || 1;
      const total = Number(totalTurns) || 5;

      const historyBlock = Array.isArray(turns)
        ? turns
            .map(
              (t: { injectAlert: string; stakeholderRole: string; prompt: string; userResponse?: string }, idx: number) =>
                `Turn ${idx + 1} [${t.stakeholderRole} | Alert: ${t.injectAlert}]:\nPrompt: ${t.prompt}\nCandidate Decision: ${t.userResponse || '(pending)'}`
            )
            .join('\n\n')
        : '';

      const scenarioLexicon = buildAiPromptLexiconContext({
        targetRole: profileContext?.targetRole,
      });

      const prompt =
        tNum === 1
          ? `Launch Turn 1 of ${total} of a realistic Real-Time Scenario-Based Interview Simulation.

Scenario Title: ${scenarioTitle}
Scenario Setting & Constraints: ${scenarioBrief || scenarioTitle}
Intensity: ${difficulty === 'senior' ? 'Senior / Staff Incident Bar-Raiser (tight SLA, ambiguous trade-offs, executive scrutiny)' : 'Guided Realistic Simulation (clear structure, constructive pressure)'}
Candidate Profile: ${profileContext?.currentRole || 'Engineer'} (${profileContext?.yearsExperience || ''}) targeting ${profileContext?.targetRole || 'Senior Role'}.
${scenarioLexicon}

Generate the opening real-time situation:
- injectAlert: Short crisp status banner (e.g. "T+00:00 · P1 Alert: Checkout API Latency 4.8s, Error Rate 9%")
- stakeholderRole: Who is speaking right now (e.g. "Staff Incident Commander", "VP of Product", "Principal Architect")
- nextPrompt: A vivid, concrete real-time decision prompt (2-3 sentences) asking what the candidate does in the next 5 minutes.
- liveFeedback: ""
- signals: { decisionClarity: 0, technicalDepth: 0, stakeholderComposure: 0, tradeoffRigor: 0 }
- coachingTip: 1 crisp sentence on what strong real-time operators prioritize on Turn 1.`
          : `Continue Turn ${tNum} of ${total} of this Real-Time Scenario-Based Interview Simulation.

Scenario Title: ${scenarioTitle}
Scenario Setting: ${scenarioBrief || scenarioTitle}
Intensity: ${difficulty === 'senior' ? 'Senior / Staff Bar-Raiser' : 'Guided Realistic Simulation'}
Candidate Profile: ${profileContext?.currentRole || 'Engineer'} targeting ${profileContext?.targetRole || 'Senior Role'}.
${scenarioLexicon}

Live Simulation Log So Far:
${historyBlock}

Instructions:
1. Evaluate the candidate's latest response realistically and score 4 real-time signals (integers 1 to 100): decisionClarity, technicalDepth, stakeholderComposure, tradeoffRigor.
2. Provide liveFeedback: 1-2 crisp sentences reacting to the consequence of their exact decision (what improved and what risk remains, noting whether they used crisp ownership verbs and metrics).
3. Inject a realistic NEW escalation, twist, or stakeholder challenge for Turn ${tNum} of ${total} that directly responds to what the candidate just decided:
   - injectAlert: Crisp timestamped/status inject headline (e.g. "T+08:00 · Escalation: Rollback blocked by DB schema migration")
   - stakeholderRole: Realistic stakeholder speaking now
   - nextPrompt: Focused 2-3 sentence real-time challenge requiring a concrete call.
   - coachingTip: 1 short hint on handling this escalation effectively.`;

      const response = await generateWithRetry(() =>
        ai.models.generateContent({
          model: FREE_LITE_MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You run realistic, high-fidelity real-time workplace and engineering scenario interviews. React directly to the candidate’s choices with plausible consequences and realistic pressure—never generic textbook questions.',
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                injectAlert: { type: Type.STRING },
                stakeholderRole: { type: Type.STRING },
                nextPrompt: { type: Type.STRING },
                liveFeedback: { type: Type.STRING },
                signals: {
                  type: Type.OBJECT,
                  properties: {
                    decisionClarity: { type: Type.INTEGER },
                    technicalDepth: { type: Type.INTEGER },
                    stakeholderComposure: { type: Type.INTEGER },
                    tradeoffRigor: { type: Type.INTEGER },
                  },
                  required: [
                    'decisionClarity',
                    'technicalDepth',
                    'stakeholderComposure',
                    'tradeoffRigor',
                  ],
                },
                coachingTip: { type: Type.STRING },
              },
              required: [
                'injectAlert',
                'stakeholderRole',
                'nextPrompt',
                'liveFeedback',
                'signals',
                'coachingTip',
              ],
            },
          },
        })
      );

      return res.json(safeParseAiJson(response.text ?? '{}'));
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  // Free Google AI Mode (Gemini Flash + Live Google Search Grounding) & Gemini Free Fast Chat
  // Included free for ALL users (Free, Pro, Enterprise, and Guest) — strictly uses free-tier Gemini models.
  app.post('/api/ai/google-ai-mode', async (req, res) => {
    try {
      const rawQuery = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
      if (!rawQuery) {
        return res.status(400).json({ error: 'Please enter a question or search prompt.' });
      }
      const query = rawQuery.slice(0, 2000);
      const mode: 'ai-mode' | 'gemini-free' =
        req.body?.mode === 'gemini-free' ? 'gemini-free' : 'ai-mode';

      const history = Array.isArray(req.body?.history)
        ? req.body.history
            .slice(-8)
            .map((m: { role?: string; text?: string }) => ({
              role: m?.role === 'assistant' ? 'Assistant' : 'User',
              text: typeof m?.text === 'string' ? m.text.trim().slice(0, 600) : '',
            }))
            .filter((m: { text: string }) => Boolean(m.text))
        : [];

      const ctx = req.body?.workspaceContext && typeof req.body.workspaceContext === 'object'
        ? (req.body.workspaceContext as {
            name?: string;
            targetRole?: string;
            skills?: string[];
            currentRoute?: string;
          })
        : null;

      const contextLines: string[] = [];
      if (ctx?.targetRole) contextLines.push(`Target Role: ${sanitizeShortText(ctx.targetRole, 80)}`);
      if (Array.isArray(ctx?.skills) && ctx.skills.length > 0) {
        contextLines.push(
          `Key Skills: ${ctx.skills
            .slice(0, 8)
            .map((s) => sanitizeShortText(s, 36))
            .filter(Boolean)
            .join(', ')}`
        );
      }
      if (ctx?.currentRoute) contextLines.push(`Current Page: ${sanitizeShortText(ctx.currentRoute, 60)}`);

      const historyBlock = history.length
        ? `Recent Conversation:\n${history.map((h: { role: string; text: string }) => `${h.role}: ${h.text}`).join('\n')}\n\n`
        : '';

      const contextBlock = contextLines.length
        ? `User Workspace Context (use only when relevant to the question):\n${contextLines.join(' | ')}\n\n`
        : '';

      const contents = `${contextBlock}${historyBlock}User Question:\n${query}`;

      const ai = getAiClient();
      const googleAiModeUrl = `https://www.google.com/search?udm=50&q=${encodeURIComponent(query.slice(0, 300))}`;

      if (mode === 'gemini-free') {
        const response = await generateWithRetry(() =>
          ai.models.generateContent({
            model: FREE_LITE_MODEL_NAME,
            contents,
            config: {
              systemInstruction:
                'You are Gemini Free inside PathFinder Studio — a fast, clear, practical AI assistant available to all users. Give concise, well-structured, directly actionable answers in plain text or light bullets.',
            },
          })
        );

        const reply = (response.text ?? '').trim();
        return res.json({
          reply: reply || 'I could not generate an answer right now. Please try rephrasing your question.',
          sources: [],
          searchQueries: [],
          googleAiModeUrl,
          mode: 'gemini-free',
          modelLabel: 'Gemini Free (Flash Lite)',
        });
      }

      // Google AI Mode: try live Google Search grounding first; if free-tier grounding quota is exhausted (429),
      // answer using a live Gemini Free (gemini-3.5-flash-lite) call and provide a direct Google AI Mode link.
      try {
        const response = await ai.models.generateContent({
          model: MODEL_NAME,
          contents,
          config: {
            systemInstruction:
              'You are Google AI Mode powered by Gemini inside PathFinder Studio, grounded in live Google Search results. Give clear, up-to-date, accurate answers with concise structure and practical takeaways. Cite key facts naturally and never invent URLs.',
            tools: [{ googleSearch: {} }],
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          },
        });

        const reply = (response.text ?? '').trim();
        const groundingMeta = response.candidates?.[0]?.groundingMetadata as
          | {
              webSearchQueries?: string[];
              groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
            }
          | undefined;

        const seenUrls = new Set<string>();
        const sources: { title: string; uri: string }[] = [];
        for (const chunk of groundingMeta?.groundingChunks || []) {
          const uri = typeof chunk?.web?.uri === 'string' ? chunk.web.uri.trim() : '';
          if (!uri || (!uri.startsWith('https://') && !uri.startsWith('http://')) || seenUrls.has(uri)) {
            continue;
          }
          seenUrls.add(uri);
          const title =
            typeof chunk?.web?.title === 'string' && chunk.web.title.trim()
              ? chunk.web.title.trim().slice(0, 120)
              : uri;
          sources.push({ title, uri });
          if (sources.length >= 6) break;
        }

        const searchQueries = Array.isArray(groundingMeta?.webSearchQueries)
          ? groundingMeta.webSearchQueries
              .filter((q): q is string => typeof q === 'string' && Boolean(q.trim()))
              .slice(0, 4)
          : [];

        return res.json({
          reply: reply || 'I could not find a complete answer right now. Try refining your search prompt.',
          sources,
          searchQueries,
          googleAiModeUrl,
          mode: 'ai-mode',
          modelLabel: 'Google AI Mode · Gemini Flash (Free)',
        });
      } catch (searchErr: unknown) {
        const details = extractErrorDetails(searchErr);
        const canFallback =
          details.status === 429 ||
          details.status === 500 ||
          details.status === 502 ||
          details.status === 503 ||
          details.status === 504;
        if (!canFallback) {
          throw searchErr;
        }
        const fallbackResponse = await generateWithRetry(() =>
          ai.models.generateContent({
            model: FREE_LITE_MODEL_NAME,
            contents,
            config: {
              systemInstruction:
                'You are Gemini Free inside PathFinder Studio. Provide a clear, accurate, well-structured answer in plain text or crisp bullets. If the question depends on live breaking updates, mention that the user can click "Open in Google AI Mode" for live web results.',
            },
          })
        );
        const reply = (fallbackResponse.text ?? '').trim();
        return res.json({
          reply: reply || 'I could not generate an answer right now. Please try again.',
          sources: [],
          searchQueries: [],
          googleAiModeUrl,
          fallbackNote:
            details.status === 429
              ? 'Answered with Gemini Free (Flash Lite). Live web grounding quota is currently capped on this key — use "Open in Google AI Mode" below for live web search.'
              : 'Answered with Gemini Free (Flash Lite) while live web grounding recovers from high demand. Use "Open in Google AI Mode" below for live web search.',
          mode: 'ai-mode',
          modelLabel: 'Gemini Free (Flash Lite)',
        });
      }
    } catch (err: unknown) {
      const { status, message } = extractErrorDetails(err);
      return res.status(status).json({ error: message });
    }
  });

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'pathfinder-studio' });
  });

  // Return clean JSON 404 for unknown API routes (never HTML)
  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  // Global Express error handler returning clean JSON for malformed JSON or oversized payloads
  app.use(
    (
      err: { status?: number; statusCode?: number; type?: string; message?: string },
      req: express.Request,
      res: express.Response,
      next: express.NextFunction
    ) => {
      if (!err) return next();
      if (res.headersSent) return next(err);
      if (err.type === 'entity.too.large' || err.status === 413) {
        return res
          .status(413)
          .json({ error: 'Uploaded file or payload is too large. Keep uploads under 4 MB.' });
      }
      if (err.type === 'entity.parse.failed' || err.status === 400) {
        return res.status(400).json({ error: 'Malformed JSON request payload.' });
      }
      if (req.path.startsWith('/api/')) {
        const status = err.statusCode || err.status || 500;
        return res
          .status(status >= 400 && status < 600 ? status : 500)
          .json({ error: err.message || 'Internal server error.' });
      }
      return next(err);
    }
  );

  const httpServer = http.createServer(app);

  const distCandidates = [
    path.resolve(__dirname, 'dist'),
    path.resolve(process.cwd(), 'dist'),
    ...(fs.existsSync(path.join(__dirname, 'assets')) ? [__dirname] : []),
  ];
  const distPath =
    distCandidates.find((dir) => fs.existsSync(path.join(dir, 'index.html'))) ||
    path.resolve(__dirname, 'dist');
  const hasDistBuild = fs.existsSync(path.join(distPath, 'index.html'));
  const isCloudRun = Boolean(process.env.K_SERVICE || process.env.CLOUD_RUN_JOB);
  const isDevEnv = process.env.NODE_ENV === 'development';
  const isProduction =
    !isDevEnv &&
    (process.env.NODE_ENV === 'production' || isCloudRun || hasDistBuild);

  if (!isProduction) {
    // Self-heal any browser tab stuck on an old cached Service Worker in dev preview
    app.get('/sw.js', (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=UTF-8');
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.send(
        `self.addEventListener('install', () => self.skipWaiting());\n` +
          `self.addEventListener('activate', (e) => {\n` +
          `  e.waitUntil((async () => {\n` +
          `    const keys = await caches.keys();\n` +
          `    await Promise.all(keys.map((k) => caches.delete(k)));\n` +
          `    await self.registration.unregister();\n` +
          `    const clients = await self.clients.matchAll({ type: 'window' });\n` +
          `    clients.forEach((c) => c.navigate(c.url));\n` +
          `  })());\n` +
          `});\n`
      );
    });

    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        ws: { server: httpServer },
        hmr: process.env.DISABLE_HMR === 'true' ? false : true,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.webmanifest'
          ) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        return next();
      }
      // Never serve index.html for missing JS/CSS/media/manifest assets (prevents blank MIME mismatch errors)
      if (
        req.path.startsWith('/assets/') ||
        /\.(?:js|mjs|css|map|png|jpg|jpeg|svg|ico|webp|woff|woff2|json|webmanifest|txt)$/i.test(
          req.path
        )
      ) {
        return res.status(404).end();
      }
      const indexFile = path.join(distPath, 'index.html');
      if (!fs.existsSync(indexFile)) {
        return res.status(503).json({ error: 'Application build assets not found.' });
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      return res.sendFile(indexFile);
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `PathFinder Studio running on http://0.0.0.0:${PORT} (${isProduction ? 'production' : 'development'})`
    );
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down PathFinder Studio gracefully...`);
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
