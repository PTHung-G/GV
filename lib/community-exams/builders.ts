import type { AnswerKeyQuestion } from '../grading/rubric';

export type CommunityExam = {
  slug: string;
  title: string;
  subject: string;
  grade: number;
  author: string;
  authorColor: string;
  copies: number;
  questionCount: number;
  durationMinutes?: number;
  examStandard?: string;
  /** Header and first lines shown on paper preview cards. */
  preview: string[];
  /** Full sanitized exam HTML copied into the A4 editor. */
  content?: string;
  /** Companion HTML answer key sheet. */
  answerKeyContent?: string;
  /** Structured answer key contract for Release & Grading. */
  answerKeyQuestions?: AnswerKeyQuestion[];
};

export type RawCommunityExam = Omit<CommunityExam, 'authorColor'>;

export type McItem = {
  stem: string;
  options: [string, string, string, string];
  answer: 'A' | 'B' | 'C' | 'D';
  points?: string;
  explanation?: string;
  /** Optional SVG or HTML figure inserted between stem and options. */
  figureHtml?: string;
  /** Optional reading passage or sub-direction inserted BEFORE this question. */
  leadHtml?: string;
};

export type TfItem = {
  stem: string;
  statements: [string, string, string, string];
  /** Exactly 4 chars of 'Đ' or 'S', e.g. 'ĐSĐS'. */
  answer: string;
  points?: string;
  explanation?: string;
  figureHtml?: string;
};

export type ShortItem = {
  stem: string;
  answer: string;
  points?: string;
  explanation?: string;
  figureHtml?: string;
};

export type EssayItem = {
  stem: string;
  answer: string;
  points: string;
  steps: Array<{ text: string; points: string }>;
  figureHtml?: string;
  leadHtml?: string;
};

export type StructuredExamDraft = {
  slug: string;
  title: string;
  subject: string;
  grade: number;
  author: string;
  copies: number;
  durationMinutes: number;
  examStandard: string;
  departmentLine?: string;
  schoolLine: string;
  examHeading: string;
  subjectGradeLine: string;
  code?: string;
  mcTitle?: string;
  mcNote?: string;
  mcPointsEach?: string;
  mc?: McItem[];
  tfTitle?: string;
  tfNote?: string;
  tfPointsEach?: string;
  tf?: TfItem[];
  shortTitle?: string;
  shortNote?: string;
  shortPointsEach?: string;
  short?: ShortItem[];
  essayTitle?: string;
  essayNote?: string;
  essay?: EssayItem[];
  /** Numbering mode: 'restart' resets Câu 1 per section (MOET 2025), 'continuous' counts 1..N across sections (English / CV 7991). */
  numbering?: 'restart' | 'continuous';
};

function stripTags(html: string): string {
  return html
    .replace(/<svg[\s\S]*?<\/svg>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\$([^$]+)\$/g, '$1')
    .replace(/\\dfrac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, '($1)/($2)')
    .replace(/\\sqrt\{([^}]+)\}/g, '√($1)')
    .replace(/\\[a-zA-Z]+/g, '')
    .replace(/[{}]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export function buildCommunityExam(draft: StructuredExamDraft): RawCommunityExam {
  const numbering = draft.numbering ?? 'restart';
  const mc = draft.mc ?? [];
  const tf = draft.tf ?? [];
  const short = draft.short ?? [];
  const essay = draft.essay ?? [];
  const totalQuestions = mc.length + tf.length + short.length + essay.length;

  const parts: string[] = [];
  const keyParts: string[] = [];
  const answerKeyQuestions: AnswerKeyQuestion[] = [];
  const preview: string[] = [
    draft.schoolLine.toUpperCase(),
    draft.examHeading.toUpperCase(),
    `${draft.subjectGradeLine} · Thời gian: ${draft.durationMinutes} phút`,
    `${draft.examStandard} · Tổng số: ${totalQuestions} câu`,
  ];

  const dept = draft.departmentLine ?? 'BỘ ĐỀ ÔN TẬP THAM KHẢO';
  const code = draft.code ?? '101';

  parts.push(
    `<div class="doc-header"><div class="doc-header-col"><p><b>${escapeHtml(dept)}</b></p><p><b>${escapeHtml(draft.schoolLine)}</b></p><p><i>ĐỀ THAM KHẢO</i></p></div><div class="doc-header-col"><p><b>${escapeHtml(draft.examHeading)}</b></p><p>${escapeHtml(draft.subjectGradeLine)}</p><p><i>Thời gian làm bài: ${draft.durationMinutes} phút, không kể thời gian phát đề</i></p></div></div>`,
  );
  parts.push(
    `<p><b>Họ và tên thí sinh:</b> .................................................... <b>Số báo danh:</b> .................. &nbsp;&nbsp; <b>Mã đề: ${escapeHtml(code)}</b></p>`,
  );

  keyParts.push(`<h1>ĐÁP ÁN &amp; HƯỚNG DẪN CHẤM — ${escapeHtml(draft.title)}</h1>`);
  keyParts.push(`<p><i>${escapeHtml(draft.examStandard)} · Tổng điểm: 10,0 điểm · Thời gian: ${draft.durationMinutes} phút</i></p>`);

  let sectionNo = 0;
  let globalNo = 0;

  if (mc.length > 0) {
    sectionNo += 1;
    const pts = draft.mcPointsEach ?? '0,25';
    const title = draft.mcTitle ?? `PHẦN ${sectionNo === 1 ? 'I' : 'II'}. Câu trắc nghiệm nhiều phương án lựa chọn`;
    parts.push(`<h3><b>${escapeHtml(title)}</b></h3>`);
    if (draft.mcNote) parts.push(`<p><i>${escapeHtml(draft.mcNote)}</i></p>`);
    preview.push(title);

    const keyCells: string[] = [];
    mc.forEach((item, idx) => {
      globalNo += 1;
      const qNum = numbering === 'continuous' ? globalNo : idx + 1;
      if (item.leadHtml) parts.push(item.leadHtml);
      parts.push(`<p><b>Câu ${qNum}.</b> ${item.stem}</p>`);
      if (item.figureHtml) parts.push(item.figureHtml);
      parts.push(
        `<div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> ${item.options[0]}</p></div><div class="doc-grid-cell"><p><b>B.</b> ${item.options[1]}</p></div><div class="doc-grid-cell"><p><b>C.</b> ${item.options[2]}</p></div><div class="doc-grid-cell"><p><b>D.</b> ${item.options[3]}</p></div></div>`,
      );
      if (idx < 3) {
        preview.push(`Câu ${qNum}. ${stripTags(item.stem).slice(0, 92)}`);
        if (idx === 0) {
          preview.push(
            `A. ${stripTags(item.options[0])}   B. ${stripTags(item.options[1])}   C. ${stripTags(item.options[2])}   D. ${stripTags(item.options[3])}`,
          );
        }
      }
      keyCells.push(`<b>${qNum}.${item.answer}</b>`);
      answerKeyQuestions.push({
        label: `Câu ${qNum}`,
        type: 'mc',
        answer: item.answer,
        points: item.points ?? pts,
        sectionNo,
        displayNo: qNum,
      });
    });

    keyParts.push(`<h3>${escapeHtml(title)}</h3>`);
    keyParts.push(`<p>${keyCells.join(' &nbsp;·&nbsp; ')}</p>`);
  }

  if (tf.length > 0) {
    sectionNo += 1;
    const roman = ['I', 'II', 'III', 'IV'][sectionNo - 1] ?? String(sectionNo);
    const pts = draft.tfPointsEach ?? '1,0';
    const title = draft.tfTitle ?? `PHẦN ${roman}. Câu trắc nghiệm đúng sai`;
    parts.push(`<h3><b>${escapeHtml(title)}</b></h3>`);
    parts.push(
      `<p><i>${escapeHtml(
        draft.tfNote ??
          'Thí sinh trả lời từ câu 1 đến câu ' +
            tf.length +
            '. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.',
      )}</i></p>`,
    );
    preview.push(title);

    keyParts.push(`<h3>${escapeHtml(title)}</h3>`);
    const tfKeyLines: string[] = [];

    tf.forEach((item, idx) => {
      globalNo += 1;
      const qNum = numbering === 'continuous' ? globalNo : idx + 1;
      parts.push(`<p><b>Câu ${qNum}.</b> ${item.stem}</p>`);
      if (item.figureHtml) parts.push(item.figureHtml);
      parts.push(
        `<div class="doc-tf-list"><p>a) ${item.statements[0]}</p><p>b) ${item.statements[1]}</p><p>c) ${item.statements[2]}</p><p>d) ${item.statements[3]}</p></div>`,
      );
      if (idx === 0) {
        preview.push(`Câu ${qNum}. ${stripTags(item.stem).slice(0, 90)}`);
        preview.push(`a) ${stripTags(item.statements[0]).slice(0, 88)}`);
      }
      const normAns = item.answer.toUpperCase();
      const letters = ['a', 'b', 'c', 'd'];
      const expanded = letters
        .map((ch, i) => `${ch}) ${normAns[i] === 'Đ' || normAns[i] === 'D' ? 'Đúng' : 'Sai'}`)
        .join(', ');
      tfKeyLines.push(
        `<p><b>Câu ${qNum}:</b> ${expanded} (<b>${normAns}</b>)${item.explanation ? ` — <i>${item.explanation}</i>` : ''}</p>`,
      );
      answerKeyQuestions.push({
        label: `Câu ${qNum}`,
        type: 'tf',
        answer: normAns,
        points: item.points ?? pts,
        sectionNo,
        displayNo: qNum,
        scoringRule: 'moet-2025',
      });
    });

    keyParts.push(tfKeyLines.join('\n'));
  }

  if (short.length > 0) {
    sectionNo += 1;
    const roman = ['I', 'II', 'III', 'IV'][sectionNo - 1] ?? String(sectionNo);
    const pts = draft.shortPointsEach ?? '0,5';
    const title = draft.shortTitle ?? `PHẦN ${roman}. Câu trắc nghiệm trả lời ngắn`;
    parts.push(`<h3><b>${escapeHtml(title)}</b></h3>`);
    if (draft.shortNote) parts.push(`<p><i>${escapeHtml(draft.shortNote)}</i></p>`);
    preview.push(title);

    keyParts.push(`<h3>${escapeHtml(title)}</h3>`);
    const shortKeyLines: string[] = [];

    short.forEach((item, idx) => {
      globalNo += 1;
      const qNum = numbering === 'continuous' ? globalNo : idx + 1;
      parts.push(`<p><b>Câu ${qNum}.</b> ${item.stem}</p>`);
      if (item.figureHtml) parts.push(item.figureHtml);
      if (idx < 2) {
        preview.push(`Câu ${qNum}. ${stripTags(item.stem).slice(0, 90)}`);
      }
      shortKeyLines.push(
        `<p><b>Câu ${qNum}:</b> <b>${escapeHtml(item.answer)}</b>${item.explanation ? ` (${item.explanation})` : ''}</p>`,
      );
      answerKeyQuestions.push({
        label: `Câu ${qNum}`,
        type: 'short',
        answer: item.answer,
        points: item.points ?? pts,
        sectionNo,
        displayNo: qNum,
      });
    });

    keyParts.push(shortKeyLines.join('\n'));
  }

  if (essay.length > 0) {
    sectionNo += 1;
    const roman = ['I', 'II', 'III', 'IV'][sectionNo - 1] ?? String(sectionNo);
    const title = draft.essayTitle ?? `PHẦN ${roman}. Tự luận`;
    parts.push(`<h3><b>${escapeHtml(title)}</b></h3>`);
    if (draft.essayNote) parts.push(`<p><i>${escapeHtml(draft.essayNote)}</i></p>`);
    preview.push(title);

    keyParts.push(`<h3>${escapeHtml(title)}</h3>`);
    const essayKeyLines: string[] = [];

    essay.forEach((item, idx) => {
      globalNo += 1;
      const qNum = numbering === 'continuous' ? globalNo : idx + 1;
      if (item.leadHtml) parts.push(item.leadHtml);
      parts.push(`<p><b>Câu ${qNum} (${escapeHtml(item.points)} điểm).</b> ${item.stem}</p>`);
      if (item.figureHtml) parts.push(item.figureHtml);
      if (idx < 2) {
        preview.push(`Câu ${qNum} (${item.points}đ). ${stripTags(item.stem).slice(0, 86)}`);
      }
      const stepLines = item.steps.map((s) => `${s.text} (${s.points}đ)`).join('; ');
      essayKeyLines.push(`<p><b>Câu ${qNum} (${escapeHtml(item.points)} điểm):</b> ${stepLines}.</p>`);
      answerKeyQuestions.push({
        label: `Câu ${qNum}`,
        type: 'essay',
        answer: item.answer,
        points: item.points,
        sectionNo,
        displayNo: qNum,
        steps: item.steps,
      });
    });

    keyParts.push(essayKeyLines.join('\n'));
  }

  parts.push('<p style="text-align:center"><b>————— HẾT —————</b></p>');
  parts.push('<p style="text-align:center"><i>Thí sinh không được sử dụng tài liệu. Cán bộ coi thi không giải thích gì thêm.</i></p>');

  return {
    slug: draft.slug,
    title: draft.title,
    subject: draft.subject,
    grade: draft.grade,
    author: draft.author,
    copies: draft.copies,
    questionCount: totalQuestions,
    durationMinutes: draft.durationMinutes,
    examStandard: draft.examStandard,
    preview,
    content: parts.join('\n'),
    answerKeyContent: keyParts.join('\n'),
    answerKeyQuestions,
  };
}
