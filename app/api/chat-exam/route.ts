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
import { buildModelRetryFeedback, completeStream, providerKind, safeParseModelJson } from '@/lib/server/model';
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
import { parseFragment, serialize } from 'parse5';
import { materializeGeneration } from '@/lib/structured-exam';
import { splitEmbeddedAnswerKey } from '@/lib/exam-answer-split';
import { compileExamMarkdownToDraft } from '@/lib/exam-markdown';
import { assertSufficientCredits, markAiUsageFailed, withAiUsageContext } from '@/lib/server/credits';
import { runAgentHarness } from '@/lib/server/agent-harness';
import { getAgentSkill } from '@/lib/server/agent-skills';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SYSTEM = String.raw`Bạn là trợ lý soạn đề thi cho giáo viên Việt Nam.

Hãy xuất đề thi bằng định dạng **Exam Markdown** (KHÔNG xuất JSON, KHÔNG bọc code fence \`\`\`, KHÔNG thêm lời dẫn giải thích ngoài đề).

QUY TẮC EXAM MARKDOWN CHUẨN SỞ GD&ĐT / THPT–THCS VIỆT NAM:
1. Mở đầu bằng khung quốc hiệu / tiêu đề 2 cột (nếu là đề hoàn chỉnh; nếu giáo viên yêu cầu thêm vài câu vào đề có sẵn thì KHÔNG cần header):
:::header
SỞ GIÁO DỤC VÀ ĐÀO TẠO … | **ĐỀ KIỂM TRA … NĂM HỌC 2025 – 2026**
**TRƯỜNG THPT/THCS …** | **Môn: … – Lớp …**
*ĐỀ CHÍNH THỨC* | *Thời gian làm bài: … phút, không kể thời gian phát đề*
---
**Họ và tên thí sinh:** ............................................ **Số báo danh:** .............. Mã đề: 101
:::
2. Cấu trúc các phần dùng heading \`###\`, đánh số lại từ \`Câu 1.\` ở đầu MỖI PHẦN MỚI (chuẩn đề Sở GD&ĐT 2025):
   - \`### PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN (… điểm)\`
     *Thí sinh trả lời từ Câu 1 đến Câu n. Mỗi câu hỏi thí sinh chỉ chọn một phương án.*
   - \`### PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG SAI (… điểm)\`
     *Trong mỗi ý **a), b), c), d)** ở mỗi câu, thí sinh chọn đúng hoặc sai.*
     YÊU CẦU CHUYÊN MÔN: 4 ý a), b), c), d) của một câu phải cùng khai thác một bài toán/hàm số/hình vẽ theo mức độ tăng dần (Nhận biết -> Thông hiểu -> Vận dụng), và PHẢI có cả mệnh đề Đúng lẫn mệnh đề Sai.
   - \`### PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN (… điểm)\` (nếu có)
   - \`### PHẦN IV. TỰ LUẬN (… điểm)\`: câu hỏi phân hoá thực chất từ cơ bản đến vận dụng cao.
3. Ngữ liệu/đoạn văn dùng chung nhiều câu (ví dụ Đọc hiểu Tiếng Anh/Ngữ văn): bọc trong \`:::context\` ... \`:::\` ngay trước các câu hỏi liên quan.
4. Câu hỏi: bắt đầu bằng \`**Câu 1.** Nội dung...\` (hoặc \`**Câu 1 (1,5 điểm).** Nội dung...\`). Không dùng \`###\` cho câu hỏi.
5. Phương án trắc nghiệm 4 lựa chọn (A, B, C, D): mỗi phương án 1 dòng:
A. ...
B. ...
C. ...
D. ...
6. Phương án Đúng/Sai (PHẦN II): mỗi ý 1 dòng:
a) ...
b) ...
c) ...
d) ...
7. Bảng số liệu: dùng Markdown pipe table (\`| Cột 1 | Cột 2 |\`).
8. Kết thúc phần đề thi hoàn chỉnh bằng:
—————— HẾT ——————
*Thí sinh không được sử dụng tài liệu. Cán bộ coi thi không giải thích gì thêm.*

HÌNH VẼ MINH HỌA (CHÍNH XÁC THEO ĐÚNG BÀI TOÁN, tối đa 4 hình mỗi đề):
1. Dùng JSON trong \`:::figure\` để máy chủ tự tính tọa độ chính xác tuyệt đối cho MỌI hình học phẳng 2D:
   - \`triangle-right\`     : ab, ac (cm), altitude (true/false)
   - \`triangle-sides\`     : a, b, c (cm)
   - \`circle-tangents\`    : r (bán kính), d (khoảng cách OA)
   - \`semicircle-tangents\`: r (bán kính), angle (độ 25..155), showIJ (true/false) — đường tròn đường kính AB, tiếp tuyến tại C cắt tiếp tuyến A, B ở M, N (kèm I = OM ∩ AC, J = ON ∩ BC)
   - \`parabola\`           : a, b, c
   - \`script\`             : JS sandbox \`@mathigon/euclid\` cho MỌI hình Toán 2D/3D phức tạp, đồ thị hàm số: \`{"kind":"script","code":"const O=pt('O',0,0,'below');...","caption":"Hình 1"}\` (có \`pt,seg,dashed,circle,rightAngle,label,project3D,axes,plot,Circle,Line,Triangle,intersections\`).
   - \`chemistry\`          : \`{"kind":"chemistry","smiles":"...","caption":"Hình 1"}\` (công thức cấu tạo Hóa học).
   - \`chart\`              : \`{"kind":"chart","vegaLite":{...},"caption":"Biểu đồ 1"}\` (biểu đồ Địa lý/Thống kê).
   - \`mermaid\`            : \`{"kind":"mermaid","code":"graph TD\\nA-->B","caption":"Sơ đồ 1"}\` (sơ đồ Sinh/Sử/Văn).
   TUYỆT ĐỐI KHÔNG tự đoán tọa độ \`<svg>\` cho hình học phẳng 2D!
2. Với các hình KHÔNG thuộc 4 dạng trên (Oxyz, mặt phẳng (P), hình chóp, hình thang, tam giác nội tiếp, đồ thị khác...), tự vẽ SVG sạch trong \`:::figure\`:
:::figure
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 380 260" width="380" height="260" role="img" aria-label="...">...</svg>
<caption>Hình 1</caption>
:::
   (nét vẽ \`stroke="currentColor" stroke-width="1.5" fill="none"\`, nét khuất \`stroke-dasharray="4 3"\`, giữ toàn bộ hình/nhãn trong vùng an toàn x: 36..344, y: 36..224).

CÔNG THỨC TOÁN:
- Bắt buộc viết bằng LaTeX trong \`$...$\` (inline) hoặc \`$$...$$\` (display). Viết thẳng \`\\frac\`, \`\\sqrt\`, \`\\begin{cases}...\\end{cases}\` (KHÔNG double-escape \`\\\\\`).
- Có thể dùng \`<u>...</u>\` khi cần gạch chân từ (ví dụ phát âm/từ đồng nghĩa Tiếng Anh).

ĐỀ THI HỌC SINH PHẢI SẠCH 100%:
- TUYỆT ĐỐI KHÔNG viết bảng đáp án, lời giải, hướng dẫn chấm hay barem vào đề thi (hệ thống có tab Đáp án & Barem riêng).
- Chỉ ghi điểm từng phần ở tiêu đề PHẦN và điểm từng câu tự luận ở đầu câu. Tổng điểm toàn đề luôn là 10,0 điểm.`;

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
    await assertSufficientCredits(user.id, 'chat-exam', '/api/chat-exam');
    if (body.conversationId) {
      if (!body.turnId) return new Response(JSON.stringify({ error: 'Thiếu mã lượt chat.', code: 'invalid_turn' }), { status: 400, headers: { 'content-type': 'application/json' } });
      await claimConversationGeneration(user.id, body.conversationId, body.turnId);
      history = await ownedConversationHistory(user.id, body.conversationId);
    }
  } catch (error) { return jsonError(error); }
  const sse = createSseWriter();

  void withAiUsageContext(
    {
      userId: user.id,
      feature: 'chat-exam',
      endpoint: '/api/chat-exam',
      meta: { promptPreview: (body.prompt ?? '').slice(0, 140), reasoning: body.reasoning ?? 'balanced' },
    },
    async () => {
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

      const MAX_REPAIR_ATTEMPTS = 2;
      const attemptMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [...messages];
      let html = '';
      let structure: ReturnType<typeof materializeGeneration>['structure'] | undefined;
      let action: 'replace' | 'append' = decideAction(body);
      const warnings: string[] = [];

      for (let attempt = 0; attempt <= MAX_REPAIR_ATTEMPTS; attempt += 1) {
        controller.signal.throwIfAborted();
        let seen = 0;
        let lastReport = 0;
        let buffer = '';
        let rawModelText = '';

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

        try {
          const useOfflineJson = providerKind() === 'offline';
          const streamed = await completeStream(
            { reasoning: body.reasoning, json: useOfflineJson, maxTokens: 16000, messages: attemptMessages, signal: controller.signal },
            (piece) => {
              buffer += piece;
              const written = (buffer.match(/(?:<b>|\*\*)\s*Câu\s+\d+/gi) ?? []).length;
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
          rawModelText = streamed.text;

          let draft;
          if (rawModelText.trim().startsWith('{')) {
            const generated: unknown = safeParseModelJson(rawModelText);
            if (!generated || typeof generated !== 'object' || Array.isArray(generated)) {
              throw new Error('invalid_generated_structure: JSON gốc phải là object {blocks, questions}');
            }
            draft = normalizeGeneratedDraft(generated);
          } else {
            draft = compileExamMarkdownToDraft(rawModelText);
          }
          if (
            !Array.isArray(draft.blocks) ||
            !draft.blocks.length ||
            draft.blocks.length > 2000 ||
            draft.blocks.some((block) => !block || typeof block.html !== 'string' || block.html.length > 300000) ||
            draft.blocks.reduce((total, block) => total + block.html.length, 0) > 300000
          ) {
            throw new Error('invalid_generated_structure: mảng blocks rỗng hoặc vượt giới hạn');
          }

          warnings.length = 0;
          let figureCount = 0;
          // Embed before anchoring: each final block (including SVG) must retain
          // exactly the HTML that materialization validates and assigns an ID to.
          for (const block of draft.blocks) {
            block.html = block.html.replace(
              /<figure\b[^>]*?data-figure(?:-spec)?\s*=\s*(?:"[^"]*"|'[^']*')[^>]*>[\s\S]*?<\/figure>/gi,
              (placeholder) => {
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
          html = splitCheck.hasEmbeddedKey ? splitCheck.cleanExamHtml : materialized.html;
          structure = materialized.structure;
          action = decideAction(body);

          // Agent Harness Auto-Repair pass: if any figure failed to render, repair via verify_figure
          if (providerKind() !== 'offline' && /data-figure-error/i.test(html)) {
            const brokenMatches = [...html.matchAll(/<figure\b[^>]*data-figure-error[^>]*>[\s\S]*?<\/figure>/gi)];
            if (brokenMatches.length > 0 && brokenMatches.length <= 4) {
              sse.progress('figures', 'Phát hiện hình vẽ lỗi, Agent đang tự kiểm tra & sửa lại…', 2);
              try {
                const figSkill = getAgentSkill('figure_builder')?.instructions ?? '';
                const repair = await runAgentHarness<{ figures: Array<{ index: number; spec: Record<string, unknown> }> }>({
                  rolePrompt: `Bạn là chuyên gia sửa hình vẽ bị lỗi trong đề thi.\n\n${figSkill}`,
                  goal: `Đề thi có ${brokenMatches.length} hình bị lỗi (${warnings.join(' | ')}).\nNgữ cảnh đề:\n${compactHtmlForAi(html).slice(0, 6000)}\n\nHãy dựng lại các đặc tả hình bị lỗi, dùng tool verify_figure để kiểm tra render SVG thành công rồi trả action="final".`,
                  finalSchemaDescription: '{"figures":[{"index":0,"spec":{"kind":"...","...":"..."}}]}',
                  includeBuiltinTools: ['verify_figure', 'load_skill'],
                  maxSteps: 3,
                  reasoning: 'fast',
                  signal: controller.signal,
                  validateFinal: (p) => {
                    const obj = p as { figures?: Array<{ index: number; spec: Record<string, unknown> }> };
                    if (!obj || !Array.isArray(obj.figures)) throw new Error('Thiếu mảng figures.');
                    return obj as { figures: Array<{ index: number; spec: Record<string, unknown> }> };
                  },
                });
                for (const item of repair.result.figures) {
                  const target = brokenMatches[item.index]?.[0];
                  if (!target || !item.spec) continue;
                  const placeholder = `<figure data-figure-spec='${JSON.stringify(item.spec).replace(/'/g, '&#39;')}'></figure>`;
                  const fixed = await embedFigures(placeholder);
                  if (!/data-figure-error/i.test(fixed.html)) {
                    html = html.replace(target, fixed.html);
                  }
                }
                if (!/data-figure-error/i.test(html)) {
                  warnings.length = 0;
                }
              } catch {
                // Keep original warnings if repair pass fails
              }
            }
          }

          if (action === 'replace' && !html.trim()) {
            throw new Error('empty_generated_exam: nội dung đề thi sau khi dựng bị rỗng');
          }
          if (action === 'append' && !html.trim()) {
            throw new Error('empty_generated_content: nội dung bổ sung sau khi dựng bị rỗng');
          }
          break; // Success!
        } catch (attemptErr) {
          if (controller.signal.aborted || attempt >= MAX_REPAIR_ATTEMPTS) {
            throw attemptErr;
          }
          console.warn(`[chat-exam] attempt ${attempt + 1} failed, retrying with error feedback:`, attemptErr);
          sse.progress('generating', `Đang tự sửa lỗi định dạng và thử lại (lần ${attempt + 2})…`, 1);
          if (rawModelText.trim()) {
            attemptMessages.push({ role: 'assistant', content: rawModelText.slice(0, 3500) });
          }
          attemptMessages.push({
            role: 'user',
            content: buildModelRetryFeedback(
              attemptErr,
              'Đảm bảo mọi phần tử trong `blocks` là HTML hợp lệ, mỗi câu trong `questions` có `bodyKeys` không rỗng trỏ đúng key trong `blocks`, và mọi hình `<figure data-figure-spec=...>` dùng đúng 1 trong 4 kind cho phép.',
            ),
          });
        }
      }

      sse.progress('preparing', 'Đang hoàn thiện bản nháp…');

      // Delta carries the visible text; the client appends it progressively.
      await sse.delta(action === 'replace' ? 'Đã soạn xong đề. Bạn xem và chỉnh tiếp nhé.' : 'Đã soạn phần bổ sung.');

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
      markAiUsageFailed();
      console.error('[chat-exam] generation error:', err);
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
  });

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

/**
 * Parses model JSON output and repairs common unescaped LaTeX backslashes
 * (e.g. `\sqrt`, `\int`, `\cdot` emitted as single `\` inside JSON strings).
 */
function safeParseJsonEnvelope(raw: string): unknown {
  const candidate = parseJsonEnvelope(raw);
  try {
    return JSON.parse(candidate);
  } catch {
    const repaired = candidate.replace(/\\(?!["\\/bfnrtu])/g, '\\\\');
    return JSON.parse(repaired);
  }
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
  const fragment = parseFragment(fixed);
  const slices: string[] = [];
  for (const node of fragment.childNodes) {
    if ('tagName' in node) {
      // Re-serialize each top-level node through parse5 so any unclosed inner tags
      // (e.g. missing </p>, </b>, implied <tbody>) are closed deterministically.
      const serialized = serialize({ nodeName: '#document-fragment', childNodes: [node] }).trim();
      if (serialized) slices.push(serialized);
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

