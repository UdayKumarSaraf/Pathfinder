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
import { GoogleSignInButton } from './GoogleSignInButton';
import { WorkspaceConfirmModal, WorkspaceConfirmSpec } from './WorkspaceConfirmModal';
import { uid } from '../utils/workspaceHelpers';

interface GoogleWorkspaceHubViewProps {
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onNavigateView: (view: WorkspaceView) => void;
  onShowToast: (text: string, type?: 'success' | 'error') => void;
  initialTab?: 'gmail' | 'sheets';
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
  initialTab = 'gmail',
}: GoogleWorkspaceHubViewProps) {
  const {
    googleAccessToken,
    hasGoogleWorkspaceAccess,
    connectGoogleWorkspace,
    disconnectGoogleWorkspace,
    clearGoogleAccessToken,
  } = useAuth();

  const [activeTab, setActiveTab] = useState<'gmail' | 'sheets'>(initialTab);
  const [connecting, setConnecting] = useState(false);
  const [needsConsentPrompt, setNeedsConsentPrompt] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Sync active tab when navigated from Daily Focus -> Google Sheets
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Shared confirmation modal state
  const [pendingAction, setPendingAction] = useState<PendingConfirmedAction | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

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

  // Gmail Compose State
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

  // Keep spreadsheet defaults aligned whenever active workspace changes
  useEffect(() => {
    setSelectedSpreadsheetId(profile.googleWorkspace?.linkedSheet?.spreadsheetId || '');
    setSelectedTabTitle(profile.googleWorkspace?.linkedSheet?.sheetName || '');
    setNewSpreadsheetTitle(`${profile.name} — PathFinder Tracker`);
    setSheetMeta(null);
    setSheetValues([]);
  }, [profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const wsMeta = useMemo(() => getDefaultMeta(profile), [profile]);

  const handleApiError = useCallback(
    (err: unknown, fallbackMsg: string) => {
      if (err instanceof WorkspaceApiError) {
        if (err.isAuthError) {
          clearGoogleAccessToken();
          setNeedsConsentPrompt(true);
          setGlobalError(
            'Your Google session expired or is missing Gmail/Sheets permissions. Click "Sign in with Google" to grant access and reconnect.'
          );
          return;
        }
        if (err.isNotFound) {
          setSelectedSpreadsheetId('');
          setSheetMeta(null);
          setSheetValues([]);
          setGlobalError(
            'The selected Google Sheet or item could not be found (it may have been deleted or unshared). Please choose another spreadsheet.'
          );
          return;
        }
        if (err.isServiceDisabled) {
          setGlobalError(
            `Google Cloud API not yet enabled on your project: ${err.message}`
          );
          return;
        }
      }
      const msg = err instanceof Error ? err.message : fallbackMsg;
      setGlobalError(msg);
    },
    [clearGoogleAccessToken]
  );

  const handleConnect = async () => {
    setConnecting(true);
    setGlobalError(null);
    try {
      await connectGoogleWorkspace(needsConsentPrompt);
      setNeedsConsentPrompt(false);
      onShowToast('Connected to Google Workspace (Gmail & Sheets)');
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : 'Failed to connect Google account.');
    } finally {
      setConnecting(false);
    }
  };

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
      return;
    }
    if (activeTab === 'gmail') {
      loadGmailData(gmailFilter, gmailSearch);
    } else {
      loadSpreadsheets(sheetsSearch);
    }
  }, [hasGoogleWorkspaceAccess, activeTab]); // eslint-disable-line react-hooks/exhaustive-deps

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

  // ==================== GMAIL MUTATING ACTIONS (ALL CONFIRMED) ====================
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
    const labels: Record<typeof action, { title: string; desc: string; impact: string; confirm: string; tone: 'primary' | 'warning' | 'danger' }> = {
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
      } else if (col.key.includes('note') || col.key.includes('next') || idx === profile.tracker.columns.length - 1) {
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

  // ==================== GOOGLE SHEETS MUTATING ACTIONS (ALL CONFIRMED) ====================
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
          { label: 'Rows & Columns', value: `${dataRowCount} data rows × ${matrix[0]?.length || 0} columns` },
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
        previewText: trimmed.map((val, i) => `${sheetValues[0]?.[i] || `Col ${i + 1}`}: ${val || '—'}`).join('\n'),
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

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Gmail & Google Sheets Workspace
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            Send outreach and track recruiter replies in Gmail, and sync your PathFinder tables directly with Google Sheets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {hasGoogleWorkspaceAccess ? (
            <>
              <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/70 text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[200px]">
                  {gmailProfile?.emailAddress || 'Google Connected'}
                </span>
              </div>
              <button
                type="button"
                onClick={disconnectGoogleWorkspace}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <LogOut className="w-3.5 h-3.5" />
                Disconnect Session
              </button>
            </>
          ) : (
            <GoogleSignInButton onClick={handleConnect} loading={connecting} compact />
          )}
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

      {/* Not Connected Gate */}
      {!hasGoogleWorkspaceAccess ? (
        <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 sm:p-10 max-w-2xl mx-auto text-center space-y-5">
          <div className="inline-flex items-center justify-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800/60 flex items-center justify-center text-rose-600 dark:text-rose-400">
              <Mail className="w-5 h-5" />
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="font-display text-xl font-bold text-slate-900 dark:text-slate-100">
              Connect Your Google Account
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-lg mx-auto">
              Sign in with Google to enable direct Gmail outreach, recruiter reply tracking, and two-way Google Sheets sync for your active PathFinder workspace.
            </p>
          </div>

          <div className="flex justify-center pt-1">
            <GoogleSignInButton onClick={handleConnect} loading={connecting} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-left pt-4 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
              <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                Explicit Confirmation Every Time
              </p>
              <p>
                Nothing is sent, drafted, overwritten, or deleted without your review in a confirmation dialog first.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
              <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">
                Session-Only Memory Security
              </p>
              <p>
                Your Google access token stays strictly in active browser memory and clears automatically on refresh or sign-out.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Tab Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl">
              <button
                type="button"
                onClick={() => setActiveTab('gmail')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'gmail'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                Gmail Inbox & Outreach
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('sheets')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === 'sheets'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                }`}
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                Google Sheets Live Sync
              </button>
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => onNavigateView('ats')}
                className="text-slate-600 dark:text-slate-400 hover:underline"
              >
                Open ATS Outreach
              </button>
              <span className="text-slate-300 dark:text-slate-700">·</span>
              <button
                type="button"
                onClick={() => onNavigateView('daily-focus')}
                className="text-slate-600 dark:text-slate-400 hover:underline"
              >
                Open Daily Focus Tracker
              </button>
            </div>
          </div>

          {/* ==================== GMAIL TAB ==================== */}
          {activeTab === 'gmail' ? (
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

              {/* Main Split Grid: Inbox List + Reader + Compose */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left: Messages or Drafts List */}
                <div className="lg:col-span-5 bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col max-h-[560px]">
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
                              selectedMessageId === d.messageId
                                ? 'accent-soft-bg'
                                : ''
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
                            {m.isUnread && (
                              <span className="w-2 h-2 rounded-full accent-bg shrink-0" />
                            )}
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
                <div className="lg:col-span-7 space-y-5">
                  {/* Message Reader */}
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
                                  setComposeTo(toRecipient.email === '(No recipient)' ? '' : toRecipient.email);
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
                        Review & Send Email
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Recent Outreach History */}
              {wsMeta.recentOutreachLogs.length > 0 && (
                <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Recent Gmail Outreach Activity ({wsMeta.recentOutreachLogs.length})
                    </h3>
                  </div>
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
          ) : (
            /* ==================== GOOGLE SHEETS TAB ==================== */
            <div className="space-y-6">
              {/* Top Row: Create New Workbook + Spreadsheet Picker */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                {/* Left: Drive Spreadsheet List & Create */}
                <div className="lg:col-span-4 space-y-4">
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
                      Create & Populate Workbook
                    </button>
                  </div>

                  <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col max-h-[420px]">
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
                <div className="lg:col-span-8 space-y-4">
                  {sheetMeta ? (
                    <>
                      {/* Selected Sheet Header & Dynamic Tabs */}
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

                        {/* Dynamic Sheet Tab Selector (never hardcodes Sheet1) */}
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

                        {/* Sync Controls: Export & Import */}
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

                      {/* Live Sheet Table Preview */}
                      <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100">
                            <Table2 className="w-3.5 h-3.5 accent-text" />
                            Live Preview — {selectedTabTitle}
                          </span>
                          <span className="text-slate-400 font-mono-num">
                            Showing up to 30 rows
                          </span>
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
                          <div className="overflow-x-auto max-h-[300px]">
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
                                  <tr
                                    key={rIdx}
                                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                                  >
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

                      {/* Quick Append Row Form */}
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

              {/* Recent Sheet Sync History */}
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
          )}
        </>
      )}

      {/* Mandatory Confirmation Dialog for ALL Mutating Gmail & Sheets Operations */}
      <WorkspaceConfirmModal
        spec={pendingAction?.spec || null}
        busy={actionBusy}
        onCancel={() => {
          if (!actionBusy) setPendingAction(null);
        }}
        onConfirm={executePendingAction}
      />
    </div>
  );
}
