import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import { jsonError, readJson, requireDatabase } from '@/lib/server/http';
import {
  getSecurityMonitorData,
  updateSecurityAlertStatus,
  type SecurityAlertStatus,
} from '@/lib/server/security-monitor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    requireDatabase();
    await requireAdmin();
    const url = new URL(req.url);
    const ip = url.searchParams.get('ip') ?? undefined;
    const action = url.searchParams.get('action') ?? undefined;
    const statusRaw = url.searchParams.get('statusFilter');
    const statusFilter =
      statusRaw === 'errors' || statusRaw === 'blocked' ? statusRaw : 'all';
    const limit = Number(url.searchParams.get('limit') ?? 80) || 80;
    const data = await getSecurityMonitorData({ ip, action, statusFilter, limit });
    return NextResponse.json(data, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return jsonError(err);
  }
}

export async function PATCH(req: NextRequest) {
  try {
    requireDatabase();
    await requireAdmin();
    const body = await readJson<{ id?: string; status?: SecurityAlertStatus }>(req);
    const id = String(body.id ?? '').trim();
    const status = body.status;
    if (!id || (status !== 'open' && status !== 'acknowledged' && status !== 'resolved')) {
      return NextResponse.json({ error: 'Thiếu mã cảnh báo hoặc trạng thái không hợp lệ.' }, { status: 400 });
    }
    const ok = await updateSecurityAlertStatus(id, status);
    if (!ok) {
      return NextResponse.json({ error: 'Không tìm thấy cảnh báo.' }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    return jsonError(err);
  }
}
