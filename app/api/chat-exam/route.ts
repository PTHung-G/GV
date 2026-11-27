/**
 * Streaming exam generator.
 *
 * Contract recovered from js/180c0fplvd4t3.js:
 *   - request  { messages, currentExam, prompt, planned, reasoning, ... }
 *   - response SSE with progress / delta / reset / result / error
 *   - result   { action: 'replace' | 'append', exam?, content?, ... }
 *   - errors   empty_generated_exam / empty_generated_content when the action
 *              arrives without any content (the client rejects those).
 */
import { requireUser } from '@/lib/server/auth';
import { ownedConversationHistory, patchConversationTurn, claimConversationGeneration, assertConversationTurnRunning } from '@/lib/server/conversations';
import { jsonError } from '@/lib/server/http';
import { NextRequest } from 'next/server';
import { completeStream } from '@/lib/server/model';
import { createSseWriter } from '@/lib/server/sse';
import {
  errorBody,
  newRequestId,
  type ChatExamRequest,
  type ChatExamResult,
} from '@/lib/server/chat-exam-types';
import { compactHtmlForAi } from '@/lib/html-sanitize';
import { maybeRememberFromPrompt, memoryPrompt, readMemory } from '@/lib/server/memory';
import { embedFigures } from '@/lib/geometry/embed';
import { randomUUID } from 'node:crypto';
import { parseFragment } from 'parse5';
import { materializeGeneration } from '@/lib/structured-exam';
import { splitEmbeddedAnswerKey } from '@/lib/exam-answer-split';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SYSTEM = String.raw`Bạn là trợ lý soạn đề thi cho giáo viên Việt Nam.

Trả về JSON hợp lệ duy nhất theo hợp đồng structured-exam-generation:
{"blocks":[{"key":"header","html":"<div class=\"doc-header\">…</div>"},{"key":"q1","html":"<p><b>Câu 1.</b> …</p>"}],"questions":[{"key":"question1","label":"Câu 1","bodyKeys":["q1"],"contextKeys":[]}]}
- blocks theo đúng thứ tự in; mỗi html chứa đúng một phần tử HTML cấp cao nhất.
- key chỉ là tham chiếu cục bộ duy nhất, KHÔNG cấp ID, data-sdt-block hay thuộc tính nhận dạng. Máy chủ cấp ID.
- Mỗi câu có bodyKeys không rỗng, gồm toàn bộ đề câu, các ý, lựa chọn và hình riêng. Không dùng chung bodyKeys giữa các câu.
- contextKeys chỉ tham chiếu dữ kiện/hình dùng chung thật sự cần cho câu đó. Không gắn tiêu đề/đầu trang/hướng dẫn chung vào câu.
- Mọi blocks phải được liệt kê; blocks không thuộc câu hay ngữ cảnh là đầu trang/tiêu đề/hướng dẫn chấm, không phải câu bị bỏ sót.
- Không trả HTML thuần, Markdown, lời dẫn hay trường khác. Escape dấu ngoặc kép và dấu gạch chéo ngược LaTeX theo JSON (mỗi dấu gạch chéo ngược trong HTML thành hai dấu trong chuỗi JSON).
Nội dung HTML của trang đề A4 PHẢI tuân thủ nghiêm ngặt THỂ THỨC ĐỀ THI CHUẨN SỞ GD&ĐT / TRƯỜNG THPT – THCS VIỆT NAM:
1. Mở đầu bằng khung quốc hiệu / tiêu đề 2 cột chuẩn đề trường tỉnh (TUYỆT ĐỐI KHÔNG chèn thêm thẻ <h1> lặp lại tên kỳ thi hay môn học ngay bên dưới .doc-header):
   <div class="doc-header">
     <div class="doc-header-col">
       <p>SỞ GIÁO DỤC VÀ ĐÀO TẠO …</p>
       <p><b>TRƯỜNG THPT/THCS …</b></p>
       <p><i>ĐỀ CHÍNH THỨC</i></p>
     </div>
     <div class="doc-header-col">
       <p><b>ĐỀ KIỂM TRA … NĂM HỌC 2025 – 2026</b></p>
       <p><b>Môn: … – Lớp …</b></p>
       <p><i>Thời gian làm bài: … phút, không kể thời gian phát đề</i></p>
     </div>
   </div>
   (Với cấp THCS có thể dùng UBND QUẬN/HUYỆN … ở dòng đầu cột trái; nếu giáo viên đã nêu tên trường/sở thì ghi đúng tên đó).
2. Ngay dưới .doc-header là đúng MỘT dòng thông tin thí sinh kèm mã đề đóng khung (vừa khít 1 dòng A4):
   <p><b>Họ và tên thí sinh:</b> ............................................ <b>Số báo danh:</b> .............. <span class="doc-boxed"><b>Mã đề: 101</b></span></p>
3. Cấu trúc các phần dùng <h3> in hoa, đánh số lại từ "Câu 1." ở đầu MỖI PHẦN MỚI (chuẩn đề Sở GD&ĐT 2025):
   - <h3>PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN (… điểm)</h3>
     Kèm dòng dẫn nghiêng: <p><i>Thí sinh trả lời từ Câu 1 đến Câu n. Mỗi câu hỏi thí sinh chỉ chọn một phương án.</i></p>
     Mỗi câu gồm một <p><b>Câu n.</b> …</p>, theo sau là lưới đáp án có chữ cái A., B., C., D. IN ĐẬM:
     <div class="doc-grid"><div class="doc-grid-cell"><p><b>A.</b> …</p></div><div class="doc-grid-cell"><p><b>B.</b> …</p></div><div class="doc-grid-cell"><p><b>C.</b> …</p></div><div class="doc-grid-cell"><p><b>D.</b> …</p></div></div>
     Lưới phải có đúng 2, 3, 4 hoặc 6 ô theo thứ tự liên tiếp.
   - <h3>PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG SAI (… điểm)</h3>
     Kèm dòng dẫn: <p><i>Trong mỗi ý <b>a), b), c), d)</b> ở mỗi câu, thí sinh chọn đúng hoặc sai.</i></p>
     Đánh số lại từ <b>Câu 1.</b> cho Phần II! Mỗi câu gồm <p><b>Câu n.</b> …</p> rồi <div class="doc-tf-list"><p>a) …</p><p>b) …</p><p>c) …</p><p>d) …</p></div>.
     YÊU CẦU CHUYÊN MÔN BẮT BUỘC: 4 ý a), b), c), d) của một câu phải cùng khai thác một bài toán/hàm số/hình vẽ theo mức độ tăng dần (Nhận biết -> Thông hiểu -> Vận dụng), và PHẢI có cả mệnh đề Đúng lẫn mệnh đề Sai (không đặt cả 4 ý cùng Đúng hoặc cùng Sai).
   - <h3>PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN (… điểm)</h3> (nếu có): đánh số lại từ <b>Câu 1.</b>
   - <h3>PHẦN III (hoặc IV). TỰ LUẬN (… điểm)</h3>: đánh số lại từ <b>Câu 1 (… điểm).</b>, câu hỏi phân hoá thực chất từ cơ bản đến vận dụng cao (không hỏi chứng minh lại định nghĩa hiển nhiên).
4. Kết thúc phần đề thi bằng dòng chữ căn giữa chuẩn đề tỉnh:
   <p style="text-align:center"><b>—————— HẾT ——————</b></p>
   <p style="text-align:center"><i>Thí sinh không được sử dụng tài liệu. Cán bộ coi thi không giải thích gì thêm.</i></p>
5. Bảng phải có <tbody> tường minh bao quanh các <tr>, đóng đầy đủ mọi thẻ.
Chỉ dùng các thẻ: h1, h2, h3, p, b, i, u, br, span, sub, sup, ol, ul, li, table, thead, tbody, tfoot, tr, td, th, div.
Ngoài các class doc-header / doc-header-col / doc-grid / doc-grid-cell / doc-tf-list / doc-boxed ở trên, không thêm class nào khác.

HÌNH VẼ: khi câu hỏi cần hình (tam giác, đường tròn, tiếp tuyến, parabol), KHÔNG tự vẽ.
Chèn một thẻ rỗng, máy chủ sẽ dựng hình thật:
  <figure data-figure-spec='{"kind":"triangle-right","params":{"ab":6,"ac":8,"altitude":true}}'></figure>
Chỉ dùng đúng bốn "kind" sau, tham số là số, không thêm khoá lạ:
  - triangle-right   : ab, ac (cm), altitude (true/false)  — tam giác ABC vuông tại A
  - triangle-sides   : a, b, c (cm)                        — a = BC, b = CA, c = AB
  - circle-tangents  : r (bán kính), d (khoảng cách OA)    — hai tiếp tuyến từ A, cần d > r
  - parabola         : a, b, c                             — đồ thị y = ax² + bx + c, a ≠ 0
Có thể thêm "caption":"Hình 1" nếu đề cần đánh số hình.
Số đo trong hình PHẢI khớp số liệu trong đề. Tối đa 4 hình mỗi đề.
Ví dụ đặt hình ngay dưới câu hỏi:
  <p><b>Câu 4.</b> Cho tam giác ABC vuông tại A, AB = 6 cm, AC = 8 cm.</p>
  <figure data-figure-spec='{"kind":"triangle-right","params":{"ab":6,"ac":8,"altitude":true}}'></figure>

Công thức toán BẮT BUỘC viết bằng LaTeX trong $...$ (inline) hoặc $$...$$ (display).
Ví dụ: $\frac{2}{\sqrt{5}-\sqrt{3}}$, $x^2 - 3x + 2 = 0$, $\angle ABC = 90°$, $x \in \mathbb{R}$.
Không viết công thức bằng ký tự Unicode thường và không bọc trong <code>.

ĐỀ THI HỌC SINH PHẢI SẠCH 100% (QUY TẮC TỐI THƯỢNG):
- Trang đề này CHỈ dành cho học sinh làm bài, kết thúc tại dòng "—————— HẾT ——————".
- TUYỆT ĐỐI KHÔNG BAO GIỜ viết bảng đáp án, lời giải, hướng dẫn chấm hay biểu điểm chi tiết vào trong blocks của đề thi — kể cả khi giáo viên gõ yêu cầu "kèm đáp án / lời giải / hướng dẫn chấm / barem" (hệ thống có tab Đáp án & Barem riêng tự động xử lý phần đó).
- Chỉ ghi điểm của từng phần ở tiêu đề PHẦN (ví dụ "PHẦN I. ... (3,0 điểm)") và điểm của từng câu tự luận ở đầu câu (ví dụ "Câu 1 (1,5 điểm)."). Tổng điểm toàn đề luôn là 10,0 điểm.
Trả về đúng JSON blocks/questions ở trên, không thêm lời dẫn.`;

export async function POST(req: NextRequest) {
  let user;
  try { user = await requireUser(); } catch (error) { return jsonError(error); }
  const requestId = newRequestId();
  let body: ChatExamRequest;
  try {
    body = (await req.json()) as ChatExamRequest;
  } catch {
    return new Response(
      JSON.stringify(errorBody(400, 'Dữ liệu gửi lên không hợp lệ.', 'invalid_json', requestId)),
      { status: 400, headers: { 'content-type': 'application/json' } },
    );
  }

  let history: Array<{ role: 'user' | 'assistant'; content: string }> = [];
  try {
    if (body.conversationId) {
      if (!body.turnId) return new Response(JSON.stringify({ error: 'Thiếu mã lượt chat.', code: 'invalid_turn' }), { status: 400, headers: { 'content-type': 'application/json' } });
      await claimConversationGeneration(user.id, body.conversationId, body.turnId);
      history = await ownedConversationHistory(user.id, body.conversationId);
    }
  } catch (error) { return jsonError(error); }
  const sse = createSseWriter();

  void (async () => {
    let cancelled: ReturnType<typeof setInterval> | undefined;
    try {
      const controller = new AbortController();
      if (req.signal.aborted) controller.abort();
      req.signal.addEventListener('abort', () => controller.abort(), { once: true });
      // Explicit cancellation on another tab is also authoritative.
      cancelled = setInterval(async () => {
        if (!body.conversationId || !body.turnId) return;
        try {
          await assertConversationTurnRunning(user.id, body.conversationId, body.turnId);
        } catch { controller.abort(); }
      }, 2000);
      controller.signal.addEventListener('abort', () => clearInterval(cancelled), { once: true });
      sse.progress('generating', 'Đang soạn đề…');

      // Standing preferences the teacher asked us to remember, if enabled.
      const remembered = memoryPrompt(await readMemory(user.id));
      const messages = [
        { role: 'system' as const, content: SYSTEM },
        { role: 'system' as const, content: remembered || '(chưa có ghi nhớ nào)' },
        ...(history.at(-1)?.role === 'user' ? history.slice(0, -1) : history),
        { role: 'user' as const, content: buildPrompt(body) },
      ];

      // Generation is the long part — tens of seconds with nothing to look at.
      // Streaming it lets us count questions as they land and say so.
      sse.progress('generating', 'Đang soạn nội dung đề…');

      let seen = 0;
      let lastReport = 0;
      let buffer = '';
      const extractLivePreview = (raw: string): string[] => {
        const items: string[] = [];
        const sectionRe = /<h3>\s*(PHẦN\s+[^<]{3,80})\s*<\/h3>/gi;
        const qRe = /<b>\s*(Câu\s+\d+[^<]{0,20})<\/b>\s*([^<]{0,90})/gi;
        let m: RegExpExecArray | null;
        while ((m = sectionRe.exec(raw)) !== null) {
          const clean = m[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\').trim();
          if (clean && !items.includes(clean)) items.push(clean);
        }
        while ((m = qRe.exec(raw)) !== null) {
          const label = m[1].replace(/\\"/g, '"').trim();
          const bodySnippet = m[2]
            .replace(/\\"/g, '"')
            .replace(/\\\\/g, '\\')
            .replace(/\\n/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
          const line = bodySnippet ? `${label} ${bodySnippet}`.slice(0, 88) : label;
          if (line && !items.includes(line)) items.push(line);
        }
        return items.slice(-6);
      };
      const streamed = await completeStream(
        { reasoning: body.reasoning, json: true, maxTokens: 16000, messages, signal: controller.signal },
        (piece) => {
          buffer += piece;
          const written = (buffer.match(/<b>\s*Câu\s+\d+/gi) ?? []).length;
          const now = Date.now();
          if ((written > seen || buffer.length > 350) && now - lastReport > 400) {
            seen = Math.max(seen, written);
            lastReport = now;
            const preview = extractLivePreview(buffer);
            const msg = written > 0 ? `Đang soạn… đã viết ${written} câu` : 'Đang dựng khung đầu trang & cấu trúc đề…';
            sse.progress('generating', msg, 1, preview);
          }
        },
      );
      // Tokens are progress only. Strip markdown fences before parsing JSON.
      const cleanedJson = parseJsonEnvelope(streamed.text);
      const generated: unknown = JSON.parse(cleanedJson);
      if (!generated || typeof generated !== 'object' || Array.isArray(generated)) throw new Error('invalid_generated_structure');
      const draft = normalizeGeneratedDraft(generated);
      if (!Array.isArray(draft.blocks) || !draft.blocks.length || draft.blocks.length > 2000 ||
          draft.blocks.some(block => !block || typeof block.html !== 'string' || block.html.length > 300000) ||
          draft.blocks.reduce((total, block) => total + block.html.length, 0) > 300000) {
        throw new Error('invalid_generated_structure');
      }
      const warnings: string[] = [];
      let figureCount = 0;
      // Embed before anchoring: each final block (including SVG) must retain
      // exactly the HTML that materialization validates and assigns an ID to.
      for (const block of draft.blocks) {
        block.html = block.html.replace(
          /<figure\b[^>]*?data-figure(?:-spec)?\s*=\s*(?:"[^"]*"|'[^']*')[^>]*>[\s\S]*?<\/figure>/gi,
          placeholder => {
            figureCount += 1;
            if (figureCount <= 4) return placeholder;
            warnings.push('Đề vượt giới hạn 4 hình; hình bổ sung không được dựng.');
            return '<figure class="doc-figure" data-figure-error="">[Hình vẽ vượt giới hạn 4 hình mỗi đề.]</figure>';
          },
        );
        const embedded = await embedFigures(block.html, (done, total) => {
          sse.progress('figures', `Đang dựng hình ${done}/${total} trong khối…`, 2);
        });
        block.html = embedded.html;
        warnings.push(...embedded.warnings);
      }
      const materialized = materializeGeneration(draft, randomUUID);
      const splitCheck = splitEmbeddedAnswerKey(materialized.html);
      const html = splitCheck.hasEmbeddedKey ? splitCheck.cleanExamHtml : materialized.html;
      const structure = materialized.structure;
      const action = decideAction(body);

      sse.progress('preparing', 'Đang hoàn thiện bản nháp…');

      // Delta carries the visible text; the client appends it progressively.
      await sse.delta(action === 'replace' ? 'Đã soạn xong đề. Bạn xem và chỉnh tiếp nhé.' : 'Đã soạn phần bổ sung.');

      if (action === 'replace' && !html.trim()) {
        throw new Error('empty_generated_exam');
      }
      if (action === 'append' && !html.trim()) {
        throw new Error('empty_generated_content');
      }

      const result: ChatExamResult = {
        success: true,
        action,
        reply: action === 'replace' ? 'Đã soạn xong đề. Bạn xem và chỉnh tiếp nhé.' : 'Đã soạn phần bổ sung.',
        summary: body.prompt?.slice(0, 120) ?? '',
        warnings,
        ...(action === 'replace'
          ? { exam: { title: body.examTitle, content: html, structure } }
          : { content: html, structure }),
      };
      if (body.conversationId && body.turnId) {
        await patchConversationTurn(user.id, body.conversationId, body.turnId, {
          status: 'completed', text: result.reply, tool: 'generate_exam', payload: { html, action, structure }, issues: warnings,
        });
      }
      const rawPrompt = body.prompt || body.messages?.[body.messages.length - 1]?.content || '';
      void maybeRememberFromPrompt(user.id, rawPrompt).catch(() => {});
      sse.result(result);
    } catch (err) {
      if (body.conversationId && body.turnId) {
        await patchConversationTurn(user.id, body.conversationId, body.turnId, {
          status: req.signal.aborted ? 'cancelled' : 'failed',
          text: req.signal.aborted ? 'Đã dừng yêu cầu.' : 'Không soạn được đề. Bạn có thể thử lại.',
        }).catch(() => {}); // A cancelled/completed result is immutable.
      }
      const message = err instanceof Error ? err.message : 'unknown';
      const code = message.startsWith('provider_') ? message.split(':')[0] : 'generate_failed';
      sse.error(
        errorBody(
          502,
          'Không soạn được đề lúc này. Hãy thử lại sau ít phút.',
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

function parseJsonEnvelope(raw: string): string {
  const trimmed = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  if (trimmed.startsWith('{')) return trimmed;
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  return start >= 0 && end > start ? trimmed.slice(start, end + 1) : trimmed;
}

function repairTableTbody(html: string): string {
  return html.replace(/<table(\b[^>]*)>([\s\S]*?)<\/table>/gi, (full, attrs: string, inner: string) => {
    if (/<\s*(?:tbody|thead|tfoot)\b/i.test(inner)) return full;
    return `<table${attrs}><tbody>${inner}</tbody></table>`;
  });
}

function splitTopLevelElements(rawHtml: string): string[] {
  // Escape bare '<' in math inequalities (e.g. "$AB < AC$" or "$x<3$") so HTML parsing never treats "<AC" as a tag
  const safeInequalities = rawHtml.replace(/<(?!(?:\/?[a-zA-Z!]|!--))/g, '&lt;').replace(
    /(\$[^$]*?)<([a-zA-Z])/g,
    '$1&lt;$2',
  );
  const fixed = repairTableTbody(safeInequalities)
    .replace(/\sdata-sdt-block\s*=\s*(?:"[^"]*"|'[^']*')/gi, '')
    .trim();
  if (!fixed) return [];
  const fragment = parseFragment(fixed, { sourceCodeLocationInfo: true });
  const slices: string[] = [];
  for (const node of fragment.childNodes) {
    if ('tagName' in node && node.sourceCodeLocation) {
      slices.push(fixed.slice(node.sourceCodeLocation.startOffset, node.sourceCodeLocation.endOffset).trim());
    } else if (node.nodeName === '#text' && 'value' in node && node.value.trim()) {
      slices.push(`<p>${node.value.trim()}</p>`);
    }
  }
  return slices.filter(Boolean);
}

/**
 * Normalizes real LLM JSON quirks (multi-root HTML blocks, colliding block/question keys,
 * missing <tbody>, extra fields) into the strict shape `materializeGeneration` requires.
 */
function normalizeGeneratedDraft(input: unknown): {
  blocks: Array<{ key: string; html: string }>;
  questions: Array<{ key: string; label: string; bodyKeys: string[]; contextKeys: string[] }>;
} {
  const raw = input as { blocks?: unknown; questions?: unknown };
  const rawBlocks = Array.isArray(raw.blocks) ? raw.blocks : [];
  const rawQuestions = Array.isArray(raw.questions) ? raw.questions : [];

  const blocks: Array<{ key: string; html: string }> = [];
  const keyExpansion = new Map<string, string[]>();
  let blockSeq = 0;

  for (const entry of rawBlocks) {
    if (!entry || typeof entry !== 'object') continue;
    const item = entry as { key?: unknown; html?: unknown };
    const origKey = typeof item.key === 'string' && item.key.trim() ? item.key.trim() : `raw_${blockSeq + 1}`;
    const htmlStr = typeof item.html === 'string' ? item.html : '';
    const pieces = splitTopLevelElements(htmlStr);
    if (!pieces.length) continue;
    const mapped: string[] = [];
    for (const piece of pieces) {
      blockSeq += 1;
      const safeKey = `blk_${blockSeq}`;
      blocks.push({ key: safeKey, html: piece });
      mapped.push(safeKey);
    }
    keyExpansion.set(origKey, [...(keyExpansion.get(origKey) ?? []), ...mapped]);
  }

  const validBlockKeys = new Set(blocks.map((b) => b.key));
  const usedBodies = new Set<string>();
  const questions: Array<{ key: string; label: string; bodyKeys: string[]; contextKeys: string[] }> = [];

  rawQuestions.forEach((entry, qIdx) => {
    if (!entry || typeof entry !== 'object') return;
    const q = entry as { label?: unknown; bodyKeys?: unknown; contextKeys?: unknown };
    const rawBody = Array.isArray(q.bodyKeys) ? q.bodyKeys : [];
    const rawCtx = Array.isArray(q.contextKeys) ? q.contextKeys : [];

    const bodyKeys: string[] = [];
    for (const k of rawBody) {
      const expanded = typeof k === 'string' ? (keyExpansion.get(k.trim()) ?? []) : [];
      for (const mk of expanded) {
        if (validBlockKeys.has(mk) && !usedBodies.has(mk) && !bodyKeys.includes(mk)) {
          bodyKeys.push(mk);
          usedBodies.add(mk);
        }
      }
    }
    if (!bodyKeys.length) return;

    const bodySet = new Set(bodyKeys);
    const contextKeys: string[] = [];
    for (const k of rawCtx) {
      const expanded = typeof k === 'string' ? (keyExpansion.get(k.trim()) ?? []) : [];
      for (const mk of expanded) {
        if (validBlockKeys.has(mk) && !bodySet.has(mk) && !usedBodies.has(mk) && !contextKeys.includes(mk)) {
          contextKeys.push(mk);
        }
      }
    }

    const rawLabel = typeof q.label === 'string' && q.label.trim() ? q.label.trim().slice(0, 80) : `Câu ${qIdx + 1}`;
    questions.push({
      key: `qst_${qIdx + 1}`,
      label: rawLabel,
      bodyKeys,
      contextKeys,
    });
  });

  // Fallback if an append prompt generated only supplementary blocks without listing `questions`
  if (questions.length === 0 && blocks.length > 0) {
    questions.push({
      key: 'qst_1',
      label: 'Phần bổ sung',
      bodyKeys: [blocks[blocks.length - 1].key],
      contextKeys: [],
    });
  }

  return { blocks, questions };
}

function buildPrompt(body: ChatExamRequest) {
  const current = body.currentExam?.content;
  const action = decideAction(body);
  const parts = [body.prompt || body.messages?.[body.messages.length - 1]?.content || ''];
  if (current && body.contextSource !== 'none') {
    const compacted = compactHtmlForAi(current).slice(0, 32000);
    parts.push(`---\nĐề đang mở (${action === 'append' ? 'CHỈ soạn các câu/phần bổ sung nối tiếp, KHÔNG lặp lại .doc-header hoặc <h1>' : 'giữ cấu trúc, sửa hoặc soạn theo yêu cầu'}):\n${compacted}`);
  }
  for (const note of body.contextNotes ?? []) parts.push(`---\nGhi chú / Ngữ liệu tham khảo:\n${note}`);
  return parts.filter(Boolean).join('\n\n');
}

function decideAction(body: ChatExamRequest): 'replace' | 'append' {
  const hasExam = !!body.currentExam?.content?.trim();
  if (!hasExam) return 'replace';
  if (body.action === 'append' || body.action === 'replace') return body.action;
  const prompt = (body.prompt ?? '').toLowerCase();
  const appendIntent = /(thêm|chèn|bổ sung|nối tiếp|viết tiếp)/.test(prompt);
  return appendIntent ? 'append' : 'replace';
}

