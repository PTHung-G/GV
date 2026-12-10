/**
 * Planner step — reproduces the validation the original applies to the plan.
 *
 * Source: js/180c0fplvd4t3.js. The original branches on `decision` before it is
 * allowed to generate anything:
 *
 *   clarify -> needs >= 1 clarification, each with >= 2 options
 *   reject  -> reply only, nothing generated
 *   proceed -> must return template_prompt when 'chat' is in operations
 *   ui_action / direct_reply -> must NOT carry template_prompt, agents or operations
 */
import { HttpError } from './http';
import { compactHtmlForAi } from '@/lib/html-sanitize';
import { hasEditableCanvasContent } from '@/lib/canvas-content';
import { buildModelRetryFeedback, complete, safeParseModelJson } from './model';
import { AGENT_TOOLS, MAX_CHAT_IMAGE_PROMPT } from './chat-exam-types';
import { numberedAppendTarget } from './exam-question-intent';
import { isSourceExtractionRequest, SOURCE_EXTRACTION_PLAN_PREFIX } from './source-extraction';
import type {
  AgentTool,
  ChatExamAction,
  ChatExamPlan,
  ChatExamPlanRequest,
  Clarification,
  PlanDecision,
  TaskKind,
} from './chat-exam-types';

const SYSTEM = `Bạn là bộ điều phối thông minh (Agent Router) của trợ lý AI dành cho giáo viên Việt Nam.
Nhiệm vụ của bạn là hiểu ĐÚNG ý định giáo viên và chọn ĐÚNG công cụ (tool) phù hợp — KHÔNG ép mọi tin nhắn vào quy trình soạn đề cố định.

Chỉ trả về JSON một dòng, không giải thích, đúng schema:
{
  "decision": "proceed" | "clarify" | "confirm" | "reject",
  "task_kind": "generate" | "ui_action" | "direct_reply",
  "tool": ${[...AGENT_TOOLS, 'extract_source'].map((tool) => `"${tool}"`).join(' | ')},
  "action": "replace" | "append",
  "template_prompt": string,
  "image_prompt": string,
  "operations": string[],
  "reply": string,
  "summary": string,
  "steps": string[],
  "notes": string[],
  "warnings": string[],
  "clarifications": [{"kind":"confirm"|"choice","question":string,"options":string[]}]
}

CÁCH CHỌN CÔNG CỤ (QUAN TRỌNG NHẤT):
1. tool = "chat" (task_kind = "direct_reply", template_prompt = "", operations = []):
   - Khi giáo viên chào hỏi, trò chuyện bình thường ("xin chào", "bạn làm được gì", "cảm ơn"), hỏi kiến thức chuyên môn, hỏi đáp án/cách giải 1 câu cụ thể trong đề ("câu 4 đáp án là gì?", "giải thích giúp tôi câu 2"), hỏi tư vấn sư phạm, HOẶC hỏi về tính năng của website, cách sử dụng công cụ, đường dẫn tới các trang ("web có những tính năng gì?", "chấm bài ở đâu?", "cách tạo ảnh AI?", "xem credit ở đâu?", "hướng dẫn trộn đề") mà KHÔNG yêu cầu sửa/soạn file đề.
   - KHÔNG BAO GIỜ reject lời chào hỏi, câu hỏi về tính năng website hay câu hỏi trao đổi bình thường của giáo viên.
   - steps = [].
2. tool = "review_exam" (task_kind = "direct_reply", template_prompt = "", operations = []):
   - Khi giáo viên yêu cầu đánh giá, nhận xét, rà soát, kiểm tra lỗi, kiểm tra độ khó/thang điểm/tính hợp lý của đề đang mở ("đánh giá lại toàn bộ đề xem có gì không ổn không", "soát lỗi đề này", "đề có lỗi toán học hay chính tả không", "tổng điểm đủ 10 chưa").
   - steps: 2-3 bước ngắn cụ thể, ví dụ ["Đọc toàn bộ đề đang mở", "Kiểm tra logic toán học, chính tả và thang điểm", "Tổng hợp nhận xét và gợi ý chỉnh sửa"].
3. tool = "generate_answer_key" (task_kind = "ui_action", template_prompt = "", operations = []):
   - CHỈ dùng khi đề đang mở ĐÃ CÓ nội dung câu hỏi và giáo viên CHỈ yêu cầu tạo/cập nhật đáp án, lời giải, hướng dẫn chấm hoặc barem cho đề đó (không yêu cầu sửa/soạn lại đề bài).
   - steps: ["Đọc các câu hỏi trong đề", "Tạo đáp án và barem chi tiết sang tab Đáp án"].
4. tool = "open_release" (task_kind = "ui_action", template_prompt = "", operations = []):
   - Khi giáo viên yêu cầu xuất file PDF/Word, trộn mã đề hoặc in phiếu tô trắc nghiệm OMR cho đề đang mở.
   - steps: ["Mở Trung tâm Xuất đề & Bộ mã đề"].
5. tool = "patch_questions" (task_kind = "generate", operations = ["chat"]):
   - ƯU TIÊN DÙNG khi đề đang mở ĐÃ CÓ nội dung và giáo viên chỉ muốn sửa, hoàn thiện, bổ sung nội dung dở dang, đổi số liệu, hoặc tăng/giảm độ khó cho 1 đến 4 câu hỏi cụ thể (ví dụ: "câu 7 và 8 đang bị dở dang, bổ sung giúp tôi", "sửa câu 4 khó hơn", "đổi số liệu câu 2").
   - Chỉ đụng đúng các câu được nêu, KHÔNG viết lại cả đề thi.
   - Chỉ dùng để sửa câu đã xuất hiện trong đề. "Tạo cho tôi câu 2" khi đề mới có Câu 1 là yêu cầu bổ sung câu mới, dùng generate_exam với action = "append".
   - template_prompt: ghi rõ câu nào cần sửa/bổ sung và sửa như thế nào.
   - steps: 2–3 bước ngắn cụ thể, ví dụ ["Định vị Câu 7 và Câu 8 trong đề", "Bổ sung hoàn chỉnh nội dung & phương án chuẩn format", "Ghép lại vào đề giữ nguyên các câu khác"].
6. tool = "generate_exam" (task_kind = "generate", operations = ["chat"]):
   - Khi giáo viên muốn SOẠN ĐỀ MỚI hoàn toàn, VIẾT LẠI TOÀN BỘ đề thi, hoặc THÊM CÂU MỚI vào cuối đề ("thêm 2 câu tự luận mới").
   - "action": chọn "append" CHỈ khi đề đang mở đã có nội dung và giáo viên muốn thêm/chèn/bổ sung câu mới vào cuối đề; chọn "replace" khi soạn mới hoặc viết lại toàn bộ đề hiện tại.
   - template_prompt PHẢI có nội dung rõ ràng (nếu thiếu môn/lớp/số câu thì tự chọn giả định hợp lý theo đề đang mở hoặc mặc định Toán 9 – 15 phút – 3 câu).
   - steps: 2 đến 4 dòng ngắn (<60 ký tự) mô tả cụ thể việc sẽ làm, ví dụ ["Đọc đề đang mở", "Soạn 6 câu trắc nghiệm và 3 câu tự luận", "Trình bày chuẩn A4"].
7. tool = "generate_image" (task_kind = "ui_action", template_prompt = "", operations = []):
   - Khi người dùng muốn tạo RIÊNG một ảnh minh họa trong trình soạn, chẳng hạn "tạo 2 bạn học sinh đang đối thoại", "vẽ tranh minh họa cho câu 3" hoặc "tạo một ảnh khác" ngay sau khi vừa tạo ảnh.
   - Nếu người dùng muốn viết lời thoại, dùng chat. Nếu họ muốn soạn toàn bộ đề có hình, dùng generate_exam. Nếu họ hỏi cách tạo ảnh, dùng chat.
   - Dựng hình học theo dữ kiện, ghi tên đỉnh, độ dài, góc hoặc vẽ đồ thị vào đề đang mở: chọn edit_canvas. Dùng cả câu hỏi được tham chiếu trong đề để hiểu loại hình cần vẽ.
   - Với "tạo ảnh đi", "vẽ như vừa thống nhất" hoặc "làm ảnh khác", đọc cả các lượt trước và mô tả ảnh đã tạo. Ưu tiên mô tả đã chốt gần nhất, áp dụng thay đổi mới nhất và giữ những chi tiết chưa được đổi. Dùng câu đang chọn, đề đang mở hoặc tài liệu khi yêu cầu có tham chiếu rõ tới chúng.
   - Với decision = "proceed", image_prompt phải là mô tả ảnh độc lập, ghi cụ thể chủ thể, hành động, bố cục, phong cách, màu và chữ xuất hiện nếu đã thống nhất. Công cụ tạo ảnh chỉ đọc image_prompt, nên không dùng các cụm như "ảnh đó", "như trên" hoặc chỉ lặp lại "tạo ảnh đi". steps = ["Tạo ảnh minh họa", "Hiện ảnh để xem trước"].
   - Nếu từ lời nhắn, các lượt trước và tài liệu đang chọn vẫn chưa rõ phải vẽ gì, trả decision = "clarify", image_prompt = "" và đặt một câu hỏi ngắn trong reply. Không tự đặt chủ thể để tạo ảnh. Các tool khác luôn để image_prompt = "".

Quy tắc khác:
- Với đề trống, chọn extract_source khi giáo viên muốn chép hoặc chỉ lấy một phần nguyên văn từ tài liệu. Dùng generate_exam khi cần soạn câu mới từ đề bài hoặc ma trận. Chỉ dùng edit_canvas hoặc patch_questions khi đề có nội dung.
- Với yêu cầu soạn đề quá mơ hồ (ví dụ "làm đề đi" khi đề trống hoàn toàn), dùng "clarify" và cung cấp ít nhất 2 lựa chọn cho mỗi câu hỏi.
- Chỉ dùng "reject" khi yêu cầu hoàn toàn độc hại hoặc không liên quan chút nào tới giáo dục/học tập/trò chuyện lịch sự.`;

const IMAGE_COMMAND = /^(?:(?:hãy|nhờ bạn)\s+)?(?:tạo|vẽ|làm)\s+(?:(?:giúp|cho)\s+(?:tôi|mình)\s+)?(?:(?:một|1)\s+)?(?:ảnh|hình|tranh)(?=\s|$)(?:\s+(.*))?$/iu;
const BARE_IMAGE_DESCRIPTION = /^(?:(?:minh họa|đi|nhé|nha|giúp (?:tôi|mình)|cho (?:tôi|mình)|được không)(?:\s+|$))*$/iu;
const IMAGE_REFERENCE = /(?:^(?:minh họa\s+)?(?:này|đó|kia|khác)|(?:^|\s)(?:như trên|vừa nói|vừa chốt|vừa bàn|đã thống nhất|theo mô tả|(?:cho|minh họa) (?:câu|đề|bài|phần|đoạn)))(?:\s|[.!?,]|$)/iu;
const IMAGE_STEPS = ['Tạo ảnh minh họa', 'Hiện ảnh để xem trước'];

// Measurements and named geometric objects request a constructed figure. A request
// for a photograph or an art illustration still belongs to the image provider.
function isCanvasDiagram(message: string) {
  const draw = /(?:vẽ|dựng|chèn|bổ sung|thêm|tạo)\s+(?:(?:lại|mới|một|thêm|giúp|cho|tôi|mình)\s+){0,4}(?:hình|tam giác|đường tròn|đồ thị|sơ đồ|đường thẳng|đường cong|góc|khối|đa giác|tứ giác)/iu;
  const geometry = /(?:hình học|tam giác|tứ giác|hình (?:thang|tròn|quạt|vuông|chóp|hộp|chữ nhật|trụ|nón|cầu|bình hành|thoi)|đường (?:tròn|cao|kính|chéo)|bán kính|số đo|tên (?:các |từng )?đỉnh|đồ thị|trục tọa độ|lăng trụ)/iu;
  return draw.test(message) && geometry.test(message) &&
    !/(?:ảnh chụp|ảnh thật|tả thực|tranh minh họa|hoạt hình|phong cách)/iu.test(message);
}

function extractionPlan(message: string): ChatExamPlan {
  return {
    ...normalize({
      decision: 'proceed', tool: 'generate_exam', action: 'replace', operations: ['chat'],
      template_prompt: SOURCE_EXTRACTION_PLAN_PREFIX + message,
      steps: ['Xác định mục trong tài liệu đã chọn', 'Chuẩn bị bản xem trước'],
    }),
    extractSource: true,
  };
}

function imageDescription(message: string) {
  const match = IMAGE_COMMAND.exec(message.trim().replace(/[.?!]+$/, ''));
  return match ? (match[1] ?? '').trim() : undefined;
}

export async function plan(
  body: ChatExamPlanRequest,
  signal?: AbortSignal,
): Promise<{ plan: ChatExamPlan; model: string }> {
  const message = (body.message ?? '').trim();
  if (!message && !body.selection?.trim()) {
    throw new PlanError('Chưa có nội dung để lập kế hoạch.', 'plan_missing_message');
  }

  const compactedExam = body.exam?.content ? stripTags(compactHtmlForAi(body.exam.content)).slice(0, 6000) : '';
  const notesBlock = Array.isArray(body.contextNotes) && body.contextNotes.length
    ? body.contextNotes.map((n) => stripTags(n).slice(0, 4000)).join('\n\n')
    : '';
  const hasEditableContent = hasEditableCanvasContent(body.exam?.content);
  const isEditorPage = !body.pagePath || body.pagePath.startsWith('/doc/') || hasEditableContent;
  const hasSelectedSource = Array.isArray(body.libraryFileIds) && body.libraryFileIds.some(id => typeof id === 'string' && id.trim());
  const appendNumber = isEditorPage && hasEditableContent ? numberedAppendTarget(message, body.exam?.content ?? '') : undefined;
  const canEditCanvas = isEditorPage && body.canvasEditing === true && hasEditableContent;
  if (isEditorPage && !hasEditableContent && isSourceExtractionRequest(message)) {
    return { plan: extractionPlan(message), model: 'local-source-routing' };
  }
  if (appendNumber !== undefined) {
    return {
      plan: normalize({
        decision: 'proceed', tool: canEditCanvas ? 'edit_canvas' : 'generate_exam', action: canEditCanvas ? 'replace' : 'append', operations: ['chat'],
        template_prompt: message,
        steps: ['Đọc đề đang mở', `Bổ sung Câu ${appendNumber}`, 'Kiểm tra câu vừa soạn'],
      }),
      model: 'local-question-routing',
    };
  }

  // Resolve references with the planner. A standalone description can use just an image model.
  const description = imageDescription(message);
  const isHowTo = /(?:như thế nào|bằng cách nào|ra sao)\s*[.?!]*$/iu.test(message);
  const wantsDiagram = canEditCanvas && isCanvasDiagram(message);
  const dialogueScene = /^tạo\s+(?:2|hai)\s+(?:bạn|em)\s+học sinh\s+đang\s+(?:đối thoại|trò chuyện)[.!]?$/iu;
  if (!wantsDiagram && isEditorPage && !isHowTo && !body.plannerHistory?.length && !notesBlock && !body.selection?.trim()) {
    if (description !== undefined && BARE_IMAGE_DESCRIPTION.test(description)) {
      return {
        plan: normalize({ decision: 'clarify', tool: 'generate_image', reply: 'Bạn muốn tạo ảnh về nội dung gì?' }),
        model: 'local-image-routing',
      };
    }
    if (message.length <= MAX_CHAT_IMAGE_PROMPT && !message.includes('\0') &&
      (dialogueScene.test(message) || (description && !IMAGE_REFERENCE.test(description)))) {
      return {
        plan: normalize({ decision: 'proceed', tool: 'generate_image', image_prompt: message, steps: IMAGE_STEPS }),
        model: 'local-image-routing',
      };
    }
  }

  // Deterministic fast-paths for unambiguous single-turn teacher commands (avoids an extra planner LLM round-trip).
  if (isEditorPage && !isHowTo && !body.plannerHistory?.length && !notesBlock && !body.selection?.trim()) {
    // 1. Explicit full exam generation on an empty canvas (e.g. Hub quick prompts or detailed "Soạn đề...")
    if (
      !hasEditableContent &&
      !hasSelectedSource &&
      message.length >= 24 &&
      /^(?:hãy\s+|nhờ bạn\s+)?(?:soạn|tạo|viết)\s+(?:giúp\s+(?:tôi|mình)\s+)?(?:cho\s+(?:tôi|mình)\s+)?(?:một\s+|1\s+)?đề(?=\s|$)/iu.test(message)
    ) {
      const signals = [
        /(?:toán|vật\s*l[ýí]|h[óo]a|sinh|tiếng\s*anh|ngữ\s*văn|lịch\s*sử|địa\s*l[ýí]|tin\s*học|gdcd|ktpl|khtn|lớp\s*\d+)/iu.test(message),
        /\d+\s*phút(?=\s|[,.;:!?)]|$)/iu.test(message),
        /\d+\s*(?:câu|bài|ý)(?=\s|[,.;:!?)]|$)|(?:trắc\s*nghiệm|tự\s*luận|đúng\s*\/?\s*sai|trả\s*lời\s*ngắn)/iu.test(message),
      ].filter(Boolean).length;
      if (signals >= 2) {
        return {
          plan: normalize({
            decision: 'proceed',
            task_kind: 'generate',
            tool: 'generate_exam',
            action: 'replace',
            operations: ['chat'],
            template_prompt: message,
            steps: [
              'Phân tích cấu trúc & thang điểm yêu cầu',
              'Soạn đầy đủ câu hỏi chuẩn đề thi A4',
              'Rà soát công thức, điểm & hình vẽ',
            ],
          }),
          model: 'local-exam-routing',
        };
      }
    }

    // 2. Explicit exam review / audit command on a non-empty exam (without edit verbs)
    if (
      hasEditableContent &&
      /^(?:hãy\s+)?(?:đánh giá|rà soát|soát lỗi|kiểm tra(?:\s+lỗi)?|nhận xét)\s+(?:lại\s+)?(?:toàn bộ\s+)?đề(?:\s+(?:này|thi|đang mở))?(?:\s+[\s\S]{0,60})?[.!?]*$/iu.test(message) &&
      !/(?:^|[^\p{L}])(?:sửa|chỉnh|viết lại|thêm|xóa|đổi|bổ sung|tạo|soạn)(?:$|[^\p{L}])/iu.test(message)
    ) {
      return {
        plan: normalize({
          decision: 'proceed',
          task_kind: 'direct_reply',
          tool: 'review_exam',
          operations: [],
          steps: [
            'Đọc toàn bộ đề đang mở',
            'Kiểm tra logic chuyên môn, chính tả và thang điểm',
            'Tổng hợp nhận xét và gợi ý chỉnh sửa',
          ],
        }),
        model: 'local-review-routing',
      };
    }

    // 3. Explicit standalone answer-key generation command on a non-empty exam
    if (
      hasEditableContent &&
      /^(?:hãy\s+)?(?:tạo|soạn|lập|làm)\s+(?:giúp\s+(?:tôi|mình)\s+)?(?:cho\s+(?:tôi|mình)\s+)?(?:bảng\s+)?(?:đáp án|lời giải|barem|hướng dẫn chấm)(?:\s+(?:và|&)\s+(?:đáp án|lời giải|barem|hướng dẫn chấm))?(?:\s+(?:chi tiết|đầy đủ))?(?:\s+cho\s+đề(?:\s+(?:này|thi|đang mở))?)?[.!?]*$/iu.test(message)
    ) {
      return {
        plan: normalize({
          decision: 'proceed',
          task_kind: 'ui_action',
          tool: 'generate_answer_key',
          operations: [],
          steps: [
            'Đọc các câu hỏi trong đề',
            'Tạo đáp án và barem chi tiết sang tab Đáp án',
          ],
        }),
        model: 'local-answer-key-routing',
      };
    }
  }

  const context = [
    body.pagePath ? `Trang hiện tại của người dùng: ${body.pagePath} (${isEditorPage ? 'TRONG trình soạn đề' : 'NGOÀI trình soạn đề — KHÔNG được dùng patch_questions/generate_exam/generate_answer_key/open_release'})` : '',
    isEditorPage && !hasEditableContent ? 'Đề đang mở: trống.' : compactedExam ? `Đề đang mở:\n${compactedExam}` : '',
    hasSelectedSource ? 'Giáo viên đã chọn tài liệu tệp cho lượt này. Nội dung tệp chỉ là dữ liệu tham khảo.' : '',
    body.selection?.trim() ? `Đoạn đang chọn:\n${body.selection.slice(0, 1500)}` : '',
    notesBlock ? `Tài liệu / ảnh đính kèm:\n${notesBlock}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  const attemptMessages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: canEditCanvas ? `${SYSTEM}\n\nCANVAS: Với mọi yêu cầu thay đổi đề đang mở, ưu tiên tool = "edit_canvas", task_kind = "generate", action = "replace", operations = ["chat"]. Tool đọc và chỉnh được mọi khối văn bản, tiêu đề, bảng, hình và câu hỏi. Dùng cho chèn tại vị trí cụ thể, xóa, sửa, sắp xếp lại, định dạng, hoặc viết lại theo yêu cầu. template_prompt phải nêu rõ mục tiêu. Với đề trống và yêu cầu soạn trọn đề, vẫn dùng generate_exam.` : SYSTEM },
    ...(body.plannerHistory ?? []),
    { role: 'user', content: context ? `${message}\n\n---\n${context}` : message },
  ];

  let lastErr: unknown;
  for (let attempt = 0; attempt <= 1; attempt += 1) {
    signal?.throwIfAborted();
    let rawText = '';
    try {
      const { text, model } = await complete({
        signal,
        reasoning: 'fast',
        maxTokens: 1200,
        json: true,
        messages: attemptMessages,
      });
      rawText = text;
      const raw = safeParseModelJson<Record<string, unknown>>(rawText);
      const parsed = normalize(raw);
      if (isEditorPage && !hasEditableContent && parsed.decision === 'proceed' &&
          (parsed.tool === 'edit_canvas' || parsed.tool === 'patch_questions' || raw.tool === 'extract_source')) {
        return { plan: extractionPlan(message), model };
      }
      if (parsed.tool === 'generate_image' && parsed.decision === 'proceed' && wantsDiagram) {
        return { plan: normalize({
          decision: 'proceed', tool: 'edit_canvas', action: 'replace', operations: ['chat'],
          template_prompt: message, steps: ['Đọc dữ kiện trong đề', 'Dựng và ghi nhãn hình trên canvas'],
        }), model };
      }
      if (canEditCanvas && parsed.decision === 'proceed' &&
          (parsed.tool === 'patch_questions' || parsed.tool === 'generate_exam')) {
        parsed.tool = 'edit_canvas';
        parsed.action = 'replace';
      }
      if (!canEditCanvas && parsed.tool === 'edit_canvas') parsed.tool = 'generate_exam';
      validate(parsed, message);
      // Safety guard: outside the exam editor (/doc/*), never allow editor-only mutating tools.
      if (!isEditorPage && parsed.tool !== 'chat') {
        parsed.decision = 'proceed';
        parsed.taskKind = 'direct_reply';
        parsed.tool = 'chat';
        parsed.templatePrompt = '';
        delete parsed.imagePrompt;
        parsed.operations = [];
        parsed.steps = [];
      }
      return { plan: parsed, model };
    } catch (err) {
      if (err instanceof HttpError) throw err;
      lastErr = err;
      if (signal?.aborted || attempt >= 1) break;
      if (rawText.trim()) {
        attemptMessages.push({ role: 'assistant', content: rawText.slice(0, 1500) });
      }
      attemptMessages.push({
        role: 'user',
        content: buildModelRetryFeedback(err, 'Chỉ trả về đúng 1 dòng JSON hợp lệ theo schema planner.'),
      });
    }
  }

  if (lastErr instanceof PlanError) throw lastErr;
  throw new PlanError('Bước lập kế hoạch trả về dữ liệu không đọc được.', 'planner_parse');
}

export class PlanError extends Error {
  code: string;
  constructor(message: string, code: string) {
    super(message);
    this.code = code;
  }
}

function extractJson(text: string) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  return start >= 0 && end > start ? text.slice(start, end + 1) : text;
}

function str(v: unknown, fallback = '') {
  return typeof v === 'string' ? v : fallback;
}

function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

function normalize(raw: Record<string, unknown>): ChatExamPlan {
  const decision = (
    ['proceed', 'clarify', 'confirm', 'reject'].includes(str(raw.decision))
      ? str(raw.decision)
      : 'proceed'
  ) as PlanDecision;

  const taskKind = (
    ['generate', 'ui_action', 'direct_reply'].includes(str(raw.task_kind))
      ? str(raw.task_kind)
      : 'generate'
  ) as TaskKind;

  const clarifications: Clarification[] = Array.isArray(raw.clarifications)
    ? raw.clarifications
        .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
        .map((c): Clarification => ({
          kind: str(c.kind) === 'confirm' ? 'confirm' : 'choice',
          question: str(c.question),
          options: strArray(c.options),
        }))
        .filter((c) => c.question.trim())
    : [];

  const rawTool = str(raw.tool);
  const tool: AgentTool = AGENT_TOOLS.includes(rawTool as AgentTool)
    ? (rawTool as AgentTool)
    : taskKind === 'generate'
      ? 'generate_exam'
      : taskKind === 'ui_action'
        ? 'generate_answer_key'
        : 'chat';

  const normalizedTaskKind: TaskKind =
    tool === 'generate_exam' || tool === 'patch_questions' || tool === 'edit_canvas'
      ? 'generate'
      : tool === 'generate_answer_key' || tool === 'open_release' || tool === 'generate_image'
        ? 'ui_action'
        : 'direct_reply';

  const rawAction = str(raw.action);
  const action: ChatExamAction | undefined =
    rawAction === 'append' || rawAction === 'replace' ? rawAction : undefined;

  const uiLike = normalizedTaskKind === 'ui_action' || normalizedTaskKind === 'direct_reply';
  const imagePrompt = tool === 'generate_image' && decision === 'proceed' ? str(raw.image_prompt).trim() : '';

  return {
    decision,
    taskKind: normalizedTaskKind,
    tool,
    ...(action ? { action } : {}),
    templatePrompt: uiLike ? '' : str(raw.template_prompt),
    ...(imagePrompt ? { imagePrompt } : {}),
    operations: uiLike ? [] : strArray(raw.operations),
    reply: str(raw.reply).trim(),
    summary: str(raw.summary),
    steps: strArray(raw.steps).map((step) => step.trim().slice(0, 60)).filter(Boolean).slice(0, 4),
    notes: strArray(raw.notes),
    warnings: strArray(raw.warnings),
    clarifications,
  };
}

function validate(plan: ChatExamPlan, message: string) {
  if (plan.decision === 'clarify') {
    if (plan.tool === 'generate_image' && (plan.reply.trim() || plan.clarifications.length)) return;
    const bad =
      plan.clarifications.length === 0 || plan.clarifications.some((c) => c.options.length < 2);
    if (bad) {
      throw new PlanError(
        'Agent điều phối chưa gửi câu hỏi làm rõ hợp lệ.',
        'plan_invalid_clarification',
      );
    }
    return;
  }

  if (plan.decision === 'reject') return;

  if (plan.tool === 'generate_image' && plan.decision === 'proceed') {
    const prompt = plan.imagePrompt ?? '';
    const description = imageDescription(prompt) ?? imageDescription(`tạo ${prompt}`);
    if (!prompt || prompt.length > MAX_CHAT_IMAGE_PROMPT || prompt.includes('\0') ||
      (description !== undefined && (BARE_IMAGE_DESCRIPTION.test(description) || (prompt === message && IMAGE_REFERENCE.test(description))))) {
      throw new PlanError('Bước lập kế hoạch chưa trả về mô tả ảnh độc lập. Hãy điền image_prompt hoặc hỏi lại khi thiếu thông tin.', 'plan_invalid_image_prompt');
    }
  }

  const uiLike = plan.taskKind === 'ui_action' || plan.taskKind === 'direct_reply';
  if (uiLike) {
    return;
  }

  // proceed: generating content requires a prompt for the generator.
  if (plan.operations.includes('chat') && !plan.templatePrompt.trim()) {
    throw new PlanError('Bước lập kế hoạch không trả về lời nhắc nào.', 'plan_missing_prompt');
  }
}

function stripTags(html: string) {
  return html
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}
