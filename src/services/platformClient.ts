import {
  AdminPortalAuthStatus,
  AdminPortalDashboardData,
  AdminPortalUserInfo,
  EffectiveUserEntitlement,
  PlanTier,
  PlatformConfig,
  SupportMessage,
  SupportTicket,
  UserPlanOverride,
} from '../types/platform';
import { getTelemetrySessionId } from './adminClient';

async function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs = 25000
): Promise<Response> {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, {
      ...init,
      signal: controller.signal,
    });
  } catch (err: unknown) {
    if ((err as { name?: string })?.name === 'AbortError') {
      throw new Error('The request timed out. Please try again.');
    }
    throw err;
  } finally {
    window.clearTimeout(timer);
  }
}

async function parseJsonResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

// ============================================================================
// PUBLIC REAL-TIME PLATFORM CONFIG & ENTITLEMENT CLIENT
// ============================================================================
export async function fetchPublicPlatformConfig(
  userEmail?: string
): Promise<{ config: PlatformConfig; entitlement: EffectiveUserEntitlement }> {
  const params = new URLSearchParams();
  if (userEmail && userEmail.trim()) {
    params.set('email', userEmail.trim().toLowerCase());
  }
  const qs = params.toString() ? `?${params.toString()}` : '';
  const res = await fetchWithTimeout(`/api/platform/config${qs}`, undefined, 20000);
  return parseJsonResponse(res);
}

// ============================================================================
// REAL-TIME AI SUPPORT AGENT CLIENT
// ============================================================================
export async function sendSupportChatMessage(payload: {
  message: string;
  history: { sender: 'user' | 'ai' | 'admin'; text: string }[];
  userEmail?: string;
  userName?: string;
  currentRoute?: string;
  ticketId?: string;
}): Promise<{
  reply: string;
  suggestedActions: { label: string; route?: string; action?: 'pricing' | 'install' | 'escalate' }[];
  shouldEscalate: boolean;
  ticketId: string;
}> {
  const res = await fetchWithTimeout(
    '/api/support/chat',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        sessionId: getTelemetrySessionId(),
      }),
    },
    65000
  );
  return parseJsonResponse(res);
}

export async function escalateSupportTicket(payload: {
  subject: string;
  summary: string;
  userEmail?: string;
  userName?: string;
  currentRoute?: string;
  ticketId?: string;
  messages?: SupportMessage[];
}): Promise<{ ticket: SupportTicket }> {
  const res = await fetchWithTimeout(
    '/api/support/escalate',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...payload,
        sessionId: getTelemetrySessionId(),
      }),
    },
    25000
  );
  return parseJsonResponse(res);
}

export async function fetchMySupportTickets(): Promise<{ tickets: SupportTicket[] }> {
  const sid = encodeURIComponent(getTelemetrySessionId());
  const res = await fetchWithTimeout(`/api/support/tickets?sessionId=${sid}`, undefined, 20000);
  return parseJsonResponse(res);
}

// ============================================================================
// FREE GOOGLE AI MODE (GEMINI FLASH + LIVE SEARCH) & GEMINI FREE FAST CHAT
// ============================================================================
export interface GoogleAiModeSource {
  title: string;
  uri: string;
}

export interface GoogleAiModeResponse {
  reply: string;
  sources: GoogleAiModeSource[];
  searchQueries: string[];
  googleAiModeUrl?: string;
  fallbackNote?: string;
  mode: 'ai-mode' | 'gemini-free';
  modelLabel: string;
}

export async function sendGoogleAiModeQuery(payload: {
  query: string;
  mode: 'ai-mode' | 'gemini-free';
  history: { role: 'user' | 'assistant'; text: string }[];
  workspaceContext?: {
    name?: string;
    targetRole?: string;
    skills?: string[];
    currentRoute?: string;
  };
}): Promise<GoogleAiModeResponse> {
  const res = await fetchWithTimeout(
    '/api/ai/google-ai-mode',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    },
    65000
  );
  return parseJsonResponse(res);
}

// ============================================================================
// SEPARATE ADMIN PORTAL AUTH & CONTROL CLIENT (IN-MEMORY BEARER TOKENS ONLY)
// ============================================================================
async function buildOwnerPortalHeaders(
  token?: string | null,
  includeJson = false
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {};
  if (includeJson) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  try {
    const { auth } = await import('../firebase');
    const idToken = auth.currentUser ? await auth.currentUser.getIdToken() : null;
    if (idToken) {
      headers['X-Firebase-Id-Token'] = idToken;
    }
  } catch {
    // Non-owner callers omit the token and are rejected server-side
  }
  return headers;
}

export async function getPortalAuthStatus(token?: string | null): Promise<AdminPortalAuthStatus> {
  const headers = await buildOwnerPortalHeaders(token);
  const res = await fetchWithTimeout('/api/admin-portal/auth/status', { headers });
  return parseJsonResponse(res);
}

export async function signupAdminPortal(payload: {
  fullName: string;
  email: string;
  password: string;
  accessCode?: string;
}): Promise<{ token: string; expiresAt: string; admin: AdminPortalUserInfo }> {
  const headers = await buildOwnerPortalHeaders(null, true);
  const res = await fetchWithTimeout('/api/admin-portal/auth/signup', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res);
}

export async function loginAdminPortal(payload: {
  email?: string;
  password?: string;
  masterPasscode?: string;
}): Promise<{ token: string; expiresAt: string; admin: AdminPortalUserInfo }> {
  const headers = await buildOwnerPortalHeaders(null, true);
  const res = await fetchWithTimeout('/api/admin-portal/auth/login', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res);
}

export async function logoutAdminPortal(token: string): Promise<void> {
  const headers = await buildOwnerPortalHeaders(token);
  await fetchWithTimeout('/api/admin-portal/auth/logout', {
    method: 'POST',
    headers,
  }).catch(() => {});
}

export async function fetchAdminPortalDashboard(token: string): Promise<AdminPortalDashboardData> {
  const headers = await buildOwnerPortalHeaders(token);
  const res = await fetchWithTimeout('/api/admin-portal/dashboard', { headers });
  return parseJsonResponse(res);
}

export async function saveAdminPortalConfig(
  token: string,
  config: PlatformConfig
): Promise<{ config: PlatformConfig; broadcastCount: number }> {
  const headers = await buildOwnerPortalHeaders(token, true);
  const res = await fetchWithTimeout('/api/admin-portal/config', {
    method: 'PUT',
    headers,
    body: JSON.stringify({ config }),
  });
  return parseJsonResponse(res);
}

export async function upsertUserPlanOverride(
  token: string,
  override: {
    email: string;
    displayName?: string;
    tier: PlanTier;
    status: 'active' | 'suspended';
    bonusAiCredits: number;
    note?: string;
  }
): Promise<{ userOverrides: UserPlanOverride[] }> {
  const headers = await buildOwnerPortalHeaders(token, true);
  const res = await fetchWithTimeout('/api/admin-portal/users', {
    method: 'POST',
    headers,
    body: JSON.stringify(override),
  });
  return parseJsonResponse(res);
}

export async function deleteUserPlanOverride(
  token: string,
  email: string
): Promise<{ userOverrides: UserPlanOverride[] }> {
  const headers = await buildOwnerPortalHeaders(token);
  const res = await fetchWithTimeout(`/api/admin-portal/users/${encodeURIComponent(email)}`, {
    method: 'DELETE',
    headers,
  });
  return parseJsonResponse(res);
}

export async function replyToSupportTicket(
  token: string,
  ticketId: string,
  replyText: string,
  status?: SupportTicket['status']
): Promise<{ ticket: SupportTicket }> {
  const headers = await buildOwnerPortalHeaders(token, true);
  const res = await fetchWithTimeout(`/api/admin-portal/tickets/${encodeURIComponent(ticketId)}/reply`, {
    method: 'POST',
    headers,
    body: JSON.stringify({ replyText, status }),
  });
  return parseJsonResponse(res);
}

export async function updateSupportTicketStatus(
  token: string,
  ticketId: string,
  status: SupportTicket['status']
): Promise<{ ticket: SupportTicket }> {
  const headers = await buildOwnerPortalHeaders(token, true);
  const res = await fetchWithTimeout(`/api/admin-portal/tickets/${encodeURIComponent(ticketId)}/status`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify({ status }),
  });
  return parseJsonResponse(res);
}

export interface QaRunHistoryRecord {
  runDate: string;
  executedAt: string;
  totalCases: number;
  passed: number;
  failed: number;
  passRate: string;
  status: string;
  sheetsCount: number;
}

export interface QaWorkbookMeta {
  available: boolean;
  fileName: string;
  fileSizeBytes: number;
  lastUpdatedAt: string | null;
  lastRunDate: string | null;
  sheets: string[];
  latestSummary: {
    totalCases: number;
    passed: number;
    failed: number;
    passRate: string;
    status: string;
  } | null;
  history: QaRunHistoryRecord[];
}

export async function fetchPortalQaWorkbookMeta(token: string): Promise<QaWorkbookMeta> {
  const headers = await buildOwnerPortalHeaders(token);
  const res = await fetchWithTimeout('/api/admin-portal/qa-workbook/meta', { headers });
  return parseJsonResponse<QaWorkbookMeta>(res);
}

export async function triggerPortalQaWorkbookRun(token: string): Promise<QaWorkbookMeta> {
  const headers = await buildOwnerPortalHeaders(token, true);
  const res = await fetchWithTimeout(
    '/api/admin-portal/qa-workbook/run',
    {
      method: 'POST',
      headers,
    },
    60000
  );
  return parseJsonResponse<QaWorkbookMeta>(res);
}

export async function downloadPortalQaWorkbook(token: string): Promise<string> {
  const headers = await buildOwnerPortalHeaders(token);
  const res = await fetchWithTimeout('/api/admin-portal/qa-workbook/download', { headers }, 35000);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error || `Failed to download QA workbook (${res.status})`);
  }
  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const fileName = match?.[1] || `PathFinder-Studio-Master-QA-Report-${new Date().toISOString().slice(0, 10)}.xlsx`;
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return fileName;
}

