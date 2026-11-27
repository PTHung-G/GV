/**
 * Single Source of Truth for structured Vietnamese exam question templates.
 * Used uniformly by the Toolbar "+ Thêm câu" button, the left gutter "+" menu,
 * and the "/" slash command menu so manually added questions match AI-generated
 * exam formatting 100% (bold labels, .doc-grid, .doc-tf-list, section-aware numbering).
 */

export type QuestionTemplateKind = 'mc' | 'tf' | 'short' | 'essay' | 'section';

export const QUESTION_PLACEHOLDER_TEXT = 'Nội dung câu hỏi…';

export function buildQuestionTemplateHtml(kind: QuestionTemplateKind, nextNum: number): string {
  const n = Math.max(1, Math.floor(nextNum) || 1);
  switch (kind) {
    case 'mc':
      return `<p><b>Câu ${n}.</b> ${QUESTION_PLACEHOLDER_TEXT}</p><div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> Phương án A</p></div><div class="doc-grid-cell"><p><b>B.</b> Phương án B</p></div><div class="doc-grid-cell"><p><b>C.</b> Phương án C</p></div><div class="doc-grid-cell"><p><b>D.</b> Phương án D</p></div></div>`;
    case 'tf':
      return `<p><b>Câu ${n}.</b> ${QUESTION_PLACEHOLDER_TEXT}</p><div class="doc-tf-list"><p>a) Mệnh đề a</p><p>b) Mệnh đề b</p><p>c) Mệnh đề c</p><p>d) Mệnh đề d</p></div>`;
    case 'short':
      return `<p><b>Câu ${n}.</b> ${QUESTION_PLACEHOLDER_TEXT}</p>`;
    case 'essay':
      return `<p><b>Câu ${n} (1,5 điểm).</b> ${QUESTION_PLACEHOLDER_TEXT}</p>`;
    case 'section':
      return '<h3>PHẦN MỚI</h3><p><i>Thí sinh trả lời các câu hỏi sau.</i></p>';
  }
}

/**
 * Infers which question template fits the section heading above the caret.
 */
export function inferSectionQuestionKind(headingText: string): Exclude<QuestionTemplateKind, 'section'> {
  const lower = headingText.toLowerCase();
  if (/đúng\s*[-/–]?\s*sai|đúng\s+sai/.test(lower)) return 'tf';
  if (/trả\s*lời\s*ngắn/.test(lower)) return 'short';
  if (/tự\s*luận/.test(lower)) return 'essay';
  return 'mc';
}
