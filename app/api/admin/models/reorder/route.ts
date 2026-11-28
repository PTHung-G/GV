import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import { invalidateRouterCache, listRawEndpoints, toPublicEndpoint } from '@/lib/server/ai-router';
import { logAuditEvent } from '@/lib/server/credits';
import { query } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    requireDatabase();
    const admin = await requireAdmin();
    const body = await readJson<{ orderedIds?: unknown }>(req);

    if (!Array.isArray(body.orderedIds) || !body.orderedIds.length) {
      throw new HttpError(400, 'Danh sách thứ tự model không hợp lệ.', 'invalid_order');
    }

    const ids = body.orderedIds.map((v) => String(v ?? '').trim()).filter(Boolean);
    for (let i = 0; i < ids.length; i += 1) {
      await query(
        `update ai_model_endpoints set priority = $2, updated_at = now() where id = $1`,
        [ids[i], i + 1],
      );
    }
    invalidateRouterCache();

    await logAuditEvent({
      actorId: admin.id,
      action: 'admin.model_reorder',
      targetType: 'ai_model',
      detail: { orderedIds: ids },
    });

    const rows = await listRawEndpoints(true);
    return NextResponse.json({ endpoints: rows.map(toPublicEndpoint) });
  } catch (err) {
    return jsonError(err);
  }
}
