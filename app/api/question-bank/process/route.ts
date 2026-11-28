import { bankUser, bankBody, bankResponse, jsonError } from '@/lib/server/question-bank-http';
import { processBank } from '@/lib/server/question-bank-ai';
import { assertSufficientCredits, withAiUsageContext } from '@/lib/server/credits';
import { HttpError } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(req: Request) {
  try {
    const user = await bankUser();
    const body = await bankBody(req, user.id);
    if (body.kind !== 'extract' && body.kind !== 'organize') {
      throw new HttpError(400, 'Loại xử lý không hợp lệ.', 'invalid_kind');
    }
    await assertSufficientCredits(user.id, 'question-bank', '/api/question-bank/process');
    const result = await withAiUsageContext(
      {
        userId: user.id,
        feature: 'question-bank',
        endpoint: '/api/question-bank/process',
        meta: { kind: body.kind },
      },
      () =>
        processBank(
          user.id,
          body.kind as 'extract' | 'organize',
          typeof body.sourceId === 'string' ? body.sourceId : undefined,
          body.retry === true,
        ),
    );
    return bankResponse(result);
  } catch (e) {
    return jsonError(e);
  }
}
