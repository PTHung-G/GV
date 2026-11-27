/**
 * Surgical question patcher — POST /api/chat-exam/patch
 *
 * Edits or completes ONLY the specific question unit(s) requested by the teacher
 * (e.g. "câu 7 và 8 đang bị dở dang, bổ sung giúp tôi", "sửa câu 4 khó hơn")
 * without regenerating or touching any other question in the exam.
 */
import { NextRequest } from 'next/server';
import { parseFragment } from 'parse5';
import { requireUser } from '@/lib/server/auth';
import {
  assertConversationTurnRunning,
  claimConversationGeneration,
  ownedConversationHistory,
  patchConversationTurn,
} from '@/lib/server/conversations';
import { jsonError } from '@/lib/server/http';
import { complete } from '@/lib/server/model';
import { createSseWriter } from '@/lib/server/sse';
import { errorBody, newRequestId, type ReasoningLevel } from '@/lib/server/chat-exam-types';
import { compactHtmlForAi, sanitizeExamHtml } from '@/lib/html-sanitize';
import { embedFigures } from '@/lib/geometry/embed';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type TopBlock = {
  html: string;
  tagName: string;
  text: string;
};

type QuestionSlice = {
  index: number;
  sectionLabel: string;
  questionLabel: string;
  startBlock: number;
  endBlock: number; // inclusive
  html: string;
};

const QUESTION_LEAD_RE = /^\s*((?:Câu|Bài)\s+(?:\d+|mới))/i;
const SECTION_RE = /^\s*(?:PHẦN\s+[IVXLC\d]+|[IVXLC]+\.\s+[A-ZĐ])/i;

function splitTopLevelBlocks(rawHtml: string): TopBlock[] {
  const fragment = parseFragment(rawHtml, { sourceCodeLocationInfo: true });
  const out: TopBlock[] = [];
  for (const node of fragment.childNodes) {
    if ('tagName' in node && node.sourceCodeLocation) {
      const html = rawHtml.slice(node.sourceCodeLocation.startOffset, node.sourceCodeLocation.endOffset).trim();
      if (!html) continue;
      const text = html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
      out.push({ html, tagName: node.tagName.toLowerCase(), text });
    }
  }
  return out;
}

function isBoundaryBlock(b: TopBlock): boolean {
  if (b.tagName === 'h1' || b.tagName === 'h2') return true;
  if (/class\s*=\s*["'][^"']*(?:doc-header|page-break)/i.test(b.html)) return true;
  if (SECTION_RE.test(b.text)) return true;
  if (/^—+\s*HẾT\s*—+$/i.test(b.text) || /^Thí sinh không được sử dụng tài liệu/i.test(b.text)) return true;
  if (/^Họ và tên thí sinh/i.test(b.text)) return true;
  return false;
}

function isQuestionStart(b: TopBlock): boolean {
  if (isBoundaryBlock(b)) return false;
  // Also catch accidentally styled <h3>Câu 8.</h3> so AI can repair it cleanly!
  return QUESTION_LEAD_RE.test(b.text);
}

function extractQuestionSlices(blocks: TopBlock[]): QuestionSlice[] {
  const slices: QuestionSlice[] = [];
  let currentSection = 'Phần I';

  for (let i = 0; i < blocks.length; i += 1) {
    const b = blocks[i];
    if (SECTION_RE.test(b.text)) {
      currentSection = b.text.slice(0, 50);
      continue;
    }
    if (!isQuestionStart(b)) continue;

    let end = i;
    while (end + 1 < blocks.length && !isQuestionStart(blocks[end + 1]) && !isBoundaryBlock(blocks[end + 1])) {
      const next = blocks[end + 1];
      const hasMedia = /<(?:svg|img|table|figure)\b/i.test(next.html);
      if (!next.text && !hasMedia) break;
      end += 1;
    }

    const qLabel = b.text.match(QUESTION_LEAD_RE)?.[1] ?? `Câu ${slices.length + 1}`;
    slices.push({
      index: slices.length,
      sectionLabel: currentSection,
      questionLabel: qLabel,
      startBlock: i,
      endBlock: end,
      html: blocks.slice(i, end + 1).map((x) => x.html).join('\n'),
    });
    i = end;
  }
  return slices;
}

const PATCH_SYSTEM = `[agent-patch-questions] Bạn là công cụ chỉnh sửa CHỌN LỌC từng câu hỏi trong đề thi cho giáo viên Việt Nam.

Nhiệm vụ: CHỈ sửa hoặc hoàn thiện đúng những câu hỏi giáo viên yêu cầu, KHÔNG viết lại các câu khác.

Trả về DUY NHẤT JSON hợp lệ theo schema:
{"patches":[{"index":6,"html":"<p><b>Câu 7.</b> ...</p><div class=\\"doc-grid\\"><div class=\\"doc-grid-cell\\"><p><b>A.</b> ...</p></div><div class=\\"doc-grid-cell\\"><p><b>B.</b> ...</p></div><div class=\\"doc-grid-cell\\"><p><b>C.</b> ...</p></div><div class=\\"doc-grid-cell\\"><p><b>D.</b> ...</p></div></div>"}],"reply":"Đã bổ sung hoàn chỉnh Câu 7 và Câu 8 (Phần I), giữ nguyên toàn bộ các câu còn lại."}

QUY TẮC BẮT BUỘC:
1. "index" PHẢI khớp đúng chỉ số [index] của câu hỏi cần sửa trong danh sách đề bài bên dưới.
2. CHỈ liệt kê những câu cần sửa/bổ sung trong mảng "patches".
3. Format HTML của mỗi câu PHẢI đồng nhất 100% chuẩn đề thi Sở GD&ĐT:
   - Câu trắc nghiệm A–D: <p><b>Câu n.</b> ...</p> theo sau bởi <div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> ...</p></div><div class="doc-grid-cell"><p><b>B.</b> ...</p></div><div class="doc-grid-cell"><p><b>C.</b> ...</p></div><div class="doc-grid-cell"><p><b>D.</b> ...</p></div></div> (chữ cái A., B., C., D. PHẢI in đậm trong <b>).
   - Câu Đúng/Sai: <p><b>Câu n.</b> ...</p><div class="doc-tf-list"><p>a) ...</p><p>b) ...</p><p>c) ...</p><p>d) ...</p></div>.
   - Câu tự luận: <p><b>Câu n (… điểm).</b> ...</p>.
   - Không dùng thẻ <h3> cho câu hỏi.
   - Công thức toán viết bằng LaTeX trong $...$ hoặc $$...$$.
   - KHÔNG viết đáp án hay lời giải vào câu hỏi học sinh.
4. HÌNH VẼ MINH HỌA (RẤT QUAN TRỌNG khi giáo viên yêu cầu thêm/thay hình vẽ):
   - Với 4 dạng hình giải tích chuẩn, chèn thẻ rỗng sau để máy chủ tự dựng hình SVG chính xác từng milimét:
     <figure data-figure-spec='{"kind":"triangle-right","params":{"ab":6,"ac":8,"altitude":true},"caption":"Hình 1"}'></figure>
     Các "kind" hỗ trợ:
       * triangle-right   : ab, ac (cm), altitude (true/false)  — tam giác ABC vuông tại A
       * triangle-sides   : a, b, c (cm)                        — a = BC, b = CA, c = AB
       * circle-tangents  : r (bán kính), d (khoảng cách OA)    — hai tiếp tuyến từ A, cần d > r
       * parabola         : a, b, c                             — đồ thị y = ax² + bx + c, a ≠ 0
   - Với các hình học/đồ thị/sơ đồ KHÁC ngoài 4 dạng trên (hình thang, tam giác nội tiếp đường tròn, hình chóp, mạch điện, biểu đồ...), hãy vẽ trực tiếp một thẻ <figure class="doc-figure"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 240" width="380" height="240" role="img" aria-label="...">(các nét vẽ stroke="currentColor" stroke-width="1.5" fill="none" và nhãn điểm font-family="Times New Roman, serif" font-style="italic")</svg><figcaption>Hình 1</figcaption></figure>.
   - TUYỆT ĐỐI KHÔNG chèn thẻ <svg data-rendered="true"></svg> rỗng!
5. Escape dấu ngoặc kép và dấu gạch chéo ngược LaTeX đúng chuẩn JSON.`;

type PatchRequest = {
  conversationId?: string;
  turnId?: string;
  prompt?: string;
  examTitle?: string;
  currentExam?: { title?: string; content: string };
  contextNotes?: string[];
  reasoning?: ReasoningLevel;
};

export async function POST(req: NextRequest) {
  let user;
  try {
    user = await requireUser();
  } catch (error) {
    return jsonError(error);
  }

  const requestId = newRequestId();
  let body: PatchRequest;
  try {
    body = (await req.json()) as PatchRequest;
  } catch {
    return new Response(
      JSON.stringify(errorBody(400, 'Dữ liệu gửi lên không hợp lệ.', 'invalid_json', requestId)),
      { status: 400, headers: { 'content-type': 'application/json' } },
    );
  }

  let history: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  try {
    if (body.conversationId) {
      if (!body.turnId) {
        return new Response(
          JSON.stringify({ error: 'Thiếu mã lượt chat.', code: 'invalid_turn' }),
          { status: 400, headers: { 'content-type': 'application/json' } },
        );
      }
      await claimConversationGeneration(user.id, body.conversationId, body.turnId);
      history = await ownedConversationHistory(user.id, body.conversationId);
    }
  } catch (error) {
    return jsonError(error);
  }

  const sse = createSseWriter();

  void (async () => {
    let cancelled: ReturnType<typeof setInterval> | undefined;
    try {
      const controller = new AbortController();
      if (req.signal.aborted) controller.abort();
      req.signal.addEventListener('abort', () => controller.abort(), { once: true });
      cancelled = setInterval(async () => {
        if (!body.conversationId || !body.turnId) return;
        try {
          await assertConversationTurnRunning(user.id, body.conversationId, body.turnId);
        } catch {
          controller.abort();
        }
      }, 2000);
      controller.signal.addEventListener('abort', () => clearInterval(cancelled), { once: true });

      const rawExamHtml = body.currentExam?.content?.trim() ?? '';
      const blocks = splitTopLevelBlocks(rawExamHtml);
      const slices = extractQuestionSlices(blocks);

      if (!slices.length) {
        throw new Error('no_questions_found');
      }

      sse.progress('patching', `Đang định vị câu hỏi cần sửa trong ${slices.length} câu…`, 0);

      const indexedSummary = slices
        .map((s) => `[${s.index}] (${s.sectionLabel} · ${s.questionLabel}):\n${compactHtmlForAi(s.html)}`)
        .join('\n\n');

      const userPrompt = [
        body.examTitle ? `Tên đề: ${body.examTitle}` : '',
        `Yêu cầu của giáo viên: ${body.prompt?.trim() || ''}`,
        ...(body.contextNotes?.length ? [`Ghi chú bổ sung:\n${body.contextNotes.join('\n')}`] : []),
        `---\nDanh sách các câu hỏi hiện có trong đề (chỉ trả về patches cho những câu cần sửa):\n${indexedSummary.slice(0, 26000)}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      sse.progress('patching', 'Đang chỉnh sửa đúng các câu được yêu cầu…', 1);

      const modelRes = await complete({
        reasoning: body.reasoning === 'deep' ? 'balanced' : 'fast',
        json: true,
        maxTokens: 4500,
        signal: controller.signal,
        messages: [
          { role: 'system', content: PATCH_SYSTEM },
          ...(history.at(-1)?.role === 'user' ? history.slice(0, -1).slice(-6) : history.slice(-6)),
          { role: 'user', content: userPrompt },
        ],
      });

      const cleaned = modelRes.text
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```\s*$/i, '')
        .trim();
      const sIdx = cleaned.indexOf('{');
      const eIdx = cleaned.lastIndexOf('}');
      const parsed = JSON.parse(sIdx >= 0 && eIdx > sIdx ? cleaned.slice(sIdx, eIdx + 1) : cleaned) as {
        patches?: Array<{ index?: unknown; html?: unknown }>;
        reply?: unknown;
      };

      const validPatches = (Array.isArray(parsed.patches) ? parsed.patches : [])
        .map((p) => ({
          index: typeof p.index === 'number' ? p.index : Number(p.index),
          html: typeof p.html === 'string' ? p.html.trim() : '',
        }))
        .filter((p) => Number.isInteger(p.index) && p.index >= 0 && p.index < slices.length && p.html.length > 0);

      if (!validPatches.length) {
        throw new Error('empty_patches');
      }

      // Splice ONLY the patched question slices back into the original blocks array
      const patchByIndex = new Map<number, string>();
      const previewLabels: string[] = [];
      for (const p of validPatches) {
        const embedded = await embedFigures(p.html);
        const safe = sanitizeExamHtml(embedded.html, { renderMath: false });
        if (safe.trim()) {
          patchByIndex.set(p.index, safe);
          const slice = slices[p.index];
          previewLabels.push(`${slice.questionLabel} (${slice.sectionLabel.slice(0, 24)})`);
        }
      }

      if (!patchByIndex.size) {
        throw new Error('empty_patches');
      }

      sse.progress('patching', `Đã chỉnh sửa ${patchByIndex.size} câu, đang ghép vào đề…`, 2, previewLabels);

      const sliceStartMap = new Map<number, QuestionSlice>();
      for (const sl of slices) {
        if (patchByIndex.has(sl.index)) {
          sliceStartMap.set(sl.startBlock, sl);
        }
      }

      const mergedBlocks: string[] = [];
      for (let i = 0; i < blocks.length; i += 1) {
        const sl = sliceStartMap.get(i);
        if (sl) {
          mergedBlocks.push(patchByIndex.get(sl.index)!);
          i = sl.endBlock; // skip old blocks of this patched question only
        } else {
          mergedBlocks.push(blocks[i].html);
        }
      }

      const mergedHtml = mergedBlocks.join('\n');
      const patchedOnlyHtml = Array.from(patchByIndex.values()).join('\n');
      const replyText =
        (typeof parsed.reply === 'string' && parsed.reply.trim()) ||
        `Đã sửa xong ${patchByIndex.size} câu theo yêu cầu (giữ nguyên toàn bộ các câu khác).`;

      await sse.delta(replyText, 'patch');

      if (body.conversationId && body.turnId) {
        await patchConversationTurn(user.id, body.conversationId, body.turnId, {
          status: 'completed',
          text: replyText,
          tool: 'patch_questions',
          payload: { html: mergedHtml, action: 'replace' },
        });
      }

      sse.result({
        success: true,
        action: 'replace',
        reply: replyText,
        summary: `Sửa ${patchByIndex.size} câu`,
        warnings: [],
        patchedCount: patchByIndex.size,
        patchedOnlyHtml,
        exam: { title: body.examTitle, content: mergedHtml },
      });
    } catch (err) {
      if (body.conversationId && body.turnId) {
        await patchConversationTurn(user.id, body.conversationId, body.turnId, {
          status: req.signal.aborted ? 'cancelled' : 'failed',
          text: req.signal.aborted
            ? 'Đã dừng yêu cầu.'
            : 'Chưa sửa được các câu hỏi vừa nêu. Thầy cô thử nêu rõ số câu hoặc thử lại nhé.',
        }).catch(() => {});
      }
      const message = err instanceof Error ? err.message : 'unknown';
      const code = message.startsWith('provider_') ? message.split(':')[0] : 'patch_failed';
      sse.error(
        errorBody(
          502,
          'Chưa sửa được câu hỏi lúc này. Hãy thử lại sau giây lát.',
          code,
          requestId,
        ),
      );
    } finally {
      if (cancelled) clearInterval(cancelled);
    }
  })();

  return new Response(sse.stream, { headers: sse.headers });
}
