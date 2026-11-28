import { NextResponse } from 'next/server';
import { jsonError, readJson } from '@/lib/server/http';
import { findSimilarCuratedQuestions } from '@/lib/server/curated-bank';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import type { CuratedQuestionType } from '@/lib/curated-bank/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  try {
    const ip =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      req.headers.get('x-real-ip')?.trim() ||
      'anon';
    enforceRateLimit('curated-bank-similar', ip, 45, 60_000);

    const body = await readJson<{
      uid?: unknown;
      text?: unknown;
      subjectHint?: unknown;
      gradeHint?: unknown;
      docTitle?: unknown;
      type?: unknown;
      difficultyMode?: unknown;
      excludeUids?: unknown;
      limit?: unknown;
    }>(req);

    const typeVal =
      body.type === 'mc' || body.type === 'ds' || body.type === 'p3' || body.type === 'essay'
        ? (body.type as CuratedQuestionType)
        : null;
    const diffMode =
      body.difficultyMode === 'same' ||
      body.difficultyMode === 'easier' ||
      body.difficultyMode === 'harder' ||
      body.difficultyMode === 'any'
        ? body.difficultyMode
        : 'same';

    const result = findSimilarCuratedQuestions({
      uid: typeof body.uid === 'string' ? body.uid : undefined,
      text: typeof body.text === 'string' ? body.text : undefined,
      subjectHint: typeof body.subjectHint === 'string' ? body.subjectHint : undefined,
      gradeHint: typeof body.gradeHint === 'number' ? body.gradeHint : null,
      docTitle: typeof body.docTitle === 'string' ? body.docTitle : undefined,
      type: typeVal,
      difficultyMode: diffMode,
      excludeUids: Array.isArray(body.excludeUids)
        ? body.excludeUids.filter((x): x is string => typeof x === 'string')
        : undefined,
      limit: typeof body.limit === 'number' ? body.limit : 6,
    });

    return NextResponse.json(result, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return jsonError(err);
  }
}
