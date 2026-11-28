import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { findUserById, hashPassword, requireUser, sessionToken, verifyPassword } from '@/lib/server/auth';
import { logAuditEvent } from '@/lib/server/credits';
import { query } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    requireDatabase();
    const user = await requireUser();
    const body = await readJson<{ currentPassword?: unknown; newPassword?: unknown }>(req);
    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (newPassword.length < 8 || newPassword.length > 128) {
      throw new HttpError(400, 'Mật khẩu mới phải có từ 8 đến 128 ký tự.', 'weak_password');
    }

    const row = await findUserById(user.id);
    if (!row) throw new HttpError(404, 'Không tìm thấy tài khoản.', 'user_not_found');

    if (row.password_hash) {
      const ok = await verifyPassword(currentPassword, row.password_hash);
      if (!ok) {
        throw new HttpError(400, 'Mật khẩu hiện tại không đúng.', 'bad_current_password');
      }
    }

    const nextHash = await hashPassword(newPassword);
    await query(`update users set password_hash = $2, updated_at = now() where id = $1`, [user.id, nextHash]);

    const tok = await sessionToken();
    if (tok) {
      const keepHash = createHash('sha256').update(tok).digest('hex');
      await query(`delete from auth_sessions where user_id = $1 and token_hash <> $2`, [user.id, keepHash]);
    }

    await logAuditEvent({
      userId: user.id,
      actorId: user.id,
      action: 'password.change',
      targetType: 'user',
      targetId: user.id,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    return jsonError(err);
  }
}
