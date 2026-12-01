import { createServer } from 'node:http';
import { expect, test } from '@playwright/test';
import { readScorePlan } from '../../lib/server/answer-key-audit';
import { solveAndCompareKey } from '../../lib/server/answer-key-solvers';
import type { AnswerKeyQuestion } from '../../lib/grading/rubric';

test('independent solver only sees the exam; disagreements and unavailable verification reach the teacher', async () => {
  const exam = '<p>Câu 1 (2 điểm). Chọn đáp án đúng.</p><p>Câu 2 (8 điểm). Chứng minh kết quả.</p>';
  const first: AnswerKeyQuestion[] = [
    { label: 'Câu 1', type: 'mc', answer: 'A', points: '2' },
    {
      label: 'Câu 2',
      type: 'essay',
      answer: 'AB = AC',
      points: '8',
      steps: [{ text: 'Suy ra từ tam giác cân.', points: '8' }],
    },
  ];
  const independent: AnswerKeyQuestion[] = [
    { ...first[1], answer: 'AC = AB', steps: [{ text: 'Dùng hai tam giác bằng nhau.' }] },
    { ...first[0], answer: 'D' },
  ];
  const seen: { kind: string; messages: Array<{ role: string; content: string }> }[] = [];
  let offlineVerifier = false;
  const provider = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    const { messages } = JSON.parse(body);
    const system = messages[0].content;
    const kind = system.includes('giải đề độc lập')
      ? 'independent'
      : system.includes('Đối chiếu hai lời giải')
        ? 'judge'
        : 'primary';
    seen.push({ kind, messages });
    const data =
      kind === 'judge'
        ? { checks: [{ key: '0:2', verdict: 'equivalent', reason: 'Cùng kết luận và đủ lập luận.' }] }
        : { questions: kind === 'primary' ? first : offlineVerifier ? [] : independent };
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(data) } }] }));
  });
  await new Promise<void>((resolve) => provider.listen(0, '127.0.0.1', resolve));
  const address = provider.address();
  if (!address || typeof address === 'string') throw new Error('Missing provider port');
  const env = {
    DATABASE_URL: '',
    AI_FORCE_OFFLINE: '0',
    AI_API_KEY: 'fixture',
    AI_MODEL: 'audit-fixture',
    AI_BASE_URL: `http://127.0.0.1:${address.port}/v1`,
  };
  const previous = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]]));
  Object.assign(process.env, env);
  try {
    const run = () =>
      solveAndCompareKey({
        plan: readScorePlan(exam),
        exam,
        reasoning: 'balanced',
        signal: AbortSignal.timeout(10000),
        primaryMessages: [
          { role: 'system', content: 'Lập barem.' },
          { role: 'assistant', content: 'secret-prior-key' },
          { role: 'user', content: exam },
        ],
        parseQuestions: (raw) => JSON.parse(raw).questions,
      });
    const reviewed = await run();
    expect(seen.map((s) => s.kind).sort()).toEqual(['independent', 'judge', 'primary']);
    const blind = seen.find(s => s.kind === 'independent')!.messages;
    expect(blind.filter(m => m.role !== 'system').map(m => m.content)).toEqual([exam]);
    expect(blind.map(m => m.content).join(' ')).not.toContain('secret-prior-key');
    expect(reviewed.questions[0].reviewNotes?.[0]).toMatch(/“A”.*“D”/);
    expect(reviewed.questions[1].reviewNotes).toBeUndefined();
    offlineVerifier = true;
    const incomplete = await run();
    expect(
      incomplete.questions.every((q) => q.reviewNotes?.some((n) => n.includes('Chưa có lời giải độc lập'))),
    ).toBe(true);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    provider.closeAllConnections();
    await new Promise<void>((resolve) => provider.close(() => resolve()));
  }
});
