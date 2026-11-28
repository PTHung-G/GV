import { NextResponse } from 'next/server';
import { ALLOWED_AVATAR_COLORS } from '@/lib/avatar-colors';
import { findUserById, requireUser, toUser } from '@/lib/server/auth';
import { logAuditEvent } from '@/lib/server/credits';
import { query } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(req: Request) {
  try {
    requireDatabase();
    const user = await requireUser();
    const body = await readJson<{
      name?: unknown;
      school?: unknown;
      subjectFocus?: unknown;
      phone?: unknown;
      avatarColor?: unknown;
    }>(req);

    const name = typeof body?.name === 'string' ? body.name.trim() : user.name;
    if (name.length < 2 || name.length > 80) {
      throw new HttpError(400, 'Họ và tên phải có từ 2 đến 80 ký tự.', 'invalid_name');
    }
    const school = typeof body?.school === 'string' ? body.school.trim().slice(0, 120) : user.school;
    const subjectFocus = typeof body?.subjectFocus === 'string' ? body.subjectFocus.trim().slice(0, 80) : user.subjectFocus;
    const phone = typeof body?.phone === 'string' ? body.phone.trim().slice(0, 30) : user.phone;
    const avatarColor =
      typeof body?.avatarColor === 'string' && ALLOWED_AVATAR_COLORS.has(body.avatarColor)
        ? body.avatarColor
        : user.avatarColor;

    await query(
      `update users
          set name = $2,
              school = $3,
              subject_focus = $4,
              phone = $5,
              avatar_color = $6,
              updated_at = now()
        where id = $1`,
      [user.id, name, school, subjectFocus, phone, avatarColor],
    );

    await logAuditEvent({
      userId: user.id,
      actorId: user.id,
      action: 'profile.update',
      targetType: 'user',
      targetId: user.id,
      detail: { name, school, subjectFocus },
    });

    const updated = await findUserById(user.id);
    if (!updated) throw new HttpError(404, 'Không tìm thấy tài khoản.', 'user_not_found');
    return NextResponse.json({ success: true, user: toUser(updated) });
  } catch (err) {
    return jsonError(err);
  }
}
