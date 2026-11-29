import { NextResponse } from 'next/server';
import { currentUser } from '@/lib/server/auth';
import { getSubjectTree, queryCuratedQuestions } from '@/lib/server/curated-bank';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { HttpError, jsonError } from '@/lib/server/http';
import {
  enforceDailyQuota,
  extractRequestMeta,
  getPlanDailyQuotas,
  logUserActivity,
} from '@/lib/server/security-monitor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const meta = extractRequestMeta(req);
  let userId: string | null = null;
  try {
    const user = await currentUser().catch(() => null);
    userId = user?.id ?? null;
    enforceRateLimit('curated-bank-questions', userId ?? meta.ip, 60, 60_000);

    const url = new URL(req.url);
    const subject = url.searchParams.get('subject')?.trim() || '';
    if (!subject) {
      return NextResponse.json({ total: 0, page: 1, pageSize: 20, items: [] });
    }

    const quotas = getPlanDailyQuotas(user?.plan);
    await enforceDailyQuota({
      scope: 'curated_bank_query',
      actorKey: userId ? `user:${userId}` : `ip:${meta.ip}`,
      limit: quotas.curatedBankQuery,
      label: 'truy vấn Kho câu hỏi',
      ip: meta.ip,
      userId,
      path: meta.path,
    });

    const diffRaw = url.searchParams.get('difficulty');
    const includeTree = url.searchParams.get('includeTree') === '1';
    const result = queryCuratedQuestions({
      subject,
      node: url.searchParams.get('node') ?? undefined,
      q: url.searchParams.get('q') ?? undefined,
      type: url.searchParams.get('type') ?? undefined,
      cognitive: url.searchParams.get('cognitive') ?? undefined,
      difficulty: diffRaw ? Number(diffRaw) : null,
      hasFigure: url.searchParams.get('hasFigure') === '1',
      page: Number(url.searchParams.get('page') ?? 1) || 1,
      pageSize: Math.min(30, Number(url.searchParams.get('pageSize') ?? 20) || 20),
    });

    void logUserActivity({
      userId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      action: 'curated_bank.query',
      method: meta.method,
      path: meta.path,
      statusCode: 200,
      detail: { subject, page: result.page, total: result.total },
    });

    return NextResponse.json(
      { ...result, ...(includeTree ? { tree: getSubjectTree(subject) } : {}) },
      {
        headers: {
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow, noarchive',
        },
      },
    );
  } catch (err) {
    const statusCode = err instanceof HttpError ? err.status : 500;
    void logUserActivity({
      userId,
      ip: meta.ip,
      userAgent: meta.userAgent,
      action: 'curated_bank.query',
      method: meta.method,
      path: meta.path,
      statusCode,
      detail: { error: err instanceof Error ? err.message : 'error' },
    });
    return jsonError(err);
  }
}
