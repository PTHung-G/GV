import { NextResponse } from 'next/server';
import { createHash } from 'node:crypto';
import { requireUser, sessionToken } from '@/lib/server/auth';
import { logAuditEvent } from '@/lib/server/credits';
import { query } from '@/lib/server/db';
import { jsonError, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function DELETE() {
  try {
    requireDatabase();
    const user = await requireUser();
    const tok = await sessionToken();
    const keepHash = tok ? createHash('sha256').update(tok).digest('hex') : '';
    const deleted = await query<{ token_hash: string }>(
      `delete from auth_sessions
        where user_id = $1 and token_hash <> $2
        returning token_hash`,
      [user.id, keepHash],
    );

    await logAuditEvent({
      userId: user.id,
      actorId: user.id,
      action: 'auth.revoke_other_sessions',
      targetType: 'user',
      targetId: user.id,
      detail: { revokedCount: deleted.length },
    });

    return NextResponse.json({ success: true, revokedCount: deleted.length });
  } catch (err) {
    return jsonError(err);
  }
}
