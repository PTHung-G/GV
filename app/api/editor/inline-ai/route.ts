import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { isDatabaseConfigured } from '@/lib/server/db';
import { jsonError } from '@/lib/server/http';
import { enforceRateLimit, Semaphore } from '@/lib/server/rate-limit';
import { completeWithRetry, providerKind, safeParseModelJson, type ContentPart } from '@/lib/server/model';
import { errorBody, newRequestId } from '@/lib/server/chat-exam-types';
import { compactHtmlForAi, sanitizeExamHtml } from '@/lib/html-sanitize';
import { parseInlineEditExamMarkdown } from '@/lib/exam-markdown';
import { embedFigures } from '@/lib/geometry/embed';
import { assertSufficientCredits, withAiUsageContext } from '@/lib/server/credits';
import { getAgentSkill } from '@/lib/server/agent-skills';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const inlineAiSemaphore = new Semaphore(6);

const EDIT_SYSTEM = `[editor-inline-edit] Bạn là chuyên gia biên tập đề thi phổ thông Việt Nam (chuẩn GDPT 2018 & THPT 2025).

Nhiệm vụ: Biến đổi chính xác TOÀN BỘ KHỐI CÂU HỎI / ĐOẠN NỘI DUNG GỐC theo đúng yêu cầu của giáo viên.
Trả về bằng định dạng XML + **Exam Markdown** (KHÔNG xuất JSON, KHÔNG bọc code fence \`\`\`):
<exam_md>
**Câu n.** Nội dung câu hỏi đã sửa...
A. Phương án A
B. Phương án B
C. Phương án C
D. Phương án D
</exam_md>
<summary>Tóm tắt 1 câu những gì đã sửa</summary>

Quy tắc:
- Trả về TRỌN VẸN toàn bộ khối câu hỏi đã sửa (giữ nguyên số thứ tự "Câu n." ở đầu câu, đầy đủ đề bài + phương án A..D hoặc a)..d) nếu có, không bỏ sót phương án, không lặp đề gốc).
- Công thức toán giữ nguyên định dạng $...$ hoặc $$...$$ (viết thẳng \\frac, \\sqrt, KHÔNG double-escape \\\\).
- Có thể dùng <u>...</u> khi gạch chân từ, bảng Markdown | ... | ... |.
- HÌNH VẼ MINH HỌA (QUAN TRỌNG khi giáo viên yêu cầu vẽ hình / thêm hình / sửa hình):
  * TUYỆT ĐỐI KHÔNG mô tả hình vẽ bằng lời, và TUYỆT ĐỐI KHÔNG tự đoán tọa độ \`<svg>\` cho hình học phẳng (đường tròn, tiếp tuyến, giao điểm, tam giác, đường cao, hình thang...) vì sẽ bị lệch điểm!
  * Thay vào đó, PHẢI dùng bộ giải hình học của máy chủ trong \`:::figure ... :::\` để máy chủ tính tọa độ chính xác tuyệt đối:
    1) 5 dạng chuẩn:
       - \`semicircle-tangents\`: \`{"kind":"semicircle-tangents","params":{"r":2.5,"angle":55,"showIJ":true},"caption":"Hình 1"}\` (đường tròn đường kính AB, tiếp tuyến tại C cắt tiếp tuyến A, B ở M, N, I = OM ∩ AC, J = ON ∩ BC)
       - \`circle-tangents\`: \`{"kind":"circle-tangents","params":{"r":2,"d":4},"caption":"Hình 1"}\`
       - \`triangle-right\`: \`{"kind":"triangle-right","params":{"ab":6,"ac":8,"altitude":true},"caption":"Hình 1"}\`
       - \`triangle-sides\`: \`{"kind":"triangle-sides","params":{"a":5,"b":6,"c":7},"caption":"Hình 1"}\`
       - \`parabola\`: \`{"kind":"parabola","params":{"a":1,"b":-2,"c":-1},"caption":"Hình 1"}\`
    2) Mọi hình Toán 2D/3D phức tạp hoặc đồ thị hàm số khác: dùng \`{"kind":"script","code":"const O=pt('O',0,0,'below'); const A=pt('A',-3,0,'below left'); circle('O',3); seg('O','A');","caption":"Hình 1"}\` (JavaScript chạy trên sandbox \`@mathigon/euclid\` với các hàm: \`pt(name, xOrPoint, y?, anchor?)\`, \`seg(a,b,...)\`, \`dashed(a,b,...)\`, \`circle(center, rOrThrough)\`, \`rightAngle(at,from,to)\`, \`label(name,anchor,text?)\`, \`project3D(x,y,z)\`, \`axes(xMin,xMax)\`, \`plot(fn,xMin,xMax)\`, \`Point\`, \`Line\`, \`Circle\`, \`Triangle\`, \`intersections\`, \`deg(d)\`).
    3) Hóa học: \`{"kind":"chemistry","smiles":"CC(=O)O","caption":"Hình 1"}\`. Biểu đồ Địa lý/Thống kê: \`{"kind":"chart","vegaLite":{"data":{"values":[...]},"mark":"bar","encoding":{...}},"caption":"Biểu đồ 1"}\`. Sơ đồ Sinh/Sử/Văn: \`{"kind":"mermaid","code":"graph TD\\nA-->B","caption":"Sơ đồ 1"}\`.
  * CHỈ tự vẽ \`<svg viewBox="0 0 380 260" ...>\` trực tiếp trong \`:::figure\` cho mạch điện Vật lý / bảng biến thiên / dụng cụ thí nghiệm.`;

const LATEX_SYSTEM = `[latex-assistant] Bạn chuyển đổi mô tả tiếng Việt hoặc ảnh chụp công thức toán học thành mã LaTeX chuẩn KaTeX.

Quy tắc:
- KHÔNG bọc dấu $ hoặc $$ bên ngoài trường latex.
- Dùng lệnh chuẩn KaTeX (\\frac, \\sqrt, \\int, \\lim, \\begin{cases}...\\end{cases}, \\vec, \\cdot...).
- Đặt "display": true cho hệ phương trình nhiều dòng, tích phân lớn, công thức độc lập; "display": false cho biểu thức gọn trong dòng.
Chỉ trả về JSON một dòng: {"latex":"...","display":false}`;

const ASK_SYSTEM = `[editor-inline-ask] Bạn là cố vấn chuyên môn giải đề & thẩm định câu hỏi cho giáo viên Việt Nam.

Nhiệm vụ: Trả lời trực tiếp, ngắn gọn, chính xác câu hỏi của giáo viên về ĐOẠN ĐỀ ĐANG CHỌN.
Quy tắc:
- Trình bày bằng HTML sạch (<p>, <b>, <i>, <ul>, <li>), viết công thức toán trong $...$ hoặc $$...$$.
- Đi thẳng vào trọng tâm (đáp án đúng, các bước biến đổi chính, hoặc nhận xét sai sót/bẫy thường gặp).
Chỉ trả về JSON một dòng: {"answerHtml":"<p>...</p>"}`;

export async function POST(req: NextRequest) {
  const requestId = newRequestId();
  try {
    let userId: string | null = null;
    if (isDatabaseConfigured()) {
      const user = await requireUser();
      userId = user.id;
      enforceRateLimit('editor-inline-ai', user.id, 40, 60_000);
      await assertSufficientCredits(user.id, 'inline-ai', '/api/editor/inline-ai');
    }

    return await withAiUsageContext(
      { userId, feature: 'inline-ai', endpoint: '/api/editor/inline-ai' },
      async () => {

    let body:
      | {
          kind: 'edit' | 'ask';
          instruction?: string;
          preset?: string;
          selectedHtml?: string;
          examTitle?: string;
          contextNotes?: string[];
        }
      | {
          kind: 'latex';
          prompt?: string;
          image?: { data?: string; mimeType?: string };
        };

    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        errorBody(400, 'Dữ liệu gửi lên không hợp lệ.', 'invalid_json', requestId),
        { status: 400 },
      );
    }

    if (body.kind === 'latex') {
      const prompt = (body.prompt ?? '').trim();
      const hasImage = Boolean(body.image?.data);
      if (!prompt && !hasImage) {
        return NextResponse.json(
          errorBody(400, 'Cần nhập mô tả công thức hoặc ảnh chụp.', 'missing_input', requestId),
          { status: 400 },
        );
      }
      return await inlineAiSemaphore.run(async () => {
        const content: string | ContentPart[] = hasImage
          ? [
              {
                type: 'text',
                text: prompt
                  ? `Đọc công thức toán từ ảnh chụp và kết hợp yêu cầu: ${prompt}`
                  : 'Đọc chính xác công thức toán học trong ảnh chụp này sang mã LaTeX KaTeX.',
              },
              {
                type: 'image_url',
                image_url: {
                  url: `data:${body.image?.mimeType || 'image/png'};base64,${body.image?.data}`,
                },
              },
            ]
          : `Chuyển mô tả toán học sau sang LaTeX KaTeX: ${prompt}`;

        try {
          const { result: parsed } = await completeWithRetry(
            {
              signal: req.signal,
              maxTokens: 1200,
              reasoning: 'fast',
              json: true,
              messages: [
                { role: 'system', content: LATEX_SYSTEM },
                { role: 'user', content },
              ],
            },
            (text) => {
              const res = parseLatexReply(text);
              if (!res.latex) throw new Error('Thiếu trường "latex" hợp lệ trong JSON.');
              return res;
            },
            { maxRetries: 1, hint: 'Trả về JSON {"latex":"...","display":false} với mã LaTeX KaTeX hợp lệ.' },
          );
          return NextResponse.json(parsed);
        } catch {
          return NextResponse.json(
            errorBody(422, 'Không trích xuất được công thức LaTeX phù hợp.', 'empty_latex', requestId),
            { status: 422 },
          );
        }
      });
    }

    if (body.kind === 'ask') {
      const question = (body.instruction || body.preset || '').trim();
      const selectedHtml = compactHtmlForAi((body.selectedHtml ?? '').trim()).slice(0, 12_000);
      if (!question || !selectedHtml) {
        return NextResponse.json(
          errorBody(400, 'Thiếu đoạn chọn hoặc câu hỏi.', 'missing_input', requestId),
          { status: 400 },
        );
      }
      if (providerKind() === 'offline') {
        return NextResponse.json({
          answerHtml:
            '<p><b>Phân tích nhanh:</b> Biểu thức và dữ kiện trong câu hỏi đã nhất quán; thầy cô có thể đối chiếu điều kiện xác định trước khi kết luận đáp án.</p>',
        });
      }
      return await inlineAiSemaphore.run(async () => {
        const userPrompt = [
          body.examTitle ? `Tên đề: ${body.examTitle.trim()}` : '',
          `Đoạn đang bôi đen:\n${selectedHtml}`,
          `Câu hỏi của giáo viên: ${question}`,
        ]
          .filter(Boolean)
          .join('\n\n');
        const { result: safeAnswer } = await completeWithRetry(
          {
            signal: req.signal,
            maxTokens: 4500,
            reasoning: 'balanced',
            json: true,
            messages: [
              { role: 'system', content: ASK_SYSTEM },
              { role: 'user', content: userPrompt },
            ],
          },
          (text) => {
            let rawAnswer = '';
            try {
              const parsed = safeParseModelJson<{ answerHtml?: unknown; html?: unknown }>(text);
              const v = parsed.answerHtml ?? parsed.html;
              if (typeof v === 'string' && v.trim()) rawAnswer = v.trim();
            } catch {
              /* fallback to raw text */
            }
            const safe = sanitizeExamHtml(rawAnswer || `<p>${text.trim()}</p>`, { renderMath: false });
            if (!safe.trim()) throw new Error('Nội dung trả lời trống.');
            return safe;
          },
          { maxRetries: 1, hint: 'Trả về JSON {"answerHtml":"<p>...</p>"} có nội dung đầy đủ.' },
        );
        return NextResponse.json({ answerHtml: safeAnswer });
      });
    }

    const instruction = (body.instruction || body.preset || '').trim();
    const selectedHtml = compactHtmlForAi((body.selectedHtml ?? '').trim()).slice(0, 12_000);
    if (!instruction || !selectedHtml) {
      return NextResponse.json(
        errorBody(400, 'Thiếu đoạn văn bản hoặc yêu cầu chỉnh sửa.', 'missing_input', requestId),
        { status: 400 },
      );
    }

    return await inlineAiSemaphore.run(async () => {
      const wantsRedrawFigure = /(?:vẽ|tạo|thêm|sửa|đổi|chỉnh)\s*(?:lại|mới)?\s*hình/i.test(instruction);
      const userPrompt = [
        body.examTitle ? `Tên đề: ${body.examTitle.trim()}` : '',
        body.contextNotes?.length ? `Ghi chú bổ sung:\n${body.contextNotes.join('\n')}` : '',
        `Yêu cầu: ${instruction}`,
        wantsRedrawFigure
          ? `CHÚ Ý: Giáo viên yêu cầu VẼ LẠI / TẠO MỚI hình minh họa. Không giữ lại <svg data-rendered="true"> cũ; hãy xuất khối :::figure mới.\n${getAgentSkill('figure_builder')?.instructions ?? ''}`
          : '',
        `Đoạn HTML gốc:\n${selectedHtml}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const originalSvgs = wantsRedrawFigure
        ? []
        : Array.from((body.selectedHtml ?? '').matchAll(/<svg\b[\s\S]*?<\/svg>/gi)).map((m) => m[0]);

      try {
        const { result } = await completeWithRetry(
          {
            signal: req.signal,
            maxTokens: 6000,
            reasoning: 'fast',
            json: providerKind() === 'offline',
            messages: [
              { role: 'system', content: EDIT_SYSTEM },
              { role: 'user', content: userPrompt },
            ],
          },
          async (text) => {
            const parsed = parseEditReply(text);
            let restoredHtml = parsed.html;
            let svgIdx = 0;
            restoredHtml = restoredHtml.replace(
              /<svg\b[^>]*data-rendered=["']true["'][^>]*>[\s\S]*?<\/svg>/gi,
              (match) => originalSvgs[svgIdx++] ?? match,
            );
            const embedded = await embedFigures(restoredHtml);
            if (embedded.html.includes('data-figure-error')) {
              throw new Error(embedded.warnings[0] || 'Dữ liệu hình vẽ :::figure không hợp lệ, hãy kiểm tra lại JSON hoặc vẽ SVG trực tiếp.');
            }
            const safeHtml = sanitizeExamHtml(embedded.html, { renderMath: false });
            if (!safeHtml.trim()) {
              throw new Error('Nội dung chỉnh sửa sau khi làm sạch bị rỗng hoặc sai định dạng Exam Markdown.');
            }
            return { html: safeHtml, summary: parsed.summary || 'Đã xử lý đoạn nội dung theo yêu cầu.' };
          },
          { maxRetries: 2, hint: 'Trả về đúng định dạng <exam_md>...</exam_md><summary>...</summary> với Exam Markdown sạch.' },
        );
        return NextResponse.json(result);
      } catch (editErr) {
        console.error('[inline-ai] edit failed:', editErr);
        return NextResponse.json(
          errorBody(422, 'AI không trả về nội dung chỉnh sửa hợp lệ.', 'empty_edit', requestId),
          { status: 422 },
        );
      }
    });
      },
    );
  } catch (err) {
    return jsonError(err);
  }
}

function extractJsonCandidates(raw: string): string[] {
  const cleaned = raw.replace(/```[a-z]*\n?/gi, '').trim();
  const list = [cleaned];
  const s = cleaned.indexOf('{');
  const e = cleaned.lastIndexOf('}');
  if (s >= 0 && e > s) list.push(cleaned.slice(s, e + 1));
  return list;
}

function parseEditReply(raw: string): { html: string; summary: string } {
  if (!raw.trim().startsWith('{')) {
    const mdParsed = parseInlineEditExamMarkdown(raw);
    if (mdParsed) return mdParsed;
  }
  try {
    const parsed = safeParseModelJson<{ html?: unknown; summary?: unknown }>(raw);
    if (typeof parsed.html === 'string' && parsed.html.trim()) {
      return {
        html: parsed.html.trim(),
        summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
      };
    }
  } catch {
    /* fallback below */
  }
  for (const candidate of extractJsonCandidates(raw)) {
    try {
      const parsed = JSON.parse(candidate) as { html?: unknown; summary?: unknown };
      if (typeof parsed.html === 'string' && parsed.html.trim()) {
        return {
          html: parsed.html.trim(),
          summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
        };
      }
    } catch {
      continue;
    }
  }
  return { html: '', summary: '' };
}

function parseLatexReply(raw: string): { latex: string; display: boolean } {
  for (const candidate of extractJsonCandidates(raw)) {
    try {
      const parsed = JSON.parse(candidate) as { latex?: unknown; display?: unknown };
      if (typeof parsed.latex === 'string') {
        const cleanLatex = parsed.latex.replace(/^\$\$?|\$\$?$/g, '').trim();
        return { latex: cleanLatex, display: Boolean(parsed.display) };
      }
    } catch {
      continue;
    }
  }
  return { latex: '', display: false };
}
