import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import { toPublicChannel, type AlertChannelRow } from '@/lib/server/ai-alerts';
import { logAuditEvent } from '@/lib/server/credits';
import { queryOne } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_TRIGGERS = new Set(['circuit_open', 'all_models_down', 'recovered']);

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    requireDatabase();
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await readJson<{
      enabled?: boolean;
      name?: string;
      notifyOn?: string[];
      minIntervalSeconds?: number;
    }>(req);

    const existing = await queryOne<AlertChannelRow>(
      `select * from ai_alert_channels where id = $1`,
      [id],
    );
    if (!existing) throw new HttpError(404, 'Không tìm thấy kênh cảnh báo.', 'channel_not_found');

    const name =
      typeof body.name === 'string' && body.name.trim().length >= 2
        ? body.name.trim().slice(0, 80)
        : existing.name;
    const enabled = typeof body.enabled === 'boolean' ? body.enabled : existing.enabled;
    const notifyOn = Array.isArray(body.notifyOn)
      ? [...new Set(body.notifyOn.map((s) => String(s).trim()).filter((s) => VALID_TRIGGERS.has(s)))]
      : existing.notify_on;
    const minIntervalSeconds =
      typeof body.minIntervalSeconds === 'number' && Number.isFinite(body.minIntervalSeconds)
        ? Math.max(0, Math.min(3600, Math.round(body.minIntervalSeconds)))
        : existing.min_interval_seconds;

    const updated = await queryOne<AlertChannelRow>(
      `update ai_alert_channels
          set name = $2,
              enabled = $3,
              notify_on = $4,
              min_interval_seconds = $5,
              updated_at = now()
        where id = $1
        returning *`,
      [id, name, enabled, notifyOn.length ? notifyOn : existing.notify_on, minIntervalSeconds],
    );
    if (!updated) throw new HttpError(404, 'Không tìm thấy kênh cảnh báo.', 'channel_not_found');

    await logAuditEvent({
      actorId: admin.id,
      action: 'admin.alert_channel_update',
      targetType: 'ai_alert_channel',
      targetId: id,
      detail: { name, enabled },
    });

    return NextResponse.json({ channel: toPublicChannel(updated) });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    requireDatabase();
    const admin = await requireAdmin();
    const { id } = await context.params;

    const deleted = await queryOne<{ id: string; name: string; channel_type: string }>(
      `delete from ai_alert_channels where id = $1 returning id, name, channel_type`,
      [id],
    );
    if (!deleted) throw new HttpError(404, 'Không tìm thấy kênh cảnh báo.', 'channel_not_found');

    await logAuditEvent({
      actorId: admin.id,
      action: 'admin.alert_channel_delete',
      targetType: 'ai_alert_channel',
      targetId: id,
      detail: { name: deleted.name, channelType: deleted.channel_type },
    });

    return NextResponse.json({ success: true, id });
  } catch (err) {
    return jsonError(err);
  }
}
