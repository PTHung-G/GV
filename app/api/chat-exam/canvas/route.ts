import { enforceRateLimit } from '@/lib/server/rate-limit';
import { NextRequest } from 'next/server';
import { examContentHash } from '@/lib/exam-revision';
import { hasEditableCanvasContent } from '@/lib/canvas-content';
import { requireUser } from '@/lib/server/auth';
import { CANVAS_HTML_LIMIT, editExamCanvas } from '@/lib/server/canvas-edit';
import { errorBody, newRequestId, type ChatExamRequest } from '@/lib/server/chat-exam-types';
import { assertConversationTurnRunning, claimConversationGeneration, ownedConversationHistory, patchConversationTurn } from '@/lib/server/conversations';
import { assertSufficientCredits, finishAiUsage, markAiUsageFailed, withAiUsageContext } from '@/lib/server/credits';
import { buildLibraryContextNotes } from '@/lib/server/file-library';
import { HttpError, jsonError, readJson } from '@/lib/server/http';
import { createSseWriter } from '@/lib/server/sse';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  const requestId = newRequestId();
  let body: ChatExamRequest;
  let user;
  try {
    user = await requireUser(); enforceRateLimit('chat-exam-canvas', user.id, 40, 60_000);
    body = await readJson<ChatExamRequest>(req);
    if (!body || typeof body.conversationId !== 'string' || typeof body.turnId !== 'string' ||
      typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > 24_000 ||
      typeof body.currentExam?.content !== 'string' || body.currentExam.content.length > CANVAS_HTML_LIMIT || body.currentExam.content.includes('\0')) {
      throw new HttpError(400, 'Thiếu thông tin lượt chat hoặc nội dung canvas không hợp lệ.', 'invalid_canvas_request');
    }
    if (!hasEditableCanvasContent(body.currentExam.content)) {
      throw new HttpError(422,
        'Đề đang mở còn trống. Để lấy nội dung từ tài liệu, hãy đính kèm tệp vào lượt chat và ghi rõ mục cần trích.',
        'empty_canvas');
    }
    await assertSufficientCredits(user.id, 'chat-exam-patch', '/api/chat-exam/canvas');
    await claimConversationGeneration(user.id, body.conversationId, body.turnId);
  } catch (error) {
    return jsonError(error);
  }

  const { conversationId, turnId, currentExam, prompt } = body as ChatExamRequest & {
    conversationId: string; turnId: string; currentExam: NonNullable<ChatExamRequest['currentExam']>; prompt: string;
  };
  const controller = new AbortController();
  const signal = AbortSignal.any([controller.signal, req.signal]);
  const sse = createSseWriter();
  const watcher = setInterval(() => {
    void assertConversationTurnRunning(user.id, conversationId, turnId).catch(() => controller.abort());
  }, 2000);

  void withAiUsageContext({ userId: user.id, feature: 'chat-exam-patch', endpoint: '/api/chat-exam/canvas' }, async () => {
    try {
      sse.progress('editing_canvas', 'Đang đọc canvas và xác định phần cần chỉnh…');
      const history = await ownedConversationHistory(user.id, conversationId, turnId);
      const sourceNotes = Array.isArray(body.contextNotes) ? body.contextNotes.filter((note) => typeof note === 'string').slice(0, 12) : [];
      const library = await buildLibraryContextNotes(user.id, body.libraryFileIds, prompt, 6);
      const goal = [
        `Yêu cầu của giáo viên: ${prompt}`,
        currentExam.title ? `Tên đề: ${currentExam.title}` : '',
        body.templatePrompt && body.templatePrompt !== prompt ? `Gợi ý lập kế hoạch: ${body.templatePrompt.slice(0, 4000)}` : '',
        `Hội thoại gần đây:\n${history.map(({ role, content }) => `${role === 'user' ? 'Giáo viên' : 'Trợ lý'}: ${content}`).join('\n').slice(-12_000)}`,
        ...[...sourceNotes, ...library].map(note => `Ngữ liệu tham khảo:\n${note.slice(0, 3500)}`),
      ].filter(Boolean).join('\n\n');
      const result = await editExamCanvas({
        html: currentExam.content, structure: currentExam.structure, goal, ownerId: user.id,
        reasoning: body.reasoning === 'fast' || body.reasoning === 'deep' ? body.reasoning : 'balanced',
        signal, onProgress: message => sse.progress('editing_canvas', message),
      });
      signal.throwIfAborted();
      const draft = result.draft;
      const payload = draft ? {
        action: 'replace' as const, html: draft.html, canvasBase: examContentHash(currentExam.content),
        ...(draft.structure ? { structure: draft.structure } : {}),
      } : undefined;
      const issues = draft?.warnings.slice(0, 24).map(warning => warning.slice(0, 900)) ?? [];
      await patchConversationTurn(user.id, conversationId, turnId, {
        status: 'completed', tool: 'edit_canvas', text: result.reply, ...(payload ? { payload } : {}), issues,
      });
      if (!draft) markAiUsageFailed();
      await finishAiUsage();
      sse.result({ success: true, reply: result.reply, payload, issues });
    } catch (error) {
      markAiUsageFailed();
      const message = signal.aborted ? 'Đã dừng yêu cầu.' : error instanceof HttpError ? error.message : 'AI chưa hoàn thành được lượt chỉnh canvas. Bạn có thể thử lại.';
      await patchConversationTurn(user.id, conversationId, turnId, {
        status: signal.aborted ? 'cancelled' : 'failed', tool: 'edit_canvas', text: message,
      }).catch(() => {});
      await finishAiUsage();
      sse.error(errorBody(error instanceof HttpError ? error.status : 502, message, error instanceof HttpError ? error.code : 'canvas_edit_failed', requestId));
    } finally {
      clearInterval(watcher);
    }
  }).catch(async error => {
    clearInterval(watcher);
    const message = error instanceof HttpError ? error.message : 'Chưa thể bắt đầu tác vụ AI. Vui lòng thử lại.';
    if (body.conversationId && body.turnId) {
      await patchConversationTurn(user.id, body.conversationId, body.turnId, { status: 'failed', text: message }).catch(() => {});
    }
    sse.error(errorBody(error instanceof HttpError ? error.status : 500, message, error instanceof HttpError ? error.code : 'canvas_edit_failed', requestId));
  });
  return new Response(sse.stream, { headers: sse.headers });
}
