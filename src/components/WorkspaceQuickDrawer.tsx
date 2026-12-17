import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckSquare,
  Copy,
  Crown,
  Loader2,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  StickyNote,
  Video,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { WorkspaceProfile, WorkspaceView } from '../types';
import {
  appendOrgAuditLog,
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
  createGoogleMeetSpace,
  createGoogleTask,
  ExtractedSmartTask,
  extractSmartTasksViaBackend,
  fetchWorkspaceEntitlement,
  getClientFallbackCapabilities,
  GoogleTaskItem,
  GoogleTaskListItem,
  listGoogleTaskLists,
  listGoogleTasks,
  loadGuestPreviewState,
  saveGuestPreviewState,
  sendChatWebhookViaBackend,
  toggleGoogleTaskStatus,
  tryPushNoteToGoogleKeep,
  WorkspaceCapabilities,
} from '../services/googleWorkspaceSuite';
import { WorkspaceConfirmModal, WorkspaceConfirmSpec } from './WorkspaceConfirmModal';
import { GoogleSignInButton } from './GoogleSignInButton';

interface WorkspaceQuickDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  profile: WorkspaceProfile;
  onUpdateProfile: (updater: (prev: WorkspaceProfile) => WorkspaceProfile) => void;
  onNavigateWorkspaceHub: (tab: 'overview' | 'tasks-notes' | 'docs-slides' | 'meet-chat') => void;
  onNavigateView: (view: WorkspaceView) => void;
  onOpenPricingModal: () => void;
  onShowToast: (text: string, type?: 'success' | 'error') => void;
}

type DrawerTab = 'tasks' | 'notes' | 'meet' | 'chat';

export function WorkspaceQuickDrawer({
  isOpen,
  onClose,
  profile,
  onUpdateProfile,
  onNavigateWorkspaceHub,
  onOpenPricingModal,
  onShowToast,
}: WorkspaceQuickDrawerProps) {
  const {
    user,
    localGuest,
    googleAccessToken,
    hasGoogleWorkspaceAccess,
    connectGoogleWorkspace,
  } = useAuth();

  const isGuest = !user || user.isAnonymous || Boolean(localGuest);

  const [tab, setTab] = useState<DrawerTab>('tasks');
  const [organizations, setOrganizations] = useState<OrganizationRecord[]>([]);
  const [activeOrgId, setActiveOrgId] = useState<string | null>(null);
  const [capabilities, setCapabilities] = useState<WorkspaceCapabilities>(() =>
    getClientFallbackCapabilities(isGuest ? 'guest' : 'free')
  );

  // Guest preview state
  const [guestPreview, setGuestPreview] = useState(() => loadGuestPreviewState());
  const [guestNewItem, setGuestNewItem] = useState('');

  // Tasks state
  const [taskLists, setTaskLists] = useState<GoogleTaskListItem[]>([]);
  const [selectedTaskListId, setSelectedTaskListId] = useState('@default');
  const [tasks, setTasks] = useState<GoogleTaskItem[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [newTaskTitle, setNewTaskTitle] = useState('');

  // Notes & Smart Extraction state
  const [notes, setNotes] = useState<WorkspaceNoteRecord[]>([]);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [noteFolderTag, setNoteFolderTag] = useState('Work');
  const [extractedTasks, setExtractedTasks] = useState<ExtractedSmartTask[]>([]);
  const [extracting, setExtracting] = useState(false);

  // Meet & Chat state
  const [lastMeetUri, setLastMeetUri] = useState<string | null>(null);
  const [savedWebhooks, setSavedWebhooks] = useState<WorkspaceIntegrationRecord[]>([]);
  const [selectedWebhookUrl, setSelectedWebhookUrl] = useState('');
  const [chatMessage, setChatMessage] = useState('');

  // Confirmation modal
  const [pendingConfirm, setPendingConfirm] = useState<{
    spec: WorkspaceConfirmSpec;
    run: () => Promise<void>;
  } | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const activeOrg = organizations.find((o) => o.id === activeOrgId) || null;
  const tenantScope: TenantScope | null = isGuest
    ? null
    : activeOrg
      ? { kind: 'org', orgId: activeOrg.id }
      : { kind: 'personal', uid: user.uid };

  const hydrateTenantAndEntitlement = useCallback(async () => {
    if (isGuest) {
      setOrganizations([]);
      setCapabilities(getClientFallbackCapabilities('guest'));
      setNotes([]);
      setSavedWebhooks([]);
      return;
    }
    try {
      const idToken = await user.getIdToken();
      const orgs = await fetchUserOrganizations(user);
      setOrganizations(orgs);
      const selected = orgs.find((o) => o.id === activeOrgId) || null;
      const ent = await fetchWorkspaceEntitlement({
        idToken,
        activeOrgId: selected?.id || null,
        orgRole: selected?.myRole || null,
      });
      setCapabilities(ent.capabilities);

      const scope: TenantScope = selected
        ? { kind: 'org', orgId: selected.id }
        : { kind: 'personal', uid: user.uid };
      const [loadedNotes, loadedResources] = await Promise.all([
        listWorkspaceNotes(scope),
        listIntegrationResources(scope),
      ]);
      setNotes(loadedNotes);
      const hooks = loadedResources.filter(
        (r) => r.provider === 'chat' && r.kind === 'chat-webhook' && r.url
      );
      setSavedWebhooks(hooks);
      if (hooks.length > 0 && !selectedWebhookUrl) {
        setSelectedWebhookUrl(hooks[0].url || '');
      }
    } catch (err) {
      console.warn('Quick drawer hydration notice:', err);
    }
  }, [isGuest, user, activeOrgId, selectedWebhookUrl]);

  const loadTasks = useCallback(async () => {
    if (!googleAccessToken || isGuest) return;
    setTasksLoading(true);
    try {
      if (capabilities.maxTaskLists !== 1) {
        const lists = await listGoogleTaskLists(googleAccessToken);
        setTaskLists(lists);
      }
      const listId = capabilities.maxTaskLists === 1 ? '@default' : selectedTaskListId || '@default';
      const items = await listGoogleTasks(googleAccessToken, listId);
      setTasks(items);
    } catch (err) {
      console.warn('Quick drawer tasks warning:', err);
    } finally {
      setTasksLoading(false);
    }
  }, [googleAccessToken, isGuest, capabilities.maxTaskLists, selectedTaskListId]);

  useEffect(() => {
    if (!isOpen) return;
    hydrateTenantAndEntitlement();
  }, [isOpen, hydrateTenantAndEntitlement]);

  useEffect(() => {
    if (isOpen && tab === 'tasks' && hasGoogleWorkspaceAccess && !isGuest) {
      loadTasks();
    }
  }, [isOpen, tab, hasGoogleWorkspaceAccess, isGuest, loadTasks]);

  if (!isOpen) return null;

  const runConfirmed = async () => {
    if (!pendingConfirm) return;
    setConfirmBusy(true);
    try {
      await pendingConfirm.run();
      setPendingConfirm(null);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Workspace operation failed.', 'error');
      setPendingConfirm(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleSaveNoteAndAttemptKeep = () => {
    if (isGuest) {
      const updated = {
        ...guestPreview,
        scratchpad: {
          title: noteTitle.trim() || 'Guest Local Scratchpad',
          body: noteBody,
        },
      };
      setGuestPreview(updated);
      saveGuestPreviewState(updated);
      onShowToast('Saved locally in browser preview (zero database writes)');
      return;
    }
    if (!user || !tenantScope || !capabilities.dbWritesAllowed) {
      onShowToast('Read-only role or guest session cannot save cloud notes.', 'error');
      return;
    }
    if (!noteTitle.trim() && !noteBody.trim()) {
      onShowToast('Enter a note title or content first.', 'error');
      return;
    }

    setPendingConfirm({
      spec: {
        title: 'Save Quick Note & Push to Keep?',
        description:
          'Saves this note to your cloud Workspace Notes and attempts a push to Google Keep (automatically stored in PathFinder Notes if your Google account uses standard consumer scopes).',
        impactLabel: 'Notes & Google Keep Sync',
        tone: 'primary',
        details: [
          { label: 'Title', value: noteTitle.trim() || 'Quick Note' },
          { label: 'Scope', value: activeOrg ? `Org: ${activeOrg.name}` : 'Personal Notes' },
        ],
        confirmLabel: 'Save & Sync Note',
      },
      run: async () => {
        const keepRes = await tryPushNoteToGoogleKeep(googleAccessToken, {
          title: noteTitle.trim() || 'Quick Note',
          body: noteBody.trim(),
        });
        await saveWorkspaceNote(user, tenantScope, {
          title: noteTitle.trim() || 'Quick Note',
          body: noteBody.trim(),
          folderTag: capabilities.keepTwoWaySync ? noteFolderTag : undefined,
          keepNoteName: keepRes.keepNoteName,
          syncedToKeep: keepRes.pushedToGoogleKeep,
        });
        if (activeOrg) {
          await appendOrgAuditLog(user, activeOrg.id, {
            provider: 'keep',
            action: 'save_note',
            summary: `Saved team note "${noteTitle.trim() || 'Quick Note'}"`,
          });
        }
        setNoteTitle('');
        setNoteBody('');
        await hydrateTenantAndEntitlement();
        onShowToast(
          keepRes.pushedToGoogleKeep
            ? 'Synced note to Google Keep & Cloud Notes'
            : 'Saved note to PathFinder Cloud Notes'
        );
      },
    });
  };

  const handleExtractSmartTasks = async () => {
    if (isGuest || !capabilities.smartTaskExtraction) {
      onOpenPricingModal();
      return;
    }
    const sourceText = noteBody.trim();
    if (!sourceText) {
      onShowToast('Type or paste meeting notes first to extract tasks & dates.', 'error');
      return;
    }
    setExtracting(true);
    try {
      const idToken = await user.getIdToken();
      const res = await extractSmartTasksViaBackend({
        idToken,
        text: sourceText,
        activeOrgId: activeOrg?.id || null,
        orgRole: activeOrg?.myRole || null,
      });
      setExtractedTasks(res.tasks);
      onShowToast(`Extracted ${res.extractedCount} actionable task(s)`);
    } catch (err) {
      onShowToast(err instanceof Error ? err.message : 'Smart extraction failed.', 'error');
    } finally {
      setExtracting(false);
    }
  };

  const handlePushExtractedToTasks = (item: ExtractedSmartTask) => {
    if (!googleAccessToken) {
      onShowToast('Connect Google Workspace first to push to Google Tasks.', 'error');
      return;
    }
    setPendingConfirm({
      spec: {
        title: 'Create Extracted Task in Google Tasks?',
        description: 'Creates this extracted action item with its detected due date in your Google Tasks.',
        impactLabel: 'Google Tasks Creation',
        tone: 'primary',
        details: [
          { label: 'Task', value: item.title },
          { label: 'Due', value: item.dueLabel },
          ...(item.assigneeHint ? [{ label: 'Assignee', value: `@${item.assigneeHint}` }] : []),
        ],
        confirmLabel: 'Push to Google Tasks',
      },
      run: async () => {
        const listId = capabilities.maxTaskLists === 1 ? '@default' : selectedTaskListId || '@default';
        await createGoogleTask(googleAccessToken, listId, {
          title: item.title,
          notes: item.notes,
          dueIso: item.dueIso,
        });
        onUpdateProfile((prev) => ({
          ...prev,
          tasks: [
            {
              id: `task_${Date.now()}`,
              title: item.title,
              description: item.notes,
              impact: item.priority === 'high' ? 9 : 7,
              speed: 8,
              urgent: item.priority === 'high',
              important: true,
              ruleTier: 'medium',
              effort: '30m',
              category: 'Workspace Note',
              phaseIndex: 0,
              completed: false,
              pinnedToday: false,
              createdAt: new Date().toISOString(),
            },
            ...prev.tasks,
          ],
          updatedAt: new Date().toISOString(),
        }));
        onShowToast(`Added "${item.title.slice(0, 32)}" to Google Tasks & Priority Matrix`);
      },
    });
  };

  const handleQuickMeet = () => {
    if (!googleAccessToken || isGuest) return;
    setPendingConfirm({
      spec: {
        title: 'Create Instant Google Meet Link?',
        description: 'Creates a live Google Meet space using your Google account and saves a reference link.',
        impactLabel: 'Google Meet Space Creation',
        tone: 'primary',
        details: [
          { label: 'Access Type', value: 'Trusted (Workspace/Invited)' },
          { label: 'Workspace', value: activeOrg ? activeOrg.name : profile.name },
        ],
        confirmLabel: 'Create Meet Space',
      },
      run: async () => {
        const space = await createGoogleMeetSpace(googleAccessToken, 'TRUSTED');
        setLastMeetUri(space.meetingUri);
        if (user && tenantScope && capabilities.dbWritesAllowed) {
          await saveIntegrationResource(user, tenantScope, {
            provider: 'meet',
            kind: 'meet-space',
            title: `Instant Meet — ${new Date().toLocaleTimeString()}`,
            externalId: space.meetingCode,
            url: space.meetingUri,
          });
          if (activeOrg) {
            await appendOrgAuditLog(user, activeOrg.id, {
              provider: 'meet',
              action: 'create_meet_space',
              summary: `Created Meet link ${space.meetingCode}`,
            });
          }
        }
        onShowToast('Google Meet link created');
      },
    });
  };

  const handleQuickChatSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest || !user) return;
    const url = selectedWebhookUrl.trim();
    const text = chatMessage.trim();
    if (!url || !text) {
      onShowToast('Enter both a Google Chat webhook URL and a message.', 'error');
      return;
    }

    setPendingConfirm({
      spec: {
        title: 'Send Google Chat Webhook Alert?',
        description: 'Dispatches this message through the SSRF-validated backend relay to your Google Chat space.',
        impactLabel: 'Live Google Chat Message',
        tone: 'warning',
        details: [
          { label: 'Target Webhook', value: `${url.slice(0, 48)}…` },
        ],
        previewLabel: 'Message Text',
        previewText: text,
        confirmLabel: 'Send to Google Chat',
      },
      run: async () => {
        const idToken = await user.getIdToken();
        await sendChatWebhookViaBackend({
          idToken,
          webhookUrl: url,
          text,
          configuredWebhookCount: Math.max(savedWebhooks.length, 1),
          activeOrgId: activeOrg?.id || null,
          orgRole: activeOrg?.myRole || null,
        });
        if (activeOrg) {
          await appendOrgAuditLog(user, activeOrg.id, {
            provider: 'chat',
            action: 'send_webhook_message',
            summary: `Dispatched Google Chat alert (${text.slice(0, 45)})`,
          });
        }
        setChatMessage('');
        onShowToast('Delivered message to Google Chat');
      },
    });
  };

  return (
    <>
      <div
        className="fixed inset-0 z-[90] bg-slate-950/50 backdrop-blur-[1px] flex justify-end"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <aside
          aria-label="Google Workspace Quick Drawer"
          className="w-full max-w-md h-[100dvh] max-h-[100dvh] bg-white dark:bg-[#111827] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Drawer Header */}
          <div className="shrink-0 sticky top-0 z-10 bg-white dark:bg-[#111827] px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-sm font-bold text-slate-900 dark:text-slate-100">
                  Workspace Quick Drawer
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase accent-soft-bg accent-text">
                  {capabilities.tier}
                </span>
              </div>
              {!isGuest && organizations.length > 0 && (
                <select
                  value={activeOrgId || ''}
                  onChange={(e) => setActiveOrgId(e.target.value || null)}
                  className="mt-1.5 w-full px-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-200"
                >
                  <option value="">Personal Workspace</option>
                  {organizations.map((org) => (
                    <option key={org.id} value={org.id}>
                      Org: {org.name} ({org.myRole})
                    </option>
                  ))}
                </select>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close quick drawer"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Drawer Tabs */}
          <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 grid grid-cols-4 gap-1 bg-slate-50 dark:bg-slate-900/50">
            {(
              [
                { id: 'tasks', label: 'Tasks', icon: CheckSquare },
                { id: 'notes', label: 'Notes', icon: StickyNote },
                { id: 'meet', label: 'Meet', icon: Video },
                { id: 'chat', label: 'Chat', icon: MessageSquare },
              ] as { id: DrawerTab; label: string; icon: React.ComponentType<{ className?: string }> }[]
            ).map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`flex items-center justify-center gap-1 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>

          {/* Drawer Body */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-4">
            {tab === 'tasks' && (
              <>
                {isGuest ? (
                  <div className="space-y-3">
                    <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300">
                      Guest preview uses local browser storage only. Sign in with Google to enable live two-way Google Tasks sync.
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!guestNewItem.trim()) return;
                        const next = {
                          ...guestPreview,
                          checklist: [
                            { id: `g_${Date.now()}`, text: guestNewItem.trim(), done: false },
                            ...guestPreview.checklist,
                          ],
                        };
                        setGuestPreview(next);
                        saveGuestPreviewState(next);
                        setGuestNewItem('');
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={guestNewItem}
                        onChange={(e) => setGuestNewItem(e.target.value)}
                        placeholder="Add local checklist item..."
                        className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg accent-bg text-white"
                      >
                        Add
                      </button>
                    </form>
                    <div className="space-y-1.5">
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
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-center space-y-3">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Connect Google Workspace to sync tasks directly with your Google Tasks lists.
                    </p>
                    <div className="flex justify-center">
                      <GoogleSignInButton onClick={() => connectGoogleWorkspace(false)} compact />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      {capabilities.maxTaskLists === 1 ? (
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          Default Google Task List (Free Tier)
                        </span>
                      ) : (
                        <select
                          value={selectedTaskListId}
                          onChange={(e) => setSelectedTaskListId(e.target.value)}
                          className="flex-1 px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                        >
                          <option value="@default">Default List</option>
                          {taskLists.map((l) => (
                            <option key={l.id} value={l.id}>
                              {l.title}
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={loadTasks}
                        disabled={tasksLoading}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                        aria-label="Refresh tasks"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${tasksLoading ? 'animate-spin' : ''}`} />
                      </button>
                    </div>

                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!newTaskTitle.trim() || !googleAccessToken) return;
                        const title = newTaskTitle.trim();
                        setPendingConfirm({
                          spec: {
                            title: 'Add Task to Google Tasks?',
                            description: 'Creates a new task in your connected Google Tasks list.',
                            impactLabel: 'Google Tasks Creation',
                            tone: 'primary',
                            details: [{ label: 'Title', value: title }],
                            confirmLabel: 'Create Task',
                          },
                          run: async () => {
                            const listId =
                              capabilities.maxTaskLists === 1 ? '@default' : selectedTaskListId || '@default';
                            await createGoogleTask(googleAccessToken, listId, { title });
                            setNewTaskTitle('');
                            await loadTasks();
                            onShowToast('Added task to Google Tasks');
                          },
                        });
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        value={newTaskTitle}
                        onChange={(e) => setNewTaskTitle(e.target.value)}
                        placeholder="Quick add Google Task..."
                        className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      />
                      <button
                        type="submit"
                        className="px-3 py-1.5 text-xs font-semibold rounded-lg accent-bg text-white"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </form>

                    {tasksLoading ? (
                      <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-500">
                        <Loader2 className="w-4 h-4 animate-spin accent-text" />
                        Loading tasks…
                      </div>
                    ) : tasks.length === 0 ? (
                      <p className="text-xs text-slate-500 text-center py-6">No tasks in this list.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {tasks.slice(0, 15).map((t) => {
                          const done = t.status === 'completed';
                          return (
                            <div
                              key={t.id}
                              className="flex items-start justify-between gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs"
                            >
                              <button
                                type="button"
                                onClick={() => {
                                  if (!googleAccessToken) return;
                                  const token = googleAccessToken;
                                  setPendingConfirm({
                                    spec: {
                                      title: done ? 'Reopen Google Task?' : 'Complete Google Task?',
                                      description: `Updates task status in Google Tasks for "${t.title}".`,
                                      impactLabel: 'Google Tasks Status Change',
                                      tone: 'primary',
                                      details: [{ label: 'Task', value: t.title }],
                                      confirmLabel: done ? 'Mark Needs Action' : 'Mark Completed',
                                    },
                                    run: async () => {
                                      const listId =
                                        capabilities.maxTaskLists === 1
                                          ? '@default'
                                          : selectedTaskListId || '@default';
                                      await toggleGoogleTaskStatus(token, listId, t.id, !done);
                                      await loadTasks();
                                    },
                                  });
                                }}
                                className="flex items-start gap-2 text-left flex-1 min-w-0"
                              >
                                <input type="checkbox" checked={done} readOnly className="mt-0.5" />
                                <span className={done ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200'}>
                                  {t.title}
                                </span>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}

            {tab === 'notes' && (
              <div className="space-y-3">
                <input
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title..."
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                />
                {!isGuest && capabilities.keepTwoWaySync && (
                  <input
                    type="text"
                    value={noteFolderTag}
                    onChange={(e) => setNoteFolderTag(e.target.value)}
                    placeholder="Folder tag (e.g. Sprint, Interviews)"
                    className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                  />
                )}
                <textarea
                  rows={5}
                  value={noteBody}
                  onChange={(e) => setNoteBody(e.target.value)}
                  placeholder="Capture quick thoughts or meeting notes (e.g. '- Send proposal tomorrow @Alex')..."
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 resize-y"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSaveNoteAndAttemptKeep}
                    className="flex-1 py-2 px-3 rounded-lg text-xs font-semibold accent-bg text-white"
                  >
                    {isGuest ? 'Save Locally' : 'Save Note & Push Keep'}
                  </button>
                  <button
                    type="button"
                    onClick={handleExtractSmartTasks}
                    disabled={extracting}
                    className="inline-flex items-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    {extracting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 accent-text" />
                    )}
                    <span>Extract Tasks</span>
                    {!capabilities.smartTaskExtraction && <Crown className="w-3 h-3 text-amber-500" />}
                  </button>
                </div>

                {extractedTasks.length > 0 && (
                  <div className="p-3 rounded-xl border border-indigo-200 dark:border-indigo-800/60 bg-indigo-50/50 dark:bg-indigo-950/20 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                      Detected Action Items ({extractedTasks.length})
                    </p>
                    {extractedTasks.map((et, i) => (
                      <div
                        key={i}
                        className="p-2 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-slate-100 truncate">{et.title}</p>
                          <p className="text-[10px] text-slate-500">{et.dueLabel}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handlePushExtractedToTasks(et)}
                          className="px-2 py-1 rounded text-[11px] font-semibold accent-soft-bg accent-text shrink-0"
                        >
                          Push
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {!isGuest && notes.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <p className="text-[11px] font-semibold text-slate-500">Recent Cloud Notes</p>
                    {notes.slice(0, 5).map((n) => (
                      <div
                        key={n.id}
                        className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs space-y-0.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {n.title}
                          </span>
                          {n.folderTag && (
                            <span className="text-[10px] text-slate-400">{n.folderTag}</span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 line-clamp-2">{n.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {tab === 'meet' && (
              <div className="space-y-4">
                {isGuest ? (
                  <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300">
                    Sign in with Google to generate instant or milestone-linked Google Meet rooms.
                  </div>
                ) : !hasGoogleWorkspaceAccess ? (
                  <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-center space-y-3">
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      Connect Google Workspace to launch 1-click Google Meet spaces.
                    </p>
                    <div className="flex justify-center">
                      <GoogleSignInButton onClick={() => connectGoogleWorkspace(false)} compact />
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <button
                      type="button"
                      onClick={handleQuickMeet}
                      className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl text-xs font-semibold accent-bg text-white"
                    >
                      <Video className="w-4 h-4" />
                      Create Instant Google Meet
                    </button>
                    {lastMeetUri && (
                      <div className="p-3 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-2 text-xs">
                        <p className="font-semibold text-emerald-800 dark:text-emerald-300">
                          Meet Space Ready
                        </p>
                        <div className="flex items-center justify-between gap-2">
                          <a
                            href={lastMeetUri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-emerald-700 dark:text-emerald-300 underline truncate"
                          >
                            {lastMeetUri}
                          </a>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard?.writeText(lastMeetUri);
                              onShowToast('Copied Google Meet link');
                            }}
                            className="p-1.5 rounded-lg border border-emerald-300 dark:border-emerald-700"
                            aria-label="Copy meet link"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {tab === 'chat' && (
              <div className="space-y-3">
                {isGuest ? (
                  <div className="p-4 rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-300">
                    Sign in to dispatch Google Chat webhook alerts from PathFinder Studio.
                  </div>
                ) : (
                  <form onSubmit={handleQuickChatSend} className="space-y-3">
                    {savedWebhooks.length > 0 && (
                      <select
                        value={selectedWebhookUrl}
                        onChange={(e) => setSelectedWebhookUrl(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                      >
                        <option value="">Choose saved webhook…</option>
                        {savedWebhooks.map((h) => (
                          <option key={h.id} value={h.url || ''}>
                            {h.title}
                          </option>
                        ))}
                      </select>
                    )}
                    <input
                      type="url"
                      value={selectedWebhookUrl}
                      onChange={(e) => setSelectedWebhookUrl(e.target.value)}
                      placeholder="https://chat.googleapis.com/v1/spaces/.../messages?key=...&token=..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                    <textarea
                      rows={4}
                      value={chatMessage}
                      onChange={(e) => setChatMessage(e.target.value)}
                      placeholder="Write Google Chat alert message..."
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
                    />
                    <button
                      type="submit"
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg text-xs font-semibold accent-bg text-white"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send Webhook Alert
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>

          {/* Drawer Footer */}
          <div className="shrink-0 sticky bottom-0 z-10 px-4 py-3 pb-safe border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => {
                onClose();
                onNavigateWorkspaceHub(
                  tab === 'tasks' || tab === 'notes' ? 'tasks-notes' : 'meet-chat'
                );
              }}
              className="font-semibold accent-text hover:underline"
            >
              Open Full Workspace Hub →
            </button>
            {capabilities.tier !== 'pro' &&
              capabilities.tier !== 'team' &&
              capabilities.tier !== 'enterprise' && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPricingModal();
                  }}
                  className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                >
                  <Crown className="w-3.5 h-3.5" />
                  Upgrade
                </button>
              )}
          </div>
        </aside>
      </div>

      <WorkspaceConfirmModal
        spec={pendingConfirm?.spec || null}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setPendingConfirm(null);
        }}
        onConfirm={runConfirmed}
      />
    </>
  );
}
