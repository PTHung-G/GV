import { requireUser } from '@/lib/server/auth';
import { validateAuthRequest } from '@/lib/server/auth-input';
import { query } from '@/lib/server/db';
import { HttpError, jsonError, readJson } from '@/lib/server/http';
import { FIRST_EXAM_STAGES, type FirstExamStage } from '@/lib/first-exam-events';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    validateAuthRequest(req);
    const user = await requireUser();
    const body = await readJson<{ stage?: unknown } | null>(req);
    const stage = body?.stage as FirstExamStage;
    if (!FIRST_EXAM_STAGES.includes(stage)) throw new HttpError(400, 'Mốc không hợp lệ.', 'invalid_stage');
    if (user.role === 'teacher') {
      await query(`INSERT INTO first_exam_events (user_id, stage)
        SELECT u.id, $2 FROM users u JOIN schema_migrations m ON m.name = '0024_first_exam_events.sql'
        WHERE u.id = $1 AND u.role = 'teacher' AND u.created_at >= m.applied_at
        ON CONFLICT (user_id, stage) DO NOTHING`, [user.id, stage]);
    }
    return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return jsonError(error); }
}
