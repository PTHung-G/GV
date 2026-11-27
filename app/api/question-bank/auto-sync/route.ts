import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { jsonError, readJson } from '@/lib/server/http';
import { autoSyncExamToBank } from '@/lib/server/question-bank-store';
import type { AnswerKeyQuestion } from '@/lib/grading/rubric';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await readJson<{
      docId?: unknown;
      title?: unknown;
      rawHtml?: unknown;
      answerKeyQuestions?: unknown;
    }>(req);

    if (typeof body.docId !== 'string' || typeof body.rawHtml !== 'string') {
      return NextResponse.json({ syncedCount: 0, skipped: true });
    }

    const result = await autoSyncExamToBank(user.id, {
      docId: body.docId,
      title: typeof body.title === 'string' ? body.title : 'Đề thi',
      rawHtml: body.rawHtml,
      answerKeyQuestions: Array.isArray(body.answerKeyQuestions)
        ? (body.answerKeyQuestions as AnswerKeyQuestion[])
        : undefined,
    });
    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return jsonError(err);
  }
}
