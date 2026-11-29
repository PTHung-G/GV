import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/server/auth';
import { HttpError, jsonError, readJson } from '@/lib/server/http';
import { findSimilarCuratedQuestions } from '@/lib/server/curated-bank';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import {
  enforceDailyQuota,
  extractRequestMeta,
  getPlanDailyQuotas,
  logUserActivity,
} from '@/lib/server/security-monitor';
import type { CuratedQuestionType } from '@/lib/curated-bank/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const meta = extractRequestMeta(req);
  let userId: string | null = null;
  try {
    const user = await currentUser().catch(() => null);
    userId = user?.id ?? null;
    enforceRateLimit('curated-bank-similar', userId ?? meta.ip, 45, 60_000);
    const quotas = getPlanDailyQuotas(user?.plan);
    await enforceDailyQuota({
      scope: 'curated_bank_similar',
      actorKey: userId ? `user:${userId}` : `ip:${meta.ip}`,
      limit: quotas.curatedBankSimilar,
      label: 'đổi câu tương tự',
      ip: meta.ip,
      userId,
      path: meta.path,
    });

    const body = await readJson<{
      uid?: unknown;
      text?: unknown;
      subjectHint?: unknown;
      gradeHint?: unknown;
      docTitle?: unknown;
      type?: unknown;
      difficultyMode?: unknown;
      excludeUids?: unknown;
      limit?: unknown;
    }>(req);

    const typeVal =
      body.type === 'mc' || body.type === 'ds' || body.type === 'p3' || body.type === 'essay'
        ? (body.type as CuratedQuestionType)
        : null;
    const diffMode =
      body.difficultyMode === 'same' ||
      body.difficultyMode === 'easier' ||
      body.difficultyMode === 'harder' ||
      body.difficultyMode === 'any'
        ? body.difficultyMode
        : 'same';

    const result = findSimilarCuratedQuestions({
      uid: typeof body.uid === 'string' ? body.uid : undefined,
      text: typeof body.text === 'string' ? body.text : undefined,
      subjectHint: typeof body.subjectHint === 'string' ? body.subjectHint : undefined,
      gradeHint: typeof body.gradeHint === 'number' ? body.gradeHint : null,
      docTitle: typeof body.docTitle === 'string' ? body.docTitle : undefined,
      type: typeVal,
      difficultyMode: diffMode,
      excludeUids: Array.isArray(body.excludeUids)
        ? body.excludeUids.filter((x): x is string => typeof x === 'string')
        : undefined,
      limit: typeof body.limit === 'number' ? body.limit : 6,
    });

    void logUserActivity({
      userId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      action: 'curated_bank.similar',
      method: meta.method,
      path: meta.path,
      statusCode: 200,
    });

    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    const statusCode = err instanceof HttpError ? err.status : 500;
    void logUserActivity({
      userId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      action: 'curated_bank.similar',
      method: meta.method,
      path: meta.path,
      statusCode,
    });
    return jsonError(err);
  }
}
