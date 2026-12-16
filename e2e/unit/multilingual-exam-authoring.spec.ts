import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import ts from 'typescript';
import { splitMath } from '../../lib/math';
import { splitEmbeddedAnswerKey, isExamEndMarker } from '../../lib/exam-answer-split';
import { buildReleaseVariants, describeReleaseSource } from '../../lib/exam-release/engine';
import { matrixError, totals } from '../../lib/exam-matrix';
import { MATRIX_PRESETS } from '../../lib/matrix-presets';
import { createExamScoreReview } from '../../lib/server/exam-scoring';
import { compileExamMarkdownToDraft } from '../../lib/exam-markdown';
import { parseAnswerKeyHtml } from '../../lib/grading/answer-key-html';
import { numberedAppendTarget, prepareNumberedAppend } from '../../lib/server/exam-question-intent';

function transpileCjs(relPath: string): string {
  const src = readFileSync(resolve(process.cwd(), relPath), 'utf8');
  return ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;
}

test('splitMath preserves currency prose and ranges while still parsing real math', () => {
  const currencyCases = [
    'Tickets cost $10 for kids and $25 for adults.',
    'Admission is $10 (adult) and $5 (child).',
    'Budget range: $10 - $20 per person.',
    'Price: $10–$20.',
    'Compare $15.50/kg or $20/kg today.',
    'Single ticket costs $15.',
    String.raw`Escaped \$15 and \$20.`,
  ];
  for (const sample of currencyCases) {
    const segs = splitMath(sample);
    expect(segs.some((s) => s.type === 'math'), sample).toBe(false);
  }

  const mathCases = [
    'Solve $2x + 1 = 5$.',
    'Compute $2 + 3$.',
    'Check $10 - 3 = 7$.',
    String.raw`Length is $10 \text{ m}$.`,
    'Value $10^2$.',
  ];
  for (const sample of mathCases) {
    const segs = splitMath(sample);
    expect(segs.some((s) => s.type === 'math'), sample).toBe(true);
  }
});

test('release engine handles PART/Question headers, continuous numbering, English option anchors, and THE END', () => {
  const html = [
    '<div class="doc-header"><div class="doc-header-col"><p>HIGH SCHOOL</p></div><div class="doc-header-col"><p>Exam code: 101</p></div></div>',
    '<h3>PART A. PHONETICS (1.0 point)</h3>',
    '<p class="doc-question"><b>Question 1 (0.5 points):</b> Choose the odd one out.</p>',
    '<div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> play<u>ed</u></p></div><div class="doc-grid-cell"><p><b>B.</b> watch<u>ed</u></p></div><div class="doc-grid-cell"><p><b>C.</b> clean<u>ed</u></p></div><div class="doc-grid-cell"><p><b>D.</b> stay<u>ed</u></p></div></div>',
    '<p class="doc-question"><b>Question 2 (0.5 pts).</b> Which is correct?</p>',
    '<div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> Alpha</p></div><div class="doc-grid-cell"><p><b>B.</b> Beta</p></div><div class="doc-grid-cell"><p><b>C.</b> Gamma</p></div><div class="doc-grid-cell"><p><b>D.</b> All of the above</p></div></div>',
    '<h3>PART B. VOCABULARY (1.0 mark)</h3>',
    '<p class="doc-question"><b>Question 3.</b> Pick the synonym.</p>',
    '<div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> One</p></div><div class="doc-grid-cell"><p><b>B.</b> Two</p></div><div class="doc-grid-cell"><p><b>C.</b> Both A and B</p></div><div class="doc-grid-cell"><p><b>D.</b> Neither</p></div></div>',
    '<p class="doc-question"><b>Question 4.</b> Arrange the dialogue.</p>',
    '<div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> a - c - b</p></div><div class="doc-grid-cell"><p><b>B.</b> b - a - c</p></div><div class="doc-grid-cell"><p><b>C.</b> c - b - a</p></div><div class="doc-grid-cell"><p><b>D.</b> c - a - b</p></div></div>',
    '<p style="text-align:center"><b>—————— THE END ——————</b></p>',
  ].join('');

  const described = describeReleaseSource(html);
  expect(described.questions).toHaveLength(4);
  expect(described.sections.map((s) => s.count)).toEqual([2, 2]);

  const built = buildReleaseVariants({
    sourceExamId: 'en-1',
    title: 'English Test',
    content: html,
    codes: ['101', '102', '103', '104'],
    seed: 'en-seed-42',
    shuffleQuestions: true,
    shuffleOptions: true,
    reviewed: true,
    answerKey: [
      { label: 'Question 1', type: 'mc', answer: 'B', points: '0.5' },
      { label: 'Question 2', type: 'mc', answer: 'D', points: '0.5' },
      { label: 'Question 3', type: 'mc', answer: 'C', points: '0.5' },
      { label: 'Question 4', type: 'mc', answer: 'A', points: '0.5' },
    ],
  });

  expect(built.variants).toHaveLength(4);
  expect(built.variants[1].examHtml).toContain('Exam code: 102');
  expect(built.variants[1].examHtml).toContain('THE END');

  // Question 2 ("All of the above") keeps D pinned last; Question 3 ("Both A and B") locks options.
  for (const v of built.variants) {
    const q2Map = v.mapping.find((m) => m.sourceNo === 2);
    expect(q2Map?.optionOrder?.[3]).toBe('D');
    const q3Map = v.mapping.find((m) => m.sourceNo === 3);
    expect(q3Map?.optionOrder).toBeUndefined();
  }
  // Question 4 lowercase `a - c - b` must NOT be falsely locked.
  expect(built.variants.some((v) => v.mapping.find((m) => m.sourceNo === 4)?.optionOrder !== undefined)).toBe(true);
});

test('release engine blocks ungrouped English reading passage when shuffling questions', () => {
  const html = [
    '<h3>PART A. READING</h3>',
    '<p><i>Read the following passage and choose the correct answer.</i></p>',
    '<blockquote><p>LingoBridge is an (1) _____ tool.</p></blockquote>',
    '<p class="doc-question"><b>Question 1.</b> Blank (1):</p>',
    '<div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> a</p></div><div class="doc-grid-cell"><p><b>B.</b> b</p></div><div class="doc-grid-cell"><p><b>C.</b> c</p></div><div class="doc-grid-cell"><p><b>D.</b> d</p></div></div>',
    '<p class="doc-question"><b>Question 2.</b> Blank (2):</p>',
    '<div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> a</p></div><div class="doc-grid-cell"><p><b>B.</b> b</p></div><div class="doc-grid-cell"><p><b>C.</b> c</p></div><div class="doc-grid-cell"><p><b>D.</b> d</p></div></div>',
  ].join('');

  expect(() =>
    buildReleaseVariants(
      {
        sourceExamId: 'en-passage',
        title: 'Reading',
        content: html,
        codes: ['101', '102'],
        seed: 'p1',
        shuffleQuestions: true,
        shuffleOptions: false,
        reviewed: true,
        answerKey: [],
      },
      true,
    ),
  ).toThrow(/ngữ liệu/i);
});

test('splitEmbeddedAnswerKey separates English THE END and ANSWER KEY', () => {
  expect(isExamEndMarker('—————— THE END ——————')).toBe(true);
  expect(isExamEndMarker('--- END ---')).toBe(true);
  const res = splitEmbeddedAnswerKey(
    '<p><b>Question 1.</b> Hello</p><p>--- THE END ---</p><h3>ANSWER KEY</h3><p>1. A</p>',
  );
  expect(res.hasEmbeddedKey).toBe(true);
  expect(res.cleanExamHtml).not.toContain('ANSWER KEY');
  expect(res.extractedKeyHtml).toContain('ANSWER KEY');
});

test('DOM auditExamHealth, renumberExamQuestions, and nextQuestionNumberAfter handle continuous English and reset Vietnamese exams', async ({
  page,
}) => {
  const mathJs = transpileCjs('lib/math.ts');
  const unitJs = transpileCjs('lib/question-unit.ts');
  const reviewJs = transpileCjs('lib/exam-review.ts');
  const modelJs = transpileCjs('lib/editor-model.ts');

  const out = await page.evaluate(
    ({ mathJs, unitJs, reviewJs, modelJs }) => {
      const cache: Record<string, { exports: Record<string, unknown> }> = {};
      const sources: Record<string, string> = {
        './math': mathJs,
        './question-unit': unitJs,
        './exam-review': reviewJs,
        './editor-model': modelJs,
      };
      const req = (id: string): Record<string, unknown> => {
        if (id === 'katex' || id === 'parse5') return {};
        if (id === '@/lib/layout' || id === './layout') return { automaticChoices: () => false };
        if (id === '@/lib/generated-image') return { resolveGeneratedImageSrc: (s: string) => s };
        if (cache[id]) return cache[id].exports;
        const code = sources[id];
        if (!code) throw new Error(`Missing stub for ${id}`);
        const mod: { exports: Record<string, unknown> } = { exports: {} };
        cache[id] = mod;
        new Function('require', 'module', 'exports', code)(req, mod, mod.exports);
        return mod.exports;
      };
      const unit = req('./question-unit') as {
        renumberExamQuestions: (el: HTMLElement) => number;
        nextQuestionNumberAfter: (el: HTMLElement) => number;
      };
      const review = req('./exam-review') as {
        auditExamHealth: (args: { html: string; hasAnswerKey: boolean; keyNeedsReview: boolean }) => {
          questionCount: number;
          totalExplicitPoints: number | null;
          issues: Array<{ category: string; title: string }>;
        };
      };
      const model = req('./editor-model') as {
        classifyBlock: (html: string) => string;
        buildOutline: (html: string) => Array<{ kind: string; badge?: string; points?: string }>;
      };

      const continuousHtml = [
        '<h3>PART A. GRAMMAR (1.0 point)</h3>',
        '<p class="doc-question"><b>Question 1 (0.5 points):</b> She ... to school every day.</p>',
        '<p class="doc-question"><b>Question 2 (0.5 pts):</b> The ticket costs $15.</p>',
        '<h3>PART B. READING (1.0 mark)</h3>',
        '<p class="doc-question"><b>Question 3 (0.5 points):</b> Price is $10 (adult) and $5 (child).</p>',
        '<p class="doc-question"><b>Question 4 (0.5 marks):</b> Escaped \\$x is literal.</p>',
      ].join('');
      const continuousReport = review.auditExamHealth({
        html: continuousHtml,
        hasAnswerKey: true,
        keyNeedsReview: false,
      });

      const contEl = document.createElement('div');
      contEl.innerHTML = continuousHtml;
      const contChanged = unit.renumberExamQuestions(contEl);
      const contNext = unit.nextQuestionNumberAfter(contEl);
      const contLabels = Array.from(contEl.querySelectorAll('.doc-question')).map((e) =>
        (e.textContent ?? '').slice(0, 10),
      );

      const gapEl = document.createElement('div');
      gapEl.innerHTML = continuousHtml.replace('Question 4', 'Question 6');
      const gapReport = review.auditExamHealth({
        html: gapEl.innerHTML,
        hasAnswerKey: true,
        keyNeedsReview: false,
      });
      unit.renumberExamQuestions(gapEl);
      const gapLabels = Array.from(gapEl.querySelectorAll('.doc-question')).map((e) =>
        (e.textContent ?? '').slice(0, 10),
      );

      const resetHtml = [
        '<h3>PHẦN I. TRẮC NGHIỆM</h3>',
        '<p class="doc-question"><b>Câu 1.</b> Nội dung 1</p>',
        '<p class="doc-question"><b>Câu 2.</b> Nội dung 2</p>',
        '<h3>PHẦN II. TỰ LUẬN</h3>',
        '<p class="doc-question"><b>Câu 1.</b> Giải phương trình</p>',
        '<p class="doc-question"><b>Câu 2.</b> Chứng minh</p>',
      ].join('');
      const resetReport = review.auditExamHealth({
        html: resetHtml,
        hasAnswerKey: true,
        keyNeedsReview: false,
      });
      const resetEl = document.createElement('div');
      resetEl.innerHTML = resetHtml;
      const resetChanged = unit.renumberExamQuestions(resetEl);
      const resetNext = unit.nextQuestionNumberAfter(resetEl);

      const badReport = review.auditExamHealth({
        html: [
          '<p class="doc-question"><b>Câu 1.</b> Tính $2x + 1</p>',
          '<p class="doc-question"><b>Câu 2.</b> Nội dung câu hỏi…</p>',
        ].join(''),
        hasAnswerKey: true,
        keyNeedsReview: false,
      });

      const classified = model.classifyBlock('<p>Question 5. Pick one</p>');
      const outline = model.buildOutline(continuousHtml);

      return {
        continuousReport,
        contChanged,
        contNext,
        contLabels,
        gapIssues: gapReport.issues,
        gapLabels,
        resetReport,
        resetChanged,
        resetNext,
        badReport,
        classified,
        outline,
      };
    },
    { mathJs, unitJs, reviewJs, modelJs },
  );

  expect(out.continuousReport.questionCount).toBe(4);
  expect(out.continuousReport.totalExplicitPoints).toBe(2);
  expect(out.continuousReport.issues).toEqual([]);
  expect(out.contChanged).toBe(0);
  expect(out.contNext).toBe(5);
  expect(out.contLabels).toEqual(['Question 1', 'Question 2', 'Question 3', 'Question 4']);

  expect(out.gapIssues.some((i) => i.category === 'numbering')).toBe(true);
  expect(out.gapLabels).toEqual(['Question 1', 'Question 2', 'Question 3', 'Question 4']);

  expect(out.resetReport.questionCount).toBe(4);
  expect(out.resetReport.issues).toEqual([]);
  expect(out.resetChanged).toBe(0);
  expect(out.resetNext).toBe(3);

  expect(out.badReport.issues.map((i) => i.category)).toEqual(expect.arrayContaining(['latex', 'options']));
  expect(out.classified).toBe('question');
  expect(out.outline.find((i) => i.kind === 'section')?.badge).toBe('PART A');
  expect(out.outline.find((i) => i.kind === 'question')?.badge).toBe('Question 1');
});

test('new matrix presets (English THPT 2025, English THCS, Literature CV 3175) pass validation and sum to 10 points', () => {
  const ids = MATRIX_PRESETS.map((p) => p.id);
  expect(ids).toEqual(expect.arrayContaining(['thpt2025-en', 'cv7991-en', 'cv3175-lit']));
  for (const id of ['thpt2025-en', 'cv7991-en', 'cv3175-lit'] as const) {
    const preset = MATRIX_PRESETS.find((p) => p.id === id)!;
    const m = preset.build();
    expect(matrixError(m), id).toBe('');
    expect(totals(m).points, id).toBeCloseTo(10, 5);
  }
  const enThpt = MATRIX_PRESETS.find((p) => p.id === 'thpt2025-en')!.build('Toán', '9');
  expect(totals(enThpt).count).toBe(40);
  expect(enThpt.subject).toBe('Tiếng Anh');
  expect(enThpt.grade).toBe('12');

  const enThcs = MATRIX_PRESETS.find((p) => p.id === 'cv7991-en')!.build('Toán', '9');
  expect(enThcs.subject).toBe('Tiếng Anh');
  expect(enThcs.grade).toBe('8');

  const lit = MATRIX_PRESETS.find((p) => p.id === 'cv3175-lit')!.build('Toán', '9');
  expect(lit.subject).toBe('Ngữ văn');
  expect(lit.grade).toBe('12');
});

test('splitEmbeddedAnswerKey splits English ANSWER KEY even without a THE END separator', () => {
  const res = splitEmbeddedAnswerKey(
    '<h3>PART A. GRAMMAR</h3><p><b>Question 1.</b> Hello</p><h3>ANSWER KEY</h3><p>Question 1. A</p>',
  );
  expect(res.hasEmbeddedKey).toBe(true);
  expect(res.cleanExamHtml).not.toContain('ANSWER KEY');
  expect(res.extractedKeyHtml).toContain('Question 1. A');
});

test('parseAnswerKeyHtml accepts Question labels and English point units across tables and lines', () => {
  const html = [
    '<table><tr><th>Question</th><th>Answer</th><th>Points</th></tr><tr><td>Question 1</td><td>B</td><td>0.5 pts</td></tr></table>',
    '<table data-tf-grid><tr><td>Question 2</td><td>Đ</td><td>S</td><td>Đ</td><td>S</td><td>1 point</td></tr></table>',
    '<table data-rubric><tr><td>Question</td><td>Part</td><td>Criteria</td><td>Points</td></tr><tr><td>Question 3 (2 marks)</td><td>1</td><td>Clear thesis</td><td>2 marks</td></tr></table>',
    '<p>Question 4: D</p>',
  ].join('');
  const parsed = parseAnswerKeyHtml(html);
  expect(parsed.find((q) => q.label === 'Câu 1')?.answer).toBe('B');
  expect(parsed.find((q) => q.label === 'Câu 1')?.points).toBe('0,5');
  expect(parsed.find((q) => q.label === 'Câu 2')?.type).toBe('tf');
  expect(parsed.find((q) => q.label === 'Câu 3')?.type).toBe('essay');
  expect(parsed.find((q) => q.label === 'Câu 3')?.points).toBe('2');
  expect(parsed.find((q) => q.label === 'Câu 4')?.answer).toBe('D');
});

test('exam-question-intent targets and preserves Question labels when appending', () => {
  const existing = '<p><b>Question 1.</b> First</p><p><b>Question 2.</b> Second</p>';
  expect(numberedAppendTarget('thêm câu 3', existing)).toBe(3);
  expect(numberedAppendTarget('thêm question 3', existing)).toBe(3);
  const draft = compileExamMarkdownToDraft('**Question 3.** Third\nA. a\nB. b\nC. c\nD. d');
  const prepared = prepareNumberedAppend(draft, 3);
  expect(prepared.questions[0].label).toBe('Question 3');
  expect(prepared.blocks[0].html).toContain('Question 3');
});

test('exam-scoring recognizes Question, PART A, and English point units', () => {
  const draft = compileExamMarkdownToDraft(
    [
      '### PART A. GRAMMAR (1 point)',
      '**Question 1 (0.5 points).** She ___ to school.',
      'A. go',
      'B. goes',
      'C. going',
      'D. gone',
      '**Question 2 (0.5 pts).** He ___ here.',
      'A. is',
      'B. are',
      'C. am',
      'D. be',
    ].join('\n'),
  );
  const review = createExamScoreReview(draft, {
    sources: ['Question 1: 0.5 points\nQuestion 2: 0.5 points\nTotal points: 1'],
    fullExam: false,
    requested: true,
  });
  const inspected = review.inspect(draft);
  expect(inspected.slots.some((s) => s.points === 5000)).toBe(true);
});
