/**
 * Math rendering — isomorphic across browser and Node.js.
 *
 * The document stores LaTeX (`$...$` inline, `$$...$$` display), and KaTeX turns
 * it into MathML at render time. Using `parse5` lets server-side exam release
 * rendering and client-side editing share the exact same DOM-free pipeline.
 */
import katex from 'katex';
import { parseFragment, serialize, type DefaultTreeAdapterMap } from 'parse5';

type ChildNode = DefaultTreeAdapterMap['childNode'];
type ParentNode = DefaultTreeAdapterMap['parentNode'];
type Element = DefaultTreeAdapterMap['element'];
type TextNode = DefaultTreeAdapterMap['textNode'];

export type MathSegment =
  | { type: 'text'; value: string }
  | { type: 'math'; latex: string; display: boolean };

const MATH_HINT = /[\\^_=+\-*/<>(){}[\]|]/;
const STRONG_MATH_HINT = /[\\^_=<>{}[\]|*+]/;
const CURRENCY_PROSE = /^\d[\d,.]*(?:\s+[A-Za-zÀ-ỹ])/u;
const CURRENCY_RANGE = /^\d[\d,.]*(?:\s*(?:[-–—~]|to|or)\s*)$/iu;
const CURRENCY_RICH_PROSE = /^\d[\d,.]*(?:\/[A-Za-zÀ-ỹ]+)?\s+[\s\S]*$/u;
const PROSE_WORD_RE = /[A-Za-zÀ-ỹ]{2,}/gu;

/** Splits text into prose and math runs. Handles escapes and guards bare currency `$`. */
export function splitMath(input: string): MathSegment[] {
  const out: MathSegment[] = [];
  let buffer = '';
  let i = 0;

  const flush = () => {
    if (buffer) out.push({ type: 'text', value: buffer });
    buffer = '';
  };

  while (i < input.length) {
    if (input[i] === '\\' && input[i + 1] === '$') {
      buffer += '$';
      i += 2;
      continue;
    }
    if (input[i] === '\\' && (input[i + 1] === '(' || input[i + 1] === '[')) {
      const display = input[i + 1] === '[';
      const closeTok = display ? '\\]' : '\\)';
      const end = input.indexOf(closeTok, i + 2);
      if (end > i + 2) {
        const raw = input.slice(i + 2, end).trim();
        if (raw.length > 0) {
          flush();
          out.push({ type: 'math', latex: raw, display });
          i = end + 2;
          continue;
        }
      }
    }
    if (input[i] === '$') {
      const display = input[i + 1] === '$';
      const open = display ? 2 : 1;
      let j = i + open;
      while (j < input.length) {
        if (input[j] === '\\') {
          j += 2;
          continue;
        }
        if (display ? input.startsWith('$$', j) : input[j] === '$') break;
        j++;
      }
      if (j < input.length) {
        const raw = input.slice(i + open, j);
        const trimmed = raw.trim();
        const nextAfterClose = input[j + open] ?? '';
        const proseWords = !display && trimmed ? trimmed.match(PROSE_WORD_RE)?.length ?? 0 : 0;
        const looksLikeCurrencyProse =
          !display &&
          trimmed.length > 0 &&
          (raw.includes('\n\n') ||
            (CURRENCY_PROSE.test(trimmed) && !MATH_HINT.test(raw)) ||
            (/\d/.test(nextAfterClose) &&
              (CURRENCY_RANGE.test(raw) ||
                (CURRENCY_RICH_PROSE.test(trimmed) &&
                  !STRONG_MATH_HINT.test(raw) &&
                  proseWords >= 1))));
        if (!looksLikeCurrencyProse && raw.length > 0) {
          flush();
          out.push({ type: 'math', latex: raw, display });
          i = j + open;
          continue;
        }
      }
    }
    buffer += input[i];
    i++;
  }
  flush();
  return out;
}

export type MathOutputMode = 'htmlAndMathml' | 'mathml';

/** Same options the editor uses; never throws on malformed LaTeX. */
export function renderMath(
  latex: string,
  display = false,
  output: MathOutputMode = 'htmlAndMathml',
): string {
  try {
    return katex.renderToString(latex, {
      throwOnError: false,
      displayMode: display,
      output,
      strict: 'ignore',
    });
  } catch {
    return escapeHtml(latex);
  }
}

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const SKIP_TAGS = new Set(['math', 'svg', 'script', 'style', 'code', 'pre', 'textarea']);

function isElement(node: ChildNode): node is Element {
  return 'tagName' in node;
}

function isTextNode(node: ChildNode): node is TextNode {
  return node.nodeName === '#text';
}

function hasDocMathClass(el: Element): boolean {
  const cls = el.attrs?.find((a) => a.name.toLowerCase() === 'class')?.value ?? '';
  return /\bdoc-math\b/.test(cls);
}

function walkAndRenderMath(parent: ParentNode, output: MathOutputMode): void {
  if (!('childNodes' in parent) || !Array.isArray(parent.childNodes)) return;

  const nextChildren: ChildNode[] = [];
  for (const child of parent.childNodes) {
    if (isTextNode(child)) {
      if (!child.value.includes('$') && !child.value.includes('\\(') && !child.value.includes('\\[')) {
        nextChildren.push(child);
        continue;
      }
      const segments = splitMath(child.value);
      if (!segments.some((seg) => seg.type === 'math')) {
        nextChildren.push(child);
        continue;
      }
      const html = segments
        .map((seg) => {
          if (seg.type === 'text') return escapeHtml(seg.value);
          const cls = seg.display ? 'doc-math doc-math-display' : 'doc-math';
          const source = seg.display ? `$$${seg.latex}$$` : `$${seg.latex}$`;
          return `<span class="${cls}" contenteditable="false" data-latex="${escapeHtml(source)}">${renderMath(seg.latex, seg.display, output)}</span>`;
        })
        .join('');
      const parsed = parseFragment(html);
      for (const node of parsed.childNodes) {
        if ('parentNode' in node) node.parentNode = parent;
        nextChildren.push(node);
      }
      continue;
    }

    if (isElement(child)) {
      const tag = child.tagName.toLowerCase();
      if (!SKIP_TAGS.has(tag) && !hasDocMathClass(child)) {
        walkAndRenderMath(child, output);
      }
    }
    nextChildren.push(child);
  }
  parent.childNodes = nextChildren;
}

/**
 * `$...$` -> inline KaTeX HTML+MathML, `$$...$$` -> display KaTeX HTML+MathML.
 * Works identically in Node.js (SSR/API) and the browser without DOM globals.
 */
export function renderMathInHtml(
  html: string,
  options: { output?: MathOutputMode } = {},
): string {
  if (!html.includes('$') && !html.includes('\\(') && !html.includes('\\[')) return html;
  const fragment = parseFragment(html);
  walkAndRenderMath(fragment, options.output ?? 'htmlAndMathml');
  return serialize(fragment);
}
