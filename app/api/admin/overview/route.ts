import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import { FEATURE_PRICING, PLAN_CATALOG } from '@/lib/server/credits';
import { query, queryOne } from '@/lib/server/db';
import { jsonError, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    requireDatabase();
    await requireAdmin();

    const rawDays = Number(req.nextUrl.searchParams.get('days') ?? 14);
    const days = [7, 14, 30, 90].includes(rawDays) ? rawDays : 14;

    const [
      userSummary,
      contentSummary,
      aiSummary,
      dailySeries,
      dailyUsers,
      byFeature,
      byModel,
      topUsers,
    ] = await Promise.all([
      queryOne<{
        total_users: string;
        active_users: string;
        suspended_users: string;
        admin_users: string;
        new_users_7d: string;
        pro_users: string;
        school_users: string;
        credits_remaining: string;
        credits_used_total: string;
      }>(`
        select
          count(*)::text as total_users,
          count(*) filter (where status = 'active')::text as active_users,
          count(*) filter (where status = 'suspended')::text as suspended_users,
          count(*) filter (where role = 'admin')::text as admin_users,
          count(*) filter (where created_at >= now() - interval '7 days')::text as new_users_7d,
          count(*) filter (where plan = 'pro')::text as pro_users,
          count(*) filter (where plan = 'school')::text as school_users,
          coalesce(sum(credits), 0)::text as credits_remaining,
          coalesce(sum(credits_used_total), 0)::text as credits_used_total
        from users
      `),
      queryOne<{
        documents: string;
        bank_questions: string;
        grading_sessions: string;
        exam_releases: string;
      }>(`
        select
          (select count(*) from documents)::text as documents,
          (select count(*) from bank_questions)::text as bank_questions,
          (select count(*) from grading_sessions)::text as grading_sessions,
          (select count(*) from exam_releases)::text as exam_releases
      `),
      queryOne<{
        total_calls: string;
        success_calls: string;
        error_calls: string;
        blocked_calls: string;
        prompt_tokens: string;
        completion_tokens: string;
        cached_tokens: string;
        thinking_tokens: string;
        total_tokens: string;
        credits_charged: string;
        total_cost_usd: string;
        avg_latency_ms: string;
      }>(
        `select
           count(*)::text as total_calls,
           count(*) filter (where status = 'success')::text as success_calls,
           count(*) filter (where status = 'error')::text as error_calls,
           count(*) filter (where status = 'blocked_credits')::text as blocked_calls,
           coalesce(sum(prompt_tokens), 0)::text as prompt_tokens,
           coalesce(sum(completion_tokens), 0)::text as completion_tokens,
           coalesce(sum(cached_tokens), 0)::text as cached_tokens,
           coalesce(sum(thinking_tokens), 0)::text as thinking_tokens,
           coalesce(sum(total_tokens), 0)::text as total_tokens,
           coalesce(sum(credits_charged), 0)::text as credits_charged,
           coalesce(sum(estimated_cost_usd), 0)::text as total_cost_usd,
           coalesce(round(avg(latency_ms) filter (where status = 'success')), 0)::text as avg_latency_ms
         from ai_usage_events
         where created_at >= now() - make_interval(days => $1::int)`,
        [days],
      ),
      query<{
        day: string;
        calls: string;
        errors: string;
        tokens: string;
        credits: string;
        cost_usd: string;
      }>(
        `select
           to_char(date_trunc('day', created_at at time zone 'Asia/Ho_Chi_Minh'), 'YYYY-MM-DD') as day,
           count(*)::text as calls,
           count(*) filter (where status <> 'success')::text as errors,
           coalesce(sum(total_tokens), 0)::text as tokens,
           coalesce(sum(credits_charged), 0)::text as credits,
           coalesce(sum(estimated_cost_usd), 0)::text as cost_usd
         from ai_usage_events
         where created_at >= now() - make_interval(days => $1::int)
         group by 1
         order by 1 asc`,
        [days],
      ),
      query<{ day: string; count: string }>(
        `select
           to_char(date_trunc('day', created_at at time zone 'Asia/Ho_Chi_Minh'), 'YYYY-MM-DD') as day,
           count(*)::text as count
         from users
         where created_at >= now() - make_interval(days => $1::int)
         group by 1
         order by 1 asc`,
        [days],
      ),
      query<{
        feature: string;
        calls: string;
        errors: string;
        total_tokens: string;
        credits: string;
        cost_usd: string;
        avg_latency_ms: string;
      }>(
        `select
           feature,
           count(*)::text as calls,
           count(*) filter (where status <> 'success')::text as errors,
           coalesce(sum(total_tokens), 0)::text as total_tokens,
           coalesce(sum(credits_charged), 0)::text as credits,
           coalesce(sum(estimated_cost_usd), 0)::text as cost_usd,
           coalesce(round(avg(latency_ms)), 0)::text as avg_latency_ms
         from ai_usage_events
         where created_at >= now() - make_interval(days => $1::int)
         group by feature
         order by sum(credits_charged) desc, count(*) desc`,
        [days],
      ),
      query<{
        model: string;
        calls: string;
        total_tokens: string;
        cached_tokens: string;
        cost_usd: string;
      }>(
        `select
           model,
           count(*)::text as calls,
           coalesce(sum(total_tokens), 0)::text as total_tokens,
           coalesce(sum(cached_tokens), 0)::text as cached_tokens,
           coalesce(sum(estimated_cost_usd), 0)::text as cost_usd
         from ai_usage_events
         where created_at >= now() - make_interval(days => $1::int)
         group by model
         order by sum(total_tokens) desc`,
        [days],
      ),
      query<{
        id: string;
        name: string;
        email: string;
        plan: string;
        credits: number;
        calls: string;
        tokens: string;
        credits_spent: string;
        cost_usd: string;
      }>(
        `select
           u.id, u.name, u.email, u.plan, u.credits,
           count(e.id)::text as calls,
           coalesce(sum(e.total_tokens), 0)::text as tokens,
           coalesce(sum(e.credits_charged), 0)::text as credits_spent,
           coalesce(sum(e.estimated_cost_usd), 0)::text as cost_usd
         from users u
         left join ai_usage_events e
           on e.user_id = u.id and e.created_at >= now() - make_interval(days => $1::int)
         group by u.id
         order by coalesce(sum(e.credits_charged), 0) desc, count(e.id) desc, u.created_at desc
         limit 10`,
        [days],
      ),
    ]);

    // Build contiguous day series for the last N days
    const dailyMap = new Map(dailySeries.map((r) => [r.day, r]));
    const newUserMap = new Map(dailyUsers.map((r) => [r.day, Number(r.count)]));
    const series = [];
    const nowMs = Date.now() + 7 * 3600 * 1000; // Asia/Ho_Chi_Minh UTC+7
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(nowMs - i * 86400 * 1000);
      const isoDay = d.toISOString().slice(0, 10);
      const hit = dailyMap.get(isoDay);
      series.push({
        day: isoDay,
        label: `${isoDay.slice(8, 10)}/${isoDay.slice(5, 7)}`,
        calls: Number(hit?.calls ?? 0),
        errors: Number(hit?.errors ?? 0),
        tokens: Number(hit?.tokens ?? 0),
        credits: Number(hit?.credits ?? 0),
        costUsd: Number(hit?.cost_usd ?? 0),
        newUsers: newUserMap.get(isoDay) ?? 0,
      });
    }

    const totalCalls = Number(aiSummary?.total_calls ?? 0);
    const successCalls = Number(aiSummary?.success_calls ?? 0);

    return NextResponse.json(
      {
        days,
        kpi: {
          totalUsers: Number(userSummary?.total_users ?? 0),
          activeUsers: Number(userSummary?.active_users ?? 0),
          suspendedUsers: Number(userSummary?.suspended_users ?? 0),
          adminUsers: Number(userSummary?.admin_users ?? 0),
          newUsers7d: Number(userSummary?.new_users_7d ?? 0),
          proUsers: Number(userSummary?.pro_users ?? 0),
          schoolUsers: Number(userSummary?.school_users ?? 0),
          creditsRemaining: Number(userSummary?.credits_remaining ?? 0),
          creditsUsedTotal: Number(userSummary?.credits_used_total ?? 0),
          documents: Number(contentSummary?.documents ?? 0),
          bankQuestions: Number(contentSummary?.bank_questions ?? 0),
          gradingSessions: Number(contentSummary?.grading_sessions ?? 0),
          examReleases: Number(contentSummary?.exam_releases ?? 0),
          aiCalls: totalCalls,
          aiSuccess: successCalls,
          aiErrors: Number(aiSummary?.error_calls ?? 0),
          aiBlocked: Number(aiSummary?.blocked_calls ?? 0),
          successRate: totalCalls > 0 ? Number(((successCalls / totalCalls) * 100).toFixed(1)) : 100,
          promptTokens: Number(aiSummary?.prompt_tokens ?? 0),
          completionTokens: Number(aiSummary?.completion_tokens ?? 0),
          cachedTokens: Number(aiSummary?.cached_tokens ?? 0),
          thinkingTokens: Number(aiSummary?.thinking_tokens ?? 0),
          totalTokens: Number(aiSummary?.total_tokens ?? 0),
          creditsChargedWindow: Number(aiSummary?.credits_charged ?? 0),
          totalCostUsd: Number(aiSummary?.total_cost_usd ?? 0),
          avgLatencyMs: Number(aiSummary?.avg_latency_ms ?? 0),
        },
        series,
        byFeature: byFeature.map((f) => ({
          feature: f.feature,
          label: FEATURE_PRICING[f.feature as keyof typeof FEATURE_PRICING]?.label ?? f.feature,
          calls: Number(f.calls),
          errors: Number(f.errors),
          totalTokens: Number(f.total_tokens),
          credits: Number(f.credits),
          costUsd: Number(f.cost_usd),
          avgLatencyMs: Number(f.avg_latency_ms),
        })),
        byModel: byModel.map((m) => ({
          model: m.model,
          calls: Number(m.calls),
          totalTokens: Number(m.total_tokens),
          cachedTokens: Number(m.cached_tokens),
          costUsd: Number(m.cost_usd),
        })),
        topUsers: topUsers.map((u) => ({
          id: u.id,
          name: u.name,
          email: u.email,
          plan: u.plan,
          credits: u.credits,
          calls: Number(u.calls),
          tokens: Number(u.tokens),
          creditsSpent: Number(u.credits_spent),
          costUsd: Number(u.cost_usd),
        })),
        pricing: Object.values(FEATURE_PRICING),
        plans: PLAN_CATALOG,
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return jsonError(err);
  }
}
