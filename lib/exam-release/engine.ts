import { parseFragment, type DefaultTreeAdapterMap } from "parse5";
import { isExamEndMarker } from "../exam-answer-split";
import { examContentHash } from "../exam-revision";
import { escapeHtml } from "../math";
import {
  formatTfStatements,
  normalizeRubric,
  parseTfStatements,
  rubricFromAnswerKey,
} from "../grading/rubric";
import type {
  ReleaseInput,
  ReleaseBuild,
  BuiltVariant,
  AnswerKeyQuestion,
} from "./types";
import { generateRecipe, recipeDomainSize } from "./recipes";
import { approvedReplacementAnswer, containsNumericData, matchesNumericVariation, numericReleaseIssue, RELEASE_CODE_RE, releaseQuestionText, replacementKey, validReleaseReplacement } from "./replacement-content";
type Node = DefaultTreeAdapterMap["node"];
type Text = DefaultTreeAdapterMap["textNode"];
type Patch = { start: number; end: number; text: string };
type QuestionOption = { start: number; end: number; label: Patch; letter: string };
type Question = {
  no: number;
  displayNo: number;
  start: number;
  end: number;
  section: number;
  label: Patch;
  options?: QuestionOption[];
  tfStatements?: Array<{ start: number; end: number; label: Patch | null; letter: string }>;
  dependent: boolean;
};

const SECTION_HEADER_RE = /^(?:(?:PHẦN|Phần|SECTION)\s+(?:[IVX]+|\d+|[A-Z])|(?:PART|Part)\s+(?:[IVX]+|\d+|[A-Z]))(?=[.:–—-]|\s|$)/u;
const H_SECTION_RE = /^(?:(?:PHẦN|Phần|SECTION)\s|(?:PART|Part|Section)\s+(?:[IVX]+|\d+|[A-Z])(?=[.:–—-]|\s|$))/u;
const POINT_UNIT_SRC = "(?:điểm|đ|points?|pts?|marks?)";
const Q_MARKER_RE = new RegExp(`^(?:Câu|Bài|Question)\\s+(\\d+)(?:\\s*\\([^)]*${POINT_UNIT_SRC}\\s*\\))?\\s*[.:)]`, "iu");
const Q_NESTED_RE = new RegExp(`(?:^|\\n)\\s*(?:Câu|Bài|Question)\\s+\\d+(?:\\s*\\([^)]*${POINT_UNIT_SRC}\\s*\\))?\\s*[.:)]`, "iu");
const CHOICE_LABEL_RE = /^\s*([A-D])\s*[.):：]/u;
const OPTION_REFERENCE_RE =
  /(?:(?<![\p{L}\p{N}])(?:(?:Cả|Both)\s+)?[A-D]\s*(?:,|và|hoặc|and|or|&)\s*[A-D](?:(?:\s*(?:,|và|hoặc|and|or|&)\s*[A-D])*)\s*(?:đều\s+(?:đúng|sai|hợp lý|chính xác)|are\s+(?:correct|true|false|wrong|right)|$|[.,;!?])|(?<![\p{L}\p{N}])[A-D]\s+đều\s+(?:đúng|sai|hợp lý|chính xác))/u;
const STEM_REFERENCE_RE =
  /(?:(?:đáp án|phương án|lựa chọn|mệnh đề|phát biểu)\s+[A-D](?![\p{L}\p{N}])|(?<![\p{L}\p{N}])(?:câu|question)\s+\d+(?![\p{L}\p{N}])|(?:options?|answers?)\s+[A-D]\b)/iu;
const OPTION_ANCHOR_RE =
  /(?:tất cả\s+(?:các\s+)?(?:đáp án|phương án|ý|lựa chọn|nhận định|câu|trường hợp)?\s*(?:ở\s+trên|nêu\s+trên|trên|đều\s+(?:đúng|sai|hợp lý|chính xác))|^(?:tất cả|cả hai|cả ba|cả bốn|cả\s*[234])\b|cả\s+(?:hai|ba|bốn|2|3|4)\s+(?:đáp án|phương án|ý|lựa chọn|câu|nhận định|trên|đều)|không có\s+(?:đáp án|phương án|lựa chọn)\s+nào|^(?:đáp án|phương án|ý kiến|kết quả)\s+khác\b|(?:đáp án|phương án|lựa chọn|ý|mệnh đề|phát biểu)\s+(?:[A-D](?![\p{L}\p{N}])|ở\s+trên|nêu\s+trên)|(?:all|none|both)\s+of\s+the\s+(?:above|below)|(?:options?|answers?)\s+[A-D]\b)/iu;
/** Generic last option ("Tất cả đều đúng", "Không có đáp án nào đúng", ...) that doesn't name specific letters A–C. */
const GENERIC_LAST_ANCHOR_RE =
  /^(?:tất cả\s+(?:các\s+)?(?:đáp án|phương án|ý|lựa chọn|câu|nhận định)?\s*(?:ở\s+trên|nêu\s+trên|trên)?\s*(?:đều\s+)?(?:đúng|sai|hợp lý|chính xác)|cả\s+(?:ba|3)\s+(?:đáp án|phương án|ý|lựa chọn|câu|nhận định)?\s*(?:ở\s+trên|nêu\s+trên|trên)?\s*(?:đều\s+)?(?:đúng|sai)|không có\s+(?:đáp án|phương án|lựa chọn)\s+nào(?:\s+(?:ở\s+trên|nêu\s+trên|trên))?\s*(?:đúng|phù hợp|chính xác)?|(?:một\s+)?(?:đáp án|phương án|ý kiến|kết quả)\s+khác|(?:all|none)\s+of\s+the\s+above)\s*[.!]?$/iu;
const NAMED_LETTER_REF_RE = /(?<![\p{L}\p{N}])[A-C](?:\s*(?:,|và|hoặc|and|or|&)\s*[A-C]|\s+đều)/u;
const FOOTER_NOTE_RE = /(?=Thí sinh (?:không được|được) sử dụng tài liệu\b|Cán bộ coi thi không giải thích gì thêm\b)/iu;

function isSectionHeaderNode(node: Node): boolean {
  if (!("tagName" in node)) return false;
  const value = text(node).trim();
  if (!value) return false;
  if (/^h[1-6]$/.test(node.tagName)) return H_SECTION_RE.test(value);
  if (node.tagName !== "p" || !SECTION_HEADER_RE.test(value)) return false;
  if (/^(?:PHẦN|PART|SECTION)\s/u.test(value)) return true;
  return children(node).some(
    (c) =>
      "tagName" in c &&
      (c.tagName === "b" || c.tagName === "strong") &&
      SECTION_HEADER_RE.test(text(c).trim()),
  );
}

function extractTfStatements(
  nodes: Node[],
  content: string,
): { items: NonNullable<Question["tfStatements"]>; containerEnd: number } | null {
  const tailAfter = (endOffset: number) =>
    nodes
      .filter((n) => n.sourceCodeLocation && n.sourceCodeLocation.startOffset >= endOffset)
      .map(text)
      .join(" ");

  const looksLikeOrderingPrompt = (endOffset: number) => {
    const tail = tailAfter(endOffset);
    if (!tail.trim()) return false;
    return (
      /\bA[.:)]\s/.test(tail) && /\bB[.:)]\s/.test(tail)
    ) || /[a-e]\s*[-–—→]\s*[a-e]\s*[-–—→]\s*[a-e]/i.test(tail);
  };

  const tryElements = (
    elems: Node[],
    orderedList: boolean,
    requireParen: boolean,
  ): NonNullable<Question["tfStatements"]> | null => {
    if (elems.length !== 4) return null;
    const out: NonNullable<Question["tfStatements"]> = [];
    const markerRe = requireParen ? /^\s*([a-d])\s*\)/ : /^\s*([a-d])\s*[.)]/i;
    for (let j = 0; j < 4; j++) {
      const el = elems[j];
      const loc = el.sourceCodeLocation;
      if (!loc) return null;
      const expected = "abcd"[j];
      const t = texts(el).find((x) => x.value.trim());
      const m = t && markerRe.exec(t.value);
      if (m && m[1].toLowerCase() === expected && t?.sourceCodeLocation) {
        const p = t.sourceCodeLocation.startOffset + m[0].indexOf(m[1]);
        if (content[p]?.toLowerCase() !== expected) return null;
        out.push({
          start: loc.startOffset,
          end: loc.endOffset,
          label: { start: p, end: p + 1, text: m[1] },
          letter: expected,
        });
      } else if (orderedList && "tagName" in el && el.tagName === "li") {
        out.push({
          start: loc.startOffset,
          end: loc.endOffset,
          label: null,
          letter: expected,
        });
      } else {
        return null;
      }
    }
    return out;
  };

  for (const n of nodes.slice(1)) {
    const cls = attr(n, "class").split(/\s+/);
    const isTfList = cls.includes("doc-tf-list");
    if (isTfList || ("tagName" in n && n.tagName === "ol")) {
      const items = children(n).filter((c) => "tagName" in c && text(c).trim());
      const parsed = tryElements(items, "tagName" in n && n.tagName === "ol", !isTfList);
      if (parsed && n.sourceCodeLocation && !looksLikeOrderingPrompt(n.sourceCodeLocation.endOffset)) {
        return { items: parsed, containerEnd: n.sourceCodeLocation.endOffset };
      }
    }
  }

  for (let startIdx = 1; startIdx <= nodes.length - 4; startIdx++) {
    const slice = nodes.slice(startIdx, startIdx + 4);
    if (slice.some((n) => !("tagName" in n) || !text(n).trim())) continue;
    const parsed = tryElements(slice, false, true);
    const lastLoc = slice[3].sourceCodeLocation;
    if (parsed && lastLoc && !looksLikeOrderingPrompt(lastLoc.endOffset)) {
      return { items: parsed, containerEnd: lastLoc.endOffset };
    }
  }

  return null;
}
function fail(message: string): never {
  throw new Error(
    `${message} Hãy sửa cấu trúc câu/nhóm hoặc tắt trộn câu, trộn đáp án và mẫu số liệu để xuất một mã giữ nguyên đề.`,
  );
}
function children(n: Node): Node[] {
  return "childNodes" in n ? n.childNodes : [];
}
function text(n: Node): string {
  return n.nodeName === "#text"
    ? (n as Text).value
    : children(n).map(text).join("");
}
function instructionText(node: Node): string {
  if (node.nodeName === "#text") return (node as Text).value;
  if (!("tagName" in node)) return "";
  if (node.tagName === "br") return "\n";
  if (["p", "b", "strong", "i", "em", "span", "u"].includes(node.tagName))
    return children(node).map(instructionText).join("");
  return "\uFFFD";
}
function isStandardInstruction(node: Node): boolean {
  if (!("tagName" in node) || node.tagName !== "p") return false;
  const instruction = instructionText(node).trim();
  // The standard heading includes blank fields for student information.
  if (/^Họ (?:và )?tên(?: thí sinh)?\s*:\s*[._…\s]+(?:(?:Số báo danh|Lớp)\s*:\s*[._…\s]+)*(?:Mã đề(?: thi)?\s*:?\s*[A-Z0-9_-]+)?$/iu.test(instruction)) return true;
  const lines = instruction.split(/\n+|(?<=[.!?])\s+(?=\p{Lu})/u);
  return lines.every(line => {
    const value = line.trim().replace(/\s+/g, " ");
    return /^Môn(?: thi)?: [\p{L}\d .–-]+$/iu.test(value) ||
      /^Thời gian(?: làm bài)?: \d+\s*phút(?: \(không kể thời gian phát đề\))?\.?$/iu.test(value) ||
      /^Chọn (?:một|1) đáp án đúng cho mỗi câu\.?(?: Mỗi câu \d+(?:[.,]\d+)? điểm\.?)?$/iu.test(value) ||
      /^Mỗi câu \d+(?:[.,]\d+)? điểm\.?$/iu.test(value) ||
      /^(?:Thí sinh trả lời từ câu \d+ đến câu \d+|Mỗi câu hỏi thí sinh chỉ chọn một phương án|Trong mỗi ý a\), b\), c\), d\) ở mỗi câu, thí sinh chọn đúng hoặc sai)(?: \(\d+(?:[.,]\d+)? điểm\/câu\))?\.?$/iu.test(value);
  });
}
function texts(n: Node): Text[] {
  return n.nodeName === "#text" ? [n as Text] : children(n).flatMap(texts);
}
function readChoice(node: Node, content: string, inGrid = false): QuestionOption | null {
  const loc = node.sourceCodeLocation;
  const value = text(node);
  const match = CHOICE_LABEL_RE.exec(value);
  const lead = texts(node).find(part => part.value.trim())?.sourceCodeLocation;
  if (!loc || !match || !lead || (!inGrid && !/^\s/u.test(value.slice(match[0].length)))) return null;

  // Use the source bytes for the letter offset because entities such as &nbsp; occupy one decoded character.
  const rawLead = content.slice(lead.startOffset, lead.endOffset);
  const rawLabel = /^(?:\s|&(?:nbsp|ensp|emsp|thinsp|#0*160|#x0*a0);)*([A-D])/iu.exec(rawLead);
  if (!rawLabel || rawLabel[1] !== match[1]) return null;
  const start = lead.startOffset + rawLabel[0].length - 1;
  return {
    start: loc.startOffset,
    end: loc.endOffset,
    label: { start, end: start + 1, text: match[1] },
    letter: match[1],
  };
}
function optionBody(content: string, option: QuestionOption): string {
  return text(parseFragment(content.slice(option.start, option.end))).replace(CHOICE_LABEL_RE, "").trim();
}
function attr(n: Node, name: string): string {
  return "attrs" in n
    ? (n.attrs.find((a) => a.name === name)?.value ?? "")
    : "";
}
function patch(source: string, changes: Patch[]): string {
  let end = source.length;
  let result = source;
  for (const p of [...changes].sort((a, b) => b.start - a.start)) {
    if (p.start < 0 || p.end > end || p.end < p.start)
      fail("Vị trí thay thế chồng lấn.");
    result = result.slice(0, p.start) + p.text + result.slice(p.end);
    end = p.start;
  }
  return result;
}
function rng(seed: string): () => number {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffled<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
function parse(
  content: string,
  groupStarts: number[] = [],
  canMoveInSection?: (section: number) => boolean,
): Question[] {
  const errors: unknown[] = [];
  const ast = parseFragment(content, {
    sourceCodeLocationInfo: true,
    onParseError: (e) => errors.push(e),
  });
  if (errors.length) fail("HTML không hợp lệ nên chưa thể trộn an toàn.");
  let section = 0;
  const out: Question[] = [];
  for (const node of ast.childNodes) {
    if (node.nodeName === "#text") {
      if (text(node).trim()) fail("Văn bản nằm ngoài khối HTML.");
      continue;
    }
    if (!("tagName" in node)) continue;
    const value = text(node).trim();
    if (isSectionHeaderNode(node)) {
      section++;
      continue;
    }
    const marker = Q_MARKER_RE.exec(value);
    if (!marker) {
      if (texts(node).some((t) => Q_NESTED_RE.test(t.value)))
        fail("Câu hỏi lồng trong khối chưa hỗ trợ; đưa mỗi câu ra khối riêng.");
      continue;
    }
    if (!/^(p|h[1-6])$/.test(node.tagName))
      fail("Mỗi câu cần bắt đầu bằng khối đoạn văn riêng.");
    const first = texts(node).find((t) => t.value.trim());
    const m =
      first &&
      new RegExp(`^\\s*(?:Câu|Bài|Question)\\s+(\\d+)(?:(?:\\s*\\([^)]*${POINT_UNIT_SRC}\\s*\\))?\\s*[.:)]|\\s*$)`, "iu").exec(
        first.value,
      );
    if (
      !first ||
      !m ||
      m[1] !== marker[1] ||
      !first.sourceCodeLocation ||
      !node.sourceCodeLocation
    )
      fail("Nhãn Câu bị chia nhỏ; đặt trọn nhãn trong cùng một phần văn bản.");
    const displayNo = Number(marker[1]);
    if (out.some((q) => q.section === section && q.displayNo === displayNo))
      fail("Số câu bị trùng trong cùng một phần.");
    const digitOffset = m[0].indexOf(m[1]);
    const start = first.sourceCodeLocation.startOffset + digitOffset;
    if (content.slice(start, start + m[1].length) !== m[1])
      fail("Nhãn câu dùng mã HTML chưa hỗ trợ.");
    out.push({
      no: displayNo,
      displayNo,
      start: node.sourceCodeLocation.startOffset,
      end: content.length,
      section,
      label: { start, end: start + m[1].length, text: m[1] },
      dependent: false,
    });
  }
  if (!out.length) fail("Không nhận diện được câu hỏi.");
  if (new Set(out.map((q) => q.displayNo)).size !== out.length) {
    out.forEach((q, idx) => {
      q.no = idx + 1;
    });
  }
  const lastQuestion = out[out.length - 1];
  const footer = ast.childNodes.find(node =>
    node.sourceCodeLocation && node.sourceCodeLocation.startOffset > lastQuestion.start &&
    "tagName" in node && /^(p|h[1-6])$/.test(node.tagName) &&
    isExamEndMarker(children(node).map(instructionText).join("").split(FOOTER_NOTE_RE, 1)[0]),
  );
  // Section headers are fixed separators, never attached to a moving question.
  for (let i = 0; i < out.length; i++) {
    const q = out[i];
    const requireMovableContext = canMoveInSection?.(q.section) ?? false;
    let end = out[i + 1]?.start ?? footer?.sourceCodeLocation?.startOffset ?? content.length;
    for (const n of ast.childNodes) {
      const loc = n.sourceCodeLocation;
      if (loc && loc.startOffset > q.start && loc.startOffset < end && isSectionHeaderNode(n))
        end = loc.startOffset;
    }
    q.end = end;
    const nodes = ast.childNodes.filter(
      (n) =>
        n.sourceCodeLocation &&
        (n.nodeName !== "#text" || text(n).trim()) &&
        n.sourceCodeLocation.startOffset >= q.start &&
        n.sourceCodeLocation.endOffset <= q.end,
    );
    const grids = nodes.filter((n) =>
      attr(n, "class").split(/\s/).includes("doc-grid"),
    );
    if (grids.length > 1) fail(`Câu ${q.no} có nhiều khối lựa chọn.`);
    let structuredEndOffset: number | null = null;
    if (grids.length === 1) {
      const grid = grids[0];
      structuredEndOffset = grid.sourceCodeLocation?.endOffset ?? null;
      const cells = children(grid).filter(
        (n) => n.nodeName !== "#text" || text(n).trim(),
      );
      const options = cells.map(cell => readChoice(cell, content, true));
      if (options.length === 4 && options.every((option, i): option is QuestionOption => option?.letter === "ABCD"[i]))
        q.options = options;
    } else {
      const lineOptions = nodes.slice(1).flatMap((node, index) => {
        const option = "tagName" in node && readChoice(node, content);
        return option ? [{ ...option, index }] : [];
      });
      if (lineOptions.length === 4 && lineOptions.every((o, i) =>
        o.index === lineOptions[0].index + i && o.letter === "ABCD"[i]
      )) {
        q.options = lineOptions;
        structuredEndOffset = lineOptions[3].end;
      } else {
        const tfParsed = extractTfStatements(nodes, content);
        if (tfParsed) {
          q.tfStatements = tfParsed.items;
          structuredEndOffset = tfParsed.containerEnd;
        }
      }
    }
    if (structuredEndOffset !== null) {
      // Prose after choices or TF statements may introduce the next question's shared context.
      const after = nodes.filter(
        (n) =>
          n.sourceCodeLocation &&
          n.sourceCodeLocation.startOffset >= structuredEndOffset! &&
          text(n).trim(),
      );
      if (after.length && requireMovableContext) {
        const next = out[i + 1];
        if (
          !next ||
          !groupStarts.includes(next.no) ||
          next.section !== q.section
        )
          fail(
            `Câu ${q.no} có ngữ cảnh sau lựa chọn chưa rõ thuộc câu nào; gom câu tiếp theo vào nhóm có ngữ cảnh hoặc tắt trộn câu.`,
          );
        const begin = after[0].sourceCodeLocation!.startOffset;
        q.end = begin;
        next.start = begin;
      }
    } else if (requireMovableContext) {
      const next = out[i + 1];
      const trailing = nodes
        .slice(1)
        .filter((n) => n.sourceCodeLocation && text(n).trim());
      if (
        next &&
        groupStarts.includes(next.no) &&
        next.section === q.section &&
        trailing.length
      ) {
        const intro = trailing.find((n) =>
          /(?:trả lời|dựa vào|đọc|ngữ liệu|văn bản|đoạn|bài đọc).*(?:sau|dưới đây|câu)|(?:read|based\s+on)\s+the\s+(?:following|passage|text)|(?:for\s+)?questions?\s+\d+|câu\s+\d+/iu.test(
            text(n),
          ),
        );
        const pivot = intro ?? trailing[trailing.length - 1];
        const begin = pivot.sourceCodeLocation!.startOffset;
        q.end = begin;
        next.start = begin;
      }
    }
    const body = nodes.filter(n => !n.sourceCodeLocation || n.sourceCodeLocation.startOffset < q.end)
      .map(text).join(" ").trim().replace(Q_MARKER_RE, "");
    // Check cross-question / explicit option-letter references on the stem so normal Vietnamese
    // prompts ("Tìm tất cả giá trị m...", "a, b > 0") are never falsely locked from shuffling.
    // Check "Tất cả đều đúng" / "Cả A và B" strictly inside the choice bodies themselves.
    const choiceBodies = q.options ? q.options.map((opt) => optionBody(content, opt).trim()) : [];
    const lastIsGenericAnchor =
      choiceBodies.length === 4 &&
      GENERIC_LAST_ANCHOR_RE.test(choiceBodies[3]) &&
      !NAMED_LETTER_REF_RE.test(choiceBodies[3]);
    const otherChoicesDependent = choiceBodies.some((cb, idx) => {
      if (lastIsGenericAnchor && idx === 3) return false;
      return OPTION_REFERENCE_RE.test(cb) || OPTION_ANCHOR_RE.test(cb);
    });
    q.dependent = STEM_REFERENCE_RE.test(body) || otherChoicesDependent;
  }
  return out;
}
function questionLabel(q: Question) {
  return q.section ? `Phần ${q.section} · Câu ${q.displayNo}` : `Câu ${q.displayNo}`;
}

function detectSuggestedGroups(html: string, questions: Question[]) {
  const ast = parseFragment(html, { sourceCodeLocationInfo: true });
  const suggested: Array<{ questionNos: number[]; pinned: boolean; label: string }> = [];
  const used = new Set<number>();
  const rangeRe = /(?:(?:các\s+)?câu|questions?|(?:numbered\s+)?blanks?)(?:\s+(?:from|từ))?\s+(\d+)\s*(?:[-–—]|to|through|đến|tới)\s*(?:(?:câu|question)\s*)?(\d+)/iu;
  for (const node of ast.childNodes) {
    if (!("tagName" in node) || !node.sourceCodeLocation) continue;
    if (isSectionHeaderNode(node) || isStandardInstruction(node)) continue;
    const txt = text(node).replace(/\s+/g, " ").trim();
    if (!txt || Q_MARKER_RE.test(txt)) continue;
    const m = rangeRe.exec(txt);
    if (!m) continue;
    const lo = Number(m[1]);
    const hi = Number(m[2]);
    if (!Number.isInteger(lo) || !Number.isInteger(hi) || hi <= lo || hi - lo > 25) continue;
    const startOffset = node.sourceCodeLocation.startOffset;
    const matchStart = questions.findIndex(
      (q) => q.start >= startOffset && q.displayNo === lo,
    );
    if (matchStart < 0) continue;
    const span = hi - lo + 1;
    const slice = questions.slice(matchStart, matchStart + span);
    if (
      slice.length !== span ||
      slice.some((q, idx) => q.displayNo !== lo + idx || q.section !== slice[0].section || used.has(q.no))
    ) {
      continue;
    }
    const questionNos = slice.map((q) => q.no);
    questionNos.forEach((n) => used.add(n));
    suggested.push({
      questionNos,
      pinned: true,
      label: `Câu ${lo}–${hi}`,
    });
  }
  return suggested;
}

export function describeReleaseSource(content: string) {
  const html = normalizeContainerDivs(content);
  const headers = parseFragment(html).childNodes.filter(isSectionHeaderNode).map(node => text(node).trim());
  try {
    const questions = parse(html);
    const protectedNos = referencedQuestions(html, questions);
    const suggestedGroups = detectSuggestedGroups(html, questions);
    return {
      questions: questions.map(q => {
        const source = protectedNos.has(q.displayNo) ? null : replacementSource(html, q);
        return {
          no: q.no, label: questionLabel(q), section: q.section,
          hasChoices: Boolean(q.options), hasStatements: Boolean(q.tfStatements && !q.options),
          canReplace: Boolean(source),
          hasNumericData: containsNumericData(source?.stem ?? ""),
          numericIssue: source && numericReleaseIssue(source.stem),
          stem: source?.stem,
          options: source?.options,
        };
      }),
      sections: [...new Set(questions.map(q => q.section))].map(section => ({
        section, label: headers[section - 1] ?? "Toàn đề",
        count: questions.filter(q => q.section === section).length,
      })),
      suggestedGroups,
    };
  } catch {
    return { questions: [], sections: [], suggestedGroups: [] };
  }
}

function replacementSource(content: string, question: Question) {
  if (!question.options || question.dependent) return null;
  const blocks = parseFragment(content.slice(question.start, question.end)).childNodes
    .filter(node => node.nodeName !== "#text" || text(node).trim());
  const [head, ...choices] = blocks;
  if (!head || !("tagName" in head) || !/^(p|h[1-6])$/.test(head.tagName)) return null;
  const grid = choices.length === 1 && attr(choices[0], "class").split(/\s/).includes("doc-grid");
  if (!grid && (choices.length !== 4 || choices.some(node => !("tagName" in node) || node.tagName !== "p"))) return null;
  // Reject questions where text extraction would discard a figure, equation object,
  // superscript, table, or another non-text part of the question.
  const plain = (node: Node): boolean => !("tagName" in node) ||
    (/^(p|h[1-6]|div|span|strong|b|i|em|u)$/.test(node.tagName) && !attr(node, "data-latex") && children(node).every(plain));
  if (blocks.some(node => !plain(node))) return null;
  const raw = text(head).normalize("NFC").replace(/[ \t\r\n]+/gu, " ").trim();
  const marker = Q_MARKER_RE.exec(raw);
  if (!marker) return null;
  const rest = raw.slice(marker[0].length).trim();
  const score = /^\(\s*[\d.,]+\s*(?:điểm|đ|points?|pts?|marks?)\s*\)\s*/iu.exec(rest)?.[0] ?? "";
  const stem = rest.slice(score.length);
  if (!stem || /(?:dựa vào|quan sát|sử dụng|theo)\s+(?:(?:các|thông tin|dữ kiện|nội dung)\s+)*(?:hình|bảng|biểu đồ|đồ thị|đoạn|ngữ liệu|văn bản|đề bài|câu)|hình\s+(?:bên|sau|dưới)|the (?:passage|figure|table|diagram)\b/iu.test(stem)) return null;
  const options = question.options.map(option => releaseQuestionText(optionBody(content, option)));
  if (options.some(option => !option)) return null;
  return { stem, options, marker: score ? `${marker[0]} ${score.trim()}` : marker[0], uid: attr(head, "data-bank-uid") || undefined };
}

function referencedQuestions(html: string, questions: Question[]) {
  const protectedNos = new Set<number>();
  for (const question of questions) {
    const body = text(parseFragment(html.slice(question.start, question.end))).trim().replace(Q_MARKER_RE, "");
    for (const match of body.matchAll(/(?:(?:theo|ở|tại|trong|của|xem|như|từ)\s+câu|(?:in|from|see|of)\s+question)\s+(\d+)/giu)) {
      protectedNos.add(Number(match[1]));
    }
  }
  return protectedNos;
}

export function readReleaseReplacementSources(content: string) {
  const html = normalizeContainerDivs(content);
  const questions = parse(html);
  const protectedNos = referencedQuestions(html, questions);
  return questions.map(question => ({
    no: question.no,
    label: questionLabel(question),
    ...(protectedNos.has(question.displayNo) ? null : replacementSource(html, question)),
  }));
}
function keyNo(q: AnswerKeyQuestion): number {
  const m = /^(?:(?:Câu|Bài|Question)\s*)?(\d+)[.:)]?$/iu.exec(q.label.trim());
  if (!m || (q.displayNo !== undefined && q.displayNo !== Number(m[1])))
    fail("Nhãn đáp án và số câu không khớp.");
  return Number(m[1]);
}

function alignKey(questions: Question[], key: AnswerKeyQuestion[]) {
  const byNumber = new Map<number, Question[]>();
  for (const question of questions) {
    const matches = byNumber.get(question.displayNo) ?? [];
    matches.push(question);
    byNumber.set(question.displayNo, matches);
  }
  const exact = new Map(questions.map(q => [`${q.section}:${q.displayNo}`, q]));
  const aligned = new Map<number, AnswerKeyQuestion>();
  const legacyOrdered = key.every(q => q.sectionNo === undefined) &&
    key.length === questions.length &&
    key.every((q, i) => keyNo(q) === questions[i].displayNo);
  for (const [index, answer] of key.entries()) {
    const no = keyNo(answer);
    const matches = byNumber.get(no);
    const question = answer.sectionNo !== undefined
      ? exact.get(`${answer.sectionNo}:${no}`)
      : matches?.length === 1 ? matches[0] : legacyOrdered ? questions[index] : undefined;
    if (!question || aligned.has(question.no))
      fail(`Barem có câu sai hoặc trùng vị trí: ${answer.sectionNo ? `Phần ${answer.sectionNo} · ` : ""}${answer.label}.`);
    if ((question.options && answer.type && answer.type !== "mc") ||
        (question.tfStatements && question.tfStatements.length === 4 && answer.type === "mc"))
      fail(`Dạng câu của barem không khớp với đề ở câu ${question.displayNo}.`);
    aligned.set(question.no, {
      ...answer,
      sectionNo: question.section || undefined,
      displayNo: question.displayNo,
    });
  }
  if (aligned.size !== questions.length) fail("Số câu trong đề không khớp một-một với barem.");
  return aligned;
}

const PRESERVED_DIV_CLASSES = new Set(["doc-header", "doc-grid", "doc-tf-list", "doc-context"]);
const BLOCK_TAGS = new Set(["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "table", "figure", "blockquote"]);

/** Unwraps generic wrapper `<div>`s and converts inline-only `<div>`s to `<p>` so contentEditable/AI markup shuffles cleanly. */
function normalizeContainerDivs(rawHtml: string): string {
  const edits: Patch[] = [];
  function visit(node: Node) {
    if (!("tagName" in node) || node.tagName !== "div") return;
    if (attr(node, "class").split(/\s+/).some(c => PRESERVED_DIV_CLASSES.has(c))) return;
    const location = node.sourceCodeLocation;
    if (!location?.startTag || !location.endTag) return;
    const open = location.startTag;
    const close = location.endTag;
    const unwrap = node.childNodes.some(child => "tagName" in child && BLOCK_TAGS.has(child.tagName));
    edits.push(
      { start: open.startOffset, end: open.endOffset, text: unwrap ? "" : rawHtml.slice(open.startOffset, open.endOffset).replace(/^<div/i, "<p") },
      { start: close.startOffset, end: close.endOffset, text: unwrap ? "" : "</p>" },
    );
    if (unwrap) node.childNodes.forEach(visit);
  }
  parseFragment(rawHtml, { sourceCodeLocationInfo: true }).childNodes.forEach(visit);
  return patch(rawHtml, edits);
}

/** Updates any `Mã đề: XXX` badge inside the exam header slice so variant `102` never prints `Mã đề: 101`. */
function syncHeaderExamCode(examHtml: string, code: string): string {
  const firstPartIdx = examHtml.search(/<(?:h[2-6]|p)\b[^>]*>\s*(?:<(?:b|strong)>)?\s*(?:PHẦN|Phần|PART|Part|SECTION|Section|Câu|Bài|Question)\s+/u);
  const cutoff = firstPartIdx > 0 ? firstPartIdx : Math.min(examHtml.length, 1600);
  const head = examHtml.slice(0, cutoff);
  const tail = examHtml.slice(cutoff);
  const replaced = head.replace(
    /((?:Mã\s*đề(?:\s*thi)?|(?:Exam|Test)\s+code)\s*[:]\s*)([A-Za-z0-9_-]{1,24})/giu,
    `$1${code}`,
  );
  return replaced + tail;
}
export function buildReleaseVariants(input: ReleaseInput): ReleaseBuild;
export function buildReleaseVariants(input: ReleaseInput, paperOnly: boolean): ReleaseBuild<true>;
export function buildReleaseVariants(input: ReleaseInput, paperOnly = false): ReleaseBuild | ReleaseBuild<true> {
  if (!input || !input.reviewed)
    throw new Error("Hãy rà soát đề và barem rồi xác nhận trước khi chốt.");
  if (
    typeof input.content !== "string" ||
    input.content.length > 160000 ||
    !input.content.trim()
  )
    throw new Error("Nội dung đề trống hoặc vượt 160.000 ký tự.");
  if (
    !input.sourceExamId ||
    !input.title?.trim() ||
    typeof input.seed !== "string" ||
    input.seed.length > 200
  )
    throw new Error("Thiếu thông tin đề hoặc hạt giống không hợp lệ.");
  if (
    !Array.isArray(input.codes) ||
    input.codes.length < 1 ||
    input.codes.length > 30 ||
    input.codes.some(
      (c) => typeof c !== "string" || !RELEASE_CODE_RE.test(c),
    ) ||
    new Set(input.codes).size !== input.codes.length
  )
    throw new Error(
      "Nhập 1–30 mã đề riêng biệt, chỉ gồm chữ, số, gạch ngang hoặc gạch dưới.",
    );
  if (
    input.sourceContentHash &&
    input.sourceContentHash !== examContentHash(input.content)
  )
    throw new Error(
      "Đề đã thay đổi so với barem. Hãy cập nhật đáp án trước khi chốt.",
    );
  const settings = new Map((input.sections ?? []).map(rule => [rule.section, rule]));
  if (settings.size !== (input.sections?.length ?? 0) || [...settings.values()].some(rule =>
    !Number.isInteger(rule.section) || rule.section < 0 ||
    [rule.questions, rule.choices, rule.statements].some(flag => typeof flag !== "boolean")
  )) fail("Thiết lập từng phần không hợp lệ.");
  const sectionRules = (section: number) => settings.get(section) ?? {
    questions: settings.size === 0 && input.shuffleQuestions,
    choices: settings.size === 0 && input.shuffleOptions,
    statements: settings.size === 0 && input.shuffleOptions,
  };
  const hasQuestionShuffle = input.sections?.length ? input.sections.some(rule => rule.questions) : input.shuffleQuestions;
  const hasOptionShuffle = input.sections?.length ? input.sections.some(rule => rule.choices || rule.statements) : input.shuffleOptions;
  const transform = hasQuestionShuffle || hasOptionShuffle || !!input.recipes?.length || !!input.replacements?.length;
  const workingContent = transform ? normalizeContainerDivs(input.content) : input.content;
  if (!Array.isArray(input.answerKey) || input.answerKey.length > 200 || (!paperOnly && !input.answerKey.length))
    throw new Error("Barem cần từ 1 đến 200 câu.");
  if (!transform && input.codes.length !== 1)
    throw new Error("Nhiều mã giống nhau: hãy bật trộn hoặc xuất một mã giữ nguyên.");
  const retained = !transform && paperOnly && !input.answerKey.length;
  const groups = input.groups ?? [];
  const questions = retained ? [] : parse(
    transform ? workingContent : normalizeContainerDivs(workingContent),
    groups.map(g => g.questionNos[0]),
    hasQuestionShuffle ? section => sectionRules(section).questions : undefined,
  );
  if ([...settings.keys()].some(section => !questions.some(q => q.section === section)) && !retained)
    fail("Có phần đã thay đổi. Hãy kiểm tra thiết lập từng phần.");
  const key = paperOnly ? new Map<number, AnswerKeyQuestion>() : alignKey(questions, input.answerKey);
  const sourceKeys = questions.flatMap(q => key.get(q.no) ?? []);
  const buildRubric = (answers: AnswerKeyQuestion[]) => {
    const rubric = rubricFromAnswerKey(answers.map((answer, i) => ({
      ...answer, sectionNo: undefined, label: String(questions[i].no),
    })));
    return normalizeRubric({ questions: rubric.questions.map(q => {
      const index = questions.findIndex(question => question.no === q.no);
      const answer = answers[index];
      return { ...q, label: answer.label, sectionNo: answer.sectionNo, displayNo: answer.displayNo };
    }) });
  };
  const rubric = paperOnly ? null : buildRubric(sourceKeys);
  const sectionByNo = new Map(questions.map(question => [question.no, question.section]));
  const sectionTotals = (value: NonNullable<typeof rubric>) => {
    const totals = new Map<number, number>();
    for (const question of value.questions) {
      const section = sectionByNo.get(question.no);
      if (section === undefined) fail("Có câu trong barem không thuộc phần nào của đề.");
      totals.set(section, (totals.get(section) ?? 0) + Math.round(question.points * 100));
    }
    return totals;
  };
  const originalTotals = rubric ? sectionTotals(rubric) : null;
  if (rubric && rubric.questions.filter(q => q.type === "mc").length > 60)
    fail("Phiếu tô hỗ trợ tối đa 60 câu A–D.");
  if (!transform) {
    return {
      algorithmVersion: 1,
      warnings: paperOnly ? ["Bản xem trước đề học sinh chưa kèm barem."] : ["Giữ nguyên vị trí và nội dung của các câu."],
      questions: questions.map(q => ({ no: q.no, label: questionLabel(q), canShuffleOptions: false, warnings: [] })),
      variants: [{
        code: input.codes[0],
        examHtml: syncHeaderExamCode(workingContent, input.codes[0]),
        answerKey: sourceKeys,
        rubric,
        mapping: questions.map(({ no }) => ({ sourceNo: no, printedNo: no })),
      }],
    };
  }
  if (hasQuestionShuffle) {
    const ast = parseFragment(workingContent, { sourceCodeLocationInfo: true });
    const firstSection = ast.childNodes.find((n) => isSectionHeaderNode(n));
    if (
      firstSection?.sourceCodeLocation &&
      !input.globalInstructionsReviewed &&
      ast.childNodes.some(
        (n) =>
          n.sourceCodeLocation &&
          n.sourceCodeLocation.endOffset <=
            firstSection.sourceCodeLocation!.startOffset &&
          "tagName" in n &&
          n.tagName === "p" &&
          text(n).trim() &&
          !isStandardInstruction(n),
      )
    )
      fail(
        "Hãy xác nhận các đoạn trước phần đầu là hướng dẫn chung; ngữ liệu riêng cần đặt ngay trước nhóm câu.",
      );
    for (const first of questions.filter(
      (q, i) => sectionRules(q.section).questions && (i === 0 || q.section !== questions[i - 1].section),
    )) {
      const headerEnd = Math.max(
        0,
        ...ast.childNodes
          .filter(
            (n) =>
              n.sourceCodeLocation &&
              n.sourceCodeLocation.endOffset <= first.start &&
              isSectionHeaderNode(n),
          )
          .map((n) => n.sourceCodeLocation!.endOffset),
      );
      const before = ast.childNodes.filter(
        (n) =>
          n.sourceCodeLocation &&
          n.sourceCodeLocation.startOffset >= headerEnd &&
          n.sourceCodeLocation.endOffset <= first.start &&
          "tagName" in n &&
          ((n.tagName === "p" && text(n).trim()) ||
            ["table", "figure", "blockquote"].includes(n.tagName) ||
            attr(n, "class").split(/\s+/).includes("doc-context")),
      );
      if (before.length) {
        if (input.groups?.some((g) => g.questionNos[0] === first.no)) {
          const firstNonInstruction = before.find((n) => !isStandardInstruction(n));
          if (firstNonInstruction?.sourceCodeLocation) {
            first.start = firstNonInstruction.sourceCodeLocation.startOffset;
          }
        } else if (before.some(node =>
          /(?:đọc|dựa vào|sử dụng|cho)\s+(?:đoạn|ngữ liệu|văn bản|bảng|hình|thông tin|dữ kiện)|(?:dùng|chung)\s+cho\s+(?:các\s+)?câu|(?:read|based\s+on|use)\s+the\s+(?:following|passage|text|advertisement|leaflet|announcement|table|chart|figure|diagram)|for\s+questions?\s+\d+/iu.test(text(node)) ||
          ("tagName" in node && (["figure", "table", "blockquote"].includes(node.tagName) || attr(node, "class").split(/\s+/).includes("doc-context")))
        )) {
          fail(`Có ngữ liệu trước ${questionLabel(first)}. Hãy chọn nhóm câu dùng chung hoặc giữ thứ tự phần đó.`);
        } else if (!input.globalInstructionsReviewed && !before.every(isStandardInstruction))
          fail(
            "Có đoạn văn trước câu đầu: hãy xác nhận đây chỉ là hướng dẫn chung, tạo nhóm ngữ cảnh hoặc tắt trộn câu.",
          );
      }
    }
  }
  // Only check cross-question references inside actual question stems/bodies,
  // ignoring standard section instructions like "Thí sinh trả lời từ Câu 1 đến Câu 6."
  if (
    hasQuestionShuffle &&
    questions.some((q) => {
      if (!sectionRules(q.section).questions) return false;
      const qBody = text(parseFragment(workingContent.slice(q.start, q.end)))
        .replace(Q_MARKER_RE, "")
        .replace(/từ\s+câu\s+\d+\s+đến\s+câu\s+\d+|from\s+question\s+\d+\s+to\s+(?:question\s+)?\d+|questions?\s+\d+\s*(?:[-–—]|to)\s*\d+/giu, "");
      return /(?:theo|ở|tại|trong|của|xem|như|từ)\s+câu\s+\d+|câu\s+(?:trên|trước|sau)|(?:in|from|see|of|to)\s+question\s+\d+|\b(?:previous|above|following)\s+question\b/iu.test(
        qBody,
      );
    })
  )
    fail(
      "Có tham chiếu số/thứ tự câu trong nội dung; ghim riêng không thể bảo đảm tham chiếu sau đổi số. Hãy tắt trộn câu.",
    );
  const known = new Set(questions.map(q => q.no));
  for (const list of [
    input.pinnedQuestionNos ?? [],
    input.pinnedOptionNos ?? [],
  ])
    if (new Set(list).size !== list.length || list.some((n) => !known.has(n)))
      fail("Danh sách câu ghim không hợp lệ.");
  const grouped = new Set<number>();
  for (const g of groups) {
    if (
      !g.questionNos.length ||
      g.questionNos.some((n) => !known.has(n) || grouped.has(n))
    )
      fail("Nhóm câu trống, trùng hoặc có câu không tồn tại.");
    const indexes = g.questionNos.map((n) =>
      questions.findIndex((q) => q.no === n),
    );
    if (
      indexes.some((n, i) => i > 0 && n !== indexes[i - 1] + 1) ||
      g.questionNos.some(
        (n) =>
          questions.find((q) => q.no === n)!.section !==
          questions[indexes[0]].section,
      )
    )
      fail("Nhóm phải gồm các câu liên tiếp, cùng một phần và đúng thứ tự.");
    g.questionNos.forEach((n) => grouped.add(n));
  }
  const recipes = input.recipes ?? [];
  if (
    new Set(recipes.map((r) => r.questionNo)).size !== recipes.length ||
    recipes.some(
      (r) =>
        !known.has(r.questionNo) ||
        (rubric ? rubric.questions.find(q => q.no === r.questionNo)?.type !== "mc" : !questions.find(q => q.no === r.questionNo)?.options),
    )
  )
    fail("Chỉ áp dụng một mẫu số liệu cho mỗi câu A–D hợp lệ.");
  const proposals = new Map<string, NonNullable<ReleaseInput["replacements"]>[number]>();
  if (input.replacements !== undefined && (!Array.isArray(input.replacements) || input.replacements.length > 2400))
    fail("Danh sách câu thay thế không hợp lệ.");
  const protectedNos = input.replacements?.length ? referencedQuestions(workingContent, questions) : new Set<number>();
  const replacementSources = new Map<number, NonNullable<ReturnType<typeof replacementSource>>>();
  for (const row of input.replacements ?? []) {
    if (!validReleaseReplacement(row) || !approvedReplacementAnswer(row)) fail("Câu thay thế cần đáp án A–D đã duyệt.");
    const q = questions.find(question => question.no === row.questionNo);
    const source = q && (replacementSources.get(q.no) ?? replacementSource(workingContent, q));
    const key = replacementKey(row);
    if (!input.codes.includes(row.code) || (input.keepFirstOriginal && input.codes[0] === row.code) ||
      !q || !source || protectedNos.has(q.displayNo) || grouped.has(row.questionNo) || recipes.some(recipe => recipe.questionNo === row.questionNo) || proposals.has(key) ||
      (rubric && rubric.questions.find(question => question.no === row.questionNo)?.type !== "mc") ||
      (row.mode === "ai-numbers" && !matchesNumericVariation(source.stem, row.stem)))
      fail("Câu thay thế không còn khớp cấu hình của mã đề.");
    proposals.set(key, row);
    replacementSources.set(q.no, source);
  }
  const warnings: string[] = [];
  const signatures = new Set<string>();
  const previousOrders: number[][] = [];
  const variants: BuiltVariant<true>[] = input.codes.map((code, codeIndex) => {
    const keep = codeIndex === 0 && input.keepFirstOriginal;
    const choiceCounts = [0, 0, 0, 0];
    const random = rng(`${input.seed}\0${code}`);
    const ordered: Question[] = [];
    for (const section of [...new Set(questions.map((q) => q.section))]) {
      const qs = questions.filter((q) => q.section === section);
      const units: Question[][] = [];
      for (let i = 0; i < qs.length; i++) {
        const g = groups.find((g) => g.questionNos[0] === qs[i].no);
        if (g) {
          units.push(qs.slice(i, i + g.questionNos.length));
          i += g.questionNos.length - 1;
        } else units.push([qs[i]]);
      }
      const hasClozeNumbering = (u: Question[]) => {
        if (u.length < 2) return false;
        const firstSlice = workingContent.slice(u[0].start, u[u.length - 1].end);
        const plain = text(parseFragment(firstSlice));
        const hasRange = /(?:from\s+(?:question\s+)?\d+\s+to\s+(?:question\s+)?\d+|questions?\s+\d+\s*(?:[-–—]|to)\s*\d+|từ\s+câu\s+\d+\s+đến\s+câu\s+\d+|câu\s+\d+\s*[-–—]\s*\d+)/iu.test(plain);
        if (hasRange) return true;
        return u.some((q) => new RegExp(`(?:_{2,}|\\.{3,}|…)\\s*\\(${q.displayNo}\\)|\\(${q.displayNo}\\)\\s*(?:_{2,}|\\.{3,}|…)`, "u").test(plain));
      };
      const pinned = (u: Question[]) =>
        u.some((q) => input.pinnedQuestionNos?.includes(q.no)) ||
        groups.some((g) => g.pinned && g.questionNos[0] === u[0].no) ||
        hasClozeNumbering(u);
      // Equal-sized unit slots preserve every pinned question's absolute position.
      const buckets = new Map<number, Question[][]>();
      for (const size of new Set(units.map((u) => u.length)))
        buckets.set(
          size,
          shuffled(
            units.filter((u) => !pinned(u) && u.length === size),
            random,
          ),
        );
      const movable = !keep && sectionRules(section).questions;
      const candidates = (attempt: number) => {
        const pools = new Map([...buckets].map(([size, bucket]) => [size, attempt ? shuffled(bucket, random) : [...bucket]]));
        return units.flatMap(u => movable && !pinned(u) ? pools.get(u.length)!.shift()! : u);
      };
      let best = candidates(0);
      if (movable && input.reducePositionOverlap && previousOrders.length) {
        const offset = ordered.length;
        const score = (list: Question[]) => previousOrders.reduce((total, order) =>
          total + list.filter((q, index) => order[offset + index] === q.no).length, 0);
        let bestScore = score(best);
        for (let attempt = 1; attempt < 24 && bestScore > 0; attempt++) {
          const candidate = candidates(attempt);
          const value = score(candidate);
          if (value < bestScore) { best = candidate; bestScore = value; }
        }
      }
      ordered.push(...best);
    }
    const mapping: BuiltVariant["mapping"] = [];
    const answerKey: AnswerKeyQuestion[] = [];
    const replacements: Patch[] = [];
    for (let i = 0; i < ordered.length; i++) {
      const q = ordered[i],
        slot = questions[i],
        printedNo = slot.no,
        printedDisplayNo = slot.displayNo,
        original = key.get(q.no);
      let unit = workingContent.slice(q.start, q.end);
      const usesSectionMeta =
        slot.displayNo !== slot.no || typeof original?.sectionNo === "number";
      let next: AnswerKeyQuestion | undefined = original && {
        ...original,
        label: String(printedDisplayNo),
        ...(usesSectionMeta
          ? {
              sectionNo: slot.section || undefined,
              displayNo: printedDisplayNo,
            }
          : {}),
        steps: original.steps?.map((s) => ({ ...s })),
      };
      const map: BuiltVariant["mapping"][number] = {
        sourceNo: q.no,
        printedNo,
        printedLabel: questionLabel(slot),
      };
      const recipe = keep ? undefined : recipes.find((r) => r.questionNo === q.no);
      const replacement = proposals.get(replacementKey({ code, questionNo: q.no }));
      const replaced = recipe || replacement;
      let opts = q.options;
      let optionOrderDependent = q.dependent;
      if (replacement) {
        const source = replacementSources.get(q.no)!;
        const marker = source.marker.replace(/\d+/u, String(printedDisplayNo));
        const grid = replacement.options.map((option, index) =>
          `<div class="doc-grid-cell"><p>${"ABCD"[index]}. ${escapeHtml(option)}</p></div>`).join("");
        const columns = replacement.options.some(option => option.length > 68) ? 1 : replacement.options.some(option => option.length > 24) ? 2 : 4;
        unit = `<p class="doc-question"><b>${escapeHtml(marker)}</b> ${escapeHtml(replacement.stem)}</p><div class="doc-grid" data-columns="${columns}">${grid}</div>`;
        if (next) next = { ...next, answer: approvedReplacementAnswer(replacement), steps: undefined, reviewNotes: undefined };
        const { mode, bankUid, explanation, note } = replacement;
        map.replacement = {
          mode, bankUid,
          explanation: replacement.teacherAnswer && replacement.teacherAnswer !== replacement.answer ? "" : explanation,
          note: replacement.teacherAnswer && replacement.teacherAnswer !== replacement.answer
            ? [note, "Đáp án do giáo viên xác nhận."].filter(Boolean).join(" ")
            : note,
        };
        const parsed = parse(unit)[0];
        opts = parsed.options;
        optionOrderDependent ||= parsed.dependent;
      } else if (recipe) {
        if (!Q_MARKER_RE.test(text(parseFragment(unit)).trim()))
          fail(
            `Câu ${q.no} có ngữ cảnh chung; không thay bằng mẫu số liệu khi chưa tách ngữ cảnh.`,
          );
        const generated = generateRecipe(
          recipe.recipeId,
          Math.floor(random() * recipeDomainSize(recipe.recipeId)),
          printedDisplayNo,
        );
        unit = generated.html;
        if (next) next = { ...next, answer: generated.answer };
        map.recipe = generated.provenance; // Proof is teacher-only metadata, never append solution to student HTML.
        opts = parse(unit)[0].options;
      }
      const changes: Patch[] = [];
      if (!replaced)
        changes.push({
          start: q.label.start - q.start,
          end: q.label.end - q.start,
          text: String(printedDisplayNo),
        });
      const type = rubric?.questions.find(x => x.no === q.no)?.type ?? (q.options ? "mc" : q.tfStatements ? "tf" : undefined);
      const rules = sectionRules(q.section);
      if (!keep && rules.choices && type === "mc") {
        const pinned = optionOrderDependent || input.pinnedOptionNos?.includes(q.no);
        if (!opts && !pinned)
          fail(
            `${questionLabel(q)} cần bốn lựa chọn A–D tách riêng, hoặc giữ thứ tự phương án của câu này.`,
          );
        if (opts && !pinned) {
          const base = replaced ? 0 : q.start;
          const lastText = opts[3]
            ? optionBody(unit, {
                ...opts[3],
                start: opts[3].start - base,
                end: opts[3].end - base,
                label: {
                  ...opts[3].label,
                  start: opts[3].label.start - base,
                  end: opts[3].label.end - base,
                },
              }).trim()
            : "";
          const pinLast =
            GENERIC_LAST_ANCHOR_RE.test(lastText) && !NAMED_LETTER_REF_RE.test(lastText);
          let order = pinLast ? [...shuffled([0, 1, 2], random), 3] : shuffled([0, 1, 2, 3], random);
          const correct = next ? "ABCD".indexOf(next.answer.toUpperCase()) : -1;
          if (correct >= 0 && input.balanceChoices && (!pinLast || correct < 3)) {
            const candidateSlots = pinLast ? [0, 1, 2] : [0, 1, 2, 3];
            const least = Math.min(...candidateSlots.map((i) => choiceCounts[i]));
            const slots = candidateSlots.filter((i) => choiceCounts[i] === least);
            const slot = slots[Math.floor(random() * slots.length)];
            const at = order.indexOf(correct);
            [order[at], order[slot]] = [order[slot], order[at]];
          }
          map.optionOrder = order.map((j) => "ABCD"[j]);
          if (next) {
            next.answer = "ABCD"[order.indexOf("ABCD".indexOf(next.answer.toUpperCase()))];
            if (!next.answer) fail(`Đáp án câu ${q.no} không ánh xạ được.`);
          }
          for (let j = 0; j < 4; j++) {
            const src = opts[order[j]],
              dest = opts[j],
              base = replaced ? 0 : q.start;
            let cell = unit.slice(src.start - base, src.end - base);
            cell = patch(cell, [
              {
                start: src.label.start - src.start,
                end: src.label.end - src.start,
                text: "ABCD"[j],
              },
            ]);
            changes.push({
              start: dest.start - base,
              end: dest.end - base,
              text: cell,
            });
          }
        }
      } else if (!keep && rules.statements && type === "tf") {
        const pinned = q.dependent || input.pinnedOptionNos?.includes(q.no);
        const tfStmts = q.tfStatements;
        if (tfStmts && !pinned) {
          const order = shuffled([0, 1, 2, 3], random);
          map.optionOrder = order.map((j) => "abcd"[j]);
          if (next) {
            const parsed = parseTfStatements(next.statements ?? next.answer);
            if (!parsed) fail(`Đáp án Đúng/Sai câu ${q.no} không hợp lệ.`);
            const [a, b, c, d] = order.map(index => [parsed.a, parsed.b, parsed.c, parsed.d][index]);
            next.statements = { a, b, c, d };
            next.answer = formatTfStatements(next.statements);
          }
          for (let j = 0; j < 4; j++) {
            const src = tfStmts[order[j]];
            const dest = tfStmts[j];
            let itemHtml = unit.slice(src.start - q.start, src.end - q.start);
            if (src.label) {
              itemHtml = patch(itemHtml, [
                {
                  start: src.label.start - src.start,
                  end: src.label.end - src.start,
                  text: "abcd"[j],
                },
              ]);
            }
            changes.push({
              start: dest.start - q.start,
              end: dest.end - q.start,
              text: itemHtml,
            });
          }
        }
      }
      unit = patch(unit, changes);
      map.questionText = replacement?.stem ??
        parseFragment(unit).childNodes.map(text).join(" ").replace(/\s+/g, " ").trim().slice(0, 240);
      replacements.push({ start: slot.start, end: slot.end, text: unit });
      mapping.push(map);
      if (next && !replacement && original?.reviewNotes?.length && (recipe || map.optionOrder || printedNo !== q.no)) {
        const sourceLabel = original.sectionNo ? `Phần ${original.sectionNo} · ${original.label}` : original.label;
        next.reviewNotes = original.reviewNotes.map(note => `Đề gốc (${sourceLabel}): ${note}`);
      }
      if (next) {
        const letter = type === "mc" ? "ABCD".indexOf(next.answer.toUpperCase()) : -1;
        if (letter >= 0) choiceCounts[letter]++;
        answerKey.push(next);
      }
    }
    const nextRubric = rubric ? buildRubric(answerKey) : null;
    if (nextRubric && nextRubric.totalPoints !== rubric?.totalPoints)
      fail("Tổng điểm thay đổi khi ánh xạ.");
    if (nextRubric && originalTotals) {
      const totals = sectionTotals(nextRubric);
      if (totals.size !== originalTotals.size || [...originalTotals].some(([section, points]) => totals.get(section) !== points))
        fail(`Tổng điểm từng phần của mã ${code} đã thay đổi khi ánh xạ.`);
    }
    const shuffledHtml = keep ? input.content : patch(workingContent, replacements);
    const signature = syncHeaderExamCode(shuffledHtml, "MADE");
    if (signatures.has(signature)) warnings.push(`Mã ${code} trùng hoán vị hiệu dụng với một mã trước; hãy tạo lượt trộn khác hoặc giảm số mã.`);
    signatures.add(signature);
    previousOrders.push(ordered.map(q => q.no));
    return {
      code,
      examHtml: syncHeaderExamCode(shuffledHtml, code),
      answerKey,
      rubric: nextRubric,
      mapping,
    };
  });
  return {
    algorithmVersion: 1,
    warnings,
    variants,
    questions: questions.map((q) => {
      const qType = rubric?.questions.find((x) => x.no === q.no)?.type;
      const canShuffleOptions =
        qType === "tf"
          ? !!q.tfStatements && !q.dependent && !input.pinnedOptionNos?.includes(q.no)
          : !!q.options && !q.dependent && !input.pinnedOptionNos?.includes(q.no);
      return {
        no: q.no,
        label: questionLabel(q),
        canShuffleOptions,
        warnings: q.dependent
          ? ["Ghim đáp án vì có tham chiếu thứ tự/phương án/câu khác."]
          : qType === "tf" && !q.tfStatements
            ? ["Chưa nhận diện được 4 ý a–d riêng để trộn."]
            : (!qType || qType === "mc") && !q.options
              ? ["Chưa xác minh được cấu trúc bốn lựa chọn riêng."]
              : [],
      };
    }),
  };
}
