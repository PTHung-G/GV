/**
 * Single Source of Truth for structured Vietnamese exam question templates.
 * Used uniformly by the Toolbar "+ Thêm câu" button, the left gutter "+" menu,
 * and the "/" slash command menu so manually added questions match AI-generated
 * exam formatting 100% (bold labels, .doc-grid, .doc-tf-list, section-aware numbering).
 */

export type QuestionTemplateKind = 'mc' | 'tf' | 'short' | 'essay' | 'section' | 'context' | 'dotted';
export type QuestionTemplateLang = 'vi' | 'en';

export const QUESTION_PLACEHOLDER_TEXT = 'Nội dung câu hỏi…';
export const QUESTION_PLACEHOLDER_TEXT_EN = 'Question text…';

export function detectExamLanguage(html: string, subject?: string): QuestionTemplateLang {
  if (subject && /^(?:tieng-anh|english|anh|tiếng anh)$/i.test(subject.trim())) return 'en';
  const plain = html.replace(/<[^>]+>/g, ' ');
  const enHits = (plain.match(/\b(?:Question\s+\d+|Mark the letter|Read the following|PART\s+[IVX\dA-Z]|THE\s+END)\b/gi) ?? []).length;
  const viHits = (plain.match(/\b(?:Câu\s+\d+|Bài\s+\d+|PHẦN\s+[IVX\dA-Z]|Chọn\s+đáp\s+án)\b/gi) ?? []).length;
  return enHits >= 2 && enHits > viHits ? 'en' : 'vi';
}

export function buildQuestionTemplateHtml(
  kind: QuestionTemplateKind,
  nextNum: number,
  lang: QuestionTemplateLang = 'vi',
): string {
  const n = Math.max(1, Math.floor(nextNum) || 1);
  const isEn = lang === 'en';
  switch (kind) {
    case 'mc':
      return isEn
        ? `<p><b>Question ${n}.</b> ${QUESTION_PLACEHOLDER_TEXT_EN}</p><div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> Option A</p></div><div class="doc-grid-cell"><p><b>B.</b> Option B</p></div><div class="doc-grid-cell"><p><b>C.</b> Option C</p></div><div class="doc-grid-cell"><p><b>D.</b> Option D</p></div></div>`
        : `<p><b>Câu ${n}.</b> ${QUESTION_PLACEHOLDER_TEXT}</p><div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> Phương án A</p></div><div class="doc-grid-cell"><p><b>B.</b> Phương án B</p></div><div class="doc-grid-cell"><p><b>C.</b> Phương án C</p></div><div class="doc-grid-cell"><p><b>D.</b> Phương án D</p></div></div>`;
    case 'tf':
      return isEn
        ? `<p><b>Question ${n}.</b> ${QUESTION_PLACEHOLDER_TEXT_EN}</p><div class="doc-tf-list"><p>a) Statement a</p><p>b) Statement b</p><p>c) Statement c</p><p>d) Statement d</p></div>`
        : `<p><b>Câu ${n}.</b> ${QUESTION_PLACEHOLDER_TEXT}</p><div class="doc-tf-list"><p>a) Mệnh đề a</p><p>b) Mệnh đề b</p><p>c) Mệnh đề c</p><p>d) Mệnh đề d</p></div>`;
    case 'short':
      return isEn
        ? `<p><b>Question ${n}.</b> ${QUESTION_PLACEHOLDER_TEXT_EN}</p>`
        : `<p><b>Câu ${n}.</b> ${QUESTION_PLACEHOLDER_TEXT}</p>`;
    case 'essay':
      return isEn
        ? `<p><b>Question ${n} (1.5 points).</b> ${QUESTION_PLACEHOLDER_TEXT_EN}</p>`
        : `<p><b>Câu ${n} (1,5 điểm).</b> ${QUESTION_PLACEHOLDER_TEXT}</p>`;
    case 'section':
      return isEn
        ? '<h3>PART NEW</h3><p><i>Answer the following questions.</i></p>'
        : '<h3>PHẦN MỚI</h3><p><i>Thí sinh trả lời các câu hỏi sau.</i></p>';
    case 'context':
      return isEn
        ? '<p><i>Read the following passage and answer the questions below.</i></p><div class="doc-context"><p>[Insert reading passage or shared context here]</p></div>'
        : '<p><i>Đọc đoạn ngữ liệu sau và trả lời các câu hỏi bên dưới.</i></p><div class="doc-context"><p>[Nhập đoạn trích, bài đọc hoặc ngữ liệu dùng chung tại đây]</p></div>';
    case 'dotted':
      return '<div class="doc-dotted-lines" data-lines="5"><div class="doc-dotted-line"></div><div class="doc-dotted-line"></div><div class="doc-dotted-line"></div><div class="doc-dotted-line"></div><div class="doc-dotted-line"></div></div>';
  }
}

/**
 * Infers which question template fits the section heading above the caret.
 */
export function inferSectionQuestionKind(headingText: string): 'mc' | 'tf' | 'short' | 'essay' {
  const lower = headingText.toLowerCase();
  if (/đúng\s*[-/–]?\s*sai|đúng\s+sai|true\s*[-/–]?\s*false/.test(lower)) return 'tf';
  if (/trả\s*lời\s*ngắn|short\s+answer/.test(lower)) return 'short';
  if (/tự\s*luận|writing|essay/.test(lower)) return 'essay';
  return 'mc';
}
