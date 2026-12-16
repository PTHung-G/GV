/**
 * POST /api/grading/pairings/[code]/claim — the phone trades a code for access.
 *
 * The code is single-use and short-lived; claiming it sets a capture cookie
 * scoped to one grading session. No account is needed on the phone.
 */
import { NextResponse } from 'next/server';
import { createSession, setSessionCookie } from '@/lib/server/auth';
import { withTransaction } from '@/lib/server/db';
import { HttpError, jsonError, requireDatabase } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    requireDatabase();
    const ip =
      req.headers.get('cf-connecting-ip')?.trim() ||
      req.headers.get('x-real-ip')?.trim() ||
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown';
    enforceRateLimit('grading-pair-claim', `ip:${ip}`, 20, 60_000);
    const { code } = await params;
    const normalized = code.trim().toUpperCase();
    if (!normalized || normalized.length > 32) {
      throw new HttpError(410, 'Mã ghép không hợp lệ hoặc đã hết hạn.', 'pairing_invalid');
    }

    const claimed = await withTransaction(async (client) => {
      // Locking the row makes a double claim impossible even on a flaky network.
      const found = await client.query<{
        id: string;
        session_id: string;
        created_by: string;
        expires_at: Date;
        consumed_at: Date | null;
        revoked_at: Date | null;
      }>(
        `select id, session_id, created_by, expires_at, consumed_at, revoked_at
           from capture_pairings
          where code = $1
          for update`,
        [normalized],
      );

      const pairing = found.rows[0];
      if (!pairing || pairing.revoked_at || pairing.consumed_at || pairing.expires_at.getTime() < Date.now()) {
        throw new HttpError(410, 'Mã ghép không hợp lệ, đã dùng hoặc đã hết hạn.', 'pairing_invalid');
      }

      await client.query(`update capture_pairings set consumed_at = now() where id = $1`, [
        pairing.id,
      ]);

      return { sessionId: pairing.session_id, userId: pairing.created_by };
    });

    const token = await createSession(claimed.userId, 'capture', { sessionId: claimed.sessionId });
    await setSessionCookie(token, 'capture');

    return NextResponse.json({ success: true, sessionId: claimed.sessionId });
  } catch (error) {
    return jsonError(error);
  }
}
