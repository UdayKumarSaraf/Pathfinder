import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Mail,
  FileSpreadsheet,
  Search,
  RefreshCw,
  Send,
  FileEdit,
  Archive,
  Trash2,
  MailOpen,
  Reply,
  Plus,
  ExternalLink,
  Upload,
  Download,
  CheckCircle2,
  AlertCircle,
  Loader2,
  LogOut,
  BookmarkPlus,
  Table2,
  Clock,
  Paperclip,
  X,
  LayoutGrid,
  CheckSquare,
  StickyNote,
  FileText,
  Presentation,
  Video,
  MessageSquare,
  Building2,
  Crown,
  Sparkles,
  Copy,
  Pin,
  Link2,
  Eye,
  Lock,
  ShieldCheck,
} from 'lucide-react';
import {
  GmailOutreachRecord,
  GoogleWorkspaceMeta,
  SheetSyncHistoryItem,
  TrackerRow,
  WorkspaceProfile,
  WorkspaceView,
} from '../types';
import { useAuth } from '../context/AuthContext';
import { usePlatformConfig } from '../context/PlatformConfigContext';
import {
  DriveSpreadsheetFile,
  ExportDatasetKind,
  GmailAttachment,
  GmailDraftSummary,
  GmailMessageDetail,
  GmailMessageSummary,
  GmailProfileInfo,
  SpreadsheetMetadata,
  WorkspaceApiError,
  appendSheetRow,
  buildAppInstallEmailKit,
  buildSheetMatrixFromWorkspace,
  createGmailDraft,
  createGoogleSpreadsheet,
  getGmailMessageDetail,
  getGmailProfile,
  getSpreadsheetMetadata,
  listGmailDrafts,
  listGmailMessages,
  listGoogleSpreadsheets,
  modifyGmailMessageLabels,
  parseSheetMatrixToTracker,
  readSheetValues,
  sendGmailMessage,
  trashGmailMessage,
  writeSheetValues,
} from '../services/googleWorkspace';
import {
  appendOrgAuditLog,
  deleteIntegrationResource,
  deleteWorkspaceNote,
  fetchUserOrganizations,
  listIntegrationResources,
  listWorkspaceNotes,
  OrganizationRecord,
  saveIntegrationResource,
  saveWorkspaceNote,
  TenantScope,
  WorkspaceIntegrationRecord,
  WorkspaceNoteRecord,
} from '../services/firestoreSync';
import {
  buildDocOrSlideUrls,
  ChatAppSetupRequiredError,
  createGoogleMeetSpace,
  createGoogleTask,
  createPopulatedGoogleDeckFromWorkspace,
  createPopulatedGoogleDocFromWorkspace,
  deleteGoogleTask,
  DriveDocOrSlideFile,
  ExtractedSmartTask,
  extractSmartTasksViaBackend,
  fetchCachedWorkspaceMetadata,
  fetchWorkspaceEntitlement,
  getClientFallbackCapabilities,
  GoogleChatMessage,
  GoogleChatSpace,
  GoogleTaskItem,
  GoogleTaskListItem,
  listDriveDocsAndSlides,
  listGoogleChatMessages,
  listGoogleChatSpaces,
  listGoogleTaskLists,
  listGoogleTasks,
  loadGuestPreviewState,
  parseGoogleDocOrSlideUrl,
  SAMPLE_PUBLIC_TEMPLATES,
  saveGuestPreviewState,
  sendChatWebhookViaBackend,
  sendGoogleChatSpaceMessage,
  storeCachedWorkspaceMetadata,
  toggleGoogleTaskStatus,
  tryPushNoteToGoogleKeep,
  WorkspaceCapabilities,
  WorkspaceSuiteTier,
} from '../services/googleWorkspaceSuite';
import { GoogleSignInButton } from './GoogleSignInButton';
import { WorkspaceConfirmModal, WorkspaceConfirmSpec } from './WorkspaceConfirmModal';
import { WorkspaceTierModal } from './WorkspaceTierModal';
import { uid } from '../utils/workspaceHelpers';

export type WorkspaceHubTab =
  | 'overview'
  | 'gmail'
  | 'sheets'
  | 'tasks-notes'
  | 'docs-slides'
  | 'meet-chat';

interface GoogleWorkspaceHubViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onNavigateView: (view: WorkspaceView) => void;
  onShowToast: (text: string, type?: 'success' | 'error') => void;
  initialTab?: WorkspaceHubTab;
}

type GmailFilterPreset = 'inbox' | 'recruiters' | 'unread' | 'sent' | 'drafts';

interface PendingConfirmedAction {
  spec: WorkspaceConfirmSpec;
  execute: () => Promise<void>;
}

function getDefaultMeta(profile: WorkspaceProfile): GoogleWorkspaceMeta {
  return (
    profile.googleWorkspace || {
      linkedSheet: null,
      recentOutreachLogs: [],
      syncHistory: [],
    }
  );
}

function extractSenderNameAndEmail(fromHeader: string): { name: string; email: string } {
  const match = fromHeader.match(/^(.*?)\s*<([^>]+)>$/);
  if (match) {
    return {
      name: match[1].replace(/^["']|["']$/g, '').trim() || match[2].trim(),
      email: match[2].trim(),
    };
  }
  const clean = fromHeader.trim();
  return { name: clean, email: clean };
}

export function GoogleWorkspaceHubView({
  profile,
  onUpdateProfile,
  onNavigateView,
  onShowToast,
  initialTab = 'overview',
}: GoogleWorkspaceHubViewProps) {
  const {
    user,
    localGuest,
    isAppOwner,
    googleAccessToken,
    hasGoogleWorkspaceAccess,
    connectGoogleWorkspace,
    connectWorkspaceTool,
    disconnectGoogleWorkspace,
    clearGoogleAccessToken,
  } = useAuth();
  const { setPricingModalOpen } = usePlatformConfig();

  const isGuestSession = !user || user.isAnonymous || Boolean(localGuest);

  const [activeTab, setActiveTab] = useState<WorkspaceHubTab>(initialTab);
  const [connecting, setConnecting] = useState(false);
  const [needsConsentPrompt, setNeedsConsentPrompt] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Sync active tab when navigated from overview/drawer/daily focus
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Shared confirmation modal & tier modal
  const [pendingAction, setPendingAction] = useState<PendingConfirmedAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [tierModalOpen, setTierModalOpen] = useState(false);
  const [tierModalTab, setTierModalTab] = useState<'tiers' | 'org'>('tiers');

  // ==================== MULTI-TENANT & ENTITLEMENT STATE ====================
  const [organizations, setOrganizations] = useState<OrganizationRecord[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [ownerTierPreview, setOwnerTierPreview] = useState<WorkspaceSuiteTier | null>(null);
  const [capabilities, setCapabilities] = useState<WorkspaceCapabilities>(() =>
    getClientFallbackCapabilities(isGuestSession ? 'guest' : 'free')
  );
  const [suiteResources, setSuiteResources] = useState<WorkspaceIntegrationRecord[]>([]);
  const [suiteNotes, setSuiteNotes] = useState<WorkspaceNoteRecord[]>([]);
  const [suiteLoading, setSuiteLoading] = useState(false);

  const effectiveIsGuest = ownerTierPreview === 'guest' || isGuestSession;
  const activeOrg = useMemo(
    () => organizations.find((o) => o.id === activeOrgId) || null,
    [organizations, activeOrgId]
  );
  const tenantScope: TenantScope | null = useMemo(() => {
    if (effectiveIsGuest || !user || user.isAnonymous) return null;
    if (activeOrg) return { kind: 'org', orgId: activeOrg.id };
    return { kind: 'personal', uid: user.uid };
  }, [effectiveIsGuest, user, activeOrg]);

  const tenantScopeKey = tenantScope
    ? tenantScope.kind === 'org'
      ? `org_${tenantScope.orgId}`
      : `personal_${tenantScope.uid}`
    : 'guest';

  // Guest preview store
  const [guestPreview, setGuestPreview] = useState(() => loadGuestPreviewState());
  const [guestChecklistInput, setGuestChecklistInput] = useState('');

  const [wsSplitPane, setWsSplitPane] = useState<'primary' | 'secondary'>('primary');
  // ==================== TASKS & NOTES STATE ====================
  const [taskLists, setTaskLists] = useState<GoogleTaskListItem[]>([]);
  const [selectedTaskListId, setSelectedTaskListId] = useState('@default');
  const [googleTasks, setGoogleTasks] = useState<GoogleTaskItem[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDue, setNewTaskDue] = useState('');
  const [newTaskMilestone, setNewTaskMilestone] = useState('');

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteFolderTag, setNoteFolderTag] = useState('Execution');
  const [noteKeepStatus, setNoteKeepStatus] = useState<string | null>(null);
  const [extractedTasks, setExtractedTasks] = useState<ExtractedSmartTask[]>([]);
  const [extractingTasks, setExtractingTasks] = useState(false);

  // ==================== DOCS & SLIDES STATE ====================
  const [driveDocsFilter, setDriveDocsFilter] = useState<'all' | 'docs' | 'slides'>('all');
  const [driveDocsSearch, setDriveDocsSearch] = useState('');
  const [driveDocsFiles, setDriveDocsFiles] = useState<DriveDocOrSlideFile[]>([]);
  const [driveDocsLoading, setDriveDocsLoading] = useState(false);
  const [pasteDocUrl, setPasteDocUrl] = useState('');
  const [selectedDocPreview, setSelectedDocPreview] = useState<{
    id: string;
    title: string;
    provider: 'docs' | 'slides';
    previewEmbedUrl: string;
    editEmbedUrl: string;
    webViewLink: string;
  } | null>(null);
  const [docIframeMode, setDocIframeMode] = useState<'preview' | 'edit'>('preview');
  const [newDocTitle, setNewDocTitle] = useState(`${profile.name} — Strategic Brief`);
  const [newDeckTitle, setNewDeckTitle] = useState(`${profile.name} — Executive Deck`);
  const [saveAsOrgTemplate, setSaveAsOrgTemplate] = useState(false);

  // ==================== MEET & CHAT STATE ====================
  const [meetMilestoneRef, setMeetMilestoneRef] = useState('');
  const [latestMeetSpace, setLatestMeetSpace] = useState<{
    meetingUri: string;
    meetingCode: string;
    milestone?: string;
  } | null>(null);

  const [newWebhookTitle, setNewWebhookTitle] = useState('');
  const [newWebhookUrl, setNewWebhookUrl] = useState('');
  const [activeWebhookUrl, setActiveWebhookUrl] = useState('');
  const [webhookMessageText, setWebhookMessageText] = useState('');

  const [chatSpaces, setChatSpaces] = useState<GoogleChatSpace[]>([]);
  const [selectedChatSpace, setSelectedChatSpace] = useState('');
  const [chatMessages, setChatMessages] = useState<GoogleChatMessage[]>([]);
  const [chatSpaceInput, setChatSpaceInput] = useState('');
  const [chatSpacesLoading, setChatSpacesLoading] = useState(false);
  const [chatSetupRequired, setChatSetupRequired] = useState<{
    message: string;
    consoleUrl: string;
  } | null>(null);

  // ==================== GMAIL STATE ====================
  const [gmailProfile, setGmailProfile] = useState<GmailProfileInfo | null>(null);
  const [gmailFilter, setGmailFilter] = useState<GmailFilterPreset>('inbox');
  const [gmailSearch, setGmailSearch] = useState('');
  const [gmailLoading, setGmailLoading] = useState(false);
  const [messages, setMessages] = useState<GmailMessageSummary[]>([]);
  const [drafts, setDrafts] = useState<GmailDraftSummary[]>([]);
  const [selectedMessageId, setSelectedMessageId] = useState<string | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<GmailMessageDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const [composeTo, setComposeTo] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [composeAttachments, setComposeAttachments] = useState<GmailAttachment[]>([]);
  const [replyContext, setReplyContext] = useState<{
    threadId: string;
    inReplyTo?: string;
    originalFrom: string;
  } | null>(null);

  // ==================== GOOGLE SHEETS STATE ====================
  const [sheetsSearch, setSheetsSearch] = useState('');
  const [sheetsLoading, setSheetsLoading] = useState(false);
  const [spreadsheets, setSpreadsheets] = useState<DriveSpreadsheetFile[]>([]);
  const [selectedSpreadsheetId, setSelectedSpreadsheetId] = useState<string>(
    profile.googleWorkspace?.linkedSheet?.spreadsheetId || ''
  );
  const [sheetMeta, setSheetMeta] = useState<SpreadsheetMetadata | null>(null);
  const [selectedTabTitle, setSelectedTabTitle] = useState<string>(
    profile.googleWorkspace?.linkedSheet?.sheetName || ''
  );
  const [sheetValues, setSheetValues] = useState<string[][]>([]);
  const [sheetValuesLoading, setSheetValuesLoading] = useState(false);

  const [newSpreadsheetTitle, setNewSpreadsheetTitle] = useState(
    `${profile.name} — PathFinder Tracker`
  );
  const [exportDataset, setExportDataset] = useState<ExportDatasetKind>('tracker');
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [appendValues, setAppendValues] = useState<string[]>([]);

  useEffect(() => {
    setSelectedSpreadsheetId(profile.googleWorkspace?.linkedSheet?.spreadsheetId || '');
    setSelectedTabTitle(profile.googleWorkspace?.linkedSheet?.sheetName || '');
    setNewSpreadsheetTitle(`${profile.name} — PathFinder Tracker`);
    setNewDocTitle(`${profile.name} — Strategic Brief`);
    setNewDeckTitle(`${profile.name} — Executive Deck`);
    setSheetMeta(null);
    setSheetValues([]);
  }, [profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const wsMeta = useMemo(() => getDefaultMeta(profile), [profile]);

  const milestoneOptions = useMemo(
    () =>
      profile.roadmapPhases.flatMap((phase) =>
        phase.milestones.map((m) => `${phase.title}: ${m.title}`)
      ),
    [profile.roadmapPhases]
  );

  const savedWebhooks = useMemo(
    () => suiteResources.filter((r) => r.provider === 'chat' && r.kind === 'chat-webhook'),
    [suiteResources]
  );

  const savedMeetResources = useMemo(
    () => suiteResources.filter((r) => r.provider === 'meet'),
    [suiteResources]
  );

  const savedDocsSlidesResources = useMemo(
    () => suiteResources.filter((r) => r.provider === 'docs' || r.provider === 'slides'),
    [suiteResources]
  );

  const getTierPreviewHeader = useCallback(
    () => (isAppOwner && ownerTierPreview ? ownerTierPreview : null),
    [isAppOwner, ownerTierPreview]
  );

  const checkResourceQuotaBeforeSave = useCallback((): boolean => {
    if (effectiveIsGuest || !capabilities.dbWritesAllowed) {
      setGlobalError(
        effectiveIsGuest
          ? 'Guest sessions do not persist Workspace links to the cloud. Sign in with Google to save resources.'
          : 'Your current organization role (Guest) is read-only.'
      );
      return false;
    }
    if (
      capabilities.maxLinkedResources > 0 &&
      suiteResources.length >= capabilities.maxLinkedResources
    ) {
      setGlobalError(
        `Free plan limit reached (${suiteResources.length}/${capabilities.maxLinkedResources} linked resources). Remove an older link or upgrade to Pro for unlimited resources.`
      );
      setTierModalTab('tiers');
      setTierModalOpen(true);
      return false;
    }
    return true;
  }, [effectiveIsGuest, capabilities, suiteResources.length]);

  const hydrateSuiteState = useCallback(async () => {
    setSuiteLoading(true);
    try {
      if (isGuestSession) {
        setOrganizations([]);
        setSuiteResources([]);
        setSuiteNotes([]);
        setCapabilities(getClientFallbackCapabilities('guest'));
        return;
      }
      const idToken = await user.getIdToken();
      const orgs = await fetchUserOrganizations(user);
      setOrganizations(orgs);
      const chosenOrg = orgs.find((o) => o.id === activeOrgId) || null;
      const ent = await fetchWorkspaceEntitlement({
        idToken,
        activeOrgId: chosenOrg?.id || null,
        orgRole: chosenOrg?.myRole || null,
        tierPreview: getTierPreviewHeader(),
      });
      setCapabilities(ent.capabilities);

      if (ent.capabilities.tier === 'guest') {
        setSuiteResources([]);
        setSuiteNotes([]);
        return;
      }

      const scope: TenantScope = chosenOrg
        ? { kind: 'org', orgId: chosenOrg.id }
        : { kind: 'personal', uid: user.uid };
      const [resources, notes] = await Promise.all([
        listIntegrationResources(scope),
        listWorkspaceNotes(scope),
      ]);
      setSuiteResources(resources);
      setSuiteNotes(notes);
      const firstHook = resources.find(
        (r) => r.provider === 'chat' && r.kind === 'chat-webhook' && r.url
      );
      if (firstHook?.url && !activeWebhookUrl) {
        setActiveWebhookUrl(firstHook.url);
      }
    } catch (err) {
      console.warn('Workspace suite load warning:', err);
    } finally {
      setSuiteLoading(false);
    }
  }, [isGuestSession, user, activeOrgId, getTierPreviewHeader, activeWebhookUrl]);

  useEffect(() => {
    hydrateSuiteState();
  }, [hydrateSuiteState]);

  const handleApiError = useCallback(
    (err: unknown, fallbackMsg: string) => {
      if (err instanceof ChatAppSetupRequiredError) {
        setChatSetupRequired({ message: err.message, consoleUrl: err.consoleUrl });
        return;
      }
      if (err instanceof WorkspaceApiError) {
        if (err.isAuthError) {
          clearGoogleAccessToken();
          setNeedsConsentPrompt(true);
          setGlobalError(
            'Your Google session expired or is missing permissions for this tool. Click "Connect Google Suite" to authorize and reconnect.'
          );
          return;
        }
        if (err.isNotFound) {
          setSelectedSpreadsheetId('');
          setSheetMeta(null);
          setSheetValues([]);
          setGlobalError(
            'The selected Google resource could not be found (it may have been deleted or unshared).'
          );
          return;
        }
        if (err.isServiceDisabled) {
          setGlobalError(`Google Cloud API is not yet enabled on your project: ${err.message}`);
          return;
        }
      }
      const msg = err instanceof Error ? err.message : fallbackMsg;
      setGlobalError(msg);
    },
    [clearGoogleAccessToken]
  );

  const handleConnectFull = async () => {
    setConnecting(true);
    setGlobalError(null);
    try {
      await connectGoogleWorkspace(needsConsentPrompt);
      setNeedsConsentPrompt(false);
      onShowToast('Connected to full Google Workspace Suite');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to connect Google account.');
    } finally {
      setConnecting(false);
    }
  };

  const handleConnectSingleTool = async (
    tool: 'gmail' | 'sheets' | 'tasks' | 'docs' | 'slides' | 'meet' | 'chat'
  ) => {
    setConnecting(true);
    setGlobalError(null);
    try {
      await connectWorkspaceTool(tool, false);
      onShowToast(`Authorized Google ${tool.toUpperCase()} permissions`);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : `Failed to authorize Google ${tool}.`);
    } finally {
      setConnecting(false);
    }
  };

  // ==================== TASKS LOADERS (WITH 5-MIN METADATA CACHE) ====================
  const loadTasksData = useCallback(
    async (bypassCache = false) => {
      if (!googleAccessToken || effectiveIsGuest) return;
      setTasksLoading(true);
      setGlobalError(null);
      try {
        const idToken = user && !user.isAnonymous ? await user.getIdToken() : null;
        if (capabilities.maxTaskLists !== 1) {
          if (!bypassCache && idToken) {
            const cachedLists = await fetchCachedWorkspaceMetadata<GoogleTaskListItem[]>({
              idToken,
              provider: 'tasks-lists',
              scope: tenantScopeKey,
            });
            if (cachedLists.hit && Array.isArray(cachedLists.data)) {
              setTaskLists(cachedLists.data);
            } else {
              const lists = await listGoogleTaskLists(googleAccessToken);
              setTaskLists(lists);
              storeCachedWorkspaceMetadata({
                idToken,
                provider: 'tasks-lists',
                scope: tenantScopeKey,
                data: lists,
              });
            }
          } else {
            const lists = await listGoogleTaskLists(googleAccessToken);
            setTaskLists(lists);
            if (idToken) {
              storeCachedWorkspaceMetadata({
                idToken,
                provider: 'tasks-lists',
                scope: tenantScopeKey,
                data: lists,
              });
            }
          }
        }
        const targetListId =
          capabilities.maxTaskLists === 1 ? '@default' : selectedTaskListId || '@default';
        const items = await listGoogleTasks(googleAccessToken, targetListId);
        setGoogleTasks(items);
      } catch (err) {
        handleApiError(err, 'Failed to load Google Tasks.');
      } finally {
        setTasksLoading(false);
      }
    },
    [
      googleAccessToken,
      effectiveIsGuest,
      user,
      capabilities.maxTaskLists,
      tenantScopeKey,
      selectedTaskListId,
      handleApiError,
    ]
  );

  // ==================== DOCS & SLIDES LOADERS ====================
  const loadDriveDocs = useCallback(
    async (filter = driveDocsFilter, queryText = driveDocsSearch, bypassCache = false) => {
      if (!googleAccessToken || effectiveIsGuest) return;
      setDriveDocsLoading(true);
      setGlobalError(null);
      try {
        const idToken = user && !user.isAnonymous ? await user.getIdToken() : null;
        const cacheKey = `${tenantScopeKey}_${filter}`;
        if (!queryText.trim() && !bypassCache && idToken && capabilities.tier !== 'free') {
          const cached = await fetchCachedWorkspaceMetadata<DriveDocOrSlideFile[]>({
            idToken,
            provider: 'docs-slides',
            scope: cacheKey,
          });
          if (cached.hit && Array.isArray(cached.data)) {
            setDriveDocsFiles(cached.data);
            setDriveDocsLoading(false);
            return;
          }
        }
        const files = await listDriveDocsAndSlides(googleAccessToken, filter, queryText);
        setDriveDocsFiles(files);
        if (!queryText.trim() && idToken) {
          storeCachedWorkspaceMetadata({
            idToken,
            provider: 'docs-slides',
            scope: cacheKey,
            data: files,
          });
        }
      } catch (err) {
        handleApiError(err, 'Failed to fetch Drive Docs & Slides.');
      } finally {
        setDriveDocsLoading(false);
      }
    },
    [
      googleAccessToken,
      effectiveIsGuest,
      driveDocsFilter,
      driveDocsSearch,
      user,
      tenantScopeKey,
      capabilities.tier,
      handleApiError,
    ]
  );

  // ==================== CHAT SPACES LOADER (B2B) ====================
  const loadChatSpaces = useCallback(async () => {
    if (!googleAccessToken || !capabilities.chatRestSpaces) return;
    setChatSpacesLoading(true);
    setChatSetupRequired(null);
    try {
      const spaces = await listGoogleChatSpaces(googleAccessToken);
      setChatSpaces(spaces);
      if (spaces.length > 0 && !selectedChatSpace) {
        setSelectedChatSpace(spaces[0].name);
        const msgs = await listGoogleChatMessages(googleAccessToken, spaces[0].name);
        setChatMessages(msgs);
      }
    } catch (err) {
      handleApiError(err, 'Failed to load Google Chat spaces.');
    } finally {
      setChatSpacesLoading(false);
    }
  }, [googleAccessToken, capabilities.chatRestSpaces, selectedChatSpace, handleApiError]);

  // ==================== GMAIL LOADERS ====================
  const loadGmailData = useCallback(
    async (filter: GmailFilterPreset, searchQuery: string) => {
      if (!googleAccessToken) return;
      setGmailLoading(true);
      setGlobalError(null);
      try {
        const [prof] = await Promise.all([
          gmailProfile ? Promise.resolve(gmailProfile) : getGmailProfile(googleAccessToken),
        ]);
        setGmailProfile(prof);

        if (filter === 'drafts') {
          const list = await listGmailDrafts(googleAccessToken, 12);
          setDrafts(list);
          setMessages([]);
          setSelectedMessageId(null);
          setSelectedDetail(null);
        } else {
          let q = searchQuery.trim();
          let labelIds: string[] | undefined;

          if (filter === 'inbox') {
            labelIds = ['INBOX'];
          } else if (filter === 'unread') {
            labelIds = ['INBOX', 'UNREAD'];
          } else if (filter === 'sent') {
            labelIds = ['SENT'];
          } else if (filter === 'recruiters') {
            const recruiterQuery = '(interview OR recruiter OR application OR hiring OR offer)';
            q = q ? `${recruiterQuery} ${q}` : recruiterQuery;
          }

          const list = await listGmailMessages(googleAccessToken, { q, labelIds, maxResults: 12 });
          setMessages(list);
          setDrafts([]);
        }
      } catch (err) {
        handleApiError(err, 'Failed to load Gmail messages.');
      } finally {
        setGmailLoading(false);
      }
    },
    [googleAccessToken, gmailProfile, handleApiError]
  );

  const openMessageDetail = useCallback(
    async (messageId: string) => {
      if (!googleAccessToken) return;
      setSelectedMessageId(messageId);
      setDetailLoading(true);
      try {
        const detail = await getGmailMessageDetail(googleAccessToken, messageId);
        setSelectedDetail(detail);
      } catch (err) {
        handleApiError(err, 'Failed to read email content.');
      } finally {
        setDetailLoading(false);
      }
    },
    [googleAccessToken, handleApiError]
  );

  // ==================== SHEETS LOADERS ====================
  const loadSpreadsheets = useCallback(
    async (searchText = '') => {
      if (!googleAccessToken) return;
      setSheetsLoading(true);
      setGlobalError(null);
      try {
        const files = await listGoogleSpreadsheets(googleAccessToken, searchText);
        setSpreadsheets(files);
        if (!selectedSpreadsheetId && files.length > 0) {
          setSelectedSpreadsheetId(files[0].id);
        }
      } catch (err) {
        handleApiError(err, 'Failed to list Google Spreadsheets.');
      } finally {
        setSheetsLoading(false);
      }
    },
    [googleAccessToken, selectedSpreadsheetId, handleApiError]
  );

  const loadSelectedSpreadsheet = useCallback(
    async (spreadsheetId: string, preferredTab?: string) => {
      if (!googleAccessToken || !spreadsheetId) return;
      setSheetValuesLoading(true);
      setGlobalError(null);
      try {
        const meta = await getSpreadsheetMetadata(googleAccessToken, spreadsheetId);
        setSheetMeta(meta);
        const actualTabs = meta.sheets.map((s) => s.title);
        const targetTab =
          preferredTab && actualTabs.includes(preferredTab)
            ? preferredTab
            : actualTabs[0] || '';
        setSelectedTabTitle(targetTab);

        if (targetTab) {
          const vals = await readSheetValues(googleAccessToken, spreadsheetId, targetTab);
          setSheetValues(vals);
          const headerLen = Math.max(vals[0]?.length || 0, 3);
          setAppendValues(Array(Math.min(headerLen, 8)).fill(''));
        } else {
          setSheetValues([]);
          setAppendValues([]);
        }
      } catch (err) {
        handleApiError(err, 'Failed to read spreadsheet tabs and values.');
      } finally {
        setSheetValuesLoading(false);
      }
    },
    [googleAccessToken, handleApiError]
  );

  const loadTabValuesOnly = useCallback(
    async (spreadsheetId: string, tabTitle: string) => {
      if (!googleAccessToken || !spreadsheetId || !tabTitle) return;
      setSheetValuesLoading(true);
      setGlobalError(null);
      try {
        const vals = await readSheetValues(googleAccessToken, spreadsheetId, tabTitle);
        setSheetValues(vals);
        const headerLen = Math.max(vals[0]?.length || 0, 3);
        setAppendValues(Array(Math.min(headerLen, 8)).fill(''));
      } catch (err) {
        handleApiError(err, 'Failed to load tab cells.');
      } finally {
        setSheetValuesLoading(false);
      }
    },
    [googleAccessToken, handleApiError]
  );

  useEffect(() => {
    if (!hasGoogleWorkspaceAccess) {
      setGmailProfile(null);
      setMessages([]);
      setDrafts([]);
      setSelectedDetail(null);
      setSpreadsheets([]);
      setSheetMeta(null);
      setSheetValues([]);
      setGoogleTasks([]);
      setDriveDocsFiles([]);
      setChatSpaces([]);
      setChatMessages([]);
      return;
    }
    if (activeTab === 'gmail') {
      loadGmailData(gmailFilter, gmailSearch);
    } else if (activeTab === 'sheets') {
      loadSpreadsheets(sheetsSearch);
    } else if (activeTab === 'tasks-notes' && !effectiveIsGuest) {
      loadTasksData();
    } else if (activeTab === 'docs-slides' && !effectiveIsGuest) {
      loadDriveDocs();
    } else if (activeTab === 'meet-chat' && !effectiveIsGuest && capabilities.chatRestSpaces) {
      loadChatSpaces();
    }
  }, [hasGoogleWorkspaceAccess, activeTab, effectiveIsGuest]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (hasGoogleWorkspaceAccess && activeTab === 'sheets' && selectedSpreadsheetId) {
      loadSelectedSpreadsheet(
        selectedSpreadsheetId,
        selectedSpreadsheetId === profile.googleWorkspace?.linkedSheet?.spreadsheetId
          ? profile.googleWorkspace?.linkedSheet?.sheetName
          : undefined
      );
    }
  }, [hasGoogleWorkspaceAccess, activeTab, selectedSpreadsheetId]); // eslint-disable-line react-hooks/exhaustive-deps

  // ==================== PROFILE LOG RECORDERS ====================
  const recordOutreachLog = useCallback(
    (entry: GmailOutreachRecord) => {
      onUpdateProfile((prev) => {
        const current = getDefaultMeta(prev);
        return {
          ...prev,
          googleWorkspace: {
            ...current,
            recentOutreachLogs: [entry, ...current.recentOutreachLogs].slice(0, 30),
          },
          updatedAt: new Date().toISOString(),
        };
      });
    },
    [onUpdateProfile]
  );

  const recordSheetSync = useCallback(
    (
      historyItem: SheetSyncHistoryItem,
      linkedMeta?: { spreadsheetId: string; title: string; url: string; sheetName: string; rowCount: number }
    ) => {
      onUpdateProfile((prev) => {
        const current = getDefaultMeta(prev);
        return {
          ...prev,
          googleWorkspace: {
            ...current,
            linkedSheet: linkedMeta
              ? {
                  spreadsheetId: linkedMeta.spreadsheetId,
                  title: linkedMeta.title,
                  url: linkedMeta.url,
                  sheetName: linkedMeta.sheetName,
                  lastSyncedAt: historyItem.timestamp,
                  lastRowCount: linkedMeta.rowCount,
                }
              : current.linkedSheet,
            syncHistory: [historyItem, ...current.syncHistory].slice(0, 15),
          },
          updatedAt: new Date().toISOString(),
        };
      });
    },
    [onUpdateProfile]
  );

  // ==================== CONFIRMATION RUNNER ====================
  const executePendingAction = async () => {
    if (!pendingAction) return;
    setActionBusy(true);
    try {
      await pendingAction.execute();
      setPendingAction(null);
    } catch (err) {
      handleApiError(err, 'Google Workspace operation failed.');
      setPendingAction(null);
    } finally {
      setActionBusy(false);
    }
  };

  // ==================== TASKS & NOTES HANDLERS ====================
  const requestCreateTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleAccessToken || effectiveIsGuest) return;
    const title = newTaskTitle.trim();
    if (!title) return;
    const listId = capabilities.maxTaskLists === 1 ? '@default' : selectedTaskListId || '@default';
    const dueIso = newTaskDue ? new Date(`${newTaskDue}T17:00:00.000Z`).toISOString() : null;

    setPendingAction({
      spec: {
        title: 'Create Google Task?',
        description: 'Adds this task to your connected Google Tasks list.',
        impactLabel: 'Google Tasks Creation',
        tone: 'primary',
        details: [
          { label: 'Task Title', value: title },
          { label: 'List', value: listId === '@default' ? 'Default List' : listId },
          ...(newTaskDue ? [{ label: 'Due Date', value: newTaskDue }] : []),
          ...(newTaskMilestone ? [{ label: 'Milestone Link', value: newTaskMilestone }] : []),
        ],
        confirmLabel: 'Create Google Task',
      },
      execute: async () => {
        await createGoogleTask(googleAccessToken, listId, {
          title,
          notes: newTaskMilestone ? `Milestone: ${newTaskMilestone}` : undefined,
          dueIso,
        });
        if (activeOrg && user) {
          await appendOrgAuditLog(user, activeOrg.id, {
            provider: 'tasks',
            action: 'create_task',
            summary: `Created Google Task "${title}"`,
          });
        }
        setNewTaskTitle('');
        setNewTaskDue('');
        await loadTasksData(true);
        onShowToast(`Added "${title}" to Google Tasks`);
      },
    });
  };

  const requestToggleTask = (task: GoogleTaskItem) => {
    if (!googleAccessToken) return;
    const nextDone = task.status !== 'completed';
    const listId = capabilities.maxTaskLists === 1 ? '@default' : selectedTaskListId || '@default';
    setPendingAction({
      spec: {
        title: nextDone ? 'Complete Google Task?' : 'Reopen Google Task?',
        description: `Updates completion state in Google Tasks for "${task.title}".`,
        impactLabel: 'Google Tasks Update',
        tone: 'primary',
        details: [{ label: 'Task', value: task.title }],
        confirmLabel: nextDone ? 'Mark Complete' : 'Mark Needs Action',
      },
      execute: async () => {
        await toggleGoogleTaskStatus(googleAccessToken, listId, task.id, nextDone);
        await loadTasksData(true);
        onShowToast(nextDone ? 'Marked Google Task completed' : 'Reopened Google Task');
      },
    });
  };

  const requestDeleteTask = (task: GoogleTaskItem) => {
    if (!googleAccessToken) return;
    const listId = capabilities.maxTaskLists === 1 ? '@default' : selectedTaskListId || '@default';
    setPendingAction({
      spec: {
        title: 'Delete Google Task?',
        description: 'Permanently removes this task from your Google Tasks list.',
        impactLabel: 'Destructive Google Tasks Action',
        tone: 'danger',
        details: [{ label: 'Task', value: task.title }],
        confirmLabel: 'Delete Task',
      },
      execute: async () => {
        await deleteGoogleTask(googleAccessToken, listId, task.id);
        await loadTasksData(true);
        onShowToast('Deleted Google Task');
      },
    });
  };

  const requestSaveNote = () => {
    if (effectiveIsGuest) {
      const next = {
        ...guestPreview,
        scratchpad: {
          title: noteTitle.trim() || 'Guest Local Scratchpad',
          body: noteBody,
        },
      };
      setGuestPreview(next);
      saveGuestPreviewState(next);
      onShowToast('Saved locally in browser preview (zero database writes)');
      return;
    }
    if (!user || !tenantScope || !capabilities.dbWritesAllowed) {
      setGlobalError('Read-only role or guest session cannot write cloud notes.');
      return;
    }
    const title = noteTitle.trim() || 'Quick Note';
    const body = noteBody.trim();
    if (!body) {
      setGlobalError('Enter note text before saving.');
      return;
    }
    setGlobalError(null);

    setPendingAction({
      spec: {
        title: editingNoteId ? 'Update Cloud Note & Sync?' : 'Save Note & Push to Google Keep?',
        description:
          'Saves to PathFinder Cloud Notes and attempts a push to Google Keep (consumer accounts automatically use Cloud Notes fallback).',
        impactLabel: 'Notes & Google Keep Sync',
        tone: 'primary',
        details: [
          { label: 'Title', value: title },
          { label: 'Tenant', value: activeOrg ? `Org: ${activeOrg.name}` : 'Personal Notes' },
          ...(capabilities.keepTwoWaySync ? [{ label: 'Folder Tag', value: noteFolderTag || 'General' }] : []),
        ],
        confirmLabel: editingNoteId ? 'Update Note' : 'Save & Sync Note',
      },
      execute: async () => {
        const keepResult = await tryPushNoteToGoogleKeep(googleAccessToken, { title, body });
        setNoteKeepStatus(
          keepResult.pushedToGoogleKeep
            ? `Synced directly to Google Keep (${keepResult.keepNoteName || 'saved'}).`
            : keepResult.fallbackReason || 'Saved reliably in PathFinder Cloud Notes.'
        );
        await saveWorkspaceNote(user, tenantScope, {
          id: editingNoteId || undefined,
          title,
          body,
          folderTag: capabilities.keepTwoWaySync ? noteFolderTag : undefined,
          keepNoteName: keepResult.keepNoteName,
          syncedToKeep: keepResult.pushedToGoogleKeep,
        });
        if (activeOrg) {
          await appendOrgAuditLog(user, activeOrg.id, {
            provider: 'keep',
            action: editingNoteId ? 'update_note' : 'create_note',
            summary: `Saved note "${title}"`,
          });
        }
        setEditingNoteId(null);
        setNoteTitle('');
        setNoteBody('');
        await hydrateSuiteState();
        onShowToast(keepResult.pushedToGoogleKeep ? 'Synced to Google Keep' : 'Saved to Cloud Notes');
      },
    });
  };

  const requestDeleteNote = (note: WorkspaceNoteRecord) => {
    if (!tenantScope || !capabilities.dbWritesAllowed) return;
    setPendingAction({
      spec: {
        title: 'Delete Cloud Note?',
        description: 'Deletes this saved Workspace Note from your cloud store.',
        impactLabel: 'Note Deletion',
        tone: 'danger',
        details: [{ label: 'Title', value: note.title }],
        confirmLabel: 'Delete Note',
      },
      execute: async () => {
        await deleteWorkspaceNote(tenantScope, note.id);
        if (activeOrg && user) {
          await appendOrgAuditLog(user, activeOrg.id, {
            provider: 'keep',
            action: 'delete_note',
            summary: `Deleted note "${note.title}"`,
          });
        }
        await hydrateSuiteState();
        onShowToast('Deleted cloud note');
      },
    });
  };

  const handleExtractSmartTasks = async () => {
    if (effectiveIsGuest || !capabilities.smartTaskExtraction) {
      setTierModalTab('tiers');
      setTierModalOpen(true);
      return;
    }
    if (!noteBody.trim()) {
      setGlobalError('Enter or load a note in the editor above to extract tasks and due dates.');
      return;
    }
    setExtractingTasks(true);
    setGlobalError(null);
    try {
      const idToken = user && !user.isAnonymous ? await user.getIdToken() : null;
      const res = await extractSmartTasksViaBackend({
        idToken,
        text: noteBody,
        activeOrgId: activeOrg?.id || null,
        orgRole: activeOrg?.myRole || null,
        tierPreview: getTierPreviewHeader(),
      });
      setExtractedTasks(res.tasks);
      onShowToast(`Extracted ${res.extractedCount} action item(s)`);
    } catch (err) {
      handleApiError(err, 'Smart task extraction failed.');
    } finally {
      setExtractingTasks(false);
    }
  };

  const requestPushExtractedTask = (item: ExtractedSmartTask) => {
    if (!googleAccessToken) {
      setGlobalError('Connect Google Workspace first to push extracted items into Google Tasks.');
      return;
    }
    const listId = capabilities.maxTaskLists === 1 ? '@default' : selectedTaskListId || '@default';
    setPendingAction({
      spec: {
        title: 'Push Extracted Item to Google Tasks?',
        description: 'Creates a Google Task with the detected due date and adds it to your PathFinder Priority Matrix.',
        impactLabel: 'Google Tasks Creation',
        tone: 'primary',
        details: [
          { label: 'Title', value: item.title },
          { label: 'Detected Due', value: item.dueLabel },
          ...(item.assigneeHint ? [{ label: 'Assignee Hint', value: `@${item.assigneeHint}` }] : []),
        ],
        confirmLabel: 'Push to Google Tasks',
      },
      execute: async () => {
        await createGoogleTask(googleAccessToken, listId, {
          title: item.title,
          notes: item.notes,
          dueIso: item.dueIso,
        });
        onUpdateProfile((prev) => ({
          ...prev,
          tasks: [
            {
              id: uid('task'),
              title: item.title,
              description: item.notes,
              impact: item.priority === 'high' ? 9 : 7,
              speed: 8,
              urgent: item.priority === 'high',
              important: true,
              ruleTier: 'medium',
              effort: '30m',
              category: 'Notes Extractor',
              phaseIndex: 0,
              completed: false,
              pinnedToday: false,
              createdAt: new Date().toISOString(),
            },
            ...prev.tasks,
          ],
          updatedAt: new Date().toISOString(),
        }));
        await loadTasksData(true);
        onShowToast('Created Google Task & synced to Priority Matrix');
      },
    });
  };

  // ==================== DOCS & SLIDES HANDLERS ====================
  const requestLinkDriveDoc = (file: DriveDocOrSlideFile) => {
    if (!checkResourceQuotaBeforeSave() || !user || !tenantScope) return;
    setPendingAction({
      spec: {
        title: `Link "${file.name}" to Workspace?`,
        description: 'Saves a reference to this Google Doc or Slides deck inside your active Workspace hub.',
        impactLabel: 'Link Google Drive File',
        tone: 'primary',
        details: [
          { label: 'File', value: file.name },
          { label: 'Type', value: file.provider === 'docs' ? 'Google Doc' : 'Google Slides' },
          { label: 'Tenant', value: activeOrg ? `Org: ${activeOrg.name}` : 'Personal' },
        ],
        confirmLabel: 'Link File',
      },
      execute: async () => {
        await saveIntegrationResource(user, tenantScope, {
          provider: file.provider,
          kind: saveAsOrgTemplate && activeOrg ? 'template' : 'linked-file',
          title: file.name,
          externalId: file.id,
          url: file.webViewLink,
          isTemplate: Boolean(saveAsOrgTemplate && activeOrg),
        });
        if (activeOrg) {
          await appendOrgAuditLog(user, activeOrg.id, {
            provider: file.provider,
            action: 'link_file',
            summary: `Linked ${file.provider} "${file.name}"`,
          });
        }
        setSelectedDocPreview({
          id: file.id,
          title: file.name,
          provider: file.provider,
          previewEmbedUrl: file.previewEmbedUrl,
          editEmbedUrl: file.editEmbedUrl,
          webViewLink: file.webViewLink,
        });
        await hydrateSuiteState();
        onShowToast(`Linked "${file.name}"`);
      },
    });
  };

  const requestLinkPastedDocUrl = (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkResourceQuotaBeforeSave() || !user || !tenantScope) return;
    const parsed = parseGoogleDocOrSlideUrl(pasteDocUrl);
    if (!parsed) {
      setGlobalError('Paste a valid Google Docs (docs.google.com/document/d/...) or Google Slides (docs.google.com/presentation/d/...) URL.');
      return;
    }
    const urls = buildDocOrSlideUrls(parsed.id, parsed.provider);
    const title = `Linked ${parsed.provider === 'docs' ? 'Google Doc' : 'Google Slides'} (${parsed.id.slice(0, 8)})`;

    setPendingAction({
      spec: {
        title: 'Link Pasted Google Doc / Slides URL?',
        description: 'Links this file for in-app preview inside PathFinder Studio.',
        impactLabel: 'Link External Workspace File',
        tone: 'primary',
        details: [
          { label: 'Provider', value: parsed.provider.toUpperCase() },
          { label: 'File ID', value: parsed.id },
        ],
        confirmLabel: 'Link & Preview',
      },
      execute: async () => {
        await saveIntegrationResource(user, tenantScope, {
          provider: parsed.provider,
          kind: saveAsOrgTemplate && activeOrg ? 'template' : 'linked-file',
          title,
          externalId: parsed.id,
          url: urls.webViewLink,
          isTemplate: Boolean(saveAsOrgTemplate && activeOrg),
        });
        setSelectedDocPreview({
          id: parsed.id,
          title,
          provider: parsed.provider,
          ...urls,
        });
        setPasteDocUrl('');
        await hydrateSuiteState();
        onShowToast('Linked Google file for in-app preview');
      },
    });
  };

  const requestGenerateDocOrDeck = (kind: 'docs' | 'slides') => {
    if (!capabilities.docsSlidesGeneration) {
      setTierModalTab('tiers');
      setTierModalOpen(true);
      return;
    }
    if (!googleAccessToken) {
      setGlobalError('Connect Google Workspace first to generate Docs or Slides.');
      return;
    }
    if (!checkResourceQuotaBeforeSave() || !user || !tenantScope) return;

    const title =
      kind === 'docs'
        ? newDocTitle.trim() || `${profile.name} — Strategic Brief`
        : newDeckTitle.trim() || `${profile.name} — Executive Deck`;

    setPendingAction({
      spec: {
        title: kind === 'docs' ? 'Generate Live Google Doc?' : 'Generate Live Google Slides Deck?',
        description:
          kind === 'docs'
            ? 'Creates a new Google Doc in your Drive auto-populated with your strategic objective, top open tasks, and roadmap milestones.'
            : 'Creates a 3-slide Google Slides presentation populated with your workspace objectives, top priorities, and roadmap timeline.',
        impactLabel: kind === 'docs' ? 'Google Docs API Generation' : 'Google Slides API Generation',
        tone: 'primary',
        details: [
          { label: 'Title', value: title },
          { label: 'Workspace Source', value: profile.name },
          { label: 'Save as Org Template', value: saveAsOrgTemplate && activeOrg ? 'Yes' : 'No' },
        ],
        confirmLabel: kind === 'docs' ? 'Create Google Doc' : 'Create Google Slides',
      },
      execute: async () => {
        const created =
          kind === 'docs'
            ? await createPopulatedGoogleDocFromWorkspace(googleAccessToken, profile, title)
            : await createPopulatedGoogleDeckFromWorkspace(googleAccessToken, profile, title);

        await saveIntegrationResource(user, tenantScope, {
          provider: kind,
          kind: saveAsOrgTemplate && activeOrg ? 'template' : 'generated-file',
          title: created.name,
          externalId: created.id,
          url: created.webViewLink,
          isTemplate: Boolean(saveAsOrgTemplate && activeOrg),
        });
        if (activeOrg) {
          await appendOrgAuditLog(user, activeOrg.id, {
            provider: kind,
            action: 'generate_file',
            summary: `Generated ${kind} "${created.name}"`,
          });
        }
        setSelectedDocPreview({
          id: created.id,
          title: created.name,
          provider: kind,
          previewEmbedUrl: created.previewEmbedUrl,
          editEmbedUrl: created.editEmbedUrl,
          webViewLink: created.webViewLink,
        });
        setDocIframeMode('edit');
        await hydrateSuiteState();
        onShowToast(`Created "${created.name}" in Google ${kind === 'docs' ? 'Docs' : 'Slides'}`);
      },
    });
  };

  // ==================== MEET & CHAT HANDLERS ====================
  const requestCreateMeetSpace = () => {
    if (!googleAccessToken) {
      setGlobalError('Connect Google Workspace first to create Google Meet links.');
      return;
    }
    if (!checkResourceQuotaBeforeSave() || !user || !tenantScope) return;
    const milestone = capabilities.meetScheduledMilestones ? meetMilestoneRef.trim() : '';

    setPendingAction({
      spec: {
        title: 'Create Instant Google Meet Space?',
        description: 'Provisions a live Google Meet room via the Meet REST API and saves it to your workspace.',
        impactLabel: 'Google Meet Space Creation',
        tone: 'primary',
        details: [
          { label: 'Access Mode', value: 'Trusted (Signed-in Guests)' },
          ...(milestone ? [{ label: 'Linked Milestone', value: milestone }] : []),
        ],
        confirmLabel: 'Create Meet Link',
      },
      execute: async () => {
        const space = await createGoogleMeetSpace(googleAccessToken, 'TRUSTED');
        await saveIntegrationResource(user, tenantScope, {
          provider: 'meet',
          kind: 'meet-space',
          title: milestone ? `Meet: ${milestone}` : `Instant Meet (${space.meetingCode})`,
          externalId: space.meetingCode,
          url: space.meetingUri,
          milestoneRef: milestone || undefined,
        });
        if (activeOrg) {
          await appendOrgAuditLog(user, activeOrg.id, {
            provider: 'meet',
            action: 'create_meet_space',
            summary: `Created Meet ${space.meetingCode}${milestone ? ` for ${milestone}` : ''}`,
          });
        }
        setLatestMeetSpace({
          meetingUri: space.meetingUri,
          meetingCode: space.meetingCode,
          milestone: milestone || undefined,
        });
        await hydrateSuiteState();
        onShowToast(`Created Meet room ${space.meetingCode}`);
      },
    });
  };

  const requestSaveWebhook = (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkResourceQuotaBeforeSave() || !user || !tenantScope) return;
    if (
      capabilities.maxChatWebhooks > 0 &&
      savedWebhooks.length >= capabilities.maxChatWebhooks
    ) {
      setGlobalError(
        `Free plan allows ${capabilities.maxChatWebhooks} Google Chat webhook. Upgrade to Pro for multiple webhooks.`
      );
      setTierModalTab('tiers');
      setTierModalOpen(true);
      return;
    }
    const url = newWebhookUrl.trim();
    const label = newWebhookTitle.trim() || `Chat Webhook ${savedWebhooks.length + 1}`;
    if (!url.startsWith('https://chat.googleapis.com/v1/spaces/')) {
      setGlobalError('Webhook URL must start with https://chat.googleapis.com/v1/spaces/...');
      return;
    }

    setPendingAction({
      spec: {
        title: 'Save Google Chat Incoming Webhook?',
        description: 'Stores this verified webhook endpoint in your workspace for dispatching status updates.',
        impactLabel: 'Save Chat Webhook Config',
        tone: 'primary',
        details: [
          { label: 'Label', value: label },
          { label: 'URL', value: `${url.slice(0, 56)}…` },
        ],
        confirmLabel: 'Save Webhook',
      },
      execute: async () => {
        await saveIntegrationResource(user, tenantScope, {
          provider: 'chat',
          kind: 'chat-webhook',
          title: label,
          url,
        });
        if (activeOrg) {
          await appendOrgAuditLog(user, activeOrg.id, {
            provider: 'chat',
            action: 'save_webhook',
            summary: `Configured webhook "${label}"`,
          });
        }
        setActiveWebhookUrl(url);
        setNewWebhookTitle('');
        setNewWebhookUrl('');
        await hydrateSuiteState();
        onShowToast(`Saved Google Chat webhook "${label}"`);
      },
    });
  };

  const requestSendWebhookMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (effectiveIsGuest || !user) return;
    const url = activeWebhookUrl.trim();
    const text = webhookMessageText.trim();
    if (!url || !text) {
      setGlobalError('Select or paste a webhook URL and write a message first.');
      return;
    }

    setPendingAction({
      spec: {
        title: 'Dispatch Message to Google Chat?',
        description: 'Sends your message via the SSRF-hardened backend relay to the Google Chat Incoming Webhook.',
        impactLabel: 'Live Google Chat Dispatch',
        tone: 'warning',
        details: [{ label: 'Endpoint', value: `${url.slice(0, 52)}…` }],
        previewLabel: 'Message Text',
        previewText: text,
        confirmLabel: 'Confirm & Send to Chat',
      },
      execute: async () => {
        const idToken = await user.getIdToken();
        await sendChatWebhookViaBackend({
          idToken,
          webhookUrl: url,
          text,
          configuredWebhookCount: Math.max(savedWebhooks.length, 1),
          activeOrgId: activeOrg?.id || null,
          orgRole: activeOrg?.myRole || null,
          tierPreview: getTierPreviewHeader(),
        });
        if (activeOrg) {
          await appendOrgAuditLog(user, activeOrg.id, {
            provider: 'chat',
            action: 'send_webhook_message',
            summary: `Posted Chat webhook update (${text.slice(0, 48)})`,
          });
        }
        setWebhookMessageText('');
        onShowToast('Dispatched update to Google Chat');
      },
    });
  };

  const requestSendChatSpaceMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleAccessToken || !selectedChatSpace || !chatSpaceInput.trim()) return;
    const text = chatSpaceInput.trim();
    const spaceName = selectedChatSpace;
    setPendingAction({
      spec: {
        title: 'Post Message to Google Chat Space?',
        description: 'Sends a real message to the selected B2B Google Chat Space.',
        impactLabel: 'Google Chat Space Message',
        tone: 'warning',
        details: [{ label: 'Space', value: spaceName }],
        previewLabel: 'Message',
        previewText: text,
        confirmLabel: 'Send to Space',
      },
      execute: async () => {
        await sendGoogleChatSpaceMessage(googleAccessToken, spaceName, text);
        if (activeOrg && user) {
          await appendOrgAuditLog(user, activeOrg.id, {
            provider: 'chat',
            action: 'send_space_message',
            summary: `Sent message to ${spaceName}`,
          });
        }
        setChatSpaceInput('');
        const msgs = await listGoogleChatMessages(googleAccessToken, spaceName);
        setChatMessages(msgs);
        onShowToast('Posted message to Google Chat Space');
      },
    });
  };

  const requestDeleteResource = (item: WorkspaceIntegrationRecord) => {
    if (!tenantScope || !capabilities.dbWritesAllowed) return;
    setPendingAction({
      spec: {
        title: `Unlink "${item.title}"?`,
        description: 'Removes this linked Workspace reference from PathFinder Studio (does not delete the underlying Google file).',
        impactLabel: 'Remove Workspace Link',
        tone: 'danger',
        details: [
          { label: 'Resource', value: item.title },
          { label: 'Provider', value: item.provider.toUpperCase() },
        ],
        confirmLabel: 'Unlink Resource',
      },
      execute: async () => {
        await deleteIntegrationResource(tenantScope, item.id);
        await hydrateSuiteState();
        onShowToast(`Unlinked "${item.title}"`);
      },
    });
  };

  // ==================== GMAIL MUTATING ACTIONS (PRESERVED) ====================
  const requestSendEmail = (mode: 'send' | 'draft') => {
    if (!googleAccessToken) return;
    const to = composeTo.trim();
    const subject = composeSubject.trim();
    const body = composeBody.trim();
    if (!to || !subject || !body) {
      setGlobalError('Please fill in Recipient Email, Subject, and Message Body.');
      return;
    }
    setGlobalError(null);

    setPendingAction({
      spec: {
        title: mode === 'send' ? 'Send Email via Gmail?' : 'Save Draft to Gmail?',
        description:
          mode === 'send'
            ? 'This will immediately send a real email from your connected Gmail account.'
            : 'This will create a new draft in your Gmail Drafts folder so you can review and send later.',
        impactLabel: mode === 'send' ? 'Live Gmail Send' : 'Gmail Draft Creation',
        tone: mode === 'send' ? 'warning' : 'primary',
        details: [
          { label: 'From Account', value: gmailProfile?.emailAddress || 'Connected Gmail' },
          { label: 'To', value: to },
          { label: 'Subject', value: subject },
          ...(composeAttachments.length > 0
            ? [{ label: 'Attachment', value: composeAttachments.map((a) => a.filename).join(', ') }]
            : []),
          ...(replyContext ? [{ label: 'Thread', value: 'Replying in existing conversation' }] : []),
        ],
        previewLabel: 'Email Body Preview',
        previewText: body,
        confirmLabel: mode === 'send' ? 'Confirm & Send Email' : 'Confirm & Save Draft',
      },
      execute: async () => {
        if (mode === 'send') {
          const res = await sendGmailMessage(googleAccessToken, {
            to,
            subject,
            body,
            threadId: replyContext?.threadId,
            inReplyTo: replyContext?.inReplyTo,
            attachments: composeAttachments,
          });
          recordOutreachLog({
            id: uid('gmail'),
            type: 'sent',
            to,
            subject,
            snippet: body.slice(0, 140),
            gmailId: res.id,
            timestamp: new Date().toISOString(),
          });
          setComposeTo('');
          setComposeSubject('');
          setComposeBody('');
          setComposeAttachments([]);
          setReplyContext(null);
          onShowToast(`Email sent to ${to}`);
          await loadGmailData(gmailFilter, gmailSearch);
        } else {
          const res = await createGmailDraft(googleAccessToken, {
            to,
            subject,
            body,
            attachments: composeAttachments,
          });
          recordOutreachLog({
            id: uid('draft'),
            type: 'draft',
            to,
            subject,
            snippet: body.slice(0, 140),
            gmailId: res.id,
            timestamp: new Date().toISOString(),
          });
          onShowToast(`Saved Gmail draft for ${to}`);
          if (gmailFilter === 'drafts') {
            await loadGmailData('drafts', '');
          }
        }
      },
    });
  };

  const requestModifyMessage = (
    msg: GmailMessageDetail,
    action: 'archive' | 'mark-read' | 'trash'
  ) => {
    if (!googleAccessToken) return;
    const labels: Record<
      typeof action,
      { title: string; desc: string; impact: string; confirm: string; tone: 'primary' | 'warning' | 'danger' }
    > = {
      archive: {
        title: 'Archive Gmail Conversation?',
        desc: 'Removes the INBOX label from this message. It will still be searchable in All Mail.',
        impact: 'Gmail Label Update',
        confirm: 'Archive Message',
        tone: 'primary',
      },
      'mark-read': {
        title: 'Mark Email as Read?',
        desc: 'Removes the UNREAD label from this email in your Gmail account.',
        impact: 'Gmail Label Update',
        confirm: 'Mark as Read',
        tone: 'primary',
      },
      trash: {
        title: 'Move Email to Gmail Trash?',
        desc: 'Moves this message into your Gmail Trash folder. Messages in Trash are permanently deleted by Google after 30 days.',
        impact: 'Destructive Gmail Action',
        confirm: 'Move to Trash',
        tone: 'danger',
      },
    };
    const cfg = labels[action];
    setPendingAction({
      spec: {
        title: cfg.title,
        description: cfg.desc,
        impactLabel: cfg.impact,
        tone: cfg.tone,
        details: [
          { label: 'From', value: msg.from },
          { label: 'Subject', value: msg.subject },
        ],
        confirmLabel: cfg.confirm,
      },
      execute: async () => {
        if (action === 'archive') {
          await modifyGmailMessageLabels(googleAccessToken, msg.id, { removeLabelIds: ['INBOX'] });
          onShowToast('Message archived in Gmail');
        } else if (action === 'mark-read') {
          await modifyGmailMessageLabels(googleAccessToken, msg.id, { removeLabelIds: ['UNREAD'] });
          onShowToast('Marked message as read');
        } else {
          await trashGmailMessage(googleAccessToken, msg.id);
          onShowToast('Moved message to Gmail Trash');
          setSelectedDetail(null);
          setSelectedMessageId(null);
        }
        await loadGmailData(gmailFilter, gmailSearch);
      },
    });
  };

  const logEmailToPathFinderTracker = (msg: GmailMessageDetail) => {
    const sender = extractSenderNameAndEmail(msg.from);
    const values: Record<string, string> = {};
    profile.tracker.columns.forEach((col, idx) => {
      if (col.type === 'status') {
        values[col.key] = 'Screening';
      } else if (idx === 0) {
        values[col.key] = sender.name;
      } else if (idx === 1) {
        values[col.key] = msg.subject.slice(0, 80);
      } else if (
        col.key.includes('note') ||
        col.key.includes('next') ||
        idx === profile.tracker.columns.length - 1
      ) {
        values[col.key] = `Gmail from ${sender.email} (${msg.date.slice(0, 16)})`;
      } else {
        values[col.key] = 'Gmail';
      }
    });
    const newRow: TrackerRow = { id: uid('row'), values };
    onUpdateProfile((prev) => ({
      ...prev,
      tracker: {
        ...prev.tracker,
        rows: [newRow, ...prev.tracker.rows],
      },
      updatedAt: new Date().toISOString(),
    }));
    onShowToast(`Logged "${msg.subject.slice(0, 40)}" into Daily Focus Tracker`);
  };

  const prefillWorkspaceTemplate = () => {
    const topSkills = profile.skills.slice(0, 5).join(', ') || 'Software Engineering & AI';
    const portfolioNote = profile.savedPortfolio?.githubUrl
      ? `\nGitHub / Portfolio: ${profile.savedPortfolio.githubUrl}`
      : '';
    setReplyContext(null);
    setComposeAttachments([]);
    setComposeSubject(`Application & Collaboration — ${profile.targetRole || profile.name}`);
    setComposeBody(
      `Hi,\n\nI am reaching out regarding ${profile.targetRole || 'upcoming engineering roles'}. With hands-on experience across ${topSkills}, I have been building production solutions aligned with ${profile.refinedProblemStatement || profile.name}.\n${portfolioNote}\n\nWould love to share a quick 2-minute overview or connect this week.\n\nBest regards,\n${profile.savedPortfolio?.displayName || ''}`
    );
  };

  const prefillAppInstallEmail = () => {
    const currentUrl =
      typeof window !== 'undefined' ? window.location.origin : 'https://pathfinder-studio.onrender.com';
    const kit = buildAppInstallEmailKit(currentUrl);
    setReplyContext(null);
    if (!composeTo.trim() && gmailProfile?.emailAddress) {
      setComposeTo(gmailProfile.emailAddress);
    }
    setComposeSubject(kit.subject);
    setComposeBody(kit.body);
    setComposeAttachments([kit.attachment]);
    onShowToast('Pre-filled App Launch URL and attached PathFinder-Studio-Launcher.html');
  };

  // ==================== GOOGLE SHEETS MUTATING ACTIONS (PRESERVED) ====================
  const requestCreateSpreadsheet = () => {
    if (!googleAccessToken) return;
    const title = newSpreadsheetTitle.trim() || `${profile.name} — PathFinder Workbook`;
    const tabs = ['Tracker', 'Priority Tasks', 'Execution Roadmap'];
    setPendingAction({
      spec: {
        title: 'Create New Google Spreadsheet?',
        description:
          'Creates a new Google Sheets workbook in your Google Drive and automatically exports your PathFinder Tracker, Priority Tasks, and Execution Roadmap into separate tabs.',
        impactLabel: 'Google Drive & Sheets Creation',
        tone: 'primary',
        details: [
          { label: 'Spreadsheet Title', value: title },
          { label: 'Tabs Created', value: tabs.join(', ') },
          {
            label: 'Initial Data Rows',
            value: `${profile.tracker.rows.length} tracker, ${profile.tasks.length} tasks, ${profile.roadmapPhases.reduce((s, p) => s + p.milestones.length, 0)} milestones`,
          },
        ],
        confirmLabel: 'Create & Populate Sheet',
      },
      execute: async () => {
        const created = await createGoogleSpreadsheet(googleAccessToken, title, tabs);
        const trackerMatrix = buildSheetMatrixFromWorkspace(profile, 'tracker');
        const tasksMatrix = buildSheetMatrixFromWorkspace(profile, 'tasks');
        const roadmapMatrix = buildSheetMatrixFromWorkspace(profile, 'roadmap');

        await writeSheetValues(googleAccessToken, created.spreadsheetId, tabs[0], trackerMatrix);
        await writeSheetValues(googleAccessToken, created.spreadsheetId, tabs[1], tasksMatrix);
        await writeSheetValues(googleAccessToken, created.spreadsheetId, tabs[2], roadmapMatrix);

        recordSheetSync(
          {
            id: uid('sync'),
            action: 'create',
            spreadsheetTitle: created.title,
            sheetName: tabs[0],
            rowCount: trackerMatrix.length - 1,
            timestamp: new Date().toISOString(),
          },
          {
            spreadsheetId: created.spreadsheetId,
            title: created.title,
            url: created.spreadsheetUrl,
            sheetName: tabs[0],
            rowCount: trackerMatrix.length - 1,
          }
        );

        setSelectedSpreadsheetId(created.spreadsheetId);
        await loadSpreadsheets(sheetsSearch);
        await loadSelectedSpreadsheet(created.spreadsheetId, tabs[0]);
        onShowToast(`Created and synced "${created.title}" in Google Sheets`);
      },
    });
  };

  const requestExportToSheet = () => {
    if (!googleAccessToken || !sheetMeta || !selectedTabTitle) return;
    const matrix = buildSheetMatrixFromWorkspace(profile, exportDataset);
    const dataRowCount = Math.max(matrix.length - 1, 0);
    const datasetLabel =
      exportDataset === 'tracker'
        ? 'Daily Focus Tracker'
        : exportDataset === 'tasks'
          ? 'Priority Matrix Tasks'
          : 'Execution Roadmap Milestones';

    setPendingAction({
      spec: {
        title: `Sync ${datasetLabel} to Google Sheets?`,
        description:
          'This will clear existing cells in the selected tab and write the latest PathFinder Studio table so your spreadsheet stays completely up to date.',
        impactLabel: 'Overwrites Selected Sheet Tab',
        tone: 'warning',
        details: [
          { label: 'Spreadsheet', value: sheetMeta.title },
          { label: 'Target Tab', value: selectedTabTitle },
          { label: 'Dataset', value: datasetLabel },
          {
            label: 'Rows & Columns',
            value: `${dataRowCount} data rows × ${matrix[0]?.length || 0} columns`,
          },
        ],
        previewLabel: 'Header Columns Preview',
        previewText: (matrix[0] || []).join('  |  '),
        confirmLabel: 'Confirm & Sync Tab',
      },
      execute: async () => {
        await writeSheetValues(googleAccessToken, sheetMeta.spreadsheetId, selectedTabTitle, matrix);
        recordSheetSync(
          {
            id: uid('sync'),
            action: 'export',
            spreadsheetTitle: sheetMeta.title,
            sheetName: selectedTabTitle,
            rowCount: dataRowCount,
            timestamp: new Date().toISOString(),
          },
          {
            spreadsheetId: sheetMeta.spreadsheetId,
            title: sheetMeta.title,
            url: sheetMeta.spreadsheetUrl,
            sheetName: selectedTabTitle,
            rowCount: dataRowCount,
          }
        );
        await loadTabValuesOnly(sheetMeta.spreadsheetId, selectedTabTitle);
        onShowToast(`Synced ${dataRowCount} rows to "${sheetMeta.title}" → ${selectedTabTitle}`);
      },
    });
  };

  const requestAppendRow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!googleAccessToken || !sheetMeta || !selectedTabTitle) return;
    const trimmed = appendValues.map((v) => v.trim());
    if (!trimmed.some((v) => v.length > 0)) {
      setGlobalError('Enter at least one cell value before appending a row.');
      return;
    }
    setGlobalError(null);

    setPendingAction({
      spec: {
        title: 'Append Row to Google Sheet?',
        description: 'Appends one new row at the bottom of the selected Google Sheet tab.',
        impactLabel: 'Google Sheets Row Append',
        tone: 'primary',
        details: [
          { label: 'Spreadsheet', value: sheetMeta.title },
          { label: 'Target Tab', value: selectedTabTitle },
        ],
        previewLabel: 'New Row Values',
        previewText: trimmed
          .map((val, i) => `${sheetValues[0]?.[i] || `Col ${i + 1}`}: ${val || '—'}`)
          .join('\n'),
        confirmLabel: 'Confirm & Append Row',
      },
      execute: async () => {
        await appendSheetRow(googleAccessToken, sheetMeta.spreadsheetId, selectedTabTitle, trimmed);
        recordSheetSync({
          id: uid('sync'),
          action: 'append',
          spreadsheetTitle: sheetMeta.title,
          sheetName: selectedTabTitle,
          rowCount: 1,
          timestamp: new Date().toISOString(),
        });
        setAppendValues(appendValues.map(() => ''));
        await loadTabValuesOnly(sheetMeta.spreadsheetId, selectedTabTitle);
        onShowToast(`Appended new row to ${selectedTabTitle}`);
      },
    });
  };

  const requestImportFromSheet = () => {
    if (!sheetMeta || !selectedTabTitle || sheetValues.length < 2) {
      setGlobalError('Selected tab needs a header row and at least one data row to import.');
      return;
    }
    const parsed = parseSheetMatrixToTracker(sheetValues);
    if (parsed.rows.length === 0) {
      setGlobalError('No non-empty rows found in this tab.');
      return;
    }

    setPendingAction({
      spec: {
        title: `Import ${parsed.rows.length} Rows into PathFinder Tracker?`,
        description:
          importMode === 'replace'
            ? 'Replaces your current Daily Focus Tracker columns and rows with the data from this Google Sheet tab.'
            : 'Merges imported rows on top of your existing Daily Focus Tracker entries using the sheet headers.',
        impactLabel: importMode === 'replace' ? 'Replaces Local Tracker Table' : 'Merges into Tracker',
        tone: importMode === 'replace' ? 'warning' : 'primary',
        details: [
          { label: 'Source Spreadsheet', value: sheetMeta.title },
          { label: 'Source Tab', value: selectedTabTitle },
          { label: 'Detected Columns', value: parsed.columns.map((c) => c.label).join(', ') },
          { label: 'Rows to Import', value: `${parsed.rows.length} rows` },
        ],
        confirmLabel: importMode === 'replace' ? 'Replace Tracker Data' : 'Merge into Tracker',
      },
      execute: async () => {
        onUpdateProfile((prev) => {
          const nextColumns =
            importMode === 'replace'
              ? parsed.columns
              : [
                  ...prev.tracker.columns,
                  ...parsed.columns.filter(
                    (pc) => !prev.tracker.columns.some((ec) => ec.key === pc.key)
                  ),
                ];
          const nextRows =
            importMode === 'replace' ? parsed.rows : [...parsed.rows, ...prev.tracker.rows];
          return {
            ...prev,
            tracker: {
              ...prev.tracker,
              columns: nextColumns,
              rows: nextRows,
            },
            updatedAt: new Date().toISOString(),
          };
        });
        recordSheetSync(
          {
            id: uid('sync'),
            action: 'import',
            spreadsheetTitle: sheetMeta.title,
            sheetName: selectedTabTitle,
            rowCount: parsed.rows.length,
            timestamp: new Date().toISOString(),
          },
          {
            spreadsheetId: sheetMeta.spreadsheetId,
            title: sheetMeta.title,
            url: sheetMeta.spreadsheetUrl,
            sheetName: selectedTabTitle,
            rowCount: parsed.rows.length,
          }
        );
        onShowToast(`Imported ${parsed.rows.length} rows into Daily Focus Tracker`);
      },
    });
  };

  const renderNeedsGoogleGate = (title: string, desc: string, toolKey: 'gmail' | 'sheets' | 'tasks' | 'docs' | 'meet') => (
    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 max-w-2xl mx-auto text-center space-y-5">
      <div className="space-y-2">
        <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">{title}</h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-lg mx-auto">{desc}</p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <GoogleSignInButton onClick={handleConnectFull} loading={connecting} />
        <button
          type="button"
          disabled={connecting}
          onClick={() => handleConnectSingleTool(toolKey)}
          className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
        >
          Authorize Only {toolKey.toUpperCase()}
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-6 cq-panel">
      {/* Unified Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display fluid-h1 font-bold tracking-tight text-slate-900 dark:text-slate-100 break-words">
              Google Workspace Suite
            </h1>
            <button
              type="button"
              onClick={() => {
                setTierModalTab('tiers');
                setTierModalOpen(true);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg accent-soft-bg accent-text text-xs font-bold uppercase tracking-wide"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>{capabilities.tier}</span>
              {capabilities.maxLinkedResources > 0 && (
                <span className="font-mono-num ml-1">
                  ({suiteResources.length}/{capabilities.maxLinkedResources})
                </span>
              )}
            </button>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Unified B2C &amp; B2B integration for Tasks, Keep Notes, Docs, Slides, Meet, Chat, Gmail, and Google Sheets.
          </p>
        </div>

        {/* Tenant Switcher, Owner QA Tier Preview & OAuth Connect */}
        <div className="flex flex-wrap items-center gap-2">
          {!isGuestSession && (
            <div className="flex items-center gap-1.5">
              <select
                aria-label="Active Workspace Tenant"
                value={activeOrgId || ''}
                onChange={(e) => setActiveOrgId(e.target.value || null)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-medium text-slate-800 dark:text-slate-200"
              >
                <option value="">Personal Workspace</option>
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    Org: {org.name} ({org.myRole})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  setTierModalTab('org');
                  setTierModalOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Team Org</span>
              </button>
            </div>
          )}

          {isAppOwner && (
            <select
              aria-label="Owner QA Tier Preview"
              value={ownerTierPreview || ''}
              onChange={(e) =>
                setOwnerTierPreview((e.target.value || null) as WorkspaceSuiteTier | null)
              }
              className="px-2.5 py-1.5 rounded-lg border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/40 text-xs font-semibold text-indigo-700 dark:text-indigo-300"
            >
              <option value="">Tier Preview: Real</option>
              <option value="guest">Preview: Guest</option>
              <option value="free">Preview: Free</option>
              <option value="pro">Preview: Pro</option>
              <option value="team">Preview: B2B Team</option>
              <option value="enterprise">Preview: Enterprise</option>
            </select>
          )}

          {hasGoogleWorkspaceAccess && !effectiveIsGuest ? (
            <>
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[160px]">
                  {gmailProfile?.emailAddress || 'Google Connected'}
                </span>
              </div>
              <button
                type="button"
                onClick={disconnectGoogleWorkspace}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <LogOut className="w-3.5 h-3.5" />
                Disconnect
              </button>
            </>
          ) : !effectiveIsGuest ? (
            <GoogleSignInButton onClick={handleConnectFull} loading={connecting} compact />
          ) : null}
        </div>
      </div>

      {/* Global Error Notice */}
      {globalError && (
        <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/70 flex items-start justify-between gap-3 text-xs text-rose-700 dark:text-rose-300">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{globalError}</span>
          </div>
          <button
            type="button"
            onClick={() => setGlobalError(null)}
            className="text-rose-600 dark:text-rose-400 hover:underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 6-Tab Unified Navigation Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
          {(
            [
              { id: 'overview', label: 'Suite Overview', icon: LayoutGrid },
              { id: 'tasks-notes', label: 'Tasks & Notes', icon: CheckSquare },
              { id: 'docs-slides', label: 'Docs & Slides', icon: FileText },
              { id: 'meet-chat', label: 'Meet & Chat', icon: Video },
              { id: 'gmail', label: 'Gmail', icon: Mail },
              { id: 'sheets', label: 'Sheets', icon: FileSpreadsheet },
            ] as {
              id: WorkspaceHubTab;
              label: string;
              icon: React.ComponentType<{ className?: string }>;
            }[]
          ).map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setActiveTab(t.id);
                  setWsSplitPane('primary');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => onNavigateView('roadmap')}
            className="text-slate-600 dark:text-slate-400 hover:underline"
          >
            Roadmap
          </button>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <button
            type="button"
            onClick={() => onNavigateView('daily-focus')}
            className="text-slate-600 dark:text-slate-400 hover:underline"
          >
            Daily Focus Tracker
          </button>
        </div>
      </div>

      {/* ==================== TAB 1: SUITE OVERVIEW & LINKED RESOURCES ==================== */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {effectiveIsGuest && (
            <div className="bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-semibold text-amber-900 dark:text-amber-200">
                  Guest Mode — Local Browser Preview Only
                </p>
                <p className="text-amber-800 dark:text-amber-300/90 mt-0.5">
                  Zero database writes are performed in Guest mode. Tasks &amp; Notes use local preview storage, and Docs/Slides show sample templates. Sign in with Google to sync live Workspace tools.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setTierModalTab('tiers');
                  setTierModalOpen(true);
                }}
                className="px-3 py-1.5 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700 shrink-0"
              >
                Compare Tiers
              </button>
            </div>
          )}

          {/* Tool Launch Grid */}
          <div className="auto-grid">
            {[
              {
                tab: 'tasks-notes' as WorkspaceHubTab,
                title: 'Google Tasks & Keep Notes',
                icon: CheckSquare,
                status: effectiveIsGuest
                  ? 'Local Scratchpad Preview'
                  : capabilities.smartTaskExtraction
                    ? 'Multi-list + Smart Due-Date Extraction'
                    : 'Default List + Cloud Notes Fallback',
                detail: 'Capture action items, pin team notes, and convert meeting notes into dated Google Tasks.',
              },
              {
                tab: 'docs-slides' as WorkspaceHubTab,
                title: 'Google Docs & Slides Studio',
                icon: Presentation,
                status: effectiveIsGuest
                  ? 'Read-Only Sample Previews'
                  : capabilities.docsSlidesGeneration
                    ? 'Generate + Live Co-Edit Enabled'
                    : 'Attach Drive Files + Embedded Preview',
                detail: 'Inspect briefs & slide decks inline or generate live Docs and Decks from your active Workspace.',
              },
              {
                tab: 'meet-chat' as WorkspaceHubTab,
                title: 'Google Meet & Chat',
                icon: Video,
                status: effectiveIsGuest
                  ? 'Preview Only'
                  : capabilities.chatRestSpaces
                    ? 'Meet + Multi-Webhook + B2B Chat Spaces'
                    : capabilities.maxChatWebhooks === -1
                      ? 'Meet Milestones + Multi-Webhook'
                      : 'Instant Meet + 1 Chat Webhook',
                detail: 'Spin up 1-click Google Meet links and dispatch SSRF-validated Google Chat updates.',
              },
              {
                tab: 'gmail' as WorkspaceHubTab,
                title: 'Gmail Inbox & Outreach',
                icon: Mail,
                status: hasGoogleWorkspaceAccess ? 'Ready when Connected' : 'Connect Google to Enable',
                detail: 'Filter recruiter threads, send confirmed replies, save drafts, and log threads to Daily Focus.',
              },
              {
                tab: 'sheets' as WorkspaceHubTab,
                title: 'Google Sheets Live Sync',
                icon: FileSpreadsheet,
                status: profile.googleWorkspace?.linkedSheet
                  ? `Linked: ${profile.googleWorkspace.linkedSheet.title}`
                  : '2-Way Tracker Sync',
                detail: 'Generate multi-tab PathFinder Workbooks or sync Tracker rows dynamically.',
              },
              {
                tab: 'overview' as WorkspaceHubTab,
                title: 'Plans & B2B Organizations',
                icon: Building2,
                status: activeOrg
                  ? `${activeOrg.name} (${activeOrg.myRole})`
                  : `${capabilities.tier.toUpperCase()} Tier`,
                detail: 'Manage B2B team members, security policies, audit logs, and tier entitlements.',
                onClickOverride: () => {
                  setTierModalTab('org');
                  setTierModalOpen(true);
                },
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.title}
                  type="button"
                  onClick={() => (card.onClickOverride ? card.onClickOverride() : setActiveTab(card.tab))}
                  className="text-left bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 hover:border-slate-300 dark:hover:border-slate-700 transition-colors space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="p-2 rounded-lg accent-soft-bg accent-text">
                      <Icon className="w-4 h-4" />
                    </div>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                      {card.status}
                    </span>
                  </div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    {card.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {card.detail}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Saved Linked Resources Table */}
          <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Link2 className="w-4 h-4 accent-text" />
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  {activeOrg
                    ? `${activeOrg.name} — Shared Workspace Resources (${suiteResources.length})`
                    : `Linked Workspace Resources (${suiteResources.length}${
                        capabilities.maxLinkedResources > 0
                          ? ` / ${capabilities.maxLinkedResources}`
                          : ''
                      })`}
                </h3>
              </div>
              {suiteLoading && <Loader2 className="w-4 h-4 animate-spin accent-text" />}
            </div>

            {effectiveIsGuest ? (
              <div className="p-6 text-center text-xs text-slate-500">
                Sign in with Google or Email to link Google Docs, Slides, Meet spaces, and Chat webhooks across sessions.
              </div>
            ) : suiteResources.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No Workspace resources linked in this tenant yet. Open Docs &amp; Slides or Meet &amp; Chat to attach or generate items.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {suiteResources.map((res) => (
                  <div
                    key={res.id}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase text-slate-700 dark:text-slate-300">
                          {res.provider}
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {res.title}
                        </span>
                        {res.isTemplate && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold">
                            Org Template
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">
                        {res.kind}
                        {res.milestoneRef ? ` · Milestone: ${res.milestoneRef}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {(res.provider === 'docs' || res.provider === 'slides') && res.externalId && (
                        <button
                          type="button"
                          onClick={() => {
                            const urls = buildDocOrSlideUrls(
                              res.externalId!,
                              res.provider as 'docs' | 'slides'
                            );
                            setSelectedDocPreview({
                              id: res.externalId!,
                              title: res.title,
                              provider: res.provider as 'docs' | 'slides',
                              ...urls,
                            });
                            setActiveTab('docs-slides');
                          }}
                          className="px-2.5 py-1 rounded-lg accent-soft-bg accent-text font-semibold"
                        >
                          Preview
                        </button>
                      )}
                      {res.url && res.kind !== 'chat-webhook' && (
                        <a
                          href={res.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                          title="Open in Google"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                      {capabilities.dbWritesAllowed && (
                        <button
                          type="button"
                          onClick={() => requestDeleteResource(res)}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          aria-label={`Unlink ${res.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================== TAB 2: TASKS & KEEP NOTES ==================== */}
      {activeTab === 'tasks-notes' && (
        <div className="space-y-4">
          <div
            role="tablist"
            aria-label="Tasks and Notes view switcher"
            className="lg:hidden grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={wsSplitPane === 'primary'}
              onClick={() => setWsSplitPane('primary')}
              className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                wsSplitPane === 'primary'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Google Tasks
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={wsSplitPane === 'secondary'}
              onClick={() => setWsSplitPane('secondary')}
              className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                wsSplitPane === 'secondary'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Keep &amp; Cloud Notes
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Google Tasks (or Guest Local Checklist) */}
            <div className={`${wsSplitPane === 'primary' ? 'block' : 'hidden'} lg:block lg:col-span-6 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 accent-text" />
                  <span>Google Tasks Sync</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {effectiveIsGuest
                    ? 'Local browser checklist preview (zero cloud writes)'
                    : capabilities.maxTaskLists === 1
                      ? 'Free Tier: 2-way sync on your Default Task List'
                      : 'Multi-list Google Tasks + milestone linking'}
                </p>
              </div>
              {!effectiveIsGuest && hasGoogleWorkspaceAccess && (
                <button
                  type="button"
                  onClick={() => loadTasksData(true)}
                  disabled={tasksLoading}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${tasksLoading ? 'animate-spin' : ''}`} />
                  Sync
                </button>
              )}
            </div>

            {effectiveIsGuest ? (
              <div className="space-y-3">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!guestChecklistInput.trim()) return;
                    const next = {
                      ...guestPreview,
                      checklist: [
                        { id: `g_${Date.now()}`, text: guestChecklistInput.trim(), done: false },
                        ...guestPreview.checklist,
                      ],
                    };
                    setGuestPreview(next);
                    saveGuestPreviewState(next);
                    setGuestChecklistInput('');
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={guestChecklistInput}
                    onChange={(e) => setGuestChecklistInput(e.target.value)}
                    placeholder="Add local preview task..."
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                  <button
                    type="submit"
                    className="px-3.5 py-2 text-xs font-semibold rounded-lg accent-bg text-white"
                  >
                    Add
                  </button>
                </form>
                <div className="space-y-2">
                  {guestPreview.checklist.map((item) => (
                    <label
                      key={item.id}
                      className="flex items-center gap-2.5 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={item.done}
                        onChange={() => {
                          const next = {
                            ...guestPreview,
                            checklist: guestPreview.checklist.map((c) =>
                              c.id === item.id ? { ...c, done: !c.done } : c
                            ),
                          };
                          setGuestPreview(next);
                          saveGuestPreviewState(next);
                        }}
                      />
                      <span className={item.done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}>
                        {item.text}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            ) : !hasGoogleWorkspaceAccess ? (
              renderNeedsGoogleGate(
                'Connect Google Tasks',
                'Sign in with Google to read, create, and complete items directly inside your Google Tasks lists.',
                'tasks'
              )
            ) : (
              <div className="space-y-4">
                {capabilities.maxTaskLists !== 1 && (
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400 shrink-0">
                      Task List:
                    </label>
                    <select
                      value={selectedTaskListId}
                      onChange={(e) => {
                        setSelectedTaskListId(e.target.value);
                        loadTasksData();
                      }}
                      className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    >
                      <option value="@default">Default List</option>
                      {taskLists.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.title}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <form onSubmit={requestCreateTask} className="space-y-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
                  <input
                    type="text"
                    value={newTaskTitle}
                    onChange={(e) => setNewTaskTitle(e.target.value)}
                    placeholder="New Google Task title..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={newTaskDue}
                      onChange={(e) => setNewTaskDue(e.target.value)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    <select
                      value={newTaskMilestone}
                      onChange={(e) => setNewTaskMilestone(e.target.value)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      <option value="">Optional roadmap milestone…</option>
                      {milestoneOptions.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="submit"
                    disabled={!newTaskTitle.trim()}
                    className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-lg accent-bg text-white disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Google Task
                  </button>
                </form>

                {tasksLoading ? (
                  <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-4 h-4 animate-spin accent-text" />
                    Loading Google Tasks…
                  </div>
                ) : googleTasks.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">
                    No active tasks found in this Google Tasks list.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[clamp(220px,42dvh,420px)] overflow-y-auto">
                    {googleTasks.map((t) => {
                      const done = t.status === 'completed';
                      return (
                        <div key={t.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => requestToggleTask(t)}
                            className="flex items-start gap-2.5 text-left flex-1 min-w-0"
                          >
                            <input type="checkbox" checked={done} readOnly className="mt-0.5" />
                            <div className="min-w-0">
                              <p className={done ? 'line-through text-slate-400' : 'font-medium text-slate-900 dark:text-slate-100'}>
                                {t.title}
                              </p>
                              {(t.due || t.notes) && (
                                <p className="text-[11px] text-slate-500 truncate mt-0.5">
                                  {t.due ? `Due ${t.due.slice(0, 10)}` : ''}
                                  {t.due && t.notes ? ' · ' : ''}
                                  {t.notes || ''}
                                </p>
                              )}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => requestDeleteTask(t)}
                            className="p-1 text-slate-400 hover:text-rose-600 shrink-0"
                            aria-label={`Delete ${t.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Keep & Cloud Notes + Smart Task Extractor */}
          <div className={`${wsSplitPane === 'secondary' ? 'block' : 'hidden'} lg:block lg:col-span-6 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <StickyNote className="w-4 h-4 accent-text" />
                  <span>{activeOrg ? `${activeOrg.name} Quick Notes` : 'Keep & Cloud Notes'}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {effectiveIsGuest
                    ? 'Local browser scratchpad preview'
                    : 'Pushes to Google Keep with seamless Firestore Cloud Notes fallback'}
                </p>
              </div>
              {editingNoteId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingNoteId(null);
                    setNoteTitle('');
                    setNoteBody('');
                  }}
                  className="text-xs accent-text hover:underline"
                >
                  New Note
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title..."
                  className="sm:col-span-2 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
                {!effectiveIsGuest && capabilities.keepTwoWaySync ? (
                  <input
                    type="text"
                    value={noteFolderTag}
                    onChange={(e) => setNoteFolderTag(e.target.value)}
                    placeholder="Folder tag"
                    className="px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                ) : (
                  <div className="px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 text-[11px] text-slate-500 flex items-center gap-1">
                    <Lock className="w-3 h-3 text-amber-500 shrink-0" />
                    <span>Pro: Folder Tags</span>
                  </div>
                )}
              </div>

              <textarea
                rows={5}
                value={noteBody}
                onChange={(e) => setNoteBody(e.target.value)}
                placeholder="Write quick notes or meeting bullets (e.g. '- Finalize API spec tomorrow @Priya\n- Send slide deck by 2026-12-20')..."
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 resize-y"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={requestSaveNote}
                  className="px-4 py-2 text-xs font-semibold rounded-lg accent-bg text-white"
                >
                  {effectiveIsGuest ? 'Save Local Scratchpad' : editingNoteId ? 'Update & Sync Note' : 'Save Note & Sync Keep'}
                </button>
                <button
                  type="button"
                  onClick={handleExtractSmartTasks}
                  disabled={extractingTasks}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  {extractingTasks ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5 accent-text" />
                  )}
                  <span>Extract Tasks &amp; Dates</span>
                  {!capabilities.smartTaskExtraction && <Crown className="w-3 h-3 text-amber-500" />}
                </button>
              </div>

              {noteKeepStatus && (
                <p className="text-[11px] text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 rounded-lg px-3 py-2">
                  {noteKeepStatus}
                </p>
              )}
            </div>

            {extractedTasks.length > 0 && (
              <div className="p-3.5 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-2">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-indigo-900 dark:text-indigo-200">
                    Extracted Action Items ({extractedTasks.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => setExtractedTasks([])}
                    className="text-[11px] text-slate-500 hover:underline"
                  >
                    Clear
                  </button>
                </div>
                <div className="space-y-1.5">
                  {extractedTasks.map((et, idx) => (
                    <div
                      key={idx}
                      className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {et.title}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Due: {et.dueLabel}
                          {et.assigneeHint ? ` · @${et.assigneeHint}` : ''}
                          {et.priority === 'high' ? ' · High Priority' : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => requestPushExtractedTask(et)}
                        className="px-2.5 py-1 rounded-lg accent-soft-bg accent-text font-semibold shrink-0"
                      >
                        Push to Tasks
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!effectiveIsGuest && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Saved Notes ({suiteNotes.length})
                </h3>
                {suiteNotes.length === 0 ? (
                  <p className="text-xs text-slate-500">No cloud notes saved yet.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-56 overflow-y-auto">
                    {suiteNotes.map((n) => (
                      <div key={n.id} className="py-2.5 flex items-start justify-between gap-3 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingNoteId(n.id);
                            setNoteTitle(n.title);
                            setNoteBody(n.body);
                            if (n.folderTag) setNoteFolderTag(n.folderTag);
                          }}
                          className="text-left flex-1 min-w-0"
                        >
                          <div className="flex items-center gap-2">
                            {n.pinned && <Pin className="w-3 h-3 accent-text shrink-0" />}
                            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              {n.title}
                            </span>
                            {n.folderTag && (
                              <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] text-slate-600 dark:text-slate-400">
                                {n.folderTag}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 line-clamp-2 mt-0.5">{n.body}</p>
                        </button>
                        {capabilities.dbWritesAllowed && (
                          <button
                            type="button"
                            onClick={() => requestDeleteNote(n)}
                            className="p-1 text-slate-400 hover:text-rose-600 shrink-0"
                            aria-label={`Delete ${n.title}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
        </div>
      )}

      {/* ==================== TAB 3: DOCS & SLIDES STUDIO ==================== */}
      {activeTab === 'docs-slides' && (
        <div className="space-y-6">
          {effectiveIsGuest ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {SAMPLE_PUBLIC_TEMPLATES.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold uppercase text-slate-700 dark:text-slate-300">
                        Read-Only {tpl.provider} Sample
                      </span>
                      {tpl.provider === 'docs' ? (
                        <FileText className="w-4 h-4 accent-text" />
                      ) : (
                        <Presentation className="w-4 h-4 accent-text" />
                      )}
                    </div>
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      {tpl.title}
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{tpl.description}</p>
                    <ul className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-700 dark:text-slate-300">
                      {tpl.previewSections.map((sec) => (
                        <li key={sec}>• {sec}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 text-center space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <p>Sign in with Google to attach your own Docs &amp; Slides, preview them inside PathFinder Studio, or auto-generate live documents on Pro.</p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div
                role="tablist"
                aria-label="Docs and Slides workspace switcher"
                className="lg:hidden grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={wsSplitPane === 'primary'}
                  onClick={() => setWsSplitPane('primary')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    wsSplitPane === 'primary'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Drive &amp; Generator
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={wsSplitPane === 'secondary'}
                  onClick={() => setWsSplitPane('secondary')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                    wsSplitPane === 'secondary'
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Document Viewer
                </button>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Link / Generate / Drive Picker */}
              <div className={`${wsSplitPane === 'primary' ? 'block' : 'hidden'} lg:block lg:col-span-5 min-w-0 space-y-4`}>
                {/* Auto-Populate Docs & Slides (Pro / B2B) */}
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                      <Sparkles className="w-4 h-4 accent-text" />
                      Generate from Workspace
                    </h3>
                    {!capabilities.docsSlidesGeneration && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase text-amber-600 dark:text-amber-400">
                        <Crown className="w-3 h-3" /> Pro
                      </span>
                    )}
                  </div>

                  {activeOrg && (
                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={saveAsOrgTemplate}
                        onChange={(e) => setSaveAsOrgTemplate(e.target.checked)}
                      />
                      <span>Mark created/linked file as Shared Org Template</span>
                    </label>
                  )}

                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newDocTitle}
                        onChange={(e) => setNewDocTitle(e.target.value)}
                        placeholder="Google Doc title..."
                        className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => requestGenerateDocOrDeck('docs')}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold accent-bg text-white whitespace-nowrap"
                      >
                        + Doc
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newDeckTitle}
                        onChange={(e) => setNewDeckTitle(e.target.value)}
                        placeholder="Google Slides deck title..."
                        className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() => requestGenerateDocOrDeck('slides')}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 whitespace-nowrap"
                      >
                        + Slides
                      </button>
                    </div>
                  </div>
                </div>

                {/* Paste Existing Doc/Slide URL */}
                <form
                  onSubmit={requestLinkPastedDocUrl}
                  className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5"
                >
                  <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Link Existing Google Doc / Slides URL
                  </h3>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={pasteDocUrl}
                      onChange={(e) => setPasteDocUrl(e.target.value)}
                      placeholder="https://docs.google.com/document/d/..."
                      className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Link
                    </button>
                  </div>
                </form>

                {/* Drive Browser */}
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        Your Google Drive Docs &amp; Slides
                      </span>
                      {hasGoogleWorkspaceAccess && (
                        <button
                          type="button"
                          onClick={() => loadDriveDocs(driveDocsFilter, driveDocsSearch, true)}
                          className="p-1 text-slate-500 hover:text-slate-900"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${driveDocsLoading ? 'animate-spin' : ''}`} />
                        </button>
                      )}
                    </div>
                    {hasGoogleWorkspaceAccess && (
                      <div className="flex gap-2">
                        <select
                          value={driveDocsFilter}
                          onChange={(e) => {
                            const f = e.target.value as 'all' | 'docs' | 'slides';
                            setDriveDocsFilter(f);
                            loadDriveDocs(f, driveDocsSearch);
                          }}
                          className="px-2 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                        >
                          <option value="all">All</option>
                          <option value="docs">Docs</option>
                          <option value="slides">Slides</option>
                        </select>
                        <input
                          type="text"
                          value={driveDocsSearch}
                          onChange={(e) => setDriveDocsSearch(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') loadDriveDocs(driveDocsFilter, driveDocsSearch, true);
                          }}
                          placeholder="Search Drive files..."
                          className="flex-1 px-2.5 py-1 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                        />
                      </div>
                    )}
                  </div>

                  {!hasGoogleWorkspaceAccess ? (
                    <div className="p-5 text-center space-y-3">
                      <p className="text-xs text-slate-500">
                        Connect Google Drive &amp; Docs to browse your files.
                      </p>
                      <div className="flex justify-center">
                        <GoogleSignInButton onClick={() => handleConnectSingleTool('docs')} compact />
                      </div>
                    </div>
                  ) : driveDocsLoading ? (
                    <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin accent-text" />
                      Loading Drive files…
                    </div>
                  ) : driveDocsFiles.length === 0 ? (
                    <p className="p-5 text-center text-xs text-slate-500">No Docs or Slides matched.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                      {driveDocsFiles.map((f) => (
                        <div key={f.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() =>
                              setSelectedDocPreview({
                                id: f.id,
                                title: f.name,
                                provider: f.provider,
                                previewEmbedUrl: f.previewEmbedUrl,
                                editEmbedUrl: f.editEmbedUrl,
                                webViewLink: f.webViewLink,
                              })
                            }
                            className="flex items-center gap-2 text-left min-w-0 flex-1"
                          >
                            {f.provider === 'docs' ? (
                              <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                            ) : (
                              <Presentation className="w-4 h-4 text-amber-600 shrink-0" />
                            )}
                            <span className="truncate font-medium text-slate-900 dark:text-slate-100">
                              {f.name}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => requestLinkDriveDoc(f)}
                            className="px-2 py-1 rounded text-[11px] font-semibold accent-soft-bg accent-text shrink-0"
                          >
                            Link
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right: Embedded Viewer / Live Co-Editor */}
              <div className={`${wsSplitPane === 'secondary' ? 'flex' : 'hidden'} lg:flex lg:col-span-7 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex-col min-h-[var(--canvas-h)]`}>
                {selectedDocPreview ? (
                  <>
                    <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {selectedDocPreview.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="inline-flex p-0.5 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs">
                          <button
                            type="button"
                            onClick={() => setDocIframeMode('preview')}
                            className={`px-2.5 py-1 rounded-md font-semibold ${
                              docIframeMode === 'preview'
                                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                                : 'text-slate-500'
                            }`}
                          >
                            <Eye className="w-3 h-3 inline mr-1" />
                            Preview
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!capabilities.docsSlidesCoEdit) {
                                setTierModalTab('tiers');
                                setTierModalOpen(true);
                                return;
                              }
                              setDocIframeMode('edit');
                            }}
                            className={`px-2.5 py-1 rounded-md font-semibold ${
                              docIframeMode === 'edit'
                                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                                : 'text-slate-500'
                            }`}
                          >
                            Live Co-Edit {!capabilities.docsSlidesCoEdit && '· Pro'}
                          </button>
                        </div>
                        <a
                          href={selectedDocPreview.webViewLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium"
                        >
                          Open <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    </div>
                    <iframe
                      title={selectedDocPreview.title}
                      src={
                        docIframeMode === 'edit' && capabilities.docsSlidesCoEdit
                          ? selectedDocPreview.editEmbedUrl
                          : selectedDocPreview.previewEmbedUrl
                      }
                      className="w-full flex-1 min-h-[clamp(300px,50dvh,680px)] border-0 bg-white"
                      allow="clipboard-write"
                    />
                  </>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3 text-xs text-slate-500">
                    <FileText className="w-8 h-8 text-slate-300 dark:text-slate-600" />
                    <p className="font-medium text-slate-800 dark:text-slate-200">
                      Select any linked Doc/Slide or generate one from your workspace
                    </p>
                    {savedDocsSlidesResources.length > 0 && (
                      <div className="flex flex-wrap justify-center gap-2 pt-2">
                        {savedDocsSlidesResources.slice(0, 4).map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            onClick={() => {
                              if (!r.externalId) return;
                              const urls = buildDocOrSlideUrls(
                                r.externalId,
                                r.provider as 'docs' | 'slides'
                              );
                              setSelectedDocPreview({
                                id: r.externalId,
                                title: r.title,
                                provider: r.provider as 'docs' | 'slides',
                                ...urls,
                              });
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                          >
                            {r.title}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 4: MEET & CHAT COLLABORATION ==================== */}
      {activeTab === 'meet-chat' && (
        <div className="space-y-4">
          <div
            role="tablist"
            aria-label="Meet and Chat view switcher"
            className="lg:hidden grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
          >
            <button
              type="button"
              role="tab"
              aria-selected={wsSplitPane === 'primary'}
              onClick={() => setWsSplitPane('primary')}
              className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                wsSplitPane === 'primary'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Google Meet
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={wsSplitPane === 'secondary'}
              onClick={() => setWsSplitPane('secondary')}
              className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                wsSplitPane === 'secondary'
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Google Chat
            </button>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left: Google Meet Hub */}
            <div className={`${wsSplitPane === 'primary' ? 'block' : 'hidden'} lg:block lg:col-span-5 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4`}>
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Video className="w-4 h-4 accent-text" />
                <span>Google Meet Collaboration</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {effectiveIsGuest
                  ? 'Preview only — sign in with Google to generate live Meet links.'
                  : capabilities.meetScheduledMilestones
                    ? 'Instant rooms & milestone-attached team meetings'
                    : '1-click instant Meet spaces'}
              </p>
            </div>

            {effectiveIsGuest ? (
              <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300">
                Sign in with Google to launch Google Meet spaces directly from PathFinder Studio.
              </div>
            ) : !hasGoogleWorkspaceAccess ? (
              renderNeedsGoogleGate(
                'Connect Google Meet',
                'Authorize Google Meet space permissions to create instant rooms with one click.',
                'meet'
              )
            ) : (
              <div className="space-y-4">
                {capabilities.meetScheduledMilestones && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Attach to Roadmap Milestone (Pro / B2B)
                    </label>
                    <select
                      value={meetMilestoneRef}
                      onChange={(e) => setMeetMilestoneRef(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    >
                      <option value="">General Instant Meeting</option>
                      {milestoneOptions.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <button
                  type="button"
                  onClick={requestCreateMeetSpace}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold accent-bg text-white"
                >
                  <Video className="w-4 h-4" />
                  Create Google Meet Space
                </button>

                {latestMeetSpace && (
                  <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-emerald-800 dark:text-emerald-300">
                        Live Meet Room ({latestMeetSpace.meetingCode})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(latestMeetSpace.meetingUri);
                          onShowToast('Copied Meet link');
                        }}
                        className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300 hover:underline"
                      >
                        <Copy className="w-3 h-3" /> Copy
                      </button>
                    </div>
                    <a
                      href={latestMeetSpace.meetingUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block underline text-emerald-700 dark:text-emerald-300 truncate"
                    >
                      {latestMeetSpace.meetingUri}
                    </a>
                  </div>
                )}

                {savedMeetResources.length > 0 && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                    <h4 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Recent Meet Links ({savedMeetResources.length})
                    </h4>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto text-xs">
                      {savedMeetResources.map((m) => (
                        <div key={m.id} className="py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {m.title}
                            </p>
                            {m.milestoneRef && (
                              <p className="text-[11px] text-slate-500 truncate">{m.milestoneRef}</p>
                            )}
                          </div>
                          {m.url && (
                            <a
                              href={m.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded-lg accent-soft-bg accent-text font-semibold shrink-0"
                            >
                              Join
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right: Google Chat Incoming Webhooks & B2B REST Spaces */}
          <div className={`${wsSplitPane === 'secondary' ? 'block' : 'hidden'} lg:block lg:col-span-7 min-w-0 space-y-5`}>
            {/* Incoming Webhooks */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 accent-text" />
                    <span>Google Chat Incoming Webhooks</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {effectiveIsGuest
                      ? 'Sign in to relay Google Chat alerts securely.'
                      : capabilities.maxChatWebhooks === 1
                        ? `Free Tier: 1 webhook (${savedWebhooks.length}/1 configured)`
                        : `Multi-webhook automation (${savedWebhooks.length} configured)`}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                  <ShieldCheck className="w-3.5 h-3.5" /> SSRF Validated
                </span>
              </div>

              {!effectiveIsGuest && (
                <>
                  <form onSubmit={requestSaveWebhook} className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      value={newWebhookTitle}
                      onChange={(e) => setNewWebhookTitle(e.target.value)}
                      placeholder="Channel name"
                      className="sm:col-span-4 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                    <input
                      type="url"
                      value={newWebhookUrl}
                      onChange={(e) => setNewWebhookUrl(e.target.value)}
                      placeholder="https://chat.googleapis.com/v1/spaces/.../messages?key=...&token=..."
                      className="sm:col-span-6 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                    <button
                      type="submit"
                      className="sm:col-span-2 px-3 py-1.5 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      Save
                    </button>
                  </form>

                  <form onSubmit={requestSendWebhookMessage} className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    {savedWebhooks.length > 0 && (
                      <select
                        value={activeWebhookUrl}
                        onChange={(e) => setActiveWebhookUrl(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      >
                        <option value="">Choose saved webhook…</option>
                        {savedWebhooks.map((w) => (
                          <option key={w.id} value={w.url || ''}>
                            {w.title}
                          </option>
                        ))}
                      </select>
                    )}
                    <input
                      type="url"
                      value={activeWebhookUrl}
                      onChange={(e) => setActiveWebhookUrl(e.target.value)}
                      placeholder="Target Google Chat Webhook URL..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                    <textarea
                      rows={3}
                      value={webhookMessageText}
                      onChange={(e) => setWebhookMessageText(e.target.value)}
                      placeholder="Write a status update or milestone announcement for Google Chat..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold accent-bg text-white"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send Webhook Alert
                    </button>
                  </form>
                </>
              )}
            </div>

            {/* B2B Google Chat REST Spaces */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Building2 className="w-4 h-4 accent-text" />
                    <span>B2B Google Chat REST Spaces</span>
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Browse organization Chat Spaces and post directly using user-delegated OAuth.
                  </p>
                </div>
                {capabilities.chatRestSpaces && hasGoogleWorkspaceAccess && (
                  <button
                    type="button"
                    onClick={loadChatSpaces}
                    disabled={chatSpacesLoading}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${chatSpacesLoading ? 'animate-spin' : ''}`} />
                    Refresh Spaces
                  </button>
                )}
              </div>

              {!capabilities.chatRestSpaces ? (
                <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <span className="text-slate-600 dark:text-slate-400">
                    Direct Google Chat Spaces API requires a B2B Team or Enterprise Organization workspace.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTierModalTab('org');
                      setTierModalOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-lg accent-bg text-white font-semibold shrink-0"
                  >
                    Switch / Create Org
                  </button>
                </div>
              ) : chatSetupRequired ? (
                <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 space-y-2 text-xs text-amber-900 dark:text-amber-200">
                  <p className="font-semibold">Google Chat App Configuration Diagnostic</p>
                  <p>{chatSetupRequired.message}</p>
                  <a
                    href={chatSetupRequired.consoleUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold underline"
                  >
                    Open Google Cloud Chat API Console <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              ) : !hasGoogleWorkspaceAccess ? (
                <div className="flex justify-center py-3">
                  <GoogleSignInButton onClick={handleConnectFull} compact />
                </div>
              ) : (
                <div className="space-y-3">
                  {chatSpaces.length > 0 && (
                    <select
                      value={selectedChatSpace}
                      onChange={async (e) => {
                        const s = e.target.value;
                        setSelectedChatSpace(s);
                        if (googleAccessToken && s) {
                          const msgs = await listGoogleChatMessages(googleAccessToken, s);
                          setChatMessages(msgs);
                        }
                      }}
                      className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    >
                      {chatSpaces.map((sp) => (
                        <option key={sp.name} value={sp.name}>
                          {sp.displayName || sp.name}
                        </option>
                      ))}
                    </select>
                  )}

                  {chatMessages.length > 0 && (
                    <div className="max-h-44 overflow-y-auto space-y-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-xs">
                      {chatMessages.map((m) => (
                        <div key={m.name} className="space-y-0.5">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {m.sender?.displayName || 'Workspace Member'}:{' '}
                          </span>
                          <span className="text-slate-700 dark:text-slate-300">{m.text}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {selectedChatSpace && (
                    <form onSubmit={requestSendChatSpaceMessage} className="flex gap-2">
                      <input
                        type="text"
                        value={chatSpaceInput}
                        onChange={(e) => setChatSpaceInput(e.target.value)}
                        placeholder="Send message to selected Google Chat space..."
                        className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-2 rounded-lg text-xs font-semibold accent-bg text-white"
                      >
                        Post
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        </div>
      )}

      {/* ==================== TAB 5: GMAIL (PRESERVED) ==================== */}
      {activeTab === 'gmail' &&
        (!hasGoogleWorkspaceAccess || effectiveIsGuest ? (
          renderNeedsGoogleGate(
            'Connect Your Google Account for Gmail',
            'Sign in with Google to read recruiter threads, reply with confirmation dialogs, save drafts, and track replies.',
            'gmail'
          )
        ) : (
          <div className="space-y-6">
            {/* Filter & Search Bar */}
            <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'inbox', label: 'Inbox' },
                    { id: 'recruiters', label: 'Recruiters & Jobs' },
                    { id: 'unread', label: 'Unread' },
                    { id: 'sent', label: 'Sent' },
                    { id: 'drafts', label: 'Drafts' },
                  ] as { id: GmailFilterPreset; label: string }[]
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setGmailFilter(f.id);
                      loadGmailData(f.id, gmailSearch);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                      gmailFilter === f.id
                        ? 'accent-soft-bg accent-text font-semibold'
                        : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  loadGmailData(gmailFilter, gmailSearch);
                }}
                className="flex items-center gap-2 w-full lg:w-auto"
              >
                <div className="relative flex-1 lg:w-64">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={gmailSearch}
                    onChange={(e) => setGmailSearch(e.target.value)}
                    placeholder="Search Gmail messages..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                  />
                </div>
                <button
                  type="submit"
                  disabled={gmailLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${gmailLoading ? 'animate-spin' : ''}`} />
                  Refresh
                </button>
              </form>
            </div>

            <div
              role="tablist"
              aria-label="Gmail view switcher"
              className="lg:hidden grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            >
              <button
                type="button"
                role="tab"
                aria-selected={wsSplitPane === 'primary'}
                onClick={() => setWsSplitPane('primary')}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  wsSplitPane === 'primary'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Inbox &amp; Drafts
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={wsSplitPane === 'secondary'}
                onClick={() => setWsSplitPane('secondary')}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  wsSplitPane === 'secondary'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Reader &amp; Compose
              </button>
            </div>

            {/* Main Split Grid: Inbox List + Reader + Compose */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Messages or Drafts List */}
              <div className={`${wsSplitPane === 'primary' ? 'flex' : 'hidden'} lg:flex lg:col-span-5 min-w-0 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex-col max-h-[var(--panel-max-h)]`}>
                <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-900 dark:text-slate-100 capitalize">
                    {gmailFilter === 'recruiters' ? 'Recruiter & Job Threads' : gmailFilter}
                  </span>
                  <span className="font-mono-num text-slate-400">
                    {gmailFilter === 'drafts' ? drafts.length : messages.length} loaded
                  </span>
                </div>

                <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                  {gmailLoading ? (
                    <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin accent-text" />
                      Loading Gmail…
                    </div>
                  ) : gmailFilter === 'drafts' ? (
                    drafts.length === 0 ? (
                      <div className="p-8 text-center text-xs text-slate-500">
                        No drafts found in your Gmail account.
                      </div>
                    ) : (
                      drafts.map((d) => (
                        <button
                          key={d.draftId}
                          type="button"
                          onClick={() => openMessageDetail(d.messageId)}
                          className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                            selectedMessageId === d.messageId ? 'accent-soft-bg' : ''
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                              To: {d.to}
                            </span>
                            <span className="text-[10px] font-medium text-amber-600 dark:text-amber-400 shrink-0">
                              Draft
                            </span>
                          </div>
                          <p className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate mt-0.5">
                            {d.subject}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                            {d.snippet}
                          </p>
                        </button>
                      ))
                    )
                  ) : messages.length === 0 ? (
                    <div className="p-8 text-center text-xs text-slate-500">
                      No Gmail messages matched this filter.
                    </div>
                  ) : (
                    messages.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => openMessageDetail(m.id)}
                        className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                          selectedMessageId === m.id ? 'accent-soft-bg' : ''
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`text-xs truncate ${
                              m.isUnread
                                ? 'font-bold text-slate-900 dark:text-slate-100'
                                : 'font-medium text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {extractSenderNameAndEmail(m.from).name}
                          </span>
                          {m.isUnread && <span className="w-2 h-2 rounded-full accent-bg shrink-0" />}
                        </div>
                        <p
                          className={`text-xs truncate mt-0.5 ${
                            m.isUnread
                              ? 'font-semibold text-slate-900 dark:text-slate-100'
                              : 'text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {m.subject}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                          {m.snippet}
                        </p>
                      </button>
                    ))
                  )}
                </div>
              </div>

              {/* Right: Reader + Compose */}
              <div className={`${wsSplitPane === 'secondary' ? 'block' : 'hidden'} lg:block lg:col-span-7 min-w-0 space-y-5`}>
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 min-h-[220px]">
                  {detailLoading ? (
                    <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                      <Loader2 className="w-4 h-4 animate-spin accent-text" />
                      Reading message…
                    </div>
                  ) : selectedDetail ? (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
                        <div className="min-w-0 space-y-1">
                          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                            {selectedDetail.subject}
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-400 break-all">
                            <span className="font-medium">From:</span> {selectedDetail.from}
                          </p>
                          {selectedDetail.date && (
                            <p className="text-[11px] text-slate-400">{selectedDetail.date}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {gmailFilter === 'drafts' && (
                            <button
                              type="button"
                              onClick={() => {
                                const toRecipient = extractSenderNameAndEmail(selectedDetail.to || '');
                                setComposeTo(
                                  toRecipient.email === '(No recipient)' ? '' : toRecipient.email
                                );
                                setComposeSubject(
                                  selectedDetail.subject === '(No subject)' ? '' : selectedDetail.subject
                                );
                                setComposeBody(selectedDetail.bodyText);
                                setReplyContext(null);
                                onShowToast('Loaded draft into composer');
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium accent-soft-bg accent-text"
                            >
                              <FileEdit className="w-3.5 h-3.5" />
                              Edit in Composer
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const sender = extractSenderNameAndEmail(selectedDetail.from);
                              setComposeTo(sender.email);
                              setComposeSubject(
                                selectedDetail.subject.toLowerCase().startsWith('re:')
                                  ? selectedDetail.subject
                                  : `Re: ${selectedDetail.subject}`
                              );
                              setComposeBody(
                                `Hi ${sender.name.split(' ')[0] || ''},\n\nThanks for reaching out!\n\n`
                              );
                              setReplyContext({
                                threadId: selectedDetail.threadId,
                                inReplyTo: selectedDetail.messageIdHeader,
                                originalFrom: selectedDetail.from,
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium accent-soft-bg accent-text"
                          >
                            <Reply className="w-3.5 h-3.5" />
                            Reply
                          </button>
                          <button
                            type="button"
                            onClick={() => logEmailToPathFinderTracker(selectedDetail)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            Log to Tracker
                          </button>
                          {selectedDetail.isUnread && (
                            <button
                              type="button"
                              onClick={() => requestModifyMessage(selectedDetail, 'mark-read')}
                              title="Mark as Read"
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                            >
                              <MailOpen className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => requestModifyMessage(selectedDetail, 'archive')}
                            title="Archive"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <Archive className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => requestModifyMessage(selectedDetail, 'trash')}
                            title="Move to Trash"
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed max-h-60 overflow-y-auto">
                        {selectedDetail.bodyText}
                      </div>
                    </div>
                  ) : (
                    <div className="h-full flex flex-col items-center justify-center py-8 text-center text-xs text-slate-500">
                      <Mail className="w-6 h-6 text-slate-300 dark:text-slate-600 mb-2" />
                      <p>Select any email on the left to read, reply, or log to your tracker.</p>
                    </div>
                  )}
                </div>

                {/* Compose / Outreach Card */}
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                        {replyContext ? 'Reply via Gmail' : 'Compose & Send via Gmail'}
                      </h3>
                      {replyContext && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Replying to {replyContext.originalFrom}{' '}
                          <button
                            type="button"
                            onClick={() => setReplyContext(null)}
                            className="accent-text hover:underline ml-1"
                          >
                            (Clear reply thread)
                          </button>
                        </p>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        onClick={prefillAppInstallEmail}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                      >
                        <Paperclip className="w-3.5 h-3.5" />
                        Pre-fill App Install Kit &amp; URL
                      </button>
                      <button
                        type="button"
                        onClick={prefillWorkspaceTemplate}
                        className="text-xs font-medium accent-text hover:underline"
                      >
                        Pre-fill Workspace Pitch
                      </button>
                    </div>
                  </div>

                  {composeAttachments.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {composeAttachments.map((att, idx) => (
                        <span
                          key={`${att.filename}-${idx}`}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-[11px] font-medium text-emerald-800 dark:text-emerald-300"
                        >
                          <Paperclip className="w-3 h-3 shrink-0" />
                          <span>{att.filename}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setComposeAttachments((prev) => prev.filter((_, i) => i !== idx))
                            }
                            aria-label={`Remove ${att.filename}`}
                            className="hover:text-rose-600"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        To (Email)
                      </label>
                      <input
                        type="email"
                        value={composeTo}
                        onChange={(e) => setComposeTo(e.target.value)}
                        placeholder="recruiter@company.com"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                        Subject
                      </label>
                      <input
                        type="text"
                        value={composeSubject}
                        onChange={(e) => setComposeSubject(e.target.value)}
                        placeholder={`Role Inquiry — ${profile.targetRole || 'Engineer'}`}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Message Body
                    </label>
                    <textarea
                      rows={5}
                      value={composeBody}
                      onChange={(e) => setComposeBody(e.target.value)}
                      placeholder="Write your recruiter outreach, follow-up, or networking email..."
                      className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 leading-relaxed resize-y accent-ring"
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => requestSendEmail('draft')}
                      disabled={!composeTo.trim() || !composeSubject.trim() || !composeBody.trim()}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45"
                    >
                      <FileEdit className="w-3.5 h-3.5" />
                      Save as Gmail Draft
                    </button>
                    <button
                      type="button"
                      onClick={() => requestSendEmail('send')}
                      disabled={!composeTo.trim() || !composeSubject.trim() || !composeBody.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white accent-bg rounded-lg disabled:opacity-45"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Review &amp; Send Email
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {wsMeta.recentOutreachLogs.length > 0 && (
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Recent Gmail Outreach Activity ({wsMeta.recentOutreachLogs.length})
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {wsMeta.recentOutreachLogs.slice(0, 8).map((log) => (
                    <div key={log.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                          {log.subject}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">
                          To: {log.to} · {new Date(log.timestamp).toLocaleString()}
                        </p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold shrink-0 uppercase ${
                          log.type === 'sent'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {log.type}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}

      {/* ==================== TAB 6: GOOGLE SHEETS (PRESERVED) ==================== */}
      {activeTab === 'sheets' &&
        (!hasGoogleWorkspaceAccess || effectiveIsGuest ? (
          renderNeedsGoogleGate(
            'Connect Your Google Account for Google Sheets',
            'Sign in with Google to create PathFinder Workbooks, browse your Google Drive spreadsheets, and perform two-way row sync.',
            'sheets'
          )
        ) : (
          <div className="space-y-6">
            <div
              role="tablist"
              aria-label="Google Sheets view switcher"
              className="lg:hidden grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
            >
              <button
                type="button"
                role="tab"
                aria-selected={wsSplitPane === 'primary'}
                onClick={() => setWsSplitPane('primary')}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  wsSplitPane === 'primary'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Workbooks List
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={wsSplitPane === 'secondary'}
                onClick={() => setWsSplitPane('secondary')}
                className={`px-3 py-2 rounded-lg text-xs font-semibold transition-colors ${
                  wsSplitPane === 'secondary'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Sheet Sync &amp; Preview
              </button>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Left: Drive Spreadsheet List & Create */}
              <div className={`${wsSplitPane === 'primary' ? 'block' : 'hidden'} lg:block lg:col-span-4 min-w-0 space-y-4`}>
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <h3 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                    Create PathFinder Workbook
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Generates a fresh Google Sheet with tabs for Tracker, Priority Tasks, and Execution Roadmap.
                  </p>
                  <input
                    type="text"
                    value={newSpreadsheetTitle}
                    onChange={(e) => setNewSpreadsheetTitle(e.target.value)}
                    placeholder="Workbook name..."
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                  />
                  <button
                    type="button"
                    onClick={requestCreateSpreadsheet}
                    className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white accent-bg rounded-lg"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create &amp; Populate Workbook
                  </button>
                </div>

                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col max-h-[clamp(260px,46dvh,520px)]">
                  <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Your Google Sheets
                      </h3>
                      <button
                        type="button"
                        onClick={() => loadSpreadsheets(sheetsSearch)}
                        disabled={sheetsLoading}
                        className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                        aria-label="Refresh spreadsheets"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${sheetsLoading ? 'animate-spin' : ''}`} />
                      </button>
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        loadSpreadsheets(sheetsSearch);
                      }}
                      className="relative"
                    >
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={sheetsSearch}
                        onChange={(e) => setSheetsSearch(e.target.value)}
                        placeholder="Filter spreadsheets..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      />
                    </form>
                  </div>

                  <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                    {sheetsLoading ? (
                      <div className="py-10 flex items-center justify-center gap-2 text-xs text-slate-500">
                        <Loader2 className="w-4 h-4 animate-spin accent-text" />
                        Loading Drive sheets…
                      </div>
                    ) : spreadsheets.length === 0 ? (
                      <div className="p-6 text-center text-xs text-slate-500">
                        No spreadsheets found. Create your first PathFinder Workbook above.
                      </div>
                    ) : (
                      spreadsheets.map((file) => {
                        const active = file.id === selectedSpreadsheetId;
                        return (
                          <button
                            key={file.id}
                            type="button"
                            onClick={() => setSelectedSpreadsheetId(file.id)}
                            className={`w-full text-left px-4 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                              active ? 'accent-soft-bg' : ''
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <FileSpreadsheet
                                className={`w-4 h-4 shrink-0 ${
                                  active ? 'accent-text' : 'text-emerald-600 dark:text-emerald-400'
                                }`}
                              />
                              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {file.name}
                              </span>
                            </div>
                            {file.modifiedTime && (
                              <p className="text-[11px] text-slate-400 mt-0.5 pl-6">
                                Updated {new Date(file.modifiedTime).toLocaleDateString()}
                              </p>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>

              {/* Right: Active Spreadsheet Inspector & Two-Way Sync */}
              <div className={`${wsSplitPane === 'secondary' ? 'block' : 'hidden'} lg:block lg:col-span-8 min-w-0 space-y-4`}>
                {sheetMeta ? (
                  <>
                    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                            {sheetMeta.title}
                          </h3>
                          <p className="text-xs text-slate-500 font-mono-num mt-0.5">
                            {sheetMeta.sheets.length} tab(s) · {sheetValues.length} populated row(s) in{' '}
                            <span className="font-semibold text-slate-700 dark:text-slate-300">
                              {selectedTabTitle}
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => loadTabValuesOnly(sheetMeta.spreadsheetId, selectedTabTitle)}
                            disabled={sheetValuesLoading}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            <RefreshCw className={`w-3.5 h-3.5 ${sheetValuesLoading ? 'animate-spin' : ''}`} />
                            Reload Tab
                          </button>
                          <a
                            href={sheetMeta.spreadsheetUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                          >
                            Open in Sheets
                            <ExternalLink className="w-3.5 h-3.5" />
                          </a>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <span className="text-[11px] font-medium text-slate-500 mr-1">Tabs:</span>
                        {sheetMeta.sheets.map((tab) => (
                          <button
                            key={tab.sheetId}
                            type="button"
                            onClick={() => {
                              setSelectedTabTitle(tab.title);
                              loadTabValuesOnly(sheetMeta.spreadsheetId, tab.title);
                            }}
                            className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                              selectedTabTitle === tab.title
                                ? 'accent-soft-bg accent-text font-semibold'
                                : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                            }`}
                          >
                            {tab.title}
                          </button>
                        ))}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            Export PathFinder → Selected Tab
                          </p>
                          <div className="flex items-center gap-2">
                            <select
                              value={exportDataset}
                              onChange={(e) => setExportDataset(e.target.value as ExportDatasetKind)}
                              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                            >
                              <option value="tracker">
                                Daily Focus Tracker ({profile.tracker.rows.length} rows)
                              </option>
                              <option value="tasks">
                                Priority Tasks ({profile.tasks.length} tasks)
                              </option>
                              <option value="roadmap">
                                Execution Roadmap ({profile.roadmapPhases.reduce((s, p) => s + p.milestones.length, 0)} milestones)
                              </option>
                            </select>
                            <button
                              type="button"
                              onClick={requestExportToSheet}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white accent-bg rounded-lg whitespace-nowrap shrink-0"
                            >
                              <Upload className="w-3.5 h-3.5" />
                              Sync Tab
                            </button>
                          </div>
                        </div>

                        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                            Import Selected Tab → PathFinder Tracker
                          </p>
                          <div className="flex items-center gap-2">
                            <select
                              value={importMode}
                              onChange={(e) => setImportMode(e.target.value as 'merge' | 'replace')}
                              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                            >
                              <option value="merge">Merge rows into Tracker</option>
                              <option value="replace">Replace Tracker with Sheet</option>
                            </select>
                            <button
                              type="button"
                              disabled={sheetValues.length < 2}
                              onClick={requestImportFromSheet}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45 whitespace-nowrap shrink-0"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Import
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                      <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                        <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                          <Table2 className="w-3.5 h-3.5 accent-text" />
                          Live Preview — {selectedTabTitle}
                        </span>
                        <span className="text-slate-400 font-mono-num">Showing up to 30 rows</span>
                      </div>

                      {sheetValuesLoading ? (
                        <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500">
                          <Loader2 className="w-4 h-4 animate-spin accent-text" />
                          Fetching spreadsheet cells…
                        </div>
                      ) : sheetValues.length === 0 ? (
                        <div className="p-8 text-center text-xs text-slate-500">
                          This tab is currently empty. Use &ldquo;Sync Tab&rdquo; above to export your PathFinder data here.
                        </div>
                      ) : (
                        <div className="overflow-x-auto max-h-[clamp(220px,38dvh,460px)]">
                          <table className="w-full text-left border-collapse text-xs">
                            <thead className="sticky top-0 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                              <tr>
                                {sheetValues[0].map((header, idx) => (
                                  <th
                                    key={idx}
                                    className="px-3.5 py-2.5 font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap"
                                  >
                                    {header || `Col ${idx + 1}`}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                              {sheetValues.slice(1, 31).map((row, rIdx) => (
                                <tr key={rIdx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                                  {sheetValues[0].map((_, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className="px-3.5 py-2 text-slate-700 dark:text-slate-300 max-w-[220px] truncate"
                                    >
                                      {row[cIdx] || '—'}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    <form
                      onSubmit={requestAppendRow}
                      className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          Quick-Append Row to &ldquo;{selectedTabTitle}&rdquo;
                        </h4>
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white accent-bg rounded-lg"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          Append Row
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                        {appendValues.map((val, idx) => (
                          <input
                            key={idx}
                            type="text"
                            value={val}
                            onChange={(e) =>
                              setAppendValues((prev) =>
                                prev.map((item, i) => (i === idx ? e.target.value : item))
                              )
                            }
                            placeholder={sheetValues[0]?.[idx] || `Column ${idx + 1}`}
                            className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 accent-ring"
                          />
                        ))}
                      </div>
                    </form>
                  </>
                ) : (
                  <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-2">
                    <FileSpreadsheet className="w-7 h-7 text-slate-300 dark:text-slate-600 mx-auto" />
                    <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                      Select a spreadsheet on the left or create a new PathFinder Workbook
                    </p>
                    <p className="text-xs text-slate-500">
                      Tab names are fetched dynamically from Google Sheets so you can target any worksheet safely.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {wsMeta.syncHistory.length > 0 && (
              <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-2.5">
                <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-slate-400" />
                  Recent Google Sheets Sync History
                </h3>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {wsMeta.syncHistory.slice(0, 6).map((item) => (
                    <div key={item.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                      <span className="text-slate-700 dark:text-slate-300 truncate">
                        <strong className="capitalize">{item.action}</strong> · {item.spreadsheetTitle} ({item.sheetName}) — {item.rowCount} row(s)
                      </span>
                      <span className="text-[11px] text-slate-400 shrink-0 font-mono-num">
                        {new Date(item.timestamp).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}

      {/* Mandatory Confirmation Dialog for ALL Mutating Operations */}
      <WorkspaceConfirmModal
        spec={pendingAction?.spec || null}
        busy={actionBusy}
        onCancel={() => {
          if (!actionBusy) setPendingAction(null);
        }}
        onConfirm={executePendingAction}
      />

      {/* Tiers & B2B Multi-Tenant Org Manager Modal */}
      <WorkspaceTierModal
        isOpen={tierModalOpen}
        initialTab={tierModalTab}
        onClose={() => setTierModalOpen(false)}
        user={user && !user.isAnonymous ? user : null}
        currentTier={capabilities.tier}
        organizations={organizations}
        activeOrgId={activeOrgId}
        onSelectOrg={(orgId) => setActiveOrgId(orgId)}
        onOrganizationsChanged={hydrateSuiteState}
        onOpenPricingModal={() => setPricingModalOpen(true)}
        onShowToast={onShowToast}
      />
    </div>
  );
}
