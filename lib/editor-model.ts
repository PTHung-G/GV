import { automaticChoices } from '@/lib/layout';
import { resolveGeneratedImageSrc } from '@/lib/generated-image';

export type BlockKind = 'title' | 'question' | 'section' | 'text' | 'choices' | 'pagebreak';

export const FORMAT_LABELS = [
  'Tiêu đề cấp 1',
  'Tiêu đề cấp 2',
  'Tiêu đề cấp 3',
  'Văn bản thường',
] as const;

export const FONT_OPTIONS = [
  'Times New Roman',
  'Arial',
  'Inter',
  'Cambria',
  'Courier New',
] as const;

export const SIZE_PRESETS = [10, 11, 12, 13, 14, 15, 16, 18, 20, 24] as const;

export const KIND_FILTERS = ['all', 'title', 'question', 'section'] as const;

export type OutlineItem = {
  index: number;
  kind: BlockKind;
  /** Accessible full label (e.g. "Câu 1. Căn bậc hai...") preserved for navigation & tests. */
  label: string;
  level: number;
  /** Structured prefix chip such as "PHẦN I", "Câu 1", "Bài 2". */
  badge?: string;
  /** Extracted explicit point value such as "3,0đ" or "0,5đ". */
  points?: string;
  /** Clean math-humanized body text without repeating badge/points. */
  cleanText?: string;
  /** Question stem preserving `$...$` LaTeX delimiters for KaTeX sidebar rendering. */
  mathCleanText?: string;
};

const HTML_BLOCK_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'LI', 'TABLE', 'DIV', 'BLOCKQUOTE', 'PRE']);

/** Converts raw LaTeX inside outline previews into clean, readable Unicode math. */
export function humanizeMathPreview(raw: string): string {
  const formatRadicand = (rad: string) => {
    const t = rad.trim();
    return /^[a-zA-Z0-9]+$/.test(t) ? `√${t}` : `√(${t})`;
  };

  let out = raw
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(
      /\\begin\{(?:cases|array|aligned|align\*?|gather\*?|matrix|pmatrix|bmatrix|vmatrix)\}(?:\{[^{}]*\})?([\s\S]*?)\\end\{(?:cases|array|aligned|align\*?|gather\*?|matrix|pmatrix|bmatrix|vmatrix)\}/g,
      (_m, body: string) => {
        const rows = body
          .split(/\\\\/)
          .map((r) => r.replace(/&/g, '').replace(/\s+/g, ' ').trim())
          .filter(Boolean);
        return rows.join('; ');
      },
    )
    .replace(/\\\\/g, '; ')
    .replace(/\\(?:text|mathrm|mathbf|mathit|textbf|textit)\{([^{}]*)\}/g, '$1')
    .replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, '√[$1]($2)')
    .replace(/\\sqrt\{([^{}]+)\}/g, (_m, r: string) => formatRadicand(r));

  // Resolve nested fractions/roots in two passes (e.g. \frac{1}{\sqrt{x-2}} -> 1/√(x-2))
  for (let pass = 0; pass < 2; pass += 1) {
    out = out
      .replace(/\\sqrt\{([^{}]+)\}/g, (_m, r: string) => formatRadicand(r))
      .replace(/\\(?:dfrac|tfrac|frac)\{([^{}]+)\}\{([^{}]+)\}/g, (_m, num: string, den: string) => {
        const n = num.trim();
        const d = den.trim();
        const fmtN = /^[a-zA-Z0-9√()]+$/.test(n) ? n : `(${n})`;
        const fmtD = /^[a-zA-Z0-9√()]+$/.test(d) ? d : `(${d})`;
        return `${fmtN}/${fmtD}`;
      });
  }

  return out
    .replace(/\\widehat\{([^{}]+)\}/g, '∠$1')
    .replace(/\\vec\{([^{}]+)\}/g, '$1⃗')
    .replace(/\\mathbb\{R\}/g, 'ℝ')
    .replace(/\\mathbb\{Z\}/g, 'ℤ')
    .replace(/\\mathbb\{N\}/g, 'ℕ')
    .replace(/\\mathbb\{Q\}/g, 'ℚ')
    .replace(/\\(?:ge|geq)\b/g, '≥')
    .replace(/\\(?:le|leq)\b/g, '≤')
    .replace(/\\(?:ne|neq)\b/g, '≠')
    .replace(/\\pm\b/g, '±')
    .replace(/\\(?:cdot|times)\b/g, '·')
    .replace(/\\perp\b/g, '⊥')
    .replace(/\\parallel\b/g, '∥')
    .replace(/\\(?:angle|measuredangle)\b/g, '∠')
    .replace(/\\triangle\b/g, '△')
    .replace(/\\infty\b/g, '∞')
    .replace(/\\pi\b/g, 'π')
    .replace(/\\Delta\b/g, 'Δ')
    .replace(/\\alpha\b/g, 'α')
    .replace(/\\beta\b/g, 'β')
    .replace(/\\gamma\b/g, 'γ')
    .replace(/\\varphi\b/g, 'φ')
    .replace(/\\in\b/g, '∈')
    .replace(/\\notin\b/g, '∉')
    .replace(/\\subset\b/g, '⊂')
    .replace(/\\cup\b/g, '∪')
    .replace(/\\cap\b/g, '∩')
    .replace(/\\(?:Leftrightarrow|iff)\b/g, '⇔')
    .replace(/\\(?:Rightarrow|implies)\b/g, '⇒')
    .replace(/\\to\b/g, '→')
    .replace(/\^\{?2\}?/g, '²')
    .replace(/\^\{?3\}?/g, '³')
    .replace(/\\left\s*(?:\\\{|\.|[([\])])|\\right\s*(?:\\\}|\.|[)\]|])/g, '')
    .replace(/\\[{}]/g, '')
    .replace(/\\[,;:!\s]/g, ' ')
    .replace(/\\(?:quad|qquad)\b/g, ' ')
    .replace(/[{}]/g, '')
    .replace(/\\([a-zA-Z]+)/g, '$1')
    .replace(/\\+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractReadableElementText(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll<HTMLElement>('span.doc-math').forEach((mathSpan) => {
    const tex =
      mathSpan.dataset.latex ||
      mathSpan.querySelector('annotation[encoding="application/x-tex"]')?.textContent ||
      mathSpan.textContent ||
      '';
    mathSpan.replaceWith(document.createTextNode(` ${tex} `));
  });
  return humanizeMathPreview((clone.textContent ?? '').trim());
}

function extractElementWithLatex(el: HTMLElement): string {
  const clone = el.cloneNode(true) as HTMLElement;
  clone.querySelectorAll<HTMLElement>('span.doc-math').forEach((mathSpan) => {
    const raw = (
      mathSpan.dataset.latex ||
      mathSpan.querySelector('annotation[encoding="application/x-tex"]')?.textContent ||
      mathSpan.textContent ||
      ''
    ).trim();
    if (!raw) {
      mathSpan.remove();
      return;
    }
    const wrapped = raw.startsWith('$') ? raw : `$${raw}$`;
    mathSpan.replaceWith(document.createTextNode(` ${wrapped} `));
  });
  return (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
}

function parseSectionMeta(text: string): { badge?: string; points?: string; cleanText: string } {
  let rest = text;
  let points: string | undefined;
  const ptMatch = /\((\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|pts?|marks?)\)/i.exec(rest);
  if (ptMatch) {
    points = `${ptMatch[1].replace('.', ',')}đ`;
    rest = rest.replace(ptMatch[0], '').trim();
  }
  const partMatch = /^((?:PHẦN|Phần|PART|Part|SECTION|Section)\s+(?:[IVX0-9]+|[A-Z])|[A-Z])\s*[.:–\-]\s*(.+)$/u.exec(rest);
  if (partMatch) {
    return {
      badge: partMatch[1].toUpperCase(),
      points,
      cleanText: partMatch[2].trim(),
    };
  }
  return { points, cleanText: rest };
}

function parseQuestionMeta(text: string): { badge?: string; points?: string; cleanText: string } {
  const qMatch =
    /^(Câu|Bài|Question)\s+(\d+)\s*(?:\((\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|pts?|marks?)\))?\s*[.:)]?\s*(?:\((\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|pts?|marks?)\)\s*[.:)]?\s*)?([\s\S]*)$/i.exec(
      text,
    );
  if (!qMatch) return { cleanText: text };
  const kindWord = qMatch[1].charAt(0).toUpperCase() + qMatch[1].slice(1).toLowerCase();
  const num = qMatch[2];
  const rawPts = qMatch[3] || qMatch[4];
  const points = rawPts ? `${rawPts.replace('.', ',')}đ` : undefined;
  return {
    badge: `${kindWord} ${num}`,
    points,
    cleanText: (qMatch[5] ?? '').trim(),
  };
}

/**
 * Splits the stored HTML into top-level blocks so the outline, page count and
 * word count can be derived without a full document model.
 */
export function htmlToBlocks(html: string): string[] {
  if (!html.trim() || typeof window === 'undefined') return [];
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const out: string[] = [];
  tpl.content.childNodes.forEach((node) => {
    if (node.nodeType === Node.ELEMENT_NODE) {
      const el = node as HTMLElement;
      if (HTML_BLOCK_TAGS.has(el.tagName)) out.push(el.outerHTML);
      else out.push(el.outerHTML);
    } else if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
      out.push(`<p>${escapeHtml(node.textContent)}</p>`);
    }
  });
  return out;
}

export function classifyBlock(html: string): BlockKind {
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const el = tpl.content.firstElementChild as HTMLElement | null;
  if (!el) return 'text';
  if (el.classList.contains('page-break') || el.style?.pageBreakAfter === 'always') return 'pagebreak';
  if (el.classList.contains('doc-question')) return 'question';
  if (el.tagName === 'TABLE') return 'text';
  if (el.classList.contains('doc-grid') && automaticChoices(el)) return 'text';
  if (/^H[1-6]$/.test(el.tagName)) {
    return el.tagName === 'H1' ? 'title' : 'section';
  }
  if (/^(?:Câu|Bài|Question)\s+\d+/i.test((el.textContent ?? '').trim())) return 'question';
  return 'text';
}

/** Blocks that are document chrome rather than navigable headings. */
export function isOutlineEntry(kind: BlockKind): boolean {
  return kind === 'title' || kind === 'section' || kind === 'question';
}

export function buildOutline(html: string): OutlineItem[] {
  const blocks = htmlToBlocks(html);
  const hasExplicitH1NearTop = blocks.slice(0, 4).some((b) => /^<h1\b/i.test(b.trim()));

  return blocks
    .map((block, index): OutlineItem | null => {
      const tpl = document.createElement('template');
      tpl.innerHTML = block;
      const el = tpl.content.firstElementChild as HTMLElement | null;
      if (!el) return null;

      // Support official 2-column `.doc-header` when no redundant <h1> repeats the exam title
      if (el.classList.contains('doc-header') && !hasExplicitH1NearTop) {
        const rightTitleEl =
          el.querySelector<HTMLElement>('.doc-header-col:last-child p:first-child') ??
          el.querySelector<HTMLElement>('p');
        const headerTitle = rightTitleEl ? extractReadableElementText(rightTitleEl) : '';
        if (!headerTitle) return null;
        return {
          index,
          kind: 'title',
          label: headerTitle,
          level: 1,
          cleanText: headerTitle,
        };
      }

      const kind = classifyBlock(block);
      if (!isOutlineEntry(kind)) return null;

      const text = extractReadableElementText(el);
      if (!text) return null;
      const level = Number(el.tagName.replace('H', '')) || 4;

      if (kind === 'title') {
        return { index, kind, label: text, level: 1, cleanText: text };
      }
      if (kind === 'section') {
        const meta = parseSectionMeta(text);
        return { index, kind, label: text, level, ...meta };
      }
      const meta = parseQuestionMeta(text);
      const latexMeta = parseQuestionMeta(extractElementWithLatex(el));
      return {
        index,
        kind,
        label: text,
        level: 4,
        ...meta,
        mathCleanText: latexMeta.cleanText,
      };
    })
    .filter((item): item is OutlineItem => item !== null && Boolean(item.label));
}

export function countWords(text: string) {
  const t = text.trim();
  if (!t) return 0;
  return t.split(/\s+/).length;
}

export function countPages(blocks: string[]) {
  const breaks = blocks.filter((b) => b.includes('page-break') || b.includes('data-page-break')).length;
  return 1 + breaks;
}

export function plainText(html: string) {
  if (typeof window === 'undefined') return html.replace(/<[^>]+>/g, ' ');
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  return tpl.content.textContent ?? '';
}

export function escapeHtml(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Minimal sanitiser: keeps formatting tags and strips scripts/handlers. */
export function sanitize(html: string) {
  if (typeof window === 'undefined') return html;
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  tpl.content.querySelectorAll('script,style,iframe,object,embed,link,meta').forEach((el) => el.remove());
  tpl.content.querySelectorAll('*').forEach((el) => {
    [...el.attributes].forEach((attr) => {
      const name = attr.name.toLowerCase();
      if (name.startsWith('on') || (name === 'href' && attr.value.trim().toLowerCase().startsWith('javascript:'))) {
        el.removeAttribute(attr.name);
      }
      if (name === 'src' && el.tagName === 'IMG') {
        const src = resolveGeneratedImageSrc(attr.value);
        if (src !== attr.value) el.setAttribute(attr.name, src);
      }
    });
  });
  return tpl.innerHTML;
}
