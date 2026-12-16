import { NextResponse } from 'next/server';
import { jsonError } from '@/lib/server/http';
import { validateAuthRequest } from '@/lib/server/auth-input';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { claimReleasePairing } from '@/lib/exam-release/access';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request, { params }: { params: Promise<{ code: string }> }) {
  try {
    validateAuthRequest(req);
    const ip =
      req.headers.get('cf-connecting-ip')?.trim() ||
      req.headers.get('x-real-ip')?.trim() ||
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown';
    enforceRateLimit('release-pair-claim', `ip:${ip}`, 20, 60_000);
    return NextResponse.json(await claimReleasePairing((await params).code));
  } catch (e) {
    return jsonError(e);
  }
}
