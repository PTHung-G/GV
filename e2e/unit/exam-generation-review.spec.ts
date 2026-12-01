import { createServer } from 'node:http';
import { expect, test } from '@playwright/test';
import { compileExamMarkdownToDraft } from '../../lib/exam-markdown';
import { reviewGeneratedExam } from '../../lib/server/exam-generation-review';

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
