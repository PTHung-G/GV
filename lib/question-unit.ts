/**
 * Question-Unit DOM helpers for `#doc-surface`.
 * Groups contiguous question lead + figures/tables + option grids/sub-items into one logical unit
 * and provides non-destructive automatic `Câu 1..N` renumbering per exam section.
 */

export type QuestionUnit = {
  /** Top-level child elements inside `#doc-surface` belonging to this unit. */
  blocks: HTMLElement[];
  /** First element of the unit. */
  lead: HTMLElement;
  /** True when this unit represents an exam question (`Câu ...` / `Bài ...`). */
  isQuestion: boolean;
  /** Detected label, e.g. `Câu 1` or `Câu mới`. */
  label: string;
};

const QUESTION_LEAD_RE = /^\s*(?:Câu|Bài|Question)\s+(?:\d+|mới)\b/i;
const SECTION_HEADER_RE = /^\s*(?:(?:PHẦN|PART|SECTION)\s+[IVXLC\d]+|[IVXLC]+\.\s+[A-ZĐ])/i;
const SUB_OPTION_RE = /^\s*(?:[a-d]\)|[A-D]\.)\s+/;

export function realSurfaceBlocks(surface: HTMLElement): HTMLElement[] {
  return Array.from(surface.children).filter(
    (el): el is HTMLElement =>
      el instanceof HTMLElement &&
      !el.hasAttribute('data-page-spacer') &&
      !el.hasAttribute('data-temp-new'),
  );
}

export function isSectionBlock(el: HTMLElement): boolean {
  const tag = el.tagName;
  if (tag === 'H1' || tag === 'H2' || tag === 'H3') return true;
  if (el.classList.contains('doc-header') || el.classList.contains('page-break')) return true;
  const text = (el.textContent ?? '').trim();
  return SECTION_HEADER_RE.test(text);
}

export function isQuestionLeadBlock(el: HTMLElement): boolean {
  if (isSectionBlock(el)) return false;
  if (el.classList.contains('doc-question')) return true;
  const text = (el.textContent ?? '').trim();
  return QUESTION_LEAD_RE.test(text);
}

export function isQuestionContinuationBlock(el: HTMLElement): boolean {
  if (isSectionBlock(el) || isQuestionLeadBlock(el)) return false;
  if (
    el.classList.contains('doc-grid') ||
    el.classList.contains('doc-tf-list') ||
    el.tagName === 'FIGURE' ||
    el.tagName === 'TABLE' ||
    el.classList.contains('doc-figure')
  ) {
    return true;
  }
  const text = (el.textContent ?? '').trim();
  if (SUB_OPTION_RE.test(text)) return true;
  if (/^\s*A\.\s+.+\bB\.\s+/i.test(text)) return true;
  return false;
}

export function extractQuestionLabel(el: HTMLElement): string {
  const text = (el.textContent ?? '').trim();
  const match = text.match(/^\s*((?:Câu|Bài|Question)\s+(?:\d+|mới))/i);
  return match ? match[1] : '';
}

/**
 * Given any top-level block inside `#doc-surface`, resolves the complete QuestionUnit
 * (walking upward if the user hovered an option grid / figure / `a)` statement, then collecting all
 * trailing continuation blocks of that question).
 */
export function resolveQuestionUnit(
  surface: HTMLElement,
  hoveredBlock: HTMLElement,
): QuestionUnit {
  const blocks = realSurfaceBlocks(surface);
  const idx = blocks.indexOf(hoveredBlock);
  if (idx === -1) {
    return { blocks: [hoveredBlock], lead: hoveredBlock, isQuestion: false, label: '' };
  }

  // Walk upward if hoveredBlock is a continuation block (e.g. .doc-grid, figure, a) b) c) d))
  let leadIdx = idx;
  if (!isQuestionLeadBlock(blocks[leadIdx]) && isQuestionContinuationBlock(blocks[leadIdx])) {
    let scan = leadIdx - 1;
    while (scan >= 0) {
      if (isQuestionLeadBlock(blocks[scan])) {
        leadIdx = scan;
        break;
      }
      if (!isQuestionContinuationBlock(blocks[scan])) {
        break;
      }
      scan -= 1;
    }
  }

  const lead = blocks[leadIdx];
  if (!isQuestionLeadBlock(lead)) {
    return { blocks: [hoveredBlock], lead: hoveredBlock, isQuestion: false, label: '' };
  }

  const unitBlocks: HTMLElement[] = [lead];
  for (let i = leadIdx + 1; i < blocks.length; i += 1) {
    if (isQuestionContinuationBlock(blocks[i])) {
      unitBlocks.push(blocks[i]);
    } else {
      break;
    }
  }

  return {
    blocks: unitBlocks,
    lead,
    isQuestion: true,
    label: extractQuestionLabel(lead) || 'Câu hỏi',
  };
}

/**
 * Computes the next sequential question number within the active section right after `afterBlock`.
 */
export function nextQuestionNumberAfter(
  surface: HTMLElement,
  afterBlock?: HTMLElement | null,
): number {
  const blocks = realSurfaceBlocks(surface);
  const stopIdx = afterBlock ? blocks.indexOf(afterBlock) : blocks.length - 1;
  const end = stopIdx >= 0 ? stopIdx : blocks.length - 1;
  let countInSection = 0;
  for (let i = 0; i <= end; i += 1) {
    const b = blocks[i];
    if (isSectionBlock(b)) {
      const txt = (b.textContent ?? '').trim();
      if (/^(?:PHẦN|PART|SECTION)\s/i.test(txt) || b.tagName === 'H2' || b.tagName === 'H3') {
        countInSection = 0;
      }
    } else if (isQuestionLeadBlock(b)) {
      countInSection += 1;
    }
  }
  return countInSection + 1;
}

function rewriteLeadNumber(lead: HTMLElement, targetNumber: number): boolean {
  const walker = document.createTreeWalker(lead, NodeFilter.SHOW_TEXT);
  let firstText: Text | null = null;
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (node.parentElement?.closest('span.doc-math')) continue;
    if ((node.nodeValue ?? '').trim().length > 0) {
      firstText = node;
      break;
    }
  }
  if (!firstText || !firstText.nodeValue) return false;
  const replaced = firstText.nodeValue.replace(
    /^(\s*)(Câu|Bài|Question)\s+(?:\d+|mới)(\s*[.:)]?)/i,
    (_, ws: string, prefix: string, punct: string) =>
      `${ws}${prefix.charAt(0).toUpperCase()}${prefix.slice(1).toLowerCase()} ${targetNumber}${punct || '.'}`,
  );
  if (replaced !== firstText.nodeValue) {
    firstText.nodeValue = replaced;
    return true;
  }
  return false;
}

/**
 * Renumbers all `Câu ...` / `Bài ...` leads sequentially (`1..N`) within each `PHẦN` section
 * (or across the whole exam if there are no `PHẦN` sections), preserving MathML & attributes.
 */
export function renumberExamQuestions(surface: HTMLElement): number {
  const blocks = realSurfaceBlocks(surface);
  let counter = 0;
  let changed = 0;

  for (const block of blocks) {
    if (isSectionBlock(block)) {
      const txt = (block.textContent ?? '').trim();
      if (/^(?:PHẦN|PART|SECTION)\s/i.test(txt) || block.tagName === 'H2' || block.tagName === 'H3') {
        counter = 0;
      }
      continue;
    }
    if (isQuestionLeadBlock(block)) {
      counter += 1;
      if (rewriteLeadNumber(block, counter)) {
        changed += 1;
      }
    }
  }
  return changed;
}
