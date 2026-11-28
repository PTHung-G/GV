import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import { logAuditEvent, PLAN_CATALOG, type UserPlan } from '@/lib/server/credits';
import { query, queryOne } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type PatchBody = {
  role?: 'teacher' | 'admin';
  plan?: UserPlan;
  status?: 'active' | 'suspended';
  monthlyCreditQuota?: number;
};

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    requireDatabase();
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await readJson<PatchBody>(req);

    const existing = await queryOne<{
      id: string;
      email: string;
      name: string;
      role: string;
      plan: string;
      status: string;
      monthly_credit_quota: number;
      credits: number;
    }>(
      `select id, email, name, role, plan, status, monthly_credit_quota, credits
         from users where id = $1`,
      [id],
    );
    if (!existing) throw new HttpError(404, 'Không tìm thấy người dùng.', 'user_not_found');

    const nextRole = body.role ?? (existing.role as 'teacher' | 'admin');
    const nextPlan = body.plan ?? (existing.plan as UserPlan);
    const nextStatus = body.status ?? (existing.status as 'active' | 'suspended');

    if (nextRole !== 'teacher' && nextRole !== 'admin') {
      throw new HttpError(400, 'Vai trò không hợp lệ.', 'invalid_role');
    }
    if (!(nextPlan in PLAN_CATALOG)) {
      throw new HttpError(400, 'Gói dịch vụ không hợp lệ.', 'invalid_plan');
    }
    if (nextStatus !== 'active' && nextStatus !== 'suspended') {
      throw new HttpError(400, 'Trạng thái tài khoản không hợp lệ.', 'invalid_status');
    }

    if (id === admin.id && nextRole !== 'admin') {
      throw new HttpError(400, 'Không thể tự hạ quyền quản trị của chính mình.', 'cannot_demote_self');
    }
    if (id === admin.id && nextStatus === 'suspended') {
      throw new HttpError(400, 'Không thể tự khóa tài khoản của chính mình.', 'cannot_suspend_self');
    }

    let nextQuota = existing.monthly_credit_quota;
    if (typeof body.monthlyCreditQuota === 'number' && Number.isFinite(body.monthlyCreditQuota)) {
      nextQuota = Math.max(0, Math.min(1_000_000, Math.round(body.monthlyCreditQuota)));
    } else if (body.plan && body.plan !== existing.plan) {
      nextQuota = PLAN_CATALOG[nextPlan].monthlyQuota;
    }

    const updated = await queryOne<{
      id: string;
      role: string;
      plan: string;
      status: string;
      monthly_credit_quota: number;
      credits: number;
    }>(
      `update users
          set role = $2,
              plan = $3,
              status = $4,
              monthly_credit_quota = $5,
              updated_at = now()
        where id = $1
        returning id, role, plan, status, monthly_credit_quota, credits`,
      [id, nextRole, nextPlan, nextStatus, nextQuota],
    );

    if (nextStatus === 'suspended' && existing.status !== 'suspended') {
      await query(`delete from auth_sessions where user_id = $1`, [id]);
    }

    await logAuditEvent({
      userId: id,
      actorId: admin.id,
      action: 'admin.user_update',
      targetType: 'user',
      targetId: id,
      detail: {
        before: {
          role: existing.role,
          plan: existing.plan,
          status: existing.status,
          monthlyCreditQuota: existing.monthly_credit_quota,
        },
        after: {
          role: nextRole,
          plan: nextPlan,
          status: nextStatus,
          monthlyCreditQuota: nextQuota,
        },
      },
    });

    return NextResponse.json({
      user: {
        id: updated?.id ?? id,
        role: updated?.role ?? nextRole,
        plan: updated?.plan ?? nextPlan,
        status: updated?.status ?? nextStatus,
        monthlyCreditQuota: updated?.monthly_credit_quota ?? nextQuota,
        credits: updated?.credits ?? existing.credits,
      },
    });
  } catch (err) {
    return jsonError(err);
  }
}
