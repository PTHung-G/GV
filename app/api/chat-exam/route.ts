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
import { HttpError, jsonError } from '@/lib/server/http';
import { NextRequest } from 'next/server';
import { enforceRateLimit } from '@/lib/server/rate-limit';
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
import { materializeGeneration, reconcileStructure } from '@/lib/structured-exam';
import { splitEmbeddedAnswerKey } from '@/lib/exam-answer-split';
import { compileExamMarkdownToDraft } from '@/lib/exam-markdown';
import { assertSufficientCredits, finishAiUsage, markAiUsageFailed, withAiUsageContext } from '@/lib/server/credits';
import { runAgentHarness } from '@/lib/server/agent-harness';
import { getAgentSkill, getVisualSkillPrompt } from '@/lib/server/agent-skills';
import { buildLibraryContextNotes, getUserLibraryFileDetail } from '@/lib/server/file-library';
import { reviewGeneratedExam } from '@/lib/server/exam-generation-review';
import { mentionsExamScoreSpecification } from '@/lib/server/exam-scoring';
import { NumberedAppendFormatError, numberedAppendTarget, prepareNumberedAppend } from '@/lib/server/exam-question-intent';
import { hasEditableCanvasContent } from '@/lib/canvas-content';
import { examContentHash } from '@/lib/exam-revision';
import { extractLibrarySection, isSourceExtractionRequest, SOURCE_EXTRACTION_PLAN_PREFIX } from '@/lib/server/source-extraction';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SYSTEM = String.raw`[structured-exam-generation] Bạn là trợ lý soạn đề thi cho giáo viên Việt Nam.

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
2. Cấu trúc các phần dùng heading \`###\`. Mặc định với các môn Toán/KHTN/KHXH (trắc nghiệm–tự luận), đánh số lại từ \`Câu 1.\` ở đầu MỖI PHẦN MỚI:
   - \`### PHẦN I. CÂU TRẮC NGHIỆM NHIỀU PHƯƠNG ÁN LỰA CHỌN (… điểm)\`
     *Thí sinh trả lời từ Câu 1 đến Câu n. Mỗi câu hỏi thí sinh chỉ chọn một phương án.*
   - \`### PHẦN II. CÂU TRẮC NGHIỆM ĐÚNG SAI (… điểm)\`
     *Trong mỗi ý **a), b), c), d)** ở mỗi câu, thí sinh chọn đúng hoặc sai.*
     YÊU CẦU CHUYÊN MÔN: 4 ý a), b), c), d) của một câu phải cùng khai thác một bài toán/hàm số/hình vẽ theo mức độ tăng dần (Nhận biết -> Thông hiểu -> Vận dụng), và PHẢI có cả mệnh đề Đúng lẫn mệnh đề Sai.
   - \`### PHẦN III. CÂU TRẮC NGHIỆM TRẢ LỜI NGẮN (… điểm)\` (nếu có)
   - \`### PHẦN IV. TỰ LUẬN (… điểm)\`: câu hỏi phân hoá thực chất từ cơ bản đến vận dụng cao.
   *Tuân thủ đặc thù môn học (nếu đề là Ngoại ngữ hoặc Ngữ văn, KHÔNG ép vào khung 4 phần trên):*
   - **Ngoại ngữ (Tiếng Anh):** Với cấu trúc TN THPT 2025 (QĐ 764/BGDĐT, 50 phút), dùng 40 câu trắc nghiệm đánh số **liên tục** \`**Question 1.**\` đến \`**Question 40.**\` (không reset về 1, không thêm Đúng/Sai hay Trả lời ngắn), gồm điền khuyết quảng cáo (6), tờ rơi (6), sắp xếp hội thoại/thư/đoạn văn (5), điền câu/mệnh đề (5), đọc hiểu 8 câu và đọc hiểu 10 câu. Với THCS/Tiểu học, chia các phần \`### PART A. LISTENING\`, \`### PART B. PHONETICS\`, \`### PART C. LEXICO-GRAMMAR\`, \`### PART D. READING\`, \`### PART E. WRITING\` (trừ khi giáo viên yêu cầu khác). Không chèn tapescript/đáp án vào tờ đề học sinh.
   - **Ngữ văn (CV 3175/BGDĐT):** Chia 2 phần \`### I. ĐỌC HIỂU (4,0 điểm)\` (bọc ngữ liệu trong \`:::context\`, câu hỏi đọc hiểu tự luận) và \`### II. VIẾT (6,0 điểm)\` (nghị luận xã hội và nghị luận văn học).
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

${getVisualSkillPrompt()}
(Tối đa 10 hình vẽ học thuật SVG/TikZ/sơ đồ/đồ thị mỗi đề thi; riêng ảnh minh họa tạo bằng AI kind="ai_image" tối đa 4 ảnh mỗi đề.)

CÔNG THỨC TOÁN:
- Bắt buộc viết bằng LaTeX trong \`$...$\` (inline) hoặc \`$$...$$\` (display). Viết thẳng \`\\frac\`, \`\\sqrt\`, \`\\begin{cases}...\\end{cases}\` (KHÔNG double-escape \`\\\\\`).
- Có thể dùng \`<u>...</u>\` khi cần gạch chân từ/âm tiết (ví dụ phát âm, tìm lỗi sai, từ đồng nghĩa Tiếng Anh). Khi viết ký hiệu tiền tệ trong văn xuôi (ví dụ giá tiền $15), viết \`\$15\` hoặc ghi rõ đơn vị (15 USD) để không nhầm với công thức.

ĐỀ THI HỌC SINH PHẢI SẠCH 100%:
- TUYỆT ĐỐI KHÔNG viết bảng đáp án, lời giải, hướng dẫn chấm hay barem vào đề thi (hệ thống có tab Đáp án & Barem riêng).
- Ghi điểm từng phần ở tiêu đề PHẦN và điểm từng câu tự luận ở đầu câu. Nếu bản đặc tả ghi rõ điểm của câu, dùng đúng mức đó và đối chiếu tổng từng phần trước khi trả đề. Thang điểm mặc định là 10,0 nếu giáo viên hoặc bản đặc tả không yêu cầu mức khác.`;

const SINGLE_QUESTION_SYSTEM = String.raw`[structured-exam-generation] Bạn soạn đúng một câu mới nối vào đề thi của giáo viên. Đề đang mở và lịch sử là ngữ cảnh để hiểu yêu cầu hiện tại. Giữ nguyên các câu đã có và không chép lại chúng.

Trả Exam Markdown, không bọc code fence. Dòng đầu là **Câu N.** (hoặc **Question N.** nếu đề đang mở dùng nhãn Question) tiếp theo là nội dung câu mới, dùng đúng số N ghi trong yêu cầu. Nếu cần nhiều ý nhỏ, viết a), b), c) dưới cùng câu. Nếu là trắc nghiệm, viết mỗi phương án A. đến D. trên một dòng.
Không tạo khung đầu trang, tiêu đề phần, dòng HẾT, thời lượng, đáp án hay lời giải. Nếu yêu cầu nói một bài Toán gồm nhiều ý, thể hiện chúng dưới một câu có đánh số duy nhất.
Dùng $...$ hoặc $$...$$ cho công thức. Với hình Toán, đặc tả dựng hình phải khớp tên điểm và dữ kiện của câu mới.

${getVisualSkillPrompt()}`;

export async function POST(req: NextRequest) {
  let user;
  try {
    user = await requireUser();
    enforceRateLimit('chat-exam', user.id, 30, 60_000);
  } catch (error) { return jsonError(error); }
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
    const original = body?.currentExam?.content ?? '';
    const prompt = typeof body?.prompt === 'string' ? body.prompt : '';
    const extractionPlanned = typeof body?.templatePrompt === 'string' && body.templatePrompt.startsWith(SOURCE_EXTRACTION_PLAN_PREFIX);
    if (body?.intent === 'extract_source' || extractionPlanned ||
      (body?.turnId && isSourceExtractionRequest(prompt) && !hasEditableCanvasContent(original))) {
      if (!body.conversationId || !body.turnId || !prompt.trim() || prompt.length > 24_000 || typeof original !== 'string') {
        throw new HttpError(400, 'Thiếu thông tin lượt chat hoặc yêu cầu trích chưa hợp lệ.', 'invalid_source_extraction');
      }
      if (hasEditableCanvasContent(original)) {
        throw new HttpError(409, 'Đề đang mở đã có nội dung. Hãy mở một đề mới để xem bản trích riêng.', 'canvas_not_empty');
      }
      const extracted = await extractLibrarySection(user.id, body.libraryFileIds, prompt);
      if (!extracted.html && body.intent !== 'extract_source') {
        throw new HttpError(422, extracted.reply, 'source_needs_clarification');
      }
      req.signal.throwIfAborted();
      await claimConversationGeneration(user.id, body.conversationId, body.turnId);
      const payload = extracted.html
        ? { html: extracted.html, action: 'replace' as const, canvasBase: examContentHash(original) }
        : undefined;
      await patchConversationTurn(user.id, body.conversationId, body.turnId, {
        status: 'completed', text: extracted.reply, tool: 'generate_exam', ...(payload ? { payload } : {}),
      });
      return Response.json({
        success: true, action: 'replace', reply: extracted.reply, summary: '', warnings: [],
        requiresReview: true,
        ...(payload ? { exam: { content: payload.html }, canvasBase: payload.canvasBase } : {}),
      } satisfies ChatExamResult);
    }
    await assertSufficientCredits(user.id, 'chat-exam', '/api/chat-exam');
    if (body.conversationId) {
      if (!body.turnId) return new Response(JSON.stringify({ error: 'Thiếu mã lượt chat.', code: 'invalid_turn' }), { status: 400, headers: { 'content-type': 'application/json' } });
      await claimConversationGeneration(user.id, body.conversationId, body.turnId);
      history = await ownedConversationHistory(user.id, body.conversationId, body.turnId);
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
      const libNotes = await buildLibraryContextNotes(user.id, body.libraryFileIds, body.templatePrompt || body.prompt || '', 8);
      const appendNumber = numberedAppendTarget(body.prompt ?? '', body.currentExam?.content ?? '');
      const action = appendNumber === undefined ? decideAction(body) : 'append';
      const scoreRequest = body.prompt || body.messages?.at(-1)?.content || '';
      const scoringNotes = Array.isArray(body.contextNotes)
        ? body.contextNotes.filter((note): note is string => typeof note === 'string').slice(0, 12)
        : [];
      const scoringRequested = action === 'replace' &&
        [scoreRequest, ...scoringNotes, ...libNotes].some(mentionsExamScoreSpecification);
      const scoreFiles = scoringRequested && Array.isArray(body.libraryFileIds)
        ? [...new Set(body.libraryFileIds)].filter(id => typeof id === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/iu.test(id)).slice(0, 6)
        : [];
      // Read selected sources in document order. Relevance-ranked chunks can separate a score row from its section title.
      const scoringSources = await Promise.all(scoreFiles.map(id => getUserLibraryFileDetail(user.id, id)));
      const scoreReview = {
        fullExam: action === 'replace',
        requested: scoringRequested,
        request: scoreRequest,
        sources: [scoreRequest, ...(scoringRequested ? scoringNotes : []), ...scoringSources.flatMap(file => file ? [file.fullText] : [])],
      };
      const requestContext = buildPrompt(body, libNotes, action, appendNumber);
      const messages = [
        { role: 'system' as const, content: appendNumber === undefined ? SYSTEM : SINGLE_QUESTION_SYSTEM },
        { role: 'system' as const, content: remembered || '(chưa có ghi nhớ nào)' },
        ...history,
        { role: 'user' as const, content: requestContext },
      ];

      // Generation is the long part — tens of seconds with nothing to look at.
      // Streaming it lets us count questions as they land and say so.
      sse.progress('generating', 'Đang soạn nội dung đề…');

      const MAX_REPAIR_ATTEMPTS = 2;
      const attemptMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [...messages];
      let html = '';
      let structure: ReturnType<typeof materializeGeneration>['structure'] | undefined;
      const warnings: string[] = [];
      let reviewIssues: string[] = [];

      for (let attempt = 0; attempt <= MAX_REPAIR_ATTEMPTS; attempt += 1) {
        controller.signal.throwIfAborted();
        let seen = 0;
        let lastReport = 0;
        let buffer = '';
        let rawModelText = '';

        const extractLivePreview = (raw: string): string[] => {
          const items: string[] = [];
          const sectionRe = /(?:<h3>\s*|###\s+)((?:PHẦN|PART|SECTION)\s+[^<\n]{3,80})(?:\s*<\/h3>|$)/gim;
          const qRe = /(?:<b>\s*|\*\*)((?:Câu|Bài|Question)\s+\d+[^<\n*]{0,20})(?:<\/b>|\*\*)\s*([^<\n]{0,90})/gi;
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
              const written = (buffer.match(/(?:<b>|\*\*)\s*(?:Câu|Bài|Question)\s+\d+/gi) ?? []).length;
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
          if (appendNumber !== undefined) draft = prepareNumberedAppend(draft, appendNumber);

          const reviewed = await reviewGeneratedExam({
            draft,
            scoring: scoreReview,
            request: [
              [remembered, ...history.slice(-6).map(({ role, content }) => `${role === 'user' ? 'Giáo viên' : 'Trợ lý'}: ${content}`)].filter(Boolean).join('\n').slice(-6000),
              requestContext,
            ].filter(Boolean).join('\n\n'),
            reasoning: body.reasoning ?? 'balanced',
            offline: useOfflineJson,
            signal: controller.signal,
            timeoutMs: body.reasoning === 'deep' ? 60_000 : appendNumber === undefined ? 35_000 : 25_000,
            onProgress: (message) => sse.progress('reviewing_draft', message),
          });
          draft = reviewed.draft;
          reviewIssues = reviewed.issues;
          controller.signal.throwIfAborted();

          warnings.length = 0;
          const MAX_ACADEMIC_FIGURES = 10;
          const MAX_AI_IMAGE_FIGURES = 4;
          let academicFigureCount = 0;
          let aiImageCount = 0;
          const failedFigureInputs: string[] = [];
          // Embed before anchoring: each final block (including SVG) must retain
          // exactly the HTML that materialization validates and assigns an ID to.
          for (const block of draft.blocks) {
            block.html = block.html.replace(
              /<figure\b[^>]*?data-figure(?:-spec)?\s*=\s*(?:"([^"]*)"|'([^']*)')[^>]*>[\s\S]*?<\/figure>/gi,
              (placeholder, dblAttr?: string, sglAttr?: string) => {
                const rawAttr = (dblAttr ?? sglAttr ?? '')
                  .replace(/&quot;/g, '"')
                  .replace(/&#39;/g, "'")
                  .replace(/&amp;/g, '&');
                let isAiImage = false;
                try {
                  const parsedSpec = JSON.parse(rawAttr) as { kind?: string };
                  isAiImage = parsedSpec?.kind === 'ai_image';
                } catch {
                  isAiImage = /"kind"\s*:\s*"ai_image"/i.test(rawAttr);
                }
                if (isAiImage) {
                  aiImageCount += 1;
                  if (aiImageCount <= MAX_AI_IMAGE_FIGURES) return placeholder;
                  warnings.push(`Đề vượt giới hạn ${MAX_AI_IMAGE_FIGURES} ảnh minh họa AI; ảnh bổ sung không được dựng.`);
                  return `<figure class="doc-figure" data-figure-error="">[Ảnh minh họa vượt giới hạn ${MAX_AI_IMAGE_FIGURES} ảnh AI mỗi đề.]</figure>`;
                }
                academicFigureCount += 1;
                if (academicFigureCount <= MAX_ACADEMIC_FIGURES) return placeholder;
                warnings.push(`Đề vượt giới hạn ${MAX_ACADEMIC_FIGURES} hình vẽ học thuật; hình bổ sung không được dựng.`);
                return `<figure class="doc-figure" data-figure-error="">[Hình vẽ vượt giới hạn ${MAX_ACADEMIC_FIGURES} hình học thuật mỗi đề.]</figure>`;
              },
            );
            const figureInput = block.html;
            const embedded = await embedFigures(
              figureInput,
              (done, total) => {
                sse.progress('figures', `Đang dựng hình ${done}/${total} trong khối…`, 2);
              },
              { ownerId: user.id },
            );
            if (embedded.warnings.length && /data-figure-error/i.test(embedded.html)) {
              failedFigureInputs.push(...Array.from(figureInput.matchAll(/<figure\b[^>]*data-figure(?:-spec)?\s*=.*?<\/figure>/gis), ([figure]) => figure.slice(0, 1800)));
            }
            block.html = embedded.html;
            warnings.push(...embedded.warnings);
          }

          const materialized = materializeGeneration(draft, randomUUID);
          const splitCheck = splitEmbeddedAnswerKey(materialized.html);
          html = splitCheck.hasEmbeddedKey ? splitCheck.cleanExamHtml : materialized.html;
          structure = materialized.structure;
          if (splitCheck.hasEmbeddedKey) {
            const preservedIds = new Set(parseFragment(html).childNodes.flatMap((node) =>
              'attrs' in node ? node.attrs.filter(({ name }) => name === 'data-sdt-block').map(({ value }) => value) : [],
            ));
            const cleaned = reconcileStructure(html, {
              version: 1,
              blocks: structure.blocks.filter(({ id }) => preservedIds.has(id)),
              questions: structure.questions.filter(({ bodyBlockIds }) => bodyBlockIds.every((id) => preservedIds.has(id)))
                .map((question) => ({ ...question, contextBlockIds: question.contextBlockIds.filter((id) => preservedIds.has(id)) })),
            });
            if (!cleaned) throw new Error('invalid_generated_structure: đề sau khi tách đáp án không còn đủ khối câu hỏi');
            structure = cleaned;
          }

          // Agent Harness Auto-Repair pass: if any figure failed to render, repair via verify_figure
          if (providerKind() !== 'offline' && /data-figure-error/i.test(html)) {
            const brokenMatches = [...html.matchAll(/<figure\b[^>]*data-figure-error[^>]*>[\s\S]*?<\/figure>/gi)];
            if (brokenMatches.length > 0 && brokenMatches.length <= 4) {
              sse.progress('figures', 'Phát hiện hình vẽ lỗi, Agent đang tự kiểm tra & sửa lại…', 2);
              try {
                const figSkill = getAgentSkill('figure_builder')?.instructions ?? '';
                const repair = await runAgentHarness<{ figures: Array<{ index: number; spec: Record<string, unknown> }> }>({
                  rolePrompt: `Bạn là chuyên gia sửa hình vẽ bị lỗi trong đề thi.\n\n${figSkill}`,
                  goal: `Đề thi có ${brokenMatches.length} hình bị lỗi (${warnings.join(' | ')}).\nNgữ cảnh đề:\n${compactHtmlForAi(html).slice(0, 6000)}\n\nĐặc tả hình ban đầu trong khối bị lỗi:\n${failedFigureInputs.join('\n').slice(0, 6000)}\n\nHãy dựng lại các đặc tả hình bị lỗi, dùng tool verify_figure để kiểm tra render SVG thành công rồi trả action="final".`,
                  finalSchemaDescription: '{"figures":[{"index":0,"spec":{"kind":"...","...":"..."}}]}',
                  includeBuiltinTools: ['verify_figure', 'generate_image', 'load_skill'],
                  ownerId: user.id,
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
                  const anchor = target.match(/\bdata-sdt-block="[a-z0-9_-]+"/i)?.[0];
                  const placeholder = `<figure${anchor ? ` ${anchor}` : ''} data-figure-spec='${JSON.stringify(item.spec).replace(/'/g, '&#39;')}'></figure>`;
                  const fixed = await embedFigures(placeholder, undefined, { ownerId: user.id });
                  if (!/data-figure-error/i.test(fixed.html)) {
                    html = html.replace(target, fixed.html);
                  }
                }
                if (!/data-figure-error/i.test(html)) {
                  warnings.length = 0;
                }
              } catch {
                controller.signal.throwIfAborted();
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
          if (!controller.signal.aborted && attemptErr instanceof NumberedAppendFormatError && attempt >= MAX_REPAIR_ATTEMPTS) {
            console.warn('[chat-exam] numbered append format:', attemptErr.message);
            throw new HttpError(502, `Bản nháp chưa có đúng một Câu ${appendNumber} để chèn. Đề đang mở chưa được thay đổi.`, 'numbered_append_format');
          }
          if (controller.signal.aborted || attemptErr instanceof HttpError || attempt >= MAX_REPAIR_ATTEMPTS) {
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
              appendNumber === undefined
                ? 'Trả Exam Markdown với mỗi đầu câu dạng **Câu N.** và đặc tả hình đúng hướng dẫn. Nếu dùng JSON tương thích, các bodyKeys phải trỏ đúng tới blocks.'
                : `Chỉ trả Exam Markdown của 1 câu mới. Dòng đầu đúng dạng **Câu ${appendNumber}.** rồi đến đề bài. Viết a), b), c) nếu cần các ý nhỏ. Không lặp câu cũ và không thêm phần giải.`,
            ),
          });
        }
      }

      sse.progress('preparing', 'Đang hoàn thiện bản nháp…');

      const issues = [...new Set([...warnings, ...reviewIssues])].slice(0, 24);
      const reply = issues.length
        ? 'Bản nháp đã được lưu. Bạn xem các lưu ý rà soát trước khi đưa vào đề nhé.'
        : action === 'replace' ? 'Đã soạn xong đề. Bạn xem và chỉnh tiếp nhé.' : 'Đã soạn phần bổ sung.';
      // Delta carries the visible text; the client appends it progressively.
      await sse.delta(reply);

      const result: ChatExamResult = {
        success: true,
        action,
        reply,
        summary: body.prompt?.slice(0, 120) ?? '',
        warnings: issues,
        requiresReview: issues.length > 0,
        ...(action === 'replace'
          ? { exam: { title: body.examTitle, content: html, structure } }
          : { content: html, structure }),
      };
      if (body.conversationId && body.turnId) {
        await patchConversationTurn(user.id, body.conversationId, body.turnId, {
          status: 'completed', text: result.reply, tool: 'generate_exam', payload: { html, action, structure }, issues,
        });
      }
      const rawPrompt = body.prompt || body.messages?.[body.messages.length - 1]?.content || '';
      void maybeRememberFromPrompt(user.id, rawPrompt).catch(() => {});
      await finishAiUsage();
      sse.result(result);
    } catch (err) {
      markAiUsageFailed();
      console.error('[chat-exam] generation error:', err);
      if (body.conversationId && body.turnId) {
        await patchConversationTurn(user.id, body.conversationId, body.turnId, {
          status: req.signal.aborted ? 'cancelled' : 'failed',
          text: req.signal.aborted ? 'Đã dừng yêu cầu.' : err instanceof HttpError ? err.message : 'Không soạn được đề. Bạn có thể thử lại.',
        }).catch(() => {}); // A cancelled/completed result is immutable.
      }
      const message = err instanceof Error ? err.message : 'unknown';
      const code = message.startsWith('provider_') ? message.split(':')[0] : 'generate_failed';
      sse.error(err instanceof HttpError
        ? errorBody(err.status, err.message, err.code, requestId)
        : errorBody(502, 'Không soạn được đề lúc này. Hãy thử lại sau ít phút.', code, requestId));
    } finally {
      if (cancelled) clearInterval(cancelled);
    }
  }).catch(async error => {
    const message = error instanceof HttpError ? error.message : 'Chưa thể bắt đầu tác vụ AI. Vui lòng thử lại.';
    if (body.conversationId && body.turnId) {
      await patchConversationTurn(user.id, body.conversationId, body.turnId, { status: 'failed', text: message }).catch(() => {});
    }
    sse.error(errorBody(error instanceof HttpError ? error.status : 500, message, error instanceof HttpError ? error.code : 'generation_failed', requestId));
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

function buildPrompt(body: ChatExamRequest, libraryNotes: string[], action: 'replace' | 'append', appendNumber?: number) {
  const current = body.currentExam?.content;
  const parts = [body.prompt || body.messages?.[body.messages.length - 1]?.content || ''];
  if (body.templatePrompt && body.templatePrompt.trim() !== body.prompt?.trim()) parts.push(`Chi tiết đã xác định cho lượt này: ${body.templatePrompt}`);
  if (appendNumber !== undefined) {
    parts.push(`Chỉ trả đúng 1 câu mới với đầu câu **Câu ${appendNumber}.**, tiếp số của đề hiện tại. Giữ ngữ liệu và hình của câu mới nếu được yêu cầu. Không lặp các câu có sẵn, không thêm tiêu đề phần hay dòng HẾT.`);
  }
  if (current && body.contextSource !== 'none') {
    const compacted = compactHtmlForAi(current).slice(0, 32000);
    parts.push(`---\nĐề đang mở (${action === 'append' ? 'CHỈ soạn các câu/phần bổ sung nối tiếp, KHÔNG lặp lại .doc-header hoặc <h1>' : 'giữ cấu trúc, sửa hoặc soạn theo yêu cầu'}):\n${compacted}`);
  }
  for (const note of [...(body.contextNotes ?? []), ...libraryNotes]) parts.push(`---\nGhi chú / Ngữ liệu tham khảo:\n${note}`);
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

