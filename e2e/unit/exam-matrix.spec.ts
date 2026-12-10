import { expect, test } from '@playwright/test';
import { auditMatrix } from '../../lib/matrix-audit';
import {
  matrixError,
  type MatrixBinding,
  type SpecRow,
} from '../../lib/exam-matrix';
const row: SpecRow = {
  section: 1,
  first: 1,
  last: 1,
  points: 2.5,
  topic: 'Hình học',
  outcome: 'Tính diện tích',
  level: 'Vận dụng',
  form: 'Tự luận',
};
const binding: MatrixBinding = {
  template: {
    id: 'fixture',
    revision: 1,
    matrix: {
      title: 'Cuối kỳ',
      subject: 'Toán',
      grade: '9',
      rows: [row, { ...row, section: 2, points: 1 }],
    },
  },
  approved: {},
};
const html =
  '<h2>PHẦN I. Tự luận</h2><p>Câu 1 (2,5 điểm). Diện tích?</p><figure><img src="/h1.png"></figure><h2>PHẦN II. Tự luận</h2><p>Câu 1 (1 điểm). Tính.</p>';
test('distinguishes restarted labels, changed pictures, approval and exact score deltas', () => {
  const pending = auditMatrix(html, binding);
  expect(pending.map((f) => f.key)).toEqual(['1:1', '2:1']);
  const reviewed = {
    ...binding,
    approved: Object.fromEntries(pending.map((f) => [f.key!, f.signature!])),
  };
  expect(auditMatrix(html, reviewed)).toEqual([]);
  expect(
    auditMatrix(html.replace('h1.png', 'h2.png'), reviewed).map((f) => f.key),
  ).toEqual(['1:1']);
  const changed = auditMatrix(
    html.replace('2,5 điểm', '3 điểm').replace('(1 điểm)', '(0,5 điểm)'),
    reviewed,
  );
  expect(
    changed
      .filter((f) => f.label.includes(' · Câu') && f.message.includes('lệch'))
      .map((f) => [f.label, f.message.split('lệch ')[1]]),
  ).toEqual([
    ['Phần 1 · Câu 1', '+0,5 điểm.'],
    ['Phần 2 · Câu 1', '−0,5 điểm.'],
  ]);
  expect(
    auditMatrix(html, reviewed, [
      { label: '1', displayNo: 1, sectionNo: 2, answer: 'A', points: '2' },
    ]).some(
      (f) =>
        f.label === 'Barem · Phần 2 · Câu 1' && f.message.includes('+1 điểm'),
    ),
  ).toBe(true);
});
test('reports extra, missing, unscored questions and rejects overlapping specifications', () => {
  const changed = auditMatrix(
    html.replace('Câu 1 (2,5 điểm)', 'Câu 2').replace(' (1 điểm)', ''),
    binding,
  );
  expect(changed.some((f) => f.message.startsWith('Thừa'))).toBe(true);
  expect(changed.some((f) => f.message.startsWith('Thiếu'))).toBe(true);
  expect(changed.some((f) => f.message.startsWith('Chưa xác định'))).toBe(true);
  expect(
    matrixError({ ...binding.template.matrix, rows: [row, row] }),
  ).toContain('hai lần');
});
test('AI judgements only apply to the exact reviewed version', () => {
  const sig = auditMatrix(html, binding)[0].signature!;
  const reviewed: MatrixBinding = {
    ...binding,
    checks: {
      '1:1': {
        signature: sig,
        status: 'mismatch',
        reason: 'Đề hỏi nhận biết, đặc tả yêu cầu vận dụng.',
      },
    },
  };
  expect(auditMatrix(html, reviewed)[0].message).toContain('Đề hỏi nhận biết');
  expect(
    auditMatrix(html.replace('Diện tích?', 'Góc?'), reviewed)[0].message,
  ).not.toContain('Đề hỏi nhận biết');
});
