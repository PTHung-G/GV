import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { signInWithDocuments } from './document-fixture';
import { examContentHash } from '../lib/exam-revision';

test('the generation endpoint checks points against the selected specification before returning the draft', async ({ page }) => {
  test.skip(process.env.AI_FORCE_OFFLINE !== '1', 'Run with the deterministic local generator.');
  await signInWithDocuments(page);
  const source = await page.request.post('/api/libraries', { data: {
    title: 'Bản đặc tả chấm điểm', content: 'Tổng điểm: 10\nPhần I. Câu hỏi\nCâu 1: 4 điểm\nCâu 2: 6 điểm',
  } });
  expect(source.ok(), await source.text()).toBe(true);
  const { file } = await source.json();
  const generated = await page.request.post('/api/chat-exam', { data: {
    prompt: 'Soạn 2 câu theo ma trận đã chọn.', action: 'replace', reasoning: 'fast', libraryFileIds: [file.id],
  } });
  expect(generated.ok(), await generated.text()).toBe(true);
  const text = await generated.text();
  const resultFrame = text.match(/event: result\ndata: ([^\n]+)/u);
  expect(resultFrame, text).not.toBeNull();
  const result = JSON.parse(resultFrame![1]);
  expect(result.exam.content).toContain('<b>Câu 1.</b> (4 điểm)');
  expect(result.exam.content).toContain('<b>Câu 2.</b> (6 điểm)');
  expect(result.requiresReview).toBe(false);
});

test('AI progress shows actual status separately from the proposed plan', async ({ page }) => {
  const prefix = process.env.NEXT_BASE_PATH ?? '';
  const login = await page.request.post(`${prefix}/api/auth/register`, { data: {
    name: 'AI Test Teacher', email: `ai-ui-${Date.now()}-${Math.random().toString(36).slice(2)}@example.test`, password: 'TestChat123!',
  } });
  expect(login.ok()).toBeTruthy();
  const { user } = await login.json();
  const now = new Date().toISOString();
  const library = await page.request.put(`${prefix}/api/documents`, { data: {
    ownerId: user.id, revision: 0, documents: [{ id: 'demo-de-giua-ky-toan-9',
      title: 'Đề kiểm tra AI', content: '', subject: 'Toán', grade: 9,
      createdAt: now, updatedAt: now }],
  } });
  expect(library.ok()).toBeTruthy();

  let releasePlan!: () => void;
  let releaseVerify!: () => void;
  const planGate = new Promise<void>((resolve) => { releasePlan = resolve; });
  const verifyGate = new Promise<void>((resolve) => { releaseVerify = resolve; });
  await page.route('**/api/chat-exam/plan', async (route) => {
    await planGate;
    await route.fulfill({ json: {
      decision: 'proceed', clarifications: [],
      steps: ['Đọc đề đang mở', 'Soạn 3 câu tự luận'],
    } });
  });
  await page.route('**/api/chat-exam', async (route) => {
    const turn = route.request().postDataJSON();
    const issues = ['Câu 1 cần xác nhận dữ kiện.'];
    const saved = await page.request.patch(`${prefix}/api/conversations/${turn.conversationId}/turns/${turn.turnId}`, { data: {
      status: 'completed', text: 'Đã soạn xong.', payload: { action: 'replace', html: '<p>Bản nháp được lưu</p>' },
      issues,
    } });
    expect(saved.ok()).toBeTruthy();
    await route.fulfill({
    contentType: 'text/event-stream',
    body: 'event: progress\ndata: {"stage":"generating","message":"Đang soạn… đã viết 3 câu"}\n\n' +
      'event: result\ndata: ' + JSON.stringify({ success: true, action: 'replace',
        reply: 'Đã soạn xong.', exam: { content: '<h1>ĐỀ TOÁN</h1><p>Câu 1. Giải phương trình.</p>' },
        warnings: issues, requiresReview: true,
      }) + '\n\n',
    });
  });
  await page.route('**/api/chat-exam/verify', async (route) => {
    await verifyGate;
    await route.fulfill({ json: { issues: [] } });
  });
  try {
    await page.goto(`${process.env.NEXT_BASE_PATH ?? ''}/doc/demo-de-giua-ky-toan-9`);
    const ai = page.getByRole('complementary', { name: 'Trợ lý AI' });
    await ai.getByRole('textbox').last().fill('Soạn 3 câu tự luận');
    await ai.getByRole('button', { name: /^Gửi(?: yêu cầu)?$/ }).click();
    const progress = ai.locator('[data-ai-progress]');
    await expect(progress.getByRole('status')).toContainText('Đang đọc yêu cầu và lập kế hoạch');
    releasePlan();
    await expect(progress.getByRole('status')).toContainText('Đang kiểm tra cấu trúc đề');
    await progress.locator('summary').click();
    await expect(progress.locator('ol')).toContainText('Soạn 3 câu tự luận');
    // Free-form model steps are a proposal, never falsely marked as completed.
    await expect(progress.locator('ol .line-through')).toHaveCount(0);
    releaseVerify();
    await expect(progress).toHaveCount(0);
    await expect(ai.getByRole('button', { name: 'Thay vào đề' })).toBeVisible();
    await expect(ai.getByText('Lưu ý: Câu 1 cần xác nhận dữ kiện.')).toBeVisible();
    await expect(page.locator('#doc-surface')).toBeEmpty();
  } finally {
    releasePlan();
    releaseVerify();
  }
});

test('a standalone image prompt shows a persistent preview and inserts only on click', async ({ page }) => {
  await signInWithDocuments(page);
  const { user } = await (await page.request.get('/api/auth/me')).json();
  const imageKey = `generated-images/${user.id}/${randomUUID()}.png`;
  const imagePath = `/api/images/${imageKey}`;
  const illustration = await readFile('public/brand/icon-32.png');
  const prompt = 'tạo 2 bạn học sinh đang đối thoại';
  await page.route(`**${imagePath}`, (route) => route.fulfill({ contentType: 'image/png', body: illustration }));
  await page.route('**/api/images/generate', async (route) => {
    const { conversationId, turnId, prompt: observedPrompt } = route.request().postDataJSON();
    expect(observedPrompt).toBe(prompt);
    const reply = 'Ảnh minh họa đã sẵn sàng.';
    const stored = await page.request.patch(`/api/conversations/${conversationId}/turns/${turnId}`, {
      data: { status: 'completed', tool: 'generate_image', text: reply, imageKey },
    });
    expect(stored.ok(), await stored.text()).toBe(true);
    await route.fulfill({ status: 201, json: { key: imageKey, reply } });
  });
  await page.goto('/doc/demo-de-giua-ky-toan-9');
  const ai = page.getByRole('complementary', { name: 'Trợ lý AI' });
  const surface = page.locator('#doc-surface');
  const firstImage = surface.locator(`img[src="${imagePath}"]`);
  await ai.getByRole('textbox', { name: 'Nhập yêu cầu cho trợ lý AI' }).fill(prompt);
  await ai.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(ai.getByRole('img', { name: 'Ảnh minh họa AI' })).toHaveJSProperty('naturalWidth', 32);
  await expect(firstImage).toHaveCount(0);
  await page.reload();
  await expect(ai.getByRole('img', { name: 'Ảnh minh họa AI' })).toBeVisible();
  await ai.getByRole('button', { name: 'Chèn vào đề', exact: true }).click();
  await expect(firstImage).toHaveCount(1);
  await expect(ai.getByRole('button', { name: 'Đã chèn vào đề' })).toBeDisabled();
});

test('an image request without a description asks for one before generating', async ({ page }) => {
  await signInWithDocuments(page);
  let imageRequests = 0;
  await page.route('**/api/images/generate', async (route) => {
    imageRequests += 1;
    await route.abort();
  });
  await page.goto('/doc/demo-de-giua-ky-toan-9');
  const ai = page.getByRole('complementary', { name: 'Trợ lý AI' });
  await ai.getByRole('textbox', { name: 'Nhập yêu cầu cho trợ lý AI' }).fill('tạo ảnh đi');
  await ai.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(ai.getByText('Bạn muốn tạo ảnh về nội dung gì?')).toBeVisible();
  expect(imageRequests).toBe(0);
  await page.reload();
  await expect(ai.getByText('Bạn muốn tạo ảnh về nội dung gì?')).toBeVisible();
});

test('canvas previews persist, protect newer edits and can be applied and undone', async ({ page }) => {
  await signInWithDocuments(page);
  await page.route('**/api/chat-exam/plan', route => {
    const request = route.request().postDataJSON();
    expect(request.canvasEditing).toBe(true);
    return route.fulfill({ json: { decision: 'proceed', tool: 'edit_canvas', clarifications: [], steps: [] } });
  });
  await page.route('**/api/chat-exam/canvas', async route => {
    const { conversationId, turnId, currentExam } = route.request().postDataJSON();
    const reply = 'Đã chuẩn bị bản nháp xóa nội dung.';
    const payload = { html: '', action: 'replace', canvasBase: examContentHash(currentExam.content) };
    const saved = await page.request.patch(`/api/conversations/${conversationId}/turns/${turnId}`, {
      data: { status: 'completed', tool: 'edit_canvas', text: reply, payload },
    });
    expect(saved.ok(), await saved.text()).toBe(true);
    await route.fulfill({ contentType: 'text/event-stream', body: `event: result\ndata: ${JSON.stringify({ success: true, reply, payload, issues: [] })}\n\n` });
  });
  await page.goto('/doc/demo-de-giua-ky-toan-9');
  const ai = page.getByRole('complementary', { name: 'Trợ lý AI' });
  const canvas = page.locator('#doc-surface');
  await ai.getByRole('textbox', { name: 'Nhập yêu cầu cho trợ lý AI' }).fill('Xóa toàn bộ nội dung trong đề');
  await ai.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(ai.getByRole('button', { name: 'Xóa nội dung đề', exact: true })).toBeVisible();
  await expect(canvas).not.toBeEmpty();
  await page.reload();
  const draft = ai.locator('[data-ai-draft-card]').last();
  await expect(draft.getByText('Canvas sẽ trống khi áp dụng.')).toBeVisible();
  await canvas.evaluate(element => {
    element.insertAdjacentHTML('beforeend', '<p>Ghi chú được thêm sau khi AI soạn.</p>');
    element.dispatchEvent(new InputEvent('input', { inputType: 'insertText', bubbles: true }));
  });
  await draft.getByRole('button', { name: 'Xóa nội dung đề', exact: true }).click();
  await expect(ai.getByRole('alert')).toContainText('Canvas đã thay đổi');
  await expect(canvas).toContainText('Ghi chú được thêm sau khi AI soạn.');
  await draft.getByRole('button', { name: 'Tạo lại', exact: true }).click();
  await expect(ai.locator('[data-ai-draft-card]')).toHaveCount(2);
  await draft.getByRole('button', { name: 'Xóa nội dung đề', exact: true }).click();
  await expect(canvas).toBeEmpty();
  await page.getByRole('button', { name: 'Hoàn tác (Ctrl+Z)', exact: true }).click();
  await expect(canvas).toContainText('Ghi chú được thêm sau khi AI soạn.');
});
