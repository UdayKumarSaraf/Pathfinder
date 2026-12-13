export interface AdminAuthStatus {
  configured: boolean;
  mode: 'env-secret' | 'claimed-session' | 'needs-setup';
  authenticated: boolean;
  ownerEmail: string;
  activeSessionsCount: number;
}

export interface AdminEndpointMetric {
  method: string;
  path: string;
  calls: number;
  errors: number;
  errorRatePct: number;
  avgDurationMs: number;
  p95DurationMs: number;
  maxDurationMs: number;
  lastStatus: number;
  lastCalledAt: string;
}

export interface AdminRequestLog {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  statusCode: number;
  durationMs: number;
  isAi: boolean;
  errorHint?: string;
}

export interface AdminTelemetryEvent {
  id: string;
  timestamp: string;
  type: 'page_view' | 'client_error' | 'workspace_snapshot' | 'feature_action';
  route: string;
  message: string;
  sessionId: string;
}

export interface AdminWorkspaceSnapshot {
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

export interface AdminOverviewData {
  generatedAt: string;
  system: {
    status: 'healthy' | 'degraded';
    uptimeSec: number;
    startedAt: string;
    nodeVersion: string;
    platform: string;
    environment: string;
    modelName: string;
    memory: {
      rssMb: number;
      heapUsedMb: number;
      heapTotalMb: number;
      systemFreeMb: number;
      systemTotalMb: number;
    };
    readiness: {
      geminiApiKeyConfigured: boolean;
      adminPasscodeEnvConfigured: boolean;
      appUrlConfigured: boolean;
      firebaseProjectConfigured: boolean;
      ownerEmail: string;
    };
  };
  metrics: {
    totalApiRequests: number;
    totalApiErrors: number;
    apiErrorRatePct: number;
    totalAiRequests: number;
    totalAiErrors: number;
    aiErrorRatePct: number;
    aiLatencyP50Ms: number;
    aiLatencyP95Ms: number;
    activeAdminSessions: number;
    clientErrorCount: number;
  };
  endpoints: AdminEndpointMetric[];
  recentRequests: AdminRequestLog[];
  clientErrors: AdminTelemetryEvent[];
  telemetryEvents: AdminTelemetryEvent[];
  routeBreakdown: { route: string; visits: number }[];
  workspaceAggregates: {
    sessions: number;
    totalProfiles: number;
    totalTasks: number;
    completedTasks: number;
    totalProjects: number;
    totalInterviews: number;
    totalReframes: number;
    totalCompletedLessons: number;
  };
  workspaceSnapshots: AdminWorkspaceSnapshot[];
}

let inMemorySessionId: string | null = null;

export function getTelemetrySessionId(): string {
  if (inMemorySessionId) return inMemorySessionId;
  try {
    const existing = window.sessionStorage.getItem('pf_telemetry_sid');
    if (existing) {
      inMemorySessionId = existing;
      return existing;
    }
    const created = `sess_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    window.sessionStorage.setItem('pf_telemetry_sid', created);
    inMemorySessionId = created;
    return created;
  } catch {
    inMemorySessionId = `sess_${Date.now().toString(36)}`;
    return inMemorySessionId;
  }
}

export function sendTelemetryEvent(payload: {
  type: 'page_view' | 'client_error' | 'workspace_snapshot' | 'feature_action';
  route: string;
  message?: string;
  snapshot?: Record<string, string | number | boolean>;
}): void {
  try {
    const body = JSON.stringify({
      ...payload,
      sessionId: getTelemetrySessionId(),
    });
    fetch('/api/telemetry/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {
      // Telemetry failures must never disrupt user workflows
    });
  } catch {
    // Ignore serialization or network issues
  }
}

async function parseAdminResponse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Admin request failed (${res.status})`);
  }
  return data as T;
}

export async function getAdminAuthStatus(token?: string | null): Promise<AdminAuthStatus> {
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch('/api/admin/auth/status', { headers });
  return parseAdminResponse<AdminAuthStatus>(res);
}

export async function setupAdminPasscode(
  passcode: string
): Promise<{ token: string; expiresAt: string; mode: string }> {
  const res = await fetch('/api/admin/auth/setup', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  return parseAdminResponse(res);
}

export async function loginAdmin(
  passcode: string
): Promise<{ token: string; expiresAt: string; mode: string }> {
  const res = await fetch('/api/admin/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ passcode }),
  });
  return parseAdminResponse(res);
}

export async function logoutAdmin(token: string): Promise<void> {
  await fetch('/api/admin/auth/logout', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  }).catch(() => {});
}

export async function fetchAdminOverview(token: string): Promise<AdminOverviewData> {
  const res = await fetch('/api/admin/overview', {
    headers: { Authorization: `Bearer ${token}` },
  });
  return parseAdminResponse<AdminOverviewData>(res);
}

export async function clearAdminLogs(
  token: string,
  scope: 'all' | 'requests' | 'telemetry' = 'all'
): Promise<{ cleared: boolean; scope: string; timestamp: string }> {
  const res = await fetch('/api/admin/logs/clear', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ scope }),
  });
  return parseAdminResponse(res);
}
