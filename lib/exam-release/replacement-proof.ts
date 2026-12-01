import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { sessionToken } from '@/lib/server/auth';
import { HttpError } from '@/lib/server/http';
import { validReleaseReplacement } from './replacement-content';
import type { ReleaseInput, ReleaseReplacement } from './types';

type ReplacementSource = Pick<ReleaseInput, 'sourceExamId' | 'content'>;

export async function releaseReplacementSigner(source: ReplacementSource) {
  const session = await sessionToken();
  if (!session) throw new HttpError(401, 'Hãy đăng nhập lại để tạo câu thay thế.', 'replacement_session_required');
  const revision = createHash('sha256').update(source.content).digest('hex');
  return (row: Omit<ReleaseReplacement, 'proof'>) =>
    createHmac('sha256', session).update(JSON.stringify([
      'release-question-v1', source.sourceExamId, revision, row.code, row.questionNo,
      row.mode, row.stem, row.options, row.answer, row.explanation, row.bankUid, row.note,
    ])).digest('base64url');
}

export async function verifyReleaseReplacementProofs(input: ReleaseInput) {
  if (input.replacements === undefined) return;
  if (!Array.isArray(input.replacements) || input.replacements.length > 2400)
    throw new HttpError(422, 'Danh sách câu thay thế không hợp lệ.', 'invalid_replacements');
  if (!input.replacements.length) return;
  const sign = await releaseReplacementSigner(input);
  for (const row of input.replacements) {
    if (!validReleaseReplacement(row) || !timingSafeEqual(Buffer.from(sign(row)), Buffer.from(row.proof))) {
      throw new HttpError(409, 'Câu thay thế đã thay đổi hoặc thuộc bản đề khác. Hãy tìm và duyệt lại.', 'stale_replacement');
    }
  }
}
