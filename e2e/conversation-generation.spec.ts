import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { reconcileStructure } from '../lib/structured-exam';

test('generation commits its draft without client completion and rejects replay', async ({ request }) => {
  const registration = await request.post('/api/auth/register', { data: { name: 'Generation Teacher', email: `generation-${randomUUID()}@example.test`, password: 'ChatTest123!' } });
  expect(registration.ok()).toBeTruthy();
  const { conversation } = await (await request.post('/api/conversations', { data: { docId: `test-${randomUUID()}` } })).json();
  const turnId = randomUUID();
  await request.post(`/api/conversations/${conversation.id}/turns`, { data: { turnId, prompt: 'Soạn một câu đại số' } });
  const body = { conversationId: conversation.id, turnId, prompt: 'Soạn một câu đại số', messages: [] };
  const response = await request.post('/api/chat-exam', { data: body });
  expect(response.ok()).toBeTruthy();
  expect(await response.text()).toContain('event: result');
  const saved = await (await request.get(`/api/conversations?docId=${conversation.docId}&conversationId=${conversation.id}`)).json();
  const answer = saved.conversation.messages.find((m: {id: string}) => m.id === turnId);
  expect(answer.status).toBe('completed');
  expect(answer.payload.html).toContain('Câu 1');
  expect(answer.payload.structure.version).toBe(1);
  expect(answer.payload.structure.questions.length).toBeGreaterThan(0);
  expect(reconcileStructure(answer.payload.html, answer.payload.structure)).toEqual(answer.payload.structure);
  expect((await request.post('/api/chat-exam', { data: body })).status()).toBe(409);
  expect((await request.patch(`/api/conversations/${conversation.id}/turns/${turnId}`, { data: { applied: true } })).ok()).toBeTruthy();
  const next = randomUUID();
  await request.post(`/api/conversations/${conversation.id}/turns`, { data: { turnId: next, prompt: 'Soạn thêm' } });
  await request.patch(`/api/conversations/${conversation.id}/turns/${next}`, { data: { status: 'cancelled', text: 'Đã dừng' } });
  expect((await request.post('/api/chat-exam', { data: { ...body, turnId: next } })).status()).toBe(409);
});

test('a request to create the next numbered question appends exactly that question', async ({ request }) => {
  const email = `numbered-append-${randomUUID()}@example.test`;
  expect((await request.post('/api/auth/register', { data: { name: 'Generation Teacher', email, password: 'ChatTest123!' } })).ok()).toBeTruthy();
  const docId = `numbered-${randomUUID()}`;
  const { conversation } = await (await request.post('/api/conversations', { data: { docId } })).json();
  const turnId = randomUUID();
  const prompt = 'Tạo cho tôi câu 2 là một đề toán hình lớp 9 khó và có hình minh họa';
  const currentExam = { title: 'Đề đang soạn', content: '<p><b>Câu 1.</b> Complete the dialogue.</p>' };
  const turns = `/api/conversations/${conversation.id}/turns`;
  expect((await request.post(turns, { data: { turnId, prompt } })).ok()).toBeTruthy();

  const response = await request.post('/api/chat-exam/plan', { data: { conversationId: conversation.id, turnId, message: prompt, exam: currentExam } });
  expect(await response.json()).toMatchObject({ decision: 'proceed', tool: 'generate_exam', action: 'append' });
  const generation = await request.post('/api/chat-exam', { data: { conversationId: conversation.id, turnId, prompt, currentExam, action: 'append' } });
  expect(await generation.text()).toContain('event: result');
  const saved = await (await request.get(`/api/conversations?docId=${docId}&conversationId=${conversation.id}`)).json();
  const append = saved.conversation.messages.find((message: { id: string }) => message.id === turnId).payload;
  expect(append).toMatchObject({ action: 'append' });
  expect(append.html).toContain('<b>Câu 2.</b>');
  expect(append.html).not.toMatch(/<b>Câu 1\.|<h[1-6]\b|Thời gian làm bài/);
  expect(append.structure.questions.map((question: { label: string }) => question.label)).toEqual(['Câu 2']);
  expect(reconcileStructure(append.html, append.structure)).toEqual(append.structure);

  const editTurn = randomUUID();
  const editPrompt = 'Sửa câu 2 cho khó hơn';
  expect((await request.post(turns, { data: { turnId: editTurn, prompt: editPrompt } })).ok()).toBeTruthy();
  const patch = await request.post('/api/chat-exam/patch', { data: { conversationId: conversation.id, turnId: editTurn, prompt: editPrompt, currentExam } });
  expect(await patch.text()).toContain('question_not_found');
});
