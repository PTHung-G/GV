/**
 * Exam OCR — POST /api/exam-image
 *
 * Converts one or more exam page images (or rendered PDF pages from `/chuyen-doi`)
 * into clean, sanitized Vietnamese exam HTML with `$...$` / `$$...$$` LaTeX notation.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { isDatabaseConfigured } from '@/lib/server/db';
import { HttpError, jsonError } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { completeWithRetry, type ContentPart } from '@/lib/server/model';
import { assertSufficientCredits, withAiUsageContext } from '@/lib/server/credits';
import { errorBody, newRequestId } from '@/lib/server/chat-exam-types';
import { sanitizeExamHtml } from '@/lib/html-sanitize';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const MAX_IMAGES = 12;
const VALID_MIME = /^image\/(png|jpeg|jpg|webp|gif)$/i;

const SYSTEM = `Bạn là bộ chuyển ảnh đề thi thành văn bản chuẩn xác cho giáo viên Việt Nam.

Đọc ảnh và dựng lại đề dưới dạng HTML sạch của trang A4.
Quy tắc:
- Giữ nguyên chữ, số, dấu tiếng Việt, ký hiệu và đơn vị như trong ảnh.
- <h1> cho tiêu đề đề (nếu có), <h3> cho từng phần (PHẦN I, PHẦN II, PART A, PART B...), <p class="doc-question"><b>Câu n.</b> …</p> cho từng câu (nếu đề gốc dùng nhãn tiếng Anh như Question n: / PART A, giữ nguyên nhãn gốc, không dịch sang Câu).
- Giữ nguyên định dạng gạch chân bằng thẻ <u>...</u> (rất quan trọng với câu phát âm/tìm lỗi sai Tiếng Anh, ví dụ play<u>ed</u>), giữ nguyên chỗ trống điền khuyết như (1) _____ hoặc ..., và KHÔNG bọc ký hiệu tiền tệ (ví dụ $15) vào công thức LaTeX.
- Nếu là trang đầu và có khung tiêu đề 2 cột (Sở/Trường bên trái, Tên kỳ thi/Môn/Mã đề bên phải), dùng:
  <div class="doc-header"><div class="doc-header-col">...</div><div class="doc-header-col">...</div></div> (mã đề bọc <span class="doc-boxed">Mã đề: ...</span>).
- Công thức toán/lý/hóa viết bằng LaTeX trong $...$ (trong dòng) hoặc $$...$$ (riêng dòng). Phản ứng hóa học dùng $\\mathrm{...}$ hoặc $\\ce{...}$.
- Đáp án trắc nghiệm A/B/C/D gom vào <div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> …</p></div>…</div>.
- Câu Đúng/Sai gom các ý a), b), c), d) vào <div class="doc-tf-list"><p>a) …</p>…</div>.
- Bảng số liệu dùng <table><tbody><tr>...</tr></tbody></table> (giữ colspan/rowspan nếu có).
- Nếu trong câu có HÌNH VẼ (hình học, đồ thị, bảng biến thiên, mạch điện, sơ đồ, tranh minh họa), KHÔNG bỏ qua — hãy chèn placeholder ngay vị trí đó:
  <figure class="doc-figure" data-needs-figure="true"><figcaption>[Hình minh họa: mô tả ngắn gọn và chính xác các điểm/trục/số liệu trong hình]</figcaption></figure>
- Chỗ chữ mờ không đọc được ghi <span>[không rõ]</span>.
- Chỉ trả JSON hợp lệ một dòng: {"content": "<html>", "warnings": ["..."]}
Không giải thích gì thêm ngoài JSON.`;

type ImagePayload = { data: string; mimeType?: string };

export async function POST(req: NextRequest) {
  const requestId = newRequestId();
  try {
    let userId: string | null = null;
    if (isDatabaseConfigured()) {
      const user = await requireUser();
      userId = user.id;
      enforceRateLimit('exam-image', user.id, 40, 60_000);
      await assertSufficientCredits(user.id, 'exam-image', '/api/exam-image');
    }

    let body: {
      images?: ImagePayload[];
      image?: ImagePayload;
      subject?: string;
      pageIndex?: number;
      totalPages?: number;
    };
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
        errorBody(
          400,
          `Mỗi lượt chỉ gửi tối đa ${MAX_IMAGES} ảnh. Với đề dài, hãy dùng trang Chuyển đổi (/chuyen-doi) để tách từng trang.`,
          'too_many_images',
          requestId,
        ),
        { status: 400 },
      );
    }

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

    const subjectHint =
      typeof body.subject === 'string' && body.subject.trim()
        ? ` Môn học của đề: ${body.subject.trim().slice(0, 60)}.`
        : '';
    const pageIndex =
      typeof body.pageIndex === 'number' && Number.isInteger(body.pageIndex) && body.pageIndex > 0
        ? body.pageIndex
        : null;
    const totalPages =
      typeof body.totalPages === 'number' && Number.isInteger(body.totalPages) && body.totalPages > 0
        ? body.totalPages
        : null;
    const pageHint =
      pageIndex && totalPages
        ? pageIndex > 1
          ? ` Đây là trang ${pageIndex}/${totalPages} (không lặp lại khung tiêu đề trang 1, bỏ dòng số trang cuối trang).`
          : ` Đây là trang ${pageIndex}/${totalPages} (bỏ dòng số trang cuối trang).`
        : '';

    const contentParts: ContentPart[] = [
      {
        type: 'text',
        text: `Đọc đề thi trong ${images.length} ảnh theo đúng thứ tự và trả JSON theo đúng schema.${subjectHint}${pageHint}`,
      },
    ];
    for (const img of images) {
      const mime =
        img.mimeType && VALID_MIME.test(img.mimeType.trim())
          ? img.mimeType.trim().toLowerCase()
          : 'image/png';
      contentParts.push({
        type: 'image_url',
        image_url: { url: `data:${mime};base64,${img.data}` },
      });
    }

    // Scale output budget with number of pages so multi-page payloads don't truncate mid-exam.
    const maxTokens = Math.min(12000, Math.max(6000, images.length * 3600));

    try {
      const { result: parsed, model } = await withAiUsageContext(
        {
          userId,
          feature: 'exam-image',
          endpoint: '/api/exam-image',
          meta: { imageCount: images.length, pageIndex, totalPages },
        },
        () =>
          completeWithRetry(
            {
              signal: req.signal,
              json: true,
              maxTokens,
              messages: [
                { role: 'system', content: SYSTEM },
                { role: 'user', content: contentParts },
              ],
            },
            (text) => {
              const { obj, truncated } = parseJson(text);
              const content = typeof obj.content === 'string' ? obj.content : '';
              if (!content.trim()) {
                throw new Error(
                  'Trường "content" bị rỗng hoặc chưa trích xuất được nội dung từ ảnh.',
                );
              }
              return { content, warnings: obj.warnings, truncated };
            },
            {
              maxRetries: 1,
              hint: 'Trả về JSON {"content":"<html đề thi>...","warnings":[]} với đầy đủ nội dung đọc từ ảnh.',
            },
          ),
      );

      const content = sanitizeExamHtml(parsed.content, { renderMath: false });
      const warnings = Array.isArray(parsed.warnings)
        ? parsed.warnings.filter((w): w is string => typeof w === 'string' && w.trim().length > 0)
        : [];
      if (parsed.truncated) {
        warnings.push(
          'Nội dung trang khá dài và có thể bị cắt bớt ở cuối. Hãy kiểm tra hoặc quét riêng trang này.',
        );
      }

      return NextResponse.json({
        success: true,
        exam: { content },
        analysis: { documentType: 'exam', model, imageCount: images.length, pageIndex, totalPages },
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

function parseJson(text: string): { obj: Record<string, unknown>; truncated: boolean } {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  const slice = start >= 0 && end > start ? text.slice(start, end + 1) : text;
  try {
    return { obj: JSON.parse(slice) as Record<string, unknown>, truncated: false };
  } catch {
    const cleaned = text.replace(/^```(?:json|html)?\s*/i, '').replace(/```\s*$/, '').trim();
    // Try salvaging truncated JSON `"content": "..."` string when output hit token cap.
    const partial = /"content"\s*:\s*"([\s\S]+)$/.exec(cleaned);
    if (partial) {
      const salvaged = partial[1]
        .replace(/"\s*,?\s*"warnings"[\s\S]*$/, '')
        .replace(/"\s*\}?\s*$/, '')
        .replace(/\\n/g, '\n')
        .replace(/\\"/g, '"')
        .replace(/\\\\/g, '\\');
      return { obj: { content: salvaged }, truncated: true };
    }
    return { obj: { content: cleaned }, truncated: start >= 0 && end < start };
  }
}
