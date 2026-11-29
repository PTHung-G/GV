import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import { logAuditEvent } from '@/lib/server/credits';
import { query, withTransaction } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type AdminFeedbackRow = {
  id: string;
  user_id: string;
  user_name: string;
  user_email: string;
  user_plan: string;
  category: 'survey' | 'improvement' | 'bug';
  rating: number;
  favorite_feature: string;
  improvement_note: string;
  detail: string;
  page_path: string;
  status: 'pending' | 'reviewed';
  credits_awarded: number;
  admin_reply: string;
  reviewed_at: string | Date | null;
  created_at: string | Date;
};

export async function GET(req: NextRequest) {
  try {
    requireDatabase();
    await requireAdmin();
    const url = new URL(req.url);
    const statusFilter = url.searchParams.get('status');
    const where =
      statusFilter === 'pending' || statusFilter === 'reviewed' ? `where f.status = $1` : '';
    const params = where ? [statusFilter] : [];

    const rows = await query<AdminFeedbackRow>(
      `select f.*, u.name as user_name, u.email as user_email, u.plan as user_plan
         from user_feedback f
         join users u on u.id = f.user_id
         ${where}
        order by case f.status when 'pending' then 0 else 1 end, f.created_at desc
        limit 100`,
      params,
    );

    const pendingCount = rows.filter((r) => r.status === 'pending').length;
    return NextResponse.json(
      {
        pendingCount,
        items: rows.map((r) => ({
          id: r.id,
          userId: r.user_id,
          userName: r.user_name,
          userEmail: r.user_email,
          userPlan: r.user_plan,
          category: r.category,
          rating: r.rating,
          favoriteFeature: r.favorite_feature,
          improvementNote: r.improvement_note,
          detail: r.detail,
          pagePath: r.page_path,
          status: r.status,
          creditsAwarded: r.credits_awarded,
          adminReply: r.admin_reply,
          reviewedAt: r.reviewed_at,
          createdAt: r.created_at,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    requireDatabase();
    const admin = await requireAdmin();
    const body = await readJson<{
      id?: string;
      creditsAwarded?: number;
      adminReply?: string;
    }>(req);

    const id = String(body.id ?? '').trim();
    if (!id) throw new HttpError(400, 'Thiếu mã góp ý.', 'missing_id');

    const creditsAwarded = Math.min(
      5000,
      Math.max(0, Math.round(Number(body.creditsAwarded ?? 0) || 0)),
    );
    const adminReply = String(body.adminReply ?? '').trim().slice(0, 1200);

    const result = await withTransaction(async (client) => {
      const existingRes = await client.query<{
        id: string;
        user_id: string;
        status: string;
        credits_awarded: number;
      }>(`select id, user_id, status, credits_awarded from user_feedback where id = $1 for update`, [
        id,
      ]);
      const existing = existingRes.rows[0];
      if (!existing) throw new HttpError(404, 'Không tìm thấy góp ý.', 'not_found');

      const previousAwarded = existing.status === 'reviewed' ? Number(existing.credits_awarded) : 0;
      const deltaToGrant = Math.max(0, creditsAwarded - previousAwarded);

      let newBalance: number | null = null;
      if (deltaToGrant > 0) {
        const userRes = await client.query<{ credits: number }>(
          `update users set credits = credits + $2 where id = $1 returning credits`,
          [existing.user_id, deltaToGrant],
        );
        newBalance = Number(userRes.rows[0]?.credits ?? 0);
        await client.query(
          `insert into credit_ledger
             (user_id, delta, balance_after, kind, feature, note, actor_id)
           values ($1, $2, $3, 'admin_topup', 'system', $4, $5)`,
          [
            existing.user_id,
            deltaToGrant,
            newBalance,
            `Thưởng góp ý & khảo sát từ Admin (+${deltaToGrant} cr)`,
            admin.id,
          ],
        );
      }

      const finalCredits = Math.max(previousAwarded, creditsAwarded);
      await client.query(
        `update user_feedback
            set status = 'reviewed',
                credits_awarded = $2,
                admin_reply = $3,
                reviewed_by = $4,
                reviewed_at = now()
          where id = $1`,
        [id, finalCredits, adminReply, admin.id],
      );

      return { userId: existing.user_id, deltaGranted: deltaToGrant, finalCredits, newBalance };
    });

    await logAuditEvent({
      userId: result.userId,
      actorId: admin.id,
      action: 'admin.feedback_review',
      targetType: 'feedback',
      targetId: id,
      detail: {
        creditsAwarded: result.finalCredits,
        deltaGranted: result.deltaGranted,
        hasReply: Boolean(adminReply),
      },
    });

    return NextResponse.json({ success: true, ...result });
  } catch (err) {
    return jsonError(err);
  }
}
