'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  ChevronDown,
  History,
  Loader2,
  MessageSquarePlus,
  Send,
  Square,
  X,
} from 'lucide-react';
import { Logo } from '@/components/site-header';
import { useAuth } from '@/lib/auth-context';
import { basePath } from '@/lib/api-url';
import { streamChatReply } from '@/lib/chat-exam-client';
import { describePageContext, formatAssistantMessageHtml } from '@/lib/chat-markdown';
import { cn } from '@/lib/utils';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  failed?: boolean;
  status?: 'running' | 'completed' | 'failed' | 'cancelled' | 'interrupted';
};

type ConversationSession = {
  id: string;
  title?: string;
  preview?: string;
  updatedAt?: string;
  current?: boolean;
};

const GLOBAL_DOC_ID = '__global__';
const STORAGE_OPEN_KEY = 'sdt.globalAi.open';
const STORAGE_CONV_KEY = 'sdt.globalAi.convId';

export function GlobalAiDrawer() {
  const pathname = usePathname() || '/';
  const { user, openDialog } = useAuth();
  const pageCtx = useMemo(() => describePageContext(pathname), [pathname]);

  const [open, setOpen] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [conversationId, setConversationId] = useState('');
  const [sessions, setSessions] = useState<ConversationSession[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const conversationIdRef = useRef('');
  conversationIdRef.current = conversationId;
  const prevUserIdRef = useRef<string | null>(null);

  // Restore open state across page navigations
  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(STORAGE_OPEN_KEY) === '1') {
        setOpen(true);
      }
      const savedConv = window.sessionStorage.getItem(STORAGE_CONV_KEY);
      if (savedConv) setConversationId(savedConv);
    } catch {
      /* ignore */
    }
  }, []);

  const setOpenPersist = (next: boolean) => {
    setOpen(next);
    try {
      window.sessionStorage.setItem(STORAGE_OPEN_KEY, next ? '1' : '0');
    } catch {
      /* ignore */
    }
  };

  const loadConversation = useCallback(
    async (selectedId?: string, fresh = false): Promise<string | null> => {
      if (!user) return null;
      setLoading(true);
      try {
        const res = fresh
          ? await fetch(basePath('/api/conversations'), {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify({ docId: GLOBAL_DOC_ID }),
            })
          : await fetch(
              basePath(
                `/api/conversations?docId=${encodeURIComponent(GLOBAL_DOC_ID)}${
                  selectedId ? `&conversationId=${encodeURIComponent(selectedId)}` : ''
                }`,
              ),
              { cache: 'no-store' },
            );
        if (!res.ok) return null;
        const data = (await res.json()) as {
          conversation?: { id: string; messages: ChatMessage[] };
          conversations?: ConversationSession[];
        };
        let resolvedId: string | null = null;
        if (data.conversation?.id) {
          resolvedId = data.conversation.id;
          conversationIdRef.current = resolvedId;
          setConversationId(resolvedId);
          setMessages(Array.isArray(data.conversation.messages) ? data.conversation.messages : []);
          try {
            window.sessionStorage.setItem(STORAGE_CONV_KEY, resolvedId);
          } catch {
            /* ignore */
          }
        }
        if (Array.isArray(data.conversations)) {
          setSessions(data.conversations);
        }
        return resolvedId;
      } catch {
        return null;
      } finally {
        setLoading(false);
      }
    },
    [user],
  );

  // Clear drawer state when the user logs out or switches account
  useEffect(() => {
    const nextId = user?.id ?? null;
    if (prevUserIdRef.current && prevUserIdRef.current !== nextId) {
      abortRef.current?.abort();
      setOpen(false);
      setShowHistory(false);
      setConversationId('');
      conversationIdRef.current = '';
      setMessages([]);
      setSessions([]);
      try {
        window.sessionStorage.removeItem(STORAGE_OPEN_KEY);
        window.sessionStorage.removeItem(STORAGE_CONV_KEY);
      } catch {
        /* ignore */
      }
    }
    prevUserIdRef.current = nextId;
  }, [user?.id]);

  useEffect(() => {
    if (open && user && !pageCtx.isEditor) {
      void loadConversation(conversationIdRef.current || undefined);
    }
  }, [open, user, pageCtx.isEditor, loadConversation]);

  useEffect(() => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, open]);

  const sendMessage = async (rawPrompt?: string) => {
    const prompt = (rawPrompt ?? input).trim();
    if (!prompt || busy) return;
    if (!user) {
      openDialog('Đăng nhập để trò chuyện cùng Trợ lý AI');
      return;
    }

    let activeConvId = conversationIdRef.current;
    if (!activeConvId) {
      setBusy(true);
      activeConvId = (await loadConversation()) ?? (await loadConversation(undefined, true)) ?? '';
      if (!activeConvId) {
        setBusy(false);
        return;
      }
    }

    const userMsgId = `u_${Date.now()}`;
    const botMsgId = `b_${Date.now()}`;
    setInput('');
    setBusy(true);
    setShowHistory(false);
    setMessages((prev) => [
      ...prev,
      { id: userMsgId, role: 'user', text: prompt },
      { id: botMsgId, role: 'assistant', text: '', status: 'running' },
    ]);

    try {
      const turnRes = await fetch(basePath(`/api/conversations/${activeConvId}/turns`), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ turnId: botMsgId, prompt }),
      });
      if (!turnRes.ok) {
        const errBody = (await turnRes.json().catch(() => null)) as { error?: string } | null;
        throw new Error(errBody?.error || 'Không lưu được lượt hội thoại.');
      }

      const controller = new AbortController();
      abortRef.current = controller;

      const replyResult = await streamChatReply(
        {
          conversationId: activeConvId,
          turnId: botMsgId,
          mode: 'chat',
          prompt,
          pagePath: pathname,
          reasoning: 'fast',
        } as never,
        {
          onDelta: (chunk) => {
            setMessages((prev) =>
              prev.map((m) => (m.id === botMsgId ? { ...m, text: m.text + chunk } : m)),
            );
          },
        },
        controller.signal,
      );

      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? { ...m, text: m.text || replyResult.reply, status: 'completed' }
            : m,
        ),
      );
      void loadConversation(activeConvId);
    } catch (err) {
      const aborted = abortRef.current?.signal.aborted;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                text:
                  m.text ||
                  (aborted
                    ? 'Đã dừng phản hồi.'
                    : err instanceof Error
                      ? err.message
                      : 'Không thể phản hồi lúc này.'),
                failed: !aborted,
                status: aborted ? 'cancelled' : 'failed',
              }
            : m,
        ),
      );
    } finally {
      abortRef.current = null;
      setBusy(false);
    }
  };

  // Hide on the editor, game workshop, landing page, capture/pair screens, and public share views.
  if (
    pageCtx.isEditor ||
    pathname === '/' ||
    pathname === '/games' ||
    pathname.startsWith('/games/') ||
    pathname.startsWith('/grading/capture') ||
    pathname.startsWith('/grading/pair') ||
    pathname.startsWith('/exam-releases/capture') ||
    pathname.startsWith('/share/')
  ) {
    return null;
  }

  return (
    <>
      {!open && (
        <button
          type="button"
          onClick={() => {
            if (!user) {
              openDialog('Đăng nhập để trò chuyện cùng Trợ lý AI');
              return;
            }
            setOpenPersist(true);
          }}
          aria-label="Mở Trợ lý AI"
          className="no-print fixed right-4 bottom-4 z-30 inline-flex h-11 items-center gap-2 rounded-full border border-accent/30 bg-accent px-4 text-[13px] font-semibold text-white shadow-lg transition-transform hover:scale-[1.03] hover:bg-accent-hover"
        >
          <Logo className="size-5 shrink-0 rounded-sm bg-surface/95 p-0.5" />
          <span>Trợ lý AI</span>
        </button>
      )}

      {open && (
        <aside
          aria-label="Trợ lý AI toàn trang"
          className="no-print fixed right-3 bottom-3 z-40 flex h-[min(580px,calc(100dvh-5rem))] w-[min(410px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-2xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-line bg-surface-2/80 px-3 py-2.5">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Logo className="size-6 shrink-0" />
                <span className="truncate text-[13.5px] font-semibold text-ink">Trợ lý AI</span>
                <span className="truncate rounded-full bg-accent-soft px-2 py-0.5 text-[10.5px] font-medium text-accent">
                  {pageCtx.label}
                </span>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setShowHistory((v) => !v)}
                title="Lịch sử hội thoại"
                className={cn(
                  'inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11.5px] font-medium transition-colors',
                  showHistory
                    ? 'bg-accent-soft text-accent'
                    : 'text-ink-2 hover:bg-surface-3 hover:text-ink',
                )}
              >
                <History className="size-3.5" />
                <span className="hidden sm:inline">Lịch sử</span>
                <ChevronDown className="size-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowHistory(false);
                  void loadConversation(undefined, true);
                }}
                title="Hội thoại mới"
                className="grid size-7 place-items-center rounded-md text-ink-2 hover:bg-surface-3 hover:text-ink"
              >
                <MessageSquarePlus className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setOpenPersist(false)}
                title="Thu gọn"
                className="grid size-7 place-items-center rounded-md text-ink-3 hover:bg-surface-3 hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          {/* History switcher */}
          {showHistory && (
            <div className="max-h-44 overflow-y-auto border-b border-line bg-surface-2/60 p-2 space-y-1">
              <p className="px-1 text-[11px] font-semibold text-ink-3">
                Lịch sử hội thoại ({sessions.length})
              </p>
              {sessions.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setShowHistory(false);
                    void loadConversation(s.id);
                  }}
                  className={cn(
                    'flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[12px] transition-colors',
                    s.id === conversationId
                      ? 'bg-accent-soft font-semibold text-accent'
                      : 'text-ink-2 hover:bg-surface-3',
                  )}
                >
                  <span className="truncate">{s.title || s.preview || 'Hội thoại'}</span>
                </button>
              ))}
            </div>
          )}

          {/* Messages */}
          <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto p-3 text-[13px]">
            {loading && messages.length === 0 ? (
              <div className="flex items-center justify-center py-10 text-ink-3">
                <Loader2 className="mr-2 size-4 animate-spin" /> Đang tải hội thoại...
              </div>
            ) : messages.length === 0 ? (
              <div className="space-y-3 py-2">
                <div className="rounded-lg border border-line bg-surface-2/60 p-3 text-[12.5px] text-ink-2">
                  Xin chào! Tôi là <strong>Trợ lý AI</strong> đồng hành cùng bạn trên mọi trang. Bạn có thể hỏi về tính năng web, đường dẫn nhanh, hoặc kiến thức giảng dạy.
                </div>
                {pageCtx.suggestions.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-medium text-ink-3">Gợi ý nhanh tại trang này:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {pageCtx.suggestions.map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => void sendMessage(sug)}
                          className="rounded-full border border-line bg-surface px-2.5 py-1 text-left text-[11.5px] text-ink-2 transition-colors hover:border-accent/50 hover:bg-accent-soft/40 hover:text-ink"
                        >
                          {sug}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className={cn(
                    'flex flex-col',
                    m.role === 'user' ? 'items-end' : 'items-start',
                  )}
                >
                  {m.role === 'user' ? (
                    <div className="max-w-[85%] rounded-md rounded-br-sm bg-accent px-3 py-2 text-[13px] text-white">
                      {m.text}
                    </div>
                  ) : (
                    <div
                      className={cn(
                        'max-w-[95%] rounded-md border border-line bg-surface-2/60 px-3 py-2 text-[13px] leading-relaxed text-ink',
                        m.failed && 'border-danger/40 bg-danger-soft/40 text-danger',
                      )}
                    >
                      {m.text ? (
                        <div
                          dangerouslySetInnerHTML={{ __html: formatAssistantMessageHtml(m.text) }}
                        />
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-[12px] text-ink-3">
                          <Loader2 className="size-3.5 animate-spin" /> Đang suy nghĩ...
                        </span>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage();
            }}
            className="border-t border-line bg-surface p-2.5"
          >
            <div className="flex items-end gap-2">
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessage();
                  }
                }}
                placeholder={`Hỏi AI tại ${pageCtx.label}...`}
                className="max-h-24 min-h-[36px] flex-1 resize-none rounded-lg border border-line bg-surface-2 px-3 py-2 text-[13px] text-ink outline-none focus:border-accent"
              />
              {busy ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  aria-label="Dừng"
                  className="grid size-9 shrink-0 place-items-center rounded-lg bg-danger text-white hover:opacity-90"
                >
                  <Square className="size-3.5 fill-current" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!input.trim()}
                  aria-label="Gửi"
                  className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent text-white hover:bg-accent-hover disabled:opacity-40"
                >
                  <Send className="size-4" />
                </button>
              )}
            </div>
          </form>
        </aside>
      )}
    </>
  );
}
