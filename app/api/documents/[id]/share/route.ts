import { randomBytes } from 'node:crypto';
import { NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { query, queryOne } from '@/lib/server/db';
import { getOwnerDocument } from '@/lib/server/documents-store';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ShareRow = {
  token: string;
  allow_clone: boolean;
  include_answer_key: boolean;
  views: number;
  created_at: Date;
};

type CommentRow = {
  id: string;
  author_name: string;
  question_ref: string;
  body: string;
  created_at: Date;
};

function serializeShare(row: ShareRow, comments: CommentRow[]) {
  return {
    token: row.token,
    allowClone: row.allow_clone,
    includeAnswerKey: row.include_answer_key,
    views: Number(row.views) || 0,
    createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : String(row.created_at),
    comments: comments.map((c) => ({
      id: c.id,
      authorName: c.author_name,
      questionRef: c.question_ref,
      body: c.body,
      createdAt: c.created_at instanceof Date ? c.created_at.toISOString() : String(c.created_at),
    })),
  };
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireDatabase();
    const user = await requireUser();
    const { id } = await params;

    const share = await queryOne<ShareRow>(
      `select token, allow_clone, include_answer_key, views, created_at
         from document_shares
        where owner_id = $1 and doc_id = $2 and revoked_at is null
        order by created_at desc
        limit 1`,
      [user.id, id],
    );
    if (!share) {
      return NextResponse.json({ share: null }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const comments = await query<CommentRow>(
      `select id, author_name, question_ref, body, created_at
         from document_share_comments
        where token = $1
        order by created_at asc`,
      [share.token],
    );
    return NextResponse.json({ share: serializeShare(share, comments) }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireDatabase();
    const user = await requireUser();
    const { id } = await params;
    const body = await readJson<{ allowClone?: boolean; includeAnswerKey?: boolean }>(req).catch(() => ({
      allowClone: true,
      includeAnswerKey: false,
    }));

    const found = await getOwnerDocument(user.id, id);
    if (!found) {
      throw new HttpError(404, 'Hãy chờ đề lưu lên tài khoản trước khi tạo link chia sẻ.', 'document_not_found');
    }
    const doc = found.document;
    const allowClone = body.allowClone !== false;
    const includeAnswerKey = Boolean(body.includeAnswerKey);

    const existing = await queryOne<ShareRow>(
      `select token, allow_clone, include_answer_key, views, created_at
         from document_shares
        where owner_id = $1 and doc_id = $2 and revoked_at is null
        order by created_at desc
        limit 1`,
      [user.id, id],
    );

    let saved: ShareRow | null;
    if (existing) {
      saved = await queryOne<ShareRow>(
        `update document_shares
            set title = $2,
                subject = $3,
                grade = $4,
                author_name = $5,
                allow_clone = $6,
                include_answer_key = $7,
                updated_at = now()
          where token = $1
          returning token, allow_clone, include_answer_key, views, created_at`,
        [existing.token, doc.title, doc.subject, doc.grade, user.name, allowClone, includeAnswerKey],
      );
    } else {
      const token = randomBytes(12).toString('base64url');
      saved = await queryOne<ShareRow>(
        `insert into document_shares (
           token, owner_id, doc_id, title, subject, grade, author_name, allow_clone, include_answer_key
         ) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         returning token, allow_clone, include_answer_key, views, created_at`,
        [token, user.id, id, doc.title, doc.subject, doc.grade, user.name, allowClone, includeAnswerKey],
      );
    }

    if (!saved) {
      throw new HttpError(500, 'Không tạo được liên kết chia sẻ.', 'share_create_failed');
    }

    const comments = await query<CommentRow>(
      `select id, author_name, question_ref, body, created_at
         from document_share_comments
        where token = $1
        order by created_at asc`,
      [saved.token],
    );

    return NextResponse.json({ share: serializeShare(saved, comments) });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    requireDatabase();
    const user = await requireUser();
    const { id } = await params;

    await query(
      `update document_shares
          set revoked_at = now(), updated_at = now()
        where owner_id = $1 and doc_id = $2 and revoked_at is null`,
      [user.id, id],
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    return jsonError(error);
  }
}
