import { WorkspaceProfile } from '../types';
import { googleFetchJson, WorkspaceApiError } from './googleWorkspace';

const TASKS_BASE = 'https://tasks.googleapis.com/tasks/v1';
const KEEP_BASE = 'https://keep.googleapis.com/v1';
const DRIVE_BASE = 'https://www.googleapis.com/drive/v3/files';
const DOCS_BASE = 'https://docs.googleapis.com/v1/documents';
const SLIDES_BASE = 'https://slides.googleapis.com/v1/presentations';
const MEET_BASE = 'https://meet.googleapis.com/v2/spaces';
const CHAT_BASE = 'https://chat.googleapis.com/v1';
const GCP_PROJECT_ID = 'gen-lang-client-0219162007';

export type WorkspaceSuiteTier = 'guest' | 'free' | 'pro' | 'team' | 'enterprise';
export type OrgRole = 'owner' | 'admin' | 'member' | 'guest';

export interface WorkspaceCapabilities {
  tier: WorkspaceSuiteTier;
  dbWritesAllowed: boolean;
  maxLinkedResources: number; // -1 = unlimited
  maxTaskLists: number;
  smartTaskExtraction: boolean;
  keepTwoWaySync: boolean;
  docsSlidesGeneration: boolean;
  docsSlidesCoEdit: boolean;
  meetScheduledMilestones: boolean;
  maxChatWebhooks: number;
  chatRestSpaces: boolean;
  orgCollaborativeFeatures: boolean;
}

export interface WorkspaceEntitlementResponse {
  user: {
    authenticated: boolean;
    isAnonymous: boolean;
    uid: string | null;
    email: string | null;
    isOwner: boolean;
  };
  orgId: string | null;
  orgRole: OrgRole | null;
  capabilities: WorkspaceCapabilities;
  metadataCacheTtlSec: number;
}

export function getClientFallbackCapabilities(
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

// ==================== BACKEND ENTITLEMENT, WEBHOOK & METADATA CACHE ====================

function buildSuiteHeaders(opts?: {
  idToken?: string | null;
  activeOrgId?: string | null;
  orgRole?: OrgRole | null;
  tierPreview?: WorkspaceSuiteTier | null;
}): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts?.idToken) headers['X-Firebase-Id-Token'] = opts.idToken;
  if (opts?.activeOrgId) headers['X-Active-Org-Id'] = opts.activeOrgId;
  if (opts?.orgRole) headers['X-Active-Org-Role'] = opts.orgRole;
  if (opts?.tierPreview) headers['X-Workspace-Tier-Preview'] = opts.tierPreview;
  return headers;
}

export async function fetchWorkspaceEntitlement(opts?: {
  idToken?: string | null;
  activeOrgId?: string | null;
  orgRole?: OrgRole | null;
  tierPreview?: WorkspaceSuiteTier | null;
}): Promise<WorkspaceEntitlementResponse> {
  const res = await fetch('/api/workspace/entitlement', {
    headers: buildSuiteHeaders(opts),
  });
  if (!res.ok) {
    throw new Error(`Failed to resolve workspace entitlement (${res.status}).`);
  }
  return (await res.json()) as WorkspaceEntitlementResponse;
}

export async function sendChatWebhookViaBackend(params: {
  idToken?: string | null;
  webhookUrl: string;
  text: string;
  configuredWebhookCount: number;
  activeOrgId?: string | null;
  orgRole?: OrgRole | null;
  tierPreview?: WorkspaceSuiteTier | null;
}): Promise<{ delivered: boolean; status: number; deliveredAt: string }> {
  const res = await fetch('/api/workspace/chat/webhook', {
    method: 'POST',
    headers: buildSuiteHeaders(params),
    body: JSON.stringify({
      webhookUrl: params.webhookUrl,
      text: params.text,
      configuredWebhookCount: params.configuredWebhookCount,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    delivered?: boolean;
    status?: number;
    deliveredAt?: string;
  };
  if (!res.ok) {
    throw new Error(data.error || `Webhook relay failed (${res.status}).`);
  }
  return {
    delivered: Boolean(data.delivered),
    status: Number(data.status || 200),
    deliveredAt: String(data.deliveredAt || new Date().toISOString()),
  };
}

export interface ExtractedSmartTask {
  title: string;
  dueIso: string | null;
  dueLabel: string;
  priority: 'high' | 'normal';
  assigneeHint: string | null;
  notes: string;
}

export async function extractSmartTasksViaBackend(params: {
  idToken?: string | null;
  text: string;
  activeOrgId?: string | null;
  orgRole?: OrgRole | null;
  tierPreview?: WorkspaceSuiteTier | null;
}): Promise<{ extractedCount: number; tasks: ExtractedSmartTask[] }> {
  const res = await fetch('/api/workspace/extract-tasks', {
    method: 'POST',
    headers: buildSuiteHeaders(params),
    body: JSON.stringify({ text: params.text }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    extractedCount?: number;
    tasks?: ExtractedSmartTask[];
  };
  if (!res.ok) {
    throw new Error(data.error || `Smart task extraction failed (${res.status}).`);
  }
  return {
    extractedCount: Number(data.extractedCount || 0),
    tasks: Array.isArray(data.tasks) ? data.tasks : [],
  };
}

export async function fetchCachedWorkspaceMetadata<T>(params: {
  idToken?: string | null;
  provider: string;
  scope: string;
}): Promise<{ hit: boolean; cachedAt?: string; data: T | null }> {
  if (!params.idToken) return { hit: false, data: null };
  try {
    const qs = new URLSearchParams({ provider: params.provider, scope: params.scope });
    const res = await fetch(`/api/workspace/metadata-cache?${qs.toString()}`, {
      headers: buildSuiteHeaders({ idToken: params.idToken }),
    });
    if (!res.ok) return { hit: false, data: null };
    return (await res.json()) as { hit: boolean; cachedAt?: string; data: T | null };
  } catch {
    return { hit: false, data: null };
  }
}

export async function storeCachedWorkspaceMetadata<T>(params: {
  idToken?: string | null;
  provider: string;
  scope: string;
  data: T;
}): Promise<void> {
  if (!params.idToken) return;
  try {
    await fetch('/api/workspace/metadata-cache', {
      method: 'POST',
      headers: buildSuiteHeaders({ idToken: params.idToken }),
      body: JSON.stringify({
        provider: params.provider,
        scope: params.scope,
        data: params.data,
      }),
    });
  } catch {
    // Non-blocking cache write
  }
}

// ==================== GOOGLE TASKS API ====================

export interface GoogleTaskListItem {
  id: string;
  title: string;
  updated?: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string;
  status: 'needsAction' | 'completed';
  due?: string;
  updated?: string;
  webViewLink?: string;
}

export async function listGoogleTaskLists(accessToken: string): Promise<GoogleTaskListItem[]> {
  const data = await googleFetchJson<{ items?: GoogleTaskListItem[] }>(
    `${TASKS_BASE}/users/@me/lists?maxResults=25`,
    accessToken
  );
  return data.items || [];
}

export async function listGoogleTasks(
  accessToken: string,
  taskListId = '@default'
): Promise<GoogleTaskItem[]> {
  const data = await googleFetchJson<{ items?: GoogleTaskItem[] }>(
    `${TASKS_BASE}/lists/${encodeURIComponent(taskListId)}/tasks?maxResults=50&showCompleted=true&showHidden=false`,
    accessToken
  );
  return (data.items || []).filter((t) => Boolean(t.title?.trim()));
}

export async function createGoogleTask(
  accessToken: string,
  taskListId: string,
  params: { title: string; notes?: string; dueIso?: string | null }
): Promise<GoogleTaskItem> {
  const body: Record<string, string> = { title: params.title.trim() };
  if (params.notes?.trim()) body.notes = params.notes.trim();
  if (params.dueIso) body.due = params.dueIso;
  return googleFetchJson<GoogleTaskItem>(
    `${TASKS_BASE}/lists/${encodeURIComponent(taskListId)}/tasks`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify(body),
    }
  );
}

export async function toggleGoogleTaskStatus(
  accessToken: string,
  taskListId: string,
  taskId: string,
  completed: boolean
): Promise<GoogleTaskItem> {
  return googleFetchJson<GoogleTaskItem>(
    `${TASKS_BASE}/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    accessToken,
    {
      method: 'PATCH',
      body: JSON.stringify({
        status: completed ? 'completed' : 'needsAction',
        completed: completed ? new Date().toISOString() : null,
      }),
    }
  );
}

export async function deleteGoogleTask(
  accessToken: string,
  taskListId: string,
  taskId: string
): Promise<void> {
  await googleFetchJson(
    `${TASKS_BASE}/lists/${encodeURIComponent(taskListId)}/tasks/${encodeURIComponent(taskId)}`,
    accessToken,
    { method: 'DELETE' }
  );
}

// ==================== GOOGLE KEEP API (WITH ENTERPRISE DETECTION + FALLBACK) ====================

export interface KeepPushResult {
  pushedToGoogleKeep: boolean;
  keepNoteName?: string;
  fallbackReason?: string;
}

export async function tryPushNoteToGoogleKeep(
  accessToken: string | null,
  note: { title: string; body: string }
): Promise<KeepPushResult> {
  if (!accessToken) {
    return {
      pushedToGoogleKeep: false,
      fallbackReason: 'Connect Google Workspace to attempt Keep sync (saved to PathFinder Notes).',
    };
  }
  try {
    const res = await fetch(`${KEEP_BASE}/notes`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        title: note.title.slice(0, 200),
        body: {
          text: {
            text: note.body.slice(0, 5000),
          },
        },
      }),
    });
    if (!res.ok) {
      return {
        pushedToGoogleKeep: false,
        fallbackReason:
          res.status === 401 || res.status === 403
            ? 'Google Keep REST API is restricted to Workspace Enterprise domain delegation — synced automatically to PathFinder Cloud Notes instead.'
            : `Keep returned ${res.status} — saved safely in PathFinder Cloud Notes.`,
      };
    }
    const created = (await res.json()) as { name?: string };
    return {
      pushedToGoogleKeep: true,
      keepNoteName: created.name,
    };
  } catch {
    return {
      pushedToGoogleKeep: false,
      fallbackReason: 'Google Keep unavailable — stored reliably in PathFinder Cloud Notes.',
    };
  }
}

// ==================== GOOGLE DOCS, SLIDES & DRIVE PICKER HELPERS ====================

export interface DriveDocOrSlideFile {
  id: string;
  name: string;
  mimeType: string;
  provider: 'docs' | 'slides';
  webViewLink: string;
  previewEmbedUrl: string;
  editEmbedUrl: string;
  modifiedTime?: string;
}

export function buildDocOrSlideUrls(id: string, provider: 'docs' | 'slides') {
  const segment = provider === 'docs' ? 'document' : 'presentation';
  return {
    webViewLink: `https://docs.google.com/${segment}/d/${encodeURIComponent(id)}/edit`,
    previewEmbedUrl:
      provider === 'docs'
        ? `https://docs.google.com/document/d/${encodeURIComponent(id)}/preview`
        : `https://docs.google.com/presentation/d/${encodeURIComponent(id)}/embed?start=false&loop=false&delayms=5000`,
    editEmbedUrl: `https://docs.google.com/${segment}/d/${encodeURIComponent(id)}/edit?embedded=true`,
  };
}

export function parseGoogleDocOrSlideUrl(
  rawUrl: string
): { id: string; provider: 'docs' | 'slides' } | null {
  const trimmed = (rawUrl || '').trim();
  const docMatch = trimmed.match(/docs\.google\.com\/document\/d\/([a-zA-Z0-9_-]+)/);
  if (docMatch) return { id: docMatch[1], provider: 'docs' };
  const slideMatch = trimmed.match(/docs\.google\.com\/presentation\/d\/([a-zA-Z0-9_-]+)/);
  if (slideMatch) return { id: slideMatch[1], provider: 'slides' };
  return null;
}

export async function listDriveDocsAndSlides(
  accessToken: string,
  filterType: 'all' | 'docs' | 'slides' = 'all',
  searchTerm = ''
): Promise<DriveDocOrSlideFile[]> {
  const mimeClause =
    filterType === 'docs'
      ? "mimeType='application/vnd.google-apps.document'"
      : filterType === 'slides'
        ? "mimeType='application/vnd.google-apps.presentation'"
        : "(mimeType='application/vnd.google-apps.document' or mimeType='application/vnd.google-apps.presentation')";

  let q = `${mimeClause} and trashed=false`;
  const cleaned = searchTerm.trim().replace(/'/g, "\\'");
  if (cleaned) q += ` and name contains '${cleaned}'`;

  const params = new URLSearchParams({
    q,
    fields: 'files(id,name,mimeType,webViewLink,modifiedTime)',
    orderBy: 'modifiedTime desc',
    pageSize: '20',
  });

  const data = await googleFetchJson<{
    files?: { id: string; name: string; mimeType: string; webViewLink?: string; modifiedTime?: string }[];
  }>(`${DRIVE_BASE}?${params.toString()}`, accessToken);

  return (data.files || []).map((f) => {
    const provider: 'docs' | 'slides' =
      f.mimeType === 'application/vnd.google-apps.presentation' ? 'slides' : 'docs';
    const urls = buildDocOrSlideUrls(f.id, provider);
    return {
      id: f.id,
      name: f.name,
      mimeType: f.mimeType,
      provider,
      webViewLink: f.webViewLink || urls.webViewLink,
      previewEmbedUrl: urls.previewEmbedUrl,
      editEmbedUrl: urls.editEmbedUrl,
      modifiedTime: f.modifiedTime,
    };
  });
}

export async function createPopulatedGoogleDocFromWorkspace(
  accessToken: string,
  profile: WorkspaceProfile,
  customTitle?: string
): Promise<DriveDocOrSlideFile> {
  const title = (customTitle || `${profile.name} — Strategic Brief`).trim();
  const created = await googleFetchJson<{ documentId: string; title: string }>(
    DOCS_BASE,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title }),
    }
  );

  const openTasks = profile.tasks.filter((t) => !t.completed).slice(0, 8);
  const doneCount = profile.tasks.filter((t) => t.completed).length;
  const phaseSummary = profile.roadmapPhases
    .map(
      (p) =>
        `• ${p.title} (${p.timeframe}): ${p.milestones.filter((m) => m.completed).length}/${p.milestones.length} milestones complete`
    )
    .join('\n');

  const docText = [
    `${title}\n`,
    `Target Role / Outcome: ${profile.targetRole || profile.name}\n`,
    `Timeline: ${profile.targetDeadline || 'Flexible'}\n\n`,
    `1. Strategic Objective\n${profile.refinedProblemStatement || profile.rawProblem || 'Defined inside PathFinder Studio.'}\n\n`,
    `2. Priority Execution Tasks (${doneCount}/${profile.tasks.length} completed)\n`,
    ...(openTasks.length > 0
      ? openTasks.map((t, i) => `${i + 1}. ${t.title} [Impact ${t.impact}/10 · ${t.effort}]\n`)
      : ['All current tasks complete.\n']),
    `\n3. Execution Roadmap Summary\n${phaseSummary || 'No roadmap phases configured yet.'}\n`,
  ].join('');

  await googleFetchJson(`${DOCS_BASE}/${encodeURIComponent(created.documentId)}:batchUpdate`, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          insertText: {
            location: { index: 1 },
            text: docText,
          },
        },
        {
          updateParagraphStyle: {
            range: { startIndex: 1, endIndex: 1 + title.length },
            paragraphStyle: { namedStyleType: 'HEADING_1' },
            fields: 'namedStyleType',
          },
        },
      ],
    }),
  });

  const urls = buildDocOrSlideUrls(created.documentId, 'docs');
  return {
    id: created.documentId,
    name: created.title || title,
    mimeType: 'application/vnd.google-apps.document',
    provider: 'docs',
    ...urls,
    modifiedTime: new Date().toISOString(),
  };
}

export async function createPopulatedGoogleDeckFromWorkspace(
  accessToken: string,
  profile: WorkspaceProfile,
  customTitle?: string
): Promise<DriveDocOrSlideFile> {
  const title = (customTitle || `${profile.name} — Executive Status Deck`).trim();
  const created = await googleFetchJson<{ presentationId: string; title: string }>(
    SLIDES_BASE,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ title }),
    }
  );

  const slide2Id = `pf_slide_${Date.now().toString(36)}_2`;
  const slide2BoxTitle = `pf_box_${Date.now().toString(36)}_2t`;
  const slide2BoxBody = `pf_box_${Date.now().toString(36)}_2b`;
  const slide3Id = `pf_slide_${Date.now().toString(36)}_3`;
  const slide3BoxTitle = `pf_box_${Date.now().toString(36)}_3t`;
  const slide3BoxBody = `pf_box_${Date.now().toString(36)}_3b`;

  const topTasksText =
    profile.tasks
      .filter((t) => !t.completed)
      .slice(0, 5)
      .map((t, i) => `${i + 1}. ${t.title} (${t.effort})`)
      .join('\n') || 'All priority tasks complete.';

  const roadmapText =
    profile.roadmapPhases
      .slice(0, 4)
      .map(
        (p) =>
          `${p.title} (${p.timeframe}): ${p.milestones.filter((m) => m.completed).length}/${p.milestones.length} done`
      )
      .join('\n') || 'Roadmap initialized in PathFinder Studio.';

  await googleFetchJson(
    `${SLIDES_BASE}/${encodeURIComponent(created.presentationId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: [
          {
            createSlide: {
              objectId: slide2Id,
              insertionIndex: 1,
              slideLayoutReference: { predefinedLayout: 'BLANK' },
            },
          },
          {
            createShape: {
              objectId: slide2BoxTitle,
              shapeType: 'TEXT_BOX',
              elementProperties: {
                pageObjectId: slide2Id,
                size: {
                  width: { magnitude: 600, unit: 'PT' },
                  height: { magnitude: 50, unit: 'PT' },
                },
                transform: {
                  scaleX: 1,
                  scaleY: 1,
                  translateX: 48,
                  translateY: 36,
                  unit: 'PT',
                },
              },
            },
          },
          {
            insertText: {
              objectId: slide2BoxTitle,
              text: `${title} — Top Priorities`,
            },
          },
          {
            createShape: {
              objectId: slide2BoxBody,
              shapeType: 'TEXT_BOX',
              elementProperties: {
                pageObjectId: slide2Id,
                size: {
                  width: { magnitude: 600, unit: 'PT' },
                  height: { magnitude: 260, unit: 'PT' },
                },
                transform: {
                  scaleX: 1,
                  scaleY: 1,
                  translateX: 48,
                  translateY: 98,
                  unit: 'PT',
                },
              },
            },
          },
          {
            insertText: {
              objectId: slide2BoxBody,
              text: `Objective: ${profile.refinedProblemStatement || profile.name}\n\nNext Priorities:\n${topTasksText}`,
            },
          },
          {
            createSlide: {
              objectId: slide3Id,
              insertionIndex: 2,
              slideLayoutReference: { predefinedLayout: 'BLANK' },
            },
          },
          {
            createShape: {
              objectId: slide3BoxTitle,
              shapeType: 'TEXT_BOX',
              elementProperties: {
                pageObjectId: slide3Id,
                size: {
                  width: { magnitude: 600, unit: 'PT' },
                  height: { magnitude: 50, unit: 'PT' },
                },
                transform: {
                  scaleX: 1,
                  scaleY: 1,
                  translateX: 48,
                  translateY: 36,
                  unit: 'PT',
                },
              },
            },
          },
          {
            insertText: {
              objectId: slide3BoxTitle,
              text: 'Execution Roadmap & Timeline',
            },
          },
          {
            createShape: {
              objectId: slide3BoxBody,
              shapeType: 'TEXT_BOX',
              elementProperties: {
                pageObjectId: slide3Id,
                size: {
                  width: { magnitude: 600, unit: 'PT' },
                  height: { magnitude: 260, unit: 'PT' },
                },
                transform: {
                  scaleX: 1,
                  scaleY: 1,
                  translateX: 48,
                  translateY: 98,
                  unit: 'PT',
                },
              },
            },
          },
          {
            insertText: {
              objectId: slide3BoxBody,
              text: roadmapText,
            },
          },
        ],
      }),
    }
  );

  const urls = buildDocOrSlideUrls(created.presentationId, 'slides');
  return {
    id: created.presentationId,
    name: created.title || title,
    mimeType: 'application/vnd.google-apps.presentation',
    provider: 'slides',
    ...urls,
    modifiedTime: new Date().toISOString(),
  };
}

// ==================== GOOGLE MEET REST API ====================

export interface GoogleMeetSpace {
  name: string;
  meetingUri: string;
  meetingCode: string;
}

export async function createGoogleMeetSpace(
  accessToken: string,
  accessType: 'OPEN' | 'TRUSTED' = 'TRUSTED'
): Promise<GoogleMeetSpace> {
  return googleFetchJson<GoogleMeetSpace>(MEET_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      config: {
        accessType,
      },
    }),
  });
}

// ==================== GOOGLE CHAT REST API (B2B SPACES + 404/403 DIAGNOSTICS) ====================

export interface GoogleChatSpace {
  name: string;
  displayName?: string;
  spaceType?: string;
}

export interface GoogleChatMessage {
  name: string;
  text?: string;
  createTime?: string;
  sender?: { displayName?: string; name?: string; type?: string };
}

export class ChatAppSetupRequiredError extends Error {
  consoleUrl: string;
  constructor(message: string) {
    super(message);
    this.name = 'ChatAppSetupRequiredError';
    this.consoleUrl = `https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${GCP_PROJECT_ID}`;
  }
}

export async function listGoogleChatSpaces(accessToken: string): Promise<GoogleChatSpace[]> {
  try {
    const data = await googleFetchJson<{ spaces?: GoogleChatSpace[] }>(
      `${CHAT_BASE}/spaces?pageSize=25`,
      accessToken
    );
    return data.spaces || [];
  } catch (err) {
    if (err instanceof WorkspaceApiError) {
      if (err.status === 404 && err.message.toLowerCase().includes('google chat app not found')) {
        throw new ChatAppSetupRequiredError(
          'Google Chat REST Spaces require enabling and configuring the Chat App in Google Cloud Console (and a Google Workspace Business/Enterprise account). You can still use Google Chat Incoming Webhooks below immediately.'
        );
      }
      if (err.status === 403 && !err.isAuthError) {
        throw new ChatAppSetupRequiredError(
          'Google Chat REST API requires a Google Workspace Business/Enterprise account. Use Google Chat Incoming Webhooks below or sign in with a Workspace domain account.'
        );
      }
    }
    throw err;
  }
}

export async function listGoogleChatMessages(
  accessToken: string,
  spaceName: string
): Promise<GoogleChatMessage[]> {
  const data = await googleFetchJson<{ messages?: GoogleChatMessage[] }>(
    `${CHAT_BASE}/${spaceName}/messages?pageSize=20`,
    accessToken
  );
  return data.messages || [];
}

export async function sendGoogleChatSpaceMessage(
  accessToken: string,
  spaceName: string,
  text: string
): Promise<GoogleChatMessage> {
  return googleFetchJson<GoogleChatMessage>(`${CHAT_BASE}/${spaceName}/messages`, accessToken, {
    method: 'POST',
    body: JSON.stringify({ text: text.trim() }),
  });
}

// ==================== GUEST LOCAL-ONLY PREVIEW STORE ====================

const GUEST_PREVIEW_STORAGE_KEY = 'pathfinder_guest_ws_suite_preview_v1';

export interface GuestWorkspacePreviewState {
  checklist: { id: string; text: string; done: boolean }[];
  scratchpad: { title: string; body: string };
}

const DEFAULT_GUEST_PREVIEW: GuestWorkspacePreviewState = {
  checklist: [
    { id: 'g_1', text: 'Sign in with Google to unlock live Tasks sync', done: false },
    { id: 'g_2', text: 'Test local interactive scratchpad preview', done: true },
  ],
  scratchpad: {
    title: 'Guest Local Scratchpad',
    body: 'Notes typed in Guest mode stay strictly in local browser storage (zero database writes). Sign in to sync across devices.',
  },
};

export function loadGuestPreviewState(): GuestWorkspacePreviewState {
  try {
    const raw = localStorage.getItem(GUEST_PREVIEW_STORAGE_KEY);
    if (!raw) return DEFAULT_GUEST_PREVIEW;
    const parsed = JSON.parse(raw) as Partial<GuestWorkspacePreviewState>;
    return {
      checklist: Array.isArray(parsed.checklist) ? parsed.checklist : DEFAULT_GUEST_PREVIEW.checklist,
      scratchpad:
        parsed.scratchpad && typeof parsed.scratchpad === 'object'
          ? {
              title: String(parsed.scratchpad.title || DEFAULT_GUEST_PREVIEW.scratchpad.title),
              body: String(parsed.scratchpad.body || ''),
            }
          : DEFAULT_GUEST_PREVIEW.scratchpad,
    };
  } catch {
    return DEFAULT_GUEST_PREVIEW;
  }
}

export function saveGuestPreviewState(state: GuestWorkspacePreviewState): void {
  try {
    localStorage.setItem(GUEST_PREVIEW_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage errors
  }
}

export const SAMPLE_PUBLIC_TEMPLATES = [
  {
    id: 'tpl_brief',
    provider: 'docs' as const,
    title: 'Sample: Executive Career & Project Brief',
    description: 'Structured 1-page decision memo covering goals, metrics, risks, and 30-day execution cadence.',
    previewSections: [
      '1. Problem Statement & Target Role Outcome',
      '2. Priority Matrix Highlights (Top 3 Quick Wins)',
      '3. Milestone Timeline & Weekly Review Checkpoints',
    ],
  },
  {
    id: 'tpl_deck',
    provider: 'slides' as const,
    title: 'Sample: Weekly Stakeholder & Roadmap Deck',
    description: '3-slide showcase deck outlining core objective, priority tasks, and execution roadmap phases.',
    previewSections: [
      'Slide 1: Title & Executive Objective',
      'Slide 2: Top High-Leverage Action Items',
      'Slide 3: Phase-by-Phase Milestone Progress',
    ],
  },
];
