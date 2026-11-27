import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { jsonError, readJson } from '@/lib/server/http';
import { generateExamFromCuratedMatrix, type MatrixSelection } from '@/lib/server/curated-bank';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    const body = await readJson<{
      subjectSlug?: unknown;
      title?: unknown;
      selections?: unknown;
      questionUids?: unknown;
    }>(req);

    if (typeof body.subjectSlug !== 'string' || !body.subjectSlug.trim()) {
      return NextResponse.json({ error: 'Thiếu môn học cần tạo đề.' }, { status: 400 });
    }

    const result = await generateExamFromCuratedMatrix(user.id, {
      subjectSlug: body.subjectSlug.trim(),
      title: typeof body.title === 'string' ? body.title : undefined,
      selections: Array.isArray(body.selections) ? (body.selections as MatrixSelection[]) : undefined,
      questionUids: Array.isArray(body.questionUids)
        ? body.questionUids.filter((u): u is string => typeof u === 'string')
        : undefined,
    });

    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return jsonError(err);
  }
}
