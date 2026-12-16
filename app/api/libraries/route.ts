import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { jsonError, readJson, requireDatabase } from '@/lib/server/http';
import {
  createUserLibraryFile,
  extractTextFromUploadedFile,
  getUserLibraryFileDetail,
  listUserLibraryFiles,
} from '@/lib/server/file-library';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import {
  enforceDailyQuota,
  extractRequestMeta,
  getPlanDailyQuotas,
  logUserActivity,
} from '@/lib/server/security-monitor';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    requireDatabase();
    const user = await requireUser();
    const url = new URL(req.url);
    const fileId = url.searchParams.get('fileId')?.trim();
    if (fileId) {
      const detail = await getUserLibraryFileDetail(user.id, fileId);
      if (!detail) {
        return NextResponse.json({ error: 'Không tìm thấy tài liệu.' }, { status: 404 });
      }
      return NextResponse.json({ file: detail }, { headers: { 'Cache-Control': 'no-store' } });
    }
    const q = url.searchParams.get('q') ?? undefined;
    const files = await listUserLibraryFiles(user.id, q);
    return NextResponse.json({ files }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return jsonError(err);
  }
}

export async function POST(req: NextRequest) {
  const meta = extractRequestMeta(req);
  let userId: string | null = null;
  try {
    requireDatabase();
    const user = await requireUser();
    userId = user.id;
    enforceRateLimit('user-library-upload', user.id, 30, 60_000);
    await enforceDailyQuota({
      scope: 'library_upload',
      actorKey: `user:${user.id}`,
      limit: getPlanDailyQuotas(user.plan).libraryUpload,
      label: 'tải tài liệu lên thư viện',
      ip: meta.ip,
      userId: user.id,
      path: meta.path,
    });

    const contentType = req.headers.get('content-type') ?? '';
    if (contentType.includes('multipart/form-data')) {
      const form = await req.formData();
      const file = form.get('file');
      if (!(file instanceof File)) {
        return NextResponse.json({ error: 'Thiếu tệp tải lên.' }, { status: 400 });
      }
      if (file.size > 20 * 1024 * 1024) {
        return NextResponse.json({ error: 'Tệp quá lớn (tối đa 20MB).' }, { status: 413 });
      }
      const buf = Buffer.from(await file.arrayBuffer());
      const { text, needsOcrFallback } = await extractTextFromUploadedFile(buf, file.name, file.type);
      if (!text.trim()) {
        return NextResponse.json(
          {
            error: needsOcrFallback
              ? 'File PDF này là bản scan ảnh không có lớp chữ. Thầy/cô hãy chụp ảnh dán vào khung chat để AI đọc OCR nhé.'
              : 'Không trích xuất được nội dung văn bản từ tệp này.',
          },
          { status: 422 },
        );
      }
      const titleRaw = String(form.get('title') ?? '').trim();
      const folder = String(form.get('folder') ?? 'Chung').trim();
      const subject = String(form.get('subject') ?? '').trim();
      const created = await createUserLibraryFile({
        ownerId: user.id,
        title: titleRaw || file.name.replace(/\.[^.]+$/, ''),
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        sizeBytes: buf.length,
        folder,
        subject,
        fullText: text,
      });
      return NextResponse.json({ file: created }, { status: 201 });
    }

    const body = await readJson<{
      title?: string;
      content?: string;
      folder?: string;
      subject?: string;
      fileName?: string;
    }>(req);
    const content = (body.content ?? '').trim();
    if (!content) {
      return NextResponse.json({ error: 'Nội dung tài liệu không được rỗng.' }, { status: 400 });
    }
    const title = (body.title ?? '').trim() || 'Tài liệu ghi chú';
    const created = await createUserLibraryFile({
      ownerId: user.id,
      title,
      fileName: body.fileName?.trim() || `${title}.txt`,
      mimeType: 'text/plain',
      sizeBytes: Buffer.byteLength(content, 'utf8'),
      folder: body.folder,
      subject: body.subject,
      fullText: content,
    });
    return NextResponse.json({ file: created }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
