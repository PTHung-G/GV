import { randomUUID } from 'node:crypto';
import { NextResponse } from 'next/server';
import type { ExamDoc } from '@/lib/docs-store';
import { requireUser } from '@/lib/server/auth';
import { queryOne } from '@/lib/server/db';
import { createDocumentPair } from '@/lib/server/documents-store';
import { HttpError, jsonError, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type ShareRow = {
  owner_id: string;
  doc_id: string;
  allow_clone: boolean;
  include_answer_key: boolean;
};

type SourceDocRow = {
  title: string;
  subject: string;
  grade: number | null;
  content: string;
  structure: ExamDoc['structure'] | null;
  answer_key_questions: ExamDoc['answerKeyQuestions'] | null;
  source_content_hash: string | null;
};

export async function POST(_req: Request, { params }: { params: Promise<{ token: string }> }) {
  try {
    requireDatabase();
    const user = await requireUser();
    const { token } = await params;

    const share = await queryOne<ShareRow>(
      `select owner_id, doc_id, allow_clone, include_answer_key
         from document_shares
        where token = $1 and revoked_at is null`,
      [token],
    );
    if (!share) {
      throw new HttpError(404, 'Liên kết chia sẻ không tồn tại hoặc đã bị thu hồi.', 'share_not_found');
    }
    if (!share.allow_clone) {
      throw new HttpError(403, 'Tác giả chỉ cho phép xem, không bật quyền nhân bản cho đề này.', 'clone_disabled');
    }

    const source = await queryOne<SourceDocRow>(
      `select title, subject, grade, content, structure, answer_key_questions, source_content_hash
         from documents
        where owner_id = $1 and id = $2`,
      [share.owner_id, share.doc_id],
    );
    if (!source) {
      throw new HttpError(404, 'Đề thi gốc không còn tồn tại.', 'document_not_found');
    }

    const now = new Date().toISOString();
    const newExamId = randomUUID();
    const docsToCreate: ExamDoc[] = [
      {
        id: newExamId,
        title: `${source.title} (bản sao)`,
        subject: source.subject,
        grade: source.grade,
        content: source.content,
        ...(source.structure ? { structure: source.structure } : {}),
        folder: 'Đề đồng nghiệp chia sẻ',
        createdAt: now,
        updatedAt: now,
      },
    ];

    if (share.include_answer_key) {
      const sourceKey = await queryOne<SourceDocRow>(
        `select title, subject, grade, content, structure, answer_key_questions, source_content_hash
           from documents
          where owner_id = $1 and parent_id = $2 and kind = 'answer-key'
          order by updated_at desc
          limit 1`,
        [share.owner_id, share.doc_id],
      );
      if (sourceKey) {
        docsToCreate.push({
          id: randomUUID(),
          kind: 'answer-key',
          parentId: newExamId,
          title: sourceKey.title,
          subject: sourceKey.subject,
          grade: sourceKey.grade,
          content: sourceKey.content,
          ...(sourceKey.answer_key_questions ? { answerKeyQuestions: sourceKey.answer_key_questions } : {}),
          ...(sourceKey.source_content_hash ? { sourceContentHash: sourceKey.source_content_hash } : {}),
          createdAt: now,
          updatedAt: now,
        });
      }
    }

    await createDocumentPair(user.id, docsToCreate);
    return NextResponse.json({ docId: newExamId }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
