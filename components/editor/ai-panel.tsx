'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from '@/lib/auth-context';
import { basePath } from '@/lib/api-url';
import { imagePathForKey } from '@/lib/generated-image';
import {
  ArrowUp,
  Check,
  ChevronDown,
  ChevronsRight,
  ClipboardCheck,
  Copy,
  FileEdit,
  FileOutput,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  MessageSquareText,
  Paperclip,
  Plus,
  RotateCcw,
  Sparkles,
  Square,
  Wrench,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { renderMathInHtml } from '@/lib/math';
import { formatAssistantMessageHtml } from '@/lib/chat-markdown';
import { sanitizeExamHtml } from '@/lib/html-sanitize';
import { reconcileStructure, type StructuredExam } from '@/lib/structured-exam';
import { editCanvas, generateExam, patchExamQuestions, planExam, streamChatReply, verifyExam } from '@/lib/chat-exam-client';
import { hasEditableCanvasContent } from '@/lib/canvas-content';
import { examContentHash } from '@/lib/exam-revision';
import type { AgentTool, AnswerKeyChatContext } from '@/lib/server/chat-exam-types';
import { loadCustomPrompts, subscribeCustomPrompts } from '@/lib/custom-prompts';
import { SLASH_PROMPTS, type SlashPromptItem } from './floating-ask-bar';
import { Dropdown } from '@/components/ui/dropdown';
import { FileLibraryDialog, LIBRARY_FILE_ACCEPT, uploadLibraryFile, type LibraryFileItem } from './file-library-dialog';

function extractDraftUnits(rawHtml: string): Array<{ label: string; html: string; renderedHtml: string }> {
  if (typeof window === 'undefined' || !rawHtml.trim()) return [];
  const tpl = document.createElement('template');
  tpl.innerHTML = sanitizeExamHtml(rawHtml, { renderMath: false });
  const children = Array.from(tpl.content.children) as HTMLElement[];
  const units: Array<{ label: string; blocks: HTMLElement[] }> = [];

  for (const el of children) {
    const txt = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!txt && !el.querySelector('img, svg, table')) continue;
    const qMatch = txt.match(/^((?:Câu|Bài|Question)\s+\d+)/i);
    const isHeader =
      el.tagName === 'H1' ||
      el.tagName === 'H2' ||
      el.tagName === 'H3' ||
      /^(?:(?:PHẦN|Phần|SECTION)\s+(?:[IVXLC\d]+|[A-Z])|(?:PART|Part|Section)\s+(?:[IVXLC\d]+|[A-Z]))(?=[.:–—-]|\s|$)/u.test(txt);
    if (isHeader) continue;
    if (qMatch || el.classList.contains('doc-question') || units.length === 0) {
      units.push({
        label: qMatch ? qMatch[1] : txt.slice(0, 36),
        blocks: [el],
      });
    } else {
      units[units.length - 1].blocks.push(el);
    }
  }

  return units.map((u) => {
    const rawUnit = u.blocks
      .map((b) => {
        const clone = b.cloneNode(true) as HTMLElement;
        clone.removeAttribute('data-sdt-block');
        for (const sub of Array.from(clone.querySelectorAll('[data-sdt-block]'))) {
          sub.removeAttribute('data-sdt-block');
        }
        return clone.outerHTML;
      })
      .join('\n');
    return {
      label: u.label,
      html: rawUnit,
      renderedHtml: renderMathInHtml(rawUnit),
    };
  });
}

function normalizeUnitSignature(html: string): string {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/^(?:Câu|Bài|Question)\s+\d+(?:\s*\([^)]*\))?\s*[.:]?\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

function filterChangedDraftUnits(
  draftUnits: Array<{ label: string; html: string; renderedHtml: string }>,
  currentExamHtml?: string,
): { units: Array<{ label: string; html: string; renderedHtml: string }>; diffOnly: boolean } {
  if (!currentExamHtml?.trim() || draftUnits.length <= 1) {
    return { units: draftUnits, diffOnly: false };
  }
  const existing = extractDraftUnits(currentExamHtml);
  if (!existing.length) return { units: draftUnits, diffOnly: false };
  const existingSigs = new Set(existing.map((u) => normalizeUnitSignature(u.html)).filter(Boolean));
  const changed = draftUnits.filter((u) => !existingSigs.has(normalizeUnitSignature(u.html)));
  if (changed.length > 0 && changed.length < draftUnits.length) {
    return { units: changed, diffOnly: true };
  }
  return { units: draftUnits, diffOnly: false };
}

const TOOL_META: Record<AgentTool, { label: string; activeLabel: string; icon: typeof Sparkles }> = {
  chat: { label: 'Trò chuyện', activeLabel: 'Đang trả lời…', icon: MessageSquareText },
  review_exam: { label: 'Đánh giá & Soát lỗi', activeLabel: 'Đang thẩm định đề thi…', icon: ClipboardCheck },
  patch_questions: { label: 'Sửa câu chọn lọc', activeLabel: 'Đang sửa đúng câu được chọn…', icon: Wrench },
  edit_canvas: { label: 'Chỉnh sửa canvas', activeLabel: 'Đang chỉnh sửa canvas…', icon: FileEdit },
  generate_exam: { label: 'Soạn / Sửa đề thi', activeLabel: 'Đang soạn đề thi…', icon: FileEdit },
  generate_answer_key: { label: 'Tạo Đáp án & Barem', activeLabel: 'Đang tạo đáp án & barem…', icon: KeyRound },
  open_release: { label: 'Xuất đề & Mã đề', activeLabel: 'Đang mở trung tâm xuất đề…', icon: FileOutput },
  generate_image: { label: 'Tạo ảnh minh họa', activeLabel: 'Đang tạo ảnh minh họa…', icon: ImageIcon },
};

type Message = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  streaming?: boolean;
  stage?: string;
  status?: string;
  tool?: AgentTool;
  /** Live drafted question/section previews while streaming exam generation. */
  preview?: string[];
  /** Steps the assistant announced for this turn. */
  steps?: string[];
  startedAt?: number;
  failed?: boolean;
  applied?: boolean;
  issues?: string[];
  payload?: { html: string; previewHtml?: string; action: 'replace' | 'append'; structure?: StructuredExam; canvasBase?: string };
  imageKey?: string;
};

const EXAM_SUGGESTIONS = [
  'Đánh giá lại toàn bộ đề đang mở xem có lỗi gì không',
  'Tạo đáp án và barem chi tiết cho đề này',
  'Mở công cụ tạo bộ mã đề',
];
const START_SUGGESTIONS = [
  'Tạo đề thi cuối kỳ Toán lớp 9 chuẩn 10 điểm (90 phút)',
  'Tạo đề thi thử Tiếng Anh 12 chuẩn TN THPT 2025 (40 câu, 50 phút)',
  'Tạo đề kiểm tra giữa kỳ Ngữ văn 11 (Đọc hiểu + Nghị luận, 90 phút)',
  'Lập ma trận cho một đề kiểm tra giữa kỳ',
  'Hướng dẫn tôi soạn đề từ một ma trận có sẵn',
];

const GENERATION_PIPELINE_STEPS = [
  'Phân tích yêu cầu & lập cấu trúc',
  'Soạn nội dung câu hỏi chuẩn A4',
  'Rà soát thang điểm & chuyên môn',
  'Dựng hình vẽ & kiểm tra hoàn thiện',
] as const;

function stageToPipelineIndex(stage?: string): number {
  switch (stage) {
    case 'plan':
      return 0;
    case 'generating':
    case 'patching':
    case 'editing_canvas':
      return 1;
    case 'reviewing_draft':
    case 'verify':
      return 2;
    case 'figures':
      return 3;
    default:
      return 1;
  }
}

function promptRequestsAnswerKey(text?: string): boolean {
  return /(?:đáp\s*án|lời\s*giải|hướng\s*dẫn\s*chấm|barem|biểu\s*điểm)/iu.test(text ?? '');
}

const LEVELS = ['Nhanh', 'Trung bình', 'Kỹ'] as const;

const REASONING = { Nhanh: 'fast', 'Trung bình': 'balanced', Kỹ: 'deep' } as const;

export function AiPanel({
  docId,
  examTitle,
  examContent,
  readCanvas,
  aiInstructions,
  onClose,
  onApply,
  onAutoGenerateAnswerKey,
  onOpenRelease,
  onInsertSingleUnit,
  onReplace,
  onOpenFigure,
  onOpenBank,
  bankNotes = [],
  onRemoveBankNote,
  selectedLibraryIds: controlledSelectedLibraryIds,
  onChangeSelectedLibraryIds,
  libraryRefreshTick = 0,
  onLibraryFilesChanged,
  selectedSnippet,
  onClearSelectedSnippet,
  pendingPrompt,
  onConsumedPendingPrompt,
  ocrTrigger = 0,
  composerFocusRequest = 0,
  onBusyChange,
}: {
  docId: string;
  examTitle?: string;
  examContent?: string;
  readCanvas?: () => { content: string; structure?: StructuredExam };
  aiInstructions?: string;
  onClose: () => void;
  onApply: (html: string, structure?: StructuredExam) => void;
  onAutoGenerateAnswerKey?: (context: AnswerKeyChatContext) => void;
  onOpenRelease?: () => void;
  onInsertSingleUnit?: (html: string) => void;
  onOpenFigure: () => void;
  onReplace: (html: string, structure?: StructuredExam) => void;
  onOpenBank?: () => void;
  bankNotes?: Array<{ id: string; label: string; content: string }>;
  onRemoveBankNote?: (id: string) => void;
  selectedLibraryIds?: string[];
  onChangeSelectedLibraryIds?: (ids: string[] | ((prev: string[]) => string[])) => void;
  libraryRefreshTick?: number;
  onLibraryFilesChanged?: () => void;
  selectedSnippet?: string | null;
  onClearSelectedSnippet?: () => void;
  pendingPrompt?: { id: string; text: string } | null;
  onConsumedPendingPrompt?: () => void;
  ocrTrigger?: number;
  composerFocusRequest?: number;
  onBusyChange?: (busy: boolean) => void;
}) {
  const { user, openDialog } = useAuth();
  const [expandedDraftId, setExpandedDraftId] = useState<string | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [customSlash, setCustomSlash] = useState<SlashPromptItem[]>([]);

  useEffect(() => {
    const sync = () =>
      setCustomSlash(
        loadCustomPrompts().map((cp) => ({
          command: cp.command,
          label: cp.label,
          description: cp.prompt,
          prompt: cp.prompt,
        })),
      );
    sync();
    return subscribeCustomPrompts(sync);
  }, []);

  const [conversationId, setConversationId] = useState('');
  const [sessions, setSessions] = useState<Array<{ id: string; preview?: string; current?: boolean }>>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const identity = `${user?.id ?? 'guest'}:${docId}`;
  const identityRef = useRef(identity);
  identityRef.current = identity;
  const contentRef = useRef(examContent);
  contentRef.current = examContent;
  const selectedRef = useRef('');
  const loadSequence = useRef(0);
  const activeRef = useRef<{ id: string; conversation: string } | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [level, setLevel] = useState<(typeof LEVELS)[number]>('Trung bình');
  const [busy, setBusy] = useState(false);
  const [ocrBusy, setOcrBusy] = useState(false);
  const [attachedOcr, setAttachedOcr] = useState<{
    count: number;
    content: string;
    previewUrl?: string;
    fromClipboard?: boolean;
  } | null>(null);
  const [pasteToast, setPasteToast] = useState('');
  const ocrInputRef = useRef<HTMLInputElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const attachingRef = useRef(false);
  const [attachmentBusy, setAttachmentBusy] = useState(false);
  const [attachmentError, setAttachmentError] = useState('');
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const dragDepth = useRef(0);
  const [libraryFiles, setLibraryFiles] = useState<LibraryFileItem[]>([]);
  const [internalSelectedLibraryIds, setInternalSelectedLibraryIds] = useState<string[]>([]);
  const selectedLibraryIds = controlledSelectedLibraryIds ?? internalSelectedLibraryIds;
  const setSelectedLibraryIds = onChangeSelectedLibraryIds ?? setInternalSelectedLibraryIds;
  const [fileLibraryOpen, setFileLibraryOpen] = useState(false);
  const [panelWidth, setPanelWidth] = useState(368);
  const updateLibraryFiles = useCallback((files: LibraryFileItem[]) => {
    setLibraryFiles(files);
  }, []);
  const consumedPromptRef = useRef<string | null>(null);

  useEffect(() => {
    if (!user) return;
    let active = true;
    fetch(basePath('/api/libraries'), { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { files?: LibraryFileItem[] } | null) => {
        if (active && Array.isArray(d?.files)) setLibraryFiles(d.files);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user, libraryRefreshTick]);

  useEffect(() => {
    try {
      const saved = Number(window.localStorage.getItem('sdt.editor.aiWidth'));
      if (Number.isFinite(saved) && saved >= 320 && saved <= 560) setPanelWidth(saved);
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (ocrTrigger > 0) ocrInputRef.current?.click();
  }, [ocrTrigger]);

  useEffect(() => {
    if (composerFocusRequest > 0) composerRef.current?.focus();
  }, [composerFocusRequest]);

  useEffect(() => {
    setAttachmentError('');
  }, [identity]);

  const [, setTick] = useState(0);
  useEffect(() => {
    onBusyChange?.(busy);
  }, [busy, onBusyChange]);

  useEffect(() => {
    if (!busy) return;
    const id = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(id);
  }, [busy]);

  const listRef = useRef<HTMLDivElement>(null);
  const pinnedToBottomRef = useRef(true);
  const lastRevisionRef = useRef<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const handleListScroll = () => {
    const list = listRef.current;
    if (!list) return;
    pinnedToBottomRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < 72;
  };

  useEffect(() => {
    const list = listRef.current;
    if (list && pinnedToBottomRef.current) {
      list.scrollTop = list.scrollHeight;
    }
  }, [messages]);

  const suggestions = /(?:Câu|Bài|Question)\s*\d+/iu.test(examContent ?? '') ? EXAM_SUGGESTIONS : START_SUGGESTIONS;

  async function api(path: string, method = 'GET', body?: unknown, signal?: AbortSignal) {
    const response = await fetch(basePath(path), {
      method,
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    });
    const json = await response.json();
    if (!response.ok) throw new Error(json.error || 'Không lưu được hội thoại.');
    return json;
  }

  const loadConversation = async (selected?: string, fresh = false) => {
    const owner = identity;
    const sequence = ++loadSequence.current;
    setLoading(true);
    setLoadError('');
    try {
      const data = fresh
        ? await api('/api/conversations', 'POST', { docId })
        : await api(
            `/api/conversations?docId=${encodeURIComponent(docId)}${selected ? `&conversationId=${selected}` : ''}`,
          );
      if (identityRef.current !== owner || sequence !== loadSequence.current) return;
      selectedRef.current = data.conversation.id;
      lastRevisionRef.current = typeof data.conversation.revision === 'number' ? data.conversation.revision : null;
      pinnedToBottomRef.current = true;
      setConversationId(data.conversation.id);
      setMessages(data.conversation.messages);
      setSessions(data.conversations ?? []);
      setBusy(data.conversation.messages.some((m: Message) => m.status === 'running'));
    } catch (error) {
      if (identityRef.current === owner) setLoadError((error as Error).message);
    } finally {
      if (identityRef.current === owner) setLoading(false);
    }
  };

  useEffect(() => {
    abortRef.current?.abort();
    activeRef.current = null;
    selectedRef.current = '';
    setMessages([]);
    setInput('');
    setConversationId('');
    setBusy(false);
    if (user) void loadConversation();
    else setLoading(false);
    return () => {
      abortRef.current?.abort();
      const active = activeRef.current;
      if (active)
        void fetch(basePath(`/api/conversations/${active.conversation}/turns/${active.id}`), {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          keepalive: true,
          body: JSON.stringify({ status: 'cancelled', text: 'Đã dừng khi rời tài liệu.' }),
        }).catch(() => {});
    };
  }, [identity]);

  useEffect(() => {
    if (!user || !conversationId) return;
    const refresh = async () => {
      if (activeRef.current || document.visibilityState === 'hidden') return;
      const owner = identity;
      try {
        const data = await api(
          `/api/conversations?docId=${encodeURIComponent(docId)}&conversationId=${conversationId}`,
        );
        if (identityRef.current === owner && selectedRef.current === conversationId && !activeRef.current) {
          const rev = typeof data.conversation.revision === 'number' ? data.conversation.revision : null;
          if (rev !== null && rev === lastRevisionRef.current) return;
          lastRevisionRef.current = rev;
          setMessages((prev) => {
            const incoming = data.conversation.messages as Message[];
            if (prev.length === incoming.length && JSON.stringify(prev) === JSON.stringify(incoming)) {
              return prev;
            }
            return incoming;
          });
          setSessions(data.conversations ?? []);
          setBusy(data.conversation.messages.some((m: Message) => m.status === 'running'));
        }
      } catch {
        /* keep visible history on transient failures */
      }
    };
    const timer = setInterval(refresh, 3000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [identity, conversationId]);

  const processOcrFiles = async (files: File[], fromClipboard = false) => {
    const valid = files.filter((f) => f.type.startsWith('image/')).slice(0, 6);
    if (!valid.length) return;
    if (!user) {
      openDialog('Đăng nhập để đọc ảnh đề thi');
      return;
    }
    setOcrBusy(true);
    setLoadError('');
    if (fromClipboard) {
      setPasteToast(`Đã dán ${valid.length} ảnh từ clipboard — đang nhận diện đề…`);
    }
    try {
      const encoded = await Promise.all(
        valid.map(
          (file) =>
            new Promise<{ data: string; mimeType: string; dataUrl: string }>((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => {
                const raw = String(reader.result ?? '');
                const comma = raw.indexOf(',');
                resolve({
                  data: comma >= 0 ? raw.slice(comma + 1) : raw,
                  mimeType: file.type || 'image/png',
                  dataUrl: raw,
                });
              };
              reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
              reader.readAsDataURL(file);
            }),
        ),
      );
      const res = await fetch(basePath('/api/exam-image'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          images: encoded.map(({ data, mimeType }) => ({ data, mimeType })),
        }),
      });
      const json = (await res.json()) as { exam?: { content?: string }; error?: string };
      if (!res.ok || !json.exam?.content?.trim()) {
        throw new Error(json.error ?? 'Không trích xuất được nội dung từ ảnh.');
      }
      setAttachedOcr({
        count: valid.length,
        content: json.exam.content,
        previewUrl: encoded[0]?.dataUrl,
        fromClipboard,
      });
      if (fromClipboard) {
        setPasteToast(`Đã đọc xong ${valid.length} ảnh từ clipboard!`);
        window.setTimeout(() => setPasteToast(''), 3000);
      }
    } catch (err) {
      setPasteToast('');
      setLoadError(err instanceof Error ? err.message : 'Không đọc được ảnh đề thi.');
    } finally {
      setOcrBusy(false);
    }
  };

  const attachFiles = async (files: File[]) => {
    if (!files.length || attachingRef.current || ocrBusy) return;
    if (!user) {
      openDialog('Đăng nhập để đính kèm tài liệu cho trợ lý AI');
      return;
    }
    const images = files.filter((file) => file.type.startsWith('image/'));
    const documents = files.filter((file) => /\.(pdf|docx|txt|md|csv|html)$/i.test(file.name));
    if (images.length + documents.length !== files.length) {
      setAttachmentError('Chọn ảnh hoặc tài liệu PDF, DOCX, TXT, MD, CSV, HTML.');
      return;
    }

    const owner = identity;
    attachingRef.current = true;
    setAttachmentBusy(true);
    setAttachmentError('');
    try {
      for (const file of documents) {
        const uploaded = await uploadLibraryFile(file);
        if (identityRef.current !== owner) return;
        setLibraryFiles((prev) => [...prev.filter((entry) => entry.id !== uploaded.id), uploaded]);
        setSelectedLibraryIds((prev) => [...new Set([...prev, uploaded.id])]);
        onLibraryFilesChanged?.();
      }
      if (images.length && identityRef.current === owner) await processOcrFiles(images);
    } catch (err) {
      if (identityRef.current === owner) {
        setAttachmentError(err instanceof Error ? err.message : 'Không đính kèm được tệp.');
      }
    } finally {
      attachingRef.current = false;
      setAttachmentBusy(false);
    }
  };

  const cancel = async () => {
    const active = activeRef.current;
    if (!active) {
      const pending = messages.find((m) => m.role === 'assistant' && m.status === 'running');
      if (pending)
        await api(`/api/conversations/${conversationId}/turns/${pending.id}`, 'PATCH', {
          status: 'cancelled',
          text: 'Đã dừng yêu cầu.',
        });
    } else {
      abortRef.current?.abort();
      await api(`/api/conversations/${active.conversation}/turns/${active.id}`, 'PATCH', {
        status: 'cancelled',
        text: 'Đã dừng yêu cầu.',
      });
      abortRef.current?.abort();
    }
    setBusy(false);
    void loadConversation(conversationId);
  };

  const send = async (text: string) => {
    const prompt = text.trim() || (attachedOcr ? 'Phân tích nội dung ảnh đính kèm giúp tôi.' : '');
    if (!user) {
      openDialog();
      return;
    }
    if (ocrBusy || attachingRef.current) {
      setAttachmentError('Đang đọc tệp đính kèm. Thử gửi lại khi tệp đã sẵn sàng.');
      return;
    }
    if (!prompt || busy || loading || !conversationId || activeRef.current) return;
    if (sessions.find((s) => s.id === conversationId)?.current === false) {
      setLoadError('Hội thoại này đã lưu trữ. Hãy chọn hội thoại hiện tại hoặc bắt đầu hội thoại mới.');
      return;
    }
    setInput('');
    setAttachmentError('');
    setLoadError('');
    setBusy(true);
    const owner = identity;
    const controller = new AbortController();
    abortRef.current = controller;
    const session = conversationId;
    let finalMessage: Message | undefined;
    let started = false;
    let serverCommitted = false;

    const userMsg: Message = { id: crypto.randomUUID(), role: 'user', text: prompt };
    const botId = crypto.randomUUID();
    activeRef.current = { id: botId, conversation: session };
    pinnedToBottomRef.current = true;
    setMessages((m) => [
      ...m,
      userMsg,
      { id: botId, role: 'assistant', text: '', streaming: true, stage: 'plan', startedAt: Date.now() },
    ]);

    finalMessage = { id: botId, role: 'assistant', text: '' };
    const patch = (fn: (msg: Message) => Message) => {
      finalMessage = fn(finalMessage!);
      if (identityRef.current === owner) setMessages((m) => m.map((msg) => (msg.id === botId ? fn(msg) : msg)));
    };

    try {
      const canvas = readCanvas?.() ?? { content: examContent ?? '' };
      const hasEditableContent = hasEditableCanvasContent(canvas.content);
      await api(`/api/conversations/${session}/turns`, 'POST', { turnId: botId, prompt });
      started = true;

      const ocrSnapshot = attachedOcr;
      const snippetSnapshot = selectedSnippet?.trim() ?? '';
      const contextNotes = [
        ...(aiInstructions?.trim() ? [`Quy ước cố định của đề: ${aiInstructions.trim()}`] : []),
        ...(snippetSnapshot ? [`Đoạn câu hỏi giáo viên đang chọn:\n${snippetSnapshot}`] : []),
        ...(ocrSnapshot ? [`Nội dung đọc từ ${ocrSnapshot.count} ảnh đính kèm:\n${ocrSnapshot.content}`] : []),
        ...bankNotes.map((n) => `Câu/ngữ liệu từ kho (${n.label}):\n${n.content}`),
      ];
      const turnContext = {
        conversationId: session,
        turnId: botId,
        ...(selectedLibraryIds.length ? { libraryFileIds: selectedLibraryIds } : {}),
        ...(contextNotes.length ? { contextNotes } : {}),
        reasoning: REASONING[level],
      };

      // Step 1 — Agent Router decides the right tool for this message.
      const planned = await planExam(
        {
          ...turnContext,
          message: prompt,
          canvasEditing: Boolean(readCanvas),
          exam: { title: examTitle, ...canvas },
        },
        controller.signal,
      );

      const planSteps = Array.isArray(planned.steps) ? planned.steps : [];
      const plannedTool: AgentTool =
        planned.tool ??
        (planned.taskKind === 'direct_reply'
          ? 'chat'
          : planned.taskKind === 'ui_action'
            ? 'generate_answer_key'
            : 'generate_exam');
      const extractSource = planned.decision === 'proceed' && !hasEditableContent &&
        (planned.extractSource || plannedTool === 'edit_canvas' || plannedTool === 'patch_questions');
      const selectedTool = extractSource ? 'generate_exam' : plannedTool;

      patch((m) => ({
        ...m,
        tool: selectedTool,
        ...(planSteps.length ? { steps: planSteps } : {}),
      }));

      if (planned.decision === 'reject') {
        serverCommitted = true;
        patch((m) => ({
          ...m,
          text: planned.reply || 'Tôi tập trung hỗ trợ các công việc liên quan đến giảng dạy, soạn và đánh giá đề thi.',
          streaming: false,
          stage: undefined,
          status: undefined,
        }));
        return;
      }

      if (planned.decision === 'clarify' && !planned.templatePrompt) {
        const q = (planned.clarifications[0] as { question?: string } | undefined)?.question ?? '';
        const opts = (planned.clarifications[0] as { options?: string[] } | undefined)?.options ?? [];
        serverCommitted = true;
        patch((m) => ({
          ...m,
          text: [planned.reply || q, opts.length ? `\nGợi ý: ${opts.join(' / ')}` : ''].filter(Boolean).join('\n'),
          streaming: false,
          stage: undefined,
          status: undefined,
        }));
        return;
      }

      setAttachedOcr(null);
      if (snippetSnapshot) onClearSelectedSnippet?.();

      if (selectedTool === 'generate_image' && planned.decision === 'proceed' && planned.imagePrompt?.trim()) {
        patch((m) => ({ ...m, stage: 'figures', status: 'Đang tạo ảnh minh họa…' }));
        const image = await api('/api/images/generate', 'POST', {
          prompt: planned.imagePrompt,
          conversationId: session,
          turnId: botId,
        }, controller.signal) as { key: string; reply: string };
        serverCommitted = true;
        patch((m) => ({
          ...m, text: image.reply, imageKey: image.key, streaming: false, stage: undefined, status: 'completed',
        }));
        return;
      }
      if (selectedTool === 'generate_image') {
        patch((m) => ({
          ...m, text: planned.reply || 'Bạn có thể mô tả rõ thêm ảnh muốn tạo rồi gửi lại.', streaming: false, stage: undefined,
        }));
        return;
      }

      // Tool branch A: Direct conversational chat OR Exam Review/Audit (token-by-token streaming)
      if (selectedTool === 'chat' || selectedTool === 'review_exam') {
        patch((m) => ({
          ...m,
          stage: selectedTool === 'review_exam' ? 'reviewing' : 'thinking',
          status:
            selectedTool === 'review_exam'
              ? 'Đang đọc toàn bộ đề và rà soát chuyên môn…'
              : 'Đang trả lời…',
        }));

        const replyResult = await streamChatReply(
          {
            ...turnContext,
            mode: selectedTool,
            prompt,
            examTitle,
            currentExam: examContent ? { title: examTitle, content: examContent } : undefined,
          },
          {
            onProgress: (p) =>
              patch((m) => ({
                ...m,
                stage: p.stage,
                status: p.message,
              })),
            onDelta: (d) =>
              patch((m) => ({
                ...m,
                text: m.text + d.text,
              })),
            onReset: () => patch((m) => ({ ...m, text: '' })),
          },
          controller.signal,
        );

        serverCommitted = true;
        patch((m) => ({
          ...m,
          text: m.text || replyResult.reply,
          streaming: false,
          stage: undefined,
          status: undefined,
          preview: undefined,
        }));
        return;
      }

      // Tool branch B: Trigger Answer Key & Rubric generation directly on Tab 2
      if (selectedTool === 'generate_answer_key') {
        if (!examContent?.trim()) {
          patch((m) => ({
            ...m,
            text: 'Trang đề hiện đang trống nên chưa thể tạo đáp án & barem. Thầy cô hãy soạn hoặc tải đề lên trước nhé.',
            streaming: false,
            stage: undefined,
            status: undefined,
          }));
          return;
        }
        onAutoGenerateAnswerKey?.({ ...turnContext, prompt });
        patch((m) => ({
          ...m,
          text: 'Đã kích hoạt công cụ **Tạo Đáp án & Barem** sang tab riêng cho thầy cô. Đề thi học sinh được giữ nguyên sạch sẽ; thầy cô theo dõi và chỉnh thang điểm ngay ở tab **Đáp án & Barem** phía trên nhé.',
          streaming: false,
          stage: undefined,
          status: undefined,
        }));
        return;
      }

      // Tool branch C: Open Export & Shuffle Release Dialog
      if (selectedTool === 'open_release') {
        onOpenRelease?.();
        patch((m) => ({
          ...m,
          text: 'Đã mở **Trung tâm Xuất đề & Bộ mã đề** để thầy cô trộn mã đề, tải PDF/Word hoặc in phiếu tô OMR.',
          streaming: false,
          stage: undefined,
          status: undefined,
        }));
        return;
      }

      if (extractSource) {
        patch(m => ({ ...m, stage: 'generating', status: 'Đang xác định mục trong tài liệu…' }));
        const result = await generateExam({
          ...turnContext, intent: 'extract_source', prompt,
          currentExam: { title: examTitle, ...canvas },
        }, {}, controller.signal);
        serverCommitted = true;
        controller.signal.throwIfAborted();
        const html = result.exam?.content;
        patch(m => ({
          ...m, text: result.reply, streaming: false, stage: undefined, status: undefined,
          ...(html && result.canvasBase ? { payload: { html, action: 'replace', canvasBase: result.canvasBase } } : {}),
        }));
        return;
      }

      if (selectedTool === 'edit_canvas') {
        patch(m => ({ ...m, stage: 'editing_canvas', status: 'Đang đọc canvas…' }));
        const result = await editCanvas({
          ...turnContext, prompt, templatePrompt: planned.templatePrompt,
          currentExam: { title: examTitle, ...canvas },
        }, {
          onProgress: p => patch(m => ({ ...m, stage: p.stage, status: p.message })),
        }, controller.signal);
        serverCommitted = true;
        controller.signal.throwIfAborted();
        patch(m => ({ ...m, text: result.reply, streaming: false, stage: undefined, status: undefined, payload: result.payload, issues: result.issues }));
        return;
      }

      // Tool branch C2: Surgical Patch of specific question(s) without rewriting the whole exam
      if (selectedTool === 'patch_questions' && examContent?.trim()) {
        patch((m) => ({ ...m, stage: 'patching', status: 'Đang định vị câu hỏi cần sửa…', preview: [] }));
        const patched = await patchExamQuestions(
          {
            ...turnContext,
            prompt,
            templatePrompt: planned.templatePrompt,
            examTitle,
            currentExam: { title: examTitle, content: examContent },
          },
          {
            onProgress: (p) =>
              patch((m) => ({
                ...m,
                stage: p.stage,
                status: p.message,
                ...(p.preview ? { preview: p.preview } : {}),
              })),
            onDelta: (d) => patch((m) => ({ ...m, text: m.text + d.text })),
            onReset: () => patch((m) => ({ ...m, text: '' })),
          },
          controller.signal,
        );

        serverCommitted = true;
        controller.signal.throwIfAborted();
        const mergedHtml = patched.exam?.content ?? '';
        const patchedPreview = (patched as { patchedOnlyHtml?: string }).patchedOnlyHtml ?? patched.content;
        patch((m) => ({
          ...m,
          text: m.text || patched.reply || 'Đã sửa xong các câu được yêu cầu.',
          streaming: false,
          stage: undefined,
          status: undefined,
          preview: undefined,
          payload: mergedHtml
            ? {
                html: mergedHtml,
                ...(patchedPreview ? { previewHtml: patchedPreview } : {}),
                action: 'replace',
              }
            : undefined,
        }));
        return;
      }

      // Tool branch D: Structured Exam Generation / Editing (with live preview streaming)
      patch((m) => ({ ...m, stage: 'generating', status: 'Đang soạn nội dung đề…', preview: [] }));
      const result = await generateExam(
        {
          ...turnContext,
          currentExam: examContent ? { title: examTitle, content: examContent } : undefined,
          examTitle,
          contextSource: examContent ? 'current_exam' : 'none',
          ...(planned.action ? { action: planned.action } : {}),
          prompt,
          templatePrompt: planned.templatePrompt,
          planned: true,
          planSteps,
        },
        {
          onProgress: (p) =>
            patch((m) => ({
              ...m,
              stage: p.stage,
              status: p.message,
              ...(p.preview ? { preview: p.preview } : {}),
            })),
          onDelta: (d) => patch((m) => ({ ...m, text: m.text + d.text })),
          onReset: () => patch((m) => ({ ...m, text: '' })),
        },
        controller.signal,
      );

      serverCommitted = true;
      controller.signal.throwIfAborted();
      const html = result.exam?.content ?? result.content ?? '';
      const structure = reconcileStructure(html, result.exam?.structure ?? result.structure) ?? undefined;

      // Advisory verification before offering to apply
      patch((m) => ({ ...m, stage: 'verify', status: 'Đang kiểm tra cấu trúc đề…' }));
      const issues: string[] = [...(result.warnings ?? [])];
      try {
        const check = await verifyExam(html, result.action);
        for (const issue of check.issues ?? []) {
          if (!issues.includes(issue.message)) issues.push(issue.message);
        }
      } catch {
        /* verification is advisory */
      }

      controller.signal.throwIfAborted();
      const wantsAnswerKey = /(?:đáp\s*án|lời\s*giải|hướng\s*dẫn\s*chấm|barem|biểu\s*điểm)/iu.test(prompt);
      const docWasEmpty =
        !examContent?.trim() && !contentRef.current?.trim() && identityRef.current === owner && selectedRef.current === session;
      const autoApplied = docWasEmpty && Boolean(html.trim()) && !result.requiresReview;
      if (autoApplied) {
        if (result.action === 'replace') onReplace(html, structure);
        else onApply(html, structure);
        if (wantsAnswerKey) {
          setTimeout(() => {
            if (identityRef.current === owner && selectedRef.current === session) onAutoGenerateAnswerKey?.({ ...turnContext, prompt });
          }, 150);
        }
      }

      patch((m) => ({
        ...m,
        text: autoApplied
          ? wantsAnswerKey
            ? 'Đã soạn đề sạch vào tab **Đề thi** và đang tự động tạo **Đáp án & Barem** ở tab riêng cho thầy cô.'
            : 'Đã soạn xong và điền vào đề. Thầy cô xem và chỉnh tiếp nhé.'
          : result.reply || 'Đã soạn xong bản nháp.',
        streaming: false,
        stage: undefined,
        status: undefined,
        preview: undefined,
        payload: { html, action: result.action, ...(structure ? { structure } : {}) },
        applied: autoApplied,
        issues,
      }));
    } catch (err) {
      const message = controller.signal.aborted
        ? 'Đã dừng yêu cầu.'
        : err instanceof Error
          ? err.message
          : 'Đã có lỗi khi kết nối trợ lý. Hãy thử lại.';
      patch((m) => ({ ...m, text: message, streaming: false, stage: undefined, preview: undefined, failed: true }));
    } finally {
      try {
        if (started && finalMessage && serverCommitted && !controller.signal.aborted) {
          if (finalMessage.applied) await api(`/api/conversations/${session}/turns/${botId}`, 'PATCH', { applied: true });
        } else if (started && finalMessage) {
          await api(`/api/conversations/${session}/turns/${botId}`, 'PATCH', {
            text: finalMessage.text,
            ...(finalMessage.tool ? { tool: finalMessage.tool } : {}),
            payload: finalMessage.payload,
            issues: finalMessage.issues,
            applied: finalMessage.applied,
            failed: finalMessage.failed,
            status: controller.signal.aborted ? 'cancelled' : finalMessage.failed ? 'failed' : 'completed',
          });
        }
      } catch {
        if (identityRef.current === owner) void loadConversation(session);
      }
      if (activeRef.current?.id === botId) activeRef.current = null;
      if (identityRef.current === owner) setBusy(false);
    }
  };

  useEffect(() => {
    if (!pendingPrompt || consumedPromptRef.current === pendingPrompt.id) return;
    if (!user) {
      consumedPromptRef.current = pendingPrompt.id;
      onConsumedPendingPrompt?.();
      openDialog('Đăng nhập để dùng trợ lý AI');
      return;
    }
    if (loading || !conversationId || busy || activeRef.current) return;
    consumedPromptRef.current = pendingPrompt.id;
    onConsumedPendingPrompt?.();
    void send(pendingPrompt.text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingPrompt, user, loading, conversationId, busy]);

  const resizeCleanupRef = useRef<(() => void) | null>(null);
  useEffect(() => () => { resizeCleanupRef.current?.(); }, []);

  const startResize = (e: React.MouseEvent<HTMLDivElement>) => {
    e.preventDefault();
    resizeCleanupRef.current?.();
    const startX = e.clientX;
    let latestW = panelWidth;
    const startW = panelWidth;
    const onMove = (ev: MouseEvent) => {
      latestW = Math.max(340, Math.min(560, startW + (startX - ev.clientX)));
      setPanelWidth(latestW);
    };
    const cleanup = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      resizeCleanupRef.current = null;
    };
    const onUp = () => {
      cleanup();
      try {
        window.localStorage.setItem('sdt.editor.aiWidth', String(latestW));
      } catch {
        /* ignore */
      }
    };
    resizeCleanupRef.current = cleanup;
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const slashQuery = input.startsWith('/') ? input.slice(1).toLowerCase() : '';
  const allSlashItems = [...customSlash, ...SLASH_PROMPTS];
  const slashMatches = input.startsWith('/')
    ? allSlashItems.filter(
        (item) =>
          !slashQuery ||
          item.command.toLowerCase().includes(slashQuery) ||
          item.label.toLowerCase().includes(slashQuery),
      )
    : [];

  const atMatch = /(?:^|\s)@([^\s@]*)$/.exec(input);
  const atQuery = atMatch ? atMatch[1].toLowerCase() : '';
  const atFileMatches = atMatch
    ? libraryFiles
        .filter(
          (f) =>
            !atQuery ||
            f.title.toLowerCase().includes(atQuery) ||
            f.fileName.toLowerCase().includes(atQuery) ||
            f.folder.toLowerCase().includes(atQuery),
        )
        .slice(0, 6)
    : [];

  const selectedLibraryFiles = selectedLibraryIds
    .map((id) => libraryFiles.find((f) => f.id === id))
    .filter((f): f is LibraryFileItem => Boolean(f));

  return (
    <aside
      aria-label="Trợ lý AI"
      style={{ '--ai-panel-width': `${panelWidth}px` } as React.CSSProperties}
      className="no-print relative flex h-full shrink-0 flex-col border-l border-line bg-surface max-lg:fixed max-lg:inset-y-0 max-lg:right-0 max-lg:z-40 max-lg:w-full sm:max-lg:w-[min(92vw,390px)] max-lg:shadow-[var(--shadow-lg)] lg:w-[var(--ai-panel-width)]"
    >
      {/* Desktop resize handle */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Thay đổi độ rộng trợ lý AI"
        onMouseDown={startResize}
        className="absolute inset-y-0 left-0 z-10 hidden w-1.5 -translate-x-1/2 cursor-col-resize transition-colors hover:bg-accent/40 lg:block"
      />

      {/* Header */}
      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-3">
        <button
          type="button"
          aria-label="Ẩn trợ lý AI"
          title="Thu gọn trợ lý AI"
          onClick={onClose}
          className="grid size-7 shrink-0 place-items-center rounded-md text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink"
        >
          <ChevronsRight className="size-[17px]" />
        </button>
        <div className="flex items-center gap-1.5">
          <span className="grid size-5 place-items-center rounded-md bg-accent-soft text-accent">
            <Sparkles className="size-3.5" />
          </span>
          <h2 className="text-[13.5px] font-semibold text-ink">Trợ lý AI</h2>
        </div>
        <a
          href={basePath('/memory')}
          target="_blank"
          title="Trợ lý đang dùng trí nhớ ra đề của bạn. Bấm để xem, sửa hoặc tắt."
          className="flex items-center gap-1 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-ink-3 transition-colors hover:bg-accent-soft hover:text-accent"
        >
          <span className="size-1.5 rounded-full bg-accent" aria-hidden /> Trí nhớ
        </a>
        <div className="ml-auto flex items-center gap-1">
          <button
            type="button"
            aria-label="Làm mới hội thoại"
            title="Hội thoại mới"
            disabled={busy || loading || !user}
            onClick={() => void loadConversation(undefined, true)}
            className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[11.5px] font-medium text-ink-3 transition-colors hover:bg-surface-3 hover:text-ink disabled:opacity-40"
          >
            <RotateCcw className="size-3.5" />
            <span className="hidden sm:inline">Mới</span>
          </button>
        </div>
      </div>

      {/* Compact single-line session bar */}
      {!user && (
        <button
          className="border-b border-line bg-accent-soft/40 px-3 py-2 text-left text-[12.5px] font-medium text-accent hover:bg-accent-soft/70"
          onClick={() => openDialog()}
        >
          Đăng nhập để lưu và đồng bộ hội thoại →
        </button>
      )}
      {user && sessions.length > 0 && (
        <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line/70 bg-surface-2/40 px-3">
          <span className="shrink-0 text-[10.5px] font-medium text-ink-4">Phiên:</span>
          <select
            aria-label="Phiên hội thoại"
            value={conversationId}
            disabled={busy || loading}
            onChange={(e) => void loadConversation(e.target.value)}
            className="h-6 min-w-0 flex-1 truncate rounded bg-transparent text-[12px] font-medium text-ink-2 outline-none hover:text-ink"
          >
            {sessions.map((session, index) => (
              <option key={session.id} value={session.id}>
                {(session.preview || `Hội thoại ${sessions.length - index}`).slice(0, 64)}
              </option>
            ))}
          </select>
        </div>
      )}

      {loading && (
        <p role="status" className="px-4 py-2 text-xs text-ink-3">
          Đang tải lịch sử…
        </p>
      )}
      {loadError && (
        <p role="alert" className="bg-danger-soft/50 px-4 py-2 text-xs text-danger">
          {loadError}{' '}
          <button className="underline" onClick={() => void loadConversation()}>
            Thử tải lại
          </button>
        </p>
      )}

      {/* Messages thread */}
      <div ref={listRef} onScroll={handleListScroll} className="min-h-0 flex-1 overflow-y-auto px-3.5 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col justify-between py-2">
            <div>
              <p className="mb-2 px-0.5 text-[10.5px] font-semibold tracking-[0.08em] text-ink-4 uppercase">
                Thử nhanh
              </p>
              <div className="space-y-1.5" data-suggestions="">
                {suggestions.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => send(s)}
                    className="block w-full rounded-lg border border-line bg-surface px-3 py-2 text-left text-[12.5px] leading-snug text-ink-2 transition-colors hover:border-accent/40 hover:bg-surface-2 hover:text-ink"
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[86%] rounded-lg rounded-br-sm bg-surface-3 px-3.5 py-2 text-[13px] leading-relaxed whitespace-pre-wrap text-ink">
                    {m.text}
                  </div>
                </div>
              ) : (
                <div key={m.id} className="group">
                  {/* Assistant header + tool badge */}
                  <div className="mb-1.5 flex items-center gap-1.5">
                    <span className="grid size-5 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
                      <Sparkles className="size-3" aria-hidden />
                    </span>
                    <span className="text-[12px] font-semibold text-ink">Trợ lý</span>
                    {m.tool && m.tool !== 'chat' ? (() => {
                      const meta = TOOL_META[m.tool];
                      const ToolIcon = meta.icon;
                      return (
                        <span className="inline-flex items-center gap-1 rounded-full border border-line bg-surface-2 px-2 py-0.5 text-[10.5px] font-medium text-ink-3">
                          <ToolIcon className="size-3 text-accent" />
                          {meta.label}
                        </span>
                      );
                    })() : null}
                    {!m.streaming && m.text ? (
                      <button
                        type="button"
                        title="Sao chép phản hồi"
                        onClick={() => {
                          void navigator.clipboard?.writeText(m.text);
                          setCopiedMsgId(m.id);
                          setTimeout(() => setCopiedMsgId((prev) => (prev === m.id ? null : prev)), 1500);
                        }}
                        className="ml-auto grid size-6 place-items-center rounded text-ink-4 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-surface-2 hover:text-ink"
                      >
                        {copiedMsgId === m.id ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
                      </button>
                    ) : null}
                  </div>

                  {/* Live Activity & Streaming Preview Card (embedded inside the active turn) */}
                  {m.stage && (() => {
                    const isGenPipeline =
                      !m.tool ||
                      m.tool === 'generate_exam' ||
                      m.tool === 'patch_questions' ||
                      m.tool === 'edit_canvas';
                    const activePipelineIdx = stageToPipelineIndex(m.stage);
                    const elapsedSec = m.startedAt ? Math.max(0, Math.floor((Date.now() - m.startedAt) / 1000)) : 0;
                    return (
                      <div
                        className="mb-2 rounded-lg border border-line bg-surface-2/80 p-2.5 text-[12px]"
                        data-ai-progress=""
                      >
                        <p role="status" aria-live="polite" className="flex items-center gap-2 text-ink">
                          <Loader2 aria-hidden className="size-3.5 shrink-0 animate-spin text-accent" />
                          <span className="min-w-0 flex-1 truncate font-medium">
                            {m.status ??
                              (m.stage === 'plan'
                                ? 'Đang đọc yêu cầu và lập kế hoạch…'
                                : m.tool
                                  ? TOOL_META[m.tool].activeLabel
                                  : 'Đang xử lý…')}
                          </span>
                          {m.startedAt ? (
                            <span aria-hidden className="shrink-0 rounded bg-surface px-1.5 py-0.5 tabular-nums text-[10.5px] font-medium text-ink-3">
                              {elapsedSec}s
                            </span>
                          ) : null}
                        </p>

                        {/* Step-by-step live progress checklist */}
                        {isGenPipeline ? (
                          <ol className="mt-2 space-y-1 border-t border-line/60 pt-2 text-[11.5px]">
                            {GENERATION_PIPELINE_STEPS.map((stepLabel, idx) => {
                              const done = idx < activePipelineIdx;
                              const current = idx === activePipelineIdx;
                              return (
                                <li
                                  key={`${m.id}-pipe-${idx}`}
                                  className={cn(
                                    'flex items-center gap-2 transition-colors',
                                    done ? 'text-ok' : current ? 'font-medium text-ink' : 'text-ink-4',
                                  )}
                                >
                                  <span
                                    aria-hidden
                                    className={cn(
                                      'grid size-4 shrink-0 place-items-center rounded-full text-[10px]',
                                      done
                                        ? 'bg-ok/15 text-ok'
                                        : current
                                          ? 'bg-accent-soft text-accent'
                                          : 'bg-surface-3 text-ink-4',
                                    )}
                                  >
                                    {done ? (
                                      <Check className="size-2.5 stroke-[2.75]" />
                                    ) : current ? (
                                      <Loader2 className="size-2.5 animate-spin" />
                                    ) : (
                                      <span className="size-1.5 rounded-full bg-current" />
                                    )}
                                  </span>
                                  <span className="truncate">{stepLabel}</span>
                                </li>
                              );
                            })}
                          </ol>
                        ) : !!m.steps?.length ? (
                          <ol className="mt-2 space-y-1 border-t border-line/60 pt-2 text-[11.5px] text-ink-3">
                            {m.steps.map((label, i) => (
                              <li key={`${m.id}-s${i}`} className="flex items-center gap-2">
                                <span className="grid size-4 shrink-0 place-items-center rounded-full bg-accent-soft text-[10px] font-semibold text-accent">
                                  {i + 1}
                                </span>
                                <span className="truncate">{label}</span>
                              </li>
                            ))}
                          </ol>
                        ) : null}

                        {/* Live streaming preview of drafted sections/questions */}
                        {!!m.preview?.length && (
                          <div className="mt-2 space-y-1 rounded-lg border border-line/80 bg-surface px-2.5 py-2">
                            <div className="flex items-center gap-1.5 text-[10.5px] font-semibold tracking-wide text-ink-4 uppercase">
                              <Wrench className="size-3 text-accent" />
                              <span>Xem trước trực tiếp</span>
                            </div>
                            <ul className="space-y-0.5 text-[11.5px] leading-snug text-ink-2">
                              {m.preview.map((line, i) => (
                                <li
                                  key={`${m.id}-pv-${i}`}
                                  className={cn(
                                    'truncate',
                                    /^(?:PHẦN|PART|SECTION)\s+/i.test(line) ? 'pt-0.5 font-semibold text-ink' : 'pl-2 text-ink-2',
                                  )}
                                >
                                  {line}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Rich Markdown + KaTeX Message Body */}
                  {(m.text || (m.streaming && (!m.stage || m.stage === 'answering' || m.stage === 'reviewing'))) && (
                    <div className="pl-0.5 text-[13px] leading-relaxed text-ink">
                      <div
                        data-ai-message-body=""
                        className="break-words [&_.katex]:text-[0.98em]"
                        dangerouslySetInnerHTML={{ __html: formatAssistantMessageHtml(m.text) }}
                      />
                      {m.streaming && m.text && (
                        <span className="ml-0.5 inline-block h-3.5 w-[2px] animate-pulse bg-accent align-middle" />
                      )}
                    </div>
                  )}

                  {m.imageKey && !m.streaming ? (() => {
                    const src = imagePathForKey(m.imageKey);
                    if (!src) return null;
                    const inserted = m.applied || examContent?.includes(src);
                    return (
                      <div className="mt-2 rounded-lg border border-line bg-surface-2 p-2.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={src} alt="Ảnh minh họa AI" className="mx-auto max-h-80 max-w-full rounded-md bg-white object-contain" />
                        <button
                          type="button"
                          disabled={inserted}
                          onClick={() => {
                            if (inserted || identityRef.current !== identity || selectedRef.current !== conversationId) return;
                            const figure = `<figure class="doc-figure" contenteditable="false" data-rendered="true"><img src="${src}" alt="Ảnh minh họa AI" style="width:65%;max-width:100%;height:auto" /></figure><p><br></p>`;
                            if (onInsertSingleUnit) onInsertSingleUnit(figure);
                            else onApply(figure);
                            setMessages((current) => current.map((item) => item.id === m.id ? { ...item, applied: true } : item));
                            void api(`/api/conversations/${conversationId}/turns/${m.id}`, 'PATCH', { applied: true })
                              .catch((error) => setLoadError(error.message));
                          }}
                          className="mt-2.5 min-h-9 rounded-md bg-accent px-3 text-xs font-semibold text-white hover:bg-accent-hover disabled:bg-ok-soft disabled:text-ok"
                        >
                          {inserted ? 'Đã chèn vào đề' : 'Chèn vào đề'}
                        </button>
                      </div>
                    );
                  })() : null}

                  {/* Follow-up quick action & Regenerate on completed text/review replies */}
                  {!m.streaming &&
                  !m.failed &&
                  !['failed', 'cancelled', 'interrupted'].includes(m.status ?? '') &&
                  !m.payload &&
                  m.text ? (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {m.tool === 'review_exam' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            void send('Hãy sửa toàn bộ các lỗi và điểm chưa ổn vừa đánh giá ở trên vào đề thi.')
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-accent/30 bg-accent-soft/60 px-2.5 py-1 text-[11.5px] font-medium text-accent transition-colors hover:bg-accent hover:text-white disabled:opacity-50"
                        >
                          <FileEdit className="size-3" /> Tự động sửa các lỗi trên vào đề
                        </button>
                      ) : null}
                      {messages.slice(0, messages.findIndex((item) => item.id === m.id)).some((item) => item.role === 'user') ? (
                        <button
                          type="button"
                          disabled={busy || loading}
                          onClick={() => {
                            const index = messages.findIndex((item) => item.id === m.id);
                            const prevPrompt = messages
                              .slice(0, index)
                              .reverse()
                              .find((item) => item.role === 'user')?.text;
                            if (prevPrompt) void send(prevPrompt);
                          }}
                          className="inline-flex items-center gap-1 rounded-md border border-line bg-surface px-2 py-1 text-[11.5px] font-medium text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink disabled:opacity-50"
                        >
                          <RotateCcw className="size-3" /> Tạo lại
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  {/* Advisory warnings */}
                  {!!m.issues?.length && (
                    <p className="mt-1.5 rounded-md bg-warn/10 px-2.5 py-1.5 text-[11.5px] text-warn">
                      Lưu ý: {m.issues.join(' ')}
                    </p>
                  )}

                  {/* Retry button on failed/cancelled turn */}
                  {!m.streaming && (m.failed || ['failed', 'cancelled', 'interrupted'].includes(m.status ?? '')) && (
                    <button
                      type="button"
                      disabled={busy || loading}
                      className="mt-2 inline-flex items-center gap-1 rounded-md border border-line px-2.5 py-1 text-[11.5px] font-medium text-accent hover:bg-surface-2 disabled:opacity-50"
                      onClick={() => {
                        const index = messages.findIndex((item) => item.id === m.id);
                        const prevPrompt = messages
                          .slice(0, index)
                          .reverse()
                          .find((item) => item.role === 'user')?.text;
                        if (prevPrompt) void send(prevPrompt);
                      }}
                    >
                      <RotateCcw className="size-3" /> Thử lại yêu cầu
                    </button>
                  )}

                  {/* Draft Apply Card (only when exam HTML was generated) */}
                  {!m.streaming &&
                    m.payload &&
                    (() => {
                      const isCanvasDraft = Boolean(m.payload.canvasBase);
                      const isSourceDraft = isCanvasDraft && m.tool === 'generate_exam';
                      const clearsCanvas = isCanvasDraft && !m.payload.html.trim();
                      const previewSourceHtml = m.payload.previewHtml || m.payload.html;
                      const rawDraftUnits = isCanvasDraft ? [] : extractDraftUnits(previewSourceHtml);
                      const { units: draftUnits, diffOnly } = m.payload.previewHtml
                        ? { units: rawDraftUnits, diffOnly: true }
                        : filterChangedDraftUnits(rawDraftUnits, examContent);
                      const isExpanded =
                        expandedDraftId === m.id || (expandedDraftId !== `collapsed:${m.id}` && !m.applied);
                      const renderedFullPreview =
                        draftUnits.length === 0 && isExpanded
                          ? sanitizeExamHtml(previewSourceHtml, { renderMath: true })
                          : '';
                      const msgIndex = messages.findIndex((item) => item.id === m.id);
                      const prevPrompt = messages
                        .slice(0, msgIndex)
                        .reverse()
                        .find((item) => item.role === 'user')?.text;
                      const requestedKey = promptRequestsAnswerKey(prevPrompt);
                      const applyDraftToCanvas = () => {
                        if (m.applied || identityRef.current !== identity || selectedRef.current !== conversationId) {
                          return true;
                        }
                        if (
                          m.payload!.canvasBase &&
                          examContentHash(readCanvas?.().content ?? contentRef.current ?? '') !== m.payload!.canvasBase
                        ) {
                          setLoadError(
                            'Canvas đã thay đổi kể từ lúc AI bắt đầu. Bấm Tạo lại để cập nhật bản nháp trước khi áp dụng.',
                          );
                          return false;
                        }
                        if (m.payload!.action === 'replace')
                          onReplace(
                            m.payload!.html,
                            reconcileStructure(m.payload!.html, m.payload!.structure) ?? undefined,
                          );
                        else
                          onApply(
                            m.payload!.html,
                            reconcileStructure(m.payload!.html, m.payload!.structure) ?? undefined,
                          );
                        setMessages((current) =>
                          current.map((item) => (item.id === m.id ? { ...item, applied: true } : item)),
                        );
                        void api(`/api/conversations/${conversationId}/turns/${m.id}`, 'PATCH', {
                          applied: true,
                        }).catch((error) => setLoadError(error.message));
                        return true;
                      };
                      return (
                        <div className="mt-2.5 rounded-lg border border-line bg-surface-2 p-2.5" data-ai-draft-card="">
                          <div className="mb-2 flex items-center justify-between gap-2">
                            <span className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">
                              {isSourceDraft ? 'Xem trước phần trích từ tài liệu'
                                : isCanvasDraft ? 'Xem trước canvas sau khi chỉnh'
                                : diffOnly ? 'Xem trước phần thêm / sửa' : 'Xem trước nội dung AI vừa tạo'}
                              {draftUnits.length > 0 ? ` (${draftUnits.length} câu)` : ''}
                            </span>
                            <button
                              type="button"
                              aria-expanded={isExpanded}
                              onClick={() =>
                                setExpandedDraftId(isExpanded ? `collapsed:${m.id}` : m.id)
                              }
                              className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[11px] font-medium text-ink-3 hover:bg-surface hover:text-ink"
                            >
                              <span>{isExpanded ? 'Thu gọn' : 'Mở xem trước'}</span>
                              <ChevronDown
                                className={cn('size-3.5 transition-transform', isExpanded && 'rotate-180')}
                              />
                            </button>
                          </div>

                          {isExpanded ? (
                            draftUnits.length > 0 ? (
                              <ul className="mb-2.5 max-h-64 space-y-1.5 overflow-y-auto pr-0.5">
                                {draftUnits.map((unit, idx) => (
                                  <li key={`${m.id}-u-${idx}`} className="rounded-md border border-line bg-surface p-2.5">
                                    <div className="mb-1 flex items-center justify-between gap-2">
                                      <span className="text-[11px] font-semibold text-ink-3">{unit.label}</span>
                                      {onInsertSingleUnit ? (
                                        <button
                                          type="button"
                                          onClick={() => onInsertSingleUnit(unit.html)}
                                          className="rounded-sm bg-accent-soft px-1.5 py-0.5 text-[11px] font-semibold text-accent hover:bg-accent hover:text-white"
                                        >
                                          + Chèn riêng
                                        </button>
                                      ) : null}
                                    </div>
                                    <div
                                      className="text-[12px] leading-relaxed text-ink [&_figure]:my-2 [&_figure_svg]:mx-auto [&_figure_svg]:max-h-36 [&_figure_svg]:w-auto [&_p]:mb-1 [&_.doc-grid]:grid [&_.doc-grid]:grid-cols-2 [&_.doc-grid]:gap-1"
                                      dangerouslySetInnerHTML={{ __html: unit.renderedHtml }}
                                    />
                                  </li>
                                ))}
                              </ul>
                            ) : clearsCanvas ? (
                              <p className="mb-2 text-[12px] text-ink-3">Canvas sẽ trống khi áp dụng.</p>
                            ) : renderedFullPreview ? (
                              <div
                                className="mb-2.5 max-h-64 overflow-y-auto rounded-md border border-line bg-surface p-2.5 text-[12px] leading-relaxed text-ink [&_figure]:my-2 [&_figure_svg]:mx-auto [&_figure_svg]:max-h-36 [&_figure_svg]:w-auto [&_p]:mb-1"
                                dangerouslySetInnerHTML={{ __html: renderedFullPreview }}
                              />
                            ) : null
                          ) : null}

                          {requestedKey && !clearsCanvas && onAutoGenerateAnswerKey ? (
                            <div className="mb-2 flex items-start gap-2 rounded-md border border-accent/25 bg-accent-soft/50 px-2.5 py-1.5 text-[11.5px] text-ink-2">
                              <KeyRound className="mt-0.5 size-3.5 shrink-0 text-accent" />
                              <span>
                                Đề thi học sinh luôn được giữ sạch (tách riêng đáp án). Bấm nút bên dưới để tạo luôn tab <strong>Đáp án &amp; Barem</strong>.
                              </span>
                            </div>
                          ) : null}

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                applyDraftToCanvas();
                              }}
                              className={cn(
                                'rounded-lg px-2.5 py-1 text-[12px] font-medium transition-colors',
                                m.applied
                                  ? 'bg-ok/15 text-ok'
                                  : 'bg-accent text-white hover:bg-accent-hover',
                              )}
                            >
                              {m.applied
                                ? '✓ Đã áp dụng'
                                : clearsCanvas ? 'Xóa nội dung đề'
                                  : isSourceDraft ? 'Đưa vào đề'
                                  : isCanvasDraft ? 'Áp dụng chỉnh sửa'
                                : m.payload.action === 'replace'
                                  ? 'Thay vào đề'
                                  : 'Chèn vào đề'}
                            </button>
                            {!clearsCanvas && onAutoGenerateAnswerKey && (requestedKey || m.tool === 'generate_exam') ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => {
                                  const ok = applyDraftToCanvas();
                                  if (!ok) return;
                                  window.setTimeout(() => {
                                    onAutoGenerateAnswerKey({
                                      conversationId,
                                      turnId: m.id,
                                      prompt: prevPrompt || 'Tạo đáp án và barem chi tiết cho đề này',
                                      reasoning: REASONING[level],
                                    });
                                  }, 160);
                                }}
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[12px] font-medium transition-colors disabled:opacity-50',
                                  requestedKey
                                    ? 'border border-accent/40 bg-accent-soft text-accent hover:bg-accent hover:text-white'
                                    : 'border border-line bg-surface text-ink-2 hover:bg-surface-3 hover:text-ink',
                                )}
                              >
                                <KeyRound className="size-3" />
                                {requestedKey ? 'Tạo luôn Đáp án & Barem' : 'Tạo Đáp án'}
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => navigator.clipboard?.writeText(m.payload!.html)}
                              className="rounded-lg border border-line bg-surface px-2 py-1 text-[12px] text-ink-2 hover:bg-surface-3"
                            >
                              Sao chép
                            </button>
                            <button
                              type="button"
                              disabled={busy || loading}
                              onClick={() => {
                                if (prevPrompt) void send(prevPrompt);
                              }}
                              className="ml-auto inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-[12px] text-ink-2 hover:bg-surface-3 hover:text-ink disabled:opacity-50"
                            >
                              <RotateCcw className="size-3" /> Tạo lại
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                </div>
              ),
            )}
          </div>
        )}
      </div>

      {/* Compact Context Strip */}
      <div className="shrink-0 border-t border-line/80 px-3 pt-2 pb-1">
        <div className="flex flex-wrap items-center gap-1.5">
          {examContent?.trim() ? (
            <span className="inline-flex h-6 items-center gap-1 rounded-md border border-line bg-surface-2 px-2 text-[11px] font-medium text-ink-2">
              <span className="size-1.5 rounded-full bg-ok" aria-hidden />
              Đề đang mở
            </span>
          ) : null}
          {selectedSnippet ? (
            <span className="inline-flex h-6 max-w-[170px] items-center gap-1 rounded-md bg-accent-soft px-2 text-[11px] font-medium text-accent">
              <span className="truncate">Đoạn chọn: {selectedSnippet}</span>
              {onClearSelectedSnippet ? (
                <button
                  type="button"
                  aria-label="Bỏ đoạn chọn"
                  onClick={onClearSelectedSnippet}
                  className="hover:text-ink"
                >
                  <X className="size-3" />
                </button>
              ) : null}
            </span>
          ) : null}
          <button
            type="button"
            onClick={onOpenBank}
            className="inline-flex h-6 items-center gap-1 rounded-md border border-dashed border-line-strong px-2 text-[11px] text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
          >
            <Plus className="size-3" /> Kho câu
          </button>
          {selectedLibraryFiles.map((file) => (
            <span
              key={file.id}
              className="inline-flex h-6 max-w-[170px] items-center gap-1 rounded-md bg-ok-soft px-2 text-[11px] font-medium text-ok"
            >
              <FileText className="size-3 shrink-0" />
              <span className="truncate" title={file.fileName}>{file.fileName}</span>
              <button
                type="button"
                aria-label={`Bỏ tài liệu ${file.title}`}
                onClick={() => setSelectedLibraryIds((prev) => prev.filter((id) => id !== file.id))}
                className="hover:text-ink"
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
          {bankNotes.map((note) => (
            <span
              key={note.id}
              className="inline-flex h-6 max-w-[160px] items-center gap-1 rounded-md bg-accent-soft px-2 text-[11px] font-medium text-accent"
            >
              <span className="truncate">{note.label}</span>
              {onRemoveBankNote ? (
                <button
                  type="button"
                  aria-label={`Bỏ ${note.label}`}
                  onClick={() => onRemoveBankNote(note.id)}
                  className="hover:text-ink"
                >
                  <X className="size-3" />
                </button>
              ) : null}
            </span>
          ))}
        </div>
      </div>

      {/* Composer */}
      <div className="relative shrink-0 px-3 pt-1.5 pb-2.5">
        {atMatch && (
          <div className="absolute inset-x-3 bottom-full z-20 mb-1 overflow-hidden rounded-lg border border-line-strong bg-surface p-1 shadow-[var(--shadow-lg)]">
            {atFileMatches.length === 0 ? (
              <button
                type="button"
                onClick={() => {
                  setInput((prev) => prev.replace(/@[^\s@]*$/, '').trimEnd());
                  setFileLibraryOpen(true);
                }}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] text-accent hover:bg-surface-2"
              >
                <span>+ Tải tài liệu mới vào Kho cá nhân…</span>
              </button>
            ) : (
              atFileMatches.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setSelectedLibraryIds((prev) => (prev.includes(f.id) ? prev : [...prev, f.id]));
                    setInput((prev) => prev.replace(/@[^\s@]*$/, '').trimEnd() + (prev.replace(/@[^\s@]*$/, '').trim() ? ' ' : ''));
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] hover:bg-surface-2"
                >
                  <span className="flex min-w-0 items-center gap-1.5 font-medium text-ink">
                    <FileText className="size-3.5 shrink-0 text-accent" />
                    <span className="truncate">{f.title}</span>
                  </span>
                  <span className="shrink-0 text-[11px] text-ink-4">{f.folder}</span>
                </button>
              ))
            )}
          </div>
        )}
        {slashMatches.length > 0 && (
          <div className="absolute inset-x-3 bottom-full z-20 mb-1 overflow-hidden rounded-lg border border-line-strong bg-surface p-1 shadow-[var(--shadow-lg)]">
            {slashMatches.map((item) => (
              <button
                key={item.command}
                type="button"
                onClick={() => setInput(item.prompt)}
                className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] hover:bg-surface-2"
              >
                <span className="truncate font-medium text-ink">{item.label}</span>
                <code className="shrink-0 text-[10.5px] text-accent">{item.command}</code>
              </button>
            ))}
          </div>
        )}
        {pasteToast ? (
          <p role="status" className="mb-1.5 flex items-center gap-1.5 rounded-md bg-accent-soft/70 px-2.5 py-1 text-[11.5px] font-medium text-accent">
            <ImageIcon className="size-3.5 shrink-0" />
            <span>{pasteToast}</span>
          </p>
        ) : null}
        {(ocrBusy || attachedOcr) ? (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-line bg-surface-2 px-2.5 py-1.5 text-[12px] text-ink-2">
            {ocrBusy ? (
              <span className="flex items-center gap-1.5">
                <Loader2 className="size-3.5 animate-spin text-accent" /> Đang đọc ảnh đề thi…
              </span>
            ) : (
              <>
                <div className="flex min-w-0 items-center gap-2">
                  {attachedOcr?.previewUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={attachedOcr.previewUrl}
                      alt="Ảnh vừa đính kèm"
                      className="size-7 shrink-0 rounded border border-line object-cover"
                    />
                  ) : null}
                  <span className="truncate font-medium text-ink">
                    {attachedOcr!.fromClipboard
                      ? `Đã dán ${attachedOcr!.count} ảnh từ clipboard`
                      : `Đã đính kèm nội dung từ ${attachedOcr!.count} ảnh`}
                  </span>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (!attachedOcr) return;
                      onApply(attachedOcr.content);
                      setAttachedOcr(null);
                    }}
                    className="rounded-sm bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent hover:bg-surface-3"
                  >
                    Chèn vào đề
                  </button>
                  <button
                    type="button"
                    aria-label="Xoá ảnh đính kèm"
                    onClick={() => setAttachedOcr(null)}
                    className="text-ink-3 hover:text-ink"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </>
            )}
          </div>
        ) : null}

        <input
          ref={ocrInputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          onChange={(e) => {
            const list = e.target.files ? Array.from(e.target.files) : [];
            e.target.value = '';
            if (list.length) void processOcrFiles(list);
          }}
        />

        <input
          ref={attachmentInputRef}
          type="file"
          accept={`image/*,${LIBRARY_FILE_ACCEPT}`}
          multiple
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            void attachFiles(files);
          }}
        />
        {attachmentBusy ? <p role="status" className="mb-1.5 text-xs text-ink-3">Đang đọc tệp đính kèm…</p> : null}
        {attachmentError ? <p role="alert" className="mb-1.5 text-xs text-danger">{attachmentError}</p> : null}
        <div
          className={cn(
            'rounded-lg border border-line-strong bg-surface p-2.5 shadow-xs transition-colors focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15',
            isDraggingFile && 'border-accent bg-accent-soft',
          )}
          onDragEnter={(e) => {
            if (!e.dataTransfer.types.includes('Files')) return;
            e.preventDefault();
            dragDepth.current += 1;
            setIsDraggingFile(true);
          }}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes('Files')) e.preventDefault();
          }}
          onDragLeave={() => {
            dragDepth.current = Math.max(0, dragDepth.current - 1);
            if (!dragDepth.current) setIsDraggingFile(false);
          }}
          onDrop={(e) => {
            if (!e.dataTransfer.files.length) return;
            e.preventDefault();
            dragDepth.current = 0;
            setIsDraggingFile(false);
            void attachFiles(Array.from(e.dataTransfer.files));
          }}
        >
          <textarea
            ref={composerRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onPaste={(e) => {
              const items = Array.from(e.clipboardData?.items ?? []);
              let imgs = items
                .filter((it) => it.kind === 'file' && it.type.startsWith('image/'))
                .map((it) => it.getAsFile())
                .filter((f): f is File => f !== null);
              if (!imgs.length && e.clipboardData?.files?.length) {
                imgs = Array.from(e.clipboardData.files).filter((f) => f.type.startsWith('image/'));
              }
              if (imgs.length) {
                e.preventDefault();
                void processOcrFiles(imgs, true);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                void send(input);
              }
            }}
            rows={2}
            aria-label="Nhập yêu cầu cho trợ lý AI"
            placeholder={!examContent?.replace(/<[^>]+>/g, '').trim()
              ? 'Mô tả đề cần soạn, dán ảnh (Ctrl+V) hoặc thả ma trận PDF…'
              : 'Hỏi AI, dán ảnh đề (Ctrl+V) hoặc gõ / để chọn lệnh…'}
            className="w-full resize-none bg-transparent text-[13px] leading-relaxed text-ink outline-none placeholder:text-ink-4"
          />
          <div className="mt-1.5 flex items-center gap-1">
            <button
              type="button"
              onClick={onOpenFigure}
              aria-label="Chèn hình vào đề"
              title="Chèn hình vào đề"
              className="grid size-7 place-items-center rounded-lg text-ink-3 transition-colors hover:bg-surface-2 hover:text-ink"
            >
              <ImageIcon className="size-4" />
            </button>
            <Dropdown
              placement="above"
              className="w-40"
              trigger={({ open, toggle }) => (
                <button
                  type="button"
                  aria-expanded={open}
                  disabled={ocrBusy || attachmentBusy}
                  onClick={toggle}
                  className="inline-flex min-h-10 items-center gap-1 rounded-md px-1.5 text-xs font-medium text-ink-2 hover:bg-surface-2 disabled:opacity-50"
                >
                  <Paperclip className="size-4" aria-hidden /> Đính kèm
                </button>
              )}
            >
              {(close) => (
                <>
                  <button type="button" className="block w-full rounded px-2 py-2 text-left text-sm hover:bg-surface-2" onClick={() => {
                    close();
                    attachmentInputRef.current?.click();
                  }}>Từ máy</button>
                  <button type="button" className="block w-full rounded px-2 py-2 text-left text-sm hover:bg-surface-2" onClick={() => {
                    close();
                    if (user) setFileLibraryOpen(true);
                    else openDialog('Đăng nhập để dùng Kho tài liệu cá nhân');
                  }}>Tài liệu đã lưu</button>
                </>
              )}
            </Dropdown>
            <div className="ml-auto flex items-center gap-1.5">
              <select
                aria-label="Mức suy luận"
                value={level}
                onChange={(e) => setLevel(e.target.value as (typeof LEVELS)[number])}
                className="h-7 rounded-lg border border-line bg-surface-2/60 px-2 text-[11.5px] font-medium text-ink-2 outline-none hover:border-line-strong"
              >
                {LEVELS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
              {busy ? (
                <button
                  type="button"
                  aria-label="Dừng yêu cầu"
                  title="Dừng yêu cầu"
                  onClick={() => void cancel().catch((error) => setLoadError(error.message))}
                  className="grid size-11 shrink-0 place-items-center rounded-full bg-danger text-white transition-colors hover:bg-danger/90 sm:size-7"
                >
                  <Square className="size-3 fill-current" />
                </button>
              ) : (
                <button
                  type="button"
                  aria-label="Gửi"
                  onClick={() => void send(input)}
                  disabled={(!input.trim() && !attachedOcr) || loading || !conversationId || ocrBusy || attachmentBusy}
                  className={cn(
                    'grid size-11 shrink-0 place-items-center rounded-full bg-accent text-white transition-colors hover:bg-accent-hover disabled:bg-line-strong sm:size-7',
                  )}
                >
                  <ArrowUp className="size-4" />
                </button>
              )}
            </div>
          </div>
        </div>
        <p className="mt-1.5 text-center text-[10.5px] text-ink-4">
          {level === 'Nhanh'
            ? 'Mức Nhanh tiết kiệm credit · '
            : level === 'Kỹ'
              ? 'Mức Kỹ suy luận sâu (tốn nhiều credit hơn) · '
              : ''}
          Trợ lý AI có thể mắc sai sót. Hãy kiểm tra kỹ nội dung nhé.
        </p>
      </div>
      <FileLibraryDialog
        open={fileLibraryOpen}
        onClose={() => setFileLibraryOpen(false)}
        selectedIds={selectedLibraryIds}
        onChangeSelected={setSelectedLibraryIds}
        onFilesUpdated={updateLibraryFiles}
        onLibraryChanged={onLibraryFilesChanged}
      />
    </aside>
  );
}
