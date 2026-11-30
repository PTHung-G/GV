'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  GripVertical,
  Hash,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  nextQuestionNumberAfter,
  realSurfaceBlocks,
  resolveQuestionUnit,
  type QuestionUnit,
} from '@/lib/question-unit';
import { buildQuestionTemplateHtml } from '@/lib/question-templates';
import type { InlineAiTarget } from './inline-ai-menu';

export type SwapSimilarTarget = {
  blocks: HTMLElement[];
  leadEl: HTMLElement;
  label: string;
  questionNumber: number | null;
  bankUid?: string;
  bankSubject?: string;
  text: string;
  html: string;
  top: number;
  left: number;
};

type InsertPreset = {
  id: string;
  label: string;
  buildHtml: (nextNum: number) => string;
};

const INSERT_PRESETS: InsertPreset[] = [
  {
    id: 'mc',
    label: 'Câu trắc nghiệm A–D',
    buildHtml: (n) => buildQuestionTemplateHtml('mc', n),
  },
  {
    id: 'tf',
    label: 'Câu Đúng/Sai (THPT 2025)',
    buildHtml: (n) => buildQuestionTemplateHtml('tf', n),
  },
  {
    id: 'short',
    label: 'Câu trả lời ngắn (THPT 2025)',
    buildHtml: (n) => buildQuestionTemplateHtml('short', n),
  },
  {
    id: 'essay',
    label: 'Câu tự luận + thang điểm',
    buildHtml: (n) => buildQuestionTemplateHtml('essay', n),
  },
  {
    id: 'table',
    label: 'Bảng 2 × 2',
    buildHtml: () =>
      '<table><tbody><tr><td>Cột 1</td><td>Cột 2</td></tr><tr><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table><p><br></p>',
  },
  {
    id: 'page-break',
    label: 'Ngắt trang A4',
    buildHtml: () => '<p class="page-break">&nbsp;</p><p><br></p>',
  },
];

function serializeUnitBlocksHtml(blocks: HTMLElement[]): string {
  return blocks
    .map((block) => {
      const clone = block.cloneNode(true) as HTMLElement;
      for (const el of Array.from(clone.querySelectorAll<HTMLElement>('span.doc-math'))) {
        if (el.dataset.latex) el.outerHTML = el.dataset.latex;
      }
      return clone.outerHTML;
    })
    .join('\n');
}

function extractBankMeta(blocks: HTMLElement[]): { bankUid?: string; bankSubject?: string } {
  for (const b of blocks) {
    const uid = b.getAttribute('data-bank-uid') || b.querySelector('[data-bank-uid]')?.getAttribute('data-bank-uid');
    if (uid) {
      const subject =
        b.getAttribute('data-bank-subject') ||
        b.querySelector('[data-bank-subject]')?.getAttribute('data-bank-subject') ||
        undefined;
      return { bankUid: uid, bankSubject: subject };
    }
  }
  return {};
}

function parseQuestionNumber(label: string): number | null {
  const m = label.match(/\d+/);
  return m ? Number(m[0]) : null;
}

export function getSwapSimilarTarget(unit: QuestionUnit): SwapSimilarTarget | null {
  if (!unit.isQuestion) return null;
  const validBlocks = unit.blocks.filter((b) => b.isConnected);
  if (!validBlocks.length) return null;
  const anchor = validBlocks[0] ?? unit.lead;
  const rect = anchor.getBoundingClientRect();
  const text = validBlocks
    .map((b) => (b.textContent ?? '').trim())
    .filter(Boolean)
    .join('\n');
  const meta = extractBankMeta(validBlocks);
  return {
    blocks: validBlocks,
    leadEl: validBlocks[0],
    label: unit.label || 'Câu hỏi',
    questionNumber: parseQuestionNumber(unit.label),
    bankUid: meta.bankUid,
    bankSubject: meta.bankSubject,
    text,
    html: serializeUnitBlocksHtml(validBlocks),
    top: rect.bottom + 6,
    left: rect.left,
  };
}

export function BlockGutterHandle({
  surfaceRef,
  sheetRef,
  zoom,
  onInsertAfterBlock,
  onOpenAiForBlock,
  onSwapSimilarUnit,
  onDuplicateUnit,
  onMoveUnit,
  onReorderUnit,
  onDeleteUnit,
  onRenumber,
}: {
  surfaceRef: RefObject<HTMLDivElement | null>;
  sheetRef: RefObject<HTMLDivElement | null>;
  zoom: number;
  onInsertAfterBlock: (block: HTMLElement, html: string, autoRenumber?: boolean) => void;
  onOpenAiForBlock: (target: InlineAiTarget) => void;
  onSwapSimilarUnit?: (target: SwapSimilarTarget) => void;
  onDuplicateUnit?: (blocks: HTMLElement[]) => void;
  onMoveUnit?: (blocks: HTMLElement[], direction: 'up' | 'down') => void;
  onReorderUnit?: (
    draggedBlocks: HTMLElement[],
    anchorBlock: HTMLElement,
    placement: 'before' | 'after',
  ) => void;
  onDeleteUnit?: (blocks: HTMLElement[]) => void;
  onRenumber?: () => void;
}) {
  const [hovered, setHovered] = useState<{
    unit: QuestionUnit;
    top: number;
    height: number;
  } | null>(null);
  const [activeMenu, setActiveMenu] = useState<'insert' | 'actions' | null>(null);
  const [dropLineTop, setDropLineTop] = useState<number | null>(null);
  const gutterRef = useRef<HTMLDivElement>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHideTimer = () => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  };

  useEffect(() => {
    const sheet = sheetRef.current;
    const surface = surfaceRef.current;
    if (!sheet || !surface) return;

    const isEligibleBlock = (el: HTMLElement | null): el is HTMLElement => {
      if (!el || el.hasAttribute('data-page-spacer') || el.hasAttribute('data-temp-new')) {
        return false;
      }
      const text = (el.textContent ?? '').trim();
      return text.length > 0 || Boolean(el.querySelector('img, svg, table'));
    };

    const resolveHoveredBlock = (target: HTMLElement, clientY: number): HTMLElement | null => {
      if (target !== surface && surface.contains(target)) {
        let block: HTMLElement | null = target;
        while (block && block.parentElement !== surface) {
          block = block.parentElement;
        }
        if (isEligibleBlock(block)) return block;
      }

      // Pointer is in the left/right page padding (e.g. moving toward the gutter)
      // or in the vertical gap between blocks: match by vertical coordinate.
      const candidates = realSurfaceBlocks(surface).filter(isEligibleBlock);
      let best: HTMLElement | null = null;
      let bestDist = 24;
      for (const cand of candidates) {
        const rect = cand.getBoundingClientRect();
        if (clientY >= rect.top && clientY <= rect.bottom) {
          return cand;
        }
        const dist = clientY < rect.top ? rect.top - clientY : clientY - rect.bottom;
        if (dist <= bestDist) {
          bestDist = dist;
          best = cand;
        }
      }
      return best;
    };

    const onMove = (e: MouseEvent) => {
      if (activeMenu || dropLineTop !== null) return;
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (gutterRef.current?.contains(target)) {
        clearHideTimer();
        return;
      }
      if (!sheet.contains(target)) return;

      const block = resolveHoveredBlock(target, e.clientY);
      if (!block) {
        if (!hideTimerRef.current) {
          hideTimerRef.current = setTimeout(() => {
            hideTimerRef.current = null;
            setHovered(null);
          }, 160);
        }
        return;
      }

      clearHideTimer();
      const unit = resolveQuestionUnit(surface, block);
      const firstEl = unit.blocks[0];
      const lastEl = unit.blocks[unit.blocks.length - 1];
      const scale = Math.max(0.25, zoom / 100);
      const sheetRect = sheet.getBoundingClientRect();
      const firstRect = firstEl.getBoundingClientRect();
      const lastRect = lastEl.getBoundingClientRect();
      const top = Math.max(12, (firstRect.top - sheetRect.top) / scale);
      const height = Math.max(20, (lastRect.bottom - firstRect.top) / scale);
      setHovered((prev) => {
        if (
          prev &&
          prev.unit.lead === unit.lead &&
          prev.unit.blocks.length === unit.blocks.length &&
          Math.abs(prev.top - top) < 0.5 &&
          Math.abs(prev.height - height) < 0.5
        ) {
          return prev;
        }
        return { unit, top, height };
      });
    };

    const onLeave = (e: MouseEvent) => {
      if (activeMenu || dropLineTop !== null) return;
      const next = e.relatedTarget as Node | null;
      if (next && (sheet.contains(next) || gutterRef.current?.contains(next))) return;
      clearHideTimer();
      hideTimerRef.current = setTimeout(() => {
        hideTimerRef.current = null;
        setHovered(null);
      }, 160);
    };

    sheet.addEventListener('mousemove', onMove);
    sheet.addEventListener('mouseleave', onLeave);
    return () => {
      clearHideTimer();
      sheet.removeEventListener('mousemove', onMove);
      sheet.removeEventListener('mouseleave', onLeave);
    };
  }, [activeMenu, dropLineTop, sheetRef, surfaceRef, zoom]);

  useEffect(() => {
    if (!activeMenu) return;
    const onDown = (e: MouseEvent) => {
      const node = e.target as Node | null;
      if (node && gutterRef.current?.contains(node)) return;
      setActiveMenu(null);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveMenu(null);
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [activeMenu]);

  if (!hovered || !hovered.unit.lead.isConnected) return null;

  const { unit, top, height } = hovered;
  const tailBlock = unit.blocks[unit.blocks.length - 1];

  const startGripInteraction = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const surface = surfaceRef.current;
    const sheet = sheetRef.current;
    if (!surface || !sheet) return;

    let dragging = false;
    let targetAnchor: HTMLElement | null = null;
    let targetPlacement: 'before' | 'after' = 'after';

    const onMouseMove = (ev: MouseEvent) => {
      if (!dragging && Math.abs(ev.clientY - startY) >= 6) {
        dragging = true;
        setActiveMenu(null);
      }
      if (!dragging) return;

      const scale = Math.max(0.25, zoom / 100);
      const sheetRect = sheet.getBoundingClientRect();
      const blocks = realSurfaceBlocks(surface);

      // Deduplicate into distinct top-level units outside dragged unit
      const draggedSet = new Set(unit.blocks);
      const candidateUnits: QuestionUnit[] = [];
      const visited = new Set<HTMLElement>();
      for (const b of blocks) {
        if (visited.has(b) || draggedSet.has(b)) continue;
        const u = resolveQuestionUnit(surface, b);
        u.blocks.forEach((ub) => visited.add(ub));
        if (!u.blocks.some((ub) => draggedSet.has(ub))) {
          candidateUnits.push(u);
        }
      }

      if (!candidateUnits.length) return;

      let bestUnit = candidateUnits[0];
      let bestDist = Infinity;
      let bestPlacement: 'before' | 'after' = 'before';
      let lineY = 0;

      for (const cand of candidateUnits) {
        const firstR = cand.blocks[0].getBoundingClientRect();
        const lastR = cand.blocks[cand.blocks.length - 1].getBoundingClientRect();
        const midY = (firstR.top + lastR.bottom) / 2;
        const dist = Math.abs(ev.clientY - midY);
        if (dist < bestDist) {
          bestDist = dist;
          bestUnit = cand;
          if (ev.clientY < midY) {
            bestPlacement = 'before';
            lineY = (firstR.top - sheetRect.top) / scale - 2;
          } else {
            bestPlacement = 'after';
            lineY = (lastR.bottom - sheetRect.top) / scale + 2;
          }
        }
      }

      targetAnchor =
        bestPlacement === 'before'
          ? bestUnit.blocks[0]
          : bestUnit.blocks[bestUnit.blocks.length - 1];
      targetPlacement = bestPlacement;
      setDropLineTop(Math.max(12, lineY));
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      setDropLineTop(null);
      if (!dragging) {
        setActiveMenu((m) => (m === 'actions' ? null : 'actions'));
        return;
      }
      if (targetAnchor && onReorderUnit) {
        onReorderUnit(unit.blocks, targetAnchor, targetPlacement);
        setHovered(null);
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  const showInstantSwap = Boolean(unit.isQuestion && onSwapSimilarUnit);
  const triggerSwapSimilar = () => {
    if (!onSwapSimilarUnit) return;
    const target = getSwapSimilarTarget(unit);
    if (!target) return;
    setActiveMenu(null);
    onSwapSimilarUnit(target);
  };

  return (
    <>
      {/* Subtle Question-Unit vertical bracket strictly inside left margin (x=70px < 75.59px text start) */}
      {unit.isQuestion && unit.blocks.length > 1 ? (
        <div
          aria-hidden
          className="no-print pointer-events-none absolute left-[70px] z-10 w-[2px] rounded-full bg-accent/35 transition-all"
          style={{ top, height }}
        />
      ) : null}

      {/* Drag-and-Drop Horizontal Indicator Line */}
      {dropLineTop !== null ? (
        <div
          aria-hidden
          data-drop-indicator=""
          className="no-print pointer-events-none absolute right-14 left-[74px] z-30 h-[2.5px] rounded-full bg-accent shadow-[var(--shadow-xs)]"
          style={{ top: dropLineTop }}
        />
      ) : null}

      {/* Compact Jenni Gutter (always stays clear of the x=70px bracket & 75.59px text margin) */}
      <div
        ref={gutterRef}
        data-block-gutter=""
        className={`no-print absolute z-20 flex items-center gap-px rounded-md border border-line bg-surface/95 p-0.5 shadow-[var(--shadow-xs)] before:absolute before:-inset-y-2 before:-right-3 before:-left-1.5 before:-z-10 before:content-[''] ${showInstantSwap ? '-left-[13px]' : 'left-1.5'}`}
        style={{ top }}
        onMouseEnter={clearHideTimer}
        onMouseDown={(e) => e.preventDefault()}
      >
        <button
          type="button"
          aria-label="Chèn khối bên dưới"
          title="Chèn câu hỏi mới bên dưới (tự động đánh số)"
          onClick={() => setActiveMenu((m) => (m === 'insert' ? null : 'insert'))}
          className={`grid place-items-center rounded-sm text-ink-3 hover:bg-surface-3 hover:text-ink ${showInstantSwap ? 'size-[18px]' : 'size-5'}`}
        >
          <Plus className="size-3" aria-hidden />
        </button>

        {(onDuplicateUnit || onMoveUnit || onDeleteUnit || onReorderUnit) && (
          <button
            type="button"
            aria-label="Thao tác khối câu hỏi"
            title={
              unit.isQuestion
                ? `Giữ kéo để đổi vị trí hoặc bấm để mở menu ${unit.label}`
                : 'Kéo đổi vị trí hoặc mở thao tác khối'
            }
            onMouseDown={startGripInteraction}
            className={`grid cursor-grab place-items-center rounded-sm text-ink-3 hover:bg-surface-3 hover:text-ink active:cursor-grabbing ${showInstantSwap ? 'size-[18px]' : 'size-5'}`}
          >
            <GripVertical className="size-3" aria-hidden />
          </button>
        )}

        {showInstantSwap ? (
          <button
            type="button"
            data-swap-similar-btn=""
            aria-label="Đổi câu tương tự tức thì"
            title={`Đổi ${unit.label} sang câu tương tự`}
            onClick={triggerSwapSimilar}
            className="grid size-[18px] place-items-center rounded-sm text-ok hover:bg-ok-soft"
          >
            <RefreshCw className="size-3" aria-hidden />
          </button>
        ) : null}

        <button
          type="button"
          aria-label="Sửa khối này với AI"
          title={unit.isQuestion ? `Sửa trọn ${unit.label} với AI` : 'Sửa khối này với AI'}
          onClick={() => {
            const validBlocks = unit.blocks.filter((b) => b.isConnected);
            const anchor = validBlocks[validBlocks.length - 1] ?? unit.lead;
            const rect = anchor.getBoundingClientRect();
            const text = validBlocks
              .map((b) => (b.textContent ?? '').trim())
              .filter(Boolean)
              .join('\n');
            setActiveMenu(null);
            onOpenAiForBlock({
              html: serializeUnitBlocksHtml(validBlocks),
              text,
              wordCount: text.split(/\s+/).filter(Boolean).length,
              top: Math.min(rect.bottom + 8, window.innerHeight - 380),
              left: Math.max(12, Math.min(rect.left, window.innerWidth - 420)),
              blockEl: validBlocks[0],
              unitBlocks: validBlocks,
            });
          }}
          className={`grid place-items-center rounded-sm text-accent hover:bg-accent-soft ${showInstantSwap ? 'size-[18px]' : 'size-5'}`}
        >
          <Sparkles className="size-3" aria-hidden />
        </button>

        {activeMenu === 'insert' && (
          <div
            role="menu"
            aria-label="Chèn nhanh khối câu hỏi"
            className="absolute top-full left-0 z-30 mt-1 w-56 rounded-md border border-line-strong bg-surface p-1 shadow-[var(--shadow-lg)]"
          >
            <p className="px-2 py-1 text-[10.5px] font-semibold tracking-wider text-ink-4 uppercase">
              Chèn bên dưới {unit.label || 'đoạn này'}
            </p>
            {INSERT_PRESETS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="menuitem"
                onClick={() => {
                  const surface = surfaceRef.current;
                  const nextNum = surface ? nextQuestionNumberAfter(surface, tailBlock) : 1;
                  const isQuestionInsert = ['mc', 'tf', 'short', 'essay'].includes(item.id);
                  onInsertAfterBlock(tailBlock, item.buildHtml(nextNum), isQuestionInsert);
                  setActiveMenu(null);
                  setHovered(null);
                }}
                className="block w-full rounded-sm px-2 py-1.5 text-left text-[12px] text-ink hover:bg-surface-3"
              >
                {item.label}
              </button>
            ))}
          </div>
        )}

        {activeMenu === 'actions' && (
          <div
            role="menu"
            aria-label="Menu thao tác câu hỏi"
            className="absolute top-full left-0 z-30 mt-1 w-52 rounded-md border border-line-strong bg-surface p-1 shadow-[var(--shadow-lg)]"
          >
            <p className="px-2 py-1 text-[10.5px] font-semibold tracking-wider text-ink-4 uppercase">
              {unit.isQuestion ? `${unit.label} (${unit.blocks.length} khối)` : 'Khối văn bản'}
            </p>
            {showInstantSwap ? (
              <button
                type="button"
                role="menuitem"
                onClick={triggerSwapSimilar}
                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-[12px] font-medium text-ok hover:bg-ok-soft"
              >
                <RefreshCw className="size-3.5" /> Đổi câu tương tự (tức thì)
              </button>
            ) : null}
            {onDuplicateUnit ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onDuplicateUnit(unit.blocks);
                  setActiveMenu(null);
                  setHovered(null);
                }}
                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-[12px] text-ink hover:bg-surface-3"
              >
                <Copy className="size-3.5 text-ink-3" /> Nhân bản bên dưới
              </button>
            ) : null}
            {onMoveUnit ? (
              <>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onMoveUnit(unit.blocks, 'up');
                    setActiveMenu(null);
                    setHovered(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-[12px] text-ink hover:bg-surface-3"
                >
                  <ArrowUp className="size-3.5 text-ink-3" /> Chuyển lên trên
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onMoveUnit(unit.blocks, 'down');
                    setActiveMenu(null);
                    setHovered(null);
                  }}
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-[12px] text-ink hover:bg-surface-3"
                >
                  <ArrowDown className="size-3.5 text-ink-3" /> Chuyển xuống dưới
                </button>
              </>
            ) : null}
            {onRenumber ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onRenumber();
                  setActiveMenu(null);
                  setHovered(null);
                }}
                className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-[12px] text-ink hover:bg-surface-3"
              >
                <Hash className="size-3.5 text-ink-3" /> Đánh lại số Câu 1..N
              </button>
            ) : null}
            {onDeleteUnit ? (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onDeleteUnit(unit.blocks);
                  setActiveMenu(null);
                  setHovered(null);
                }}
                className="mt-0.5 flex w-full items-center gap-2 border-t border-line px-2 pt-1.5 pb-1 text-left text-[12px] text-danger hover:bg-danger-soft"
              >
                <Trash2 className="size-3.5" />{' '}
                {unit.isQuestion ? 'Xoá trọn câu này' : 'Xoá khối này'}
              </button>
            ) : null}
          </div>
        )}
      </div>
    </>
  );
}
