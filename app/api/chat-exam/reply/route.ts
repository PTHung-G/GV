import { enforceRateLimit } from '@/lib/server/rate-limit';
/**
 * Streaming conversational & exam-review endpoint.
 *
 * Used when the agent router selects `chat` or `review_exam` instead of
 * forcing the structured exam-generation JSON pipeline.
 * Streams real model tokens as SSE `delta` frames and persists the final reply.
 */
import { NextRequest } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import {
  assertConversationTurnRunning,
  claimConversationGeneration,
  ownedConversationHistory,
  patchConversationTurn,
} from '@/lib/server/conversations';
import { HttpError, jsonError } from '@/lib/server/http';
import { completeStream } from '@/lib/server/model';
import { createSseWriter } from '@/lib/server/sse';
import { errorBody, newRequestId, type ReasoningLevel } from '@/lib/server/chat-exam-types';
import { compactHtmlForAi } from '@/lib/html-sanitize';
import { memoryPrompt, readMemory } from '@/lib/server/memory';
import { assertSufficientCredits, finishAiUsage, markAiUsageFailed, withAiUsageContext } from '@/lib/server/credits';
import { getAgentSkill } from '@/lib/server/agent-skills';
import { buildLibraryContextNotes } from '@/lib/server/file-library';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const CHAT_SYSTEM = `[agent-chat] Bạn là Trợ lý AI chuyên nghiệp đồng hành cùng giáo viên Việt Nam trên trình soạn đề thi.

Phong cách giao tiếp:
- Trả lời tự nhiên, thân thiện, trực diện, súc tích bằng tiếng Việt (Markdown rõ ràng).
- Khi viết công thức toán học/khoa học, LUÔN bọc trong LaTeX: $...$ (inline) hoặc $$...$$ (display).
- Nếu giáo viên hỏi về một câu hỏi trong đề đang mở, hãy đọc kỹ ngữ cảnh đề bên dưới để trả lời chính xác, không bịa đặt.
- LƯU Ý VỀ HÌNH VẼ: Trong ngữ cảnh đề gửi cho bạn, các thẻ <figure data-rendered="true" ...> hoặc <svg data-rendered="true" data-summary="..."> là HÌNH VẼ VECTOR THẬT ĐÃ HIỂN THỊ ĐẦY ĐỦ trên trang đề (chỉ rút gọn mã tọa độ SVG để tiết kiệm bộ nhớ). TUYỆT ĐỐI KHÔNG hiểu nhầm hay báo rằng hình bị trống/thiếu.
- Không tự ý viết lại cả tờ đề khi giáo viên chỉ đang hỏi, trao đổi hoặc nhờ giải thích. Nếu cần gợi ý sửa, hãy nêu rõ gọn gàng để giáo viên quyết định.`;

const REVIEW_SYSTEM = `[agent-review] Bạn là chuyên gia phản biện & thẩm định đề thi cho giáo viên Việt Nam.
Giáo viên muốn bạn đánh giá toàn diện đề thi đang mở. Hãy kiểm tra kỹ từng câu hỏi và trình bày báo cáo bằng Markdown gọn gàng, dễ quét theo 4 mục:

### 1. Tổng quan & Thang điểm
- Kiểm tra cấu trúc các phần, đánh số câu, và cộng tổng điểm (xem có khớp 10,0 điểm hay không).

### 2. Độ chính xác chuyên môn & Toán học
- Rà soát từng câu trắc nghiệm (có đúng 1 đáp án đúng không, phương án nhiễu có hợp lý không), câu Đúng/Sai (4 ý có đủ cả Đúng lẫn Sai và tăng dần độ khó không), câu Tự luận (số liệu có ra nghiệm đẹp/hợp lý không, hình vẽ có khớp giả thiết không).
- Chỉ ra rõ **Câu nào** có vấn đề (nếu có) kèm công thức LaTeX $...$ minh họa.

### 3. Diễn đạt, Chính tả & Thể thức
- Kiểm tra lỗi chính tả, ký hiệu toán học, dấu câu, phần đầu trang / dòng kết thúc đề, và kiểm tra xem có bị lộ đáp án trong tờ đề học sinh không.

### 4. Đề xuất chỉnh sửa nhanh
- Liệt kê 2–4 gợi ý hành động cụ thể nhất (nếu đề đã rất tốt thì khen ngợi ngắn gọn và nêu 1–2 điểm có thể nâng cấp thêm).

Lưu ý: Trình bày khách quan, chính xác, không bịa lỗi khi đề đã đúng. Dùng LaTeX $...$ cho mọi công thức.
QUAN TRỌNG VỀ HÌNH VẼ: Các thẻ <figure data-rendered="true" ...> hoặc <svg data-rendered="true" data-summary="..."> là hình vẽ thật đã hiển thị đầy đủ trên trang A4 (hệ thống chỉ rút gọn mã tọa độ vector khi gửi ngữ cảnh cho bạn). TUYỆT ĐỐI KHÔNG báo lỗi rằng hình bị trống hay không hiển thị!`;

type ReplyRequest = {
  conversationId?: string;
  turnId?: string;
  mode?: 'chat' | 'review_exam';
  prompt?: string;
  pagePath?: string;
  examTitle?: string;
  currentExam?: { title?: string; content: string };
  libraryFileIds?: string[];
  contextNotes?: string[];
  reasoning?: ReasoningLevel;
};

export async function POST(req: NextRequest) {
  let user;
  try {
    user = await requireUser(); enforceRateLimit('chat-exam-reply', user.id, 60, 60_000);
  } catch (error) {
    return jsonError(error);
  }

  const requestId = newRequestId();
  let body: ReplyRequest;
  try {
    body = (await req.json()) as ReplyRequest;
  } catch {
    return new Response(
      JSON.stringify(errorBody(400, 'Dữ liệu gửi lên không hợp lệ.', 'invalid_json', requestId)),
      { status: 400, headers: { 'content-type': 'application/json' } },
    );
  }

  const mode = body.mode === 'review_exam' ? 'review_exam' : 'chat';
  let history: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  try {
    await assertSufficientCredits(user.id, 'chat-exam-reply', '/api/chat-exam/reply');
    if (body.conversationId) {
      if (!body.turnId) {
        return new Response(
          JSON.stringify({ error: 'Thiếu mã lượt chat.', code: 'invalid_turn' }),
          { status: 400, headers: { 'content-type': 'application/json' } },
        );
      }
      await claimConversationGeneration(user.id, body.conversationId, body.turnId);
      history = await ownedConversationHistory(user.id, body.conversationId, body.turnId);
    }
  } catch (error) {
    return jsonError(error);
  }

  const sse = createSseWriter();

  void withAiUsageContext(
    {
      userId: user.id,
      feature: 'chat-exam-reply',
      endpoint: '/api/chat-exam/reply',
      meta: { mode, promptPreview: (body.prompt ?? '').slice(0, 140) },
    },
    async () => {
    let cancelled: ReturnType<typeof setInterval> | undefined;
    try {
      const controller = new AbortController();
      if (req.signal.aborted) controller.abort();
      req.signal.addEventListener('abort', () => controller.abort(), { once: true });
      cancelled = setInterval(async () => {
        if (!body.conversationId || !body.turnId) return;
        try {
          await assertConversationTurnRunning(user.id, body.conversationId, body.turnId);
        } catch {
          controller.abort();
        }
      }, 2000);
      controller.signal.addEventListener('abort', () => clearInterval(cancelled), { once: true });

      sse.progress(
        mode === 'review_exam' ? 'reviewing' : 'thinking',
        mode === 'review_exam'
          ? 'Đang đọc toàn bộ đề và rà soát chuyên môn…'
          : 'Đang trả lời…',
        0,
      );

      const remembered = memoryPrompt(await readMemory(user.id));
      const userParts: string[] = [body.prompt?.trim() || ''];
      if (body.currentExam?.content?.trim()) {
        const compacted = compactHtmlForAi(body.currentExam.content).slice(0, 28000);
        userParts.push(
          `---\nĐề thi đang mở${body.examTitle ? ` (${body.examTitle})` : ''}:\n${compacted}`,
        );
      } else if (mode === 'review_exam') {
        userParts.push('---\n(Trang đề hiện đang trống, chưa có nội dung câu hỏi nào.)');
      }
      for (const note of body.contextNotes ?? []) {
        userParts.push(`---\nNgữ cảnh bổ sung:\n${note}`);
      }
      const libNotes = await buildLibraryContextNotes(user.id, body.libraryFileIds, body.prompt ?? '', 8);
      for (const note of libNotes) {
        userParts.push(`---\nNgữ liệu từ tệp tài liệu đã chọn:\n${note}`);
      }

      const linterSkill = mode === 'review_exam' ? getAgentSkill('exam_qa_linter')?.instructions : '';
      const websiteGuideSkill = mode === 'chat' ? getAgentSkill('website_guide')?.instructions : '';
      const currentPage = body.pagePath?.trim();
      const isEditorPage = !currentPage || currentPage.startsWith('/doc/');
      const pageContextNote = currentPage
        ? `\n\nNGỮ CẢNH TRANG HIỆN TẠI:\n- Người dùng đang ở đường dẫn: ${currentPage}.\n${
            isEditorPage
              ? '- Người dùng ĐANG ở trong Trình soạn đề A4 (có thể sửa đề, tạo đáp án, xuất đề trực tiếp).'
              : '- Người dùng ĐANG Ở NGOÀI Trình soạn đề A4 (không có tờ đề nào đang mở để sửa trực tiếp). Nếu người dùng yêu cầu sửa đề, chèn câu vào đề, tạo đáp án cho đề đang mở hoặc xuất Word/PDF/trộn mã đề, hãy giải thích rõ rằng thao tác chỉnh sửa/xuất đề trực tiếp chỉ thực hiện được trong Trình soạn đề A4 và hướng dẫn họ mở đề tại [Đề thi của tôi](/my-exams). Vẫn hỗ trợ giải đáp kiến thức, tư vấn và hướng dẫn thao tác trên trang hiện tại bình thường.'
          }`
        : '';
      const systemContent =
        mode === 'review_exam'
          ? `${REVIEW_SYSTEM}\n\n${linterSkill ?? ''}`
          : `${CHAT_SYSTEM}${pageContextNote}\n\n${websiteGuideSkill ?? ''}`;
      const messages = [
        {
          role: 'system' as const,
          content: systemContent,
        },
        ...(remembered ? [{ role: 'system' as const, content: remembered }] : []),
        ...history,
        { role: 'user' as const, content: userParts.filter(Boolean).join('\n\n') },
      ];

      let fullText = '';
      let startedStreaming = false;
      const reply = await completeStream(
        {
          reasoning: mode === 'review_exam' ? (body.reasoning ?? 'balanced') : (body.reasoning ?? 'fast'),
          json: false,
          maxTokens: mode === 'review_exam' ? 4000 : 2400,
          messages,
          signal: controller.signal,
        },
        (piece) => {
          if (!startedStreaming) {
            startedStreaming = true;
            sse.progress(
              mode === 'review_exam' ? 'reviewing' : 'answering',
              mode === 'review_exam' ? 'Đang viết báo cáo đánh giá đề…' : 'Đang trả lời…',
              1,
            );
          }
          fullText += piece;
          sse.deltaChunk(piece, mode);
        },
      );

      const finalText = (fullText || reply.text || '').trim();
      if (!finalText) {
        throw new Error('empty_reply');
      }
      if (!fullText) {
        await sse.delta(finalText, mode);
      }

      if (body.conversationId && body.turnId) {
        await patchConversationTurn(user.id, body.conversationId, body.turnId, {
          status: 'completed',
          text: finalText,
          tool: mode,
        });
      }

      await finishAiUsage();
      sse.result({
        success: true,
        mode,
        reply: finalText,
      });
    } catch (err) {
      markAiUsageFailed();
      if (body.conversationId && body.turnId) {
        await patchConversationTurn(user.id, body.conversationId, body.turnId, {
          status: req.signal.aborted ? 'cancelled' : 'failed',
          text: req.signal.aborted ? 'Đã dừng yêu cầu.' : err instanceof HttpError ? err.message : 'Không thể phản hồi lúc này. Bạn có thể thử lại.',
        }).catch(() => {});
      }
      const message = err instanceof Error ? err.message : 'unknown';
      const code = message.startsWith('provider_') ? message.split(':')[0] : 'reply_failed';
      sse.error(err instanceof HttpError
        ? errorBody(err.status, err.message, err.code, requestId)
        : errorBody(502, 'Không thể phản hồi lúc này. Hãy thử lại sau ít phút.', code, requestId));
    } finally {
      if (cancelled) clearInterval(cancelled);
    }
  }).catch(async error => {
    const message = error instanceof HttpError ? error.message : 'Chưa thể bắt đầu tác vụ AI. Vui lòng thử lại.';
    if (body.conversationId && body.turnId) {
      await patchConversationTurn(user.id, body.conversationId, body.turnId, { status: 'failed', text: message }).catch(() => {});
    }
    sse.error(errorBody(error instanceof HttpError ? error.status : 500, message, error instanceof HttpError ? error.code : 'reply_failed', requestId));
  });

  return new Response(sse.stream, { headers: sse.headers });
}
