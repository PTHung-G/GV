import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { query, queryOne } from '@/lib/server/db';
import {
  HttpError,
  jsonError,
  readJson,
  requireDatabase,
} from '@/lib/server/http';
import { matrixError, type MatrixTemplate } from '@/lib/exam-matrix';

export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    requireDatabase();
    const user = await requireUser();
    return NextResponse.json(
      await query(
        'select id,revision,matrix from exam_matrices where owner_id=$1 order by updated_at desc',
        [user.id],
      ),
      { headers: { 'Cache-Control': 'private, no-store' } },
    );
  } catch (e) {
    return jsonError(e);
  }
}
export async function PUT(req: Request) {
  try {
    requireDatabase();
    const user = await requireUser();
    const t = await readJson<MatrixTemplate & { ownerId: string }>(req);
    if (!t || t.ownerId !== user.id)
      throw new HttpError(
        409,
        'Tài khoản đang dùng đã thay đổi.',
        'owner_changed',
      );
    const error = matrixError(t.matrix);
    if (
      error ||
      !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(t.id) ||
      !Number.isSafeInteger(t.revision) ||
      t.revision < 0
    )
      throw new HttpError(
        400,
        error || 'Phiên bản ma trận không hợp lệ.',
        'invalid_matrix',
      );
    const args = [user.id, t.id, JSON.stringify(t.matrix)];
    const result =
      t.revision === 0
        ? await queryOne(
            'insert into exam_matrices(owner_id,id,matrix) values($1,$2,$3) on conflict do nothing returning id,revision,matrix',
            args,
          )
        : await queryOne(
            'update exam_matrices set matrix=$3, revision=revision+1, updated_at=now() where owner_id=$1 and id=$2 and revision=$4 returning id,revision,matrix',
            [...args, t.revision],
          );
    if (!result)
      throw new HttpError(
        409,
        'Ma trận đã thay đổi ở cửa sổ khác. Mở lại bản mới nhất trước khi lưu.',
        'matrix_conflict',
      );
    return NextResponse.json(result);
  } catch (e) {
    return jsonError(e);
  }
}
