/**
 * Pure client-side Word (.docx) OOXML Importer.
 * Unpacks standard `.docx` ZIP archives via Web `DecompressionStream('deflate-raw')`,
 * extracts paragraphs, headings, tables, embedded media images, and Office MathML (`<m:oMath>`)
 * into clean, sanitized exam HTML with `$...$` KaTeX notation and `.doc-question` / `.doc-grid` blocks.
 */

import { sanitizeExamHtml } from './html-sanitize';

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
  throw new Error('Trình duyệt không hỗ trợ giải nén tệp .docx.');
}

function parseZipEntries(buffer: ArrayBuffer): Map<string, ZipEntry> {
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

async function extractEntryBytes(entry: ZipEntry): Promise<Uint8Array> {
  if (entry.compressionMethod === 0) return entry.compressedData;
  if (entry.compressionMethod === 8) return inflateRawBytes(entry.compressedData);
  throw new Error(`Phương thức nén không hỗ trợ (${entry.compressionMethod}).`);
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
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

const UNICODE_TO_TEX: Record<string, string> = {
  '±': '\\pm ',
  '∓': '\\mp ',
  '×': '\\times ',
  '÷': '\\div ',
  '≤': '\\le ',
  '≥': '\\ge ',
  '≠': '\\ne ',
  '≈': '\\approx ',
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
  '⊥': '\\perp ',
  '∥': '\\parallel ',
  '∠': '\\angle ',
  '△': '\\triangle ',
  'α': '\\alpha ',
  'β': '\\beta ',
  'γ': '\\gamma ',
  'Δ': '\\Delta ',
  'δ': '\\delta ',
  'π': '\\pi ',
  'φ': '\\varphi ',
  'ω': '\\omega ',
};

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
    const num = firstChildByLocal(node, 'num');
    const den = firstChildByLocal(node, 'den');
    return `\\frac{${num ? convertOmmlChildren(num) : ''}}{${den ? convertOmmlChildren(den) : ''}}`;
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

  if (tag === 'nary') {
    const pr = firstChildByLocal(node, 'naryPr');
    const chrEl = pr ? firstChildByLocal(pr, 'chr') : null;
    const chr = chrEl ? getAttrByLocal(chrEl, 'val') : '∫';
    const op = chr === '∑' ? '\\sum' : chr === '∏' ? '\\prod' : '\\int';
    const sub = firstChildByLocal(node, 'sub');
    const sup = firstChildByLocal(node, 'sup');
    const base = firstChildByLocal(node, 'e');
    const subTex = sub ? convertOmmlChildren(sub).trim() : '';
    const supTex = sup ? convertOmmlChildren(sup).trim() : '';
    return `${op}${subTex ? `_{${subTex}}` : ''}${supTex ? `^{${supTex}}` : ''} ${base ? convertOmmlChildren(base) : ''}`;
  }

  if (tag === 'limLow') {
    const base = firstChildByLocal(node, 'e');
    const lim = firstChildByLocal(node, 'lim');
    return `${base ? convertOmmlChildren(base) : '\\lim'}_{${lim ? convertOmmlChildren(lim) : ''}}`;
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
    const leftTex = beg === '{' ? '\\{' : beg || '(';
    const rightTex = end === '}' ? '\\}' : end || ')';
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
    if (chr === '⃗' || chr === '→') return `\\overrightarrow{${inner}}`;
    if (chr === '̂' || chr === '^') return `\\widehat{${inner}}`;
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

export async function importDocxArrayBuffer(
  buffer: ArrayBuffer,
  fallbackTitle = 'Đề nhập từ Word',
): Promise<{ title: string; html: string }> {
  const entries = parseZipEntries(buffer);
  const docEntry = entries.get('word/document.xml');
  if (!docEntry) {
    throw new Error('Không tìm thấy nội dung văn bản (word/document.xml) trong tệp .docx.');
  }

  const decoder = new TextDecoder('utf-8');

  // Map image relationships rId -> base64 data URL
  const mediaByRelId = new Map<string, string>();
  const relsEntry = entries.get('word/_rels/document.xml.rels');
  if (relsEntry) {
    const relsXml = decoder.decode(await extractEntryBytes(relsEntry));
    const relsDoc = new DOMParser().parseFromString(relsXml, 'application/xml');
    for (const rel of Array.from(relsDoc.getElementsByTagName('Relationship'))) {
      const id = rel.getAttribute('Id') ?? '';
      const target = rel.getAttribute('Target') ?? '';
      const type = rel.getAttribute('Type') ?? '';
      if (!id || !target || !type.includes('/image')) continue;
      const normalized = target.startsWith('/')
        ? target.slice(1)
        : `word/${target.replace(/^\.\//, '')}`;
      const imgEntry = entries.get(normalized);
      if (!imgEntry || imgEntry.uncompressedSize > 4 * 1024 * 1024) continue;
      const ext = normalized.split('.').pop()?.toLowerCase() ?? 'png';
      const mime =
        ext === 'jpg' || ext === 'jpeg'
          ? 'image/jpeg'
          : ext === 'gif'
            ? 'image/gif'
            : ext === 'webp'
              ? 'image/webp'
              : 'image/png';
      const bytes = await extractEntryBytes(imgEntry);
      mediaByRelId.set(id, `data:${mime};base64,${uint8ToBase64(bytes)}`);
    }
  }

  const docXml = decoder.decode(await extractEntryBytes(docEntry));
  const xmlDoc = new DOMParser().parseFromString(docXml, 'application/xml');
  const body =
    Array.from(xmlDoc.getElementsByTagName('*')).find((el) => localTag(el) === 'body') ??
    xmlDoc.documentElement;

  let detectedTitle = '';
  const htmlBlocks: string[] = [];

  const convertRun = (run: Element): string => {
    const rPr = firstChildByLocal(run, 'rPr');
    const isBold = Boolean(rPr && firstChildByLocal(rPr, 'b'));
    const isItalic = Boolean(rPr && firstChildByLocal(rPr, 'i'));
    const isUnderline = Boolean(rPr && firstChildByLocal(rPr, 'u'));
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
        inner += '<br/>';
      } else if (ct === 'drawing' || ct === 'pict') {
        const blip = Array.from(child.getElementsByTagName('*')).find(
          (el) => localTag(el) === 'blip' || localTag(el) === 'imagedata',
        );
        const rId = blip ? getAttrByLocal(blip, 'embed') || getAttrByLocal(blip, 'id') : '';
        const src = rId ? mediaByRelId.get(rId) : undefined;
        if (src) {
          inner += `<figure class="doc-figure"><img src="${src}" alt="Hình minh hoạ" /></figure>`;
        }
      }
    }

    if (!inner) return '';
    if (vertAlign === 'superscript') inner = `<sup>${inner}</sup>`;
    else if (vertAlign === 'subscript') inner = `<sub>${inner}</sub>`;
    if (isUnderline) inner = `<u>${inner}</u>`;
    if (isItalic) inner = `<i>${inner}</i>`;
    if (isBold) inner = `<b>${inner}</b>`;
    return inner;
  };

  const convertParagraph = (p: Element): string => {
    const pPr = firstChildByLocal(p, 'pPr');
    const styleEl = pPr ? firstChildByLocal(pPr, 'pStyle') : null;
    const styleVal = (styleEl ? getAttrByLocal(styleEl, 'val') : '').toLowerCase();
    const jcEl = pPr ? firstChildByLocal(pPr, 'jc') : null;
    const align = jcEl ? getAttrByLocal(jcEl, 'val') : '';

    let content = '';
    for (const child of Array.from(p.children)) {
      const ct = localTag(child);
      if (ct === 'r') {
        content += convertRun(child);
      } else if (ct === 'hyperlink') {
        for (const sub of Array.from(child.children)) {
          if (localTag(sub) === 'r') content += convertRun(sub);
        }
      } else if (ct === 'oMathPara') {
        const mathTex = convertOmmlChildren(child).trim();
        if (mathTex) content += `$$${mathTex}$$`;
      } else if (ct === 'oMath') {
        const mathTex = convertOmmlChildren(child).trim();
        if (mathTex) content += `$${mathTex}$`;
      }
    }

    const plain = content.replace(/<[^>]+>/g, '').trim();
    if (!plain && !/<(img|figure)\b/i.test(content)) return '';

    // Check if single line contains 4 horizontal MC options A. ... B. ... C. ... D. ...
    const fourChoiceMatch = plain.match(
      /^A[.:)]\s+(.+?)\s+B[.:)]\s+(.+?)\s+C[.:)]\s+(.+?)\s+D[.:)]\s+(.+)$/,
    );
    if (fourChoiceMatch) {
      const cells = [
        `A. ${escapeHtml(fourChoiceMatch[1].trim())}`,
        `B. ${escapeHtml(fourChoiceMatch[2].trim())}`,
        `C. ${escapeHtml(fourChoiceMatch[3].trim())}`,
        `D. ${escapeHtml(fourChoiceMatch[4].trim())}`,
      ]
        .map((c) => `<div class="doc-grid-cell"><p>${c}</p></div>`)
        .join('');
      return `<div class="doc-grid">${cells}</div>`;
    }

    const cleanedContent = content.replace(/\t+/g, '&nbsp;&nbsp;&nbsp;&nbsp;');

    if (styleVal.includes('heading1') || styleVal === 'title' || /^ĐỀ\s+(?:THI|KIỂM TRA)\b/i.test(plain)) {
      if (!detectedTitle && plain.length <= 120) detectedTitle = plain;
      return `<h1>${cleanedContent}</h1>`;
    }
    if (styleVal.includes('heading2') || /^PHẦN\s+[IVXLC\d]+/i.test(plain)) {
      return `<h3>${cleanedContent}</h3>`;
    }
    if (styleVal.includes('heading3')) {
      return `<h3>${cleanedContent}</h3>`;
    }

    if (/^(?:Câu|Bài)\s+\d+\b/i.test(plain)) {
      const bolded = cleanedContent.replace(
        /^(\s*(?:<[^>]+>)*\s*)((?:Câu|Bài)\s+\d+[.:)]?)/i,
        '$1<b>$2</b>',
      );
      return `<p class="doc-question">${bolded}</p>`;
    }

    const styleAttr = align === 'center' ? ' style="text-align:center"' : '';
    return `<p${styleAttr}>${cleanedContent}</p>`;
  };

  const convertTable = (tbl: Element): string => {
    const rows: string[] = [];
    for (const tr of Array.from(tbl.children)) {
      if (localTag(tr) !== 'tr') continue;
      const cells: string[] = [];
      for (const tc of Array.from(tr.children)) {
        if (localTag(tc) !== 'tc') continue;
        const cellParts: string[] = [];
        for (const p of Array.from(tc.children)) {
          if (localTag(p) === 'p') {
            const pHtml = convertParagraph(p);
            if (pHtml) cellParts.push(pHtml.replace(/^<p[^>]*>|<\/p>$/g, ''));
          }
        }
        cells.push(`<td>${cellParts.join('<br/>') || '&nbsp;'}</td>`);
      }
      if (cells.length) rows.push(`<tr>${cells.join('')}</tr>`);
    }
    return rows.length ? `<table><tbody>${rows.join('')}</tbody></table>` : '';
  };

  for (const child of Array.from(body.children)) {
    const ct = localTag(child);
    if (ct === 'p') {
      const pHtml = convertParagraph(child);
      if (pHtml) htmlBlocks.push(pHtml);
    } else if (ct === 'tbl') {
      const tblHtml = convertTable(child);
      if (tblHtml) htmlBlocks.push(tblHtml);
    }
  }

  const cleanHtml = sanitizeExamHtml(htmlBlocks.join('\n'));
  if (!cleanHtml.trim()) {
    throw new Error('Tệp Word đang trống hoặc không có nội dung văn bản đọc được.');
  }

  return {
    title: detectedTitle || fallbackTitle,
    html: cleanHtml,
  };
}

export async function importDocxFile(file: File): Promise<{ title: string; html: string }> {
  const baseName = file.name.replace(/\.docx$/i, '').trim() || 'Đề nhập từ Word';
  const ab = await file.arrayBuffer();
  return importDocxArrayBuffer(ab, baseName);
}
