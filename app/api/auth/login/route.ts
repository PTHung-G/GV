import { NextResponse } from 'next/server';
import {
  createSession,
  findUserByEmail,
  findUserById,
  setSessionCookie,
  toUser,
  touchUserLogin,
  verifyPassword,
  sessionToken,
  revokeSession,
} from '@/lib/server/auth';
import { credentials, throttleAuth, validateAuthRequest } from '@/lib/server/auth-input';
import { logAuditEvent } from '@/lib/server/credits';
import { refreshMonthlyCredits } from '@/lib/server/credit-wallet';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';
import { extractRequestMeta, logUserActivity } from '@/lib/server/security-monitor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const DUMMY_HASH = `scrypt$${'00'.repeat(16)}$${'00'.repeat(64)}`;

export async function POST(req: Request) {
  const meta = extractRequestMeta(req);
  let attemptedEmail = '';
  try {
    requireDatabase();
    validateAuthRequest(req);
    const { email, password } = credentials(await readJson<unknown>(req));
    attemptedEmail = email;
    await throttleAuth('login', email);
    const row = await findUserByEmail(email);
    const valid = await verifyPassword(password, row?.password_hash ?? DUMMY_HASH);
    if (!row || !valid) throw new HttpError(401, 'Email hoặc mật khẩu không đúng.', 'bad_credentials');
    if (row.status === 'suspended') {
      throw new HttpError(403, 'Tài khoản này đang bị tạm khóa. Vui lòng liên hệ quản trị viên.', 'account_suspended');
    }
    const previous = await sessionToken();
    const token = await createSession(row.id);
    if (previous) await revokeSession(previous);
    await setSessionCookie(token);
    await touchUserLogin(row.id);
    await logAuditEvent({
      userId: row.id,
      actorId: row.id,
      action: 'auth.login',
      targetType: 'user',
      targetId: row.id,
      detail: { email: row.email },
      ip: meta.ip,
    });
    void logUserActivity({
      userId: row.id,
      ip: meta.ip,
      userAgent: meta.userAgent,
      action: 'auth.login',
      method: meta.method,
      path: meta.path,
      statusCode: 200,
      detail: { email: row.email },
    });
    const refreshed = await refreshMonthlyCredits(row.id) ? await findUserById(row.id) : row;
    return NextResponse.json({ success: true, user: toUser(refreshed ?? row) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const statusCode = error instanceof HttpError ? error.status : 500;
    void logUserActivity({
      ip: meta.ip,
      userAgent: meta.userAgent,
      action: 'auth.login_failed',
      method: meta.method,
      path: meta.path,
      statusCode,
      detail: { email: attemptedEmail },
    });
    return jsonError(error);
  }
}
