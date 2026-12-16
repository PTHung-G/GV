'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Bold,
  Check,
  GitCompareArrows,
  GripHorizontal,
  HelpCircle,
  Highlighter,
  Italic,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Sigma,
  Sparkles,
  Underline,
  X,
} from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { renderMathInHtml } from '@/lib/math';
import { sanitize } from '@/lib/editor-model';
import { buildVisualDiffHtml } from '@/lib/text-diff';
import { useDraggableOffset } from '@/lib/use-draggable-offset';
import { cn } from '@/lib/utils';

export type InlineAiTarget = {
  html: string;
  text: string;
  wordCount: number;
  initialInstruction?: string;
  referenceText?: string;
  top: number;
  left: number;
  range?: Range;
  blockEl?: HTMLElement;
  /** Complete set of contiguous blocks when targeting a multi-block Question Unit. */
  unitBlocks?: HTMLElement[];
  /** Human-readable scope label shown in the popover (e.g. "Khối Câu 4" or "2 câu (Câu 3 – Câu 4)"). */
  scopeLabel?: string;
};

type PresetCommand = {
  id: string;
  group: 'Biến đổi câu hỏi' | 'Lời giải & Chuẩn hóa';
  label: string;
  instruction: string;
};

export const INLINE_AI_PRESETS: PresetCommand[] = [
  {
    id: 'swap-numbers',
    group: 'Biến đổi câu hỏi',
    label: 'Đổi số liệu tương đương',
    instruction: 'Đổi số liệu và biểu thức nhưng giữ nguyên dạng toán, độ khó và cấu trúc câu hỏi.',
  },
  {
    id: 'harder',
    group: 'Biến đổi câu hỏi',
    label: 'Tăng độ khó (Vận dụng / VDC)',
    instruction: 'Tăng độ khó câu hỏi lên mức Vận dụng hoặc Vận dụng cao (thêm tham số hoặc bước suy luận).',
  },
  {
    id: 'easier',
    group: 'Biến đổi câu hỏi',
    label: 'Giảm độ khó (Nhận biết / Thông hiểu)',
    instruction: 'Đơn giản hóa số liệu và diễn đạt để đưa câu hỏi về mức Nhận biết / Thông hiểu.',
  },
  {
    id: 'to-mc',
    group: 'Biến đổi câu hỏi',
    label: 'Chuyển sang Trắc nghiệm 4 lựa chọn (A–D)',
    instruction: 'Chuyển nội dung này thành câu hỏi trắc nghiệm 4 lựa chọn A, B, C, D rõ ràng (dùng .doc-grid).',
  },
  {
    id: 'to-tf',
    group: 'Biến đổi câu hỏi',
    label: 'Chuyển sang Đúng/Sai 4 ý (THPT 2025)',
    instruction: 'Chuyển nội dung này thành câu trắc nghiệm Đúng/Sai gồm 4 ý a), b), c), d) chuẩn THPT 2025.',
  },
  {
    id: 'to-short',
    group: 'Biến đổi câu hỏi',
    label: 'Chuyển sang Trả lời ngắn (THPT 2025)',
    instruction: 'Chuyển câu hỏi sang dạng trả lời ngắn chuẩn THPT 2025 yêu cầu kết quả là một giá trị số.',
  },
  {
    id: 'add-solution',
    group: 'Lời giải & Chuẩn hóa',
    label: 'Viết lời giải & thang điểm chi tiết',
    instruction: 'Giữ câu hỏi và viết thêm lời giải chi tiết kèm phân bổ thang điểm từng bước.',
  },
  {
    id: 'polish',
    group: 'Lời giải & Chuẩn hóa',
    label: 'Chuẩn hóa diễn đạt & ký hiệu toán',
    instruction: 'Chuẩn hóa câu chữ tiếng Việt sư phạm và định dạng lại toàn bộ công thức bằng $...$.',
  },
];

const INLINE_ASK_PRESETS = [
  'Giải chi tiết từng bước câu này và kết luận đáp án đúng.',
  'Kiểm tra xem dữ kiện, điều kiện xác định và các phương án đã chuẩn xác chưa.',
  'Học sinh thường mắc sai lầm hoặc bẫy nào ở câu hỏi này?',
  'Câu hỏi này thuộc mức độ nhận thức nào và kiểm tra đơn vị kiến thức gì?',
] as const;

function serializeTargetHtml(range: Range): string {
  const fragment = range.cloneContents();
  const box = document.createElement('div');
  box.appendChild(fragment);
  for (const el of Array.from(box.querySelectorAll<HTMLElement>('span.doc-math'))) {
    if (el.dataset.latex) el.outerHTML = el.dataset.latex;
  }
  return box.innerHTML.trim();
}

function serializeBlockHtml(block: HTMLElement): string {
  const clone = block.cloneNode(true) as HTMLElement;
  clone.removeAttribute('data-sdt-block');
  for (const sub of Array.from(clone.querySelectorAll('[data-sdt-block]'))) {
    sub.removeAttribute('data-sdt-block');
  }
  for (const el of Array.from(clone.querySelectorAll<HTMLElement>('span.doc-math'))) {
    if (el.dataset.latex) el.outerHTML = el.dataset.latex;
  }
  return clone.outerHTML;
}

const QUESTION_START_RE = /^((?:Câu|Bài)\s+\d+)/i;

function isQuestionStartBlock(el: HTMLElement): boolean {
  const txt = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  return QUESTION_START_RE.test(txt);
}

function isSectionOrBoundaryBlock(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (tag === 'H1' || tag === 'H2' || tag === 'H3') return true;
  if (el.classList.contains('doc-header') || el.classList.contains('page-break')) return true;
  const txt = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
  if (/^(?:(?:PHẦN|Phần|SECTION)\s+(?:[IVXLC\d]+|[A-Z])|(?:PART|Part|Section)\s+(?:[IVXLC\d]+|[A-Z]))(?=[.:–—-]|\s|$)/u.test(txt)) return true;
  if (/^[-–—−_=\s]*(?:HẾT|(?:THE\s+)?END)[-–—−_=\s]*$/i.test(txt) || /^Thí sinh không được sử dụng tài liệu/i.test(txt)) return true;
  if (/^Họ và tên thí sinh/i.test(txt)) return true;
  return false;
}

function topLevelBlockInSurface(surface: HTMLElement, node: Node | null): HTMLElement | null {
  let el: HTMLElement | null =
    node && node.nodeType === Node.ELEMENT_NODE ? (node as HTMLElement) : (node?.parentElement ?? null);
  while (el && el.parentElement !== surface) {
    el = el.parentElement;
  }
  if (!el || el.hasAttribute('data-page-spacer')) return null;
  return el;
}

/**
 * Expands any partial highlight or caret block inside `#doc-surface` into the
 * complete contiguous Question Block(s) (stem + options `.doc-grid`/`.doc-tf-list` + figures),
 * so AI rewrites replace whole question units cleanly without leaving broken fragments.
 */
function expandToQuestionUnitBlocks(
  surface: HTMLElement,
  anchor: { range?: Range; blockEl?: HTMLElement },
): { blocks: HTMLElement[]; scopeLabel: string } | null {
  const allBlocks = Array.from(surface.children).filter(
    (c): c is HTMLElement => c instanceof HTMLElement && !c.hasAttribute('data-page-spacer'),
  );
  if (!allBlocks.length) return null;

  let startIdx = -1;
  let endIdx = -1;

  if (anchor.blockEl) {
    const idx = allBlocks.indexOf(anchor.blockEl);
    if (idx >= 0) {
      startIdx = idx;
      endIdx = idx;
    }
  } else if (anchor.range) {
    const startBlock = topLevelBlockInSurface(surface, anchor.range.startContainer);
    const endBlock = topLevelBlockInSurface(surface, anchor.range.endContainer);
    if (startBlock && endBlock) {
      const a = allBlocks.indexOf(startBlock);
      const b = allBlocks.indexOf(endBlock);
      if (a >= 0 && b >= 0) {
        startIdx = Math.min(a, b);
        endIdx = Math.max(a, b);
      }
    }
  }

  if (startIdx < 0 || endIdx < 0) return null;

  // Expand backward to the start of the question if selection began inside options/sub-items
  if (!isQuestionStartBlock(allBlocks[startIdx]) && !isSectionOrBoundaryBlock(allBlocks[startIdx])) {
    let cursor = startIdx - 1;
    while (cursor >= 0 && !isSectionOrBoundaryBlock(allBlocks[cursor])) {
      if (isQuestionStartBlock(allBlocks[cursor])) {
        startIdx = cursor;
        break;
      }
      cursor -= 1;
    }
  }

  // Expand forward to include all continuation blocks (options, figures, sub-items) of the last touched question
  const touchesQuestion =
    isQuestionStartBlock(allBlocks[startIdx]) ||
    allBlocks.slice(startIdx, endIdx + 1).some((b) => isQuestionStartBlock(b));

  if (touchesQuestion && !isSectionOrBoundaryBlock(allBlocks[endIdx])) {
    let cursor = endIdx + 1;
    while (
      cursor < allBlocks.length &&
      !isQuestionStartBlock(allBlocks[cursor]) &&
      !isSectionOrBoundaryBlock(allBlocks[cursor])
    ) {
      const txt = (allBlocks[cursor].textContent ?? '').trim();
      const hasMedia = !!allBlocks[cursor].querySelector('svg, img, table, figure');
      if (!txt && !hasMedia) break;
      endIdx = cursor;
      cursor += 1;
    }
  }

  const blocks = allBlocks.slice(startIdx, endIdx + 1);
  const questionLabels = blocks
    .map((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim().match(QUESTION_START_RE)?.[1])
    .filter((v): v is string => Boolean(v));

  let scopeLabel = blocks.length > 1 ? `Khối ${blocks.length} đoạn` : 'Khối đang chọn';
  if (questionLabels.length === 1) {
    scopeLabel = `Khối ${questionLabels[0]}`;
  } else if (questionLabels.length > 1) {
    scopeLabel = `${questionLabels.length} câu (${questionLabels[0]} – ${questionLabels[questionLabels.length - 1]})`;
  }

  return { blocks, scopeLabel };
}

export function InlineAiMenu({
  surfaceRef,
  sheetRef,
  zoom = 100,
  examTitle,
  aiInstructions,
  externalTarget,
  onClearExternalTarget,
  onFormat,
  onInsertMath,
  onAskInChat,
  onApplyEdit,
}: {
  surfaceRef: RefObject<HTMLDivElement | null>;
  sheetRef?: RefObject<HTMLDivElement | null>;
  zoom?: number;
  examTitle: string;
  aiInstructions?: string;
  externalTarget: InlineAiTarget | null;
  onClearExternalTarget: () => void;
  onFormat: (cmd: 'bold' | 'italic' | 'underline' | 'hiliteColor', val?: string) => void;
  onInsertMath: () => void;
  onAskInChat: (selectedText: string) => void;
  onApplyEdit: (params: {
    target: InlineAiTarget;
    newHtml: string;
    mode: 'replace' | 'insert-after';
  }) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [selectionBar, setSelectionBar] = useState<InlineAiTarget | null>(null);
  const [aiTarget, setAiTarget] = useState<InlineAiTarget | null>(null);
  const { offset: dragOffset, onDragStart: onDragPopoverStart } = useDraggableOffset(aiTarget);
  const [mode, setMode] = useState<'edit' | 'ask'>('edit');
  const [highlightBox, setHighlightBox] = useState<{
    top: number;
    left: number;
    width: number;
    height: number;
  } | null>(null);
  const [instruction, setInstruction] = useState('');
  const [lastInstruction, setLastInstruction] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ html: string; summary: string } | null>(null);
  const [askAnswerHtml, setAskAnswerHtml] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<'clean' | 'diff'>('clean');
  const [minimized, setMinimized] = useState(false);
  const [popoverTop, setPopoverTop] = useState<number | null>(null);

  const barRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const pillRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Re-clamp popover vertical position whenever its content height changes so the bottom buttons are never clipped off-screen.
  useEffect(() => {
    if (!aiTarget || minimized) {
      setPopoverTop(null);
      return;
    }
    const clamp = () => {
      const el = popoverRef.current;
      const height = el ? el.offsetHeight : 410;
      const next = Math.max(56, Math.min(aiTarget.top, window.innerHeight - height - 16));
      setPopoverTop(next);
    };
    const raf = requestAnimationFrame(clamp);
    window.addEventListener('resize', clamp);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', clamp);
    };
  }, [aiTarget, minimized, result, askAnswerHtml, error, busy, mode, previewMode]);

  useEffect(() => {
    if (!externalTarget) return;
    setSelectionBar(null);
    setAiTarget(externalTarget);
    setMinimized(false);
    setMode('edit');
    setResult(null);
    setAskAnswerHtml(null);
    setPreviewMode('clean');
    setError('');
    setInstruction(externalTarget.initialInstruction ?? '');
  }, [externalTarget]);

  // Keep a persistent Jenni-style translucent blue highlight box locked inside `.doc-sheet`
  useEffect(() => {
    if (!aiTarget) {
      setHighlightBox(null);
      return;
    }
    const updateHighlight = () => {
      const sheet = sheetRef?.current;
      const scale = sheet ? Math.max(0.25, zoom / 100) : 1;
      const sheetRect = sheet ? sheet.getBoundingClientRect() : null;
      const toBox = (top: number, left: number, right: number, bottom: number) => {
        if (sheetRect) {
          return {
            top: (top - sheetRect.top) / scale - 3,
            left: (left - sheetRect.left) / scale - 4,
            width: Math.max(24, (right - left) / scale + 8),
            height: Math.max(20, (bottom - top) / scale + 6),
          };
        }
        return {
          top: top - 3,
          left: left - 4,
          width: Math.max(24, right - left + 8),
          height: Math.max(20, bottom - top + 6),
        };
      };

      const validUnit = (aiTarget.unitBlocks ?? []).filter((b) => b.isConnected);
      if (validUnit.length > 0) {
        const first = validUnit[0].getBoundingClientRect();
        const last = validUnit[validUnit.length - 1].getBoundingClientRect();
        const minLeft = Math.min(...validUnit.map((b) => b.getBoundingClientRect().left));
        const maxRight = Math.max(...validUnit.map((b) => b.getBoundingClientRect().right));
        setHighlightBox(toBox(first.top, minLeft, maxRight, last.bottom));
        return;
      }
      if (aiTarget.blockEl && aiTarget.blockEl.isConnected) {
        const r = aiTarget.blockEl.getBoundingClientRect();
        setHighlightBox(toBox(r.top, r.left, r.right, r.bottom));
        return;
      }
      if (aiTarget.range) {
        const r = aiTarget.range.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          setHighlightBox(toBox(r.top, r.left, r.right, r.bottom));
          return;
        }
      }
      setHighlightBox(null);
    };

    updateHighlight();
    if (sheetRef?.current) {
      window.addEventListener('resize', updateHighlight);
      return () => window.removeEventListener('resize', updateHighlight);
    }
    window.addEventListener('scroll', updateHighlight, true);
    window.addEventListener('resize', updateHighlight);
    return () => {
      window.removeEventListener('scroll', updateHighlight, true);
      window.removeEventListener('resize', updateHighlight);
    };
  }, [aiTarget, sheetRef, zoom]);

  const readCurrentSelection = useCallback((): InlineAiTarget | null => {
    const surface = surfaceRef.current;
    const sel = window.getSelection();
    if (!surface || !sel || !sel.rangeCount || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0);
    if (!surface.contains(range.commonAncestorContainer)) return null;
    const html = serializeTargetHtml(range);
    const text = sel.toString().replace(/\s+/g, ' ').trim() || html.replace(/<[^>]+>/g, ' ').trim();
    if (text.length < 1 && html.length < 2) return null;
    const rect = range.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return null;
    return {
      html,
      text,
      wordCount: Math.max(1, text.split(/\s+/).filter(Boolean).length),
      top: Math.max(12, rect.top - 48),
      left: Math.max(12, Math.min(rect.left, window.innerWidth - 420)),
      range: range.cloneRange(),
    };
  }, [surfaceRef]);

  const expandTargetForAi = useCallback(
    (rawTarget: InlineAiTarget): InlineAiTarget => {
      const surface = surfaceRef.current;
      if (!surface) return rawTarget;
      const expanded = expandToQuestionUnitBlocks(surface, {
        range: rawTarget.range,
        blockEl: rawTarget.blockEl,
      });
      if (!expanded || !expanded.blocks.length) return rawTarget;
      const html = expanded.blocks.map(serializeBlockHtml).join('\n');
      const text = expanded.blocks
        .map((b) => (b.textContent ?? '').replace(/\s+/g, ' ').trim())
        .filter(Boolean)
        .join('\n');
      const lastRect = expanded.blocks[expanded.blocks.length - 1].getBoundingClientRect();
      const firstRect = expanded.blocks[0].getBoundingClientRect();
      return {
        ...rawTarget,
        html,
        text,
        wordCount: Math.max(1, text.split(/\s+/).filter(Boolean).length),
        unitBlocks: expanded.blocks,
        blockEl: expanded.blocks.length === 1 ? expanded.blocks[0] : undefined,
        scopeLabel: expanded.scopeLabel,
        top: Math.min(lastRect.bottom + 8, window.innerHeight - 380),
        left: Math.max(12, Math.min(firstRect.left, window.innerWidth - 428)),
      };
    },
    [surfaceRef],
  );

  const readCurrentBlockAtCaret = useCallback((): InlineAiTarget | null => {
    const surface = surfaceRef.current;
    const sel = window.getSelection();
    if (!surface || !sel || !sel.rangeCount) return null;
    const range = sel.getRangeAt(0);
    if (!surface.contains(range.startContainer)) return null;
    const node = topLevelBlockInSurface(surface, range.startContainer);
    if (!node) return null;
    const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!text) return null;
    const rect = node.getBoundingClientRect();
    return expandTargetForAi({
      html: serializeBlockHtml(node),
      text,
      wordCount: text.split(/\s+/).filter(Boolean).length,
      top: Math.min(rect.bottom + 8, window.innerHeight - 360),
      left: Math.max(12, Math.min(rect.left, window.innerWidth - 420)),
      blockEl: node,
    });
  }, [expandTargetForAi, surfaceRef]);

  const closePopover = useCallback(() => {
    setAiTarget(null);
    setMinimized(false);
    setResult(null);
    setAskAnswerHtml(null);
    setPreviewMode('clean');
    setError('');
    setBusy(false);
    onClearExternalTarget();
  }, [onClearExternalTarget]);

  const dismissOrMinimize = useCallback(() => {
    if (busy || result || askAnswerHtml || error) {
      setMinimized(true);
    } else {
      closePopover();
    }
  }, [askAnswerHtml, busy, closePopover, error, result]);

  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface) return;

    const syncSelection = () => {
      if (aiTarget) return;
      const next = readCurrentSelection();
      setSelectionBar(next);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'j') {
        e.preventDefault();
        const raw = readCurrentSelection();
        const target = raw ? expandTargetForAi(raw) : readCurrentBlockAtCaret();
        if (!target) return;
        setSelectionBar(null);
        setAiTarget(target);
        setMinimized(false);
        setResult(null);
        setAskAnswerHtml(null);
        setPreviewMode('clean');
        setError('');
      }
    };

    const onDocDown = (e: MouseEvent) => {
      const node = e.target as Node | null;
      if (!node) return;
      if (
        barRef.current?.contains(node) ||
        popoverRef.current?.contains(node) ||
        pillRef.current?.contains(node)
      ) {
        return;
      }
      if (aiTarget && !minimized) {
        dismissOrMinimize();
      }
      if (!surface.contains(node)) {
        setSelectionBar(null);
      }
    };

    surface.addEventListener('mouseup', syncSelection);
    surface.addEventListener('keyup', syncSelection);
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onDocDown);
    return () => {
      surface.removeEventListener('mouseup', syncSelection);
      surface.removeEventListener('keyup', syncSelection);
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onDocDown);
    };
  }, [
    aiTarget,
    askAnswerHtml,
    busy,
    closePopover,
    error,
    expandTargetForAi,
    minimized,
    readCurrentBlockAtCaret,
    readCurrentSelection,
    result,
    surfaceRef,
  ]);

  const runAsk = async (questionText: string) => {
    if (!aiTarget || !questionText.trim() || busy) return;
    setBusy(true);
    setError('');
    setLastInstruction(questionText.trim());
    try {
      const res = await fetch(basePath('/api/editor/inline-ai'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'ask',
          instruction: questionText.trim(),
          selectedHtml: aiTarget.html,
          examTitle,
        }),
      });
      const json = (await res.json()) as { answerHtml?: string; error?: string };
      if (!res.ok || !json.answerHtml) {
        throw new Error(json.error ?? 'Không trả lời được câu hỏi lúc này.');
      }
      setAskAnswerHtml(json.answerHtml);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi kết nối AI.');
    } finally {
      setBusy(false);
    }
  };

  const runEdit = async (promptText: string) => {
    if (!aiTarget || !promptText.trim() || busy) return;
    setBusy(true);
    setError('');
    setLastInstruction(promptText.trim());
    try {
      const res = await fetch(basePath('/api/editor/inline-ai'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'edit',
          instruction: promptText.trim(),
          selectedHtml: aiTarget.html,
          examTitle,
          contextNotes: [aiTarget.referenceText, aiInstructions].filter(Boolean),
        }),
      });
      const json = (await res.json()) as { html?: string; summary?: string; error?: string };
      if (!res.ok || !json.html) {
        throw new Error(json.error ?? 'Không xử lý được yêu cầu sửa với AI.');
      }
      let previewHtml=json.html;
      // The surrounding illustration belongs to the passage, outside the replacement range.
      // Keep newly requested artwork, but don't duplicate a shared figure when rewriting text.
      const sharedFigure=aiTarget.referenceText?.includes('[Hình ') && !/<(?:svg|figure|img)\b/i.test(aiTarget.html);
      const requestsArtwork=/(?:vẽ|thêm|tạo|chỉnh|sửa|đổi)\s+(?:lại\s+|mới\s+)?(?:hình|ảnh|đồ thị)|(?:draw|add|replace)\s+(?:a |the )?(?:figure|image|diagram)/iu.test(promptText);
      if(sharedFigure && !requestsArtwork){
        const cleaned=document.createElement('template');cleaned.innerHTML=previewHtml;
        cleaned.content.querySelectorAll('figure,svg,img').forEach(el=>el.remove());
        previewHtml=cleaned.innerHTML;
        if(!cleaned.content.textContent?.trim())throw Error('Bản sửa chỉ có hình ảnh. Hãy yêu cầu AI sửa phần chữ của câu.');
      }
      setResult({ html: previewHtml, summary: json.summary ?? 'Đã chỉnh sửa theo yêu cầu.' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi kết nối AI.');
    } finally {
      setBusy(false);
    }
  };

  const renderedResultHtml = useMemo(() => {
    if (!result?.html) return '';
    return renderMathInHtml(sanitize(result.html));
  }, [result?.html]);

  const renderedAskHtml = useMemo(() => {
    if (!askAnswerHtml) return '';
    return renderMathInHtml(sanitize(askAnswerHtml));
  }, [askAnswerHtml]);

  const visualDiff = useMemo(() => {
    if (!result?.html || !aiTarget?.html) return null;
    return buildVisualDiffHtml(aiTarget.html, sanitize(result.html));
  }, [aiTarget?.html, result?.html]);

  if (!mounted) return null;

  const hasReadyResult = Boolean(result || askAnswerHtml);
  const reopenFromHighlight = () => {
    if (highlightBox && aiTarget) {
      setAiTarget((prev) =>
        prev
          ? {
              ...prev,
              top: Math.max(56, Math.min(highlightBox.top + highlightBox.height + 8, window.innerHeight - 410)),
              left: Math.max(12, Math.min(highlightBox.left, window.innerWidth - 428)),
            }
          : prev,
      );
    }
    setMinimized(false);
  };

  return (
    <>
      {/* Persistent Target Highlight Overlay: locked to `.doc-sheet` so it never drifts on scroll */}
      {aiTarget && highlightBox
        ? createPortal(
            <>
              <div
                aria-hidden
                data-inline-ai-highlight=""
                style={{
                  position: sheetRef?.current ? 'absolute' : 'fixed',
                  top: highlightBox.top,
                  left: highlightBox.left,
                  width: highlightBox.width,
                  height: highlightBox.height,
                }}
                className={cn(
                  'no-print pointer-events-none z-20 rounded-md transition-colors',
                  busy
                    ? 'animate-pulse bg-accent/10 ring-1 ring-accent/55'
                    : hasReadyResult
                      ? 'bg-ok/10 ring-2 ring-ok/70'
                      : error
                        ? 'bg-danger/10 ring-1 ring-danger/55'
                        : 'bg-accent/10 ring-1 ring-accent/35',
                )}
              />
              {minimized ? (
                <div
                  ref={pillRef}
                  data-inline-ai-status-pill=""
                  style={
                    sheetRef?.current
                      ? {
                          position: 'absolute',
                          top: Math.max(8, highlightBox.top - 15),
                          left: Math.max(12, highlightBox.left + highlightBox.width - 210),
                        }
                      : {
                          position: 'fixed',
                          top: Math.max(52, highlightBox.top - 15),
                          left: Math.max(
                            12,
                            Math.min(highlightBox.left + highlightBox.width - 210, window.innerWidth - 224),
                          ),
                        }
                  }
                  className="no-print pointer-events-auto z-30 flex items-center gap-1"
                >
                  <button
                    type="button"
                    onClick={reopenFromHighlight}
                    className={cn(
                      'inline-flex h-7 items-center gap-1.5 rounded-full px-3 text-[11.5px] font-semibold shadow-[var(--shadow-md)] transition-transform hover:scale-[1.02]',
                      busy
                        ? 'bg-accent text-white'
                        : hasReadyResult
                          ? 'bg-ok text-white'
                          : 'bg-danger text-white',
                    )}
                  >
                    {busy ? (
                      <>
                        <Loader2 className="size-3 animate-spin" />
                        <span>AI đang xử lý…</span>
                      </>
                    ) : hasReadyResult ? (
                      <>
                        <Check className="size-3.5" />
                        <span>AI đã xong · Bấm để xem</span>
                      </>
                    ) : (
                      <span>Lỗi AI · Bấm thử lại</span>
                    )}
                  </button>
                  {!busy ? (
                    <button
                      type="button"
                      aria-label="Bỏ kết quả AI"
                      title="Đóng"
                      onClick={closePopover}
                      className="grid size-6 place-items-center rounded-full border border-line bg-surface text-ink-3 shadow-[var(--shadow-sm)] hover:bg-surface-2 hover:text-ink"
                    >
                      <X className="size-3" />
                    </button>
                  ) : null}
                </div>
              ) : null}
            </>,
            sheetRef?.current ?? document.body,
          )
        : null}

      {selectionBar && !aiTarget
        ? createPortal(
            <div
              ref={barRef}
              data-selection-toolbar=""
              className="no-print fixed z-50 flex items-center gap-0.5 rounded-lg border border-line-strong bg-surface p-1 shadow-[var(--shadow-lg)]"
              style={{ top: selectionBar.top, left: selectionBar.left }}
              onMouseDown={(e) => e.preventDefault()}
            >
              <button
                type="button"
                aria-label="In đậm đoạn chọn"
                onClick={() => onFormat('bold')}
                className="grid size-7 place-items-center rounded-sm text-ink-2 hover:bg-surface-3 hover:text-ink"
              >
                <Bold className="size-3.5" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="In nghiêng đoạn chọn"
                onClick={() => onFormat('italic')}
                className="grid size-7 place-items-center rounded-sm text-ink-2 hover:bg-surface-3 hover:text-ink"
              >
                <Italic className="size-3.5" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="Gạch chân đoạn chọn"
                onClick={() => onFormat('underline')}
                className="grid size-7 place-items-center rounded-sm text-ink-2 hover:bg-surface-3 hover:text-ink"
              >
                <Underline className="size-3.5" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="Tô sáng đoạn chọn"
                onClick={() => onFormat('hiliteColor', '#fdecc8')}
                className="grid size-7 place-items-center rounded-sm text-ink-2 hover:bg-surface-3 hover:text-ink"
              >
                <Highlighter className="size-3.5" aria-hidden />
              </button>
              <button
                type="button"
                aria-label="Chèn công thức toán"
                onClick={() => {
                  setSelectionBar(null);
                  onInsertMath();
                }}
                className="grid size-7 place-items-center rounded-sm text-ink-2 hover:bg-surface-3 hover:text-ink"
              >
                <Sigma className="size-3.5" aria-hidden />
              </button>

              <span aria-hidden className="mx-1 h-4 w-px bg-line" />

              <button
                type="button"
                onClick={() => {
                  setMode('edit');
                  setAiTarget(expandTargetForAi(selectionBar));
                  setSelectionBar(null);
                  setResult(null);
                  setAskAnswerHtml(null);
                  setPreviewMode('clean');
                  setError('');
                }}
                className="inline-flex h-7 items-center gap-1 rounded-md bg-accent-soft px-2 text-[12px] font-semibold text-accent transition-colors hover:bg-accent hover:text-white"
              >
                <Sparkles className="size-3.5" aria-hidden />
                Sửa với AI
                <kbd className="ml-0.5 hidden rounded-sm border border-line bg-surface px-1 text-[10px] font-normal text-ink-3 sm:inline">
                  Ctrl+J
                </kbd>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('ask');
                  setAiTarget(expandTargetForAi(selectionBar));
                  setSelectionBar(null);
                  setResult(null);
                  setAskAnswerHtml(null);
                  setError('');
                }}
                className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-semibold text-ink hover:bg-surface-3"
              >
                <HelpCircle className="size-3.5 text-accent" aria-hidden />
                Hỏi AI
              </button>

              <button
                type="button"
                onClick={() => {
                  const expanded = expandTargetForAi(selectionBar);
                  onAskInChat(expanded.html || expanded.text);
                  setSelectionBar(null);
                }}
                className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink"
              >
                <MessageSquarePlus className="size-3.5" aria-hidden />
                Gửi qua Chat
              </button>

              <span className="px-2 text-[11px] text-ink-4">{selectionBar.wordCount} từ</span>
            </div>,
            document.body,
          )
        : null}

      {aiTarget && !minimized
        ? createPortal(
            <div
              ref={popoverRef}
              data-inline-ai-popover=""
              role="dialog"
              aria-label="Sửa với AI"
              className="no-print fixed z-50 w-[416px] max-w-[calc(100vw-24px)] overflow-y-auto rounded-lg border border-line-strong bg-surface p-3 shadow-[var(--shadow-lg)]"
              style={{
                top: popoverTop ?? Math.max(12, Math.min(aiTarget.top, window.innerHeight - 410)),
                left: Math.max(12, Math.min(aiTarget.left, window.innerWidth - 428)),
                maxHeight: 'calc(100dvh - 24px)',
                transform: `translate3d(${dragOffset.x}px, ${dragOffset.y}px, 0)`,
              }}
            >
              <div
                onPointerDown={onDragPopoverStart}
                title="Kéo để di chuyển hộp thoại"
                className="flex cursor-grab items-center justify-between gap-2 pb-2 select-none active:cursor-grabbing"
              >
                <div className="flex items-center gap-1 rounded-md bg-surface-2 p-0.5 text-[11.5px]">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('edit');
                      setError('');
                    }}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-sm px-2 py-0.5 font-semibold transition-colors',
                      mode === 'edit'
                        ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                        : 'text-ink-3 hover:text-ink',
                    )}
                  >
                    <Sparkles className="size-3 text-accent" aria-hidden />
                    Sửa với AI
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('ask');
                      setError('');
                    }}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-sm px-2 py-0.5 font-semibold transition-colors',
                      mode === 'ask'
                        ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                        : 'text-ink-3 hover:text-ink',
                    )}
                  >
                    <HelpCircle className="size-3 text-accent" aria-hidden />
                    Hỏi &amp; Giải thích
                  </button>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="max-w-[140px] truncate rounded-sm bg-accent-soft px-1.5 py-0.5 text-[10.5px] font-medium text-accent">
                    {aiTarget.scopeLabel ?? `${aiTarget.wordCount} từ`}
                  </span>
                  <GripHorizontal className="size-3.5 shrink-0 text-ink-4" aria-hidden />
                  <button
                    type="button"
                    aria-label={busy || result || askAnswerHtml || error ? 'Thu gọn sửa với AI' : 'Đóng sửa với AI'}
                    title={busy || result || askAnswerHtml || error ? 'Ẩn xuống (vẫn giữ tiến trình AI)' : 'Đóng'}
                    onClick={dismissOrMinimize}
                    className="grid size-6 place-items-center rounded-sm text-ink-3 hover:bg-surface-3 hover:text-ink"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5 rounded-md border border-line-strong bg-surface-2 px-2.5 py-1.5 focus-within:border-accent focus-within:bg-surface">
                <input
                  value={instruction}
                  spellCheck={false}
                  onChange={(e) => setInstruction(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && instruction.trim()) {
                      e.preventDefault();
                      if (mode === 'ask') void runAsk(instruction);
                      else void runEdit(instruction);
                    } else if (e.key === 'Escape') {
                      dismissOrMinimize();
                    }
                  }}
                  aria-label={
                    mode === 'ask'
                      ? 'Đặt câu hỏi cho AI về đoạn chọn'
                      : 'Yêu cầu AI sửa đoạn chọn'
                  }
                  placeholder={
                    mode === 'ask'
                      ? 'Đặt câu hỏi về đoạn chọn (VD: giải chi tiết câu này)...'
                      : 'Nhập yêu cầu tùy ý (VD: đổi nghiệm thành số nguyên)...'
                  }
                  className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink-4"
                  autoFocus
                />
                <button
                  type="button"
                  aria-label="Thực hiện lệnh AI"
                  disabled={!instruction.trim() || busy}
                  onClick={() => {
                    if (mode === 'ask') void runAsk(instruction);
                    else void runEdit(instruction);
                  }}
                  className="grid size-6 shrink-0 place-items-center rounded-full bg-accent text-white hover:bg-accent-hover disabled:opacity-40"
                >
                  {busy ? (
                    <Loader2 className="size-3.5 animate-spin" aria-hidden />
                  ) : (
                    <ArrowRight className="size-3.5" aria-hidden />
                  )}
                </button>
              </div>

              {error ? (
                <p
                  role="alert"
                  className="mt-2 rounded-sm bg-danger-soft px-2.5 py-1.5 text-[12px] text-danger"
                >
                  {error}
                </p>
              ) : null}

              {mode === 'ask' ? (
                askAnswerHtml ? (
                  <div className="mt-2.5 space-y-2" data-inline-ai-answer="">
                    <div
                      className="max-h-60 overflow-y-auto rounded-md border border-line bg-surface-2 p-2.5 text-[13px] leading-relaxed text-ink"
                      dangerouslySetInnerHTML={{ __html: renderedAskHtml }}
                    />
                    <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          onApplyEdit({
                            target: aiTarget,
                            newHtml: askAnswerHtml,
                            mode: 'insert-after',
                          });
                          closePopover();
                        }}
                        className="inline-flex h-7 items-center gap-1 rounded-md bg-accent px-2.5 text-[12px] font-semibold text-white hover:bg-accent-hover"
                      >
                        Chèn lời giải xuống dưới
                      </button>
                      <button
                        type="button"
                        onClick={() => setAskAnswerHtml(null)}
                        className="inline-flex h-7 items-center rounded-md border border-line bg-surface px-2.5 text-[12px] font-medium text-ink hover:bg-surface-3"
                      >
                        Hỏi câu khác
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void runAsk(lastInstruction)}
                        className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-ink-2 hover:bg-surface-3"
                      >
                        <RefreshCw className="size-3" aria-hidden /> Thử lại
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-1">
                    <p className="px-1.5 pb-0.5 text-[10.5px] font-semibold tracking-wider text-ink-4 uppercase">
                      Gợi ý câu hỏi nhanh
                    </p>
                    {INLINE_ASK_PRESETS.map((qText) => (
                      <button
                        key={qText}
                        type="button"
                        disabled={busy}
                        onClick={() => void runAsk(qText)}
                        className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[12.5px] text-ink transition-colors hover:bg-surface-3 disabled:opacity-50"
                      >
                        <span>{qText}</span>
                        <ArrowRight className="size-3.5 shrink-0 text-ink-4" aria-hidden />
                      </button>
                    ))}
                  </div>
                )
              ) : result ? (
                <div className="mt-2.5 space-y-2" data-inline-ai-preview="">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11.5px] font-medium text-ok">{result.summary}</span>
                    {visualDiff ? (
                      <div className="flex rounded-md bg-surface-2 p-0.5 text-[11px]">
                        <button
                          type="button"
                          data-diff-toggle="clean"
                          aria-pressed={previewMode === 'clean'}
                          onClick={() => setPreviewMode('clean')}
                          className={cn(
                            'rounded-sm px-2 py-0.5 font-medium transition-colors',
                            previewMode === 'clean'
                              ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                              : 'text-ink-3 hover:text-ink',
                          )}
                        >
                          Bản mới
                        </button>
                        <button
                          type="button"
                          data-diff-toggle="diff"
                          aria-pressed={previewMode === 'diff'}
                          onClick={() => setPreviewMode('diff')}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-sm px-2 py-0.5 font-medium transition-colors',
                            previewMode === 'diff'
                              ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                              : 'text-ink-3 hover:text-ink',
                          )}
                        >
                          <GitCompareArrows className="size-3 text-accent" />
                          So sánh
                        </button>
                      </div>
                    ) : null}
                  </div>

                  <div className="max-h-56 overflow-y-auto rounded-md border border-line bg-surface-2 p-2.5 text-[13px] leading-relaxed text-ink">
                    {previewMode === 'diff' && visualDiff ? (
                      <div
                        data-visual-diff-body=""
                        dangerouslySetInnerHTML={{ __html: visualDiff.html }}
                      />
                    ) : (
                      <div dangerouslySetInnerHTML={{ __html: renderedResultHtml }} />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 border-t border-line pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        onApplyEdit({ target: aiTarget, newHtml: result.html, mode: 'replace' });
                        closePopover();
                      }}
                      className="inline-flex h-7 items-center gap-1 rounded-md bg-accent px-2.5 text-[12px] font-semibold text-white hover:bg-accent-hover"
                    >
                      <Check className="size-3.5" aria-hidden /> Thay thế đoạn chọn
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onApplyEdit({
                          target: aiTarget,
                          newHtml: result.html,
                          mode: 'insert-after',
                        });
                        closePopover();
                      }}
                      className="inline-flex h-7 items-center rounded-md border border-line bg-surface px-2.5 text-[12px] font-medium text-ink hover:bg-surface-3"
                    >
                      Chèn xuống dưới
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void runEdit(lastInstruction)}
                      className="inline-flex h-7 items-center gap-1 rounded-md px-2 text-[12px] text-ink-2 hover:bg-surface-3"
                    >
                      <RefreshCw className="size-3" aria-hidden /> Thử lại
                    </button>
                  </div>
                </div>
              ) : (
                <div className="mt-2.5 max-h-64 space-y-2 overflow-y-auto pr-0.5">
                  {(['Biến đổi câu hỏi', 'Lời giải & Chuẩn hóa'] as const).map((group) => (
                    <div key={group}>
                      <p className="px-1.5 pb-1 text-[10.5px] font-semibold tracking-wider text-ink-4 uppercase">
                        {group}
                      </p>
                      <div className="space-y-0.5">
                        {INLINE_AI_PRESETS.filter((p) => p.group === group).map((preset) => (
                          <button
                            key={preset.id}
                            type="button"
                            disabled={busy}
                            onClick={() => void runEdit(preset.instruction)}
                            className={cn(
                              'flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-[12.5px] text-ink transition-colors hover:bg-surface-3 disabled:opacity-50',
                            )}
                          >
                            <span>{preset.label}</span>
                            <ArrowRight className="size-3.5 text-ink-4" aria-hidden />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
