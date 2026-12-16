import { revalidatePath } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, requireUser } from '@/lib/server/auth';
import { queryOne } from '@/lib/server/db';
import { getOwnerDocument } from '@/lib/server/documents-store';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { AVATAR_SWATCHES } from '@/lib/avatar-colors';
import { SUBJECTS } from '@/lib/site';
import { sanitizeExamHtml } from '@/lib/html-sanitize';
import { splitEmbeddedAnswerKey } from '@/lib/exam-answer-split';
import {
  extractPreviewLines,
  listAllCommunityExams,
  listSubmissionsByStatus,
  listUserSubmissions,
  slugifyVietnamese,
} from '@/lib/server/community-exams-store';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const mine = req.nextUrl.searchParams.get('mine') === '1';
    const statusParam = req.nextUrl.searchParams.get('status');

    if (mine) {
      requireDatabase();
      const user = await requireUser();
      const submissions = await listUserSubmissions(user.id);
      return NextResponse.json({ submissions }, { headers: { 'Cache-Control': 'no-store' } });
    }
    if (statusParam === 'pending' || statusParam === 'rejected' || statusParam === 'approved') {
      requireDatabase();
      await requireAdmin();
      const submissions = await listSubmissionsByStatus(statusParam);
      return NextResponse.json({ submissions }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const exams = await listAllCommunityExams();
    return NextResponse.json({ exams });
  } catch (error) {
    return jsonError(error);
  }
}

export async function POST(req: NextRequest) {
  try {
    requireDatabase();
    const user = await requireUser();
    enforceRateLimit('community-exams-publish', user.id, 15, 60_000);
    const body = await readJson<{
      docId?: string;
      title?: string;
      subject?: string;
      grade?: number | null;
      durationMinutes?: number;
      examStandard?: string;
      includeAnswerKey?: boolean;
    }>(req);

    const docId = typeof body?.docId === 'string' ? body.docId.trim() : '';
    if (!docId) throw new HttpError(400, 'Thiếu mã tài liệu.', 'missing_doc_id');

    const found = await getOwnerDocument(user.id, docId);
    if (!found || !found.document || typeof found.document !== 'object') {
      throw new HttpError(404, 'Không tìm thấy đề thi (hãy đợi đề lưu xong rồi thử lại).', 'document_not_found');
    }
    const doc = found.document as {
      title?: string;
      content?: string;
      subject?: string;
      grade?: number | null;
    };
    const rawContent = typeof doc.content === 'string' ? doc.content : '';
    if (rawContent.replace(/<[^>]+>/g, '').trim().length < 40) {
      throw new HttpError(400, 'Nội dung đề thi quá ngắn để đăng lên kho cộng đồng.', 'content_too_short');
    }

    const title = String(body.title ?? doc.title ?? '').trim().slice(0, 180) || 'Đề thi chia sẻ';
    const rawSubject = String(body.subject ?? doc.subject ?? 'khac').trim().slice(0, 60) || 'khac';
    const subject = SUBJECTS.some((s) => s.id === rawSubject) ? rawSubject : 'khac';
    const gradeRaw = body.grade ?? doc.grade ?? 0;
    const grade = Number.isInteger(Number(gradeRaw)) && Number(gradeRaw) >= 0 && Number(gradeRaw) <= 12
      ? Number(gradeRaw)
      : 0;
    const durationMinutes =
      typeof body.durationMinutes === 'number' && body.durationMinutes >= 5 && body.durationMinutes <= 240
        ? Math.round(body.durationMinutes)
        : 45;
    const examStandard = String(body.examStandard ?? '').trim().slice(0, 60);

    const split = splitEmbeddedAnswerKey(rawContent);
    const cleanContent = sanitizeExamHtml(split.cleanExamHtml, { renderMath: false });
    const { preview, questionCount } = extractPreviewLines(title, cleanContent);
    const status = user.role === 'admin' ? 'approved' : 'pending';

    // Update existing submission for the same (owner_id, source_doc_id) if one exists.
    const existing = await queryOne<{ id: string; slug: string }>(
      `select id, slug from community_exams where owner_id = $1 and source_doc_id = $2`,
      [user.id, docId],
    );

    if (existing) {
      const updated = await queryOne<{ id: string; slug: string; status: string }>(
        `update community_exams
         set title = $1, subject = $2, grade = $3, question_count = $4, duration_minutes = $5,
             exam_standard = $6, preview = $7::jsonb, content = $8, status = $9, reject_reason = '',
             updated_at = now()
         where id = $10
         returning id, slug, status`,
        [
          title,
          subject,
          grade,
          questionCount,
          durationMinutes,
          examStandard,
          JSON.stringify(preview),
          cleanContent,
          status,
          existing.id,
        ],
      );
      if (status === 'approved' && updated) {
        revalidatePath('/exams');
        revalidatePath(`/exams/${updated.slug}`);
        revalidatePath(`/exams/mon/${subject}`);
        if (grade >= 1 && grade <= 12) revalidatePath(`/exams/mon/${subject}/lop-${grade}`);
        revalidatePath('/sitemap.xml');
      }
      return NextResponse.json({ success: true, submission: updated });
    }

    const slug = slugifyVietnamese(title);
    const inserted = await queryOne<{ id: string; slug: string; status: string }>(
      `insert into community_exams
        (slug, owner_id, source_doc_id, author_name, author_color, title, subject, grade,
         question_count, duration_minutes, exam_standard, preview, content, status)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12::jsonb, $13, $14)
       returning id, slug, status`,
      [
        slug,
        user.id,
        docId,
        user.name || 'Giáo viên',
        user.avatarColor || AVATAR_SWATCHES[0].hex,
        title,
        subject,
        grade,
        questionCount,
        durationMinutes,
        examStandard,
        JSON.stringify(preview),
        cleanContent,
        status,
      ],
    );

    if (status === 'approved' && inserted) {
      revalidatePath('/exams');
      revalidatePath(`/exams/${inserted.slug}`);
      revalidatePath(`/exams/mon/${subject}`);
      if (grade >= 1 && grade <= 12) revalidatePath(`/exams/mon/${subject}/lop-${grade}`);
      revalidatePath('/sitemap.xml');
    }
    return NextResponse.json({ success: true, submission: inserted });
  } catch (error) {
    return jsonError(error);
  }
}
