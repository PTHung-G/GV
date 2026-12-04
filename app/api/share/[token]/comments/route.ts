import { NextRequest, NextResponse } from 'next/server';
import { currentUser } from '@/lib/server/auth';
import { queryOne } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  try {
    requireDatabase();
    const { token } = await params;
    const user = await currentUser().catch(() => null);
    const ip =
      req.headers.get('x-real-ip') ||
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
      'unknown';
    enforceRateLimit('share-comment', user?.id ?? `ip:${ip}`, 15, 60_000);

    const share = await queryOne<{ token: string }>(
      `select token from document_shares where token = $1 and revoked_at is null`,
      [token],
    );
    if (!share) {
      throw new HttpError(404, 'Liên kết chia sẻ không tồn tại hoặc đã bị thu hồi.', 'share_not_found');
    }

    const body = await readJson<{ authorName?: string; questionRef?: string; body?: string }>(req);
    const text = (body.body ?? '').trim();
    const authorName = (user?.name || body.authorName || '').trim().slice(0, 80);
    const questionRef = (body.questionRef ?? '').trim().slice(0, 40);

    if (!authorName) {
      throw new HttpError(400, 'Vui lòng nhập tên thầy/cô trước khi gửi góp ý.', 'missing_author');
    }
    if (!text || text.length > 1000) {
      throw new HttpError(400, 'Nội dung góp ý phải từ 1 đến 1.000 ký tự.', 'invalid_comment');
    }

    const inserted = await queryOne<{
      id: string;
      author_name: string;
      question_ref: string;
      body: string;
      created_at: Date;
    }>(
      `insert into document_share_comments (token, author_name, question_ref, body)
       values ($1, $2, $3, $4)
       returning id, author_name, question_ref, body, created_at`,
      [token, authorName, questionRef, text],
    );

    if (!inserted) {
      throw new HttpError(500, 'Không lưu được góp ý.', 'comment_failed');
    }

    return NextResponse.json(
      {
        comment: {
          id: inserted.id,
          authorName: inserted.author_name,
          questionRef: inserted.question_ref,
          body: inserted.body,
          createdAt: inserted.created_at instanceof Date ? inserted.created_at.toISOString() : String(inserted.created_at),
        },
      },
      { status: 201 },
    );
  } catch (error) {
    return jsonError(error);
  }
}
