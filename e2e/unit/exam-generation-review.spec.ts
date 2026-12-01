import { createServer } from 'node:http';
import { expect, test } from '@playwright/test';
import { compileExamMarkdownToDraft } from '../../lib/exam-markdown';
import { reviewGeneratedExam } from '../../lib/server/exam-generation-review';
import { createExamScoreReview } from '../../lib/server/exam-scoring';

test('matrix scores are repaired as one balanced batch while preserving questions and figures', async () => {
  const draft = compileExamMarkdownToDraft([
    '### PHẦN I. TRẮC NGHIỆM (2 điểm)',
    '**Câu 1.** Chọn đáp án đúng.',
    'A. 1', 'B. 2', 'C. 3', 'D. 4', '',
    '### PHẦN II. TỰ LUẬN (8 điểm)',
    '**Câu 2 (2,5 điểm).** Chứng minh $AB < AC$.', '',
    '<figure><img src="/api/curated-bank/assets/example.svg"></figure>', '',
    '**Câu 3 (1,5 điểm).** Tính $x^2$.', '',
    '**Câu 4 (4 điểm).** Giải thích kết quả.',
  ].join('\n'));
  const scoring = {
    fullExam: true,
    requested: true,
    sources: [[
      'Tổng điểm: 10', 'Phần I. Trắc nghiệm (2 điểm)', 'Mỗi câu 2 điểm',
      'Phần II. Tự luận (8 điểm)', '| Câu | Điểm |', '| --- | --- |', '| 1 | 1,5 |', '| 2 | 2,5 |', '| 3 | 4 |',
    ].join('\n')],
  };
  const scoreReview = createExamScoreReview(draft, scoring);
  const edits = scoreReview.supportedEdits(draft);
  const m = edits.find(edit => edit.key === draft.questions[1].bodyKeys[0])!;
  expect(m.points).toBe(1.5);
  expect(() => scoreReview.apply(draft, [m])).toThrow(/Điểm chưa cân/);
  expect(() => scoreReview.apply(draft, [{ ...m, points: 3 }])).toThrow(/bản đặc tả/);
  const reviewed = await reviewGeneratedExam({
    draft, scoring, request: 'Soạn theo ma trận', reasoning: 'fast', offline: true,
    signal: new AbortController().signal, onProgress() {},
  });
  expect(reviewed.issues).toEqual([]);
  expect(reviewed.draft.questions).toEqual(draft.questions);
  const after = new Map(reviewed.draft.blocks.map(block => [block.key, block.html]));
  expect(after.get(m.key)).toContain('<b>Câu 2 (1,5 điểm).</b> Chứng minh $AB &lt; AC$.');
  expect(after.get(draft.questions[2].bodyKeys[0])).toContain('<b>Câu 3 (2,5 điểm).</b> Tính $x^2$.');
  for (const block of draft.blocks.filter(block => !edits.some(edit => edit.key === block.key))) {
    expect(after.get(block.key)).toBe(block.html);
  }
});

test('missing and conflicting matrix allocations stay visible by section and question', () => {
  const draft = compileExamMarkdownToDraft([
    '### PHẦN I. TRẮC NGHIỆM (2 điểm)',
    '**Câu 1 (2 điểm).** Chọn số đúng.', 'A. 2', 'B. 3', 'C. 5', 'D. 8', '',
    '### PHẦN II. TỰ LUẬN (8 điểm)',
    '**Câu 1 (2 điểm).** Giải phương trình.', '',
    '**Câu 2 (4 điểm).** Chứng minh định lý.',
  ].join('\n'));
  const scoring = createExamScoreReview(draft, {
    fullExam: true, requested: true,
    sources: ['Tổng điểm: 10\nPhần I. Trắc nghiệm\nCâu 1: 2 điểm\nPhần II. Tự luận\nCâu 1: 3 điểm\nCâu 1: 3,5 điểm'],
  });
  const findings = scoring.inspect(draft).issues;
  expect(findings).toEqual(expect.arrayContaining([
    expect.stringMatching(/PHẦN II.*cộng điểm các câu được 6 điểm/),
    expect.stringMatching(/PHẦN II.*Câu 1 có nhiều mức điểm/),
    expect.stringMatching(/PHẦN II.*Câu 2 chưa xác định được điểm/),
  ]));
  expect(scoring.supportedEdits(draft)).toEqual([]);
});

test('custom scales apply to whole exams and appended questions retain their own scale', () => {
  const draft = compileExamMarkdownToDraft('**Câu 1 (2 điểm).** Tính tổng.');
  const full = createExamScoreReview(draft, { fullExam: true, requested: false, request: 'Soạn một câu, thang điểm 2.', sources: [] });
  expect(full.inspect(draft).issues).toEqual([]);
  expect(createExamScoreReview(draft, { fullExam: true, requested: false, sources: [] }).inspect(draft).issues)
    .toEqual([expect.stringContaining('thang điểm yêu cầu 10 điểm')]);
  expect(createExamScoreReview(draft, { fullExam: false, requested: false, sources: [] }).inspect(draft).issues).toEqual([]);
});

test('a section-wide rate can be repaired without adding redundant points to every question', () => {
  const draft = compileExamMarkdownToDraft([
    '### PHẦN I. TRẮC NGHIỆM (10 điểm)',
    'Mỗi câu đúng được 4 điểm.', '',
    '**Câu 1.** Chọn số đúng.', 'A. 2', 'B. 3', 'C. 5', 'D. 8', '',
    '**Câu 2.** Chọn số sai.', 'A. 2', 'B. 3', 'C. 5', 'D. 8',
  ].join('\n'));
  const scoreReview = createExamScoreReview(draft, {
    fullExam: true, requested: true,
    sources: ['Phần I. Trắc nghiệm (10 điểm)\nMỗi câu đúng được 5 điểm.'],
  });
  const edits = scoreReview.supportedEdits(draft);
  expect(edits).toHaveLength(1);
  const repaired = scoreReview.apply(draft, edits);
  expect(scoreReview.inspect(repaired).issues).toEqual([]);
  expect(repaired.blocks.find(block => block.key === edits[0].key)?.html).toContain('Mỗi câu đúng được 5 điểm.');
  const corrupt = createExamScoreReview(draft, {
    fullExam: true, requested: true,
    sources: ['Phần I. Trắc nghiệm (10 điểm)\nCâu Điểm\nCâu 1 5\nCâu 2 3'],
  });
  expect(corrupt.inspect(draft).issues).toContainEqual(expect.stringContaining('có tổng điểm câu khác điểm của phần'));
  expect(() => corrupt.apply(draft, corrupt.supportedEdits(draft))).toThrow(/chưa thống nhất/);
});

test('the reviewer observes rejected and accepted edits before deciding to stop', async () => {
  const draft = compileExamMarkdownToDraft(`### PHẦN I. TRẮC NGHIỆM
**Câu 1.** Tính $2+2$.
A. 3
B. 5
C. 6
D. 7

**Câu 2.** Tính $1+1$.
A. 0
B. 1
C. 2
D. 3`);
  const firstStem = draft.questions[0].bodyKeys[0];
  const firstOptions = draft.questions[0].bodyKeys[1];
  const replies = [
    { action: 'replace_exam_blocks', args: { edits: [{ key: firstStem, innerHtml: '<b>Câu 9.</b> Tính $2+2$.' }] } },
    { action: 'replace_exam_blocks', args: { edits: [{ key: firstOptions, innerHtml: ['A. 3', 'B. 4', 'C. 6', 'D. 7'].map((text) => `<div class="doc-grid-cell"><p>${text}</p></div>`).join('') }] } },
    { action: 'final', result: { issues: [] } },
  ];
  const modelMessages: Array<Array<{ role: string; content: string }>> = [];
  let stall = false;
  const server = createServer(async (req, res) => {
    let data = '';
    for await (const chunk of req) data += chunk;
    modelMessages.push(JSON.parse(data).messages);
    if (stall) return;
    const next = replies.shift();
    res.writeHead(next ? 200 : 500, { 'content-type': 'application/json' });
    res.end(JSON.stringify(next ? { choices: [{ message: { content: JSON.stringify(next) } }] } : { error: 'Unexpected extra decision' }));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing fixture server address');
  const env = {
    DATABASE_URL: '', AI_FORCE_OFFLINE: '0', AI_API_KEY: 'test-review-key',
    AI_BASE_URL: `http://127.0.0.1:${address.port}/v1`, AI_MODEL: 'test-review-model',
  };
  const originalEnv = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  try {
    const progress: string[] = [];
    const input = { draft, request: 'Soạn 2 câu trắc nghiệm, mỗi câu có đúng một đáp án.', offline: false, signal: AbortSignal.timeout(10000), onProgress: (message: string) => progress.push(message) };

    await expect(reviewGeneratedExam({ ...input, reasoning: 'fast' })).resolves.toEqual({ draft, issues: [] });
    expect(modelMessages).toHaveLength(0);

    const result = await reviewGeneratedExam({ ...input, reasoning: 'balanced' });
    expect(modelMessages).toHaveLength(3);
    expect(modelMessages[1].map(({ content }) => content).join('\n')).toContain('phải giữ số câu ban đầu');
    expect(modelMessages[2].map(({ content }) => content).join('\n')).toContain('B. 4');
    expect(modelMessages[2].map(({ content }) => content).join('\n')).toContain('remainingIssues');
    expect(result.issues).toEqual([]);
    expect(result.draft.blocks.find(({ key }) => key === firstOptions)?.html).toContain('B. 4');
    expect(result.draft.blocks.filter(({ key }) => key !== firstOptions)).toEqual(draft.blocks.filter(({ key }) => key !== firstOptions));
    expect(progress).toContain('Đang kiểm tra lại bản sửa…');

    stall = true;
    const timedOut = await reviewGeneratedExam({ ...input, reasoning: 'balanced', timeoutMs: 75 });
    expect(timedOut.draft).toEqual(draft);
    expect(timedOut.issues).toEqual([expect.stringContaining('hết thời gian rà soát')]);
  } finally {
    for (const [key, value] of Object.entries(originalEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
