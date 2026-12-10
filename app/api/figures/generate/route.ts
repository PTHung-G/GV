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
import { HttpError, jsonError } from '@/lib/server/http';
import { enforceRateLimit } from '@/lib/server/rate-limit';
import { completeWithRetry, providerKind } from '@/lib/server/model';
import { sanitizeExamHtml } from '@/lib/html-sanitize';
import { figurePrefix, namespaceSvgIds } from '@/lib/server/latex';
import { solve, type FigureSpec } from '@/lib/geometry/spec';
import { sceneToSvg } from '@/lib/geometry/svg';
import { renderUniversalFigure, type UniversalFigureSpec } from '@/lib/geometry/universal-figure';
import { assertSufficientCredits, withAiUsageContext } from '@/lib/server/credits';
import { runAgentHarness } from '@/lib/server/agent-harness';
import { FIGURE_LABEL_GUIDE, getAgentSkill } from '@/lib/server/agent-skills';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SYSTEM = `[ai-figure-router] Bạn là chuyên gia dựng hình minh họa chuẩn học thuật cho mọi môn học (Toán 2D/3D, Vật lý, Hóa học, Sinh học, Địa lý, Thống kê, Văn/Sử/Anh).

CHỌN ĐÚNG ENGINE TỐI ƯU NHẤT CHO YÊU CẦU VÀ TRẢ VỀ DUY NHẤT 1 JSON HỢP LỆ (không markdown fence):
1. Toán hình học 2D chuẩn có sẵn ("semicircle-tangents", "circle-tangents", "triangle-right", "triangle-sides", "parabola"):
   {"kind":"semicircle-tangents","params":{"r":2.5,"angle":55,"showIJ":true},"caption":"Hình 1"}
2. Mọi hình Toán học phức tạp (hình phẳng 2D bất kỳ, hình không gian 3D Oxyz/hình chóp/lăng trụ, đồ thị hàm số, bảng giá trị): dùng "kind":"script" với JavaScript thuần chạy trên sandbox @mathigon/euclid:
   {"kind":"script","code":"const O = pt('O',0,0,'below'); const A = pt('A',-3,0,'below left'); ...","caption":"Hình 1"}
   Các hàm có sẵn trong sandbox:
   - Point, Line, Circle, Triangle, Polygon, intersections(a, b) (từ @mathigon/euclid)
   - pt(name, xOrPoint, y?, anchor?) | label(name, anchor, text?) | seg(a,b,...) | dashed(a,b,...)
   - circle(centerName, rOrThroughName) | rightAngle(at, from, to) | project3D(x,y,z)
   - axes(xMin, xMax) | plot(fn, xMin, xMax) | polyline([[x,y],...]) | deg(d)
   - ${FIGURE_LABEL_GUIDE}
3. Hóa học (công thức cấu tạo phân tử, mạch vòng, nhóm chức): dùng "kind":"chemistry" với SMILES chuẩn:
   {"kind":"chemistry","smiles":"CC(=O)O","caption":"Công thức axit axetic"}
4. Địa lý / Thống kê (biểu đồ cột, tròn, đường, miền): dùng "kind":"chart" với Vega-Lite JSON:
   {"kind":"chart","vegaLite":{"data":{"values":[...]},"mark":"bar","encoding":{...}},"caption":"Biểu đồ 1"}
5. Sinh học / Lịch sử / Văn / Quy trình / Sơ đồ tư duy: dùng "kind":"mermaid":
   {"kind":"mermaid","code":"graph TD\\nA[Quang hợp] --> B[Pha sáng]","caption":"Sơ đồ 1"}
6. Chỉ dùng "kind":"svg" cho hình vẽ tự do (mạch điện Vật lý, dụng cụ thí nghiệm, bảng biến thiên) khi 5 engine trên không phù hợp:
   {"kind":"svg","svg":"<svg xmlns=\\"http://www.w3.org/2000/svg\\" viewBox=\\"0 0 420 260\\" width=\\"420\\" height=\\"260\\">...</svg>","caption":"Hình 1"}`;

export async function POST(req: NextRequest) {
  try {
    let userId: string | null = null;
    if (isDatabaseConfigured()) {
      const user = await requireUser();
      userId = user.id;
      enforceRateLimit('figures-ai', user.id, 25, 60_000);
      await assertSufficientCredits(user.id, 'figure-gen', '/api/figures/generate');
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

    const renderSpecToSanitizedSvg = async (parsed: Record<string, unknown>): Promise<{ svg: string; caption: string }> => {
      const caption = typeof parsed.caption === 'string' ? parsed.caption.trim().slice(0, 80) : '';
      const kind = typeof parsed.kind === 'string' ? parsed.kind : '';
      let rawSvg = '';
      if (kind === 'script' || kind === 'chemistry' || kind === 'chart' || kind === 'mermaid') {
        rawSvg = await renderUniversalFigure(parsed as unknown as UniversalFigureSpec);
      } else if (
        kind === 'triangle-right' ||
        kind === 'triangle-sides' ||
        kind === 'circle-tangents' ||
        kind === 'semicircle-tangents' ||
        kind === 'parabola' ||
        kind === 'geometry-2d'
      ) {
        const paramsObj =
          parsed.params && typeof parsed.params === 'object' && !Array.isArray(parsed.params)
            ? (parsed.params as Record<string, unknown>)
            : parsed;
        rawSvg = sceneToSvg(solve({ kind, params: paramsObj, caption } as FigureSpec));
      } else if (typeof parsed.svg === 'string') {
        rawSvg = parsed.svg;
      } else if (
        parsed.params &&
        typeof parsed.params === 'object' &&
        typeof (parsed.params as Record<string, unknown>).svg === 'string'
      ) {
        rawSvg = String((parsed.params as Record<string, unknown>).svg);
      }
      if (!rawSvg || !/<svg\b/i.test(rawSvg)) {
        throw new Error('Không tìm thấy thẻ <svg>...</svg> hoặc đặc tả hình vẽ hợp lệ.');
      }
      const sanitized = sanitizeExamHtml(rawSvg, { renderMath: false });
      const svgMatch = sanitized.match(/<svg[\s\S]*?<\/svg>/i);
      if (!svgMatch) {
        throw new Error('Thẻ <svg> bị bộ lọc an toàn loại bỏ (tránh script/style/thuộc tính lạ).');
      }
      return { svg: namespaceSvgIds(svgMatch[0], figurePrefix()), caption };
    };

    let resultData: { svg: string; caption: string };
    try {
      const { result } = await withAiUsageContext(
        { userId, feature: 'figure-gen', endpoint: '/api/figures/generate', meta: { promptPreview: prompt.slice(0, 120) } },
        async () => {
          if (providerKind() === 'offline') {
            return completeWithRetry(
              {
                reasoning: 'fast',
                json: true,
                maxTokens: 4500,
                messages: [
                  { role: 'system', content: SYSTEM },
                  { role: 'user', content: userContent },
                ],
              },
              async (raw) => {
                const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```\s*$/i, '').trim();
                const start = cleaned.indexOf('{');
                const end = cleaned.lastIndexOf('}');
                const parsed = JSON.parse(start >= 0 && end > start ? cleaned.slice(start, end + 1) : cleaned) as Record<string, unknown>;
                return renderSpecToSanitizedSvg(parsed);
              },
              { maxRetries: 1 },
            );
          }

          const figSkill = getAgentSkill('figure_builder')?.instructions ?? '';
          const harness = await runAgentHarness<Record<string, unknown>>({
            rolePrompt: `${SYSTEM}\n\n${figSkill}`,
            goal: `${userContent}\n\nHãy dựng đặc tả hình, gọi tool verify_figure để kiểm tra render SVG thành công rồi mới trả action="final".`,
            finalSchemaDescription: '{"kind":"script|mermaid|chemistry|chart|svg|...","...":"...","caption":"Hình 1"}',
            includeBuiltinTools: ['verify_figure', 'load_skill'],
            maxSteps: 4,
            reasoning: 'fast',
            maxTokens: 4500,
            validateFinal: (payload) => {
              if (!payload || typeof payload !== 'object') throw new Error('Kết quả hình phải là JSON object.');
              return payload as Record<string, unknown>;
            },
          });
          const rendered = await renderSpecToSanitizedSvg(harness.result);
          return { result: rendered, model: harness.model };
        },
      );
      resultData = result;
    } catch (err) {
      if (err instanceof HttpError) return jsonError(err);
      return NextResponse.json(
        { error: 'AI chưa dựng được hình SVG hợp lệ. Thầy cô hãy mô tả cụ thể hơn rồi thử lại.' },
        { status: 502 },
      );
    }

    return NextResponse.json(resultData, { headers: { 'Cache-Control': 'no-store' } });
  } catch (err) {
    return jsonError(err);
  }
}
