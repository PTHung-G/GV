import * as parse5 from 'parse5';

export type ExamDraftBlock = {
  key: string;
  html: string;
};

export type ExamDraftQuestion = {
  key: string;
  label: string;
  bodyKeys: string[];
  contextKeys: string[];
};

export type ExamDraft = {
  blocks: ExamDraftBlock[];
  questions: ExamDraftQuestion[];
};

const VOID_TAGS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const ALLOWED_INLINE_TAG_RE =
  /<\/?(?:b|strong|i|em|u|sup|sub|br|span)(?:\s+[^>]*)?\s*\/?>/gi;

function escapeHtmlText(text: string): string {
  return text
    .replace(/&(?!(?:[a-zA-Z]+|#\d+|#x[0-9a-fA-F]+);)/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttrSingle(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Compiles inline Exam Markdown (LaTeX $...$/$$...$$, **bold**, *italic*, __underline__,
 * plus safe inline HTML tags like <u>...</u>) into valid HTML fragment text.
 * Protects bare '<' and '>' inside math spans so parse5 never misparses "$a < b$" as a tag.
 */
export function compileInlineExamMarkdown(input: string): string {
  if (!input) return '';

  const tokens: string[] = [];
  const stash = (value: string): string => {
    const idx = tokens.length;
    tokens.push(value);
    return `\uE000${idx}\uE001`;
  };

  let s = input;

  // 1. Keep both common TeX delimiter styles as the editor's $...$ / $$...$$.
  s = s.replace(/(?<!\\)\\\[([\s\S]+?)(?<!\\)\\\]/g, (_m, inner: string) => {
    return stash(`$$${escapeHtmlText(inner)}$$`);
  });
  s = s.replace(/(?<!\\)\\\(([^\n]+?)(?<!\\)\\\)/g, (_m, inner: string) => {
    return stash(`$${escapeHtmlText(inner)}$`);
  });
  s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_m, inner: string) => {
    return stash(`$$${escapeHtmlText(inner)}$$`);
  });
  s = s.replace(/(?<!\\)\$([^\n$]+?)(?<!\\)\$/g, (_m, inner: string) => {
    return stash(`$${escapeHtmlText(inner)}$`);
  });

  // 2. Protect allowed inline HTML tags (e.g. <u>word</u>, <sup>2</sup>, <br/>)
  s = s.replace(ALLOWED_INLINE_TAG_RE, (tag) => stash(tag));

  // 3. Escape any remaining bare HTML characters in plain text
  s = escapeHtmlText(s);

  // 4. Convert Markdown inline emphasis
  s = s.replace(/\*\*([^*\n]+?)\*\*/g, '<b>$1</b>');
  s = s.replace(/__([^_\n]+?)__/g, '<u>$1</u>');
  s = s.replace(/(?<!\*)\*([^*\n]+?)\*(?!\*)/g, '<i>$1</i>');

  // 5. Restore protected tokens
  s = s.replace(/\uE000(\d+)\uE001/g, (_m, idxStr: string) => tokens[Number(idxStr)] ?? '');

  return s;
}

/**
 * Normalizes an HTML fragment through parse5 so there are zero unclosed tags
 * or malformed elements before passing to materializeGeneration / sanitizeExamHtml.
 */
export function normalizeHtmlFragment(html: string): string {
  const trimmed = html.trim();
  if (!trimmed) return '';
  const frag = parse5.parseFragment(trimmed, { sourceCodeLocationInfo: false });
  return parse5.serialize(frag).trim();
}

/**
 * Strips outer markdown/md/html code fences if the model wrapped its output.
 */
export function stripOuterCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = /^```(?:markdown|md|exam|text|html)?\s*\n([\s\S]*?)\n```\s*$/i.exec(trimmed);
  return match ? match[1].trim() : trimmed;
}

function compileHeaderBlock(innerLines: string[]): string[] {
  const sepIdx = innerLines.findIndex((l) => /^-{3,}$/.test(l.trim()));
  const gridLines = (sepIdx >= 0 ? innerLines.slice(0, sepIdx) : innerLines).filter((l) => l.trim().length > 0);
  const afterLines = sepIdx >= 0 ? innerLines.slice(sepIdx + 1).filter((l) => l.trim().length > 0) : [];

  const leftRows: string[] = [];
  const rightRows: string[] = [];

  for (const line of gridLines) {
    const parts = line.split('|').map((p) => p.trim());
    if (parts.length >= 2) {
      leftRows.push(`<p>${compileInlineExamMarkdown(parts[0])}</p>`);
      rightRows.push(`<p>${compileInlineExamMarkdown(parts.slice(1).join(' | '))}</p>`);
    } else {
      leftRows.push(`<p>${compileInlineExamMarkdown(line.trim())}</p>`);
    }
  }

  const out: string[] = [];
  if (leftRows.length > 0 && rightRows.length > 0) {
    out.push(
      normalizeHtmlFragment(
        `<div class="doc-header"><div class="doc-header-col">${leftRows.join('')}</div><div class="doc-header-col">${rightRows.join('')}</div></div>`,
      ),
    );
  } else if (leftRows.length > 0) {
    out.push(normalizeHtmlFragment(`<div class="doc-header"><div class="doc-header-col">${leftRows.join('')}</div></div>`));
  }

  for (const line of afterLines) {
    out.push(normalizeHtmlFragment(`<p>${compileInlineExamMarkdown(line.trim())}</p>`));
  }
  return out;
}

function tryParseLooseJson(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed.startsWith('{')) return null;
  try {
    return JSON.parse(trimmed) as Record<string, unknown>;
  } catch {
    // Repair raw unescaped newlines inside JSON string literals (common when LLMs emit multi-line JS in "code")
    let out = '';
    let inStr = false;
    let esc = false;
    for (let i = 0; i < trimmed.length; i += 1) {
      const ch = trimmed[i];
      if (esc) {
        out += ch;
        esc = false;
        continue;
      }
      if (ch === '\\') {
        out += ch;
        esc = true;
        continue;
      }
      if (ch === '"') {
        inStr = !inStr;
        out += ch;
        continue;
      }
      if (inStr && ch === '\n') {
        out += '\\n';
        continue;
      }
      if (inStr && ch === '\r') continue;
      out += ch;
    }
    try {
      return JSON.parse(out) as Record<string, unknown>;
    } catch {
      return null;
    }
  }
}

function compileFigureBlock(innerLines: string[], hintKind = ''): string {
  const rawJoined = innerLines.join('\n').trim();
  if (!rawJoined) return '';

  // Strip optional inner code fence (e.g. ```json ... ``` or ```js ... ```)
  let captionFromTag = '';
  let body = rawJoined;
  const capTag = /<(?:fig)?caption[^>]*>([\s\S]*?)<\/(?:fig)?caption>/i.exec(body);
  if (capTag) {
    captionFromTag = capTag[1].trim();
    body = body.replace(capTag[0], '').trim();
  } else {
    const capLine = /^(?:caption|figcaption|chú thích)\s*:\s*(.+)$/im.exec(body);
    if (capLine) {
      captionFromTag = capLine[1].trim();
      body = body.replace(capLine[0], '').trim();
    }
  }
  const fenceMatch = /^```[a-z0-9_-]*\s*\n([\s\S]*?)\n```\s*$/i.exec(body);
  if (fenceMatch) {
    body = fenceMatch[1].trim();
  }

  const kindNorm = hintKind.trim().toLowerCase();

  // Case 0: Explicit fence kind (:::figure script / mermaid / chemistry / chart)
  if (kindNorm === 'script' || kindNorm === 'js' || kindNorm === 'javascript') {
    const spec = { kind: 'script', code: body, ...(captionFromTag ? { caption: captionFromTag } : {}) };
    return normalizeHtmlFragment(`<figure data-figure-spec='${escapeAttrSingle(JSON.stringify(spec))}'></figure>`);
  }
  if (kindNorm === 'mermaid') {
    const spec = { kind: 'mermaid', code: body, ...(captionFromTag ? { caption: captionFromTag } : {}) };
    return normalizeHtmlFragment(`<figure data-figure-spec='${escapeAttrSingle(JSON.stringify(spec))}'></figure>`);
  }
  if (kindNorm === 'chemistry' || kindNorm === 'smiles') {
    const spec = { kind: 'chemistry', smiles: body, ...(captionFromTag ? { caption: captionFromTag } : {}) };
    return normalizeHtmlFragment(`<figure data-figure-spec='${escapeAttrSingle(JSON.stringify(spec))}'></figure>`);
  }

  // Case 1: JSON geometry / universal figure spec
  const parsedJson = tryParseLooseJson(body);
  if (parsedJson) {
    if (captionFromTag && !parsedJson.caption) parsedJson.caption = captionFromTag;
    return normalizeHtmlFragment(`<figure data-figure-spec='${escapeAttrSingle(JSON.stringify(parsedJson))}'></figure>`);
  }

  // Case 2: Raw JS geometry script without JSON wrapper (e.g. contains pt(...) / seg(...))
  if (/\bpt\s*\(/.test(body) && /\b(?:seg|circle|dashed|plot|axes|project3D)\s*\(/.test(body)) {
    const spec = { kind: 'script', code: body, ...(captionFromTag ? { caption: captionFromTag } : {}) };
    return normalizeHtmlFragment(`<figure data-figure-spec='${escapeAttrSingle(JSON.stringify(spec))}'></figure>`);
  }

  // Case 3: Inline SVG + optional caption
  const svgMatch = /<svg\b[\s\S]*?<\/svg>/i.exec(rawJoined);
  if (svgMatch) {
    const svg = svgMatch[0];
    const rest = rawJoined.replace(svg, '').trim();
    let caption = captionFromTag;
    if (!caption && rest) {
      const capTagMatch = /<(?:fig)?caption[^>]*>([\s\S]*?)<\/(?:fig)?caption>/i.exec(rest);
      if (capTagMatch) caption = capTagMatch[1].trim();
      else {
        const capLineMatch = /^(?:caption|figcaption|chú thích)\s*:\s*(.+)$/im.exec(rest);
        caption = capLineMatch ? capLineMatch[1].trim() : rest;
      }
    }
    const captionHtml = caption ? `<figcaption>${compileInlineExamMarkdown(caption)}</figcaption>` : '';
    return normalizeHtmlFragment(`<figure class="doc-figure">${svg}${captionHtml}</figure>`);
  }

  return normalizeHtmlFragment(`<p>${compileInlineExamMarkdown(rawJoined)}</p>`);
}

function parseTableCells(line: string): string[] {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((c) => c.trim());
}

function isTableSeparatorLine(line: string): boolean {
  const t = line.trim();
  if (!t.includes('|') && !t.includes('-')) return false;
  const cells = parseTableCells(t);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c));
}

function compileTableLines(lines: string[]): string {
  if (lines.length === 0) return '';
  const hasSep = lines.length >= 2 && isTableSeparatorLine(lines[1]);
  const headerCells = hasSep ? parseTableCells(lines[0]) : null;
  const bodyLines = hasSep ? lines.slice(2) : lines;

  const thead = headerCells
    ? `<thead><tr>${headerCells.map((c) => `<th>${compileInlineExamMarkdown(c)}</th>`).join('')}</tr></thead>`
    : '';
  const tbodyRows = bodyLines
    .filter((l) => !isTableSeparatorLine(l))
    .map((l) => {
      const cells = parseTableCells(l);
      return `<tr>${cells.map((c) => `<td>${compileInlineExamMarkdown(c)}</td>`).join('')}</tr>`;
    })
    .join('');

  return normalizeHtmlFragment(`<table>${thead}<tbody>${tbodyRows}</tbody></table>`);
}

const QUESTION_START_RE =
  /^(?:#{1,4}\s*)?(?:\*\*|__)?((?:Câu|Question|Bài)\s+(?:số\s+)?\d+(?:\s*\([^)]*\))?)(?:\s*[.):：–—-](?:\*\*|__)?\s*(.*)|(?:\*\*|__)?(?:\s+(.*))?)$/iu;

const MC_OPTION_RE = /^(?:-\s*)?(?:\*\*)?([A-F])(?:\*\*)?\.\s+(.+)$/;
const TF_OPTION_RE = /^(?:-\s*)?(?:\*\*)?([a-d])(?:\*\*)?\)\s+(.+)$/;

/**
 * Compiles Exam Markdown DSL into a structured ExamDraft compatible with materializeGeneration().
 */
export function compileExamMarkdownToDraft(rawMarkdown: string): ExamDraft {
  const cleaned = stripOuterCodeFence(rawMarkdown);
  const lines = cleaned.replace(/\r\n/g, '\n').split('\n');

  const blocks: ExamDraftBlock[] = [];
  const questions: ExamDraftQuestion[] = [];

  let blockSeq = 0;
  let questionSeq = 0;
  let currentQuestion: ExamDraftQuestion | null = null;
  let inTrueFalseSection = false;
  let pendingContextKeys: string[] = [];
  let inContextFence = false;

  const pushBlock = (html: string, attachToQuestion = true): string | null => {
    const normalized = normalizeHtmlFragment(html);
    if (!normalized) return null;
    blockSeq += 1;
    const key = `b${blockSeq}`;
    blocks.push({ key, html: normalized });
    if (inContextFence) {
      pendingContextKeys.push(key);
    } else if (attachToQuestion && currentQuestion) {
      currentQuestion.bodyKeys.push(key);
    }
    return key;
  };

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const line = rawLine.trim();

    if (!line) {
      i += 1;
      continue;
    }

    // Context fence :::context ... :::
    if (/^:::context\b/i.test(line)) {
      currentQuestion = null;
      pendingContextKeys = [];
      inContextFence = true;
      i += 1;
      continue;
    }
    if (inContextFence && /^:::\s*$/.test(line)) {
      inContextFence = false;
      i += 1;
      continue;
    }

    // Header fence :::header ... :::
    if (/^:::header\b/i.test(line)) {
      currentQuestion = null;
      const inner: string[] = [];
      i += 1;
      while (i < lines.length && !/^:::\s*$/.test(lines[i].trim())) {
        inner.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // skip closing :::
      for (const hHtml of compileHeaderBlock(inner)) {
        pushBlock(hHtml, false);
      }
      continue;
    }

    // Single-line figure fence :::figure [kind] {...} :::
    const figInlineMatch = /^:::figure(?:\s+([a-z0-9_-]+))?(?:\s+|(?=\{))([\s\S]+?)\s*:::\s*$/i.exec(line);
    if (figInlineMatch) {
      const hintKind = figInlineMatch[1] ?? '';
      const figHtml = compileFigureBlock([figInlineMatch[2]], hintKind);
      if (figHtml) {
        pushBlock(figHtml, true);
      }
      i += 1;
      continue;
    }

    // Figure fence :::figure [kind] ... :::
    const figStartMatch = /^:::figure(?:\s+([a-z0-9_-]+))?\s*(\{.*)?$/i.exec(line);
    if (figStartMatch) {
      const hintKind = figStartMatch[1] ?? '';
      const inner: string[] = figStartMatch[2] ? [figStartMatch[2]] : [];
      i += 1;
      while (i < lines.length && !/^:::\s*$/.test(lines[i].trim())) {
        inner.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // skip closing :::
      const figHtml = compileFigureBlock(inner, hintKind);
      if (figHtml) {
        pushBlock(figHtml, true);
      }
      continue;
    }

    // Bare figure JSON line when model omits opening `:::figure` (e.g. `{"kind":"ai_image",...} :::`)
    const bareFigureMatch = /^(\{\s*"kind"\s*:[\s\S]+?\})\s*(?::::\s*)?$/i.exec(line);
    if (bareFigureMatch) {
      if (i + 1 < lines.length && /^:::\s*$/.test(lines[i + 1].trim())) {
        i += 1;
      }
      const figHtml = compileFigureBlock([bareFigureMatch[1]], '');
      if (figHtml) {
        pushBlock(figHtml, true);
        i += 1;
        continue;
      }
    }

    // Raw HTML <figure ...>...</figure> or <svg ...>...</svg> block spanning lines
    if (/^<figure\b/i.test(line) || /^<svg\b/i.test(line)) {
      const closeTag = /^<figure\b/i.test(line) ? '</figure>' : '</svg>';
      const buf: string[] = [rawLine];
      while (!buf[buf.length - 1].toLowerCase().includes(closeTag) && i + 1 < lines.length) {
        i += 1;
        buf.push(lines[i]);
      }
      i += 1;
      const joined = buf.join('\n');
      const wrapped = /^<svg\b/i.test(line) ? `<figure class="doc-figure">${joined}</figure>` : joined;
      pushBlock(wrapped, true);
      continue;
    }

    // Question start (check BEFORE generic heading so "### Câu 1." is treated as a question)
    const qMatch = QUESTION_START_RE.exec(line);
    if (qMatch) {
      questionSeq += 1;
      const rawLabel = qMatch[1].trim();
      const label = rawLabel.replace(/\.$/, '').replace(/\s*\([^)]*\)$/, '').trim();
      const displayPrefix = rawLabel.endsWith('.') ? rawLabel : `${rawLabel}.`;
      const rest = (qMatch[2] ?? qMatch[3] ?? '').trim();

      // Collect continuation lines that belong to the same paragraph (not blank, not option, not fence, not heading, not table, not next question)
      const paraParts: string[] = rest ? [rest] : [];
      while (i + 1 < lines.length) {
        const nextRaw = lines[i + 1];
        const next = nextRaw.trim();
        if (
          !next ||
          /^:::/.test(next) ||
          /^#{1,4}\s+/.test(next) ||
          QUESTION_START_RE.test(next) ||
          MC_OPTION_RE.test(next) ||
          TF_OPTION_RE.test(next) ||
          next.startsWith('|') ||
          /^<(?:figure|svg|div|table)\b/i.test(next)
        ) {
          break;
        }
        i += 1;
        paraParts.push(next);
      }
      i += 1;

      const bodyHtml = paraParts.length > 0 ? ` ${compileInlineExamMarkdown(paraParts.join(' '))}` : '';
      const qHtml = `<p class="doc-question"><b>${escapeHtmlText(displayPrefix)}</b>${bodyHtml}</p>`;

      const qObj: ExamDraftQuestion = {
        key: `q${questionSeq}`,
        label: label || `Câu ${questionSeq}`,
        bodyKeys: [],
        contextKeys: [...pendingContextKeys],
      };
      pendingContextKeys = [];
      currentQuestion = qObj;
      questions.push(qObj);
      pushBlock(qHtml, true);
      continue;
    }

    // Section / document headings (# / ## / ###)
    const headingMatch = /^(#{1,4})\s+(.+)$/.exec(line);
    if (headingMatch) {
      currentQuestion = null;
      pendingContextKeys = [];
      const level = headingMatch[1].length;
      const title = headingMatch[2].trim();
      if (/đúng\s*[\/\-]\s*sai|đúng\s+sai|true\s*[\/\-]\s*false/i.test(title)) {
        inTrueFalseSection = true;
      } else if (/^(?:phần|part|section)\s+/i.test(title)) {
        inTrueFalseSection = false;
      }
      const tag = level === 1 ? 'h2' : 'h3';
      pushBlock(`<${tag}>${compileInlineExamMarkdown(title)}</${tag}>`, false);
      i += 1;
      continue;
    }

    // Markdown pipe table
    if (line.startsWith('|') && line.includes('|', 1)) {
      const tableLines: string[] = [line];
      while (i + 1 < lines.length && lines[i + 1].trim().startsWith('|')) {
        i += 1;
        tableLines.push(lines[i].trim());
      }
      i += 1;
      pushBlock(compileTableLines(tableLines), true);
      continue;
    }

    // Multiple-choice options block (A. ... B. ... C. ... D. ...)
    if (MC_OPTION_RE.test(line)) {
      const opts: Array<{ letter: string; text: string }> = [];
      let j = i;
      while (j < lines.length) {
        const m = MC_OPTION_RE.exec(lines[j].trim());
        if (!m) break;
        opts.push({ letter: m[1], text: m[2].trim() });
        j += 1;
      }
      if (opts.length >= 2) {
        const cells = opts
          .map((o) => `<div class="doc-grid-cell"><p><b>${o.letter}.</b> ${compileInlineExamMarkdown(o.text)}</p></div>`)
          .join('');
        pushBlock(`<div class="doc-grid">${cells}</div>`, true);
        i = j;
        continue;
      }
    }

    // True/False statements block (a) ... b) ... c) ... d) ...)
    if (TF_OPTION_RE.test(line)) {
      const items: Array<{ letter: string; text: string }> = [];
      let j = i;
      while (j < lines.length) {
        const m = TF_OPTION_RE.exec(lines[j].trim());
        if (!m) break;
        items.push({ letter: m[1], text: m[2].trim() });
        j += 1;
      }
      if (inTrueFalseSection && items.length >= 2) {
        const ps = items
          .map((it) => `<p>${it.letter}) ${compileInlineExamMarkdown(it.text)}</p>`)
          .join('');
        pushBlock(`<div class="doc-tf-list">${ps}</div>`, true);
        i = j;
        continue;
      }
      // Essay sub-parts (a), b), c)...) outside Đúng/Sai section
      for (const it of items) {
        pushBlock(`<p>${it.letter}) ${compileInlineExamMarkdown(it.text)}</p>`, true);
      }
      i = j;
      continue;
    }

    // Plain paragraph (collect contiguous lines)
    const paraLines: string[] = [line];
    while (i + 1 < lines.length) {
      const next = lines[i + 1].trim();
      if (
        !next ||
        /^:::/.test(next) ||
        /^#{1,4}\s+/.test(next) ||
        QUESTION_START_RE.test(next) ||
        MC_OPTION_RE.test(next) ||
        TF_OPTION_RE.test(next) ||
        next.startsWith('|') ||
        /^<(?:figure|svg|div|table)\b/i.test(next)
      ) {
        break;
      }
      i += 1;
      paraLines.push(next);
    }
    i += 1;

    pushBlock(`<p>${compileInlineExamMarkdown(paraLines.join(' '))}</p>`, true);
  }

  return { blocks, questions };
}

/**
 * Compiles Exam Markdown directly into an HTML string (concatenated blocks).
 */
export function compileExamMarkdownToHtml(rawMarkdown: string): string {
  const draft = compileExamMarkdownToDraft(rawMarkdown);
  return draft.blocks.map((b) => b.html).join('\n');
}

/**
 * Parses lightweight XML-wrapped Exam Markdown for /api/chat-exam/patch:
 *   <patch index="2">...Exam Markdown...</patch>
 *   <summary>...</summary>
 */
export function parsePatchExamMarkdown(raw: string): {
  patches: Array<{ index: number; html: string }>;
  summary: string;
} | null {
  const cleaned = stripOuterCodeFence(raw);
  const patchRe = /<patch\s+index=["']?(\d+)["']?\s*>([\s\S]*?)<\/patch>/gi;
  const patches: Array<{ index: number; html: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = patchRe.exec(cleaned)) !== null) {
    const index = Number(match[1]);
    const bodyMd = match[2].trim();
    if (!Number.isInteger(index) || index < 0 || !bodyMd) continue;
    const html = compileExamMarkdownToHtml(bodyMd);
    if (html) {
      patches.push({ index, html });
    }
  }
  if (patches.length === 0) return null;

  const summaryMatch = /<summary>([\s\S]*?)<\/summary>/i.exec(cleaned);
  const summary = summaryMatch ? summaryMatch[1].trim() : 'Đã cập nhật các câu được chọn.';
  return { patches, summary };
}

/**
 * Parses lightweight XML-wrapped Exam Markdown for /api/editor/inline-ai (edit mode):
 *   <exam_md>...Exam Markdown...</exam_md>
 *   <summary>...</summary>
 */
export function parseInlineEditExamMarkdown(raw: string): {
  html: string;
  summary: string;
} | null {
  const cleaned = stripOuterCodeFence(raw);
  const bodyMatch = /<exam_md>([\s\S]*?)<\/exam_md>/i.exec(cleaned);
  const summaryMatch = /<summary>([\s\S]*?)<\/summary>/i.exec(cleaned);
  const md = (bodyMatch
    ? bodyMatch[1]
    : cleaned.replace(/<summary>[\s\S]*?<\/summary>/gi, '')
  )
    .replace(/<\/?exam_md>/gi, '')
    .trim();
  if (!md) return null;
  const html = compileExamMarkdownToHtml(md);
  if (!html) return null;
  return {
    html,
    summary: summaryMatch ? summaryMatch[1].trim() : 'Đã chỉnh sửa đoạn được chọn.',
  };
}

/**
 * Validates that every compiled block has balanced HTML tags (no UNCLOSED_HTML).
 */
export function validateCompiledHtmlBlocks(blocks: Array<{ html: string }>): string[] {
  const errors: string[] = [];
  for (let idx = 0; idx < blocks.length; idx++) {
    const html = blocks[idx].html;
    const frag = parse5.parseFragment(html, { sourceCodeLocationInfo: true });
    for (const node of frag.childNodes) {
      const el = node as { tagName?: string; sourceCodeLocation?: { startTag?: unknown; endTag?: unknown } };
      if (!el.tagName) continue;
      if (VOID_TAGS.has(el.tagName.toLowerCase())) continue;
      if (!el.sourceCodeLocation?.startTag || !el.sourceCodeLocation?.endTag) {
        errors.push(`Block ${idx} has unclosed <${el.tagName}>`);
      }
    }
  }
  return errors;
}
