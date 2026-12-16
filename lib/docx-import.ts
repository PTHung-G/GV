/**
 * Pure client-side Word (.docx) OOXML Importer.
 * Unpacks standard `.docx` ZIP archives via Web `DecompressionStream('deflate-raw')`
 * (with `fflate` fallback), extracts paragraphs, headings, tables (`colspan`/`rowspan`
 * + borderless 2-column exam headers), embedded raster images, and Office MathML (`<m:oMath>`)
 * into clean exam HTML with `$...$` KaTeX notation and `.doc-question` / `.doc-grid` blocks.
 *
 * Also detects legacy MathType OLE equations and unsupported WMF/EMF images so they are
 * surfaced as clear placeholders + structured `warnings` instead of broken `<img>` tags.
 */

import { inflateSync } from 'fflate';
import { sanitizeExamHtml } from './html-sanitize';

export type DocxImportResult = {
  title: string;
  html: string;
  warnings: string[];
};

type ZipEntry = {
  name: string;
  compressionMethod: number;
  compressedData: Uint8Array;
  uncompressedSize: number;
};

function readUint16LE(buf: Uint8Array, offset: number): number {
  return buf[offset] | (buf[offset + 1] << 8);
}

function readUint32LE(buf: Uint8Array, offset: number): number {
  return (
    (buf[offset] |
      (buf[offset + 1] << 8) |
      (buf[offset + 2] << 16) |
      (buf[offset + 3] << 24)) >>>
    0
  );
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream !== 'undefined') {
    const ds = new DecompressionStream('deflate-raw');
    const writer = ds.writable.getWriter();
    void writer.write(new Uint8Array(compressed));
    void writer.close();
    const res = new Response(ds.readable);
    const ab = await res.arrayBuffer();
    return new Uint8Array(ab);
  }
  return inflateSync(compressed);
}

const MAX_DOCX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_DOCX_INFLATED_BYTES = 40 * 1024 * 1024;

function parseZipEntries(buffer: ArrayBuffer): Map<string, ZipEntry> {
  if (buffer.byteLength > MAX_DOCX_FILE_BYTES) {
    throw new Error('Tệp Word vượt quá giới hạn 25 MB.');
  }
  const bytes = new Uint8Array(buffer);
  const entries = new Map<string, ZipEntry>();
  const decoder = new TextDecoder('utf-8');

  // Locate End of Central Directory (EOCD) signature 0x06054b50
  let eocdOffset = -1;
  const minOffset = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= minOffset; i -= 1) {
    if (readUint32LE(bytes, i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Tệp không đúng định dạng Word (.docx).');
  }

  const totalEntries = readUint16LE(bytes, eocdOffset + 10);
  const cdOffset = readUint32LE(bytes, eocdOffset + 16);
  let ptr = cdOffset;

  for (let idx = 0; idx < totalEntries && ptr + 46 <= bytes.length; idx += 1) {
    if (readUint32LE(bytes, ptr) !== 0x02014b50) break;
    const compressionMethod = readUint16LE(bytes, ptr + 10);
    const compressedSize = readUint32LE(bytes, ptr + 20);
    const uncompressedSize = readUint32LE(bytes, ptr + 24);
    const nameLen = readUint16LE(bytes, ptr + 28);
    const extraLen = readUint16LE(bytes, ptr + 30);
    const commentLen = readUint16LE(bytes, ptr + 32);
    const localHeaderOffset = readUint32LE(bytes, ptr + 42);
    const name = decoder.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
    ptr += 46 + nameLen + extraLen + commentLen;

    if (localHeaderOffset + 30 > bytes.length) continue;
    if (readUint32LE(bytes, localHeaderOffset) !== 0x04034b50) continue;
    const localNameLen = readUint16LE(bytes, localHeaderOffset + 26);
    const localExtraLen = readUint16LE(bytes, localHeaderOffset + 28);
    const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
    if (dataStart + compressedSize > bytes.length) continue;

    entries.set(name, {
      name,
      compressionMethod,
      compressedData: bytes.subarray(dataStart, dataStart + compressedSize),
      uncompressedSize,
    });
  }

  return entries;
}

async function extractEntryBytes(
  entry: ZipEntry,
  budget?: { used: number },
): Promise<Uint8Array> {
  if (entry.uncompressedSize > MAX_DOCX_INFLATED_BYTES) {
    throw new Error('Nội dung tệp Word vượt quá giới hạn giải nén cho phép (40 MB).');
  }
  let out: Uint8Array;
  if (entry.compressionMethod === 0) out = entry.compressedData;
  else if (entry.compressionMethod === 8) out = await inflateRawBytes(entry.compressedData);
  else throw new Error(`Phương thức nén không hỗ trợ (${entry.compressionMethod}).`);
  if (budget) {
    budget.used += out.byteLength;
    if (budget.used > MAX_DOCX_INFLATED_BYTES) {
      throw new Error('Nội dung tệp Word vượt quá giới hạn giải nén cho phép (40 MB).');
    }
  }
  return out;
}

function uint8ToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let binary = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(binary);
  }
  return Buffer.from(bytes).toString('base64');
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function localTag(node: Element): string {
  return node.localName || node.tagName.split(':').pop() || '';
}

function firstChildByLocal(parent: Element, name: string): Element | null {
  for (const child of Array.from(parent.children)) {
    if (localTag(child) === name) return child;
  }
  return null;
}

function getAttrByLocal(el: Element, name: string): string {
  for (const attr of Array.from(el.attributes)) {
    const local = attr.localName || attr.name.split(':').pop() || '';
    if (local === name) return attr.value;
  }
  return '';
}

/**
 * Evaluates a WordprocessingML boolean toggle tag (`<w:b/>`, `<w:b w:val="0"/>`,
 * `<w:i w:val="false"/>`, `<w:u w:val="none"/>`).
 */
export function isWordToggleOn(valAttr: string | null | undefined, isUnderline = false): boolean {
  if (valAttr === null || valAttr === undefined || valAttr === '') return true;
  const v = valAttr.trim().toLowerCase();
  if (v === '0' || v === 'false' || v === 'off') return false;
  if (isUnderline && v === 'none') return false;
  return true;
}

const UNICODE_TO_TEX: Record<string, string> = {
  '±': '\\pm ',
  '∓': '\\mp ',
  '×': '\\times ',
  '÷': '\\div ',
  '·': '\\cdot ',
  '−': '-',
  '≤': '\\le ',
  '≥': '\\ge ',
  '≠': '\\ne ',
  '≈': '\\approx ',
  '≡': '\\equiv ',
  '∞': '\\infty ',
  '∈': '\\in ',
  '∉': '\\notin ',
  '⊂': '\\subset ',
  '⊆': '\\subseteq ',
  '∪': '\\cup ',
  '∩': '\\cap ',
  '∅': '\\varnothing ',
  '∀': '\\forall ',
  '∃': '\\exists ',
  '⇒': '\\Rightarrow ',
  '⇔': '\\Leftrightarrow ',
  '→': '\\to ',
  '←': '\\leftarrow ',
  '↔': '\\leftrightarrow ',
  '⊥': '\\perp ',
  '∥': '\\parallel ',
  '∠': '\\angle ',
  '△': '\\triangle ',
  '°': '^\\circ ',
  'α': '\\alpha ',
  'β': '\\beta ',
  'γ': '\\gamma ',
  'Δ': '\\Delta ',
  'δ': '\\delta ',
  'λ': '\\lambda ',
  'μ': '\\mu ',
  'π': '\\pi ',
  'σ': '\\sigma ',
  'φ': '\\varphi ',
  'ϕ': '\\phi ',
  'Ω': '\\Omega ',
  'ω': '\\omega ',
};

const KNOWN_OMML_FUNCS = new Set([
  'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'arcsin', 'arccos', 'arctan',
  'sinh', 'cosh', 'tanh', 'log', 'ln', 'lg', 'lim', 'max', 'min', 'sup', 'inf', 'det', 'exp', 'gcd',
]);

function convertOmmlNode(node: Element): string {
  const tag = localTag(node);

  if (tag === 't') {
    const raw = node.textContent ?? '';
    let out = '';
    for (const ch of raw) {
      out += UNICODE_TO_TEX[ch] ?? ch;
    }
    return out;
  }

  if (tag === 'f') {
    const pr = firstChildByLocal(node, 'fPr');
    const typeEl = pr ? firstChildByLocal(pr, 'type') : null;
    const fType = typeEl ? getAttrByLocal(typeEl, 'val') : '';
    const num = firstChildByLocal(node, 'num');
    const den = firstChildByLocal(node, 'den');
    const n = num ? convertOmmlChildren(num) : '';
    const d = den ? convertOmmlChildren(den) : '';
    if (fType === 'noBar') return `\\binom{${n}}{${d}}`;
    return `\\frac{${n}}{${d}}`;
  }

  if (tag === 'rad') {
    const deg = firstChildByLocal(node, 'deg');
    const degTex = deg ? convertOmmlChildren(deg).trim() : '';
    const base = firstChildByLocal(node, 'e');
    return degTex
      ? `\\sqrt[${degTex}]{${base ? convertOmmlChildren(base) : ''}}`
      : `\\sqrt{${base ? convertOmmlChildren(base) : ''}}`;
  }

  if (tag === 'sSup') {
    const base = firstChildByLocal(node, 'e');
    const sup = firstChildByLocal(node, 'sup');
    return `{${base ? convertOmmlChildren(base) : ''}}^{${sup ? convertOmmlChildren(sup) : ''}}`;
  }

  if (tag === 'sSub') {
    const base = firstChildByLocal(node, 'e');
    const sub = firstChildByLocal(node, 'sub');
    return `{${base ? convertOmmlChildren(base) : ''}}_{${sub ? convertOmmlChildren(sub) : ''}}`;
  }

  if (tag === 'sSubSup') {
    const base = firstChildByLocal(node, 'e');
    const sub = firstChildByLocal(node, 'sub');
    const sup = firstChildByLocal(node, 'sup');
    return `{${base ? convertOmmlChildren(base) : ''}}_{${sub ? convertOmmlChildren(sub) : ''}}^{${sup ? convertOmmlChildren(sup) : ''}}`;
  }

  if (tag === 'sPre') {
    const base = firstChildByLocal(node, 'e');
    const sub = firstChildByLocal(node, 'sub');
    const sup = firstChildByLocal(node, 'sup');
    const s = sub ? convertOmmlChildren(sub).trim() : '';
    const p = sup ? convertOmmlChildren(sup).trim() : '';
    return `{}${s ? `_{${s}}` : ''}${p ? `^{${p}}` : ''}${base ? convertOmmlChildren(base) : ''}`;
  }

  if (tag === 'nary') {
    const pr = firstChildByLocal(node, 'naryPr');
    const chrEl = pr ? firstChildByLocal(pr, 'chr') : null;
    const chr = chrEl ? getAttrByLocal(chrEl, 'val') : '∫';
    const op = chr === '∑' ? '\\sum' : chr === '∏' ? '\\prod' : chr === '⋃' ? '\\bigcup' : chr === '⋂' ? '\\bigcap' : '\\int';
    const sub = firstChildByLocal(node, 'sub');
    const sup = firstChildByLocal(node, 'sup');
    const base = firstChildByLocal(node, 'e');
    const subTex = sub ? convertOmmlChildren(sub).trim() : '';
    const supTex = sup ? convertOmmlChildren(sup).trim() : '';
    return `${op}${subTex ? `_{${subTex}}` : ''}${supTex ? `^{${supTex}}` : ''} ${base ? convertOmmlChildren(base) : ''}`;
  }

  if (tag === 'func') {
    const fName = firstChildByLocal(node, 'fName');
    const arg = firstChildByLocal(node, 'e');
    const rawName = fName ? convertOmmlChildren(fName).trim() : '';
    const fnTex = KNOWN_OMML_FUNCS.has(rawName) ? `\\${rawName}` : rawName;
    const argTex = arg ? convertOmmlChildren(arg).trim() : '';
    return `${fnTex} ${argTex}`.trim();
  }

  if (tag === 'limLow') {
    const base = firstChildByLocal(node, 'e');
    const lim = firstChildByLocal(node, 'lim');
    const baseTex = base ? convertOmmlChildren(base).trim() : '\\lim';
    const op = KNOWN_OMML_FUNCS.has(baseTex) ? `\\${baseTex}` : baseTex;
    return `${op}_{${lim ? convertOmmlChildren(lim) : ''}}`;
  }

  if (tag === 'limUpp') {
    const base = firstChildByLocal(node, 'e');
    const lim = firstChildByLocal(node, 'lim');
    return `\\overset{${lim ? convertOmmlChildren(lim) : ''}}{${base ? convertOmmlChildren(base) : ''}}`;
  }

  if (tag === 'bar') {
    const pr = firstChildByLocal(node, 'barPr');
    const posEl = pr ? firstChildByLocal(pr, 'pos') : null;
    const pos = posEl ? getAttrByLocal(posEl, 'val') : 'top';
    const base = firstChildByLocal(node, 'e');
    const inner = base ? convertOmmlChildren(base) : '';
    return pos === 'bot' ? `\\underline{${inner}}` : `\\overline{${inner}}`;
  }

  if (tag === 'groupChr') {
    const pr = firstChildByLocal(node, 'groupChrPr');
    const posEl = pr ? firstChildByLocal(pr, 'pos') : null;
    const chrEl = pr ? firstChildByLocal(pr, 'chr') : null;
    const pos = posEl ? getAttrByLocal(posEl, 'val') : 'bot';
    const chr = chrEl ? getAttrByLocal(chrEl, 'val') : '';
    const base = firstChildByLocal(node, 'e');
    const inner = base ? convertOmmlChildren(base) : '';
    if (chr === '→' || chr === '⃗') return `\\overrightarrow{${inner}}`;
    return pos === 'top' ? `\\overbrace{${inner}}` : `\\underbrace{${inner}}`;
  }

  if (tag === 'eqArr') {
    const rows = Array.from(node.children)
      .filter((c) => localTag(c) === 'e')
      .map((e) => convertOmmlChildren(e).trim())
      .filter(Boolean);
    return rows.length > 1 ? `\\begin{aligned} ${rows.join(' \\\\ ')} \\end{aligned}` : rows[0] ?? '';
  }

  if (tag === 'd') {
    const pr = firstChildByLocal(node, 'dPr');
    const begChr = pr ? firstChildByLocal(pr, 'begChr') : null;
    const endChr = pr ? firstChildByLocal(pr, 'endChr') : null;
    const beg = begChr ? getAttrByLocal(begChr, 'val') : '(';
    const end = endChr ? getAttrByLocal(endChr, 'val') : ')';
    const items = Array.from(node.children)
      .filter((c) => localTag(c) === 'e')
      .map((c) => convertOmmlChildren(c));
    if (beg === '{' && end === '') {
      return `\\begin{cases} ${items.join(' \\\\ ')} \\end{cases}`;
    }
    const leftTex = beg === '{' ? '\\{' : beg === '' ? '.' : beg;
    const rightTex = end === '}' ? '\\}' : end === '' ? '.' : end;
    return `\\left${leftTex}${items.join(', ')}\\right${rightTex}`;
  }

  if (tag === 'm') {
    const rows = Array.from(node.children)
      .filter((c) => localTag(c) === 'mr')
      .map((mr) =>
        Array.from(mr.children)
          .filter((c) => localTag(c) === 'e')
          .map((e) => convertOmmlChildren(e))
          .join(' & '),
      );
    return `\\begin{matrix} ${rows.join(' \\\\ ')} \\end{matrix}`;
  }

  if (tag === 'acc') {
    const pr = firstChildByLocal(node, 'accPr');
    const chrEl = pr ? firstChildByLocal(pr, 'chr') : null;
    const chr = chrEl ? getAttrByLocal(chrEl, 'val') : '';
    const base = firstChildByLocal(node, 'e');
    const inner = base ? convertOmmlChildren(base) : '';
    if (chr === '\u20d7' || chr === '→') return `\\overrightarrow{${inner}}`;
    if (chr === '\u0302' || chr === '^') return `\\widehat{${inner}}`;
    if (chr === '\u0303' || chr === '~') return `\\widetilde{${inner}}`;
    if (chr === '\u0307') return `\\dot{${inner}}`;
    if (chr === '\u0308') return `\\ddot{${inner}}`;
    return `\\bar{${inner}}`;
  }

  return convertOmmlChildren(node);
}

function convertOmmlChildren(parent: Element): string {
  let out = '';
  for (const child of Array.from(parent.children)) {
    const t = localTag(child);
    if (t.endsWith('Pr')) continue;
    out += convertOmmlNode(child);
  }
  return out;
}

/**
 * Splits a single paragraph's raw HTML into horizontal MC options while preserving inline tags
 * (`<b>`, `<i>`, `<u>`, `<sup>`, `<sub>`), HTML entities (`&lt;` is NOT double-escaped), and
 * `$...$` LaTeX blocks. Returns null if the expected sequence of labels isn't present.
 */
export function splitHorizontalChoicesHtml(
  html: string,
  expectedLabels: readonly string[],
): string[] | null {
  // Scan outside HTML tags and `$...$` math spans for marker occurrences.
  const hits: Array<{ label: string; start: number; after: number }> = [];
  let i = 0;
  let inMath = false;
  let mathDelimLen = 0;

  while (i < html.length) {
    if (html[i] === '<') {
      const close = html.indexOf('>', i + 1);
      if (close < 0) break;
      i = close + 1;
      continue;
    }
    if (html[i] === '$') {
      const isDouble = html[i + 1] === '$';
      const len = isDouble ? 2 : 1;
      if (!inMath) {
        if (!isDouble) {
          // Guard bare currency amounts like `A. $10  B. $20` from opening a fake math span.
          let nextIdx = -1;
          for (let k = i + 1; k < html.length; k += 1) {
            if (html[k] === '<') {
              const close = html.indexOf('>', k + 1);
              if (close < 0) break;
              k = close;
              continue;
            }
            if (html[k] === '\\') { k += 1; continue; }
            if (html[k] === '$') { nextIdx = k; break; }
          }
          if (nextIdx < 0) {
            i += 1;
            continue;
          }
          const betweenPlain = html.slice(i + 1, nextIdx).replace(/<[^>]+>/g, '');
          const isCurrencySpan =
            /^\d[\d,.]*(?:\s|$|\/[A-Za-zÀ-ỹ]+)/u.test(betweenPlain) &&
            !/[\\^_=+\-*/<>(){}[\]|]/.test(betweenPlain);
          if (isCurrencySpan) {
            i += 1;
            continue;
          }
        }
        inMath = true;
        mathDelimLen = len;
      } else if (len === mathDelimLen) {
        inMath = false;
        mathDelimLen = 0;
      }
      i += len;
      continue;
    }
    if (!inMath) {
      const needed = expectedLabels[hits.length];
      if (!needed) break;
      if (html[i] === needed) {
        // Must be preceded by start-of-string, whitespace, or closing/opening inline tag boundary.
        const prev = i === 0 ? '' : html[i - 1];
        const boundaryBefore = i === 0 || /[\s\u00a0\t>]/.test(prev);
        if (boundaryBefore) {
          // Allow optional closing inline tag between letter and punctuation (e.g. <b>A</b>. or <b>A.</b>)
          const rest = html.slice(i + 1);
          const m = /^(?:<\/?(?:b|strong|i|em|u|span)[^>]*>)*([.:)])(?:<\/?(?:b|strong|i|em|u|span)[^>]*>)*(?:[\s\u00a0\t]+|(?=[$<]))/i.exec(rest);
          if (m) {
            // Pull back to include an immediately wrapping opening tag like `<b>` right before `A.`
            let start = i;
            const lead = /(?:<(?:b|strong|i|em|u)>)+$/i.exec(html.slice(0, i));
            if (lead) {
              const candidateStart = i - lead[0].length;
              if (candidateStart === 0 || /[\s\u00a0\t>]/.test(html[candidateStart - 1])) {
                start = candidateStart;
              }
            }
            hits.push({ label: needed, start, after: i + 1 + m[0].length });
            i = i + 1 + m[0].length;
            continue;
          }
        }
      }
    }
    i += 1;
  }

  if (hits.length !== expectedLabels.length) return null;
  // Require the first label to appear right at the beginning (only whitespace/tags before it).
  const prefixPlain = html.slice(0, hits[0].start).replace(/<[^>]+>/g, '').trim();
  if (prefixPlain) return null;

  const slices: string[] = [];
  for (let k = 0; k < hits.length; k += 1) {
    const end = k + 1 < hits.length ? hits[k + 1].start : html.length;
    const rawSlice = html.slice(hits[k].after, end).trim();
    if (!rawSlice) return null;
    slices.push(`<b>${hits[k].label}.</b> ${rawSlice}`);
  }
  return slices;
}

function buildChoiceGridHtml(cells: string[], columns?: number): string {
  const maxPlain = Math.max(
    ...cells.map((c) => c.replace(/<[^>]+>/g, '').replace(/\$\$?[^$]+\$\$?/g, 'xxxx').trim().length),
    1,
  );
  const cols =
    columns ?? (maxPlain <= 18 && cells.length >= 4 ? 4 : maxPlain <= 42 && cells.length >= 2 ? 2 : 1);
  const inner = cells.map((c) => `<div class="doc-grid-cell"><p>${c}</p></div>`).join('');
  return `<div class="doc-grid" data-columns="${cols}">${inner}</div>`;
}

const HEADER_KEYWORDS_RE =
  /\b(?:SỞ|PHÒNG|TRƯỜNG|BỘ\s+GIÁO\s+DỤC|ĐỀ\s+THI|ĐỀ\s+KIỂM\s+TRA|MÃ\s+ĐỀ|NĂM\s+HỌC|ĐẠI\s+HỌC|KHOA|TỔ\s+CHUYÊN\s+MÔN|THỜI\s+GIAN\s+LÀM\s+BÀI)\b/iu;

function isTableBorderless(tbl: Element): boolean {
  const tblPr = firstChildByLocal(tbl, 'tblPr');
  const tblStyleEl = tblPr ? firstChildByLocal(tblPr, 'tblStyle') : null;
  const tblStyle = (tblStyleEl ? getAttrByLocal(tblStyleEl, 'val') : '').toLowerCase();
  const bordersEl = tblPr ? firstChildByLocal(tblPr, 'tblBorders') : null;
  if (bordersEl) {
    const sides = ['top', 'bottom', 'left', 'right', 'insideH', 'insideV'];
    let sawExplicit = false;
    let allNone = true;
    for (const side of sides) {
      const sEl = firstChildByLocal(bordersEl, side);
      if (!sEl) continue;
      sawExplicit = true;
      const val = getAttrByLocal(sEl, 'val').toLowerCase();
      if (val && val !== 'none' && val !== 'nil') allNone = false;
    }
    if (sawExplicit) return allNone;
  }
  return !tblStyle.includes('grid');
}

function isUnsupportedRasterExt(ext: string): boolean {
  return ['wmf', 'emf', 'tif', 'tiff', 'bmp', 'pct', 'pict', 'svg'].includes(ext.toLowerCase());
}

function parseSingleChoiceParagraph(blockHtml: string, expected: string): string | null {
  const m = /^<p(?:\s[^>]*)?>([\s\S]*)<\/p>$/i.exec(blockHtml.trim());
  if (!m) return null;
  const inner = m[1].trim();
  const plain = inner.replace(/<[^>]+>/g, '').trim();
  if (!plain.startsWith(expected)) return null;
  const split = splitHorizontalChoicesHtml(inner, [expected]);
  return split ? split[0] : null;
}

/**
 * Post-processes top-level HTML blocks to group 4 consecutive vertical `A.`/`B.`/`C.`/`D.`
 * paragraphs (or two 2-choice horizontal rows `A/B` + `C/D`) into a single `.doc-grid`.
 */
export function groupVerticalChoiceBlocks(blocks: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < blocks.length) {
    if (i + 3 < blocks.length) {
      const a = parseSingleChoiceParagraph(blocks[i], 'A');
      const b = a ? parseSingleChoiceParagraph(blocks[i + 1], 'B') : null;
      const c = b ? parseSingleChoiceParagraph(blocks[i + 2], 'C') : null;
      const d = c ? parseSingleChoiceParagraph(blocks[i + 3], 'D') : null;
      if (a && b && c && d) {
        out.push(buildChoiceGridHtml([a, b, c, d]));
        i += 4;
        continue;
      }
    }
    out.push(blocks[i]);
    i += 1;
  }
  return out;
}

export async function importDocxArrayBuffer(
  buffer: ArrayBuffer,
  fallbackTitle = 'Đề nhập từ Word',
): Promise<DocxImportResult> {
  const entries = parseZipEntries(buffer);
  const inflateBudget = { used: 0 };
  const docEntry = entries.get('word/document.xml');
  if (!docEntry) {
    throw new Error('Không tìm thấy nội dung văn bản (word/document.xml) trong tệp .docx.');
  }

  const decoder = new TextDecoder('utf-8');
  const warnings: string[] = [];
  let mathTypeCount = 0;
  let unsupportedImgCount = 0;
  const unsupportedExts = new Set<string>();

  // Parse word/numbering.xml (best-effort) so auto-numbered lists & bullets preserve their list tags.
  const numberingInfo = new Map<string, Map<number, { ordered: boolean; start: number }>>();
  const numEntry = entries.get('word/numbering.xml');
  if (numEntry) {
    try {
      const numXml = decoder.decode(await extractEntryBytes(numEntry, inflateBudget));
      const numDoc = new DOMParser().parseFromString(numXml, 'application/xml');
      const abstractLevels = new Map<string, Map<number, { ordered: boolean; start: number }>>();
      for (const el of Array.from(numDoc.getElementsByTagName('*'))) {
        if (localTag(el) !== 'abstractNum') continue;
        const absId = getAttrByLocal(el, 'abstractNumId');
        if (!absId) continue;
        const lvls = new Map<number, { ordered: boolean; start: number }>();
        for (const child of Array.from(el.children)) {
          if (localTag(child) !== 'lvl') continue;
          const ilvl = Number(getAttrByLocal(child, 'ilvl') || '0');
          const fmtEl = firstChildByLocal(child, 'numFmt');
          const fmt = (fmtEl ? getAttrByLocal(fmtEl, 'val') : '').toLowerCase();
          const startEl = firstChildByLocal(child, 'start');
          const start = Math.max(1, Number(startEl ? getAttrByLocal(startEl, 'val') : '1') || 1);
          const ordered = fmt !== 'bullet' && fmt !== 'none';
          lvls.set(ilvl, { ordered, start });
        }
        abstractLevels.set(absId, lvls);
      }
      for (const el of Array.from(numDoc.getElementsByTagName('*'))) {
        if (localTag(el) !== 'num') continue;
        const numId = getAttrByLocal(el, 'numId');
        const absRef = firstChildByLocal(el, 'abstractNumId');
        const absId = absRef ? getAttrByLocal(absRef, 'val') : '';
        const lvls = abstractLevels.get(absId);
        if (numId && lvls) numberingInfo.set(numId, lvls);
      }
    } catch { /* ignore malformed numbering.xml */ }
  }

  // Map image relationships rId -> base64 data URL (or unsupported format tracker).
  const mediaByRelId = new Map<string, string>();
  const unsupportedMediaByRelId = new Map<string, string>();
  const oleByRelId = new Map<string, string>();

  const relsEntry = entries.get('word/_rels/document.xml.rels');
  if (relsEntry) {
    const relsXml = decoder.decode(await extractEntryBytes(relsEntry, inflateBudget));
    const relsDoc = new DOMParser().parseFromString(relsXml, 'application/xml');
    for (const rel of Array.from(relsDoc.getElementsByTagName('Relationship'))) {
      const id = rel.getAttribute('Id') ?? '';
      const target = rel.getAttribute('Target') ?? '';
      const type = rel.getAttribute('Type') ?? '';
      if (!id || !target) continue;

      if (type.includes('/oleObject')) {
        oleByRelId.set(id, target);
        continue;
      }
      if (!type.includes('/image')) continue;

      const normalized = target.startsWith('/')
        ? target.slice(1)
        : `word/${target.replace(/^\.\//, '')}`;
      const ext = normalized.split('.').pop()?.toLowerCase() ?? 'png';
      if (isUnsupportedRasterExt(ext)) {
        unsupportedMediaByRelId.set(id, ext);
        continue;
      }
      const imgEntry = entries.get(normalized);
      if (!imgEntry || imgEntry.uncompressedSize > 6 * 1024 * 1024) continue;
      const mime =
        ext === 'jpg' || ext === 'jpeg'
          ? 'image/jpeg'
          : ext === 'gif'
            ? 'image/gif'
            : ext === 'webp'
              ? 'image/webp'
              : 'image/png';
      const bytes = await extractEntryBytes(imgEntry, inflateBudget);
      mediaByRelId.set(id, `data:${mime};base64,${uint8ToBase64(bytes)}`);
    }
  }

  const docXml = decoder.decode(await extractEntryBytes(docEntry, inflateBudget));
  const xmlDoc = new DOMParser().parseFromString(docXml, 'application/xml');
  const body =
    Array.from(xmlDoc.getElementsByTagName('*')).find((el) => localTag(el) === 'body') ??
    xmlDoc.documentElement;

  let detectedTitle = '';
  const rawBlocks: string[] = [];

  const convertRun = (run: Element): string => {
    const rPr = firstChildByLocal(run, 'rPr');
    const bEl = rPr ? firstChildByLocal(rPr, 'b') : null;
    const iEl = rPr ? firstChildByLocal(rPr, 'i') : null;
    const uEl = rPr ? firstChildByLocal(rPr, 'u') : null;
    const sEl = rPr ? firstChildByLocal(rPr, 'strike') : null;
    const isBold = Boolean(bEl && isWordToggleOn(getAttrByLocal(bEl, 'val')));
    const isItalic = Boolean(iEl && isWordToggleOn(getAttrByLocal(iEl, 'val')));
    const isUnderline = Boolean(uEl && isWordToggleOn(getAttrByLocal(uEl, 'val'), true));
    const isStrike = Boolean(sEl && isWordToggleOn(getAttrByLocal(sEl, 'val')));
    const vertAlignEl = rPr ? firstChildByLocal(rPr, 'vertAlign') : null;
    const vertAlign = vertAlignEl ? getAttrByLocal(vertAlignEl, 'val') : '';

    let inner = '';
    for (const child of Array.from(run.children)) {
      const ct = localTag(child);
      if (ct === 't') {
        inner += escapeHtml(child.textContent ?? '');
      } else if (ct === 'tab') {
        inner += '\t';
      } else if (ct === 'br' || ct === 'cr') {
        const brType = getAttrByLocal(child, 'type');
        inner += brType === 'page' ? '<div class="page-break" data-page-break="true"></div>' : '<br/>';
      } else if (ct === 'object') {
        // Legacy embedded OLE object (commonly MathType Equation.DSMT4 or Equation.3).
        const ole = Array.from(child.getElementsByTagName('*')).find(
          (el) => localTag(el) === 'OLEObject',
        );
        const progId = (ole ? getAttrByLocal(ole, 'ProgID') : '').toLowerCase();
        const oleId = ole ? getAttrByLocal(ole, 'id') : '';
        if (progId.includes('equation') || progId.includes('mathtype') || (oleId && oleByRelId.has(oleId))) {
          mathTypeCount += 1;
          inner += '<span class="doc-mathtype-warn">[Công thức MathType]</span>';
        } else {
          // Non-equation OLE object: try its fallback raster preview if present.
          const imgData = Array.from(child.getElementsByTagName('*')).find(
            (el) => localTag(el) === 'imagedata',
          );
          const rId = imgData ? getAttrByLocal(imgData, 'id') : '';
          const src = rId ? mediaByRelId.get(rId) : undefined;
          if (src) {
            inner += `<figure class="doc-figure"><img src="${src}" alt="Hình minh hoạ" /></figure>`;
          } else {
            mathTypeCount += 1;
            inner += '<span class="doc-mathtype-warn">[Đối tượng nhúng Word]</span>';
          }
        }
      } else if (ct === 'drawing' || ct === 'pict') {
        const blip = Array.from(child.getElementsByTagName('*')).find(
          (el) => localTag(el) === 'blip' || localTag(el) === 'imagedata',
        );
        const rId = blip ? getAttrByLocal(blip, 'embed') || getAttrByLocal(blip, 'id') : '';
        const src = rId ? mediaByRelId.get(rId) : undefined;
        if (src) {
          inner += `<figure class="doc-figure"><img src="${src}" alt="Hình minh hoạ" /></figure>`;
        } else if (rId && unsupportedMediaByRelId.has(rId)) {
          const ext = unsupportedMediaByRelId.get(rId) ?? 'wmf';
          unsupportedImgCount += 1;
          unsupportedExts.add(ext.toUpperCase());
          inner += `<span class="doc-mathtype-warn">[Ảnh ${ext.toUpperCase()} không hiển thị trên web]</span>`;
        }
      }
    }

    if (!inner) return '';
    if (vertAlign === 'superscript') inner = `<sup>${inner}</sup>`;
    else if (vertAlign === 'subscript') inner = `<sub>${inner}</sub>`;
    if (isStrike) inner = `<s>${inner}</s>`;
    if (isUnderline) inner = `<u>${inner}</u>`;
    if (isItalic) inner = `<i>${inner}</i>`;
    if (isBold) inner = `<b>${inner}</b>`;
    return inner;
  };

  type ConvertedParagraph = {
    html: string;
    innerHtml?: string;
    list?: { ordered: boolean; numId: string; level: number; start: number };
    twoChoices?: { pair: 'AB' | 'CD'; cells: string[] };
  };

  const collectInlineContainer = (container: Element): string => {
    let out = '';
    for (const child of Array.from(container.children)) {
      const ct = localTag(child);
      if (ct === 'r') {
        out += convertRun(child);
      } else if (ct === 'hyperlink' || ct === 'ins' || ct === 'sdtContent' || ct === 'smartTag') {
        out += collectInlineContainer(child);
      } else if (ct === 'sdt') {
        const sdtContent = firstChildByLocal(child, 'sdtContent');
        if (sdtContent) out += collectInlineContainer(sdtContent);
      } else if (ct === 'oMathPara') {
        const mathTex = convertOmmlChildren(child).trim();
        if (mathTex) out += `$$${mathTex}$$`;
      } else if (ct === 'oMath') {
        const mathTex = convertOmmlChildren(child).trim();
        if (mathTex) out += `$${mathTex}$`;
      }
    }
    return out;
  };

  const convertParagraph = (p: Element): ConvertedParagraph => {
    const pPr = firstChildByLocal(p, 'pPr');
    const styleEl = pPr ? firstChildByLocal(pPr, 'pStyle') : null;
    const styleVal = (styleEl ? getAttrByLocal(styleEl, 'val') : '').toLowerCase();
    const jcEl = pPr ? firstChildByLocal(pPr, 'jc') : null;
    const align = (jcEl ? getAttrByLocal(jcEl, 'val') : '').toLowerCase();
    const numPr = pPr ? firstChildByLocal(pPr, 'numPr') : null;
    let listMeta: ConvertedParagraph['list'];
    if (numPr) {
      const numIdEl = firstChildByLocal(numPr, 'numId');
      const ilvlEl = firstChildByLocal(numPr, 'ilvl');
      const numId = numIdEl ? getAttrByLocal(numIdEl, 'val') : '';
      const level = Number(ilvlEl ? getAttrByLocal(ilvlEl, 'val') : '0') || 0;
      if (numId && numId !== '0') {
        const lvlSpec = numberingInfo.get(numId)?.get(level);
        listMeta = { ordered: lvlSpec?.ordered ?? false, numId, level, start: lvlSpec?.start ?? 1 };
      }
    }

    const content = collectInlineContainer(p);

    const plain = content.replace(/<[^>]+>/g, '').trim();
    if (!plain && !/<(img|figure|div)\b/i.test(content)) return { html: '' };

    // 4 horizontal options on one line (preserving inline tags & `$...$` without double-escaping).
    const fourChoices = splitHorizontalChoicesHtml(content, ['A', 'B', 'C', 'D']);
    if (fourChoices) {
      return { html: buildChoiceGridHtml(fourChoices) };
    }

    // 2 horizontal options on one line (`A. ... B. ...` or `C. ... D. ...`) for 2x2 pairing.
    const abChoices = splitHorizontalChoicesHtml(content, ['A', 'B']);
    if (abChoices && !/\bC[.:)]\s/.test(plain)) {
      return { html: `<p>${content.replace(/\t+/g, '&nbsp;&nbsp;&nbsp;&nbsp;')}</p>`, twoChoices: { pair: 'AB', cells: abChoices } };
    }
    const cdChoices = splitHorizontalChoicesHtml(content, ['C', 'D']);
    if (cdChoices && !/\bA[.:)]\s/.test(plain)) {
      return { html: `<p>${content.replace(/\t+/g, '&nbsp;&nbsp;&nbsp;&nbsp;')}</p>`, twoChoices: { pair: 'CD', cells: cdChoices } };
    }

    const cleanedContent = content.replace(/\t+/g, '&nbsp;&nbsp;&nbsp;&nbsp;');

    if (styleVal.includes('heading1') || styleVal === 'title' || /^ĐỀ\s+(?:THI|KIỂM TRA)\b/i.test(plain)) {
      if (!detectedTitle && plain.length <= 120) detectedTitle = plain;
      return { html: `<h1>${cleanedContent}</h1>` };
    }
    if (
      styleVal.includes('heading2') ||
      /^(?:(?:PHẦN|Phần|SECTION)\s+(?:[IVXLC\d]+|[A-Z])|(?:PART|Part|Section)\s+(?:[IVXLC\d]+|[A-Z]))(?=[.:–—-]|\s|$)/u.test(plain)
    ) {
      return { html: `<h3>${cleanedContent}</h3>` };
    }
    if (styleVal.includes('heading3')) {
      return { html: `<h3>${cleanedContent}</h3>` };
    }

    if (/^(?:Câu|Bài|Question)\s+\d+\b/i.test(plain)) {
      const alreadyBold = /^\s*<(?:b|strong)\b/i.test(cleanedContent);
      const bolded = alreadyBold
        ? cleanedContent
        : cleanedContent.replace(
            /^(\s*(?:<[^>]+>)*\s*)((?:Câu|Bài|Question)\s+\d+[.:)]?)/i,
            '$1<b>$2</b>',
          );
      return { html: `<p class="doc-question">${bolded}</p>` };
    }

    const cssAlign =
      align === 'center'
        ? 'center'
        : align === 'right' || align === 'end'
          ? 'right'
          : align === 'both' || align === 'justify'
            ? 'justify'
            : '';
    const styleAttr = cssAlign ? ` style="text-align:${cssAlign}"` : '';
    return {
      html: `<p${styleAttr}>${cleanedContent}</p>`,
      innerHtml: cleanedContent,
      ...(listMeta ? { list: listMeta } : {}),
    };
  };

  type ParsedCell = {
    html: string;
    colSpan: number;
    rowSpan: number;
    isHeader: boolean;
  };

  const convertTable = (tbl: Element, isNearTop: boolean): string => {
    const trEls = Array.from(tbl.children).filter((c) => localTag(c) === 'tr');
    if (!trEls.length) return '';

    // Detect borderless 2-column Vietnamese MOET exam header near the top of the file.
    if (isNearTop && trEls.length === 1 && isTableBorderless(tbl)) {
      const tcs = Array.from(trEls[0].children).filter((c) => localTag(c) === 'tc');
      if (tcs.length === 2) {
        const wholeText = (tbl.textContent ?? '').trim();
        if (HEADER_KEYWORDS_RE.test(wholeText)) {
          const colsHtml = tcs.map((tc) => {
            const ps = Array.from(tc.children)
              .filter((c) => localTag(c) === 'p')
              .map((p) => convertParagraph(p).html)
              .filter(Boolean);
            return `<div class="doc-header-col">${ps.join('') || '<p>&nbsp;</p>'}</div>`;
          });
          return `<div class="doc-header">${colsHtml.join('')}</div>`;
        }
      }
    }

    const parsedRows: ParsedCell[][] = [];
    const activeVMerge = new Map<number, ParsedCell>();

    for (let rIdx = 0; rIdx < trEls.length; rIdx += 1) {
      const tr = trEls[rIdx];
      const trPr = firstChildByLocal(tr, 'trPr');
      const isHeaderRow = Boolean(trPr && firstChildByLocal(trPr, 'tblHeader'));
      const rowCells: ParsedCell[] = [];
      let colCursor = 0;

      for (const tc of Array.from(tr.children)) {
        if (localTag(tc) !== 'tc') continue;
        const tcPr = firstChildByLocal(tc, 'tcPr');
        const gridSpanEl = tcPr ? firstChildByLocal(tcPr, 'gridSpan') : null;
        const colSpan = Math.max(1, Number(gridSpanEl ? getAttrByLocal(gridSpanEl, 'val') : 1) || 1);
        const vMergeEl = tcPr ? firstChildByLocal(tcPr, 'vMerge') : null;
        const vMergeVal = vMergeEl ? getAttrByLocal(vMergeEl, 'val').toLowerCase() : null;

        if (vMergeEl && vMergeVal !== 'restart') {
          // Continuation cell of a vertical merge — increment the anchor cell's rowSpan.
          const anchor = activeVMerge.get(colCursor);
          if (anchor) anchor.rowSpan += 1;
          colCursor += colSpan;
          continue;
        }

        const cellParts: string[] = [];
        for (const child of Array.from(tc.children)) {
          const ct = localTag(child);
          if (ct === 'p') {
            const pHtml = convertParagraph(child).html;
            if (pHtml) cellParts.push(pHtml.replace(/^<p[^>]*>|<\/p>$/g, ''));
          } else if (ct === 'tbl') {
            const nested = convertTable(child, false);
            if (nested) cellParts.push(nested);
          }
        }

        const cell: ParsedCell = {
          html: cellParts.join('<br/>') || '&nbsp;',
          colSpan,
          rowSpan: 1,
          isHeader: isHeaderRow,
        };
        rowCells.push(cell);

        if (vMergeEl && vMergeVal === 'restart') {
          for (let c = 0; c < colSpan; c += 1) activeVMerge.set(colCursor + c, cell);
        } else {
          for (let c = 0; c < colSpan; c += 1) activeVMerge.delete(colCursor + c);
        }
        colCursor += colSpan;
      }

      if (rowCells.length) parsedRows.push(rowCells);
    }

    if (!parsedRows.length) return '';
    const rowsHtml = parsedRows
      .map((cells) => {
        const tds = cells
          .map((cell) => {
            const tag = cell.isHeader ? 'th' : 'td';
            const attrs = [
              cell.colSpan > 1 ? ` colspan="${cell.colSpan}"` : '',
              cell.rowSpan > 1 ? ` rowspan="${cell.rowSpan}"` : '',
            ].join('');
            return `<${tag}${attrs}>${cell.html}</${tag}>`;
          })
          .join('');
        return `<tr>${tds}</tr>`;
      })
      .join('');
    return `<table><tbody>${rowsHtml}</tbody></table>`;
  };

  let pendingAb: { html: string; cells: string[] } | null = null;
  let pendingList: { ordered: boolean; numId: string; level: number; start: number; items: string[] } | null = null;
  let bodyIndex = 0;

  const flushPendingAb = () => {
    if (pendingAb) {
      rawBlocks.push(pendingAb.html);
      pendingAb = null;
    }
  };
  const flushPendingList = () => {
    if (pendingList) {
      const tag = pendingList.ordered ? 'ol' : 'ul';
      const startAttr = pendingList.ordered && pendingList.start !== 1 ? ` start="${pendingList.start}"` : '';
      rawBlocks.push(`<${tag}${startAttr}>${pendingList.items.map((it) => `<li>${it}</li>`).join('')}</${tag}>`);
      pendingList = null;
    }
  };

  const processBlockChildren = (parent: Element) => {
    for (const child of Array.from(parent.children)) {
      const ct = localTag(child);
      if (ct === 'sdt') {
        const sdtContent = firstChildByLocal(child, 'sdtContent');
        if (sdtContent) processBlockChildren(sdtContent);
        continue;
      }
      if (ct === 'sdtContent' || ct === 'ins' || ct === 'txbxContent') {
        processBlockChildren(child);
        continue;
      }
      if (ct === 'p') {
        const converted = convertParagraph(child);
        // Extract any paragraphs embedded inside DrawingML/VML text boxes attached to this paragraph.
        const txbxs = Array.from(child.getElementsByTagName('*')).filter((el) => localTag(el) === 'txbxContent');
        if (converted.list && converted.innerHtml) {
          flushPendingAb();
          if (
            pendingList &&
            pendingList.ordered === converted.list.ordered &&
            pendingList.numId === converted.list.numId &&
            pendingList.level === converted.list.level
          ) {
            pendingList.items.push(converted.innerHtml);
          } else {
            flushPendingList();
            pendingList = { ...converted.list, items: [converted.innerHtml] };
          }
          bodyIndex += 1;
          for (const tb of txbxs) {
            flushPendingList();
            processBlockChildren(tb);
          }
          continue;
        }
        flushPendingList();
        if (converted.twoChoices?.pair === 'AB') {
          flushPendingAb();
          pendingAb = { html: converted.html, cells: converted.twoChoices.cells };
          bodyIndex += 1;
          continue;
        }
        if (converted.twoChoices?.pair === 'CD' && pendingAb) {
          rawBlocks.push(buildChoiceGridHtml([...pendingAb.cells, ...converted.twoChoices.cells], 2));
          pendingAb = null;
          bodyIndex += 1;
          continue;
        }
        flushPendingAb();
        if (converted.html) rawBlocks.push(converted.html);
        bodyIndex += 1;
        for (const tb of txbxs) processBlockChildren(tb);
      } else if (ct === 'tbl') {
        flushPendingList();
        flushPendingAb();
        const tblHtml = convertTable(child, bodyIndex < 3);
        if (tblHtml) rawBlocks.push(tblHtml);
        bodyIndex += 1;
      }
    }
  };

  processBlockChildren(body);
  flushPendingList();
  flushPendingAb();

  const groupedBlocks = groupVerticalChoiceBlocks(rawBlocks);

  if (mathTypeCount > 0) {
    warnings.push(
      `Phát hiện ${mathTypeCount} công thức MathType/đối tượng OLE cũ — hãy mở file trong Word → MathType → Convert Equations sang OMML (hoặc lưu PDF rồi dùng trang Chuyển đổi /chuyen-doi).`,
    );
  }
  if (unsupportedImgCount > 0) {
    warnings.push(
      `Có ${unsupportedImgCount} ảnh định dạng ${Array.from(unsupportedExts).join('/')} (thường là ảnh xem trước MathType/clipart cũ) không hiển thị trực tiếp trên trình duyệt — đã thay bằng khung đánh dấu.`,
    );
  }

  const cleanHtml = sanitizeExamHtml(groupedBlocks.join('\n'), { renderMath: false });
  if (!cleanHtml.trim()) {
    throw new Error('Tệp Word đang trống hoặc không có nội dung văn bản đọc được.');
  }

  return {
    title: detectedTitle || fallbackTitle,
    html: cleanHtml,
    warnings,
  };
}

export async function importDocxFile(file: File): Promise<DocxImportResult> {
  if (file.size > MAX_DOCX_FILE_BYTES) {
    throw new Error('Tệp Word vượt quá giới hạn 25 MB.');
  }
  const baseName = file.name.replace(/\.docx$/i, '').trim() || 'Đề nhập từ Word';
  const ab = await file.arrayBuffer();
  return importDocxArrayBuffer(ab, baseName);
}
