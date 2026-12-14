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
  const res = await fetch(`/api/platform/config${qs}`);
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
  const res = await fetch('/api/support/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      sessionId: getTelemetrySessionId(),
    }),
  });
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
  const res = await fetch('/api/support/escalate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...payload,
      sessionId: getTelemetrySessionId(),
    }),
  });
  return parseJsonResponse(res);
}

export async function fetchMySupportTickets(): Promise<{ tickets: SupportTicket[] }> {
  const sid = encodeURIComponent(getTelemetrySessionId());
  const res = await fetch(`/api/support/tickets?sessionId=${sid}`);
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
  const res = await fetch('/api/ai/google-ai-mode', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res);
}

// ============================================================================
// SEPARATE ADMIN PORTAL AUTH & CONTROL CLIENT (IN-MEMORY BEARER TOKENS ONLY)
// ============================================================================
export async function getPortalAuthStatus(token?: string | null): Promise<AdminPortalAuthStatus> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch('/api/admin-portal/auth/status', { headers });
  return parseJsonResponse(res);
}

export async function signupAdminPortal(payload: {
  fullName: string;
  email: string;
  password: string;
  accessCode?: string;
}): Promise<{ token: string; expiresAt: string; admin: AdminPortalUserInfo }> {
  const res = await fetch('/api/admin-portal/auth/signup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res);
}

export async function loginAdminPortal(payload: {
  email?: string;
  password?: string;
  masterPasscode?: string;
}): Promise<{ token: string; expiresAt: string; admin: AdminPortalUserInfo }> {
  const res = await fetch('/api/admin-portal/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseJsonResponse(res);
}

export async function logoutAdminPortal(token: string): Promise<void> {
  await fetch('/api/admin-portal/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => {});
}

export async function fetchAdminPortalDashboard(token: string): Promise<AdminPortalDashboardData> {
  const res = await fetch('/api/admin-portal/dashboard', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonResponse(res);
}

export async function saveAdminPortalConfig(
  token: string,
  config: PlatformConfig
): Promise<{ config: PlatformConfig; broadcastCount: number }> {
  const res = await fetch('/api/admin-portal/config', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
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
  const res = await fetch('/api/admin-portal/users', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(override),
  });
  return parseJsonResponse(res);
}

export async function deleteUserPlanOverride(
  token: string,
  email: string
): Promise<{ userOverrides: UserPlanOverride[] }> {
  const res = await fetch(`/api/admin-portal/users/${encodeURIComponent(email)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseJsonResponse(res);
}

export async function replyToSupportTicket(
  token: string,
  ticketId: string,
  replyText: string,
  status?: SupportTicket['status']
): Promise<{ ticket: SupportTicket }> {
  const res = await fetch(`/api/admin-portal/tickets/${encodeURIComponent(ticketId)}/reply`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ replyText, status }),
  });
  return parseJsonResponse(res);
}

export async function updateSupportTicketStatus(
  token: string,
  ticketId: string,
  status: SupportTicket['status']
): Promise<{ ticket: SupportTicket }> {
  const res = await fetch(`/api/admin-portal/tickets/${encodeURIComponent(ticketId)}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status }),
  });
  return parseJsonResponse(res);
}
