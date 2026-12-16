import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { unzipSync, strFromU8 } from 'fflate';
import { formatAssistantMessageHtml } from '../../lib/chat-markdown';
import { validateAuthRequest } from '../../lib/server/auth-input';
import {
  buildMultiSheetXlsxBlob,
  classifyScoreRank,
  parseRosterRows,
} from '../../lib/roster';
import { scoreStatistics, toCsv } from '../../lib/grading/scores';
import { A4_HEIGHT, buildSheetTemplate } from '../../lib/grading/sheet-template';
import type { Rubric } from '../../lib/grading/rubric';
import {
  buildReleaseVariants,
  describeReleaseSource,
} from '../../lib/exam-release/engine';
import { parseAnswerKeyHtml } from '../../lib/grading/answer-key-html';
import { splitEmbeddedAnswerKey } from '../../lib/exam-answer-split';
import { exportDocxBuffer, preprocessLatexForDocx } from '../../lib/docx-export';
import { splitHorizontalChoicesHtml } from '../../lib/docx-import';
import { renderAnswerKeyHtml } from '../../lib/grading/answer-key-render';

function transpileCjs(filePath: string): string {
  return ts.transpileModule(readFileSync(filePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

test.describe('goal upgrade regressions (security, grading, authoring)', () => {
  test('chat-markdown escapes double and single quotes against attribute/XSS injection', () => {
    const out = formatAssistantMessageHtml(
      'Thử `" onclick="alert(1)` và text "quoted" \'single\' <img src=x onerror=alert(1)>',
    );
    expect(out).not.toContain('<img');
    expect(out).not.toContain('onclick="alert(1)"');
    expect(out).toContain('&quot;quoted&quot;');
    expect(out).toContain('&#39;single&#39;');
  });

  test('validateAuthRequest allows bodyless DELETE with valid same-origin header', () => {
    const req = new Request('https://aisupport.vn/api/classes/123', {
      method: 'DELETE',
      headers: {
        origin: 'https://aisupport.vn',
        host: 'aisupport.vn',
      },
    });
    expect(() => validateAuthRequest(req)).not.toThrow();

    const crossOrigin = new Request('https://aisupport.vn/api/classes/123', {
      method: 'DELETE',
      headers: {
        origin: 'https://evil.example',
        host: 'aisupport.vn',
      },
    });
    expect(() => validateAuthRequest(crossOrigin)).toThrow();
  });

  test('classifyScoreRank uses exact integer hundredths on non-10 scales', () => {
    expect(classifyScoreRank(2.4, 3)).toBe('Giỏi');
    expect(classifyScoreRank(1.95, 3)).toBe('Khá');
    expect(classifyScoreRank(1.5, 3)).toBe('Đạt');
    expect(classifyScoreRank(1.49, 3)).toBe('Chưa đạt');
    expect(classifyScoreRank(8.0, 10)).toBe('Giỏi');
  });

  test('toCsv neutralizes spreadsheet formula injection prefixes', () => {
    const csv = toCsv([
      { code: '=1+1', name: '+cmd|calc', mc: 5, essay: null, total: 5, status: 'confirmed', note: '-SUM(A1)' },
      { code: '002', name: '@SUM(1,2)', mc: 9, essay: null, total: 9, status: 'confirmed', note: 'OK' },
    ]);
    expect(csv).toContain("'=1+1");
    expect(csv).toContain("'+cmd|calc");
    expect(csv).toContain("'-SUM(A1)");
    expect(csv).toContain("'@SUM(1,2)");
  });

  test('buildMultiSheetXlsxBlob emits numeric cells and sanitized unique sheet names', async () => {
    const blob = buildMultiSheetXlsxBlob([
      { name: 'Bang/Diem:2026*[?]', rows: [['Họ tên', 'Điểm'], ['An', 9.25], ['Bình', '=1+1']] },
      { name: 'Bang/Diem:2026*[?]', rows: [['OK', 10]] },
    ]);
    const buf = new Uint8Array(await blob.arrayBuffer());
    const files = unzipSync(buf);
    const workbook = strFromU8(files['xl/workbook.xml']);
    expect(workbook).toContain('sheetId="1"');
    expect(workbook).toContain('sheetId="2"');
    expect(workbook).not.toMatch(/name="[^"]*[:\\/?*\[\]]/);
    const sheet1 = strFromU8(files['xl/worksheets/sheet1.xml']);
    expect(sheet1).toMatch(/t="n"[^>]*><v>9\.25<\/v>/);
  });

  test('parseRosterRows reads STT/SBD/Họ tên header columns cleanly', () => {
    const rows = [
      ['STT', 'SBD', 'Họ và tên', 'Ghi chú'],
      ['1', '1001', 'Nguyễn Văn An', ''],
      ['2', '1002', 'Trần Thị Bình', 'Tổ 1'],
    ];
    expect(parseRosterRows(rows)).toEqual([
      { code: '1001', name: 'Nguyễn Văn An' },
      { code: '1002', name: 'Trần Thị Bình' },
    ]);
  });

  test('scoreStatistics computes stdDev, passRate, ranks, discrimination D, and tfSubRates', () => {
    const rubric: Rubric = {
      version: 1,
      totalPoints: 10,
      questions: [
        { no: 1, type: 'mc', points: 5, answer: 'A' },
        {
          no: 2,
          type: 'tf',
          points: 5,
          statements: { a: true, b: false, c: true, d: false },
          scoringRule: 'moet-2025',
        },
      ],
    };
    const stats = scoreStatistics(rubric, [
      { total: 10, mcAnswers: [{ questionNo: 1, picked: 'A' }, { questionNo: 2, picked: 'ĐSĐS' }] },
      { total: 10, mcAnswers: [{ questionNo: 1, picked: 'A' }, { questionNo: 2, picked: 'ĐSĐS' }] },
      { total: 7, mcAnswers: [{ questionNo: 1, picked: 'A' }, { questionNo: 2, picked: 'ĐSĐĐ' }] },
      { total: 5, mcAnswers: [{ questionNo: 1, picked: 'A' }, { questionNo: 2, picked: 'SSSS' }] },
      { total: 2, mcAnswers: [{ questionNo: 1, picked: 'B' }, { questionNo: 2, picked: 'ĐDDD' }] },
      { total: 0, mcAnswers: [{ questionNo: 1, picked: 'C' }, { questionNo: 2, picked: 'SĐSĐ' }] },
    ]);
    expect(stats.count).toBe(6);
    expect(stats.stdDev).not.toBeNull();
    expect(stats.stdDev!).toBeGreaterThan(0);
    expect(stats.passRate).toBeCloseTo(66.7, 1);
    expect(stats.ranks).toEqual({ gioi: 2, kha: 1, dat: 1, chuaDat: 2 });
    const q1 = stats.perQuestion.find((q) => q.questionNo === 1);
    const q2 = stats.perQuestion.find((q) => q.questionNo === 2);
    expect(q1?.discrimination).not.toBeNull();
    expect(q1?.discrimination!).toBeGreaterThan(0.5);
    expect(q2?.tfSubRates).toHaveLength(4);
  });

  test('buildSheetTemplate moves essay to page 2 for 40 MC + 3 TL and keeps 28/4/6 inside A4 bounds', () => {
    const rubric40: Rubric = {
      version: 1,
      totalPoints: 10,
      questions: [
        ...Array.from({ length: 40 }, (_, i) => ({
          no: i + 1,
          type: 'mc' as const,
          points: 0.1,
          answer: 'A' as const,
        })),
        ...Array.from({ length: 3 }, (_, i) => ({
          no: 41 + i,
          type: 'essay' as const,
          points: 2,
          steps: [{ key: 'c1', text: 'Ý 1', points: 2 }],
        })),
      ],
    };
    const tpl40 = buildSheetTemplate(rubric40, { title: 'Test 40+3', sbdDigits: 6 });
    expect(tpl40.essayOnSecondPage).toBe(true);

    const rubric28: Rubric = {
      version: 1,
      totalPoints: 10,
      questions: [
        ...Array.from({ length: 28 }, (_, i) => ({
          no: i + 1,
          type: 'mc' as const,
          points: 0.2,
          answer: 'B' as const,
        })),
        ...Array.from({ length: 4 }, (_, i) => ({
          no: 29 + i,
          type: 'tf' as const,
          points: 0.5,
          statements: { a: true, b: false, c: true, d: false },
        })),
        ...Array.from({ length: 6 }, (_, i) => ({
          no: 33 + i,
          type: 'short' as const,
          points: 0.4,
          answer: '12',
        })),
      ],
    };
    const tpl28 = buildSheetTemplate(rubric28, { title: 'Test 28/4/6', sbdDigits: 6 });
    const allYs = [
      ...tpl28.bubbles.map((b) => b.cy + b.r),
      ...(tpl28.tfBubbles ?? []).map((b) => b.cy + b.r),
      ...(tpl28.shortCells ?? []).map((c) => c.cy + c.r),
    ];
    expect(Math.max(...allYs)).toBeLessThan(A4_HEIGHT);
  });

  test('release engine suggests passage groups, treats ordering a-b-c as non-TF, and auto-pins cloze groups', () => {
    const content = [
      '<h3>PART I. READING</h3>',
      '<p><i>Read the following passage and mark the letter A, B, C, or D for each of the numbered blanks from 1 to 2.</i></p>',
      '<div class="doc-context"><p>Solar power (1) ______ clean and (2) ______ renewable.</p></div>',
      '<p><b>Question 1.</b> Blank (1):</p>',
      '<div class="doc-grid"><div class="doc-grid-cell"><p>A. is</p></div><div class="doc-grid-cell"><p>B. are</p></div><div class="doc-grid-cell"><p>C. be</p></div><div class="doc-grid-cell"><p>D. were</p></div></div>',
      '<p><b>Question 2.</b> Blank (2):</p>',
      '<div class="doc-grid"><div class="doc-grid-cell"><p>A. very</p></div><div class="doc-grid-cell"><p>B. much</p></div><div class="doc-grid-cell"><p>C. many</p></div><div class="doc-grid-cell"><p>D. few</p></div></div>',
      '<p><b>Question 3.</b> Rearrange the sentences:</p>',
      '<p>a. First sentence.</p><p>b. Second sentence.</p><p>c. Third sentence.</p>',
      '<div class="doc-grid"><div class="doc-grid-cell"><p>A. a-b-c</p></div><div class="doc-grid-cell"><p>B. b-a-c</p></div><div class="doc-grid-cell"><p>C. c-b-a</p></div><div class="doc-grid-cell"><p>D. a-c-b</p></div></div>',
    ].join('\n');

    const desc = describeReleaseSource(content);
    expect(desc.questions).toHaveLength(3);
    expect(desc.questions[2].hasChoices).toBe(true);
    expect(desc.questions[2].hasStatements).toBe(false);
    expect(desc.suggestedGroups.length).toBeGreaterThanOrEqual(1);

    const built = buildReleaseVariants({
      sourceExamId: 'cloze-1',
      title: 'Cloze',
      content,
      answerKey: [
        { type: 'mc', label: 'Question 1', answer: 'A', points: '1' },
        { type: 'mc', label: 'Question 2', answer: 'A', points: '1' },
        { type: 'mc', label: 'Question 3', answer: 'A', points: '1' },
      ],
      reviewed: true,
      codes: ['101', '102', '103', '104'],
      seed: 'cloze-seed',
      shuffleQuestions: true,
      shuffleOptions: false,
      groups: [{ questionNos: [1, 2] }],
    });
    // Because the cloze passage contains numbered blanks (1) and (2), Q1 and Q2 stay in relative order.
    for (const v of built.variants) {
      const idx1 = v.examHtml.indexOf('Blank (1)');
      const idx2 = v.examHtml.indexOf('Blank (2)');
      expect(idx1).toBeGreaterThan(-1);
      expect(idx2).toBeGreaterThan(idx1);
    }
  });

  test('renderAnswerKeyHtml chunks 40 MC questions into 4x10 tables and round-trips via parseAnswerKeyHtml', async ({
    page,
  }) => {
    const questions = Array.from({ length: 40 }, (_, i) => ({
      type: 'mc' as const,
      label: `Câu ${i + 1}`,
      answer: (['A', 'B', 'C', 'D'] as const)[i % 4],
      points: '0,25',
    }));
    const fnSrc = renderAnswerKeyHtml.toString();
    const { html, tableCount } = await page.evaluate(
      ({ src, qs }) => {
        const fn = new Function(`return (${src})`)() as typeof renderAnswerKeyHtml;
        const rendered = fn(qs, document);
        const host = document.createElement('div');
        host.innerHTML = rendered;
        return { html: rendered, tableCount: host.querySelectorAll('table').length };
      },
      { src: fnSrc, qs: questions },
    );
    expect(tableCount).toBe(4);
    const parsed = parseAnswerKeyHtml(html);
    expect(parsed).toHaveLength(40);
    expect(parsed[0].answer).toBe('A');
    expect(parsed[39].answer).toBe('D');
  });

  test('splitEmbeddedAnswerKey strips trailing TAPESCRIPT and English post-end notes', () => {
    const html = [
      '<p><b>Question 1.</b> Hello?</p>',
      '<p>--- THE END ---</p>',
      '<p><i>(No materials allowed. Invigilator does not explain anything.)</i></p>',
      '<h3>TAPESCRIPT</h3>',
      '<p>Narrator: Good morning everyone.</p>',
    ].join('');
    const res = splitEmbeddedAnswerKey(html);
    expect(res.cleanExamHtml).toContain('Question 1.');
    expect(res.cleanExamHtml).not.toContain('TAPESCRIPT');
    expect(res.cleanExamHtml).not.toContain('Good morning');
  });

  test('docx-export handles spaced/below-only \\ce arrows, 240 twips, nested ol start, blockquote, and singular dotted line', async () => {
    const chem1 = preprocessLatexForDocx('\\ce{A + B ->[t^o, xt] C}');
    const chem2 = preprocessLatexForDocx('\\ce{H2O ->[][\\text{đp}] H2 + O2}');
    expect(chem1).toContain('\\xrightarrow{t^o, xt}');
    expect(chem2).toContain('\\xrightarrow[');

    const html = [
      '<p>Normal line</p>',
      '<blockquote><p>Trích dẫn ngữ liệu</p></blockquote>',
      '<ol start="3"><li>Mục ba<ol><li>Mục con</li></ol></li></ol>',
      '<div class="doc-dotted-line"></div>',
    ].join('');
    const buf = await exportDocxBuffer({ title: 'Test DOCX', html, settings: { lineHeight: '1.55' } });
    const files = unzipSync(new Uint8Array(buf));
    const docXml = strFromU8(files['word/document.xml']);
    expect(docXml).toContain('Trích dẫn ngữ liệu');
    expect(docXml).toContain('>3. </w:t>');
    expect(docXml).toContain('Mục ba');
    expect(docXml).toContain('>1. </w:t>');
    expect(docXml).not.toContain('>0. </w:t>');
    expect(docXml).toContain('Mục con');
    expect(docXml).toContain('w:val="dotted"');
    // 1.55 * 240 twips = 372
    expect(docXml).toContain('w:line="372"');
  });

  test('splitHorizontalChoicesHtml ignores currency amounts like $10 and $20', () => {
    const parts = splitHorizontalChoicesHtml(
      '<b>A.</b> $10 &nbsp;&nbsp; <b>B.</b> $20 &nbsp;&nbsp; <b>C.</b> $30 &nbsp;&nbsp; <b>D.</b> $40',
      ['A', 'B', 'C', 'D'],
    );
    expect(parts).not.toBeNull();
    expect(parts!).toHaveLength(4);
    expect(parts![0]).toContain('$10');
    expect(parts![3]).toContain('$40');
  });

  test('auditExamHealth flags near-10 total mismatch, data-needs-figure, duplicate stem, blank MC cells, and key count mismatch', async ({
    page,
  }) => {
    const mathJs = transpileCjs('lib/math.ts');
    const unitJs = transpileCjs('lib/question-unit.ts');
    const reviewJs = transpileCjs('lib/exam-review.ts');

    const report = await page.evaluate(
      ({ mathJs, unitJs, reviewJs }) => {
        const cache: Record<string, { exports: Record<string, unknown> }> = {};
        const sources: Record<string, string> = {
          './math': mathJs,
          './question-unit': unitJs,
          './exam-review': reviewJs,
        };
        const req = (id: string): Record<string, unknown> => {
          if (id === 'katex') return {};
          if (cache[id]) return cache[id].exports;
          const mod: { exports: Record<string, unknown> } = { exports: {} };
          cache[id] = mod;
          new Function('require', 'module', 'exports', sources[id])(req, mod, mod.exports);
          return mod.exports;
        };
        const { auditExamHealth } = req('./exam-review') as {
          auditExamHealth: typeof import('../../lib/exam-review').auditExamHealth;
        };
        const html = [
          '<p class="doc-question"><b>Câu 1 (3,0 điểm).</b> Giải phương trình bậc hai sau đây trên tập số thực?</p>',
          '<div class="doc-grid"><div class="doc-grid-cell"><p>A. </p></div><div class="doc-grid-cell"><p>B. </p></div><div class="doc-grid-cell"><p>C. </p></div><div class="doc-grid-cell"><p>D. </p></div></div>',
          '<p class="doc-question"><b>Câu 2 (3,0 điểm).</b> Giải phương trình bậc hai sau đây trên tập số thực?</p>',
          '<p class="doc-question" data-needs-figure="true"><b>Câu 3 (3,5 điểm).</b> Quan sát hình vẽ bên dưới và tính diện tích.</p>',
        ].join('');
        return auditExamHealth({ html, hasAnswerKey: true, keyNeedsReview: false, answerKeyCount: 2 });
      },
      { mathJs, unitJs, reviewJs },
    );

    const ids = report.issues.map((i) => i.id);
    const cats = report.issues.map((i) => i.category);
    expect(ids).toContain('points-total');
    expect(ids).toContain('key-count-mismatch');
    expect(cats).toContain('figure');
    expect(report.issues.some((i) => i.id.includes('dup-stem') || /trùng/i.test(i.title))).toBe(true);
    expect(report.issues.some((i) => /trống|blank|phương án/i.test(i.title))).toBe(true);
  });
});
