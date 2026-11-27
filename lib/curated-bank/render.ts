import type { CuratedQuestion } from './types';

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function stripOptionPrefix(opt: string): string {
  return opt.replace(/^\s*(?:<b>)?[A-Da-d]\s*[.)]\s*(?:<\/b>)?\s*/i, '').trim();
}

function stripStatementPrefix(st: string): string {
  return st.replace(/^\s*(?:<b>)?[a-d]\s*[.)]\s*(?:<\/b>)?\s*/i, '').trim();
}

/**
 * Formats a curated question into clean A4 editor HTML while preserving
 * `data-bank-uid`, `data-bank-subject`, and `data-bank-node` so instant
 * 0ms swap-similar (`L3-exact`) works seamlessly even after editing.
 */
export function renderCuratedQuestionHtml(
  q: CuratedQuestion,
  questionNumber: number,
  options?: { includeContext?: boolean },
): string {
  const attrs = [
    `data-bank-uid="${escapeHtml(q.uid)}"`,
    `data-bank-subject="${escapeHtml(q.subjectSlug)}"`,
    q.primaryNode ? `data-bank-node="${escapeHtml(q.primaryNode)}"` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const parts: string[] = [];

  if (options?.includeContext !== false && q.context?.trim()) {
    parts.push(`<blockquote class="doc-context"><p>${escapeHtml(q.context.trim())}</p></blockquote>`);
  }

  const ptsTag =
    q.type === 'essay' && typeof q.points === 'number' && q.points > 0
      ? ` (${String(q.points).replace('.', ',')} điểm)`
      : '';

  parts.push(`<p class="doc-question" ${attrs}><b>Câu ${questionNumber}${ptsTag}.</b> ${escapeHtml(q.stem)}</p>`);

  if (q.figureUrl) {
    parts.push(
      `<figure class="doc-figure" contenteditable="false"><img src="${escapeHtml(q.figureUrl)}" alt="Hình minh hoạ Câu ${questionNumber}" style="max-width:70%;height:auto;margin:0 auto;display:block" /></figure>`,
    );
  }

  if (q.type === 'mc' && Array.isArray(q.options) && q.options.length >= 2) {
    const letters = ['A', 'B', 'C', 'D'];
    const cells = q.options
      .slice(0, 4)
      .map((opt, idx) => `<div class="doc-grid-cell"><p><b>${letters[idx]}.</b> ${escapeHtml(stripOptionPrefix(opt))}</p></div>`)
      .join('');
    parts.push(`<div class="doc-grid">${cells}</div>`);
  } else if (q.type === 'ds') {
    const list =
      Array.isArray(q.subQuestions) && q.subQuestions.length > 0
        ? q.subQuestions
        : Array.isArray(q.options) && q.options.length > 0
          ? q.options
          : [];
    if (list.length > 0) {
      const letters = ['a', 'b', 'c', 'd'];
      const items = list
        .slice(0, 4)
        .map((st, idx) => `<p>${letters[idx]}) ${escapeHtml(stripStatementPrefix(st))}</p>`)
        .join('');
      parts.push(`<div class="doc-tf-list">${items}</div>`);
    }
  } else if (Array.isArray(q.subQuestions) && q.subQuestions.length > 0) {
    const items = q.subQuestions.map((sub) => `<p>${escapeHtml(sub.trim())}</p>`).join('');
    parts.push(items);
  }

  return parts.join('\n');
}

export function cognitiveLabel(code: string | null | undefined): string {
  switch ((code ?? '').toLowerCase()) {
    case 'nb':
      return 'Nhận biết';
    case 'th':
      return 'Thông hiểu';
    case 'vd':
      return 'Vận dụng';
    case 'vdc':
      return 'Vận dụng cao';
    default:
      return '';
  }
}

export function curatedTypeLabel(type: string): string {
  switch (type) {
    case 'mc':
      return 'Trắc nghiệm';
    case 'ds':
      return 'Đúng / Sai';
    case 'p3':
      return 'Trả lời ngắn';
    case 'essay':
      return 'Tự luận';
    default:
      return type;
  }
}
