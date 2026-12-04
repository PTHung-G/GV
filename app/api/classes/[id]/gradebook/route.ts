import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { query, queryOne } from '@/lib/server/db';
import { HttpError, jsonError, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type SessionRow = {
  id: string;
  title: string;
  status: string;
  created_at: Date;
  total_points: string | number | null;
};

type ScoreRow = {
  session_id: string;
  student_id: string | null;
  student_code: string | null;
  student_name: string | null;
  total_score: string | number | null;
  status: string;
};

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireDatabase();
    const user = await requireUser();
    const classId = (await params).id;

    const owns = await queryOne<{ id: string }>(
      `select id from classes where id = $1 and owner_id = $2`,
      [classId, user.id],
    );
    if (!owns) {
      throw new HttpError(404, 'Không tìm thấy lớp học.', 'class_not_found');
    }

    const sessionRows = await query<SessionRow>(
      `select gs.id, gs.title, gs.status, gs.created_at, rr.total_points
         from grading_sessions gs
         left join rubric_revisions rr on rr.id = gs.rubric_revision_id
        where gs.owner_id = $1 and gs.class_id = $2
        order by gs.created_at asc`,
      [user.id, classId],
    );

    const sessionIds = sessionRows.map((s) => s.id);
    const scoreRows = sessionIds.length
      ? await query<ScoreRow>(
          `select session_id, student_id, student_code, student_name, total_score, status
             from submissions
            where session_id = any($1::uuid[])
              and total_score is not null`,
          [sessionIds],
        )
      : [];

    return NextResponse.json(
      {
        sessions: sessionRows.map((s) => ({
          id: s.id,
          title: s.title,
          status: s.status,
          createdAt: s.created_at instanceof Date ? s.created_at.toISOString() : String(s.created_at),
          totalPoints: Number(s.total_points) || 10,
        })),
        scores: scoreRows.map((r) => ({
          sessionId: r.session_id,
          studentId: r.student_id,
          studentCode: r.student_code,
          studentName: r.student_name,
          totalScore: r.total_score !== null ? Number(r.total_score) : null,
          status: r.status,
        })),
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
