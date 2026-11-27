'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { ArrowRight, RefreshCw, Sparkles, X } from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { renderMathInHtml } from '@/lib/math';
import { splitNextGhostChunk } from '@/lib/text-diff';

type SuggestionState = {
  suggestion: string;
  blockEl: HTMLElement;
  caretX: number;
  caretY: number;
  top: number;
  left: number;
  variant: number;
};

function escapeBasicHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function getCaretBlock(surface: HTMLElement): { block: HTMLElement; atEnd: boolean; range: Range } | null {
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  if (!range.collapsed) return null;
  if (!surface.contains(range.startContainer)) return null;
  const startEl =
    range.startContainer.nodeType === Node.ELEMENT_NODE
      ? (range.startContainer as HTMLElement)
      : range.startContainer.parentElement;
  if (!startEl || startEl.closest('span.doc-math, figure.doc-figure, .doc-header, .doc-grid, table, h1, h2, h3')) {
    return null;
  }

  let block: HTMLElement | null = startEl;
  while (block && block.parentElement !== surface) {
    block = block.parentElement;
  }
  if (!block || block.hasAttribute('data-page-spacer') || block.hasAttribute('data-temp-new')) {
    return null;
  }

  const tailRange = document.createRange();
  tailRange.selectNodeContents(block);
  tailRange.setStart(range.endContainer, range.endOffset);
  const trailing = tailRange.toString().trim();
  const atEnd = trailing.length <= 1;
  return { block, atEnd, range: range.cloneRange() };
}

export function GhostAutocompleteOverlay({
  enabled,
  surfaceRef,
  sheetRef,
  zoom,
  examTitle,
  aiInstructions,
  html,
  isComposingRef,
  onAccept,
}: {
  enabled: boolean;
  surfaceRef: RefObject<HTMLDivElement | null>;
  sheetRef: RefObject<HTMLDivElement | null>;
  zoom: number;
  examTitle: string;
  aiInstructions?: string;
  html: string;
  isComposingRef: RefObject<boolean>;
  onAccept: (suggestion: string) => void;
}) {
  const [ghost, setGhost] = useState<SuggestionState | null>(null);
  const [loading, setLoading] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const lastFetchedTextRef = useRef('');
  const partialKeepRef = useRef(false);
  const userTypedRef = useRef(false);
  const ghostRef = useRef<SuggestionState | null>(null);
  ghostRef.current = ghost;

  // Track real typing inside #doc-surface so merely clicking on an existing sentence never spawns ghost text,
  // and dismiss immediately when clicking elsewhere on the document.
  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface || !enabled) return;
    const onInput = () => {
      userTypedRef.current = true;
    };
    const onMouseDown = () => {
      userTypedRef.current = false;
      if (ghostRef.current) setGhost(null);
    };
    surface.addEventListener('input', onInput);
    surface.addEventListener('mousedown', onMouseDown);
    return () => {
      surface.removeEventListener('input', onInput);
      surface.removeEventListener('mousedown', onMouseDown);
    };
  }, [enabled, surfaceRef]);

  const dismiss = useCallback(() => {
    if (timerRef.current) clearTimeout(timerRef.current);
    abortRef.current?.abort();
    setLoading(false);
    setGhost(null);
  }, []);

  const acceptNextChunk = useCallback(() => {
    const active = ghostRef.current;
    if (!active) return;
    const { chunk, remaining } = splitNextGhostChunk(active.suggestion);
    if (!chunk) {
      setGhost(null);
      return;
    }
    if (remaining) {
      partialKeepRef.current = true;
      setGhost((prev) => (prev ? { ...prev, suggestion: remaining } : null));
    } else {
      setGhost(null);
    }
    onAccept(chunk);
  }, [onAccept]);

  const requestSuggestion = useCallback(
    async (blockEl: HTMLElement, range: Range, variant = 0) => {
      const sheet = sheetRef.current;
      const surface = surfaceRef.current;
      if (!sheet || !surface || !enabled || isComposingRef.current) return;

      const text = (blockEl.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (text.length < 10) return;

      const blocks = Array.from(surface.children).filter(
        (el) => !el.hasAttribute('data-page-spacer') && !el.hasAttribute('data-temp-new'),
      ) as HTMLElement[];
      const idx = blocks.indexOf(blockEl);
      const preceding = [
        aiInstructions?.trim() ? `[Quy ước đề: ${aiInstructions.trim()}]` : '',
        idx > 0
          ? blocks
              .slice(Math.max(0, idx - 2), idx)
              .map((b) => b.textContent ?? '')
              .join('\n')
          : '',
      ]
        .filter(Boolean)
        .join('\n');

      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      setLoading(true);

      try {
        const res = await fetch(basePath('/api/editor/autocomplete'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          signal: ctrl.signal,
          body: JSON.stringify({
            examTitle,
            currentBlockText: text,
            precedingContext: preceding,
            variant,
          }),
        });
        if (!res.ok) return;
        const data = (await res.json()) as { suggestion?: string };
        const suggestion = (data.suggestion ?? '').trim();
        if (!suggestion || ctrl.signal.aborted) return;

        const sheetRect = sheet.getBoundingClientRect();
        const scale = Math.max(0.25, zoom / 100);
        const caretRect = range.getBoundingClientRect();
        const fallbackRect = blockEl.getBoundingClientRect();
        const targetRect = caretRect.height > 0 ? caretRect : fallbackRect;

        const caretX = Math.max(
          75,
          Math.min((targetRect.left - sheetRect.left) / scale, 690),
        );
        const caretY = Math.max(24, (targetRect.top - sheetRect.top) / scale);
        const top = Math.max(32, (targetRect.bottom - sheetRect.top) / scale + 4);
        const left = Math.max(75, Math.min((fallbackRect.left - sheetRect.left) / scale, 220));

        lastFetchedTextRef.current = text;
        setGhost({ suggestion, blockEl, caretX, caretY, top, left, variant });
      } catch {
        /* aborted or transient network error */
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    },
    [aiInstructions, enabled, examTitle, isComposingRef, sheetRef, surfaceRef, zoom],
  );

  // Schedule autocomplete after typing pauses at block end
  useEffect(() => {
    if (!enabled) {
      dismiss();
      return;
    }
    const surface = surfaceRef.current;
    if (!surface || isComposingRef.current) return;

    if (partialKeepRef.current) {
      partialKeepRef.current = false;
      const ctxNow = getCaretBlock(surface);
      if (ctxNow && sheetRef.current) {
        lastFetchedTextRef.current = (ctxNow.block.textContent ?? '').replace(/\s+/g, ' ').trim();
        const sheetRect = sheetRef.current.getBoundingClientRect();
        const scale = Math.max(0.25, zoom / 100);
        const caretRect = ctxNow.range.getBoundingClientRect();
        if (caretRect.height > 0) {
          setGhost((prev) =>
            prev
              ? {
                  ...prev,
                  caretX: Math.max(75, Math.min((caretRect.left - sheetRect.left) / scale, 690)),
                  caretY: Math.max(24, (caretRect.top - sheetRect.top) / scale),
                  top: Math.max(32, (caretRect.bottom - sheetRect.top) / scale + 4),
                }
              : null,
          );
        }
      }
      return;
    }

    if (!userTypedRef.current) {
      return;
    }

    const ctx = getCaretBlock(surface);
    if (!ctx || !ctx.atEnd) {
      setGhost(null);
      return;
    }
    const blockText = (ctx.block.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (blockText.length < 10 || blockText.startsWith('/')) {
      setGhost(null);
      return;
    }
    if (ghostRef.current && blockText === lastFetchedTextRef.current) {
      return;
    }

    setGhost(null);
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      const latest = getCaretBlock(surface);
      if (!latest || !latest.atEnd || isComposingRef.current) return;
      void requestSuggestion(latest.block, latest.range, 0);
    }, 850);

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [html, enabled, dismiss, isComposingRef, requestSuggestion, sheetRef, surfaceRef, zoom]);

  // Keyboard shortcuts on #doc-surface when ghost text is visible
  useEffect(() => {
    const surface = surfaceRef.current;
    if (!surface || !enabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const active = ghostRef.current;
      if (!active) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        dismiss();
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        const textToInsert = active.suggestion;
        setGhost(null);
        onAccept(textToInsert);
        return;
      }

      // Jenni / Cursor signature shortcut: Ctrl + ArrowRight accepts one word / math chunk at a time
      if (e.key === 'ArrowRight' && (e.ctrlKey || e.metaKey) && !e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        acceptNextChunk();
        return;
      }

      if (e.key === 'ArrowRight' && !e.shiftKey && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const ctx = getCaretBlock(surface);
        if (ctx?.atEnd) {
          e.preventDefault();
          e.stopPropagation();
          const textToInsert = active.suggestion;
          userTypedRef.current = false;
          setGhost(null);
          onAccept(textToInsert);
        }
      }
    };

    surface.addEventListener('keydown', onKeyDown, true);
    return () => surface.removeEventListener('keydown', onKeyDown, true);
  }, [acceptNextChunk, dismiss, enabled, onAccept, surfaceRef]);

  const renderedPreview = useMemo(() => {
    if (!ghost?.suggestion) return '';
    return renderMathInHtml(escapeBasicHtml(ghost.suggestion));
  }, [ghost?.suggestion]);

  if (!enabled || !ghost) return null;

  return (
    <>
      {/* Jenni Caret Flag + Blinking Cobalt Caret Marker right at the active typing position */}
      <div
        aria-hidden
        className="no-print pointer-events-none absolute z-20"
        style={{ top: ghost.caretY, left: ghost.caretX }}
      >
        <span className="absolute -top-4 left-0 inline-flex h-4 items-center gap-0.5 rounded-t-sm rounded-br-sm bg-accent px-1 text-[9px] font-semibold tracking-tight whitespace-nowrap text-white shadow-[var(--shadow-xs)]">
          <Sparkles className="size-2" /> AI
        </span>
        <span className="block h-[19px] w-[2px] animate-pulse rounded-full bg-accent" />
      </div>

      {/* Solid Floating Suggestion Card (never overlaps document text transparently) */}
      <div
        data-ghost-autocomplete=""
        className="no-print absolute z-30 w-[min(540px,calc(100%-96px))] rounded-lg border border-line-strong bg-surface p-2.5 shadow-[var(--shadow-lg)]"
        style={{ top: ghost.top + 4, left: ghost.left }}
        onMouseDown={(e) => e.preventDefault()}
      >
        <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-semibold tracking-wide text-accent uppercase">
          <Sparkles className="size-3" aria-hidden />
          <span>Gợi ý viết tiếp</span>
        </div>

        <div
          className="pointer-events-none mb-2.5 font-serif text-[14px] leading-relaxed text-ink-2 select-none [&_.katex]:text-[1em]"
          dangerouslySetInnerHTML={{ __html: `<span>${renderedPreview}</span>` }}
        />

        <div className="flex flex-wrap items-center gap-1 border-t border-line pt-2">
          <span className="sr-only">AI gợi ý</span>
          <button
            type="button"
            onClick={() => {
              const txt = ghost.suggestion;
              userTypedRef.current = false;
              setGhost(null);
              onAccept(txt);
            }}
            className="inline-flex h-6 items-center gap-1 rounded-md bg-accent px-2.5 text-[11.5px] font-semibold text-white transition-colors hover:bg-accent-hover"
          >
            Chấp nhận <ArrowRight className="size-3" aria-hidden />
            <kbd className="ml-0.5 rounded-sm bg-surface/20 px-1 font-mono text-[10px]">Tab</kbd>
          </button>

          <button
            type="button"
            data-ghost-accept-word=""
            title="Chấp nhận nhích từng từ hoặc từng công thức (Ctrl + →)"
            onClick={acceptNextChunk}
            className="inline-flex h-6 items-center gap-1 rounded-md border border-line bg-surface-2 px-2 text-[11px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink"
          >
            + 1 từ
            <kbd className="rounded-sm border border-line bg-surface px-1 font-mono text-[9.5px] text-ink-4">
              Ctrl+→
            </kbd>
          </button>

          <button
            type="button"
            onClick={() => {
              const surface = surfaceRef.current;
              const ctx = surface ? getCaretBlock(surface) : null;
              if (ctx) {
                void requestSuggestion(ctx.block, ctx.range, ghost.variant + 1);
              } else {
                const range = document.createRange();
                range.selectNodeContents(ghost.blockEl);
                range.collapse(false);
                void requestSuggestion(ghost.blockEl, range, ghost.variant + 1);
              }
            }}
            className="inline-flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink"
          >
            <RefreshCw className="size-3" aria-hidden /> Đổi gợi ý
          </button>

          <button
            type="button"
            aria-label="Ẩn gợi ý"
            onClick={dismiss}
            className="ml-auto inline-flex h-6 items-center gap-0.5 rounded-md px-1.5 text-[11px] text-ink-4 hover:bg-surface-3 hover:text-ink"
          >
            <X className="size-3" aria-hidden />
          </button>
        </div>
      </div>
    </>
  );
}
