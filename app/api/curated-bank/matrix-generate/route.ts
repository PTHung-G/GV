import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { generateExamFromCuratedMatrix, type MatrixSelection } from '@/lib/server/curated-bank';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    requireDatabase();
    const user = await requireUser();
    enforceRateLimit('curated-matrix-generate', user.id, 20, 60_000);
    const body = await readJson<{
      subjectSlug?: unknown;
      title?: unknown;
      selections?: unknown;
      questionUids?: unknown;
    }>(req);

    if (typeof body.subjectSlug !== 'string' || !body.subjectSlug.trim()) {
      return NextResponse.json({ error: 'Thiếu môn học cần tạo đề.' }, { status: 400 });
    }

    const rawSelections = Array.isArray(body.selections)
      ? (body.selections as MatrixSelection[]).slice(0, 25)
      : undefined;
    const totalRequested = (rawSelections ?? []).reduce(
      (sum, s) => sum + (Number.isFinite(Number(s?.count)) ? Math.max(0, Math.min(30, Math.floor(Number(s.count)))) : 0),
      0,
    );
    if (totalRequested > 120) {
      throw new HttpError(400, 'Mỗi lần tạo đề từ kho chỉ hỗ trợ tối đa 120 câu.', 'too_many_questions');
    }

    const result = await generateExamFromCuratedMatrix(user.id, {
      subjectSlug: body.subjectSlug.trim().slice(0, 80),
      title: typeof body.title === 'string' ? body.title : undefined,
      selections: rawSelections,
      questionUids: Array.isArray(body.questionUids)
        ? body.questionUids.filter((u): u is string => typeof u === 'string').slice(0, 120)
        : undefined,
    });

    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return jsonError(err);
  }
}
