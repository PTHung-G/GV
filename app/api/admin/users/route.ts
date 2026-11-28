import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import { query } from '@/lib/server/db';
import { jsonError, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    requireDatabase();
    await requireAdmin();

    const q = (req.nextUrl.searchParams.get('q') ?? '').trim().toLowerCase();
    const role = (req.nextUrl.searchParams.get('role') ?? '').trim();
    const plan = (req.nextUrl.searchParams.get('plan') ?? '').trim();
    const status = (req.nextUrl.searchParams.get('status') ?? '').trim();

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (q) {
      params.push(`%${q}%`);
      const p = `$${params.length}`;
      conditions.push(`(lower(u.name) like ${p} or lower(u.email) like ${p} or lower(u.school) like ${p})`);
    }
    if (role === 'admin' || role === 'teacher') {
      params.push(role);
      conditions.push(`u.role = $${params.length}`);
    }
    if (plan === 'free' || plan === 'pro' || plan === 'school') {
      params.push(plan);
      conditions.push(`u.plan = $${params.length}`);
    }
    if (status === 'active' || status === 'suspended') {
      params.push(status);
      conditions.push(`u.status = $${params.length}`);
    }

    const where = conditions.length ? `where ${conditions.join(' and ')}` : '';

    const rows = await query<{
      id: string;
      email: string;
      name: string;
      avatar_color: string;
      role: string;
      plan: string;
      status: string;
      credits: number;
      credits_used_total: number;
      monthly_credit_quota: number;
      school: string;
      subject_focus: string;
      phone: string;
      created_at: string;
      last_login_at: string | null;
      doc_count: string;
      bank_count: string;
      ai_calls: string;
      tokens_used: string;
      cost_usd: string;
    }>(
      `select
         u.id, u.email, u.name, u.avatar_color, u.role, u.plan, u.status,
         u.credits, u.credits_used_total, u.monthly_credit_quota,
         u.school, u.subject_focus, u.phone, u.created_at, u.last_login_at,
         (select count(*) from documents d where d.owner_id = u.id)::text as doc_count,
         (select count(*) from bank_questions b where b.owner_id = u.id)::text as bank_count,
         coalesce(ai.calls, 0)::text as ai_calls,
         coalesce(ai.tokens, 0)::text as tokens_used,
         coalesce(ai.cost_usd, 0)::text as cost_usd
       from users u
       left join (
         select
           user_id,
           count(*) as calls,
           sum(total_tokens) as tokens,
           sum(estimated_cost_usd) as cost_usd
         from ai_usage_events
         group by user_id
       ) ai on ai.user_id = u.id
       ${where}
       order by u.created_at desc
       limit 200`,
      params,
    );

    return NextResponse.json(
      {
        users: rows.map((r) => ({
          id: r.id,
          email: r.email,
          name: r.name,
          avatarColor: r.avatar_color,
          role: r.role,
          plan: r.plan,
          status: r.status,
          credits: r.credits,
          creditsUsedTotal: r.credits_used_total,
          monthlyCreditQuota: r.monthly_credit_quota,
          school: r.school,
          subjectFocus: r.subject_focus,
          phone: r.phone,
          createdAt: r.created_at,
          lastLoginAt: r.last_login_at,
          docCount: Number(r.doc_count),
          bankCount: Number(r.bank_count),
          aiCalls: Number(r.ai_calls),
          tokensUsed: Number(r.tokens_used),
          costUsd: Number(r.cost_usd),
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return jsonError(err);
  }
}
