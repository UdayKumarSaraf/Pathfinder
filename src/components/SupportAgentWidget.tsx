import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Bot,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Crown,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Headphones,
  History,
  Loader2,
  MessageSquare,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { SupportMessage } from '../types/platform';
import {
  escalateSupportTicket,
  fetchMySupportTickets,
  GoogleAiModeSource,
  sendGoogleAiModeQuery,
  sendSupportChatMessage,
} from '../services/platformClient';
import { usePlatformConfig } from '../context/PlatformConfigContext';
import { useAuth } from '../context/AuthContext';
import { AssistantHistoryEntry, VIEW_META, WorkspaceView } from '../types';
import { downloadTextFile } from '../utils/workspaceHelpers';
import { ModalPortal } from './ModalPortal';

interface SupportAgentWidgetProps {
  currentRoute: string;
  externalOpenPrompt?: { id: number; text?: string } | null;
  onNavigateView: (view: WorkspaceView) => void;
  onTriggerInstallGuide?: () => void;
  workspaceContext?: {
    name?: string;
    targetRole?: string;
    skills?: string[];
  };
  assistantHistory?: AssistantHistoryEntry[];
  onAddHistoryEntry?: (entry: AssistantHistoryEntry) => void;
  onToggleKeepHistory?: (id: string) => void;
  onDeleteHistoryEntry?: (id: string) => void;
  onClearHistoryChannel?: (channel: 'ai-mode' | 'help', unkeptOnly: boolean) => void;
}

type AssistantTab = 'support' | 'ai-mode' | 'history';
type HistoryChannel = 'ai-mode' | 'help';
type AiSubMode = 'ai-mode' | 'gemini-free';

interface AiModeMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: string;
  sources?: GoogleAiModeSource[];
  searchQueries?: string[];
  googleAiModeUrl?: string;
  fallbackNote?: string;
  modelLabel?: string;
}

const SUPPORT_QUICK_PROMPTS = [
  'What is included in Free vs Pro?',
  'How do I install this app on my phone?',
  'How do I build a custom roadmap?',
  'I want to talk to the Admin',
];

const AI_MODE_QUICK_PROMPTS = [
  'Latest hiring trends & top skills for my target role',
  'Compare top system design interview patterns in 2026',
  'Explain RAG vs fine-tuning in simple bullet points',
  'Help me draft a concise recruiter outreach message',
];

function extractDomain(uri: string): string {
  try {
    return new URL(uri).hostname.replace(/^www\./, '');
  } catch {
    return 'web';
  }
}

function formatHistoryDate(iso: string): string {
  try {
    return new Date(iso).toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatEntryAsMarkdown(entry: AssistantHistoryEntry): string {
  const lines: string[] = [
    `# ${entry.channel === 'ai-mode' ? 'Google AI Mode' : 'AI Support Help'} Detailed Report`,
    '',
    `- **Title:** ${entry.title}`,
    `- **Channel:** ${entry.channel === 'ai-mode' ? 'AI Mode' : 'Help (AI Support)'}`,
    `- **Mode:** ${entry.modeLabel}`,
    `- **Timestamp:** ${new Date(entry.createdAt).toLocaleString()}`,
    `- **App Page:** ${entry.route}`,
    `- **Status:** ${entry.kept ? 'Kept / Saved' : 'Unpinned'}`,
  ];
  if (entry.ticketId) lines.push(`- **Ticket ID:** #${entry.ticketId.slice(-6)}`);
  if (entry.escalated) lines.push(`- **Escalated to Admin:** Yes`);
  lines.push('', '## Prompt / Question', '', entry.query, '', '## Detailed Response', '', entry.response);
  if (entry.searchQueries && entry.searchQueries.length > 0) {
    lines.push('', '## Web Search Queries', '', ...entry.searchQueries.map((q) => `- ${q}`));
  }
  if (entry.sources && entry.sources.length > 0) {
    lines.push('', '## Verified Web Sources', '', ...entry.sources.map((s) => `- [${s.title}](${s.uri})`));
  }
  if (entry.googleAiModeUrl) {
    lines.push('', `## Google AI Mode Link`, '', entry.googleAiModeUrl);
  }
  return lines.join('\n');
}

export function SupportAgentWidget({
  currentRoute,
  externalOpenPrompt,
  onNavigateView,
  onTriggerInstallGuide,
  workspaceContext,
  assistantHistory = [],
  onAddHistoryEntry,
  onToggleKeepHistory,
  onDeleteHistoryEntry,
  onClearHistoryChannel,
}: SupportAgentWidgetProps) {
  const { config, ticketUpdateSeq, setPricingModalOpen, checkFeatureAccess } = usePlatformConfig();
  const { displayName, userEmail } = useAuth();

  const supportAccess = checkFeatureAccess('ai-support');
  const supportEnabled = Boolean(config?.supportAgent.enabled ?? true) && supportAccess.allowed;
  const agentName = config?.supportAgent.agentName || 'PathFinder AI Support';
  const welcomeMessage =
    config?.supportAgent.welcomeMessage ||
    'Hi! Ask me anything about PathFinder Studio features, Free vs. Pro plans, or installing on your device.';

  const [open, setOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AssistantTab>(supportEnabled ? 'support' : 'ai-mode');

  // Support tab state
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [supportInput, setSupportInput] = useState('');
  const [supportSending, setSupportSending] = useState(false);
  const [ticketId, setTicketId] = useState<string | undefined>(undefined);
  const [escalating, setEscalating] = useState(false);
  const [escalatedBanner, setEscalatedBanner] = useState(false);
  const [unreadAdminReply, setUnreadAdminReply] = useState(false);
  const [supportError, setSupportError] = useState<string | null>(null);

  // Google AI Mode / Gemini Free tab state (always free & unlocked for both Free and Paid plans)
  const [aiSubMode, setAiSubMode] = useState<AiSubMode>('ai-mode');
  const [aiMessages, setAiMessages] = useState<AiModeMessage[]>([
    {
      id: 'ai_mode_welcome',
      role: 'assistant',
      text: 'Welcome to Google AI Mode (Gemini Free) — included free on both Free & Paid plans. Switch between live Google Search-grounded answers and fast Gemini Free chat anytime.',
      timestamp: new Date().toISOString(),
      modelLabel: 'Google AI Mode · Gemini Flash (Free)',
    },
  ]);
  const [aiInput, setAiInput] = useState('');
  const [aiSending, setAiSending] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  // Unified History & Detailed Reports state (AI Mode & Help kept separately in same section)
  const [historyChannel, setHistoryChannel] = useState<HistoryChannel>('ai-mode');
  const [historyFilter, setHistoryFilter] = useState<'all' | 'kept'>('all');
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);
  const [confirmClearChannel, setConfirmClearChannel] = useState<HistoryChannel | null>(null);

  const aiModeHistory = useMemo(
    () => assistantHistory.filter((item) => item.channel === 'ai-mode'),
    [assistantHistory]
  );
  const helpHistory = useMemo(
    () => assistantHistory.filter((item) => item.channel === 'help'),
    [assistantHistory]
  );
  const activeChannelHistory = useMemo(() => {
    const base = historyChannel === 'ai-mode' ? aiModeHistory : helpHistory;
    return historyFilter === 'kept' ? base.filter((item) => item.kept) : base;
  }, [historyChannel, historyFilter, aiModeHistory, helpHistory]);

  const supportEndRef = useRef<HTMLDivElement | null>(null);
  const aiEndRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef(false);

  // Initialize support greeting once
  useEffect(() => {
    if (!initializedRef.current && config) {
      initializedRef.current = true;
      setMessages([
        {
          id: 'welcome_msg',
          sender: 'ai',
          senderName: agentName,
          text: welcomeMessage,
          timestamp: new Date().toISOString(),
        },
      ]);
    }
  }, [config, agentName, welcomeMessage]);

  // If support is disabled by admin, ensure active tab falls back to always-free Google AI Mode
  useEffect(() => {
    if (!supportEnabled && activeTab === 'support') {
      setActiveTab('ai-mode');
    }
  }, [supportEnabled, activeTab]);

  // Open widget when triggered from Upgrade Gate or Pricing Modal (strictly once per prompt id)
  const lastHandledPromptIdRef = useRef<number>(0);
  useEffect(() => {
    if (!externalOpenPrompt || externalOpenPrompt.id <= lastHandledPromptIdRef.current) {
      return;
    }
    lastHandledPromptIdRef.current = externalOpenPrompt.id;
    setOpen(true);
    setActiveTab(supportEnabled ? 'support' : 'ai-mode');
    setUnreadAdminReply(false);
    if (externalOpenPrompt.text) {
      if (supportEnabled) {
        setSupportInput(externalOpenPrompt.text);
      } else {
        setAiInput(externalOpenPrompt.text);
      }
    }
  }, [externalOpenPrompt, supportEnabled]);

  // Sync live Admin replies whenever SSE emits ticket_updated
  useEffect(() => {
    if (ticketUpdateSeq === 0) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await fetchMySupportTickets();
        if (cancelled || !res.tickets.length) return;
        const active = ticketId
          ? res.tickets.find((t) => t.id === ticketId)
          : res.tickets[0];
        if (!active) return;
        setTicketId(active.id);
        setMessages((prev) => {
          const existingIds = new Set(prev.map((m) => m.id));
          const incomingNew = active.messages.filter((m) => !existingIds.has(m.id));
          if (incomingNew.length === 0) return prev;
          if (incomingNew.some((m) => m.sender === 'admin') && (!open || activeTab !== 'support')) {
            setUnreadAdminReply(true);
          }
          return [...prev, ...incomingNew];
        });
      } catch {
        // ignore offline
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [ticketUpdateSeq, ticketId, open, activeTab]);

  useEffect(() => {
    if (open && activeTab === 'support') {
      setUnreadAdminReply(false);
      supportEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open, activeTab]);

  useEffect(() => {
    if (open && activeTab === 'ai-mode') {
      aiEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [aiMessages, open, activeTab]);

  const handleSendSupport = async (overrideText?: string) => {
    const text = (overrideText ?? supportInput).trim();
    if (!text || supportSending) return;
    setSupportError(null);
    setSupportInput('');

    const userMsg: SupportMessage = {
      id: `local_u_${Date.now()}`,
      sender: 'user',
      senderName: displayName || 'You',
      text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setSupportSending(true);

    try {
      const historyPayload = messages
        .filter((m) => m.id !== 'welcome_msg')
        .slice(-8)
        .map((m) => ({ sender: m.sender, text: m.text }));

      const res = await sendSupportChatMessage({
        message: text,
        history: historyPayload,
        userEmail: userEmail || undefined,
        userName: displayName || 'Guest User',
        currentRoute,
        ticketId,
      });

      setTicketId(res.ticketId);
      const replyTimestamp = new Date().toISOString();
      const aiMsg: SupportMessage = {
        id: `local_a_${Date.now()}`,
        sender: 'ai',
        senderName: agentName,
        text: res.reply,
        timestamp: replyTimestamp,
        suggestedActions: res.suggestedActions,
      };
      setMessages((prev) => [...prev, aiMsg]);
      if (res.shouldEscalate) {
        setEscalatedBanner(true);
      }
      onAddHistoryEntry?.({
        id: `hist_help_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        channel: 'help',
        title: text.slice(0, 84),
        query: text,
        response: res.reply,
        modeLabel: agentName,
        route: currentRoute,
        ticketId: res.ticketId,
        escalated: Boolean(res.shouldEscalate),
        kept: false,
        createdAt: replyTimestamp,
      });
    } catch (err) {
      setSupportError(err instanceof Error ? err.message : 'AI Support could not respond right now.');
    } finally {
      setSupportSending(false);
    }
  };

  const handleSendAiMode = async (overrideText?: string) => {
    const query = (overrideText ?? aiInput).trim();
    if (!query || aiSending) return;
    setAiError(null);
    setAiInput('');

    const userMsg: AiModeMessage = {
      id: `aim_u_${Date.now()}`,
      role: 'user',
      text: query,
      timestamp: new Date().toISOString(),
    };
    setAiMessages((prev) => [...prev, userMsg]);
    setAiSending(true);

    try {
      const historyPayload = aiMessages
        .filter((m) => m.id !== 'ai_mode_welcome')
        .slice(-8)
        .map((m) => ({ role: m.role, text: m.text }));

      const res = await sendGoogleAiModeQuery({
        query,
        mode: aiSubMode,
        history: historyPayload,
        workspaceContext: {
          name: workspaceContext?.name,
          targetRole: workspaceContext?.targetRole,
          skills: workspaceContext?.skills,
          currentRoute,
        },
      });

      const replyTimestamp = new Date().toISOString();
      const effectiveModeLabel =
        res.modelLabel ||
        (aiSubMode === 'ai-mode'
          ? 'Google AI Mode · Gemini Flash (Free)'
          : 'Gemini Free (Flash Lite)');
      const assistantMsg: AiModeMessage = {
        id: `aim_a_${Date.now()}`,
        role: 'assistant',
        text: res.reply,
        timestamp: replyTimestamp,
        sources: res.sources,
        searchQueries: res.searchQueries,
        googleAiModeUrl: res.googleAiModeUrl,
        fallbackNote: res.fallbackNote,
        modelLabel: effectiveModeLabel,
      };
      setAiMessages((prev) => [...prev, assistantMsg]);
      onAddHistoryEntry?.({
        id: `hist_aim_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        channel: 'ai-mode',
        title: query.slice(0, 84),
        query,
        response: res.reply,
        modeLabel: effectiveModeLabel,
        route: currentRoute,
        sources: res.sources,
        searchQueries: res.searchQueries,
        googleAiModeUrl: res.googleAiModeUrl,
        kept: false,
        createdAt: replyTimestamp,
      });
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Google AI Mode could not respond right now.');
    } finally {
      setAiSending(false);
    }
  };

  const handleEscalate = async () => {
    if (escalating) return;
    setEscalating(true);
    setSupportError(null);
    try {
      const lastUser = [...messages].reverse().find((m) => m.sender === 'user');
      const res = await escalateSupportTicket({
        subject: lastUser?.text.slice(0, 80) || 'User requested Admin support',
        summary:
          lastUser?.text ||
          'User clicked Escalate to Admin from the live AI Support Agent drawer.',
        userEmail: userEmail || undefined,
        userName: displayName || 'Guest User',
        currentRoute,
        ticketId,
      });
      setTicketId(res.ticket.id);
      setEscalatedBanner(true);
      const escText = `Ticket #${res.ticket.id.slice(-6)} has been escalated to the Admin Portal. Any reply from the Admin will appear right here in real time!`;
      const escTimestamp = new Date().toISOString();
      setMessages((prev) => [
        ...prev,
        {
          id: `esc_ok_${Date.now()}`,
          sender: 'ai',
          senderName: agentName,
          text: escText,
          timestamp: escTimestamp,
        },
      ]);
      onAddHistoryEntry?.({
        id: `hist_help_esc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        channel: 'help',
        title: `Admin Escalation: ${(lastUser?.text || 'Support Request').slice(0, 65)}`,
        query: lastUser?.text || 'Escalated conversation to Admin Portal.',
        response: escText,
        modeLabel: 'AI Support · Escalated to Admin',
        route: currentRoute,
        ticketId: res.ticket.id,
        escalated: true,
        kept: true,
        createdAt: escTimestamp,
      });
    } catch (err) {
      setSupportError(err instanceof Error ? err.message : 'Could not escalate ticket.');
    } finally {
      setEscalating(false);
    }
  };

  const handleSuggestedAction = (actionItem: {
    label: string;
    route?: string;
    action?: 'pricing' | 'install' | 'escalate';
  }) => {
    if (actionItem.action === 'pricing') {
      setPricingModalOpen(true);
      return;
    }
    if (actionItem.action === 'install') {
      onTriggerInstallGuide?.();
      return;
    }
    if (actionItem.action === 'escalate') {
      handleEscalate();
      return;
    }
    if (actionItem.route) {
      const normalized = actionItem.route.replace(/\/+$/, '') || '/';
      const routeAliases: Record<string, WorkspaceView> = {
        '/interview': 'interview',
        '/career-profile': 'profile',
        '/workspace-sync': 'google-workspace',
      };
      const matchedView =
        routeAliases[normalized] ||
        (Object.keys(VIEW_META) as WorkspaceView[]).find((v) => VIEW_META[v].path === normalized);
      if (matchedView) {
        onNavigateView(matchedView);
        setOpen(false);
      }
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(id);
      window.setTimeout(() => {
        setCopiedMsgId((curr) => (curr === id ? null : curr));
      }, 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleClearAiChat = () => {
    setAiError(null);
    setAiMessages([
      {
        id: 'ai_mode_welcome',
        role: 'assistant',
        text: 'Started a fresh session. Ask anything using Google AI Mode (live web search) or Gemini Free fast chat.',
        timestamp: new Date().toISOString(),
        modelLabel:
          aiSubMode === 'ai-mode'
            ? 'Google AI Mode · Gemini Flash (Free)'
            : 'Gemini Free (Flash Lite)',
      },
    ]);
  };

  return (
    <>
      {/* Dual Floating Launcher Dock: Google AI Mode + AI Support (portaled cleanly without scroll lock) */}
      {!open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="landscape-compact-fab fixed bottom-[calc(4.15rem+env(safe-area-inset-bottom,0px))] md:bottom-4 right-3 sm:right-4 z-40 flex flex-wrap items-center justify-end gap-1.5 max-w-[calc(100vw-1.5rem)]">
            <button
              type="button"
              onClick={() => {
                setActiveTab('ai-mode');
                setOpen(true);
              }}
              aria-label="Open Google AI Mode (Gemini Free)"
              className="min-h-[38px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full shadow-md bg-white/95 dark:bg-[#111827]/95 backdrop-blur-sm border border-indigo-200 dark:border-indigo-700/80 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-xs font-semibold transition-transform active:scale-95 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
              <span className="hidden xl:inline">Google AI Mode</span>
              <span className="xl:hidden">AI Mode</span>
            </button>

            {supportEnabled && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('support');
                  setOpen(true);
                  setUnreadAdminReply(false);
                }}
                aria-label="Open AI Support Agent"
                className="min-h-[38px] sm:min-h-[40px] inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-full shadow-md bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white text-xs font-semibold transition-transform active:scale-95 whitespace-nowrap"
              >
                <span className="relative flex items-center justify-center">
                  <Headphones className="w-3.5 h-3.5" />
                  {unreadAdminReply && (
                    <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400 ring-2 ring-slate-900 animate-pulse" />
                  )}
                </span>
                <span className="hidden xl:inline">AI Support</span>
                <span className="xl:hidden">Help</span>
              </button>
            )}
          </div>,
          document.body
        )}

      {/* Expandable Unified Sheet/Drawer: Mobile Native Bottom Sheet + Desktop Popover */}
      {open && (
        <ModalPortal onEscape={() => setOpen(false)}>
          <div
            className="fixed inset-0 z-[90] bg-slate-950/50 backdrop-blur-xs md:hidden"
            onClick={() => setOpen(false)}
          />
          <div
            className="fixed inset-x-0 bottom-0 md:inset-auto md:bottom-4 md:right-5 z-[95] w-full md:w-[420px] max-w-[100vw] max-h-[88dvh] h-[88dvh] md:h-[min(560px,88dvh)] bg-white dark:bg-[#111827] border-t md:border border-slate-200 dark:border-slate-800 rounded-t-3xl md:rounded-2xl shadow-2xl flex flex-col overflow-hidden pb-safe pl-safe pr-safe animate-sheet-up md:animate-none"
            role="dialog"
            aria-label="AI Support and Google AI Mode"
          >
            {/* Drawer Top Bar + Mode Switcher */}
            <div className="shrink-0 sticky top-0 z-10 px-4 pt-2.5 md:pt-3 pb-2.5 bg-slate-900 dark:bg-slate-950 text-white space-y-2.5">
              <div className="md:hidden w-10 h-1.5 rounded-full bg-slate-700 mx-auto mb-1" />
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                    activeTab === 'ai-mode'
                      ? 'bg-gradient-to-br from-blue-500 via-indigo-500 to-emerald-500'
                      : activeTab === 'history'
                        ? 'bg-slate-700'
                        : 'bg-indigo-600'
                  }`}
                >
                  {activeTab === 'ai-mode' ? (
                    <Sparkles className="w-4 h-4 text-white" />
                  ) : activeTab === 'history' ? (
                    <History className="w-4 h-4 text-white" />
                  ) : (
                    <Bot className="w-4 h-4 text-white" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">
                    {activeTab === 'ai-mode'
                      ? 'Google AI Mode · Gemini Free'
                      : activeTab === 'history'
                        ? 'AI Mode & Help History Reports'
                        : agentName}
                  </div>
                  <div className="text-[10px] text-emerald-400 flex items-center gap-1 truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                    {activeTab === 'ai-mode'
                      ? 'Included Free · Auto-saves detailed reports'
                      : activeTab === 'history'
                        ? `${aiModeHistory.length} AI Mode · ${helpHistory.length} Help reports · Keep or remove`
                        : 'Live · Synced with Admin Portal'}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1">
                {activeTab === 'support' && (
                  <button
                    type="button"
                    onClick={handleEscalate}
                    disabled={escalating}
                    title="Escalate conversation to Human Admin"
                    className="px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-[10px] font-medium text-slate-200 inline-flex items-center gap-1"
                  >
                    {escalating ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <ShieldAlert className="w-3 h-3 text-amber-400" />
                    )}
                    <span>Admin</span>
                  </button>
                )}
                {activeTab === 'ai-mode' && (
                  <button
                    type="button"
                    onClick={handleClearAiChat}
                    title="Start fresh chat (saved history reports stay intact)"
                    className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close assistant drawer"
                  className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Clean 3-Tab Bar: AI Support (Help) | Google AI Mode | History Reports */}
            <div className={`grid ${supportEnabled ? 'grid-cols-3' : 'grid-cols-2'} gap-1 p-0.5 rounded-lg bg-slate-800/90 border border-slate-700/70`}>
              {supportEnabled && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('support');
                    setUnreadAdminReply(false);
                  }}
                  className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                    activeTab === 'support'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Headphones className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Help</span>
                  {unreadAdminReply && activeTab !== 'support' && (
                    <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  )}
                </button>
              )}
              <button
                type="button"
                onClick={() => setActiveTab('ai-mode')}
                className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                  activeTab === 'ai-mode'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-500 shrink-0" />
                <span className="truncate">AI Mode</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTab('history');
                  setConfirmClearChannel(null);
                }}
                className={`inline-flex items-center justify-center gap-1 px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                  activeTab === 'history'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <History className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">History</span>
                {assistantHistory.length > 0 && (
                  <span
                    className={`text-[10px] font-mono-num px-1.5 py-0.2 rounded-full ${
                      activeTab === 'history'
                        ? 'bg-indigo-100 text-indigo-700'
                        : 'bg-slate-700 text-slate-200'
                    }`}
                  >
                    {assistantHistory.length}
                  </span>
                )}
              </button>
            </div>
          </div>

          {/* ================================================================ */}
          {/* TAB 1: AI SUPPORT AGENT                                          */}
          {/* ================================================================ */}
          {activeTab === 'support' && supportEnabled && (
            <>
              {escalatedBanner && (
                <div className="px-3.5 py-2 bg-emerald-50 dark:bg-emerald-950/50 border-b border-emerald-200 dark:border-emerald-900 text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Escalated to Admin Portal — live replies appear here automatically.</span>
                </div>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-3 bg-slate-50/70 dark:bg-[#0B0F19]">
                {messages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.sender === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <span className="text-[10px] text-slate-400 mb-1 px-1">
                      {msg.sender === 'admin' ? `${msg.senderName} · Admin` : msg.senderName}
                    </span>
                    <div
                      className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                        msg.sender === 'user'
                          ? 'bg-indigo-600 text-white rounded-br-sm'
                          : msg.sender === 'admin'
                            ? 'bg-emerald-600 text-white rounded-bl-sm shadow-xs'
                            : 'bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-bl-sm'
                      }`}
                    >
                      {msg.text}
                    </div>

                    {msg.suggestedActions && msg.suggestedActions.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1.5 max-w-[92%]">
                        {msg.suggestedActions.map((act, idx) => (
                          <button
                            key={`${msg.id}_act_${idx}`}
                            type="button"
                            onClick={() => handleSuggestedAction(act)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-indigo-950/60"
                          >
                            {act.action === 'pricing' ? (
                              <Crown className="w-3 h-3" />
                            ) : act.action === 'install' ? (
                              <Download className="w-3 h-3" />
                            ) : act.action === 'escalate' ? (
                              <MessageSquare className="w-3 h-3" />
                            ) : (
                              <ArrowRight className="w-3 h-3" />
                            )}
                            <span>{act.label}</span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {supportSending && (
                  <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                    <span>{agentName} is typing…</span>
                  </div>
                )}

                {supportError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-700 dark:text-rose-200">
                    {supportError}
                  </div>
                )}
                <div ref={supportEndRef} />
              </div>

              {messages.length <= 2 && (
                <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex gap-1.5 overflow-x-auto">
                  {SUPPORT_QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSendSupport(q)}
                      disabled={supportSending}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                    >
                      <Sparkles className="w-3 h-3 text-indigo-500" />
                      <span>{q}</span>
                    </button>
                  ))}
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendSupport();
                }}
                className="shrink-0 sticky bottom-0 z-10 p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center gap-2"
              >
                <input
                  type="text"
                  value={supportInput}
                  onChange={(e) => setSupportInput(e.target.value)}
                  placeholder="Ask about features, plans, or help..."
                  className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm sm:text-xs focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={supportSending || !supportInput.trim()}
                  aria-label="Send support message"
                  className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}

          {/* ================================================================ */}
          {/* TAB 2: GOOGLE AI MODE (GEMINI FREE + LIVE SEARCH GROUNDING)      */}
          {/* ================================================================ */}
          {activeTab === 'ai-mode' && (
            <>
              {/* Free Engine Sub-Mode Toggle */}
              <div className="px-3 py-2 bg-slate-100/80 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="inline-flex p-0.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setAiSubMode('ai-mode')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      aiSubMode === 'ai-mode'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Search className="w-3 h-3" />
                    <span>AI Mode (Web Search)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAiSubMode('gemini-free')}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                      aiSubMode === 'gemini-free'
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Zap className="w-3 h-3" />
                    <span>Gemini Free (Fast)</span>
                  </button>
                </div>
                <span className="text-[10px] font-medium text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                  Free Tier
                </span>
              </div>

              {/* Grounded Chat Thread */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3.5 space-y-3.5 bg-slate-50/70 dark:bg-[#0B0F19]">
                {aiMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === 'user' ? 'items-end' : 'items-start'
                    }`}
                  >
                    <div className="flex items-center gap-2 mb-1 px-1">
                      <span className="text-[10px] text-slate-400">
                        {msg.role === 'user'
                          ? displayName || 'You'
                          : msg.modelLabel || 'Google AI Mode'}
                      </span>
                      {msg.role === 'assistant' && msg.id !== 'ai_mode_welcome' && (
                        <button
                          type="button"
                          onClick={() => handleCopyText(msg.id, msg.text)}
                          className="text-[10px] text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 inline-flex items-center gap-0.5"
                          title="Copy response"
                        >
                          {copiedMsgId === msg.id ? (
                            <>
                              <Check className="w-3 h-3 text-emerald-500" />
                              <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                            </>
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                        </button>
                      )}
                    </div>

                    <div
                      className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                        msg.role === 'user'
                          ? 'bg-indigo-600 text-white rounded-br-sm'
                          : 'bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 rounded-bl-sm'
                      }`}
                    >
                      {msg.text}
                    </div>

                    {/* Live Google Search Grounded Sources */}
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2 w-full max-w-[94%] space-y-1.5">
                        <div className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 px-1">
                          <Globe className="w-3 h-3 text-indigo-500" />
                          <span>Verified Web Sources</span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {msg.sources.map((src, idx) => (
                            <a
                              key={`${msg.id}_src_${idx}`}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 text-[11px] text-slate-700 dark:text-slate-200 max-w-full transition-colors"
                            >
                              <span className="truncate max-w-[180px] font-medium">
                                {src.title}
                              </span>
                              <span className="text-[10px] text-slate-400 shrink-0">
                                {extractDomain(src.uri)}
                              </span>
                              <ExternalLink className="w-3 h-3 text-indigo-500 shrink-0" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Search queries used by Google AI Mode */}
                    {msg.searchQueries && msg.searchQueries.length > 0 && (
                      <div className="mt-1.5 flex flex-wrap gap-1 px-1">
                        {msg.searchQueries.map((q, idx) => (
                          <span
                            key={`${msg.id}_sq_${idx}`}
                            className="inline-flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 px-2 py-0.5 rounded"
                          >
                            <Search className="w-2.5 h-2.5" />
                            {q}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Optional fallback transparency note + direct Google AI Mode link */}
                    {msg.fallbackNote && (
                      <p className="mt-1.5 px-1 text-[10px] text-slate-500 dark:text-slate-400 leading-snug max-w-[92%]">
                        {msg.fallbackNote}
                      </p>
                    )}

                    {msg.role === 'assistant' && msg.googleAiModeUrl && (
                      <div className="mt-1.5 px-1">
                        <a
                          href={msg.googleAiModeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-[11px] font-medium text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-950 transition-colors"
                        >
                          <Search className="w-3 h-3" />
                          <span>Open in Google AI Mode</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>
                    )}
                  </div>
                ))}

                {aiSending && (
                  <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                    <span>
                      {aiSubMode === 'ai-mode'
                        ? 'Searching live web with Google AI Mode…'
                        : 'Thinking with Gemini Free…'}
                    </span>
                  </div>
                )}

                {aiError && (
                  <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-700 dark:text-rose-200">
                    {aiError}
                  </div>
                )}
                <div ref={aiEndRef} />
              </div>

              {/* Starter Prompts */}
              {aiMessages.length <= 1 && (
                <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex gap-1.5 overflow-x-auto">
                  {AI_MODE_QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSendAiMode(q)}
                      disabled={aiSending}
                      className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                    >
                      <Search className="w-3 h-3 text-indigo-500" />
                      <span>{q}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* Search / Prompt Input */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSendAiMode();
                }}
                className="shrink-0 sticky bottom-0 z-10 p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center gap-2"
              >
                <input
                  type="text"
                  value={aiInput}
                  onChange={(e) => setAiInput(e.target.value)}
                  placeholder={
                    aiSubMode === 'ai-mode'
                      ? 'Ask Google AI Mode anything (live web search)...'
                      : 'Ask Gemini Free anything...'
                  }
                  className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm sm:text-xs focus:outline-none focus:border-indigo-500"
                />
                <button
                  type="submit"
                  disabled={aiSending || !aiInput.trim()}
                  aria-label="Send Google AI Mode prompt"
                  className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </>
          )}
          {/* ================================================================ */}
          {/* TAB 3: UNIFIED HISTORY & IN-DETAIL REPORTS (SEPARATE AI MODE & HELP) */}
          {/* ================================================================ */}
          {activeTab === 'history' && (
            <>
              {/* Separate Channel Switcher inside Same Section */}
              <div className="px-3 py-2.5 bg-slate-100/90 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800 space-y-2">
                <div className="grid grid-cols-2 gap-1 p-0.5 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryChannel('ai-mode');
                      setConfirmClearChannel(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                      historyChannel === 'ai-mode'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>AI Mode ({aiModeHistory.length})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHistoryChannel('help');
                      setConfirmClearChannel(null);
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-[11px] font-semibold transition-colors ${
                      historyChannel === 'help'
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    <Headphones className="w-3 h-3" />
                    <span>Help ({helpHistory.length})</span>
                  </button>
                </div>

                {/* Filter + Full User Control Actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setHistoryFilter('all')}
                      className={`px-2 py-0.5 rounded-md font-medium ${
                        historyFilter === 'all'
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setHistoryFilter('kept')}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-medium ${
                        historyFilter === 'kept'
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                      }`}
                    >
                      <BookmarkCheck className="w-3 h-3" />
                      Kept (
                      {(historyChannel === 'ai-mode' ? aiModeHistory : helpHistory).filter(
                        (i) => i.kept
                      ).length}
                      )
                    </button>
                  </div>

                  {(historyChannel === 'ai-mode' ? aiModeHistory : helpHistory).length > 0 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          const list = historyChannel === 'ai-mode' ? aiModeHistory : helpHistory;
                          const md = list.map(formatEntryAsMarkdown).join('\n\n---\n\n');
                          downloadTextFile(
                            `${historyChannel}-history-reports.md`,
                            md,
                            'text/markdown;charset=utf-8'
                          );
                        }}
                        title="Export all reports in this channel as Markdown"
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Download className="w-3 h-3" />
                        <span>Export</span>
                      </button>

                      {(historyChannel === 'ai-mode' ? aiModeHistory : helpHistory).some(
                        (i) => !i.kept
                      ) && (
                        <button
                          type="button"
                          onClick={() => onClearHistoryChannel?.(historyChannel, true)}
                          title="Remove only reports not marked as Kept"
                          className="px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:text-rose-600 dark:hover:text-rose-400"
                        >
                          Remove Unkept
                        </button>
                      )}

                      {confirmClearChannel === historyChannel ? (
                        <div className="inline-flex items-center gap-1 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 px-1.5 py-0.5 rounded-md">
                          <button
                            type="button"
                            onClick={() => {
                              onClearHistoryChannel?.(historyChannel, false);
                              setConfirmClearChannel(null);
                              setExpandedReportId(null);
                            }}
                            className="text-rose-700 dark:text-rose-300 font-semibold hover:underline"
                          >
                            Confirm Clear
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmClearChannel(null)}
                            className="text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                          >
                            ×
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmClearChannel(historyChannel)}
                          className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-md text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Clear</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Reports List */}
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-3 space-y-2.5 bg-slate-50/70 dark:bg-[#0B0F19]">
                {activeChannelHistory.length === 0 ? (
                  <div className="bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-center space-y-2.5">
                    <FileText className="w-7 h-7 text-slate-400 mx-auto" />
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {historyFilter === 'kept'
                        ? `No kept ${historyChannel === 'ai-mode' ? 'AI Mode' : 'Help'} reports yet.`
                        : `No ${historyChannel === 'ai-mode' ? 'AI Mode' : 'Help'} history reports yet.`}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      Every query you run in{' '}
                      <strong>{historyChannel === 'ai-mode' ? 'AI Mode' : 'Help'}</strong>{' '}
                      automatically generates a detailed report here. You can keep important reports or remove any entry anytime.
                    </p>
                    <button
                      type="button"
                      onClick={() =>
                        setActiveTab(historyChannel === 'ai-mode' ? 'ai-mode' : 'support')
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-[11px] font-semibold"
                    >
                      {historyChannel === 'ai-mode' ? (
                        <>
                          <Sparkles className="w-3 h-3" />
                          <span>Open AI Mode</span>
                        </>
                      ) : (
                        <>
                          <Headphones className="w-3 h-3" />
                          <span>Open Help Support</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  activeChannelHistory.map((entry) => {
                    const expanded = expandedReportId === entry.id;
                    return (
                      <div
                        key={entry.id}
                        className={`bg-white dark:bg-[#111827] border rounded-xl p-3 space-y-2 transition-colors ${
                          entry.kept
                            ? 'border-emerald-300 dark:border-emerald-800/80'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                              <span>{formatHistoryDate(entry.createdAt)}</span>
                              <span>·</span>
                              <span className="truncate max-w-[150px]">{entry.modeLabel}</span>
                              {entry.kept && (
                                <span className="px-1.5 py-0.2 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-semibold">
                                  Kept
                                </span>
                              )}
                              {entry.escalated && (
                                <span className="px-1.5 py-0.2 rounded bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 font-semibold">
                                  Escalated
                                </span>
                              )}
                            </div>
                            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5 line-clamp-2">
                              {entry.title}
                            </h4>
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setExpandedReportId(expanded ? null : entry.id)
                            }
                            aria-label={expanded ? 'Collapse report details' : 'Expand full report'}
                            className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
                          >
                            {expanded ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                        </div>

                        {!expanded && (
                          <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2 leading-relaxed">
                            {entry.response}
                          </p>
                        )}

                        {/* Expanded Full In-Detail Report */}
                        {expanded && (
                          <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                            <div className="flex flex-wrap gap-2 text-[10px] text-slate-500 dark:text-slate-400">
                              <span>Page: {entry.route}</span>
                              {entry.ticketId && <span>· Ticket #{entry.ticketId.slice(-6)}</span>}
                              {entry.sources && entry.sources.length > 0 && (
                                <span>· {entry.sources.length} web sources</span>
                              )}
                            </div>

                            <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                                Your Prompt
                              </div>
                              <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                                {entry.query}
                              </p>
                            </div>

                            <div className="p-2.5 rounded-lg bg-indigo-50/40 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/50">
                              <div className="text-[10px] font-semibold uppercase tracking-wider text-indigo-500 dark:text-indigo-400 mb-1">
                                Detailed Report Response
                              </div>
                              <p className="text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                                {entry.response}
                              </p>
                            </div>

                            {entry.searchQueries && entry.searchQueries.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {entry.searchQueries.map((sq, idx) => (
                                  <span
                                    key={`${entry.id}_sq_${idx}`}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-[10px] text-slate-600 dark:text-slate-400"
                                  >
                                    <Search className="w-2.5 h-2.5" />
                                    {sq}
                                  </span>
                                ))}
                              </div>
                            )}

                            {entry.sources && entry.sources.length > 0 && (
                              <div className="space-y-1">
                                <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                  Verified Sources
                                </div>
                                <div className="flex flex-wrap gap-1">
                                  {entry.sources.map((src, idx) => (
                                    <a
                                      key={`${entry.id}_src_${idx}`}
                                      href={src.uri}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[10px] text-indigo-600 dark:text-indigo-400 hover:underline max-w-full"
                                    >
                                      <span className="truncate max-w-[160px]">{src.title}</span>
                                      <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                                    </a>
                                  ))}
                                </div>
                              </div>
                            )}

                            {entry.googleAiModeUrl && (
                              <a
                                href={entry.googleAiModeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                              >
                                <Search className="w-3 h-3" />
                                <span>Re-open in Google AI Mode</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                        )}

                        {/* Full User Control Bar: Expand | Keep / Kept | Copy | Download | Remove */}
                        <div className="flex flex-wrap items-center justify-between gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px]">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedReportId(expanded ? null : entry.id)
                            }
                            className="font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            {expanded ? 'Hide Details' : 'View Full Report'}
                          </button>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => onToggleKeepHistory?.(entry.id)}
                              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border font-medium transition-colors ${
                                entry.kept
                                  ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                              }`}
                            >
                              {entry.kept ? (
                                <>
                                  <BookmarkCheck className="w-3 h-3" />
                                  <span>Kept</span>
                                </>
                              ) : (
                                <>
                                  <Bookmark className="w-3 h-3" />
                                  <span>Keep</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleCopyText(entry.id, formatEntryAsMarkdown(entry))
                              }
                              title="Copy detailed report"
                              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                            >
                              {copiedMsgId === entry.id ? (
                                <Check className="w-3 h-3 text-emerald-500" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                downloadTextFile(
                                  `${entry.channel}-report-${entry.id.slice(-6)}.md`,
                                  formatEntryAsMarkdown(entry),
                                  'text/markdown;charset=utf-8'
                                )
                              }
                              title="Download report (.md)"
                              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100"
                            >
                              <Download className="w-3 h-3" />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                onDeleteHistoryEntry?.(entry.id);
                                if (expandedReportId === entry.id) {
                                  setExpandedReportId(null);
                                }
                              }}
                              title="Remove report from history"
                              className="inline-flex items-center gap-0.5 px-2 py-1 rounded-md border border-rose-200 dark:border-rose-900/60 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Remove</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
          </div>
        </ModalPortal>
      )}
    </>
  );
}
