import { NextResponse } from 'next/server';
import { bankUser, jsonError } from '@/lib/server/question-bank-http';
import { findSimilarPrivateQuestions } from '@/lib/server/question-bank-store';
import { readJson } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const user = await bankUser();
    const body = await readJson<{
      text?: unknown;
      query?: unknown;
      questionNumber?: unknown;
      excludeIds?: unknown;
      limit?: unknown;
    }>(req);

    const result = await findSimilarPrivateQuestions(user.id, {
      text: typeof body.text === 'string' ? body.text : undefined,
      query: typeof body.query === 'string' ? body.query : undefined,
      questionNumber: typeof body.questionNumber === 'number' ? body.questionNumber : 1,
      excludeIds: Array.isArray(body.excludeIds)
        ? body.excludeIds.filter((x): x is string => typeof x === 'string')
        : undefined,
      limit: typeof body.limit === 'number' ? body.limit : 10,
    });

    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return jsonError(err);
  }
}
