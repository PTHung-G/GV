/**
 * Exam OCR — POST /api/exam-image
 *
 * Original shape (js/16aj47n690ufs.js): `requestExamImage(payload, opts)` posts
 * to /api/exam-image and returns the parsed exam. Here the image is read by the
 * same vision model used for chat, so one provider serves both paths.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { isDatabaseConfigured } from '@/lib/server/db';
import { HttpError, jsonError } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { completeWithRetry, type ContentPart } from '@/lib/server/model';
import { assertSufficientCredits, withAiUsageContext } from '@/lib/server/credits';
import { errorBody, newRequestId } from '@/lib/server/chat-exam-types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const MAX_IMAGES = 6;
const VALID_MIME = /^image\/(png|jpeg|jpg|webp|gif)$/i;

const SYSTEM = `Bạn là bộ chuyển ảnh đề thi thành văn bản cho giáo viên Việt Nam.

Đọc ảnh và dựng lại đề dưới dạng HTML của một trang A4.
Quy tắc:
- Giữ nguyên chữ, số, dấu tiếng Việt, đơn vị như trong ảnh.
- <h1> cho tiêu đề đề, <h3> cho từng phần, <p><b>Câu n.</b> …</p> cho từng câu.
- Công thức toán viết bằng LaTeX trong $...$ (trong dòng) hoặc $$...$$ (riêng dòng).
- Đáp án A/B/C/D gom vào <div class="doc-grid"><div class="doc-grid-cell"><p>A. …</p></div>…</div>.
- Bảng dùng <table>. Chỗ không đọc được ghi <span>[không rõ]</span>.
- Chỉ trả JSON một dòng: {"content": "<html>", "warnings": ["..."]}
Không giải thích gì thêm ngoài JSON.`;

type ImagePayload = { data: string; mimeType?: string };

export async function POST(req: NextRequest) {
  const requestId = newRequestId();
  try {
    let userId: string | null = null;
    if (isDatabaseConfigured()) {
      const user = await requireUser();
      userId = user.id;
      enforceRateLimit('exam-image', user.id, 12, 60_000);
      await assertSufficientCredits(user.id, 'exam-image', '/api/exam-image');
    }

    let body: { images?: ImagePayload[]; image?: ImagePayload; subject?: string };
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        errorBody(400, 'Dữ liệu gửi lên không hợp lệ.', 'invalid_json', requestId),
        { status: 400 },
      );
    }

    const images = body.images ?? (body.image ? [body.image] : []);
    if (!images.length) {
      return NextResponse.json(
        errorBody(400, 'Chưa có ảnh nào để đọc.', 'no_images', requestId),
        { status: 400 },
      );
    }
    if (images.length > MAX_IMAGES) {
      return NextResponse.json(
        errorBody(400, `Chỉ hỗ trợ tối đa ${MAX_IMAGES} ảnh mỗi lần đọc.`, 'too_many_images', requestId),
        { status: 400 },
      );
    }

    // Vision payloads are large; cap them so one bad request cannot exhaust memory.
    const MAX_BYTES = 8 * 1024 * 1024;
    for (const img of images) {
      if (!img.data || typeof img.data !== 'string') {
        return NextResponse.json(
          errorBody(400, 'Ảnh không hợp lệ.', 'invalid_image', requestId),
          { status: 400 },
        );
      }
      if (img.mimeType && !VALID_MIME.test(img.mimeType.trim())) {
        return NextResponse.json(
          errorBody(400, 'Định dạng ảnh không được hỗ trợ.', 'invalid_mime', requestId),
          { status: 400 },
        );
      }
      if (img.data.length * 0.75 > MAX_BYTES) {
        return NextResponse.json(
          errorBody(413, 'Ảnh quá lớn. Hãy nén lại dưới 8MB.', 'image_too_large', requestId),
          { status: 413 },
        );
      }
    }

    const contentParts: ContentPart[] = [
      { type: 'text', text: 'Đọc đề thi trong ảnh và trả JSON theo đúng schema.' },
    ];
    for (const img of images) {
      const mime = img.mimeType && VALID_MIME.test(img.mimeType.trim()) ? img.mimeType.trim().toLowerCase() : 'image/png';
      contentParts.push({
        type: 'image_url',
        image_url: { url: `data:${mime};base64,${img.data}` },
      });
    }

    try {
      const { result: parsed, model } = await withAiUsageContext(
        { userId, feature: 'exam-image', endpoint: '/api/exam-image', meta: { imageCount: images.length } },
        () =>
          completeWithRetry(
        {
          signal: req.signal,
          json: true,
          maxTokens: 4000,
          messages: [
            { role: 'system', content: SYSTEM },
            { role: 'user', content: contentParts },
          ],
        },
        (text) => {
          const obj = parseJson(text);
          const content = typeof obj.content === 'string' ? obj.content : '';
          if (!content.trim()) {
            throw new Error('Trường "content" bị rỗng hoặc chưa trích xuất được nội dung từ ảnh.');
          }
          return { content, warnings: obj.warnings };
        },
        { maxRetries: 1, hint: 'Trả về JSON {"content":"<html đề thi>...","warnings":[]} với đầy đủ nội dung đọc từ ảnh.' },
      ),
      );

      const content = parsed.content;

      const warnings = Array.isArray(parsed.warnings)
        ? parsed.warnings.filter((w): w is string => typeof w === 'string')
        : [];

      return NextResponse.json({
        success: true,
        exam: { content },
        analysis: { documentType: 'exam', model, imageCount: images.length },
        warnings,
        model,
        requestId,
      });
    } catch (err) {
      if (err instanceof HttpError) return jsonError(err);
      return NextResponse.json(
        errorBody(502, 'Không đọc được ảnh lúc này. Hãy thử lại.', 'ocr_failed', requestId),
        { status: 502 },
      );
    }
  } catch (err) {
    return jsonError(err);
  }
}

function parseJson(text: string): Record<string, unknown> {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  const slice = start >= 0 && end > start ? text.slice(start, end + 1) : text;
  try {
    return JSON.parse(slice) as Record<string, unknown>;
  } catch {
    // Model answered with bare HTML instead of the wrapper — accept that too.
    return { content: text.replace(/^```(?:html)?\s*/i, '').replace(/```\s*$/, '').trim() };
  }
}
