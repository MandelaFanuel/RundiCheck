import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronDown, Loader2, MessageSquare, Send } from 'lucide-react';
import {
  getLeaveMessages,
  getWarningMessages,
  sendLeaveMessage,
  sendWarningMessage,
} from '../services/api';

export interface ConversationSeed {
  id: string;
  body: string;
  senderName: string;
  senderIsAdmin: boolean;
  createdAt: string;
}

interface ConversationMessage {
  id: number;
  warning?: number | null;
  leave_request?: number | null;
  sender: number;
  sender_name: string;
  sender_is_admin: boolean;
  body: string;
  created_at: string;
}

interface ConversationThreadProps {
  type: 'warning' | 'leave';
  threadId: number;
  employeeId?: number;
  currentUserId?: number;
  title?: string;
  seeds?: ConversationSeed[];
  defaultOpen?: boolean;
}

const formatTime = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
};

const ConversationThread: React.FC<ConversationThreadProps> = ({
  type,
  threadId,
  employeeId,
  currentUserId,
  title = 'Discussion',
  seeds = [],
  defaultOpen = false,
}) => {
  const [open, setOpen] = useState(defaultOpen);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadMessages = useCallback(async () => {
    if (!open || (type === 'warning' && !employeeId)) return;
    setLoading(true);
    setError(null);
    try {
      const data = type === 'warning'
        ? await getWarningMessages(String(employeeId), String(threadId))
        : await getLeaveMessages(String(threadId));
      setMessages(Array.isArray(data) ? data : []);
    } catch (requestError: any) {
      setMessages([]);
      setError(
        requestError.response?.status === 404
          ? 'Fil indisponible. Redémarrez le backend et appliquez les migrations si nécessaire.'
          : 'Impossible de charger le fil pour le moment.',
      );
    } finally {
      setLoading(false);
    }
  }, [employeeId, open, threadId, type]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  useEffect(() => {
    const handleRealtime = (event: Event) => {
      const detail = (event as CustomEvent).detail;
      const payload = detail.payload?.payload || detail.payload || {};
      if (detail?.event_type === 'chat_error') {
        setError(payload.error || "Impossible d'envoyer le message.");
        setSending(false);
        return;
      }
      if (detail?.event_type !== 'chat_message') return;
      if (payload.thread_type === type && Number(payload.thread_id) === threadId) {
        if (payload.message) {
          setMessages((current) => (
            current.some((message) => message.id === payload.message.id)
              ? current
              : [...current, payload.message]
          ));
        } else {
          loadMessages();
        }
        setOpen(true);
        setSending(false);
      }
    };

    window.addEventListener('rundicheck:realtime', handleRealtime);
    return () => window.removeEventListener('rundicheck:realtime', handleRealtime);
  }, [loadMessages, threadId, type]);

  useEffect(() => {
    if (open) {
      window.requestAnimationFrame(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }));
    }
  }, [messages, open]);

  const combinedMessages = useMemo(() => {
    const seeded = seeds.map((seed) => ({
      seed: true,
      id: seed.id,
      body: seed.body,
      senderName: seed.senderName,
      senderIsAdmin: seed.senderIsAdmin,
      createdAt: seed.createdAt,
      mine: false,
    }));
    const live = messages.map((message) => ({
      seed: false,
      id: String(message.id),
      body: message.body,
      senderName: message.sender_name,
      senderIsAdmin: message.sender_is_admin,
      createdAt: message.created_at,
      mine: currentUserId ? message.sender === currentUserId : false,
    }));
    return [...seeded, ...live];
  }, [currentUserId, messages, seeds]);

  const send = async () => {
    const body = draft.trim();
    if (!body || sending) return;
    setSending(true);
    setError(null);
    try {
      const realtimeSocket = (window as Window & { __rundicheckSocket?: WebSocket }).__rundicheckSocket;
      if (realtimeSocket?.readyState === WebSocket.OPEN && (type === 'leave' || employeeId)) {
        realtimeSocket.send(JSON.stringify({
          event_type: 'chat_message',
          thread_type: type,
          thread_id: threadId,
          employee_id: employeeId,
          body,
        }));
        setDraft('');
        setOpen(true);
        window.setTimeout(() => {
          setSending(false);
        }, 5000);
        return;
      }

      let sentMessage: ConversationMessage | null = null;
      if (type === 'warning' && employeeId) {
        sentMessage = await sendWarningMessage(String(employeeId), String(threadId), body);
      } else {
        sentMessage = await sendLeaveMessage(String(threadId), body);
      }
      setDraft('');
      setOpen(true);
      if (sentMessage) {
        setMessages((current) => current.some((message) => message.id === sentMessage?.id) ? current : [...current, sentMessage as ConversationMessage]);
      }
    } catch (requestError: any) {
      setError(requestError.response?.data?.body || requestError.response?.data?.error || "Impossible d'envoyer le message.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-900/40">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left transition-colors hover:bg-white dark:hover:bg-slate-900"
      >
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800">
          <MessageSquare className="h-4 w-4 text-indigo-500" />
          {title}
          <span className="rounded-full bg-white px-2 py-0.5 text-xs text-slate-500 dark:bg-slate-800">
            {combinedMessages.length}
          </span>
        </span>
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.18 }}>
          <ChevronDown className="h-4 w-4 text-slate-500" />
        </motion.span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <div className="max-h-80 space-y-2 overflow-y-auto border-t border-slate-200 px-3 py-3 dark:border-slate-700">
              {loading && combinedMessages.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-6 text-sm text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Chargement...
                </div>
              ) : combinedMessages.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-500">Aucun message pour le moment.</p>
              ) : combinedMessages.map((message) => {
                const fromAdmin = message.senderIsAdmin;
                return (
                  <motion.div
                    key={`${message.seed ? 'seed' : 'live'}-${message.id}`}
                    layout
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`flex ${message.mine ? 'justify-end' : 'justify-start'}`}
                  >
                    <div className={`max-w-[86%] rounded-2xl px-3 py-2 shadow-sm ${
                      message.mine
                        ? 'rounded-br-md bg-indigo-600 text-white'
                        : fromAdmin
                          ? 'rounded-bl-md bg-slate-900 text-white'
                          : 'rounded-bl-md bg-white text-slate-800 ring-1 ring-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700'
                    }`}>
                      <div className={`mb-1 flex items-center justify-between gap-3 text-[11px] ${
                        message.mine || fromAdmin ? 'text-white/75' : 'text-slate-500'
                      }`}>
                        <span>{message.senderName}</span>
                        <span>{formatTime(message.createdAt)}</span>
                      </div>
                      <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.body}</p>
                    </div>
                  </motion.div>
                );
              })}
              {error && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  {error}
                </div>
              )}
              <div ref={bottomRef} />
            </div>

            <div className="grid grid-cols-[1fr_auto] gap-2 border-t border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-950">
              <input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' && !event.shiftKey) {
                    event.preventDefault();
                    send();
                  }
                }}
                placeholder="Écrire un message..."
                className="min-w-0 rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none transition-shadow focus:ring-2 focus:ring-indigo-500"
              />
              <button
                type="button"
                onClick={send}
                disabled={sending || !draft.trim()}
                className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-600 text-white transition-transform hover:-translate-y-0.5 hover:bg-indigo-700 disabled:translate-y-0 disabled:opacity-50"
                aria-label="Envoyer"
              >
                {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export default ConversationThread;
