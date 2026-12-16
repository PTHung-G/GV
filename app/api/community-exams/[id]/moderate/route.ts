import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import { queryOne } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireDatabase();
    await requireAdmin();
    const { id } = await params;
    const body = await readJson<{ status?: string; reason?: string }>(req);
    const status = body?.status;
    if (status !== 'approved' && status !== 'rejected') {
      throw new HttpError(400, 'Trạng thái duyệt không hợp lệ.', 'invalid_status');
    }
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 400) : '';
    const updated = await queryOne<{ id: string; slug: string; status: string }>(
      `update community_exams
       set status = $1, reject_reason = $2, updated_at = now()
       where id = $3
       returning id, slug, status`,
      [status, status === 'rejected' ? reason : '', id],
    );
    if (!updated) throw new HttpError(404, 'Không tìm thấy đề thi.', 'not_found');
    return NextResponse.json({ success: true, submission: updated });
  } catch (error) {
    return jsonError(error);
  }
}
