import { NextResponse } from 'next/server';
import { bankUser, bankResponse, jsonError } from '@/lib/server/question-bank-http';
import { readBank } from '@/lib/server/question-bank-store';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  try {
    const user = await bankUser();
    const envelope = await readBank(user.id);
    const url = new URL(req.url);
    if (url.searchParams.get('count') === '1') {
      return NextResponse.json(
        { count: envelope.bank.questions.length, revision: envelope.revision },
        { headers: { 'Cache-Control': 'no-store' } },
      );
    }
    return bankResponse(envelope);
  } catch (e) {
    return jsonError(e);
  }
}
