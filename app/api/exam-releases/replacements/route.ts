import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { validateAuthRequest } from '@/lib/server/auth-input';
import { jsonError, readJson } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { suggestReleaseReplacements } from '@/lib/exam-release/suggest-replacements';
import type { ReleaseSuggestionRequest } from '@/lib/exam-release/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 95;

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    validateAuthRequest(req);
    enforceRateLimit('exam-release-replacements', user.id, 5, 60000);
    const input = await readJson<ReleaseSuggestionRequest>(req);
    return NextResponse.json(await suggestReleaseReplacements(user.id, input, req.signal));
  } catch (error) {
    return jsonError(error);
  }
}
