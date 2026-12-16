'use client';

/**
 * Floating Find & Replace bar (`Ctrl+F` / `Ctrl+H`) for the contentEditable exam surface.
 * Strictly skips `contenteditable="false"` subtrees (`.doc-math`, `.katex`, `<svg>`) so
 * rendered formulas and vector figures are never corrupted during replacement.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Replace, X } from 'lucide-react';

type TextMatch = { node: Text; start: number; end: number };

function collectTextNodes(root: HTMLElement): Text[] {
  const nodes: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (
        parent.closest('[contenteditable="false"], .doc-math, .katex, svg, math, script, style, [data-page-spacer]')
      ) {
        return NodeFilter.FILTER_REJECT;
      }
      return node.nodeValue ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
    },
  });
  let cur = walker.nextNode();
  while (cur) {
    nodes.push(cur as Text);
    cur = walker.nextNode();
  }
  return nodes;
}

export function FindReplaceBar({
  open,
  showReplaceInitial = false,
  surfaceRef,
  onMutate,
  onClose,
}: {
  open: boolean;
  showReplaceInitial?: boolean;
  surfaceRef: React.RefObject<HTMLDivElement | null>;
  onMutate: () => void;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [replacement, setReplacement] = useState('');
  const [showReplace, setShowReplace] = useState(showReplaceInitial);
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [matchIndex, setMatchIndex] = useState(0);
  const [matchCount, setMatchCount] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (showReplaceInitial) setShowReplace(true);
  }, [showReplaceInitial]);

  useEffect(() => {
    if (open) {
      requestAnimationFrame(() => {
        inputRef.current?.focus();
        inputRef.current?.select();
      });
    }
  }, [open]);

  const computeMatches = useCallback((): TextMatch[] => {
    const root = surfaceRef.current;
    if (!root || !query) return [];
    const needle = caseSensitive ? query : query.toLowerCase();
    const out: TextMatch[] = [];
    for (const node of collectTextNodes(root)) {
      const raw = node.nodeValue ?? '';
      const hay = caseSensitive ? raw : raw.toLowerCase();
      let from = 0;
      while (from <= hay.length - needle.length) {
        const idx = hay.indexOf(needle, from);
        if (idx < 0) break;
        out.push({ node, start: idx, end: idx + needle.length });
        from = idx + needle.length;
      }
    }
    return out;
  }, [surfaceRef, query, caseSensitive]);

  const applyHighlights = useCallback((matches: TextMatch[], activeIdx: number) => {
    const css = (globalThis as { CSS?: { highlights?: Map<string, unknown> } }).CSS;
    const HighlightCtor = (globalThis as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
    if (!css?.highlights || !HighlightCtor) return false;
    css.highlights.delete('sdt-find');
    css.highlights.delete('sdt-find-active');
    if (!matches.length) return true;
    const otherRanges: Range[] = [];
    let activeRange: Range | null = null;
    for (let i = 0; i < matches.length; i += 1) {
      const m = matches[i];
      try {
        const r = document.createRange();
        r.setStart(m.node, m.start);
        r.setEnd(m.node, m.end);
        if (i === activeIdx) activeRange = r;
        else otherRanges.push(r);
      } catch {
        /* ignore detached node */
      }
    }
    if (otherRanges.length) css.highlights.set('sdt-find', new HighlightCtor(...otherRanges));
    if (activeRange) css.highlights.set('sdt-find-active', new HighlightCtor(activeRange));
    return true;
  }, []);

  const clearHighlights = useCallback(() => {
    const css = (globalThis as { CSS?: { highlights?: Map<string, unknown> } }).CSS;
    css?.highlights?.delete('sdt-find');
    css?.highlights?.delete('sdt-find-active');
  }, []);

  useEffect(() => clearHighlights, [clearHighlights]);

  const revealMatch = useCallback(
    (matches: TextMatch[], activeIdx: number, moveSelection: boolean) => {
      const highlighted = applyHighlights(matches, activeIdx);
      const m = matches[activeIdx];
      if (!m) return;
      try {
        if (moveSelection || !highlighted) {
          const prevFocus = document.activeElement as HTMLElement | null;
          if (moveSelection) {
            const range = document.createRange();
            range.setStart(m.node, m.start);
            range.setEnd(m.node, m.end);
            const sel = window.getSelection();
            if (sel) {
              sel.removeAllRanges();
              sel.addRange(range);
            }
          }
          if (prevFocus && prevFocus === inputRef.current) {
            prevFocus.focus();
          }
        }
        m.node.parentElement?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      } catch {
        /* ignore detached node */
      }
    },
    [applyHighlights],
  );

  useEffect(() => {
    if (!open) {
      clearHighlights();
      return;
    }
    const matches = computeMatches();
    setMatchCount(matches.length);
    setMatchIndex(0);
    if (matches.length) revealMatch(matches, 0, false);
    else clearHighlights();
  }, [open, query, caseSensitive, computeMatches, revealMatch, clearHighlights]);

  const step = (delta: 1 | -1) => {
    const matches = computeMatches();
    setMatchCount(matches.length);
    if (!matches.length) {
      clearHighlights();
      return;
    }
    const next = (matchIndex + delta + matches.length) % matches.length;
    setMatchIndex(next);
    revealMatch(matches, next, true);
  };

  const replaceCurrent = () => {
    const matches = computeMatches();
    if (!matches.length) return;
    const idx = Math.min(matchIndex, matches.length - 1);
    const m = matches[idx];
    const raw = m.node.nodeValue ?? '';
    m.node.nodeValue = raw.slice(0, m.start) + replacement + raw.slice(m.end);
    onMutate();
    const after = computeMatches();
    setMatchCount(after.length);
    if (after.length) {
      const nextIdx = Math.min(idx, after.length - 1);
      setMatchIndex(nextIdx);
      revealMatch(after, nextIdx, false);
    } else {
      setMatchIndex(0);
      clearHighlights();
    }
  };

  const replaceAll = () => {
    const root = surfaceRef.current;
    if (!root || !query) return;
    const matches = computeMatches();
    if (!matches.length) return;
    // Apply from end to start per node so offsets never shift.
    for (let i = matches.length - 1; i >= 0; i -= 1) {
      const m = matches[i];
      const raw = m.node.nodeValue ?? '';
      m.node.nodeValue = raw.slice(0, m.start) + replacement + raw.slice(m.end);
    }
    onMutate();
    const remaining = computeMatches();
    setMatchCount(remaining.length);
    setMatchIndex(0);
    if (remaining.length) revealMatch(remaining, 0, false);
    else clearHighlights();
  };

  if (!open) return null;

  return (
    <div
      role="search"
      aria-label="Tìm và thay thế"
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          onClose();
        }
      }}
      className="no-print absolute top-3 right-4 z-40 w-[330px] max-w-[calc(100%-2rem)] rounded-lg border border-line-strong bg-surface p-2.5 shadow-[var(--shadow-lg)]"
    >
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setShowReplace((v) => !v)}
          title={showReplace ? 'Ẩn thay thế' : 'Hiện thay thế (Ctrl+H)'}
          className="grid size-7 shrink-0 place-items-center rounded text-ink-3 hover:bg-surface-2 hover:text-ink"
        >
          <Replace className="size-3.5" />
        </button>
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              step(e.shiftKey ? -1 : 1);
            }
          }}
          placeholder="Tìm trong đề…"
          className="h-7 min-w-0 flex-1 rounded border border-line bg-surface-2 px-2 text-[12.5px] text-ink outline-none focus:border-accent focus:bg-surface"
        />
        <span className="shrink-0 text-[11px] tabular-nums text-ink-3">
          {matchCount ? `${matchIndex + 1}/${matchCount}` : query ? '0' : ''}
        </span>
        <button
          type="button"
          onClick={() => setCaseSensitive((v) => !v)}
          aria-pressed={caseSensitive}
          title="Phân biệt chữ hoa/thường"
          className={`h-7 rounded px-1.5 text-[11px] font-semibold ${
            caseSensitive ? 'bg-accent-soft text-accent' : 'text-ink-3 hover:bg-surface-2'
          }`}
        >
          Aa
        </button>
        <button
          type="button"
          disabled={!matchCount}
          onClick={() => step(-1)}
          aria-label="Kết quả trước"
          className="grid size-7 place-items-center rounded text-ink-3 hover:bg-surface-2 hover:text-ink disabled:opacity-30"
        >
          <ChevronUp className="size-3.5" />
        </button>
        <button
          type="button"
          disabled={!matchCount}
          onClick={() => step(1)}
          aria-label="Kết quả tiếp"
          className="grid size-7 place-items-center rounded text-ink-3 hover:bg-surface-2 hover:text-ink disabled:opacity-30"
        >
          <ChevronDown className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Đóng tìm kiếm"
          className="grid size-7 place-items-center rounded text-ink-3 hover:bg-surface-2 hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {showReplace ? (
        <div className="mt-2 flex items-center gap-1.5 pl-8">
          <input
            value={replacement}
            onChange={(e) => setReplacement(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                replaceCurrent();
              }
            }}
            placeholder="Thay thế bằng…"
            className="h-7 min-w-0 flex-1 rounded border border-line bg-surface-2 px-2 text-[12.5px] text-ink outline-none focus:border-accent focus:bg-surface"
          />
          <button
            type="button"
            disabled={!matchCount}
            onClick={replaceCurrent}
            className="h-7 shrink-0 rounded border border-line bg-surface px-2 text-[11.5px] font-medium text-ink hover:bg-surface-2 disabled:opacity-30"
          >
            Thay
          </button>
          <button
            type="button"
            disabled={!matchCount}
            onClick={replaceAll}
            className="h-7 shrink-0 rounded bg-accent px-2 text-[11.5px] font-semibold text-white hover:bg-accent-hover disabled:opacity-30"
          >
            Tất cả
          </button>
        </div>
      ) : null}
    </div>
  );
}
