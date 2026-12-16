/**
 * POST /api/auth/logout — revoke the current session and clear the cookie.
 */
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { CAPTURE_COOKIE, clearCaptureCookie, clearSessionCookie, revokeSession, sessionToken } from '@/lib/server/auth';
import { RELEASE_COOKIE } from '@/lib/exam-release/access';
import { jsonError, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST() {
  try {
    requireDatabase();
    const token = await sessionToken();
    if (token) await revokeSession(token);
    const store = await cookies();
    const captureToken = store.get(CAPTURE_COOKIE)?.value;
    if (captureToken) await revokeSession(captureToken).catch(() => {});
    await clearSessionCookie();
    await clearCaptureCookie();
    store.set(RELEASE_COOKIE, '', { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 0 });
    return NextResponse.json({ success: true });
  } catch (error) {
    return jsonError(error);
  }
}
