/**
 * Deterministic Exam Health & Pedagogical Auditor (`Soát đề` — Jenni Review equivalent).
 * Inspects stored exam HTML (`$...$` math notation) for numbering gaps, missing/placeholder options,
 * incomplete True/False statements, malformed LaTeX delimiters, and answer-key alignment.
 */

export type ExamReviewSeverity = 'warn' | 'info';

export type ExamReviewIssue = {
  id: string;
  severity: ExamReviewSeverity;
  category: 'numbering' | 'options' | 'latex' | 'answer-key' | 'points';
  title: string;
  detail: string;
  /** Zero-based index among real top-level children of `#doc-surface` for smooth scroll-to-block. */
  blockIndex?: number;
  canAutoRenumber?: boolean;
};

export type ExamReviewReport = {
  questionCount: number;
  totalExplicitPoints: number | null;
  issues: ExamReviewIssue[];
};

import { splitMath } from './math';
import { detectContinuousNumbering } from './question-unit';

const PLACEHOLDER_RE =
  /\b(?:Nội dung câu hỏi|Nhập câu hỏi|Phương án [A-D]|Mệnh đề [a-d]|Option [A-D]|Question text)\b|\[\s*(?:nhập|điền|nội dung|chèn|placeholder|insert|your\s+text)[^\]]*\]/i;
const SECTION_LINE_RE =
  /^(?:(?:PHẦN|Phần|SECTION)\s+(?:[IVXLC\d]+|[A-Z])|(?:PART|Part|Section)\s+(?:[IVXLC\d]+|[A-Z]))(?=[.:–—-]|\s|$)/u;
const QUESTION_LEAD_RE = /^(Câu|Bài|Question)\s+(\d+|mới|new)\b/i;

function hasUnbalancedMathDollar(text: string): boolean {
  const stripped = text.replace(/\\\$/g, '').replace(/\$\$[\s\S]*?\$\$/g, '');
  if (!stripped.includes('$')) return false;
  for (const seg of splitMath(stripped)) {
    if (seg.type !== 'text' || !seg.value.includes('$')) continue;
    // Ignore bare currency amounts like `$15` or `$12.50` that are not immediately followed by math letters/operators.
    const remaining = seg.value.replace(
      /(?<!\\)\$\d[\d,.]*(?!(?:[A-Za-zÀ-ỹ\\^_=<>]|(?:\s*[+\-*/=^_<>]\s*[A-Za-z0-9\\])))/gu,
      '',
    );
    if (/(?<!\\)\$/.test(remaining)) return true;
  }
  return false;
}

export function auditExamHealth({
  html,
  hasAnswerKey,
  keyNeedsReview,
}: {
  html: string;
  hasAnswerKey: boolean;
  keyNeedsReview: boolean;
}): ExamReviewReport {
  if (typeof window === 'undefined' || !html.trim()) {
    return { questionCount: 0, totalExplicitPoints: null, issues: [] };
  }

  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const blocks = Array.from(tpl.content.children).filter(
    (el): el is HTMLElement =>
      el instanceof HTMLElement &&
      !el.hasAttribute('data-page-spacer') &&
      !el.hasAttribute('data-temp-new'),
  );

  const issues: ExamReviewIssue[] = [];
  const continuousNumbering = detectContinuousNumbering(blocks);
  let questionCount = 0;
  let expectedNumber = 0;
  let sectionMode: 'mc' | 'tf' | 'short' | 'essay' | 'general' = 'general';
  let explicitPointSum = 0;
  let explicitPointCount = 0;

  for (let i = 0; i < blocks.length; i += 1) {
    const el = blocks[i];
    const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (!text) continue;

    // Detect section transitions
    if (el.tagName === 'H1' || el.tagName === 'H2' || el.tagName === 'H3' || SECTION_LINE_RE.test(text)) {
      if (SECTION_LINE_RE.test(text) || el.tagName === 'H2' || el.tagName === 'H3') {
        if (!continuousNumbering) expectedNumber = 0;
        if (/đúng\s*\/?\s*sai|true\s*\/?\s*false/i.test(text)) sectionMode = 'tf';
        else if (/trả lời ngắn|short\s+answer/i.test(text)) sectionMode = 'short';
        else if (/tự luận|writing|essay/i.test(text)) sectionMode = 'essay';
        else if (/trắc nghiệm|multiple\s+choice/i.test(text)) sectionMode = 'mc';
        else sectionMode = 'general';
      }
      continue;
    }

    // Check unbalanced single `$` delimiters on non-empty blocks (ignoring bare currency like `$15`).
    if (hasUnbalancedMathDollar(text)) {
      issues.push({
        id: `latex-${i}`,
        severity: 'warn',
        category: 'latex',
        title: 'Dấu công thức $ chưa đóng',
        detail: `Đoạn "${text.slice(0, 48)}…" có ký tự $ lẻ khiến công thức không hiển thị.`,
        blockIndex: i,
      });
    }

    const qMatch = text.match(QUESTION_LEAD_RE);
    const isLead = el.classList.contains('doc-question') || Boolean(qMatch);
    if (!isLead) continue;

    questionCount += 1;
    expectedNumber += 1;
    const rawPrefix = qMatch?.[1] ?? 'Câu';
    const labelPrefix = rawPrefix.charAt(0).toUpperCase() + rawPrefix.slice(1).toLowerCase();
    const rawNum = qMatch?.[2] ?? '';
    const isUnnumbered = rawNum.toLowerCase() === 'mới' || rawNum.toLowerCase() === 'new';

    if (isUnnumbered || (rawNum && Number(rawNum) !== expectedNumber)) {
      issues.push({
        id: `num-${i}`,
        severity: 'warn',
        category: 'numbering',
        title:
          isUnnumbered
            ? `Chưa đánh số "${qMatch?.[0] ?? `${labelPrefix} mới`}"`
            : `Thứ tự câu bị lệch (${qMatch?.[0]} thay vì ${labelPrefix} ${expectedNumber})`,
        detail: 'Bấm "Đánh lại số Câu 1..N" để tự động chuẩn hóa toàn bộ đề.',
        blockIndex: i,
        canAutoRenumber: true,
      });
      if (rawNum && !Number.isNaN(Number(rawNum))) {
        expectedNumber = Number(rawNum);
      }
    }

    // Point annotation check e.g. (2,0 điểm), (1.5đ), (0.5 points), (1 pt), (2 marks)
    const ptMatch = text.match(/\(\s*(\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|pts?|marks?)\s*\)/i);
    if (ptMatch) {
      const val = Number(ptMatch[1].replace(',', '.'));
      if (Number.isFinite(val) && val > 0) {
        explicitPointSum += val;
        explicitPointCount += 1;
      }
    }

    // Gather continuation blocks for this question
    const unitTexts: string[] = [text];
    let gridCells: string[] = [];
    const tfLabels = new Set<string>();

    for (let j = i + 1; j < blocks.length; j += 1) {
      const next = blocks[j];
      const nextTxt = (next.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (
        next.tagName === 'H1' ||
        next.tagName === 'H2' ||
        next.tagName === 'H3' ||
        SECTION_LINE_RE.test(nextTxt) ||
        next.classList.contains('doc-question') ||
        QUESTION_LEAD_RE.test(nextTxt)
      ) {
        break;
      }
      unitTexts.push(nextTxt);
      if (next.classList.contains('doc-grid')) {
        gridCells = Array.from(next.querySelectorAll('.doc-grid-cell')).map((c) =>
          (c.textContent ?? '').replace(/\s+/g, ' ').trim(),
        );
      }
      if (next.classList.contains('doc-tf-list')) {
        Array.from(next.querySelectorAll('p, li')).forEach((subEl) => {
          const m = (subEl.textContent ?? '').trim().match(/^([a-d])[).]/i);
          if (m) tfLabels.add(m[1].toLowerCase());
        });
      } else {
        const tfMatch = nextTxt.match(/^([a-d])\)\s*(.*)/i);
        if (tfMatch) {
          tfLabels.add(tfMatch[1].toLowerCase());
        }
      }
    }

    const combinedText = unitTexts.join(' ');
    if (PLACEHOLDER_RE.test(combinedText)) {
      issues.push({
        id: `placeholder-${i}`,
        severity: 'warn',
        category: 'options',
        title: `${labelPrefix} ${expectedNumber}: Còn nội dung mẫu chưa điền`,
        detail: 'Câu hỏi hoặc phương án vẫn đang chứa chữ giữ chỗ ("Nội dung câu hỏi…", "Phương án A"…).',
        blockIndex: i,
      });
    }

    if (gridCells.length > 0) {
      if (gridCells.length < 4) {
        issues.push({
          id: `mc-count-${i}`,
          severity: 'warn',
          category: 'options',
          title: `${labelPrefix} ${expectedNumber}: Chưa đủ 4 phương án A–D`,
          detail: `Hiện mới có ${gridCells.length} phương án lựa chọn trong lưới đáp án.`,
          blockIndex: i,
        });
      } else {
        const normalizedBodies = gridCells
          .map((c) => c.replace(/^[A-D][.:)]\s*/i, '').trim().toLowerCase())
          .filter(Boolean);
        if (new Set(normalizedBodies).size < normalizedBodies.length) {
          issues.push({
            id: `mc-dup-${i}`,
            severity: 'warn',
            category: 'options',
            title: `${labelPrefix} ${expectedNumber}: Trùng lặp nội dung phương án chọn`,
            detail: 'Có ít nhất 2 phương án A, B, C, D mang cùng một giá trị.',
            blockIndex: i,
          });
        }
      }
    } else if (sectionMode === 'tf' && tfLabels.size > 0 && tfLabels.size < 4) {
      issues.push({
        id: `tf-count-${i}`,
        severity: 'warn',
        category: 'options',
        title: `${labelPrefix} ${expectedNumber} (Đúng/Sai): Thiếu mệnh đề a, b, c, d`,
        detail: `Mới nhận diện được ${tfLabels.size}/4 ý mệnh đề chuẩn THPT 2025.`,
        blockIndex: i,
      });
    }
  }

  if (questionCount > 0 && !hasAnswerKey) {
    issues.push({
      id: 'missing-key',
      severity: 'info',
      category: 'answer-key',
      title: 'Chưa tạo bảng Đáp án & Barem',
      detail: 'Bấm "+ Tạo đáp án" ở thanh dưới để AI giải chi tiết và lập barem chấm.',
    });
  } else if (hasAnswerKey && keyNeedsReview) {
    issues.push({
      id: 'stale-key',
      severity: 'warn',
      category: 'answer-key',
      title: 'Đề vừa chỉnh sửa sau khi lập đáp án',
      detail: 'Cần bấm "Cập nhật đáp án" hoặc kiểm tra lại barem để khớp phiên bản mới nhất.',
    });
  }

  return {
    questionCount,
    totalExplicitPoints: explicitPointCount > 0 ? Math.round(explicitPointSum * 100) / 100 : null,
    issues,
  };
}
