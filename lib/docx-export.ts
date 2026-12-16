/**
 * OpenXML (.docx) exporter for Vietnamese K-12 exams and answer keys.
 *
 * Converts the A4 exam HTML AST (`parse5`) into Microsoft Word OpenXML using `docx`:
 *   - Honors `DocSettings` (font, size, line spacing, A4 portrait/landscape, margins).
 *   - Optional centered page numbers (`Trang X / Y`), footer prefix, and native `TextWatermark`.
 *   - `.doc-header` -> borderless 2-column table.
 *   - `.doc-grid` -> borderless 1/2/3/4-column choice table.
 *   - `.doc-boxed` (block OR inline `<span>`) -> bordered run/paragraph.
 *   - `.doc-dotted-lines` -> bottom-dotted paragraphs for handwritten answers.
 *   - `<table>` -> bordered grid table supporting `colspan`, `rowspan`, and nested tables.
 *   - `.doc-math` / `<math>` / `$...$` / `$$...$$` -> native Word OMML equations (or raw `$...$`
 *     when `mathMode: 'latex'` for MathType 7 `Toggle TeX` (`Alt+\`)).
 *   - Preprocesses `\ce{...}` chemistry formulas and `aligned`/`align*` `&` alignment markers
 *     so `docx/math` renders cleanly without raw commands or literal `&`.
 *   - `<figure><svg>` -> SVG + 300-DPI PNG fallback honoring resize scale & alignment.
 *   - `<img src="data:... | /api/images/... | /api/curated-bank/assets/...">` -> fetched, WebP
 *     converted to PNG when in browser, preserving exact natural aspect ratio & resize scale.
 */
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableBorders,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  type IParagraphOptions,
  type ParagraphChild,
} from 'docx';
import { latexToMath, Math as DocxMath, MathRun } from 'docx/math';
import { TextWatermark } from 'docx/watermarks';
import { parseFragment, serialize, type DefaultTreeAdapterMap } from 'parse5';
import {
  DEFAULT_DOC_MARGINS,
  fontSizePtForChoice,
  mmToPx,
  mmToTwips,
  normalizeDocSettings,
  wordFontNameForChoice,
  type DocSettings,
} from './doc-settings';
import { splitMath } from './math';

type ChildNode = DefaultTreeAdapterMap['childNode'];
type Element = DefaultTreeAdapterMap['element'];
type TextNode = DefaultTreeAdapterMap['textNode'];

const A4_SHORT_MM = 210;
const A4_LONG_MM = 297;

export type DocxMathMode = 'omml' | 'latex';

export type DocxExportOptions = {
  title: string;
  html: string;
  settings?: Partial<DocSettings>;
  showPageNumbers?: boolean;
  footerPrefix?: string;
  watermark?: string;
  mathMode?: DocxMathMode;
  assetBaseUrl?: string;
  onWarning?: (message: string) => void;
};

type ExportContext = {
  fontName: string;
  defaultHalfPt: number;
  twipsLine: number;
  contentWidthPx: number;
  mathMode: DocxMathMode;
  assetBaseUrl: string;
  warnings: string[];
  warn: (message: string) => void;
};

// 1x1 transparent PNG used only when running outside a browser canvas (e.g. Node unit tests).
const TRANSPARENT_1X1_PNG = Uint8Array.from([
  137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82, 0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0,
  0, 0, 31, 21, 196, 137, 0, 0, 0, 11, 73, 68, 65, 84, 120, 156, 99, 96, 0, 2, 0, 0, 5, 0, 1, 13,
  10, 45, 180, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130,
]);

type RunStyle = {
  bold?: boolean;
  italics?: boolean;
  underline?: boolean;
  strike?: boolean;
  superScript?: boolean;
  subScript?: boolean;
  color?: string;
  bgColor?: string;
  boxed?: boolean;
  sizeHalfPt?: number;
};

type DocxBlock = Paragraph | Table;

function isElement(node: ChildNode): node is Element {
  return 'tagName' in node;
}

function isTextNode(node: ChildNode): node is TextNode {
  return node.nodeName === '#text';
}

function attrOf(el: Element, name: string): string {
  return el.attrs?.find((a) => a.name.toLowerCase() === name.toLowerCase())?.value ?? '';
}

function classesOf(el: Element): Set<string> {
  return new Set(attrOf(el, 'class').split(/\s+/).filter(Boolean));
}

function textContent(node: ChildNode): string {
  if (isTextNode(node)) return node.value;
  if ('childNodes' in node && Array.isArray(node.childNodes)) {
    return node.childNodes.map(textContent).join('');
  }
  return '';
}

function styleProp(styleAttr: string, prop: string): string {
  for (const part of styleAttr.split(';')) {
    const idx = part.indexOf(':');
    if (idx <= 0) continue;
    if (part.slice(0, idx).trim().toLowerCase() === prop.toLowerCase()) {
      return part.slice(idx + 1).trim();
    }
  }
  return '';
}

const NAMED_COLORS: Record<string, string> = {
  yellow: 'FFFF00',
  gold: 'FFD700',
  lime: '00FF00',
  cyan: '00FFFF',
  aqua: '00FFFF',
  pink: 'FFC0CB',
  orange: 'FFA500',
  red: 'FF0000',
  blue: '0000FF',
  green: '008000',
  white: 'FFFFFF',
  black: '000000',
  gray: '808080',
  grey: '808080',
  lightgray: 'D3D3D3',
  lightgrey: 'D3D3D3',
};

function hexColor(raw: string): string | undefined {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed === 'transparent' || trimmed === 'inherit' || trimmed === 'initial') {
    return undefined;
  }
  const m6 = /^#([0-9a-f]{6})$/.exec(trimmed);
  if (m6) return m6[1].toUpperCase();
  const m3 = /^#([0-9a-f]{3})$/.exec(trimmed);
  if (m3) {
    return m3[1]
      .split('')
      .map((c) => c + c)
      .join('')
      .toUpperCase();
  }
  const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([0-9.]+))?\s*\)$/.exec(trimmed);
  if (rgb) {
    if (rgb[4] !== undefined && Number(rgb[4]) === 0) return undefined;
    return [rgb[1], rgb[2], rgb[3]]
      .map((v) => Math.max(0, Math.min(255, Number(v))).toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase();
  }
  return NAMED_COLORS[trimmed];
}

function alignmentFromStyle(
  styleAttr: string,
  defaultAlign?: (typeof AlignmentType)[keyof typeof AlignmentType],
) {
  const align = styleProp(styleAttr, 'text-align').toLowerCase();
  if (align === 'center') return AlignmentType.CENTER;
  if (align === 'right' || align === 'end') return AlignmentType.END;
  if (align === 'justify') return AlignmentType.BOTH;
  if (align === 'left' || align === 'start') return AlignmentType.START;
  return defaultAlign;
}

function findElement(root: Element, predicate: (el: Element) => boolean): Element | null {
  for (const child of root.childNodes ?? []) {
    if (!isElement(child)) continue;
    if (predicate(child)) return child;
    const nested = findElement(child, predicate);
    if (nested) return nested;
  }
  return null;
}

/** Converts the inner body of an mhchem `\ce{...}` expression into standard LaTeX for OMML. */
function convertMhchemBody(body: string): string {
  // Stash reaction arrows (including spaced conditions like ->[t^o, xt] or ->[][t^o])
  // before whitespace splitting so arrow parameters are never mangled as formulas.
  const arrowPlaceholders: string[] = [];
  const stashArrow = (tex: string) => {
    const idx = arrowPlaceholders.length;
    arrowPlaceholders.push(tex);
    return ` @@ARROW${idx}@@ `;
  };
  let out = body
    .replace(/<=>|<->/g, () => stashArrow('\\rightleftharpoons'))
    .replace(/->\[([^\]]*)\]\[([^\]]*)\]/g, (_m, a: string, b: string) => {
      const above = a.trim();
      const below = b.trim();
      if (above && below) return stashArrow(`\\xrightarrow[${below}]{${above}}`);
      if (above) return stashArrow(`\\xrightarrow{${above}}`);
      if (below) return stashArrow(`\\xrightarrow[${below}]{}`);
      return stashArrow('\\to');
    })
    .replace(/->\[([^\]]*)\]/g, (_m, a: string) => {
      const above = a.trim();
      return stashArrow(above ? `\\xrightarrow{${above}}` : '\\to');
    })
    .replace(/->/g, () => stashArrow('\\to'))
    .replace(/<-/g, () => stashArrow('\\leftarrow'));

  // Process whitespace-separated tokens so coefficients stay normal while formulas become upright.
  const tokens = out.split(/(\s+)/);
  out = tokens
    .map((tok) => {
      if (!tok || /^\s+$/.test(tok)) return tok;
      if (/^@@ARROW\d+@@$/.test(tok)) return tok;
      if (tok === '^' || tok === '(^)') return '\\uparrow';
      if (tok === 'v' || tok === '(v)') return '\\downarrow';
      if (tok.startsWith('\\') || tok === '+' || tok === '-' || tok === '=') return tok;

      // Preserve trailing gas/precipitate arrow if attached directly.
      let suffix = '';
      let core = tok;
      if (core.endsWith('(^)')) {
        suffix = '\\uparrow';
        core = core.slice(0, -3);
      } else if (core.endsWith('(v)')) {
        suffix = '\\downarrow';
        core = core.slice(0, -3);
      }

      // Extract leading stoichiometric integer/fraction coefficient (e.g., 2H2O -> 2 + H2O).
      const coeffMatch = /^(\d+(?:\/\d+)?)(.*)$/.exec(core);
      let coeff = '';
      if (coeffMatch && coeffMatch[2] && /^[A-Z(\[]/.test(coeffMatch[2])) {
        coeff = coeffMatch[1];
        core = coeffMatch[2];
      }

      // Convert charge caret notation like Fe^3+ or OH^- or SO4^{2-}.
      core = core.replace(/\^\{([^}]+)\}/g, '^{$1}');
      core = core.replace(/\^(\d*[+-])/g, '^{$1}');

      // Wrap element letters in \mathrm{...} and convert trailing digits after letters/) /] into subscripts.
      let res = '';
      let i = 0;
      while (i < core.length) {
        const ch = core[i];
        if (ch === '^' && core[i + 1] === '{') {
          const end = core.indexOf('}', i + 2);
          if (end > i) {
            res += core.slice(i, end + 1);
            i = end + 1;
            continue;
          }
        }
        if (/[A-Za-z]/.test(ch)) {
          let j = i;
          while (j < core.length && /[A-Za-z]/.test(core[j])) j += 1;
          res += `\\mathrm{${core.slice(i, j)}}`;
          i = j;
          // Digits immediately after element letters become subscripts (e.g. H2 -> H_{2}).
          let d = i;
          while (d < core.length && /\d/.test(core[d])) d += 1;
          if (d > i) {
            res += `_{${core.slice(i, d)}}`;
            i = d;
          }
          continue;
        }
        if ((ch === ')' || ch === ']') && /\d/.test(core[i + 1] ?? '')) {
          res += ch;
          i += 1;
          let d = i;
          while (d < core.length && /\d/.test(core[d])) d += 1;
          res += `_{${core.slice(i, d)}}`;
          i = d;
          continue;
        }
        res += ch;
        i += 1;
      }

      return `${coeff}${res}${suffix}`;
    })
    .join('');

  return out
    .replace(/@@ARROW(\d+)@@/g, (_m, i: string) => arrowPlaceholders[Number(i)] ?? '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function expandCeCommands(tex: string): string {
  let result = '';
  let i = 0;
  while (i < tex.length) {
    if (tex.startsWith('\\ce{', i) || tex.startsWith('\\pu{', i)) {
      const start = i + 4;
      let depth = 1;
      let j = start;
      while (j < tex.length && depth > 0) {
        if (tex[j] === '\\' && j + 1 < tex.length) {
          j += 2;
          continue;
        }
        if (tex[j] === '{') depth += 1;
        else if (tex[j] === '}') depth -= 1;
        j += 1;
      }
      if (depth === 0) {
        const inner = tex.slice(start, j - 1);
        result += tex.startsWith('\\ce{', i) ? convertMhchemBody(inner) : `\\text{${inner}}`;
        i = j;
        continue;
      }
    }
    result += tex[i];
    i += 1;
  }
  return result;
}

/**
 * Normalizes LaTeX idioms that `docx@9.x` `latexToMath` either rejects or outputs verbatim:
 *   - `\ce{...}` / `\pu{...}` chemistry macros -> standard LaTeX `\mathrm` + sub/superscripts.
 *   - `\begin{aligned}` / `\begin{align*}` / `\begin{align}` -> strips unescaped `&` tab markers
 *     because `docx/math` otherwise emits literal `&amp;` inside Word's `<m:eqArr>`.
 */
export function preprocessLatexForDocx(rawLatex: string): string {
  let tex = rawLatex.replace(/^\$\$?|\$\$?$/g, '').trim();
  if (!tex) return '';

  if (tex.includes('\\ce{') || tex.includes('\\pu{')) {
    tex = expandCeCommands(tex);
  }

  tex = tex.replace(
    /\\begin\{(aligned|align\*?|alignedat\*?|eqnarray\*?)\}([\s\S]*?)\\end\{\1\}/g,
    (_m, env: string, body: string) => {
      const cleaned = body.replace(/(^|[^\\])&/g, '$1 ');
      return `\\begin{${env}}${cleaned}\\end{${env}}`;
    },
  );

  return tex;
}

function makeTextRun(text: string, style: RunStyle, ctx: ExportContext): TextRun {
  return new TextRun({
    text,
    font: ctx.fontName,
    size: style.sizeHalfPt ?? ctx.defaultHalfPt,
    bold: style.bold,
    italics: style.italics,
    underline: style.underline ? {} : undefined,
    strike: style.strike,
    superScript: style.superScript,
    subScript: style.subScript,
    color: style.color,
    shading: style.bgColor
      ? { type: ShadingType.CLEAR, color: 'auto', fill: style.bgColor }
      : undefined,
    border: style.boxed
      ? { style: BorderStyle.SINGLE, size: 6, color: '222222', space: 1 }
      : undefined,
  });
}

function mathChildrenForLatex(
  rawLatex: string,
  display: boolean,
  style: RunStyle,
  ctx: ExportContext,
): ParagraphChild[] {
  const stripped = rawLatex.replace(/^\$\$?|\$\$?$/g, '').trim();
  if (!stripped) return [];

  if (ctx.mathMode === 'latex') {
    const wrapped = display ? `$$${stripped}$$` : `$${stripped}$`;
    return [makeTextRun(wrapped, style, ctx)];
  }

  const normalized = preprocessLatexForDocx(stripped);
  try {
    const components = latexToMath(normalized);
    return [new DocxMath({ children: [...components] })];
  } catch {
    ctx.warn(`Không chuyển được công thức sang Word Equation: ${stripped.slice(0, 60)}`);
    return [new DocxMath({ children: [new MathRun(stripped)] })];
  }
}

function extractLatexFromMathElement(node: Element): string {
  const dataLatex = attrOf(node, 'data-latex').trim();
  if (dataLatex) return dataLatex;

  const annotation = findElement(
    node,
    (el) =>
      el.tagName.toLowerCase() === 'annotation' &&
      attrOf(el, 'encoding').toLowerCase().includes('tex'),
  );
  if (annotation) {
    const annText = textContent(annotation).trim();
    if (annText) return annText;
  }

  const nestedMath =
    node.tagName.toLowerCase() === 'math'
      ? node
      : findElement(node, (el) => el.tagName.toLowerCase() === 'math');
  if (nestedMath) {
    const mAnnotation = findElement(
      nestedMath,
      (el) => el.tagName.toLowerCase() === 'annotation',
    );
    if (mAnnotation) {
      const t = textContent(mAnnotation).trim();
      if (t) return t;
    }
    return textContent(nestedMath).trim();
  }

  return textContent(node).trim();
}

function collectInlineRuns(nodes: ChildNode[], style: RunStyle, ctx: ExportContext): ParagraphChild[] {
  const out: ParagraphChild[] = [];
  for (const node of nodes) {
    if (isTextNode(node)) {
      const value = node.value.replace(/\u00a0/g, ' ');
      if (!value) continue;
      if (!value.includes('$')) {
        out.push(makeTextRun(value, style, ctx));
        continue;
      }
      for (const seg of splitMath(value)) {
        if (seg.type === 'text') {
          if (seg.value) out.push(makeTextRun(seg.value, style, ctx));
        } else {
          out.push(...mathChildrenForLatex(seg.latex, seg.display, style, ctx));
        }
      }
      continue;
    }

    if (!isElement(node)) continue;
    const tag = node.tagName.toLowerCase();
    const cls = classesOf(node);

    // Skip hidden duplicate visual tree emitted by KaTeX when rendering outside `.doc-math`.
    if (cls.has('katex-html') || cls.has('doc-watermark')) continue;

    if (tag === 'br') {
      out.push(new TextRun({ break: 1, font: ctx.fontName, size: style.sizeHalfPt ?? ctx.defaultHalfPt }));
      continue;
    }

    if (cls.has('doc-math') || cls.has('katex') || cls.has('katex-display') || tag === 'math') {
      const tex = extractLatexFromMathElement(node);
      if (tex) {
        const display =
          cls.has('doc-math-display') ||
          cls.has('katex-display') ||
          attrOf(node, 'display').toLowerCase() === 'block';
        out.push(...mathChildrenForLatex(tex, display, style, ctx));
      }
      continue;
    }

    const css = attrOf(node, 'style');
    const color = hexColor(styleProp(css, 'color') || attrOf(node, 'color'));
    const bgColor =
      hexColor(styleProp(css, 'background-color') || styleProp(css, 'background')) ??
      (tag === 'mark' ? 'FEF08A' : undefined);
    const boxed = style.boxed || cls.has('doc-boxed');
    const fontWeight = styleProp(css, 'font-weight').toLowerCase();
    const nextStyle: RunStyle = {
      ...style,
      bold:
        style.bold ||
        tag === 'b' ||
        tag === 'strong' ||
        fontWeight === 'bold' ||
        Number(fontWeight) >= 600 ||
        boxed,
      italics: style.italics || tag === 'i' || tag === 'em' || styleProp(css, 'font-style') === 'italic',
      underline: style.underline || tag === 'u' || styleProp(css, 'text-decoration').includes('underline'),
      strike: style.strike || tag === 's' || tag === 'del' || styleProp(css, 'text-decoration').includes('line-through'),
      superScript: style.superScript || tag === 'sup',
      subScript: style.subScript || tag === 'sub',
      boxed,
      ...(color ? { color } : {}),
      ...(bgColor ? { bgColor } : {}),
    };

    out.push(...collectInlineRuns(node.childNodes ?? [], nextStyle, ctx));
  }
  return out;
}

function hasPageBreak(el: Element): boolean {
  if (classesOf(el).has('page-break') || el.attrs?.some((a) => a.name.toLowerCase() === 'data-page-break')) {
    return true;
  }
  const style = attrOf(el, 'style').toLowerCase().replace(/\s+/g, '');
  return style.includes('page-break-after:always') || style.includes('break-after:page');
}

function parseCssLengthPx(raw: string, contentWidthPx: number): number | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  const pct = /^([0-9.]+)%$/.exec(s);
  if (pct) return (Number(pct[1]) / 100) * contentWidthPx;
  const px = /^([0-9.]+)(?:px)?$/.exec(s);
  if (px) return Number(px[1]);
  const mm = /^([0-9.]+)mm$/.exec(s);
  if (mm) return mmToPx(Number(mm[1]));
  const cm = /^([0-9.]+)cm$/.exec(s);
  if (cm) return mmToPx(Number(cm[1]) * 10);
  return null;
}

function resolveFigureTargetSize(
  naturalW: number,
  naturalH: number,
  figEl: Element,
  mediaEl: Element,
  ctx: ExportContext,
): { width: number; height: number } {
  const safeW = Number.isFinite(naturalW) && naturalW > 0 ? naturalW : 320;
  const safeH = Number.isFinite(naturalH) && naturalH > 0 ? naturalH : 220;
  const ratio = safeH / safeW;
  const maxWidth = Math.max(200, Math.round(ctx.contentWidthPx * 0.96));
  const maxHeight = 680;

  // Check explicit user resize metadata on <figure> or media element.
  const figScale = Number(attrOf(figEl, 'data-fig-scale') || attrOf(mediaEl, 'data-fig-scale'));
  const figBase = Number(attrOf(figEl, 'data-fig-base-width') || attrOf(mediaEl, 'data-fig-base-width'));
  const mediaCssW = parseCssLengthPx(styleProp(attrOf(mediaEl, 'style'), 'width'), ctx.contentWidthPx);
  const figCssW = parseCssLengthPx(styleProp(attrOf(figEl, 'style'), 'width'), ctx.contentWidthPx);
  const attrW = parseFloat(attrOf(mediaEl, 'width'));

  let targetW = safeW;
  if (Number.isFinite(figScale) && figScale > 0.1 && figScale <= 4) {
    const base = Number.isFinite(figBase) && figBase >= 40 ? figBase : Math.min(safeW, maxWidth * 0.65);
    targetW = base * figScale;
  } else if (mediaCssW && mediaCssW >= 24) {
    targetW = mediaCssW;
  } else if (figCssW && figCssW >= 24) {
    targetW = figCssW;
  } else if (Number.isFinite(attrW) && attrW >= 24) {
    targetW = attrW;
  } else if (safeW > 420) {
    // Cap oversized unresized high-DPI photos to a sensible exam width (~65% of A4 body).
    targetW = Math.min(safeW, Math.round(ctx.contentWidthPx * 0.72));
  }

  targetW = Math.max(48, Math.min(maxWidth, targetW));
  let targetH = targetW * ratio;
  if (targetH > maxHeight) {
    targetH = maxHeight;
    targetW = targetH / ratio;
  }

  return {
    width: Math.max(32, Math.round(targetW)),
    height: Math.max(24, Math.round(targetH)),
  };
}

function parseSvgNaturalDimensions(svgEl: Element): { width: number; height: number } {
  const wAttr = parseFloat(attrOf(svgEl, 'width'));
  const hAttr = parseFloat(attrOf(svgEl, 'height'));
  const vb = attrOf(svgEl, 'viewBox')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const vbW = vb.length === 4 && Number.isFinite(vb[2]) && vb[2] > 0 ? vb[2] : 0;
  const vbH = vb.length === 4 && Number.isFinite(vb[3]) && vb[3] > 0 ? vb[3] : 0;
  const rawW = Number.isFinite(wAttr) && wAttr > 0 ? wAttr : vbW || 280;
  const rawH = Number.isFinite(hAttr) && hAttr > 0 ? hAttr : vbH || 200;
  return { width: rawW, height: rawH };
}

/** Pure binary image header reader (PNG, GIF, JPEG) so aspect ratios work in both Node and browser. */
export function readRasterDimensions(
  bytes: Uint8Array,
  type: 'png' | 'jpg' | 'gif',
): { width: number; height: number } | null {
  try {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (type === 'png' && bytes.byteLength >= 24) {
      if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
        const width = view.getUint32(16, false);
        const height = view.getUint32(20, false);
        if (width > 0 && height > 0) return { width, height };
      }
    }
    if (type === 'gif' && bytes.byteLength >= 10) {
      const width = view.getUint16(6, true);
      const height = view.getUint16(8, true);
      if (width > 0 && height > 0) return { width, height };
    }
    if (type === 'jpg' && bytes.byteLength >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
      let offset = 2;
      while (offset + 9 < bytes.byteLength) {
        if (bytes[offset] !== 0xff) {
          offset += 1;
          continue;
        }
        const marker = bytes[offset + 1];
        if (
          (marker >= 0xc0 && marker <= 0xc3) ||
          (marker >= 0xc5 && marker <= 0xc7) ||
          (marker >= 0xc9 && marker <= 0xcb) ||
          (marker >= 0xcd && marker <= 0xcf)
        ) {
          const height = view.getUint16(offset + 5, false);
          const width = view.getUint16(offset + 7, false);
          if (width > 0 && height > 0) return { width, height };
          break;
        }
        if (marker === 0xd8 || marker === 0xd9 || marker === 0x01) {
          offset += 2;
          continue;
        }
        const segLen = view.getUint16(offset + 2, false);
        if (segLen < 2) break;
        offset += 2 + segLen;
      }
    }
  } catch {
    /* ignore malformed header */
  }
  return null;
}

async function svgToPngFallback(svgMarkup: string, width: number, height: number): Promise<Uint8Array> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return TRANSPARENT_1X1_PNG;
  }
  try {
    const dpiScale = 3;
    const blob = new Blob([svgMarkup], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('svg_load_error'));
        el.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(width * dpiScale));
      canvas.height = Math.max(1, Math.round(height * dpiScale));
      const ctx2d = canvas.getContext('2d');
      if (!ctx2d) return TRANSPARENT_1X1_PNG;
      ctx2d.fillStyle = '#ffffff';
      ctx2d.fillRect(0, 0, canvas.width, canvas.height);
      ctx2d.drawImage(img, 0, 0, canvas.width, canvas.height);
      const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!pngBlob) return TRANSPARENT_1X1_PNG;
      return new Uint8Array(await pngBlob.arrayBuffer());
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return TRANSPARENT_1X1_PNG;
  }
}

async function convertBlobToPngInBrowser(
  blob: Blob,
): Promise<{ bytes: Uint8Array; width: number; height: number } | null> {
  if (typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('img_decode_error'));
      el.src = url;
    });
    const width = img.naturalWidth || 320;
    const height = img.naturalHeight || 220;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx2d = canvas.getContext('2d');
    if (!ctx2d) return null;
    ctx2d.drawImage(img, 0, 0, width, height);
    const pngBlob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!pngBlob) return null;
    return { bytes: new Uint8Array(await pngBlob.arrayBuffer()), width, height };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

type ResolvedRaster = {
  type: 'png' | 'jpg' | 'gif';
  bytes: Uint8Array;
  width: number;
  height: number;
};

async function bytesToRaster(
  mimeRaw: string,
  bytes: Uint8Array,
  ctx: ExportContext,
): Promise<ResolvedRaster | null> {
  const mime = mimeRaw.toLowerCase().split(';')[0].trim();
  if (mime === 'image/webp' || mime === 'image/bmp') {
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const converted = await convertBlobToPngInBrowser(new Blob([copy.buffer], { type: mime }));
    if (converted) {
      return { type: 'png', ...converted };
    }
    ctx.warn('Không chuyển đổi được ảnh WebP sang PNG trong môi trường hiện tại.');
    return null;
  }
  const type: 'png' | 'jpg' | 'gif' =
    mime === 'image/jpeg' || mime === 'image/jpg'
      ? 'jpg'
      : mime === 'image/gif'
        ? 'gif'
        : 'png';
  const dims = readRasterDimensions(bytes, type);
  return {
    type,
    bytes,
    width: dims?.width ?? 320,
    height: dims?.height ?? 220,
  };
}

function base64ToUint8(b64: string): Uint8Array {
  const cleaned = b64.replace(/\s+/g, '');
  if (typeof atob === 'function') {
    const bin = atob(cleaned);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  return new Uint8Array(Buffer.from(cleaned, 'base64'));
}

async function resolveImageSource(
  rawSrc: string,
  ctx: ExportContext,
): Promise<ResolvedRaster | { type: 'svg'; markup: string; width: number; height: number } | null> {
  const src = rawSrc.trim();
  if (!src) return null;

  const dataMatch = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(src);
  if (dataMatch) {
    const mime = dataMatch[1].toLowerCase();
    const bytes = base64ToUint8(dataMatch[2]);
    if (mime === 'image/svg+xml') {
      const markup = new TextDecoder('utf-8').decode(bytes);
      const frag = parseFragment(markup);
      const svgNode = frag.childNodes.find((c): c is Element => isElement(c) && c.tagName.toLowerCase() === 'svg');
      const dims = svgNode ? parseSvgNaturalDimensions(svgNode) : { width: 280, height: 200 };
      return { type: 'svg', markup, ...dims };
    }
    return bytesToRaster(mime, bytes, ctx);
  }

  // Resolve relative or same-origin URL (e.g. /api/images/..., /api/curated-bank/assets/...).
  let fetchUrl = '';
  if (src.startsWith('/') && !src.startsWith('//')) {
    if (typeof window !== 'undefined' && window.location?.origin) {
      fetchUrl = `${window.location.origin}${src}`;
    } else if (ctx.assetBaseUrl) {
      fetchUrl = `${ctx.assetBaseUrl.replace(/\/$/, '')}${src}`;
    }
  } else if (/^https?:\/\//i.test(src)) {
    if (typeof window !== 'undefined' && window.location?.origin) {
      try {
        const parsed = new URL(src);
        if (parsed.origin === window.location.origin) fetchUrl = parsed.href;
      } catch {
        /* ignore invalid url */
      }
    } else if (ctx.assetBaseUrl) {
      try {
        const parsed = new URL(src);
        const base = new URL(ctx.assetBaseUrl);
        if (parsed.origin === base.origin) fetchUrl = parsed.href;
      } catch {
        /* ignore invalid url */
      }
    }
  }

  if (!fetchUrl || typeof fetch !== 'function') {
    ctx.warn(`Không tải được ảnh ngoài vào tệp Word: ${src.slice(0, 80)}`);
    return null;
  }

  try {
    const res = await fetch(fetchUrl, { credentials: 'include' });
    if (!res.ok) {
      ctx.warn(`Ảnh không tải được (HTTP ${res.status}): ${src.slice(0, 80)}`);
      return null;
    }
    const contentType = res.headers.get('content-type') || 'image/png';
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (contentType.toLowerCase().includes('image/svg')) {
      const markup = new TextDecoder('utf-8').decode(bytes);
      const frag = parseFragment(markup);
      const svgNode = frag.childNodes.find((c): c is Element => isElement(c) && c.tagName.toLowerCase() === 'svg');
      const dims = svgNode ? parseSvgNaturalDimensions(svgNode) : { width: 280, height: 200 };
      return { type: 'svg', markup, ...dims };
    }
    return bytesToRaster(contentType, bytes, ctx);
  } catch {
    ctx.warn(`Lỗi mạng khi nhúng ảnh vào tệp Word: ${src.slice(0, 80)}`);
    return null;
  }
}

function makeParagraph(
  children: ParagraphChild[],
  ctx: ExportContext,
  opts: Omit<IParagraphOptions, 'children'> = {},
): Paragraph {
  return new Paragraph({
    spacing: { before: 40, after: 80, line: ctx.twipsLine, ...opts.spacing },
    ...opts,
    children: children.length ? children : [makeTextRun('', {}, ctx)],
  });
}

function figureAlignment(el: Element) {
  const align = attrOf(el, 'data-fig-align').toLowerCase();
  if (align === 'left') return AlignmentType.START;
  if (align === 'right') return AlignmentType.END;
  return AlignmentType.CENTER;
}

async function convertFigure(el: Element, ctx: ExportContext): Promise<DocxBlock[]> {
  const blocks: DocxBlock[] = [];
  const align = figureAlignment(el);
  const svgEl =
    el.tagName.toLowerCase() === 'svg'
      ? el
      : findElement(el, (c) => c.tagName.toLowerCase() === 'svg');
  const imgEl =
    el.tagName.toLowerCase() === 'img'
      ? el
      : findElement(el, (c) => c.tagName.toLowerCase() === 'img');

  if (svgEl) {
    if (!svgEl.attrs?.some((a) => a.name.toLowerCase() === 'xmlns')) {
      svgEl.attrs = [...(svgEl.attrs ?? []), { name: 'xmlns', value: 'http://www.w3.org/2000/svg' }];
    }
    const svgMarkup = serialize({
      nodeName: '#document-fragment',
      childNodes: [svgEl],
    } as DefaultTreeAdapterMap['documentFragment']);
    const natural = parseSvgNaturalDimensions(svgEl);
    const { width, height } = resolveFigureTargetSize(natural.width, natural.height, el, svgEl, ctx);
    const fallbackPng = await svgToPngFallback(svgMarkup, width, height);
    blocks.push(
      makeParagraph(
        [
          new ImageRun({
            type: 'svg',
            data: new TextEncoder().encode(svgMarkup),
            fallback: { type: 'png', data: fallbackPng },
            transformation: { width, height },
          }),
        ],
        ctx,
        { alignment: align, spacing: { before: 80, after: 60 } },
      ),
    );
  } else if (imgEl) {
    const resolved = await resolveImageSource(attrOf(imgEl, 'src'), ctx);
    if (resolved) {
      const { width, height } = resolveFigureTargetSize(
        resolved.width,
        resolved.height,
        el,
        imgEl,
        ctx,
      );
      if (resolved.type === 'svg') {
        const fallbackPng = await svgToPngFallback(resolved.markup, width, height);
        blocks.push(
          makeParagraph(
            [
              new ImageRun({
                type: 'svg',
                data: new TextEncoder().encode(resolved.markup),
                fallback: { type: 'png', data: fallbackPng },
                transformation: { width, height },
              }),
            ],
            ctx,
            { alignment: align, spacing: { before: 80, after: 60 } },
          ),
        );
      } else {
        blocks.push(
          makeParagraph(
            [
              new ImageRun({
                type: resolved.type,
                data: resolved.bytes,
                transformation: { width, height },
              }),
            ],
            ctx,
            { alignment: align, spacing: { before: 80, after: 60 } },
          ),
        );
      }
    }
  }

  const captionEl = findElement(el, (c) => c.tagName.toLowerCase() === 'figcaption');
  if (captionEl) {
    const capText = textContent(captionEl).trim();
    if (capText) {
      blocks.push(
        makeParagraph([makeTextRun(capText, { italics: true, sizeHalfPt: Math.max(18, ctx.defaultHalfPt - 4) }, ctx)], ctx, {
          alignment: align,
        }),
      );
    }
  }
  return blocks;
}

const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  left: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideHorizontal: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
  insideVertical: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
};

const GRID_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: '555555' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: '555555' },
  left: { style: BorderStyle.SINGLE, size: 4, color: '555555' },
  right: { style: BorderStyle.SINGLE, size: 4, color: '555555' },
  insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: '555555' },
  insideVertical: { style: BorderStyle.SINGLE, size: 4, color: '555555' },
};

async function convertHeaderGrid(el: Element, ctx: ExportContext): Promise<DocxBlock[]> {
  const cols = (el.childNodes ?? []).filter(
    (c): c is Element => isElement(c) && classesOf(c).has('doc-header-col'),
  );
  if (!cols.length) return convertElementList(el.childNodes ?? [], {}, ctx);

  const cells: TableCell[] = [];
  for (let idx = 0; idx < Math.min(2, cols.length); idx += 1) {
    const col = cols[idx];
    const ps: Paragraph[] = [];
    for (const child of col.childNodes ?? []) {
      if (isElement(child) && ['p', 'div', 'h1', 'h2', 'h3'].includes(child.tagName.toLowerCase())) {
        const align = alignmentFromStyle(attrOf(child, 'style'), AlignmentType.CENTER);
        ps.push(
          makeParagraph(collectInlineRuns(child.childNodes ?? [], {}, ctx), ctx, {
            alignment: align,
            spacing: { before: 20, after: 40, line: ctx.twipsLine },
          }),
        );
      } else if (isTextNode(child) && child.value.trim()) {
        ps.push(
          makeParagraph([makeTextRun(child.value.trim(), {}, ctx)], ctx, {
            alignment: AlignmentType.CENTER,
            spacing: { before: 20, after: 40 },
          }),
        );
      }
    }
    const widthPct = cols.length === 2 ? (idx === 0 ? 44 : 56) : 100;
    cells.push(
      new TableCell({
        borders: NO_BORDERS,
        width: { size: widthPct, type: WidthType.PERCENTAGE },
        children: ps.length ? ps : [makeParagraph([], ctx)],
      }),
    );
  }

  return [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: NO_BORDERS,
      rows: [new TableRow({ children: cells })],
    }),
  ];
}

async function convertChoiceGrid(el: Element, ctx: ExportContext): Promise<DocxBlock[]> {
  const cells = (el.childNodes ?? []).filter(
    (c): c is Element =>
      isElement(c) &&
      (classesOf(c).has('doc-grid-cell') ||
        c.tagName.toLowerCase() === 'div' ||
        c.tagName.toLowerCase() === 'p'),
  );
  if (!cells.length) return [];

  const attrCols = Number(attrOf(el, 'data-columns'));
  const maxLen = Math.max(...cells.map((c) => textContent(c).trim().length), 1);
  const cols =
    Number.isInteger(attrCols) && attrCols >= 1 && attrCols <= 6
      ? attrCols
      : maxLen <= 18 && cells.length >= 4
        ? 4
        : maxLen <= 42 && cells.length >= 2
          ? 2
          : 1;

  const rows: TableRow[] = [];
  for (let i = 0; i < cells.length; i += cols) {
    const slice = cells.slice(i, i + cols);
    const rowCells: TableCell[] = [];
    for (const cell of slice) {
      const hasMedia = Boolean(
        findElement(cell, (c) => ['img', 'svg', 'figure'].includes(c.tagName.toLowerCase())),
      );
      const cellChildren = hasMedia
        ? await convertElementList(cell.childNodes ?? [], {}, ctx)
        : [
            makeParagraph(collectInlineRuns(cell.childNodes ?? [], {}, ctx), ctx, {
              spacing: { before: 20, after: 40, line: ctx.twipsLine },
            }),
          ];
      if (!cellChildren.length || cellChildren[cellChildren.length - 1] instanceof Table) {
        cellChildren.push(makeParagraph([], ctx));
      }
      rowCells.push(
        new TableCell({
          borders: NO_BORDERS,
          width: { size: Math.floor(100 / cols), type: WidthType.PERCENTAGE },
          children: cellChildren,
        }),
      );
    }
    while (rowCells.length < cols) {
      rowCells.push(
        new TableCell({
          borders: NO_BORDERS,
          width: { size: Math.floor(100 / cols), type: WidthType.PERCENTAGE },
          children: [makeParagraph([], ctx)],
        }),
      );
    }
    rows.push(new TableRow({ children: rowCells }));
  }

  return [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: NO_BORDERS,
      rows,
    }),
  ];
}

async function convertHtmlTable(el: Element, ctx: ExportContext): Promise<DocxBlock[]> {
  const trs: Array<{ row: Element; isHeader: boolean }> = [];
  for (const section of el.childNodes ?? []) {
    if (!isElement(section)) continue;
    const tag = section.tagName.toLowerCase();
    if (tag === 'tr') {
      trs.push({ row: section, isHeader: false });
    } else if (tag === 'thead' || tag === 'tbody' || tag === 'tfoot') {
      for (const child of section.childNodes ?? []) {
        if (isElement(child) && child.tagName.toLowerCase() === 'tr') {
          trs.push({ row: child, isHeader: tag === 'thead' });
        }
      }
    }
  }
  if (!trs.length) return [];

  const rows: TableRow[] = [];
  for (const { row, isHeader } of trs) {
    const cellNodes = (row.childNodes ?? []).filter(
      (c): c is Element => isElement(c) && ['td', 'th'].includes(c.tagName.toLowerCase()),
    );
    if (!cellNodes.length) continue;
    const tableCells: TableCell[] = [];
    for (const cell of cellNodes) {
      const boldCell = isHeader || cell.tagName.toLowerCase() === 'th';
      const innerBlocks = await convertElementList(cell.childNodes ?? [], { bold: boldCell }, ctx);
      const cellChildren: DocxBlock[] = innerBlocks.length
        ? [...innerBlocks]
        : [makeParagraph(collectInlineRuns(cell.childNodes ?? [], { bold: boldCell }, ctx), ctx)];
      // OOXML requires a <w:tc> to end with a <w:p>, never directly with a nested <w:tbl>.
      if (cellChildren[cellChildren.length - 1] instanceof Table) {
        cellChildren.push(makeParagraph([], ctx, { spacing: { before: 0, after: 0 } }));
      }
      const colSpan = Number(attrOf(cell, 'colspan'));
      const rowSpan = Number(attrOf(cell, 'rowspan'));
      tableCells.push(
        new TableCell({
          borders: GRID_BORDERS,
          columnSpan: Number.isInteger(colSpan) && colSpan > 1 ? colSpan : undefined,
          rowSpan: Number.isInteger(rowSpan) && rowSpan > 1 ? rowSpan : undefined,
          margins: { top: 80, bottom: 80, left: 120, right: 120 },
          children: cellChildren,
        }),
      );
    }
    rows.push(new TableRow({ children: tableCells, tableHeader: isHeader }));
  }

  return rows.length
    ? [
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          borders: TableBorders.NONE,
          rows,
        }),
      ]
    : [];
}

function convertDottedLines(el: Element, ctx: ExportContext): DocxBlock[] {
  const cls = classesOf(el);
  if (cls.has('doc-dotted-line') && !cls.has('doc-dotted-lines')) {
    return [
      new Paragraph({
        spacing: { before: 120, after: 60, line: ctx.twipsLine },
        border: {
          bottom: { style: BorderStyle.DOTTED, size: 6, color: '555555', space: 2 },
        },
        children: [makeTextRun('', {}, ctx)],
      }),
    ];
  }
  const lineNodes = (el.childNodes ?? []).filter(
    (c): c is Element => isElement(c) && classesOf(c).has('doc-dotted-line'),
  );
  const count = Math.max(1, Math.min(40, lineNodes.length || Number(attrOf(el, 'data-lines')) || 4));
  const out: Paragraph[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push(
      new Paragraph({
        spacing: { before: 120, after: 60, line: ctx.twipsLine },
        border: {
          bottom: { style: BorderStyle.DOTTED, size: 6, color: '555555', space: 2 },
        },
        children: [makeTextRun('', {}, ctx)],
      }),
    );
  }
  return out;
}

function hasMediaDescendant(nodes: ChildNode[]): boolean {
  for (const n of nodes) {
    if (!isElement(n)) continue;
    const t = n.tagName.toLowerCase();
    if (t === 'img' || t === 'svg' || t === 'figure') return true;
    if (n.childNodes?.length && hasMediaDescendant(n.childNodes)) return true;
  }
  return false;
}

async function convertListNode(
  listEl: Element,
  inheritedStyle: RunStyle,
  ctx: ExportContext,
  depth = 0,
): Promise<DocxBlock[]> {
  const tag = listEl.tagName.toLowerCase();
  const rawStart = attrOf(listEl, 'start').trim();
  const startAttr = rawStart ? Number(rawStart) : Number.NaN;
  let idx = tag === 'ol' && Number.isInteger(startAttr) ? startAttr : 1;
  const indentLeft = 420 + depth * 320;
  const blocks: DocxBlock[] = [];

  for (const child of listEl.childNodes ?? []) {
    if (!isElement(child) || child.tagName.toLowerCase() !== 'li') continue;
    const bullet = depth === 0 ? '• ' : depth === 1 ? '◦ ' : '▪ ';
    const prefix = tag === 'ol' ? `${idx}. ` : bullet;
    idx += 1;

    const inlineParts: ChildNode[] = [];
    const nestedLists: Element[] = [];
    for (const sub of child.childNodes ?? []) {
      if (isElement(sub) && (sub.tagName.toLowerCase() === 'ul' || sub.tagName.toLowerCase() === 'ol')) {
        nestedLists.push(sub);
      } else {
        inlineParts.push(sub);
      }
    }

    if (hasMediaDescendant(inlineParts)) {
      const innerBlocks = await convertElementList(inlineParts, inheritedStyle, ctx);
      if (innerBlocks.length) blocks.push(...innerBlocks);
    } else {
      const runs = [
        makeTextRun(prefix, inheritedStyle, ctx),
        ...collectInlineRuns(inlineParts, inheritedStyle, ctx),
      ];
      blocks.push(
        makeParagraph(runs, ctx, {
          indent: { left: indentLeft, hanging: 220 },
          spacing: { before: 20, after: 60, line: ctx.twipsLine },
        }),
      );
    }
    for (const nested of nestedLists) {
      blocks.push(...(await convertListNode(nested, inheritedStyle, ctx, depth + 1)));
    }
  }
  return blocks;
}

function wrapStyledContainer(
  innerBlocks: DocxBlock[],
  kind: 'context' | 'boxed' | 'explanation',
  ctx: ExportContext,
): Table {
  const safeChildren: DocxBlock[] = innerBlocks.length ? [...innerBlocks] : [makeParagraph([], ctx)];
  if (safeChildren[safeChildren.length - 1] instanceof Table) {
    safeChildren.push(makeParagraph([], ctx, { spacing: { before: 0, after: 0 } }));
  }
  const borders =
    kind === 'boxed'
      ? {
          top: { style: BorderStyle.SINGLE, size: 8, color: '222222' },
          bottom: { style: BorderStyle.SINGLE, size: 8, color: '222222' },
          left: { style: BorderStyle.SINGLE, size: 8, color: '222222' },
          right: { style: BorderStyle.SINGLE, size: 8, color: '222222' },
        }
      : kind === 'explanation'
        ? {
            top: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            bottom: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
            left: { style: BorderStyle.SINGLE, size: 12, color: '555555' },
            right: { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' },
          }
        : {
            top: { style: BorderStyle.SINGLE, size: 4, color: 'BBBBBB' },
            bottom: { style: BorderStyle.SINGLE, size: 4, color: 'BBBBBB' },
            left: { style: BorderStyle.SINGLE, size: 16, color: '333333' },
            right: { style: BorderStyle.SINGLE, size: 4, color: 'BBBBBB' },
          };
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: TableBorders.NONE,
    rows: [
      new TableRow({
        children: [
          new TableCell({
            borders,
            shading:
              kind === 'context'
                ? { type: ShadingType.CLEAR, color: 'auto', fill: 'F6F7F9' }
                : kind === 'explanation'
                  ? { type: ShadingType.CLEAR, color: 'auto', fill: 'FAFAFA' }
                  : undefined,
            margins: { top: 80, bottom: 80, left: 160, right: 140 },
            children: safeChildren,
          }),
        ],
      }),
    ],
  });
}

async function convertElementList(
  nodes: ChildNode[],
  inheritedStyle: RunStyle,
  ctx: ExportContext,
): Promise<DocxBlock[]> {
  const blocks: DocxBlock[] = [];
  let inlineBuffer: ChildNode[] = [];

  const flushInline = () => {
    if (!inlineBuffer.length) return;
    const runs = collectInlineRuns(inlineBuffer, inheritedStyle, ctx);
    inlineBuffer = [];
    if (runs.length) blocks.push(makeParagraph(runs, ctx));
  };

  for (const node of nodes) {
    if (isTextNode(node)) {
      if (node.value.trim()) inlineBuffer.push(node);
      continue;
    }
    if (!isElement(node)) continue;

    const tag = node.tagName.toLowerCase();
    const cls = classesOf(node);

    if (cls.has('doc-watermark')) continue;

    if (cls.has('doc-header')) {
      flushInline();
      blocks.push(...(await convertHeaderGrid(node, ctx)));
      continue;
    }

    if (cls.has('doc-grid')) {
      flushInline();
      blocks.push(...(await convertChoiceGrid(node, ctx)));
      continue;
    }

    if (cls.has('doc-dotted-lines')) {
      flushInline();
      blocks.push(...convertDottedLines(node, ctx));
      continue;
    }

    if (cls.has('doc-dotted-line')) {
      flushInline();
      blocks.push(...convertDottedLines(node, ctx));
      continue;
    }

    if (hasPageBreak(node)) {
      flushInline();
      blocks.push(new Paragraph({ children: [new PageBreak()] }));
      continue;
    }

    if (tag === 'figure' || tag === 'svg' || tag === 'img') {
      flushInline();
      blocks.push(...(await convertFigure(node, ctx)));
      continue;
    }

    if (tag === 'hr') {
      flushInline();
      blocks.push(
        new Paragraph({
          spacing: { before: 80, after: 80 },
          border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: '888888', space: 1 } },
          children: [],
        }),
      );
      continue;
    }

    if (tag === 'table') {
      flushInline();
      blocks.push(...(await convertHtmlTable(node, ctx)));
      continue;
    }

    if (tag === 'ul' || tag === 'ol') {
      flushInline();
      blocks.push(...(await convertListNode(node, inheritedStyle, ctx, 0)));
      continue;
    }

    if (/^h[1-6]$/.test(tag)) {
      flushInline();
      const sizeHalfPt =
        tag === 'h1' ? ctx.defaultHalfPt + 6 : tag === 'h2' ? ctx.defaultHalfPt + 2 : ctx.defaultHalfPt;
      const defaultAlign = tag === 'h1' ? AlignmentType.CENTER : undefined;
      const alignment = alignmentFromStyle(attrOf(node, 'style'), defaultAlign);
      const runs = collectInlineRuns(
        node.childNodes ?? [],
        { ...inheritedStyle, bold: true, sizeHalfPt },
        ctx,
      );
      blocks.push(
        makeParagraph(runs, ctx, {
          alignment,
          spacing: { before: 140, after: 100, line: ctx.twipsLine },
        }),
      );
      continue;
    }

    if (tag === 'p' || tag === 'blockquote' || tag === 'div') {
      const hasBlockChildren = (node.childNodes ?? []).some(
        (c) =>
          isElement(c) &&
          ['p', 'div', 'h1', 'h2', 'h3', 'h4', 'table', 'figure', 'svg', 'img', 'ul', 'ol', 'hr', 'blockquote'].includes(
            c.tagName.toLowerCase(),
          ),
      );
      const isContext = tag === 'blockquote' || cls.has('doc-context');
      const boxed = cls.has('doc-boxed');
      const isExplanation = cls.has('doc-explanation');
      if ((tag === 'div' || tag === 'blockquote') && hasBlockChildren) {
        flushInline();
        const inner = await convertElementList(node.childNodes ?? [], inheritedStyle, ctx);
        if (boxed || isContext || isExplanation) {
          blocks.push(wrapStyledContainer(inner, boxed ? 'boxed' : isExplanation ? 'explanation' : 'context', ctx));
        } else {
          blocks.push(...inner);
        }
        continue;
      }
      // Unwrap inline <p> containing a nested (even span-wrapped) <img>/<svg>/<figure>
      if (tag === 'p' && hasMediaDescendant(node.childNodes ?? [])) {
        flushInline();
        blocks.push(...(await convertElementList(node.childNodes ?? [], inheritedStyle, ctx)));
        continue;
      }

      flushInline();
      const css = attrOf(node, 'style');
      const alignment = alignmentFromStyle(css);
      const runs = collectInlineRuns(node.childNodes ?? [], inheritedStyle, ctx);
      const para = makeParagraph(runs, ctx, { alignment });
      if (boxed || isContext || isExplanation) {
        blocks.push(wrapStyledContainer([para], boxed ? 'boxed' : isExplanation ? 'explanation' : 'context', ctx));
      } else {
        blocks.push(para);
      }
      continue;
    }

    inlineBuffer.push(node);
  }

  flushInline();
  return blocks;
}

export async function buildDocxDocument(options: DocxExportOptions): Promise<Document> {
  const settings = options.settings ? normalizeDocSettings(options.settings) : null;
  const margins = settings?.margins ?? DEFAULT_DOC_MARGINS;
  const isLandscape = settings?.orientation === 'landscape';
  const pageWidthMm = isLandscape ? A4_LONG_MM : A4_SHORT_MM;

  const fontName = settings ? wordFontNameForChoice(settings.font) : 'Times New Roman';
  const defaultHalfPt = settings ? fontSizePtForChoice(settings.fontSize) * 2 : 26; // 13pt
  const twipsLine = settings ? Math.round(Number(settings.lineHeight) * 240) : 312;
  const contentWidthPx = mmToPx(pageWidthMm - margins.left - margins.right);
  const warnings: string[] = [];

  const ctx: ExportContext = {
    fontName,
    defaultHalfPt,
    twipsLine,
    contentWidthPx,
    mathMode: options.mathMode ?? 'omml',
    assetBaseUrl: options.assetBaseUrl ?? '',
    warnings,
    warn: (msg) => {
      warnings.push(msg);
      options.onWarning?.(msg);
    },
  };

  const fragment = parseFragment(options.html || '');
  const children = await convertElementList(fragment.childNodes ?? [], {}, ctx);
  if (!children.length && options.title.trim()) {
    children.push(
      makeParagraph([makeTextRun(options.title.trim(), { bold: true, sizeHalfPt: defaultHalfPt + 6 }, ctx)], ctx, {
        alignment: AlignmentType.CENTER,
      }),
    );
  }

  const watermarkText = (options.watermark ?? settings?.watermark ?? '').trim();
  const showPageNumbers = options.showPageNumbers ?? (settings ? settings.showPageNumbers : false);
  const footerPrefix = (options.footerPrefix ?? settings?.footerPrefix ?? '').trim();

  const headers = watermarkText
    ? {
        default: new Header({
          children: [
            new Paragraph({
              children: [
                new TextWatermark({
                  text: watermarkText,
                  font: fontName,
                  color: 'B8B8B8',
                  opacity: 0.35,
                  layout: 'diagonal',
                }),
              ],
            }),
          ],
        }),
      }
    : undefined;

  const footers = showPageNumbers
    ? {
        default: new Footer({
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [
                ...(footerPrefix
                  ? [new TextRun({ text: `${footerPrefix} — `, font: fontName, size: 18, color: '555555' })]
                  : []),
                new TextRun({ text: 'Trang ', font: fontName, size: 18, color: '555555' }),
                new TextRun({ children: [PageNumber.CURRENT], font: fontName, size: 18, color: '555555' }),
                new TextRun({ text: ' / ', font: fontName, size: 18, color: '555555' }),
                new TextRun({ children: [PageNumber.TOTAL_PAGES], font: fontName, size: 18, color: '555555' }),
              ],
            }),
          ],
        }),
      }
    : undefined;

  return new Document({
    title: options.title,
    creator: 'Hỗ trợ giáo viên',
    sections: [
      {
        properties: {
          page: {
            size: {
              width: mmToTwips(A4_SHORT_MM),
              height: mmToTwips(A4_LONG_MM),
              orientation: isLandscape ? PageOrientation.LANDSCAPE : PageOrientation.PORTRAIT,
            },
            margin: {
              top: mmToTwips(margins.top),
              bottom: mmToTwips(showPageNumbers ? Math.max(margins.bottom, 15) : margins.bottom),
              left: mmToTwips(margins.left),
              right: mmToTwips(margins.right),
            },
          },
        },
        headers,
        footers,
        children,
      },
    ],
  });
}

export async function exportDocxBuffer(options: DocxExportOptions): Promise<Uint8Array> {
  const doc = await buildDocxDocument(options);
  return Packer.toBuffer(doc);
}

export async function exportDocxBlob(options: DocxExportOptions): Promise<Blob> {
  const doc = await buildDocxDocument(options);
  return Packer.toBlob(doc);
}

export function safeDocxFilename(title: string): string {
  const cleaned = title
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .trim()
    .replace(/\s+/g, ' ');
  return `${cleaned || 'de-thi'}.docx`;
}

export async function downloadDocx(
  options: DocxExportOptions & { filename?: string },
): Promise<void> {
  const blob = await exportDocxBlob(options);
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = options.filename ?? safeDocxFilename(options.title);
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
