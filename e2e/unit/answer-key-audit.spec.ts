import { expect, test } from '@playwright/test';
import { auditAnswerKey, indexAnswers, readScorePlan } from '../../lib/server/answer-key-audit';
import type { AnswerKeyQuestion } from '../../lib/grading/rubric';
import { renderAnswerKeyHtml } from '../../lib/grading/answer-key-render';
import { parseAnswerKeyHtml } from '../../lib/grading/answer-key-html';

const html =
  '<div><p>Thang điểm: 10</p><h3>PHẦN I (4 điểm)</h3><p><b>Câu 1.</b> (1 điểm) Chọn A.</p><p>Câu 2: Tính tổng.</p><h3>PHẦN II (6 điểm)</h3><p>Câu 1 (6 điểm). Chứng minh.</p></div>';
const plan = readScorePlan(html);
const mc: AnswerKeyQuestion = { type: 'mc', label: 'Câu 1', sectionNo: 1, points: '1', answer: 'A' };
const short: AnswerKeyQuestion = { type: 'short', label: 'Câu 2', sectionNo: 1, points: '3', answer: '2,50' };
const essay: AnswerKeyQuestion = {
  type: 'essay',
  label: 'Câu 1',
  sectionNo: 2,
  points: '6',
  answer: 'AB = AC',
  steps: [
    { text: 'a) Tính AB.', points: '2' },
    { text: 'b) So sánh hai cạnh.', points: '4' },
  ],
};

test('matches reordered answers to source slots and flags only the relevant disagreements and allocations', () => {
  const first = indexAnswers([essay, short, mc], plan);
  const other = indexAnswers([{ ...short, answer: '2.5' }, { ...mc, answer: 'C' }, essay], plan);
  const [a, b, c] = auditAnswerKey(plan, first, other);
  expect(a.reviewNotes).toHaveLength(1);
  expect(a.reviewNotes?.[0]).toMatch(/“A”.*“C”/);
  expect(b.reviewNotes).toHaveLength(1);
  expect(b.reviewNotes?.[0]).toContain('AI phân bổ 3 điểm');
  expect(c.reviewNotes?.[0]).toContain('Điểm theo từng ý');
  expect(() => indexAnswers([mc, { ...short, label: 'Câu 3' }, essay], plan)).toThrow('vị trí');
  expect(() => indexAnswers([mc, { ...mc, sectionNo: undefined }, essay], plan)).toThrow('vị trí');
  expect(() => indexAnswers([mc, short], plan)).toThrow('Thiếu');
  expect(auditAnswerKey(plan, first, indexAnswers([mc, essay], plan, false))[1].reviewNotes).toContain(
    'Chưa có lời giải độc lập để đối chiếu.',
  );
});

test('checks section totals even if errors offset across sections and checks the declared exam total separately', () => {
  const first = indexAnswers([mc, { ...short, points: '2' }, { ...essay, points: '7' }], plan);
  const audited = auditAnswerKey(plan, first, first);
  expect(audited[0].reviewNotes?.join(' ')).toMatch(/Phần 1 cộng được 3\/4/);
  expect(audited[2].reviewNotes?.join(' ')).toMatch(/Phần 2 cộng được 7\/6/);
  expect(audited.flatMap((q) => q.reviewNotes)).not.toEqual(
    expect.arrayContaining([expect.stringContaining('Toàn đề')]),
  );
  const altered = readScorePlan(html.replace('Thang điểm: 10', 'Tổng điểm toàn bài: 12'));
  expect(auditAnswerKey(altered, first, first)[1].reviewNotes?.join(' ')).toContain(
    'Toàn đề cộng được 10/12',
  );
});

test('recognises a printed per-question rule, individually labelled essay points and incomplete score data', () => {
  const explicit = readScorePlan(
    'PHẦN I. Mỗi câu đúng được 1,0 điểm\nCâu 1. Chọn A.\nPHẦN II (6 điểm)\nCâu 1 (6 điểm). Chứng minh.\na) (2 điểm) Tính AB.\nb) (4 điểm) So sánh.',
  );
  const main = indexAnswers([mc, essay], explicit);
  expect(auditAnswerKey(explicit, main, main).some((q) => q.reviewNotes?.length)).toBe(false);
  const withoutTotals = readScorePlan('<p>Câu 1 (2 điểm). X</p><p>Câu 2. Y</p>');
  const two = indexAnswers(
    [
      { ...mc, sectionNo: undefined, points: '2' },
      { ...short, sectionNo: undefined },
    ],
    withoutTotals,
  );
  expect(auditAnswerKey(withoutTotals, two, two)[1].reviewNotes?.join(' ')).toContain('thiếu mốc điểm');
});

test('review marks and repeated section numbers survive rendering and editing the key HTML', async ({
  page,
}) => {
  const questions = [
    mc,
    { ...mc, sectionNo: 2, answer: 'D', reviewNotes: ['Cần so sánh A < B & C'] },
    { ...essay, label: 'Câu 2', reviewNotes: ['Kiểm tra tiêu chí.'] },
  ];
  const keyHtml = await page.evaluate(
    ({ source, questions }) => new Function(`return (${source})`)()(questions, document) as string,
    { source: renderAnswerKeyHtml.toString(), questions },
  );
  await page.setContent(keyHtml);
  const flagged = page.locator('tr').filter({ hasText: 'Cần so sánh' });
  await expect(flagged).toContainText('Phần 2');
  await expect(flagged).toContainText('Cần duyệt');
  const parsed = parseAnswerKeyHtml(keyHtml);
  expect(parsed).toHaveLength(3);
  expect(parsed[1]).toMatchObject(questions[1]);
  expect(parsed[2]).toMatchObject(questions[2]);
});
