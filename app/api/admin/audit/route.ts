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

    const action = (req.nextUrl.searchParams.get('action') ?? '').trim();
    const q = (req.nextUrl.searchParams.get('q') ?? '').trim().toLowerCase();
    const limit = Math.max(10, Math.min(200, Number(req.nextUrl.searchParams.get('limit') ?? 100) || 100));

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (action) {
      params.push(action);
      conditions.push(`a.action = $${params.length}`);
    }
    if (q) {
      params.push(`%${q}%`);
      const p = `$${params.length}`;
      conditions.push(
        `(lower(a.action) like ${p} or lower(coalesce(actor.email, '')) like ${p} or lower(coalesce(target.email, '')) like ${p} or lower(coalesce(a.detail::text, '')) like ${p})`,
      );
    }

    const where = conditions.length ? `where ${conditions.join(' and ')}` : '';
    params.push(limit);

    const rows = await query<{
      id: string;
      action: string;
      target_type: string;
      target_id: string | null;
      detail: Record<string, unknown>;
      ip: string | null;
      created_at: string;
      actor_name: string | null;
      actor_email: string | null;
      target_name: string | null;
      target_email: string | null;
    }>(
      `select
         a.id, a.action, a.target_type, a.target_id, a.detail, a.ip, a.created_at,
         actor.name as actor_name, actor.email as actor_email,
         target.name as target_name, target.email as target_email
       from audit_logs a
       left join users actor on actor.id = a.actor_id
       left join users target on target.id = a.user_id
       ${where}
       order by a.created_at desc
       limit $${params.length}`,
      params,
    );

    return NextResponse.json(
      {
        logs: rows.map((r) => ({
          id: r.id,
          action: r.action,
          targetType: r.target_type,
          targetId: r.target_id,
          detail: r.detail ?? {},
          ip: r.ip,
          createdAt: r.created_at,
          actorName: r.actor_name ?? 'Hệ thống',
          actorEmail: r.actor_email ?? '—',
          targetName: r.target_name ?? '—',
          targetEmail: r.target_email ?? '—',
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return jsonError(err);
  }
}
