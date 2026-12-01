import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';
import { generateExamImage } from '@/lib/server/image-gen';
import { MAX_CHAT_IMAGE_PROMPT } from '@/lib/server/chat-exam-types';
import { assertConversationTurnRunning, claimConversationGeneration, patchConversationTurn } from '@/lib/server/conversations';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import {
  enforceDailyQuota,
  extractRequestMeta,
  getPlanDailyQuotas,
  logUserActivity,
} from '@/lib/server/security-monitor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type GenerateImageBody = {
  prompt?: string;
  style?: string;
  size?: '1024x1024' | '1024x1792' | '1792x1024';
  conversationId?: string;
  turnId?: string;
};

const CHAT_IMAGE_REPLY = 'Ảnh minh họa đã sẵn sàng. Xem trước rồi chọn Chèn vào đề.';

export async function POST(req: NextRequest) {
  const meta = extractRequestMeta(req);
  let userId: string | null = null;
  let turn: { ownerId: string; conversationId: string; turnId: string } | undefined;
  let watchTurn: ReturnType<typeof setInterval> | undefined;
  const cancelTurn = new AbortController();
  const signal = AbortSignal.any([req.signal, cancelTurn.signal]);
  try {
    requireDatabase();
    const user = await requireUser();
    userId = user.id;
    const body = await readJson<GenerateImageBody>(req);
    if (!body || typeof body.prompt !== 'string' || !body.prompt.trim() || body.prompt.length > 30_000 || body.prompt.includes('\0')) {
      throw new HttpError(400, 'Nhập mô tả ảnh từ 1 đến 30.000 ký tự.', 'INVALID_IMAGE_PROMPT');
    }
    if (body.conversationId !== undefined || body.turnId !== undefined) {
      if (typeof body.conversationId !== 'string' || typeof body.turnId !== 'string') {
        throw new HttpError(400, 'Thiếu thông tin lượt chat tạo ảnh.', 'invalid_turn');
      }
      if (body.prompt.length > MAX_CHAT_IMAGE_PROMPT) throw new HttpError(400, 'Mô tả ảnh trong chat quá dài.', 'INVALID_IMAGE_PROMPT');
      const { conversationId, turnId } = body;
      await claimConversationGeneration(user.id, conversationId, turnId);
      turn = { ownerId: user.id, conversationId, turnId };
      watchTurn = setInterval(() => {
        void assertConversationTurnRunning(user.id, conversationId, turnId).catch(() => cancelTurn.abort());
      }, 2000);
    }
    enforceRateLimit('image-generate', user.id, 15, 60_000);
    await enforceDailyQuota({
      scope: 'ai_image_generate',
      actorKey: `user:${user.id}`,
      limit: getPlanDailyQuotas(user.plan).imageGenerate,
      label: 'tạo ảnh AI',
      ip: meta.ip,
      userId: user.id,
      path: meta.path,
    });

    const result = await generateExamImage({
      ownerId: user.id,
      prompt: body.prompt,
      style: typeof body.style === 'string' ? body.style : null,
      size: body.size,
      signal,
    });
    if (turn) {
      await patchConversationTurn(turn.ownerId, turn.conversationId, turn.turnId, {
        status: 'completed', tool: 'generate_image', text: CHAT_IMAGE_REPLY, imageKey: result.key, imagePrompt: body.prompt.trim(),
      });
    }

    void logUserActivity({
      userId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      action: 'image.generate',
      method: meta.method,
      path: meta.path,
      statusCode: 201,
      detail: { model: result.model, styleMode: result.styleMode },
    });

    return NextResponse.json({ ...result, ...(turn ? { reply: CHAT_IMAGE_REPLY } : {}) }, { status: 201 });
  } catch (err) {
    if (turn) {
      await patchConversationTurn(turn.ownerId, turn.conversationId, turn.turnId, {
        status: signal.aborted ? 'cancelled' : 'failed',
        tool: 'generate_image',
        text: signal.aborted ? 'Đã dừng yêu cầu.' : err instanceof HttpError ? err.message : 'Không tạo được ảnh lúc này. Bạn có thể thử lại.',
      }).catch(() => {});
    }
    void logUserActivity({
      userId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      action: 'image.generate',
      method: meta.method,
      path: meta.path,
      statusCode: err instanceof Error && 'status' in err ? Number((err as { status: number }).status) : 500,
    });
    return jsonError(err);
  } finally {
    if (watchTurn) clearInterval(watchTurn);
  }
}
