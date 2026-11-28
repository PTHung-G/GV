import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import { listRawEndpoints, toPublicEndpoint } from '@/lib/server/ai-router';
import {
  toPublicChannel,
  toPublicIncident,
  type AlertChannelRow,
  type AlertIncidentRow,
} from '@/lib/server/ai-alerts';
import { query } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    requireDatabase();
    await requireAdmin();

    const compact = req.nextUrl.searchParams.get('compact') === '1';

    const [rawEndpoints, incidents, channels] = await Promise.all([
      listRawEndpoints(false),
      query<AlertIncidentRow>(
        `select id, endpoint_id, endpoint_name, model_id, severity, kind,
                title, message, fallback_model, status, acknowledged_at, resolved_at, created_at
           from ai_alert_incidents
          order by
            case when status = 'open' then 0 when status = 'acknowledged' then 1 else 2 end asc,
            created_at desc
          limit $1`,
        [compact ? 10 : 35],
      ),
      compact
        ? Promise.resolve([] as AlertChannelRow[])
        : query<AlertChannelRow>(
            `select * from ai_alert_channels order by created_at asc`,
          ),
    ]);

    const endpoints = rawEndpoints.map(toPublicEndpoint);
    const enabled = endpoints.filter((e) => e.enabled);
    const unhealthyEndpoints = enabled
      .filter((e) => e.healthStatus !== 'healthy')
      .map((e) => ({
        id: e.id,
        name: e.name,
        modelId: e.modelId,
        healthStatus: e.healthStatus,
        consecutiveFailures: e.consecutiveFailures,
        failureThreshold: e.failureThreshold,
        cooldownRemainingSec: e.cooldownRemainingSec,
        isHalfOpenReady: e.isHalfOpenReady,
        lastError: e.lastError,
        lastErrorAt: e.lastErrorAt,
      }));

    const activeServing =
      enabled.find((e) => e.healthStatus !== 'open' || e.isHalfOpenReady) ?? null;
    const allDown = enabled.length > 0 && enabled.every((e) => e.healthStatus === 'open' && !e.isHalfOpenReady);

    const openIncidents = incidents.filter((i) => i.status === 'open');
    const criticalIncidents = openIncidents.filter((i) => i.severity === 'critical');
    const badgeCount = Math.max(openIncidents.length, unhealthyEndpoints.length);

    return NextResponse.json(
      {
        badgeCount,
        openCount: openIncidents.length,
        criticalCount: allDown ? Math.max(1, criticalIncidents.length) : criticalIncidents.length,
        allDown,
        activeServingName: activeServing ? `${activeServing.name} (${activeServing.modelId})` : null,
        unhealthyEndpoints,
        incidents: incidents.map(toPublicIncident),
        ...(compact ? {} : { channels: channels.map(toPublicChannel) }),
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
      action?: 'acknowledge' | 'acknowledge_all' | 'resolve';
      id?: string;
    }>(req);

    if (body.action === 'acknowledge_all') {
      await query(
        `update ai_alert_incidents
            set status = 'acknowledged',
                acknowledged_at = now(),
                acknowledged_by = $1
          where status = 'open'`,
        [admin.id],
      );
      return NextResponse.json({ success: true });
    }

    if (!body.id) {
      throw new HttpError(400, 'Thiếu mã cảnh báo.', 'missing_id');
    }

    if (body.action === 'acknowledge') {
      await query(
        `update ai_alert_incidents
            set status = 'acknowledged',
                acknowledged_at = now(),
                acknowledged_by = $2
          where id = $1 and status = 'open'`,
        [body.id, admin.id],
      );
      return NextResponse.json({ success: true });
    }

    if (body.action === 'resolve') {
      await query(
        `update ai_alert_incidents
            set status = 'resolved',
                resolved_at = now(),
                acknowledged_by = coalesce(acknowledged_by, $2)
          where id = $1`,
        [body.id, admin.id],
      );
      return NextResponse.json({ success: true });
    }

    throw new HttpError(400, 'Hành động không hợp lệ.', 'invalid_action');
  } catch (err) {
    return jsonError(err);
  }
}
