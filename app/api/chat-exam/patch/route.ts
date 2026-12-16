import { enforceRateLimit } from '@/lib/server/rate-limit';
/**
 * Surgical question patcher — POST /api/chat-exam/patch
 *
 * Edits or completes ONLY the specific question unit(s) requested by the teacher
 * (e.g. "câu 7 và 8 đang bị dở dang, bổ sung giúp tôi", "sửa câu 4 khó hơn")
 * without regenerating or touching any other question in the exam.
 */
import { NextRequest } from 'next/server';
import { parseFragment } from 'parse5';
import { namedQuestionRequest } from '@/lib/server/exam-question-intent';
import { requireUser } from '@/lib/server/auth';
import {
  assertConversationTurnRunning,
  claimConversationGeneration,
  ownedConversationHistory,
  patchConversationTurn,
} from '@/lib/server/conversations';
import { HttpError, jsonError } from '@/lib/server/http';
import { buildModelRetryFeedback, complete, providerKind, safeParseModelJson } from '@/lib/server/model';
import { createSseWriter } from '@/lib/server/sse';
import { errorBody, newRequestId, type ReasoningLevel } from '@/lib/server/chat-exam-types';
import { compactHtmlForAi, sanitizeExamHtml } from '@/lib/html-sanitize';
import { embedFigures } from '@/lib/geometry/embed';
import { parsePatchExamMarkdown } from '@/lib/exam-markdown';
import { assertSufficientCredits, finishAiUsage, markAiUsageFailed, withAiUsageContext } from '@/lib/server/credits';
import { getVisualSkillPrompt } from '@/lib/server/agent-skills';
import { buildLibraryContextNotes } from '@/lib/server/file-library';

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

const QUESTION_LEAD_RE = /^\s*((?:Câu|Bài|Question)\s+(?:\d+|mới|new))/i;
const SECTION_RE = /^\s*(?:(?:PHẦN|Phần|SECTION)\s+(?:[IVXLC\d]+|[A-Z])(?=[.:–—-]|\s|$)|(?:PART|Part|Section)\s+(?:[IVXLC\d]+|[A-Z])(?=[.:–—-]|\s|$)|[IVXLC]+\.\s+[A-ZĐ])/u;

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

Trả về bằng định dạng XML + **Exam Markdown** (KHÔNG xuất JSON, KHÔNG bọc code fence \`\`\`):
<patch index="6">
**Câu 7.** Nội dung câu hỏi...
A. Phương án A
B. Phương án B
C. Phương án C
D. Phương án D
</patch>
<summary>Đã bổ sung hoàn chỉnh Câu 7 (Phần I), giữ nguyên toàn bộ các câu còn lại.</summary>

QUY TẮC BẮT BUỘC:
1. "index" PHẢI khớp đúng chỉ số [index] của câu hỏi cần sửa trong danh sách đề bài bên dưới.
2. CHỈ liệt kê những câu cần sửa/bổ sung trong thẻ <patch index="...">.
3. Format Exam Markdown của mỗi câu:
   - Câu trắc nghiệm A–D: \`**Câu n.** ...\` rồi 4 dòng \`A. ...\`, \`B. ...\`, \`C. ...\`, \`D. ...\`.
   - Câu Đúng/Sai: \`**Câu n.** ...\` rồi 4 dòng \`a) ...\`, \`b) ...\`, \`c) ...\`, \`d) ...\`.
   - Câu tự luận: \`**Câu n (… điểm).** ...\`.
   - Không dùng thẻ \`###\` cho câu hỏi.
   - Công thức toán viết bằng LaTeX trong \`$...$\` hoặc \`$$...$$\` (viết thẳng \`\\frac\`, \`\\sqrt\`, KHÔNG double-escape \`\\\\\`).
   - KHÔNG viết đáp án hay lời giải vào câu hỏi học sinh.
4. ${getVisualSkillPrompt()}`;

type PatchRequest = {
  conversationId?: string;
  turnId?: string;
  prompt?: string;
  templatePrompt?: string;
  examTitle?: string;
  currentExam?: { title?: string; content: string };
  libraryFileIds?: string[];
  contextNotes?: string[];
  reasoning?: ReasoningLevel;
};

export async function POST(req: NextRequest) {
  let user;
  try {
    user = await requireUser(); enforceRateLimit('chat-exam-patch', user.id, 40, 60_000);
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
    await assertSufficientCredits(user.id, 'chat-exam-patch', '/api/chat-exam/patch');
    if (body.conversationId) {
      if (!body.turnId) {
        return new Response(
          JSON.stringify({ error: 'Thiếu mã lượt chat.', code: 'invalid_turn' }),
          { status: 400, headers: { 'content-type': 'application/json' } },
        );
      }
      await claimConversationGeneration(user.id, body.conversationId, body.turnId);
      history = await ownedConversationHistory(user.id, body.conversationId, body.turnId);
    }
  } catch (error) {
    return jsonError(error);
  }

  const sse = createSseWriter();

  void withAiUsageContext(
    {
      userId: user.id,
      feature: 'chat-exam-patch',
      endpoint: '/api/chat-exam/patch',
      meta: { promptPreview: (body.prompt ?? '').slice(0, 140) },
    },
    async () => {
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
      const requested = namedQuestionRequest(body.prompt ?? '');

      if (requested && !slices.some(({ questionLabel }) => Number(/\d+/.exec(questionLabel)?.[0]) === requested.number)) {
        throw new HttpError(422, `Đề hiện chưa có Câu ${requested.number} để sửa. Nếu muốn tạo câu mới, hãy ghi “Thêm Câu ${requested.number}” cùng nội dung cần soạn.`, 'question_not_found');
      }

      if (!slices.length) {
        throw new Error('no_questions_found');
      }

      sse.progress('patching', `Đang định vị câu hỏi cần sửa trong ${slices.length} câu…`, 0);

      const indexedSummary = slices
        .map((s) => `[${s.index}] (${s.sectionLabel} · ${s.questionLabel}):\n${compactHtmlForAi(s.html)}`)
        .join('\n\n');

      const libNotes = await buildLibraryContextNotes(user.id, body.libraryFileIds, body.templatePrompt || body.prompt || '', 6);
      const allContextNotes = [...(body.contextNotes ?? []), ...libNotes];
      const userPrompt = [
        body.examTitle ? `Tên đề: ${body.examTitle}` : '',
        `Yêu cầu của giáo viên: ${body.prompt?.trim() || ''}`,
        ...(body.templatePrompt ? [`Chi tiết đã xác định cho lượt này: ${body.templatePrompt}`] : []),
        ...(allContextNotes.length ? [`Ghi chú bổ sung:\n${allContextNotes.join('\n')}`] : []),
        `---\nDanh sách các câu hỏi hiện có trong đề (chỉ trả về patches cho những câu cần sửa):\n${indexedSummary.slice(0, 26000)}`,
      ]
        .filter(Boolean)
        .join('\n\n');

      sse.progress('patching', 'Đang chỉnh sửa đúng các câu được yêu cầu…', 1);

      const MAX_PATCH_RETRIES = 2;
      const attemptMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
        { role: 'system', content: PATCH_SYSTEM },
        ...history,
        { role: 'user', content: userPrompt },
      ];

      let parsed: { patches?: Array<{ index?: unknown; html?: unknown }>; reply?: unknown } = {};
      const patchByIndex = new Map<number, string>();
      const previewLabels: string[] = [];

      for (let attempt = 0; attempt <= MAX_PATCH_RETRIES; attempt += 1) {
        controller.signal.throwIfAborted();
        let rawText = '';
        try {
          const useOfflineJson = providerKind() === 'offline';
          const modelRes = await complete({
            reasoning: body.reasoning === 'deep' ? 'balanced' : 'fast',
            json: useOfflineJson,
            maxTokens: 4500,
            signal: controller.signal,
            messages: attemptMessages,
          });
          rawText = modelRes.text;

          let candidatePatches: Array<{ index: number; html: string }> = [];
          if (rawText.trim().startsWith('{')) {
            parsed = safeParseModelJson<{
              patches?: Array<{ index?: unknown; html?: unknown }>;
              reply?: unknown;
            }>(rawText);
            candidatePatches = (Array.isArray(parsed.patches) ? parsed.patches : []).map((p) => ({
              index: typeof p.index === 'number' ? p.index : Number(p.index),
              html: typeof p.html === 'string' ? p.html.trim() : '',
            }));
          } else {
            const mdParsed = parsePatchExamMarkdown(rawText);
            if (!mdParsed) {
              throw new Error('invalid_patch_markdown: Thiếu thẻ <patch index="...">...</patch> hợp lệ');
            }
            candidatePatches = mdParsed.patches;
            parsed = { reply: mdParsed.summary };
          }

          const validPatches = candidatePatches.filter(
            (p) => Number.isInteger(p.index) && p.index >= 0 && p.index < slices.length && p.html.length > 0,
          );

          if (!validPatches.length) {
            throw new Error(
              `empty_patches: mảng "patches" rỗng hoặc "index" không nằm trong khoảng 0..${slices.length - 1}`,
            );
          }

          patchByIndex.clear();
          previewLabels.length = 0;
          for (const p of validPatches) {
            const embedded = await embedFigures(p.html, undefined, { ownerId: user.id });
            if (embedded.html.includes('data-figure-error') || embedded.warnings.length > 0) {
              throw new Error(
                `figure_render_failed: ${embedded.warnings[0] || 'Hình vẽ :::figure không hợp lệ, hãy sửa lại JSON hoặc SVG.'}`,
              );
            }
            const safe = sanitizeExamHtml(embedded.html, { renderMath: false });
            if (safe.trim()) {
              patchByIndex.set(p.index, safe);
              const slice = slices[p.index];
              previewLabels.push(`${slice.questionLabel} (${slice.sectionLabel.slice(0, 24)})`);
            }
          }

          if (!patchByIndex.size) {
            throw new Error('empty_patches: HTML sau khi làm sạch bị rỗng');
          }
          break;
        } catch (attemptErr) {
          if (controller.signal.aborted || attemptErr instanceof HttpError || attempt >= MAX_PATCH_RETRIES) {
            throw attemptErr;
          }
          console.warn(`[chat-exam/patch] attempt ${attempt + 1} failed, retrying with error feedback:`, attemptErr);
          sse.progress('patching', `Đang tự sửa lỗi và thử lại (lần ${attempt + 2})…`, 1);
          if (rawText.trim()) {
            attemptMessages.push({ role: 'assistant', content: rawText.slice(0, 3000) });
          }
          attemptMessages.push({
            role: 'user',
            content: buildModelRetryFeedback(
              attemptErr,
              `Chỉ số "index" phải nằm trong 0..${slices.length - 1} và "patches" phải chứa ít nhất 1 phần tử có "html" hợp lệ.`,
            ),
          });
        }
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

      await finishAiUsage();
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
      markAiUsageFailed();
      if (body.conversationId && body.turnId) {
        await patchConversationTurn(user.id, body.conversationId, body.turnId, {
          status: req.signal.aborted ? 'cancelled' : 'failed',
          text: req.signal.aborted
            ? 'Đã dừng yêu cầu.'
            : err instanceof HttpError ? err.message : 'Chưa sửa được các câu hỏi vừa nêu. Thầy cô thử nêu rõ số câu hoặc thử lại nhé.',
        }).catch(() => {});
      }
      const message = err instanceof Error ? err.message : 'unknown';
      const code = message.startsWith('provider_') ? message.split(':')[0] : 'patch_failed';
      sse.error(err instanceof HttpError
        ? errorBody(err.status, err.message, err.code, requestId)
        : errorBody(502, 'Chưa sửa được câu hỏi lúc này. Hãy thử lại sau giây lát.', code, requestId));
    } finally {
      if (cancelled) clearInterval(cancelled);
    }
  }).catch(async error => {
    const message = error instanceof HttpError ? error.message : 'Chưa thể bắt đầu tác vụ AI. Vui lòng thử lại.';
    if (body.conversationId && body.turnId) {
      await patchConversationTurn(user.id, body.conversationId, body.turnId, { status: 'failed', text: message }).catch(() => {});
    }
    sse.error(errorBody(error instanceof HttpError ? error.status : 500, message, error instanceof HttpError ? error.code : 'patch_failed', requestId));
  });

  return new Response(sse.stream, { headers: sse.headers });
}
