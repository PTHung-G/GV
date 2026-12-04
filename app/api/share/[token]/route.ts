import { NextResponse } from 'next/server';
import { query, queryOne } from '@/lib/server/db';
import { splitEmbeddedAnswerKey } from '@/lib/exam-answer-split';
import { HttpError, jsonError, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type SharedDocJoinRow = {
  token: string;
  owner_id: string;
  doc_id: string;
  author_name: string;
  allow_clone: boolean;
  include_answer_key: boolean;
  views: number;
  created_at: Date;
  title: string;
  subject: string;
  grade: number | null;
  content: string;
  updated_at: Date;
};

type CommentRow = {
  id: string;
  author_name: string;
  question_ref: string;
  body: string;
  created_at: Date;
};

export async function GET(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    requireDatabase();
    const { token } = await params;
    if (!token || token.length < 12 || token.length > 64) {
      throw new HttpError(404, 'Liên kết chia sẻ không hợp lệ.', 'share_not_found');
    }

    const row = await queryOne<SharedDocJoinRow>(
      `select s.token, s.owner_id, s.doc_id, s.author_name, s.allow_clone,
              s.include_answer_key, s.views, s.created_at,
              d.title, d.subject, d.grade, d.content, d.updated_at
         from document_shares s
         join documents d on d.owner_id = s.owner_id and d.id = s.doc_id
        where s.token = $1 and s.revoked_at is null`,
      [token],
    );

    if (!row) {
      throw new HttpError(404, 'Liên kết chia sẻ không tồn tại hoặc đã bị tác giả thu hồi.', 'share_not_found');
    }

    const [answerKeyRow, comments] = await Promise.all([
      row.include_answer_key
        ? queryOne<{ title: string; content: string }>(
            `select title, content
               from documents
              where owner_id = $1 and parent_id = $2 and kind = 'answer-key'
              order by updated_at desc
              limit 1`,
            [row.owner_id, row.doc_id],
          )
        : Promise.resolve(null),
      query<CommentRow>(
        `select id, author_name, question_ref, body, created_at
           from document_share_comments
          where token = $1
          order by created_at asc`,
        [token],
      ),
    ]);

    void query(`update document_shares set views = views + 1 where token = $1`, [token]).catch(() => {});

    const cleanStudentHtml = splitEmbeddedAnswerKey(row.content).cleanExamHtml;

    return NextResponse.json(
      {
        share: {
          token: row.token,
          title: row.title,
          subject: row.subject,
          grade: row.grade,
          authorName: row.author_name,
          allowClone: row.allow_clone,
          includeAnswerKey: row.include_answer_key,
          views: Number(row.views) + 1,
          updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : String(row.updated_at),
          content: cleanStudentHtml,
          answerKeyContent: answerKeyRow?.content ?? null,
          comments: comments.map((c) => ({
            id: c.id,
            authorName: c.author_name,
            questionRef: c.question_ref,
            body: c.body,
            createdAt: c.created_at instanceof Date ? c.created_at.toISOString() : String(c.created_at),
          })),
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (error) {
    return jsonError(error);
  }
}
