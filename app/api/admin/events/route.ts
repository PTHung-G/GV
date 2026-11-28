import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import { FEATURE_PRICING } from '@/lib/server/credits';
import { query, queryOne } from '@/lib/server/db';
import { jsonError, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    requireDatabase();
    await requireAdmin();

    const feature = (req.nextUrl.searchParams.get('feature') ?? '').trim();
    const status = (req.nextUrl.searchParams.get('status') ?? '').trim();
    const q = (req.nextUrl.searchParams.get('q') ?? '').trim().toLowerCase();
    const limit = Math.max(10, Math.min(200, Number(req.nextUrl.searchParams.get('limit') ?? 80) || 80));
    const offset = Math.max(0, Number(req.nextUrl.searchParams.get('offset') ?? 0) || 0);

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (feature) {
      params.push(feature);
      conditions.push(`e.feature = $${params.length}`);
    }
    if (status === 'success' || status === 'error' || status === 'blocked_credits') {
      params.push(status);
      conditions.push(`e.status = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      const p = `$${params.length}`;
      conditions.push(
        `(lower(coalesce(u.email, '')) like ${p} or lower(coalesce(u.name, '')) like ${p} or lower(e.model) like ${p} or lower(e.endpoint) like ${p} or lower(coalesce(e.error_code, '')) like ${p})`,
      );
    }

    const where = conditions.length ? `where ${conditions.join(' and ')}` : '';
    const countParams = [...params];
    params.push(limit, offset);
    const limitParam = `$${params.length - 1}`;
    const offsetParam = `$${params.length}`;

    const [totalRow, rows] = await Promise.all([
      queryOne<{ total: string }>(
        `select count(*)::text as total
           from ai_usage_events e
           left join users u on u.id = e.user_id
           ${where}`,
        countParams,
      ),
      query<{
        id: string;
        user_id: string | null;
        user_name: string | null;
        user_email: string | null;
        feature: string;
        endpoint: string;
        model: string;
        reasoning: string;
        prompt_tokens: number;
        completion_tokens: number;
        cached_tokens: number;
        thinking_tokens: number;
        total_tokens: number;
        estimated_cost_usd: string;
        credits_charged: number;
        latency_ms: number;
        status: string;
        error_code: string | null;
        created_at: string;
      }>(
        `select
           e.id, e.user_id, u.name as user_name, u.email as user_email,
           e.feature, e.endpoint, e.model, e.reasoning,
           e.prompt_tokens, e.completion_tokens, e.cached_tokens, e.thinking_tokens, e.total_tokens,
           e.estimated_cost_usd::text as estimated_cost_usd,
           e.credits_charged, e.latency_ms, e.status, e.error_code, e.created_at
         from ai_usage_events e
         left join users u on u.id = e.user_id
         ${where}
         order by e.created_at desc
         limit ${limitParam} offset ${offsetParam}`,
        params,
      ),
    ]);

    return NextResponse.json(
      {
        total: Number(totalRow?.total ?? 0),
        events: rows.map((r) => ({
          id: r.id,
          userId: r.user_id,
          userName: r.user_name ?? 'Khách / Hệ thống',
          userEmail: r.user_email ?? '—',
          feature: r.feature,
          featureLabel: FEATURE_PRICING[r.feature as keyof typeof FEATURE_PRICING]?.label ?? r.feature,
          endpoint: r.endpoint,
          model: r.model,
          reasoning: r.reasoning,
          promptTokens: r.prompt_tokens,
          completionTokens: r.completion_tokens,
          cachedTokens: r.cached_tokens,
          thinkingTokens: r.thinking_tokens,
          totalTokens: r.total_tokens,
          costUsd: Number(r.estimated_cost_usd),
          creditsCharged: r.credits_charged,
          latencyMs: r.latency_ms,
          status: r.status,
          errorCode: r.error_code,
          createdAt: r.created_at,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return jsonError(err);
  }
}
