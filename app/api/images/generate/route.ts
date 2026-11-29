import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { jsonError, readJson, requireDatabase } from '@/lib/server/http';
import { generateExamImage } from '@/lib/server/image-gen';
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
};

export async function POST(req: NextRequest) {
  const meta = extractRequestMeta(req);
  let userId: string | null = null;
  try {
    requireDatabase();
    const user = await requireUser();
    userId = user.id;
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

    const body = await readJson<GenerateImageBody>(req);
    const result = await generateExamImage({
      ownerId: user.id,
      prompt: String(body.prompt ?? ''),
      style: body.style ?? null,
      size: body.size,
      signal: req.signal,
    });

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

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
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
  }
}
