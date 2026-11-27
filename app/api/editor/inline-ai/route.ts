import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/server/auth';
import { isDatabaseConfigured } from '@/lib/server/db';
import { jsonError } from '@/lib/server/http';
import { enforceRateLimit, Semaphore } from '@/lib/server/rate-limit';
import { complete, providerKind, type ContentPart } from '@/lib/server/model';
import { errorBody, newRequestId } from '@/lib/server/chat-exam-types';
import { compactHtmlForAi, sanitizeExamHtml } from '@/lib/html-sanitize';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const inlineAiSemaphore = new Semaphore(6);

const EDIT_SYSTEM = `[editor-inline-edit] Bạn là chuyên gia biên tập đề thi phổ thông Việt Nam (chuẩn GDPT 2018 & THPT 2025).

Nhiệm vụ: Biến đổi chính xác TOÀN BỘ KHỐI CÂU HỎI / ĐOẠN HTML GỐC theo đúng yêu cầu của giáo viên.
Quy tắc:
- Trả về TRỌN VẸN toàn bộ khối câu hỏi đã sửa (giữ nguyên số thứ tự "Câu n." ở đầu câu, đầy đủ đề bài + lưới phương án <div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> ...</p></div>...</div> hoặc <div class="doc-tf-list"> nếu là câu trắc nghiệm / Đúng-Sai, không bỏ sót phương án, không lặp đề gốc, không để thừa đoạn cụt).
- Trả về HTML sạch gồm các thẻ <p>, <b>, <i>, <u>, <sub>, <sup>, <div class="doc-grid"><div class="doc-grid-cell"><p>...</p></div>...</div>, <div class="doc-tf-list">...</div>, <table>...</table>.
- Công thức toán giữ nguyên định dạng $...$ hoặc $$...$$ (KHÔNG xuất MathML thô).
- KHÔNG bọc markdown \`\`\`html, KHÔNG giải thích lan man bên ngoài.
Chỉ trả về JSON một dòng: {"html":"...","summary":"Tóm tắt 1 câu những gì đã sửa"}`;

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
    if (isDatabaseConfigured()) {
      const user = await requireUser();
      enforceRateLimit('editor-inline-ai', user.id, 40, 60_000);
    }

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

        const { text } = await complete({
          signal: req.signal,
          maxTokens: 1200,
          reasoning: 'fast',
          json: true,
          messages: [
            { role: 'system', content: LATEX_SYSTEM },
            { role: 'user', content },
          ],
        });

        const parsed = parseLatexReply(text);
        if (!parsed.latex) {
          return NextResponse.json(
            errorBody(422, 'Không trích xuất được công thức LaTeX phù hợp.', 'empty_latex', requestId),
            { status: 422 },
          );
        }
        return NextResponse.json(parsed);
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
        const { text } = await complete({
          signal: req.signal,
          maxTokens: 2800,
          reasoning: 'balanced',
          json: true,
          messages: [
            { role: 'system', content: ASK_SYSTEM },
            { role: 'user', content: userPrompt },
          ],
        });
        let rawAnswer = '';
        for (const cand of extractJsonCandidates(text)) {
          try {
            const parsed = JSON.parse(cand) as { answerHtml?: unknown; html?: unknown };
            const v = parsed.answerHtml ?? parsed.html;
            if (typeof v === 'string' && v.trim()) {
              rawAnswer = v.trim();
              break;
            }
          } catch {
            continue;
          }
        }
        const safeAnswer = sanitizeExamHtml(rawAnswer || `<p>${text.trim()}</p>`, {
          renderMath: false,
        });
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
      const userPrompt = [
        body.examTitle ? `Tên đề: ${body.examTitle.trim()}` : '',
        body.contextNotes?.length ? `Ghi chú bổ sung:\n${body.contextNotes.join('\n')}` : '',
        `Yêu cầu: ${instruction}`,
        `Đoạn HTML gốc:\n${selectedHtml}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      const { text } = await complete({
        signal: req.signal,
        maxTokens: 3200,
        reasoning: 'balanced',
        json: true,
        messages: [
          { role: 'system', content: EDIT_SYSTEM },
          { role: 'user', content: userPrompt },
        ],
      });

      const parsed = parseEditReply(text);
      const safeHtml = sanitizeExamHtml(parsed.html, { renderMath: false });
      if (!safeHtml.trim()) {
        return NextResponse.json(
          errorBody(422, 'AI không trả về nội dung chỉnh sửa hợp lệ.', 'empty_edit', requestId),
          { status: 422 },
        );
      }

      return NextResponse.json({
        html: safeHtml,
        summary: parsed.summary || 'Đã xử lý đoạn nội dung theo yêu cầu.',
      });
    });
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
