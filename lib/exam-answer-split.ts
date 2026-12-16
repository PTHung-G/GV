import { parseFragment, serialize, type DefaultTreeAdapterMap } from 'parse5';

type ChildNode = DefaultTreeAdapterMap['childNode'];

const ANSWER_SECTION_HEADING_RE =
  /^(?:(?:(?:PHẦN|PART|SECTION)\s+[IVX\dA-Z]+\s*[.:–-]\s*)?(?:HƯỚNG\s+DẪN\s+CHẤM(?:\s+VÀ\s+(?:THANG\s+ĐIỂM|BIỂU\s+ĐIỂM))?|ĐÁP\s+ÁN(?:\s+(?:VÀ\s+)?(?:HƯỚNG\s+DẪN\s+CHẤM|THANG\s+ĐIỂM|BIỂU\s+ĐIỂM|LỜI\s+GIẢI(?:\s+CHI\s+TIẾT)?))?|BẢNG\s+ĐÁP\s+ÁN(?:\s+VÀ\s+THANG\s+ĐIỂM)?|ĐÁP\s+ÁN\s*[-–—]\s*(?:THANG\s+ĐIỂM|BIỂU\s+ĐIỂM|HƯỚNG\s+DẪN\s+CHẤM)|LỜI\s+GIẢI\s+CHI\s+TIẾT|THANG\s+ĐIỂM\s+VÀ\s+HƯỚNG\s+DẪN\s+CHẤM|ANSWER\s+KEY(?:\s+(?:AND|&)\s+(?:MARKING\s+SCHEME|EXPLANATIONS?))?|MARKING\s+SCHEME|SUGGESTED\s+ANSWERS?|(?:AUDIO\s+|LISTENING\s+)?(?:TAPESCRIPT|TRANSCRIPT|SCRIPT)))\b/iu;

const POST_END_KEY_HINT_RE =
  /(?:HƯỚNG\s+DẪN\s+CHẤM|ĐÁP\s+ÁN\s+(?:VÀ\s+)?(?:THANG\s+ĐIỂM|BIỂU\s+ĐIỂM|HƯỚNG\s+DẪN)|BẢNG\s+ĐÁP\s+ÁN|LỜI\s+GIẢI\s+CHI\s+TIẾT|\bĐáp\s+án\b|\bANSWER\s+KEY\b|\bMARKING\s+SCHEME\b|\bSUGGESTED\s+ANSWERS?\b|\b(?:AUDIO\s+|LISTENING\s+)?(?:TAPESCRIPT|TRANSCRIPT)\b)/iu;

export function isExamEndMarker(value: string): boolean {
  return /^[-–—−_=\s]*(?:HẾT|(?:THE\s+)?END)[-–—−_=\s]*$/iu.test(value);
}

function nodePlainText(node: ChildNode): string {
  if (node.nodeName === '#text' && 'value' in node) {
    return node.value;
  }
  if ('childNodes' in node && Array.isArray(node.childNodes)) {
    return node.childNodes.map(nodePlainText).join('');
  }
  return '';
}

function getAttr(node: ChildNode, name: string): string {
  if (!('attrs' in node) || !Array.isArray(node.attrs)) return '';
  return node.attrs.find((a) => a.name.toLowerCase() === name.toLowerCase())?.value ?? '';
}

function isPageBreakNode(node: ChildNode): boolean {
  if (!('tagName' in node)) return false;
  const cls = getAttr(node, 'class');
  const style = getAttr(node, 'style').toLowerCase().replace(/\s+/g, '');
  return (
    /\bpage-break\b/.test(cls) ||
    getAttr(node, 'data-page-break') !== '' ||
    style.includes('page-break-after:always') ||
    style.includes('break-after:page')
  );
}

function isAnswerKeyStartNode(node: ChildNode): boolean {
  if (!('tagName' in node)) return false;
  if ('attrs' in node && node.attrs.some((a) => a.name.toLowerCase() === 'data-answer-key')) {
    return true;
  }
  const tag = node.tagName.toLowerCase();
  if (!['h1', 'h2', 'h3', 'h4', 'p', 'div'].includes(tag)) return false;

  // If a `<div>` wraps the whole answer key section, inspect its first meaningful child too.
  if (tag === 'div' && 'childNodes' in node && Array.isArray(node.childNodes)) {
    const firstChild = node.childNodes.find(
      (c) => 'tagName' in c && nodePlainText(c).replace(/\s+/g, ' ').trim().length > 0,
    );
    if (firstChild && isAnswerKeyStartNode(firstChild)) return true;
  }

  const txt = nodePlainText(node).replace(/\s+/g, ' ').trim();
  if (!txt || txt.length > 140) return false;
  return ANSWER_SECTION_HEADING_RE.test(txt);
}

export type SplitExamResult = {
  hasEmbeddedKey: boolean;
  cleanExamHtml: string;
  extractedKeyHtml: string;
};

/**
 * Detects and cleanly separates any trailing Answer Key / Marking Scheme
 * (`HƯỚNG DẪN CHẤM VÀ THANG ĐIỂM`, `ĐÁP ÁN - BIỂU ĐIỂM`) accidentally embedded
 * inside a student exam document so the student exam stays 100% clean.
 */
export function splitEmbeddedAnswerKey(html: string): SplitExamResult {
  if (!html || !html.trim()) {
    return { hasEmbeddedKey: false, cleanExamHtml: html, extractedKeyHtml: '' };
  }

  const fragment = parseFragment(html);
  const children = fragment.childNodes;
  let splitIdx = -1;

  for (let i = 0; i < children.length; i += 1) {
    if (isAnswerKeyStartNode(children[i])) {
      const hasExamBefore = children
        .slice(0, i)
        .some((prev) =>
          /(?:Câu|Bài|Question)\s+\d+|(?:PHẦN|PART|SECTION)\s+(?:[IVX\d]+|[A-Z])\b/iu.test(nodePlainText(prev)),
        );
      if (hasExamBefore) {
        splitIdx = i;
        break;
      }
    }
  }

  // Fallback: detect any trailing answer-key / rubric content sitting after `—————— HẾT ——————`
  if (splitIdx < 0) {
    for (let i = 0; i < children.length; i += 1) {
      const txt = nodePlainText(children[i]).replace(/\s+/g, ' ').trim();
      if (!isExamEndMarker(txt)) continue;
      let afterEnd = i + 1;
      while (
        afterEnd < children.length &&
        /không được sử dụng tài liệu|cán bộ coi thi|no\s+(?:reference\s+)?materials\s+(?:are\s+)?allowed|candidates?\s+are\s+not\s+allowed|invigilator|proctor/iu.test(
          nodePlainText(children[afterEnd]),
        )
      ) {
        afterEnd += 1;
      }
      while (afterEnd < children.length) {
        const cur = children[afterEnd];
        const curTxt = nodePlainText(cur).replace(/\u00a0/g, ' ').trim();
        if (isPageBreakNode(cur) || !curTxt) {
          afterEnd += 1;
          continue;
        }
        break;
      }
      if (afterEnd < children.length) {
        const trailingText = children.slice(afterEnd).map(nodePlainText).join(' ');
        const hasTableAfterEnd = children
          .slice(afterEnd)
          .some((n) => 'tagName' in n && n.tagName.toLowerCase() === 'table');
        if (POST_END_KEY_HINT_RE.test(trailingText) || hasTableAfterEnd) {
          splitIdx = afterEnd;
        }
      }
      break;
    }
  }

  if (splitIdx < 0) {
    return { hasEmbeddedKey: false, cleanExamHtml: html, extractedKeyHtml: '' };
  }

  // Walk back across any page-break spacers immediately preceding the answer key heading
  let examEndIdx = splitIdx;
  while (examEndIdx > 0) {
    const prev = children[examEndIdx - 1];
    const prevTxt = nodePlainText(prev).replace(/\u00a0/g, ' ').trim();
    if (isPageBreakNode(prev) || (!prevTxt && 'tagName' in prev && prev.tagName === 'p')) {
      examEndIdx -= 1;
      continue;
    }
    break;
  }

  for (let k = Math.max(0, examEndIdx - 3); k < examEndIdx; k += 1) {
    const txt = nodePlainText(children[k]).trim();
    if (isExamEndMarker(txt)) {
      let keepEnd = k + 1;
      if (
        keepEnd < examEndIdx &&
        /không được sử dụng tài liệu|cán bộ coi thi/iu.test(nodePlainText(children[keepEnd]))
      ) {
        keepEnd += 1;
      }
      examEndIdx = Math.min(examEndIdx, keepEnd);
      break;
    }
  }

  const examFrag = parseFragment('');
  examFrag.childNodes = children.slice(0, examEndIdx);
  const keyFrag = parseFragment('');
  keyFrag.childNodes = children.slice(splitIdx);

  return {
    hasEmbeddedKey: true,
    cleanExamHtml: serialize(examFrag).trim(),
    extractedKeyHtml: serialize(keyFrag).trim(),
  };
}
