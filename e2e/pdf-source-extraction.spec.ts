import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { hasEditableCanvasContent } from '../lib/canvas-content';
import { query, queryOne } from '../lib/server/db';

const blank = '<p><br></p>';
const prompt = 'Chỉ giữ lại phần BÀI TẬP TRẮC NGHIỆM của Bài 1; bỏ lý thuyết, ví dụ và các phần khác.';
const docId = 'pdf-source-regression';
const lesson = [
  'BÀI 1. TẬP HỢP', 'I. LÝ THUYẾT', 'Chỉ có trong phần lý thuyết.',
  'II. BÀI TẬP TRẮC NGHIỆM',
  'Câu 1. Tập hợp N có chứa số 0 không?', 'A. Có', 'B. Không', 'C. Có lúc', 'D. Chưa xác định',
  'Câu 2. Giá trị của 2 + 3 là bao nhiêu?', 'A. 2', 'B. 3', 'C. 5', 'D. 6',
  'III. VÍ DỤ', 'Ví dụ ở ngoài phạm vi.',
  'BÀI 2. SỐ NGUYÊN', 'II. BÀI TẬP TRẮC NGHIỆM',
  'Câu 1. Câu của bài khác.', 'A. 1', 'B. 2', 'C. 3', 'D. 4',
];

function isolatedDatabase() {
  const port = process.env.EXAM_SYNC_TEST_PORT;
  return Boolean(port && process.env.DATABASE_URL?.startsWith('postgresql://postgres@127.0.0.1:' + port + '/postgres'));
}

async function register(request: APIRequestContext) {
  const response = await request.post('/api/auth/register', {
    data: { name: 'Giáo viên thử nguồn PDF', email: randomUUID() + '@example.test', password: 'TestFixture123!' },
  });
  expect(response.status()).toBe(201);
  return (await response.json()).user as { id: string; credits: number };
}

async function startTurn(request: APIRequestContext, message: string) {
  const opened = await request.get('/api/conversations?docId=' + docId);
  expect(opened.ok()).toBeTruthy();
  const { conversation } = await opened.json();
  const turnId = randomUUID();
  const started = await request.post('/api/conversations/' + conversation.id + '/turns', { data: { turnId, prompt: message } });
  expect(started.ok(), await started.text()).toBeTruthy();
  return { conversationId: conversation.id as string, turnId };
}

async function expectNoDebit(userId: string, balance: number) {
  expect(await queryOne('select credits from users where id = $1', [userId])).toEqual({ credits: balance });
  expect(await query('select id from credit_ledger where user_id = $1 and delta < 0', [userId])).toEqual([]);
  expect(await query('select id from credit_reservations where user_id = $1', [userId])).toEqual([]);
}

async function uploadPdf(page: Page) {
  const source = await page.context().newPage();
  let pdf: Buffer;
  try {
    await source.setContent('<meta charset="utf-8"><body style="font: 16px Arial">' +
      lesson.map(line => '<div>' + line + '</div>').join('') + '</body>');
    pdf = await source.pdf();
  } finally {
    await source.close();
  }
  const uploaded = await page.request.post('/api/libraries', { multipart: {
    file: { name: 'ngu-lieu-thu.pdf', mimeType: 'application/pdf', buffer: pdf },
  } });
  expect(uploaded.status(), await uploaded.text()).toBe(201);
  return (await uploaded.json()).file as { id: string };
}

test('canvas content ignores placeholders and retains editable figures, formulas and tables', () => {
  expect(hasEditableCanvasContent('<p><br></p><div>&nbsp;​</div><!-- placeholder -->')).toBe(false);
  for (const html of ['<img src="/fixture.png">', '<table><tr><td></td></tr></table>', '<math><mi>x</mi></math>', '<p>Đề cũ</p>']) {
    expect(hasEditableCanvasContent(html)).toBe(true);
  }
});

test('a selected PDF yields only the requested preview when the planner picks edit_canvas on a blank document', async ({ page }) => {
  test.skip(!isolatedDatabase(), 'Run against scripts/with-pglite.mjs.');
  const user = await register(page.request);
  const now = new Date().toISOString();
  const doc = await page.request.put('/api/documents', { data: {
    ownerId: user.id, revision: 0, documents: [{
      id: docId, title: 'Đề từ PDF', content: blank, subject: 'toan', grade: 9, createdAt: now, updatedAt: now,
    }],
  } });
  expect(doc.ok(), await doc.text()).toBeTruthy();
  const file = await uploadPdf(page);
  let canvasCalls = 0;
  await page.route('**/api/chat-exam/canvas', route => { canvasCalls++; return route.continue(); });
  await page.route('**/api/chat-exam/plan', route => {
    expect(route.request().postDataJSON().libraryFileIds).toEqual([file.id]);
    return route.fulfill({ json: {
      decision: 'proceed', tool: 'edit_canvas', action: 'replace', templatePrompt: prompt, steps: [], clarifications: [],
    } });
  });
  await page.goto('/doc/' + docId);
  const ai = page.getByRole('complementary', { name: 'Trợ lý AI' });
  await ai.getByRole('button', { name: 'Đính kèm', exact: true }).click();
  await page.getByRole('button', { name: 'Tài liệu đã lưu', exact: true }).click();
  const library = page.getByRole('dialog', { name: /Kho tài liệu cá nhân/ });
  await library.getByRole('button', { name: 'Chọn ngu-lieu-thu', exact: true }).click();
  await library.getByRole('button', { name: 'Xong', exact: true }).click();
  await ai.getByRole('textbox', { name: 'Nhập yêu cầu cho trợ lý AI' }).fill(prompt);
  await ai.getByRole('button', { name: 'Gửi', exact: true }).click();
  const draft = ai.locator('[data-ai-draft-card]');
  await expect(draft).toContainText('Tập hợp N có chứa số 0 không?');
  await expect(draft).toContainText('Giá trị của 2 + 3 là bao nhiêu?');
  await expect(draft).not.toContainText(/Chỉ có trong phần lý thuyết|Ví dụ ở ngoài phạm vi|Câu của bài khác/);
  await expect(page.locator('#doc-surface')).not.toContainText('Tập hợp N');
  const milestones = () => query<{ stage: string }>(
    'select stage from first_exam_events where user_id = $1 order by stage', [user.id],
  ).then(rows => rows.map(row => row.stage));
  await expect.poll(milestones).toEqual(['draft_ready', 'editor_opened', 'request_submitted']);
  await page.reload();
  await expect(draft).toContainText('Tập hợp N');
  await draft.getByRole('button', { name: 'Đưa vào đề', exact: true }).click();
  await expect(page.locator('#doc-surface')).toContainText('Tập hợp N');
  await expect.poll(milestones).toEqual(['draft_applied', 'draft_ready', 'editor_opened', 'request_submitted']);
  await page.getByRole('button', { name: 'Tải đề', exact: true }).click();
  const exportDialog = page.getByRole('dialog').filter({ has: page.getByRole('button', { name: 'Tải PDF', exact: true }) });
  const pdf = exportDialog.getByRole('button', { name: 'Tải PDF', exact: true });
  await page.route('**/api/editor/export-pdf', route => route.fulfill({ status: 500, json: { error: 'PDF fixture failure' } }), { times: 1 });
  await pdf.click();
  await expect(exportDialog).toContainText('PDF fixture failure');
  expect(await milestones()).not.toContain('exam_downloaded');
  const downloaded = page.waitForEvent('download');
  await exportDialog.getByRole('button', { name: /Tải Word/ }).click();
  await downloaded;
  await expect.poll(milestones).toEqual(['draft_applied', 'draft_ready', 'editor_opened', 'exam_downloaded', 'request_submitted']);
  expect(canvasCalls).toBe(0);
  await expectNoDebit(user.id, user.credits);
});

test('missing, foreign and incomplete sources give guidance, and old edit requests cannot bill a blank canvas', async ({ page, baseURL }) => {
  test.skip(!isolatedDatabase(), 'Run against scripts/with-pglite.mjs.');
  const user = await register(page.request);
  const ownFile = await uploadPdf(page);
  const incomplete = await page.request.post('/api/libraries', { data: {
    content: 'BÀI 1. MẪU\nTRẮC NGHIỆM\nCâu 1. Câu bị cắt.\nA. 1\nB. 2\nBÀI 2. MỤC SAU', title: 'Tệp thiếu',
  } });
  expect(incomplete.status()).toBe(201);
  const incompleteId = (await incomplete.json()).file.id;
  const otherContext = await page.context().browser()!.newContext({ baseURL });
  let otherId: string;
  try {
    await register(otherContext.request);
    const other = await otherContext.request.post('/api/libraries', { data: { content: lesson.join('\n') } });
    expect(other.status()).toBe(201);
    otherId = (await other.json()).file.id;
  } finally {
    await otherContext.close();
  }
  for (const [libraryFileIds, guidance] of [
    [[], 'đính kèm tài liệu vào lượt chat'],
    [[incompleteId], 'chưa xác định được đầy đủ mục'],
    [[otherId], 'Không đọc được văn bản'],
    [[ownFile.id, incompleteId], 'chọn đúng một tài liệu'],
  ] as const) {
    const turn = await startTurn(page.request, prompt);
    const response = await page.request.post('/api/chat-exam', { data: {
      ...turn, intent: 'extract_source', prompt, libraryFileIds, currentExam: { content: blank },
    } });
    expect(response.ok(), await response.text()).toBeTruthy();
    const result = await response.json();
    expect(result.reply).toContain(guidance);
    expect(result.exam).toBeUndefined();
  }
  const turn = await startTurn(page.request, prompt);
  const plan = await page.request.post('/api/chat-exam/plan', { data: {
    ...turn, message: prompt, canvasEditing: true, exam: { content: blank }, libraryFileIds: [ownFile.id],
  } });
  expect(plan.ok(), await plan.text()).toBeTruthy();
  expect(await plan.json()).toMatchObject({ extractSource: true, tool: 'generate_exam' });
  const legacyEdit = await page.request.post('/api/chat-exam/canvas', { data: {
    ...turn, prompt, currentExam: { content: blank }, libraryFileIds: [ownFile.id],
  } });
  expect(legacyEdit.status()).toBe(422);
  expect(await legacyEdit.json()).toMatchObject({ code: 'empty_canvas' });
  await expectNoDebit(user.id, user.credits);
});

test('canvas agent uses a live reservation but a verified no-op leaves the wallet untouched', async ({ page }) => {
  const port = Number(process.env.PDF_EXTRACTION_TEST_MODEL_PORT);
  test.skip(!isolatedDatabase() || !port, 'Run with an isolated database and a local model fixture port.');
  const user = await register(page.request);
  const applied = { action: 'edit_canvas', args: { edits: [{ op: 'clear' }] } };
  const read = { action: 'read_canvas', args: { id: 'b1' } };
  const responses = [
    { decision: 'proceed', tool: 'edit_canvas', action: 'replace' },
    read, { action: 'final', result: { reply: 'Đã kiểm tra, đề đúng yêu cầu.', outcome: 'unchanged' } },
    read, applied, { action: 'final', result: { reply: 'Đã chuẩn bị xóa đề.', outcome: 'edited' } },
  ];
  const reservations: number[] = [];
  const model = createServer(async (_req, res) => {
    const reply = responses.shift();
    const holds = await query('select id from credit_reservations where user_id = $1', [user.id]);
    reservations.push(holds.length);
    res.writeHead(reply ? 200 : 500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }],
      usage: { prompt_tokens: 3000, completion_tokens: 1000, total_tokens: 4000 } }));
  });
  await new Promise<void>((resolve, reject) => model.once('error', reject).listen(port, '127.0.0.1', resolve));
  try {
    const unclear = 'Phần trắc nghiệm của Bài 1 thôi nhé';
    const turn = await startTurn(page.request, unclear);
    const plan = await page.request.post('/api/chat-exam/plan', { data: {
      ...turn, message: unclear, canvasEditing: true, exam: { content: blank },
    } });
    expect(plan.ok(), await plan.text()).toBeTruthy();
    expect(await plan.json()).toMatchObject({ extractSource: true, tool: 'generate_exam' });
    const guidance = await page.request.post('/api/chat-exam', { data: {
      ...turn, intent: 'extract_source', prompt: unclear, currentExam: { content: blank },
    } });
    expect(guidance.ok(), await guidance.text()).toBeTruthy();

    const html = '<p>Đề có sẵn.</p>';
    const edit = async (message: string) => {
      const next = await startTurn(page.request, message);
      const response = await page.request.post('/api/chat-exam/canvas', { data: {
        ...next, prompt: message, reasoning: 'fast', currentExam: { content: html },
      } });
      expect(response.ok(), await response.text()).toBeTruthy();
      const frame = (await response.text()).match(/event: result\ndata: ([^\n]+)/u);
      expect(frame).toBeTruthy();
      return JSON.parse(frame![1]);
    };

    expect((await edit('Kiểm tra rồi giữ nguyên nếu đúng')).payload).toBeUndefined();
    await expectNoDebit(user.id, user.credits);
    const cleared = await edit('Xóa toàn bộ đề');
    expect(cleared.payload).toMatchObject({ html: '', action: 'replace' });
    expect((await queryOne<{ credits: number }>('select credits from users where id = $1', [user.id]))!.credits).toBeLessThan(user.credits);
    expect(reservations).toEqual([0, 1, 1, 1, 1, 1]);
    expect(responses).toHaveLength(0);
  } finally {
    model.closeAllConnections();
    await new Promise<void>(resolve => model.close(() => resolve()));
  }
});
