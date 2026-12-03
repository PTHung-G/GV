import { NextRequest, NextResponse } from 'next/server';
import {
  FIRST_EXAM_REPORT_DEFAULT_DAYS,
  FIRST_EXAM_REPORT_WINDOWS,
  type FirstExamReport,
} from '@/lib/admin/first-exam-report';
import { requireAdmin } from '@/lib/server/auth';
import { queryOne } from '@/lib/server/db';
import { HttpError, jsonError, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const EVENT_MIGRATION = '0024_first_exam_events.sql';
const STALE_AFTER_HOURS = 24;
const NO_STORE = { 'Cache-Control': 'private, no-store' };

type ReportRow = {
  instrumentation_started_at: Date | null;
  cohort_started_at: Date;
  as_of: Date;
  teacher_signups: string;
  editor_opened: string;
  request_submitted: string;
  draft_ready: string;
  draft_applied: string;
  exam_downloaded: string;
  pending: string;
  stale: string;
};

export async function GET(req: NextRequest) {
  try {
    requireDatabase();
    await requireAdmin();

    const requestedDays = Number(req.nextUrl.searchParams.get('days'));
    const days = FIRST_EXAM_REPORT_WINDOWS.find((value) => value === requestedDays)
      ?? FIRST_EXAM_REPORT_DEFAULT_DAYS;

    // Measure all milestones in the same signup cohort, not as a strictly sequential funnel.
    // Collapse to one row per teacher, keeping teachers with no events in the denominator.
    const row = await queryOne<ReportRow>(`
      with report_clock as (
        select now() as as_of,
               (select applied_at from schema_migrations where name = $1) as instrumentation_started_at
      ), bounds as (
        select *, greatest(instrumentation_started_at, as_of - $2::int * interval '24 hours') as cohort_started_at
        from report_clock
      ), teacher_milestones as (
        select u.id,
               min(e.created_at) filter (where e.stage = 'editor_opened') as editor_opened,
               min(e.created_at) filter (where e.stage = 'request_submitted') as request_submitted,
               min(e.created_at) filter (where e.stage = 'draft_ready') as draft_ready,
               min(e.created_at) filter (where e.stage = 'draft_applied') as draft_applied,
               min(e.created_at) filter (where e.stage = 'exam_downloaded') as exam_downloaded
        from bounds b
        join users u on b.instrumentation_started_at is not null
                    and u.role = 'teacher'
                    and u.created_at >= b.cohort_started_at and u.created_at <= b.as_of
        left join first_exam_events e on e.user_id = u.id
                                     and e.created_at >= u.created_at and e.created_at <= b.as_of
        group by u.id
      )
      select b.*,
             count(t.id)::text as teacher_signups,
             count(t.editor_opened)::text as editor_opened,
             count(t.request_submitted)::text as request_submitted,
             count(t.draft_ready)::text as draft_ready,
             count(t.draft_applied)::text as draft_applied,
             count(t.exam_downloaded)::text as exam_downloaded,
             count(*) filter (where t.draft_ready is null and
               t.request_submitted > b.as_of - $3::int * interval '1 hour')::text as pending,
             count(*) filter (where t.draft_ready is null and
               t.request_submitted <= b.as_of - $3::int * interval '1 hour')::text as stale
      from bounds b left join teacher_milestones t on true
      group by b.as_of, b.instrumentation_started_at, b.cohort_started_at
    `, [EVENT_MIGRATION, days, STALE_AFTER_HOURS]);

    if (!row?.instrumentation_started_at) return notInstalled();

    const report: FirstExamReport = {
      days,
      instrumentationStartedAt: row.instrumentation_started_at.toISOString(),
      cohortStartedAt: row.cohort_started_at.toISOString(),
      asOf: row.as_of.toISOString(),
      teacherSignups: Number(row.teacher_signups),
      milestones: {
        editor_opened: Number(row.editor_opened),
        request_submitted: Number(row.request_submitted),
        draft_ready: Number(row.draft_ready),
        draft_applied: Number(row.draft_applied),
        exam_downloaded: Number(row.exam_downloaded),
      },
      requestsWithoutDraft: {
        staleAfterHours: STALE_AFTER_HOURS,
        pending: Number(row.pending),
        stale: Number(row.stale),
      },
    };
    return NextResponse.json(report, { headers: NO_STORE });
  } catch (error) {
    if (error && typeof error === 'object' && 'code' in error && error.code === '42P01') {
      return notInstalled();
    }
    const response = jsonError(error);
    response.headers.set('Cache-Control', NO_STORE['Cache-Control']);
    return response;
  }
}

function notInstalled() {
  const response = jsonError(new HttpError(
    503, 'Chưa cài đặt theo dõi đề thi đầu tiên. Vui lòng chạy migration.', 'first_exam_not_installed',
  ));
  response.headers.set('Cache-Control', NO_STORE['Cache-Control']);
  return response;
}
