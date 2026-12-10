import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import type { SpecRow } from '../lib/exam-matrix';
import { readScorePlan } from '../lib/exam-score-plan';
import { auditMatrix } from '../lib/matrix-audit';
import { bestHeader, tableMapping, convertTable } from '../lib/matrix-import';
import { signInWithDocuments } from './document-fixture';

const row: SpecRow = {
  first: 1,
  last: 1,
  section: 1,
  topic: 'Hình học',
  outcome: 'Tính diện tích',
  form: 'Tự luận',
  level: 'Vận dụng',
  points: 2,
};
test('scope passages, reset at declared end and keep repeated labels independent', () => {
  const html =
    '<h2>Part I</h2><p>Passage A: Apples.</p><p>Question 1. Why?</p><h3>Passage B</h3><p>For questions 2 through 3.</p><p>Boats.</p><p>Question 2. How?</p><p>Question 3. When?</p><p>Question 4. Independent.</p>';
  const q = readScorePlan(html, true).questions;
  expect(q).toHaveLength(4);
  expect(q[0].excerpt).not.toContain('Boats');
  expect(q[1].excerpt).toContain('Boats');
  expect(q[1].excerpt).not.toContain('Apples');
  expect(q[2].excerpt).toContain('Boats');
  expect(q[3].excerpt).not.toContain('Boats');
});
test('English section rate and paper total are independent', () => {
  const plan = readScorePlan(
    '<p>Total: 10 marks</p><h2>Part I. Each question is worth 2 marks</h2><p>Question 1. Describe [3 marks]</p><p>Question 2. Explain.</p>',
  );
  expect(plan.total).toBe(10);
  expect(plan.sections[0].points).toBeUndefined();
  expect(plan.questions.map((q) => q.points)).toEqual([3, 2]);
});
test('audit paper, rubric and overall marks even with approved semantics', () => {
  const b = {
    template: {
      id: 'sample',
      revision: 1,
      matrix: { title: 'Test', subject: 'Math', grade: '9', rows: [row] },
    },
    approved: {},
  };
  const html =
    '<p>Total marks: 10</p><h2>Section I</h2><p>Question 1 (2 marks). Calculate.</p><p>(a) First step [1.5 marks]</p><p>b) (1,5 điểm) Second.</p>';
  const signature = readScorePlan(html, true).questions[0].signature!;
  const result = auditMatrix(html, { ...b, approved: { '1:1': signature } }, [
    {
      label: '1',
      type: 'essay',
      points: '2',
      answer: '',
      steps: [
        { text: 'First', points: '1.5' },
        { text: 'Second', points: '1.5' },
      ],
    },
  ]);
  expect(result.filter((v) => v.message.includes('+1 điểm'))).toHaveLength(2);
  expect(
    result.some(
      (v) =>
        v.label === 'Tổng điểm ghi trên đề' && v.message.includes('+8 điểm'),
    ),
  ).toBe(true);
  const nested =
    '<h2>Phần I</h2><p>Câu 1 (2 điểm). Tính.</p><p>a) (1 điểm) Ý a</p><p>i) (0,25 điểm) X</p><p>ii) (0,75 điểm) Y</p><p>b) (1 điểm) Ý b</p>';
  expect(auditMatrix(nested, b).some((f) => f.message.includes('lệch'))).toBe(
    false,
  );
  expect(
    auditMatrix(nested.replace('0,75', '1,75'), b).some(
      (f) => f.message.includes('ý nhỏ') && f.message.includes('+1 điểm'),
    ),
  ).toBe(true);
});
test('KHTN 9 lens marking guide detects redistributed marks even when total is correct', () => {
  const binding = {
    template: {
      id: 'lens',
      revision: 1,
      matrix: {
        title: 'KHTN 9',
        subject: 'Vật lí',
        grade: '9',
        rows: [{ ...row, points: 1 }],
      },
    },
    approved: {},
  };
  const html =
    '<h2>Phần I</h2><p>Câu 1 (1 điểm). Thấu kính.</p><p>a) Vẽ ảnh (0,5 điểm)</p><p>b) Tìm khoảng cách và chiều cao ảnh (0,5 điểm)</p>';
  const steps = [
    { text: 'a) Vẽ ảnh đúng tỉ lệ', points: '0,5' },
    { text: 'b) OA′ = 30 cm', points: '0,25' },
    { text: 'b) A′B′ = 20 cm', points: '0,25' },
  ];
  const check = () =>
    auditMatrix(html, binding, [
      { label: '1', type: 'essay', points: '1', answer: '', steps },
    ]).filter((f) => f.message.startsWith('Ý '));
  expect(check()).toHaveLength(0);
  steps[0].points = '0,25';
  steps[2].points = '0,5';
  expect(check().map((f) => f.message)).toEqual([
    expect.stringContaining('−0,25 điểm'),
    expect.stringContaining('+0,25 điểm'),
  ]);
});
test('preserves column hierarchy in either orientation and excludes totals', () => {
  for (const t of [
    {
      name: 'f/l',
      rows: [
        ['Chủ đề', 'TNKQ', 'Tự luận', 'Tổng'],
        ['Chủ đề', 'Biết', 'VD', 'VD'],
        ['Đại số', '2', '1', '3'],
      ],
    },
    {
      name: 'l/f',
      rows: [
        ['Chủ đề', 'Biết', 'VD', 'Tổng'],
        ['Chủ đề', 'TNKQ', 'Tự luận', 'VD'],
        ['Đại số', '2', '1', '3'],
      ],
    },
  ]) {
    const h = bestHeader(t).index;
    expect(h).toBe(1);
    const rows = convertTable(t, h, tableMapping(t, h));
    expect(rows.map((r) => [r.form, r.level, r.first, r.last])).toEqual([
      ['Trắc nghiệm', 'Nhận biết', 1, 2],
      ['Tự luận', 'Vận dụng', 3, 3],
    ]);
  }
});
test('real school sources: review two passages and a scan in-place; reload persisted results', async ({
  page,
  baseURL,
}) => {
  test.skip(
    !process.env.MATRIX_REAL_ENGLISH || !process.env.MATRIX_REAL_SCAN,
    'Opt-in: real documents and live AI endpoint',
  );
  test.setTimeout(240000);
  expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
  await signInWithDocuments(page);
  type Source = {
    number: string;
    context: string;
    stem: string;
    options: string[] | null;
  };
  const source = JSON.parse(
    await readFile(process.env.MATRIX_REAL_ENGLISH!, 'utf8'),
  ).questions as Source[];
  const positions = [31, 32, 36, 37],
    qs = positions.map((n) => source.find((q) => Number(q.number) === n)!);
  const content =
    '<h2>Part I. Reading</h2>' +
    qs
      .map(
        (q, i) =>
          (i === 0 || q.context !== qs[i - 1].context
            ? '<p>' + q.context + '</p>'
            : '') +
          '<p>Question ' +
          q.number +
          ' (1 point). ' +
          q.stem +
          '</p>' +
          (q.options ?? [])
            .map(
              (o, j) => '<p>' + String.fromCharCode(65 + j) + '. ' + o + '</p>',
            )
            .join(''),
      )
      .join('') +
    '<h2>Part II</h2><p>Question 5 (1 point). Xem nguyên văn câu hỏi trong ảnh.</p><img src="data:image/png;base64,' +
    (await readFile(process.env.MATRIX_REAL_SCAN!)).toString('base64') +
    '">';
  const rows = qs.map((q, i) => ({
    ...row,
    first: Number(q.number),
    last: Number(q.number),
    points: 1,
    form: i < 2 ? 'Trắc nghiệm' : i === 2 ? 'Đúng/sai' : 'Trả lời ngắn',
    topic: 'Reading',
    outcome:
      i < 2
        ? 'Chọn từ thích hợp trong đoạn văn về Niagara Falls.'
        : 'Đọc hiểu thông tin trong bài về công nghệ tương lai.',
  }));
  rows.push({
    ...row,
    section: 2,
    first: 5,
    last: 5,
    points: 1,
    form: 'Trắc nghiệm',
    topic: 'Lượng giác',
    outcome: 'Nhận biết tỉ số lượng giác của góc trong tam giác vuông.',
  });
  const ownerId = (await (await page.request.get('/api/auth/me')).json()).user
    .id;
  const id = crypto.randomUUID(),
    now = new Date().toISOString();
  const save = await page.request.put('/api/documents/' + id, {
    data: {
      ownerId,
      document: {
        id,
        title: 'Đối chiếu',
        subject: '',
        grade: 9,
        createdAt: now,
        updatedAt: now,
        content,
        matrixBinding: {
          template: {
            id: crypto.randomUUID(),
            revision: 1,
            matrix: {
              title: 'Đối chiếu nguồn',
              subject: 'Test',
              grade: '9',
              rows,
            },
          },
          approved: {},
        },
      },
    },
  });
  expect(save.ok(), await save.text()).toBe(true);
  await page.goto('/doc/' + id);
  let calls = 0;
  page.on('request', (r) => {
    if (!r.url().endsWith('/api/exam-matrices/review')) return;
    calls++;
    for (const i of r.postDataJSON()) {
      if (['1:31', '1:32'].includes(i.key)) {
        expect(i.text).toContain('NIAGARA');
        expect(i.text).not.toContain('ROLES OF TECHNOLOGY');
      }
      if (['1:36', '1:37'].includes(i.key)) {
        expect(i.text).toContain('ROLES OF TECHNOLOGY');
        expect(i.text).not.toContain('NIAGARA');
      }
      if (i.key === '2:5')
        expect(i.scans?.[0]).toMatch(/^data:image\/png;base64,/);
    }
  });
  await page.getByRole('button', { name: /Ma trận và bản đặc tả/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Ma trận và bản đặc tả' });
  await dialog.getByRole('button', { name: 'Nhờ AI rà nội dung' }).click();
  await expect(
    dialog.getByText('Đã cập nhật kết quả đối chiếu cho 5 câu.'),
  ).toBeVisible({ timeout: 180000 });
  const data = async () =>
    (await (await page.request.get('/api/documents/' + id)).json()).document
      .matrixBinding.checks ?? {};
  await expect.poll(async () => Object.keys(await data()).length).toBe(5);
  const verdict = await data();
  console.log('REAL SCAN:', verdict['2:5'].status, verdict['2:5'].reason);
  expect(['match', 'unknown']).toContain(verdict['2:5'].status);
  expect(verdict['2:5'].reason).toMatch(/sin|tam giác|8\s*cm/i);
  expect(calls).toBe(2);
  await page.reload();
  await page.getByRole('button', { name: /Ma trận và bản đặc tả/ }).click();
  expect(await data()).toEqual(verdict);
});
test('real multi-tier school matrix imports distinct forms and keeps ambiguous references visible', async ({
  page,
}) => {
  test.skip(!process.env.MATRIX_REAL_TABLE, 'Opt-in: school matrix workbook');
  await signInWithDocuments(page);
  await page.goto('/doc/demo-de-giua-ky-toan-9');
  await page.getByRole('button', { name: /Ma trận và bản đặc tả/ }).click();
  const dialog = page.getByRole('dialog', { name: 'Ma trận và bản đặc tả' });
  await dialog
    .getByLabel('Nhập ma trận từ Word hoặc Excel')
    .setInputFiles(process.env.MATRIX_REAL_TABLE!);
  await dialog.getByRole('button', { name: 'Đưa vào bản nháp' }).click();
  const options = dialog.getByRole('combobox', {
    name: 'Dạng câu',
    exact: true,
  });
  await expect(options).toHaveCount(27);
  const forms = await options.evaluateAll((es) =>
    es.map((e) => (e as HTMLSelectElement).value),
  );
  expect(
    ['Trắc nghiệm', 'Đúng/sai', 'Trả lời ngắn', 'Tự luận'].map(
      (f) => forms.filter((v) => v === f).length,
    ),
  ).toEqual([11, 8, 4, 4]);
  await expect(dialog.getByText(/Ô gốc “C3a”/)).toBeVisible();
  console.log(
    'REAL MATRIX:',
    forms.length,
    'rows',
    Object.fromEntries(
      [...new Set(forms)].map((f) => [f, forms.filter((v) => v === f).length]),
    ),
  );
});
