import { completeWithRetry, safeParseModelJson, type ChatMessage } from './model';
import type { ReasoningLevel } from './chat-exam-types';
import { answerSignature, auditAnswerKey, indexAnswers, slotKey, type ScorePlan } from './answer-key-audit';
import { parsePoints, type AnswerKeyQuestion } from '@/lib/grading/rubric';

type Comparison = { key: string; first: AnswerKeyQuestion; second: AnswerKeyQuestion };
type Verdict = { key: string; verdict: 'equivalent' | 'different' | 'uncertain'; reason: string };

async function compareEssays(
  exam: string,
  pairs: Comparison[],
  reasoning: ReasoningLevel,
  signal: AbortSignal,
) {
  const verdicts = new Map<string, string>();
  if (!pairs.length) return verdicts;
  try {
    const { result } = await completeWithRetry(
      {
        reasoning,
        json: true,
        maxTokens: 4500,
        signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
        messages: [
          {
            role: 'system',
            content:
              'Đối chiếu hai lời giải tự luận với đề. Công nhận phương pháp khác nếu đều đúng, đủ. Kiểm tra từng kết luận, giả thiết và bước lập luận. Nếu sai, thiếu ý hoặc chưa xác minh được, nêu cụ thể ý cần duyệt. Trả một JSON hợp lệ dạng {"checks":[{"key":"...","verdict":"equivalent|different|uncertain","reason":"..."}]} đúng một mục cho mỗi key.',
          },
          { role: 'user', content: JSON.stringify({ exam, pairs }) },
        ],
      },
      (raw) => {
        const checks = safeParseModelJson<{ checks?: Verdict[] }>(raw)?.checks;
        if (
          !Array.isArray(checks) ||
          checks.length !== pairs.length ||
          new Set(checks.map((c) => c.key)).size !== checks.length ||
          checks.some(
            (c) =>
              !pairs.some((p) => p.key === c.key) ||
              !['equivalent', 'different', 'uncertain'].includes(c.verdict) ||
              (c.verdict !== 'equivalent' && (typeof c.reason !== 'string' || !c.reason.trim())),
          )
        )
          throw new Error('Kết quả đối chiếu tự luận chưa hợp lệ.');
        return checks;
      },
      { maxRetries: 1 },
    );
    result.forEach((c) => verdicts.set(c.key, c.verdict === 'equivalent' ? '' : c.reason.slice(0, 400)));
  } catch {
    signal.throwIfAborted();
    pairs.forEach((p) =>
      verdicts.set(p.key, 'Chưa xác nhận được hai cách giải tương đương. Hãy kiểm tra từng bước lập luận.'),
    );
  }
  return verdicts;
}

export async function solveAndCompareKey(input: {
  plan: ScorePlan;
  exam: string;
  primaryMessages: ChatMessage[];
  reasoning: ReasoningLevel;
  signal: AbortSignal;
  parseQuestions: (raw: string) => AnswerKeyQuestion[];
  maxTokens?: number;
}) {
  const { plan, exam, reasoning, signal } = input;
  const maxTokens = Math.min(16000, Math.max(4000, input.maxTokens ?? 10000));
  const roster = plan.questions.map(slotKey).join(', ');
  const identity = roster
    ? `Danh sách phần:số câu theo thứ tự là ${roster}. Phần 0 nghĩa là đề không chia phần. Dùng đúng label, sectionNo và displayNo.`
    : 'Giữ đúng số câu và phần trong đề gốc.';
  const solve = (independent: boolean) =>
    completeWithRetry(
      {
        maxTokens: independent ? 10000 : maxTokens,
        reasoning,
        json: true,
        signal: AbortSignal.any([signal, AbortSignal.timeout(independent ? 75000 : 88000)]),
        messages: independent
          ? [
              {
                role: 'system',
                content: `Bạn là giáo viên giải đề độc lập. Tự tính và kiểm chứng từng câu từ đề học sinh. Trả JSON {"questions":[...]} với type mc/tf/short/essay, label, sectionNo, displayNo, answer. mc trả A-D, tf trả bốn ký tự Đ/S, short trả kết quả ngắn, essay trả kết luận và các bước lập luận trong steps:[{"text":"..."}]. Không chia điểm. Với câu thiếu dữ kiện để giải, bỏ câu đó thay vì đoán. ${identity}`,
              },
              { role: 'user', content: exam },
            ]
          : [...input.primaryMessages, { role: 'user', content: identity }],
      },
      (text) => {
        const parsed = input.parseQuestions(text);
        if (!parsed.length) throw new Error('Chưa đọc được danh sách đáp án hợp lệ.');
        if (
          !independent &&
          parsed.some((q) => q.type === 'essay' && q.steps?.some((s) => (parsePoints(s.points) ?? 0) <= 0))
        )
          throw new Error('Mỗi bước chấm tự luận cần có điểm dương.');
        return indexAnswers(parsed, plan, !independent);
      },
      { maxRetries: independent ? 1 : 2, hint: identity },
    );

  // Both are blind to the other transcript, including responses sent for repair.
  const [first, second] = await Promise.allSettled([solve(false), solve(true)]);
  signal.throwIfAborted();
  if (first.status === 'rejected') throw first.reason;
  const main = first.value.result;
  const other = second.status === 'fulfilled' ? second.value.result : new Map<string, AnswerKeyQuestion>();
  const essays = [...main].flatMap(([key, q]) => {
    const check = other.get(key);
    return q.type === 'essay' && check?.type === 'essay' && answerSignature(q) !== answerSignature(check)
      ? [{ key, first: q, second: check }]
      : [];
  });
  const verdicts = await compareEssays(exam, essays, reasoning, signal);
  for (const [key, q] of main) {
    const source = plan.questions.find((s) => slotKey(s) === key);
    if (!q.points) {
      const stepTotal = q.steps?.reduce((sum, s) => sum + (parsePoints(s.points) ?? 0), 0);
      const fallback = q.type === 'tf' ? 1 : q.type === 'essay' ? 1.5 : 0.5;
      q.points = String(source?.points ?? (stepTotal || fallback)).replace('.', ',');
    }
    if (q.type === 'essay' && !q.steps?.length) q.steps = [{ text: q.answer, points: q.points }];
  }
  return { questions: auditAnswerKey(plan, main, other, verdicts), model: first.value.model };
}
