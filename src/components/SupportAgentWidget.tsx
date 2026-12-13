import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Crown,
  Download,
  Headphones,
  Loader2,
  MessageSquare,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import { SupportMessage } from '../types/platform';
import {
  escalateSupportTicket,
  fetchMySupportTickets,
  sendSupportChatMessage,
} from '../services/platformClient';
import { usePlatformConfig } from '../context/PlatformConfigContext';
import { useAuth } from '../context/AuthContext';
import { VIEW_META, WorkspaceView } from '../types';

interface SupportAgentWidgetProps {
  currentRoute: string;
  externalOpenPrompt?: { id: number; text?: string } | null;
  onNavigateView: (view: WorkspaceView) => void;
  onTriggerInstallGuide?: () => void;
}

const QUICK_PROMPTS = [
  'What is included in Free vs Pro?',
  'How do I install this app on my phone?',
  'How do I build a custom roadmap?',
  'I want to talk to the Admin',
];

export function SupportAgentWidget({
  currentRoute,
  externalOpenPrompt,
  onNavigateView,
  onTriggerInstallGuide,
}: SupportAgentWidgetProps) {
  const { config, ticketUpdateSeq, setPricingModalOpen, checkFeatureAccess } = usePlatformConfig();
  const { displayName, userEmail } = useAuth();

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<SupportMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [ticketId, setTicketId] = useState<string | undefined>(undefined);
  const [escalating, setEscalating] = useState(false);
  const [escalatedBanner, setEscalatedBanner] = useState(false);
  const [unreadAdminReply, setUnreadAdminReply] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const endRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef(false);

  const supportAccess = checkFeatureAccess('ai-support');
  const agentEnabled = Boolean(config?.supportAgent.enabled ?? true) && supportAccess.allowed;
  const agentName = config?.supportAgent.agentName || 'PathFinder AI Support';
  const welcomeMessage =
    config?.supportAgent.welcomeMessage ||
    'Hi! Ask me anything about PathFinder Studio features, Free vs. Pro plans, or installing on your device.';

  // Initialize greeting once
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

  // Open widget when triggered from Upgrade Gate or Pricing Modal
  useEffect(() => {
    if (externalOpenPrompt) {
      setOpen(true);
      setUnreadAdminReply(false);
      if (externalOpenPrompt.text) {
        setInput(externalOpenPrompt.text);
      }
    }
  }, [externalOpenPrompt]);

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
          if (incomingNew.some((m) => m.sender === 'admin') && !open) {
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
  }, [ticketUpdateSeq, ticketId, open]);

  useEffect(() => {
    if (open) {
      setUnreadAdminReply(false);
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, open]);

  if (!agentEnabled) return null;

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || sending) return;
    setError(null);
    setInput('');

    const userMsg: SupportMessage = {
      id: `local_u_${Date.now()}`,
      sender: 'user',
      senderName: displayName || 'You',
      text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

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
      const aiMsg: SupportMessage = {
        id: `local_a_${Date.now()}`,
        sender: 'ai',
        senderName: agentName,
        text: res.reply,
        timestamp: new Date().toISOString(),
        suggestedActions: res.suggestedActions,
      };
      setMessages((prev) => [...prev, aiMsg]);
      if (res.shouldEscalate) {
        setEscalatedBanner(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'AI Support could not respond right now.');
    } finally {
      setSending(false);
    }
  };

  const handleEscalate = async () => {
    if (escalating) return;
    setEscalating(true);
    setError(null);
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
      setMessages((prev) => [
        ...prev,
        {
          id: `esc_ok_${Date.now()}`,
          sender: 'ai',
          senderName: agentName,
          text: `Ticket #${res.ticket.id.slice(-6)} has been escalated to the Admin Portal. Any reply from the Admin will appear right here in real time!`,
          timestamp: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not escalate ticket.');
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
      const matchedView = (Object.keys(VIEW_META) as WorkspaceView[]).find(
        (v) => VIEW_META[v].path === actionItem.route
      );
      if (matchedView) {
        onNavigateView(matchedView);
        setOpen(false);
      }
    }
  };

  return (
    <>
      {/* Floating Support Launcher Button */}
      {!open && (
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setUnreadAdminReply(false);
          }}
          aria-label="Open AI Support Agent"
          className="fixed bottom-18 md:bottom-5 right-4 sm:right-5 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full shadow-lg bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white text-xs font-semibold transition-transform active:scale-95"
        >
          <span className="relative flex items-center justify-center">
            <Headphones className="w-4 h-4" />
            {unreadAdminReply && (
              <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 ring-2 ring-slate-900 animate-pulse" />
            )}
          </span>
          <span>AI Support</span>
        </button>
      )}

      {/* Expandable Real-Time Support Drawer */}
      {open && (
        <div
          className="fixed bottom-16 md:bottom-5 right-3 sm:right-5 z-50 w-[calc(100vw-1.5rem)] max-w-sm h-[520px] max-h-[78vh] bg-white dark:bg-[#111827] border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          role="dialog"
          aria-label="AI Support Agent"
        >
          {/* Drawer Header */}
          <div className="px-4 py-3 bg-slate-900 dark:bg-slate-950 text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-indigo-600 flex items-center justify-center shrink-0">
                <Bot className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold truncate">{agentName}</div>
                <div className="text-[10px] text-emerald-400 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  Live · Synced with Admin Portal
                </div>
              </div>
            </div>
            <div className="flex items-center gap-1">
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
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close AI Support"
                className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {escalatedBanner && (
            <div className="px-3.5 py-2 bg-emerald-50 dark:bg-emerald-950/50 border-b border-emerald-200 dark:border-emerald-900 text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Escalated to Admin Portal — live replies appear here automatically.</span>
            </div>
          )}

          {/* Chat Thread */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-slate-50/70 dark:bg-[#0B0F19]">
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

            {sending && (
              <div className="flex items-center gap-2 text-xs text-slate-500 px-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                <span>{agentName} is typing…</span>
              </div>
            )}

            {error && (
              <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-[11px] text-rose-700 dark:text-rose-200">
                {error}
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Quick Starter Chips */}
          {messages.length <= 2 && (
            <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex gap-1.5 overflow-x-auto">
              {QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => handleSend(q)}
                  disabled={sending}
                  className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200"
                >
                  <Sparkles className="w-3 h-3 text-indigo-500" />
                  <span>{q}</span>
                </button>
              ))}
            </div>
          )}

          {/* Message Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-2.5 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#111827] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about features, plans, or help..."
              className="flex-1 px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs focus:outline-none focus:border-indigo-500"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              aria-label="Send support message"
              className="p-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </>
  );
}
