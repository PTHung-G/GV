import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { validateAuthRequest } from '@/lib/server/auth-input';
import { claimWelcomeCredits } from '@/lib/server/credit-wallet';
import { jsonError } from '@/lib/server/http';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    validateAuthRequest(req);
    const user = await requireUser();
    return NextResponse.json(await claimWelcomeCredits(user.id));
  } catch (error) {
    return jsonError(error);
  }
}
