import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import { adjustUserCredits } from '@/lib/server/credits';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type CreditBody = {
  delta?: number;
  kind?: 'admin_topup' | 'admin_deduct' | 'plan_grant' | 'refund';
  note?: string;
};

const ALLOWED_KINDS = new Set(['admin_topup', 'admin_deduct', 'plan_grant', 'refund']);

export async function POST(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    requireDatabase();
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await readJson<CreditBody>(req);

    const delta = Number(body.delta);
    if (!Number.isFinite(delta) || delta === 0 || Math.abs(delta) > 1_000_000) {
      throw new HttpError(400, 'Số credit điều chỉnh phải khác 0 và nhỏ hơn 1.000.000.', 'invalid_delta');
    }

    const defaultKind = delta > 0 ? 'admin_topup' : 'admin_deduct';
    const kind = body.kind && ALLOWED_KINDS.has(body.kind) ? body.kind : defaultKind;
    const note = (body.note ?? '').trim() || (delta > 0 ? 'Cấp thêm credit bởi quản trị viên' : 'Thu hồi credit bởi quản trị viên');

    const result = await adjustUserCredits({
      userId: id,
      delta: Math.round(delta),
      kind,
      note,
      actorId: admin.id,
    });

    return NextResponse.json({
      userId: id,
      delta: Math.round(delta),
      credits: result.credits,
    });
  } catch (err) {
    return jsonError(err);
  }
}
