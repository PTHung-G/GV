/**
 * AI Vector Figure Generator — POST /api/figures/generate
 *
 * Lets teachers describe any diagram in Vietnamese (3D geometry, function graphs,
 * variation tables, physics circuits, chemistry apparatus, bar/pie charts, etc.)
 * and returns a strictly sanitized, print-ready inline SVG.
 */
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { isDatabaseConfigured } from '@/lib/server/db';
import { jsonError } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { complete } from '@/lib/server/model';
import { sanitizeExamHtml } from '@/lib/html-sanitize';
import { figurePrefix, namespaceSvgIds } from '@/lib/server/latex';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SYSTEM = `[ai-figure-svg] Bạn là chuyên gia vẽ hình minh họa đề thi chuẩn in ấn A4 cho giáo viên Việt Nam (Toán học, Vật lý, Hóa học, Sinh học, Địa lý, Thống kê).

Nhiệm vụ: Tạo MỘT thẻ <svg> hoàn chỉnh, sắc nét, chuẩn học thuật từ mô tả của giáo viên.

QUY TẮC BẮT BUỘC:
1. CHỈ trả về JSON hợp lệ theo dạng: {"svg":"<svg ...>...</svg>","caption":"Hình ..."} — KHÔNG giải thích, KHÔNG markdown fence.
2. Thẻ <svg> phải có xmlns="http://www.w3.org/2000/svg", viewBox rõ ràng (ví dụ viewBox="0 0 420 280" hoặc tỷ lệ phù hợp, rộng 360–480, cao 200–340), width/height khớp tỷ lệ, role="img", aria-label mô tả ngắn hình vẽ.
3. Phong cách chuẩn đề thi in ấn trắng đen Việt Nam:
   - Nền trong suốt, nét vẽ chính màu đen đậm (stroke="currentColor" hoặc stroke="black"), stroke-width="1.5", fill="none" cho đường/đa giác.
   - Đường khuất (hình học không gian) hoặc đường gióng tọa độ dùng stroke="dimgray" stroke-dasharray="5 4" stroke-width="1.1".
   - Ký hiệu góc vuông vẽ ô vuông nhỏ 9×9px; mũi tên trục tọa độ / vectơ dùng <defs><marker id="arr" ...></marker></defs>.
   - Nhãn điểm toán học (A, B, C, S, O, x, y...) dùng font-family="'Times New Roman', Times, serif" font-size="15" font-style="italic" fill="currentColor"; nhãn số/chữ thường dùng font-style="normal".
   - Căn vị trí nhãn <text> cách nét vẽ 8–14px, TUYỆT ĐỐI KHÔNG để chữ đè lên đường thẳng, trục hay đè lên nhau.
   - Với đồ thị hàm số: vẽ đầy đủ trục Ox, Oy có mũi tên, gốc O, vạch chia + số trên trục, lưới nhẹ stroke="lightgray" nếu cần, điểm đặc biệt (đỉnh, cực trị, giao điểm) có chấm tròn nhỏ r="3" fill="currentColor".
   - Với hình học không gian (hình chóp, lăng trụ, hình trụ, nón, cầu): vẽ đúng phối cảnh trực giác (nét liền cho cạnh thấy, nét đứt cho cạnh khuất).
   - Với mạch điện Vật lý: dùng ký hiệu chuẩn SGK Việt Nam (điện trở hình chữ nhật, nguồn điện 2 vạch dài/ngắn, ampe kế (A), vôn kế (V), khóa K).
   - Với bảng biến thiên: vẽ khung bảng rõ ràng, mũi tên đi lên/xuống mượt mà, đủ hàng x, y', y.
4. TUYỆT ĐỐI KHÔNG dùng <script>, <foreignObject>, sự kiện on*, hay ảnh ngoài.`;

export async function POST(req: NextRequest) {
  try {
    if (isDatabaseConfigured()) {
      const user = await requireUser();
      enforceRateLimit('figures-ai', user.id, 25, 60_000);
    }

    let body: { prompt?: string; previousSvg?: string };
    try {
      body = (await req.json()) as typeof body;
    } catch {
      return NextResponse.json({ error: 'Dữ liệu gửi lên không hợp lệ.' }, { status: 400 });
    }

    const prompt = (body.prompt ?? '').trim();
    if (!prompt || prompt.length > 1500) {
      return NextResponse.json(
        { error: 'Hãy nhập mô tả hình vẽ (từ 1 đến 1.500 ký tự).' },
        { status: 400 },
      );
    }

    const userContent = body.previousSvg?.trim()
      ? `Yêu cầu chỉnh sửa hình hiện tại:\n${prompt}\n\n---\nSVG hiện tại:\n${body.previousSvg.slice(0, 12000)}`
      : `Vẽ hình minh họa cho đề thi theo mô tả sau:\n${prompt}`;

    const reply = await complete({
      reasoning: 'balanced',
      json: true,
      maxTokens: 4500,
      messages: [
        { role: 'system', content: SYSTEM },
        { role: 'user', content: userContent },
      ],
    });

    const rawText = reply.text.trim();
    let rawSvg = '';
    let caption = '';

    try {
      const cleaned = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```\s*$/i, '')
        .trim();
      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      const parsed = JSON.parse(start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned) as {
        svg?: unknown;
        caption?: unknown;
      };
      if (typeof parsed.svg === 'string') rawSvg = parsed.svg;
      if (typeof parsed.caption === 'string') caption = parsed.caption.trim().slice(0, 80);
    } catch {
      const svgMatch = rawText.match(/<svg[\s\S]*?<\/svg>/i);
      if (svgMatch) rawSvg = svgMatch[0];
    }

    if (!rawSvg || !/<svg\b/i.test(rawSvg)) {
      return NextResponse.json(
        { error: 'AI chưa dựng được hình SVG hợp lệ. Thầy cô hãy mô tả cụ thể hơn rồi thử lại.' },
        { status: 502 },
      );
    }

    const sanitized = sanitizeExamHtml(rawSvg, { renderMath: false });
    const svgMatch = sanitized.match(/<svg[\s\S]*?<\/svg>/i);
    if (!svgMatch) {
      return NextResponse.json(
        { error: 'Hình vẽ không vượt qua bộ lọc an toàn. Hãy thử mô tả khác.' },
        { status: 422 },
      );
    }

    const uniqueSvg = namespaceSvgIds(svgMatch[0], figurePrefix());
    return NextResponse.json(
      { svg: uniqueSvg, caption },
      { headers: { 'cache-control': 'no-store' } },
    );
  } catch (err) {
    return jsonError(err);
  }
}
