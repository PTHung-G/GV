/**
 * Model access layer.
 *
 * The clone ships with a deterministic offline provider so the whole pipeline
 * (plan -> generate -> verify) runs without a key. Set AI_API_KEY to route the
 * same calls to a real OpenAI-compatible chat-completions endpoint.
 */
import type { ReasoningLevel } from './chat-exam-types';

export type ContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string | ContentPart[];
};

/** Flattens multimodal content to plain text (used by the offline provider). */
function asText(content: string | ContentPart[]): string {
  if (typeof content === 'string') return content;
  return content
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('\n');
}

export type ModelCall = {
  messages: ChatMessage[];
  reasoning?: ReasoningLevel;
  /** Ask the provider for JSON output where supported. */
  json?: boolean;
  maxTokens?: number;
  signal?: AbortSignal;
};

export type ModelReply = { text: string; model: string };

export type ProviderKind = 'offline' | 'openai-compatible';

export function providerKind(): ProviderKind {
  if (process.env.AI_FORCE_OFFLINE === '1') return 'offline';
  return process.env.AI_API_KEY ? 'openai-compatible' : 'offline';
}

function modelName(): string {
  return process.env.AI_MODEL ?? 'gpt-4o-mini';
}

function isReasoningModel(name: string): boolean {
  return /(?:^|\/)(?:gpt-5|o1|o3|o4)/i.test(name);
}

function reasoningEffortFor(level: ReasoningLevel | undefined): 'none' | 'low' | 'medium' {
  switch (level) {
    case 'fast':
      return 'none';
    case 'deep':
      return 'medium';
    default:
      return 'low';
  }
}

function effectiveMaxTokens(requested: number | undefined, model: string, level: ReasoningLevel | undefined): number {
  const base = requested ?? 2400;
  if (!isReasoningModel(model)) return base;
  if (level === 'fast') return Math.max(base, 600);
  return Math.max(base, 2400);
}

/** Maps the composer's three levels onto provider-specific effort hints. */
function effortHint(level: ReasoningLevel | undefined) {
  switch (level) {
    case 'fast':
      return 'Trả lời ngắn gọn, tối ưu tốc độ.';
    case 'deep':
      return 'Suy luận kỹ, kiểm tra lại từng bước trước khi trả lời.';
    default:
      return 'Cân bằng giữa tốc độ và độ kỹ.';
  }
}

/** Statuses where trying again is the right answer. */
const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);
const MAX_ATTEMPTS = 3;
const CALL_TIMEOUT_MS = 120_000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Honour Retry-After when given, otherwise back off exponentially with jitter. */
function pauseFor(attempt: number, retryAfter: string | null): number {
  if (retryAfter) {
    const seconds = Number(retryAfter);
    if (Number.isFinite(seconds) && seconds > 0) return Math.min(seconds * 1000, 20_000);
    const at = Date.parse(retryAfter);
    if (!Number.isNaN(at)) return Math.min(Math.max(0, at - Date.now()), 20_000);
  }
  return Math.min(600 * 2 ** attempt, 8_000) + Math.floor(Math.random() * 250);
}

/** Bound wrappers/body readers too: not every transport honours fetch's signal. */
function withAbort<T>(operation: () => Promise<T>, signal: AbortSignal): Promise<T> {
  signal.throwIfAborted();
  return new Promise<T>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener('abort', abort, { once: true });
    // Recheck after subscribing and before starting work; never accept a late result.
    if (signal.aborted) { signal.removeEventListener('abort', abort); reject(signal.reason); return; }
    Promise.resolve().then(() => { signal.throwIfAborted(); return operation(); }).then(
      value => { signal.removeEventListener('abort', abort); signal.aborted ? reject(signal.reason) : resolve(value); },
      error => { signal.removeEventListener('abort', abort); reject(signal.aborted ? signal.reason : error); },
    );
  });
}

export async function complete(call: ModelCall): Promise<ModelReply> {
  call.signal?.throwIfAborted();
  if (providerKind() === 'offline') {
    return { text: await offlineComplete(call), model: 'offline-deterministic' };
  }

  const base = (process.env.AI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
  const activeModel = modelName();
  const useReasoningEffort = isReasoningModel(activeModel);
  const messages = [
    ...call.messages.slice(0, 1),
    { role: 'system' as const, content: effortHint(call.reasoning) },
    ...call.messages.slice(1),
  ];

  const buildBody = (includeEffort: boolean) =>
    JSON.stringify({
      model: activeModel,
      messages,
      max_tokens: effectiveMaxTokens(call.maxTokens, activeModel, call.reasoning),
      temperature: 0.6,
      ...(includeEffort ? { reasoning_effort: reasoningEffortFor(call.reasoning) } : {}),
      ...(call.json ? { response_format: { type: 'json_object' } } : {}),
    });

  let allowEffort = useReasoningEffort;
  let lastError: Error = new Error('provider_error');

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
    const signal = call.signal ? AbortSignal.any([call.signal, AbortSignal.timeout(CALL_TIMEOUT_MS)]) : AbortSignal.timeout(CALL_TIMEOUT_MS);
    let res: Response;
    try {
      res = await withAbort(() => fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${process.env.AI_API_KEY}`,
        },
        body: buildBody(allowEffort),
        // A provider that accepted the connection but never answers would
        // otherwise hold a grading job open forever.
        signal,
      }), signal);
    } catch (error) {
      call.signal?.throwIfAborted();
      lastError = new Error(`provider_unreachable: ${error instanceof Error ? error.message : 'unknown'}`);
      if (attempt === MAX_ATTEMPTS - 1) throw lastError;
      await sleep(pauseFor(attempt, null));
      continue;
    }

    if (res.ok) {
      const json = (await withAbort(() => res.json(), signal)) as {
        choices?: Array<{ message?: { content?: string } }>;
        model?: string;
      };
      const text = json.choices?.[0]?.message?.content ?? '';
      if (!text.trim()) throw new Error('provider_empty_response');
      return { text, model: json.model ?? activeModel };
    }

    const detail = await withAbort(() => res.text().catch(() => ''), signal);
    lastError = new Error(`provider_error ${res.status}: ${detail.slice(0, 300)}`);

    if (res.status === 400 && allowEffort && /reasoning_effort/i.test(detail)) {
      allowEffort = false;
      continue;
    }

    // 429 and 5xx are the provider asking us to come back later, not a bug.
    if (!RETRYABLE_STATUS.has(res.status) || attempt === MAX_ATTEMPTS - 1) throw lastError;
    await sleep(pauseFor(attempt, res.headers.get('retry-after')));
  }

  throw lastError;
}

/**
 * Streaming variant. `onDelta` receives text as the provider produces it.
 *
 * This exists so the assistant can say what it is doing *while* it works. A
 * single blocking call gives the teacher one line — "Đang soạn đề…" — for half
 * a minute with no sign of life; the stream lets the caller count questions as
 * they appear and report real progress.
 *
 * Falls back to the blocking call when the provider cannot stream, so a
 * provider that rejects `stream: true` still works.
 */
export async function completeStream(
  call: ModelCall,
  onDelta: (text: string) => void,
): Promise<ModelReply> {
  call.signal?.throwIfAborted();
  if (providerKind() === 'offline') {
    const text = await offlineComplete(call);
    // Chunked so the offline provider behaves like a real stream in dev.
    // AI_OFFLINE_DELAY_MS slows it further — the only way to watch the
    // in-progress UI without a live key.
    const delay = Number(process.env.AI_OFFLINE_DELAY_MS ?? 16);
    for (let i = 0; i < text.length; i += 90) {
      call.signal?.throwIfAborted();
      onDelta(text.slice(i, i + 90));
      if (delay > 0) await sleep(delay);
    }
    return { text, model: 'offline-deterministic' };
  }

  const base = (process.env.AI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
  const activeModel = modelName();
  const messages = [
    ...call.messages.slice(0, 1),
    { role: 'system' as const, content: effortHint(call.reasoning) },
    ...call.messages.slice(1),
  ];

  let res: Response;
  try {
    res = await fetch(`${base}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${process.env.AI_API_KEY}`,
      },
      body: JSON.stringify({
        model: activeModel,
        messages,
        max_tokens: effectiveMaxTokens(call.maxTokens, activeModel, call.reasoning),
        temperature: 0.6,
        stream: true,
        ...(isReasoningModel(activeModel) ? { reasoning_effort: reasoningEffortFor(call.reasoning) } : {}),
        ...(call.json ? { response_format: { type: 'json_object' } } : {}),
      }),
      signal: call.signal ? AbortSignal.any([call.signal, AbortSignal.timeout(CALL_TIMEOUT_MS)]) : AbortSignal.timeout(CALL_TIMEOUT_MS),
    });
  } catch {
    call.signal?.throwIfAborted();
    return complete(call);
  }

  if (!res.ok || !res.body) {
    // Some compatible providers refuse `stream`; the blocking call is the
    // documented fallback rather than a failed request.
    return complete(call);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let text = '';
  let model = modelName();

  const consumeFrame = (frame: string) => {
    for (const line of frame.split(/\r?\n/)) {
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      let json: { model?: string; choices?: Array<{ delta?: { content?: string } }> };
      try {
        json = JSON.parse(payload);
      } catch {
        continue;
      }
      if (json.model) model = json.model;
      const piece = json.choices?.[0]?.delta?.content;
      if (piece) {
        text += piece;
        onDelta(piece);
      }
    }
  };

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const frames = buffer.split(/\r?\n\r?\n/);
      buffer = frames.pop() ?? '';
      for (const frame of frames) consumeFrame(frame);
    }
    buffer += decoder.decode();
    if (buffer.trim()) consumeFrame(buffer);
  } finally {
    reader.releaseLock();
  }

  if (!text.trim()) return complete(call);
  return { text, model };
}

/**
 * Offline stand-in. It reads the *structure* of the request (how many questions,
 * which action, which subject) so the pipeline behaves realistically, but the
 * prose is fixed sample content rather than a generated answer.
 */ async function offlineComplete(call: ModelCall): Promise<string> {
    // Dispatch explicit structured generation before legacy action/planner JSON.
    // Conversation history may itself contain an old action response.
    const all = call.messages.map((m: ChatMessage) => asText(m.content)).join('\n');
    const wantsJson = !!call.json || /trả về JSON/i.test(all);
    const system = call.messages.filter(m => m.role === 'system').map(m => asText(m.content)).join('\n');
    if (wantsJson && (/structured-exam-generation/.test(system) ||
        (/"blocks"/.test(system) && /"questions"/.test(system) && /"bodyKeys"/.test(system)))) {
        const prompt = asText([...call.messages].reverse().find(m => m.role === 'user')?.content ?? '');
        return JSON.stringify(offlineStructuredExam(prompt));
    }
    if (wantsJson && /\[editor-autocomplete\]/.test(system)) {
        const userText = asText([...call.messages].reverse().find(m => m.role === 'user')?.content ?? '');
        return JSON.stringify(offlineAutocomplete(userText));
    }
    if (wantsJson && /\[editor-inline-edit\]/.test(system)) {
        const userText = asText([...call.messages].reverse().find(m => m.role === 'user')?.content ?? '');
        return JSON.stringify(offlineInlineEdit(userText));
    }
    if (wantsJson && /\[latex-assistant\]/.test(system)) {
        const userText = asText([...call.messages].reverse().find(m => m.role === 'user')?.content ?? '');
        return JSON.stringify(offlineLatexAssist(userText));
    }
    if (wantsJson && /\[agent-patch-questions\]/.test(system)) {
        return JSON.stringify({
            patches: [{ index: 0, html: '<p><b>Câu 1.</b> Nội dung câu hỏi đã được cập nhật chuẩn format.</p>' }],
            reply: 'Đã sửa đúng câu hỏi theo yêu cầu và giữ nguyên các câu còn lại.',
        });
    }
    if (wantsJson && /\[ai-figure-svg\]/.test(system)) {
        return JSON.stringify({
            svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 220" width="360" height="220" role="img" aria-label="Hình minh họa"><polygon points="60,180 300,180 180,40" fill="none" stroke="#111111" stroke-width="1.6"/><text x="174" y="28" font-family="Times New Roman, serif" font-style="italic" font-size="15">A</text><text x="44" y="192" font-family="Times New Roman, serif" font-style="italic" font-size="15">B</text><text x="308" y="192" font-family="Times New Roman, serif" font-style="italic" font-size="15">C</text></svg>',
            caption: 'Hình 1',
        });
    }
    if (/\[agent-review\]/.test(system)) {
        return '### 1. Tổng quan & Thang điểm\n- Đề thi có cấu trúc rõ ràng.\n\n### 2. Độ chính xác chuyên môn\n- Các câu hỏi hợp lý, không phát hiện lỗi nghiêm trọng.';
    }
    if (/\[agent-chat\]/.test(system)) {
        return 'Xin chào thầy cô! Tôi có thể hỗ trợ soạn đề, soát lỗi đề đang mở, tạo đáp án & barem hoặc giải thích câu hỏi. Thầy cô cần hỗ trợ phần nào?';
    }
    if (wantsJson && /"decision"/.test(all)) {
        return JSON.stringify({
            decision: 'proceed',
            task_kind: 'generate',
            tool: 'generate_exam',
            template_prompt: 'Soạn đề theo yêu cầu người dùng.',
            operations: [
                'chat',
                'replace_exam'
            ],
            summary: 'Soạn đề mới theo yêu cầu.',
            steps: ['Đọc đề đang mở', 'Soạn đề theo yêu cầu', 'Trình bày theo mẫu A4'],
            notes: [],
            warnings: [],
            clarifications: []
        });
    }
    if (wantsJson && /"action"/.test(all)) {
        return JSON.stringify({
            action: 'replace'
        });
    }
    const lastUser = asText(
        [...call.messages].reverse().find((m: ChatMessage) => m.role === 'user')?.content ?? '',
    );
    return offlineExamHtml(lastUser);
}
function countQuestions(prompt: string): number {
    const m = prompt.match(/(\d+)\s*câu/);
    const n = m ? Number(m[1]) : 5;
    return Math.min(Math.max(n, 1), 20);
}
function offlineExamHtml(prompt: string): string {
    const lower = prompt.toLowerCase();
    const subject = lower.includes('văn') ? 'Ngữ văn' : lower.includes('anh') ? 'Tiếng Anh' : 'Toán';
    const grade = (prompt.match(/lớp\s*(\d+)/) ?? [])[1] ?? '9';
    const total = countQuestions(prompt);
    const questions = Array.from({
        length: total
    }, (_, i)=>{
        const n = i + 1;
        return `<p><b>Câu ${n}.</b> (1,0 điểm) Nội dung câu hỏi số ${n} của đề ${subject} lớp ${grade}.</p>`;
    }).join('');
    return [
        `<h1>ĐỀ KIỂM TRA ${subject.toUpperCase()} – LỚP ${grade}</h1>`,
        `<p style="text-align:center"><b>Thời gian làm bài: 90 phút</b><br>Không kể thời gian phát đề</p>`,
        `<h3>PHẦN I. CÂU HỎI</h3>`,
        questions
    ].join('');
}

/** Local keys only: authoritative identities are minted by the server. */
function offlineStructuredExam(prompt: string) {
    const lower = prompt.toLowerCase();
    const subject = lower.includes('văn') ? 'Ngữ văn' : lower.includes('anh') ? 'Tiếng Anh' : 'Toán';
    const grade = (prompt.match(/lớp\s*(\d+)/) ?? [])[1] ?? '9';
    const blocks = [
        { key: 'header', html: '<div class="doc-header"><div class="doc-header-col"><p><b>TRƯỜNG …</b></p><p>TỔ …</p></div><div class="doc-header-col"><p><b>KIỂM TRA</b></p><p>Thời gian: 90 phút</p></div></div>' },
        { key: 'title', html: `<h1>ĐỀ KIỂM TRA ${subject.toUpperCase()} – LỚP ${grade}</h1>` },
        { key: 'time', html: '<p style="text-align:center"><b>Thời gian làm bài: 90 phút</b></p>' },
        { key: 'section', html: '<h3>PHẦN I. CÂU HỎI</h3>' },
    ];
    const questions = Array.from({ length: countQuestions(prompt) }, (_, index) => {
        const n = index + 1;
        const key = `q${n}`;
        blocks.push({ key, html: `<p><b>Câu ${n}.</b> (1,0 điểm) Nội dung câu hỏi số ${n} của đề ${subject} lớp ${grade}.</p>` });
        return { key: `question${n}`, label: `Câu ${n}`, bodyKeys: [key], contextKeys: [] };
    });
    return { blocks, questions };
}

function offlineAutocomplete(userPrompt: string): { suggestion: string } {
    const lower = userPrompt.toLowerCase();
    const variantMatch = userPrompt.match(/Biến thể gợi ý:\s*(\d+)/i);
    const variant = variantMatch ? Number(variantMatch[1]) : 0;
    const alt = variant % 2 === 1;

    if (/lời giải|hướng dẫn|giải:/i.test(lower)) {
        return {
            suggestion: alt
                ? ' Ta có $\\Delta = b^{2} - 4ac > 0$, suy ra phương trình có hai nghiệm phân biệt $x_{1,2} = \\frac{-b \\pm \\sqrt{\\Delta}}{2a}$.'
                : ' Áp dụng định nghĩa và tính chất đồng biến, ta xét đạo hàm $y\' = 3x^{2} - 3 = 0 \\Leftrightarrow x = \\pm 1$.',
        };
    }
    if (/đúng\/?sai|mệnh đề/i.test(lower)) {
        return {
            suggestion: alt
                ? ' a) Hàm số đồng biến trên $(1; +\\infty)$. b) Đồ thị cắt trục tung tại điểm có tung độ dương.'
                : ' a) Tập xác định của hàm số là $D = \\mathbb{R}$. b) Giá trị cực tiểu của hàm số bằng $-2$.',
        };
    }
    if (/\ba\.\s/i.test(lower) && !/\bd\.\s/i.test(lower)) {
        return {
            suggestion: alt
                ? ' B. $x = 2$.   C. $x = -2$.   D. Vô nghiệm.'
                : ' B. $1$.   C. $-1$.   D. $0$.',
        };
    }
    if (/đồ thị|hàm số|cực trị|đạo hàm/i.test(lower)) {
        return {
            suggestion: alt
                ? ' Khi đó giá trị cực đại của hàm số đã cho bằng $4$ tại $x = -1$.'
                : ' Tìm tất cả các giá trị thực của tham số $m$ để hàm số đồng biến trên $\\mathbb{R}$.',
        };
    }
    return {
        suggestion: alt
            ? ' Biết $x \\ge 0$ và biểu thức đạt giá trị nhỏ nhất tại $x = 4$.'
            : ' Tính giá trị biểu thức $P = x_{1}^{2} + x_{2}^{2}$ biết $x_{1}, x_{2}$ là hai nghiệm của phương trình.',
    };
}

function offlineInlineEdit(userPrompt: string): { html: string; summary: string } {
    const instructionMatch = userPrompt.match(/Yêu cầu:\s*([^\n]+)/);
    const instruction = (instructionMatch?.[1] ?? '').toLowerCase();
    const htmlMatch = userPrompt.match(/Đoạn HTML gốc:\s*\n([\s\S]*?)$/);
    const original = (htmlMatch?.[1] ?? '<p><b>Câu hỏi mẫu.</b> Tính giá trị của $x$.</p>').trim();

    if (/đúng\/?sai|thpt 2025/.test(instruction)) {
        return {
            html: '<p><b>Câu hỏi (Đúng/Sai).</b> Xét tính đúng sai của các mệnh đề sau về hàm số $y = x^{3} - 3x + 2$:</p><p>a) Tập xác định của hàm số là $D = \\mathbb{R}$.</p><p>b) Đạo hàm của hàm số là $y\' = 3x^{2} - 3$.</p><p>c) Hàm số đạt cực đại tại $x = 1$.</p><p>d) Giá trị nhỏ nhất của hàm số trên $[0; 2]$ bằng $0$.</p>',
            summary: 'Đã chuyển sang dạng Đúng/Sai 4 ý chuẩn THPT 2025.',
        };
    }
    if (/trắc nghiệm|a–d|4 lựa chọn/.test(instruction)) {
        return {
            html: '<p><b>Câu hỏi.</b> Nghiệm của phương trình $2x - 6 = 0$ là</p><div class="doc-grid"><div class="doc-grid-cell"><p>A. $x = 3$.</p></div><div class="doc-grid-cell"><p>B. $x = -3$.</p></div><div class="doc-grid-cell"><p>C. $x = 2$.</p></div><div class="doc-grid-cell"><p>D. $x = 6$.</p></div></div>',
            summary: 'Đã chuyển thành câu hỏi trắc nghiệm 4 lựa chọn A–D.',
        };
    }
    if (/trả lời ngắn/.test(instruction)) {
        return {
            html: '<p><b>Câu hỏi (Trả lời ngắn).</b> Cho phương trình $x^{2} - 5x + 6 = 0$. Tính tổng bình phương hai nghiệm $x_{1}^{2} + x_{2}^{2}$ (viết kết quả dạng số nguyên).</p>',
            summary: 'Đã chuyển sang dạng trả lời ngắn chuẩn THPT 2025.',
        };
    }
    if (/lời giải|barem|thang điểm/.test(instruction)) {
        return {
            html: `${original}<p><b>Hướng dẫn giải:</b> Ta biến đổi tương đương biểu thức đã cho để thu được nghiệm $x = 3$ (0,5 điểm). Kết luận đúng theo yêu cầu đề bài (0,5 điểm).</p>`,
            summary: 'Đã bổ sung lời giải chi tiết và phân bổ thang điểm.',
        };
    }
    if (/tăng độ khó|vận dụng/.test(instruction)) {
        return {
            html: `${original.replace(/<\/p>$/, '')} <i>(Nâng cao: Biện luận theo tham số thực $m$ để kết quả thoả mãn điều kiện cho trước.)</i></p>`,
            summary: 'Đã nâng mức độ câu hỏi lên Vận dụng / Vận dụng cao.',
        };
    }
    if (/đổi số liệu/.test(instruction)) {
        const tweaked = original.replace(/\d+/g, (digits) => {
            const val = Number(digits);
            if (!Number.isFinite(val) || val === 0 || val === 1) return digits;
            return String(val + 2);
        });
        return {
            html: tweaked !== original ? tweaked : `<p><b>Câu hỏi (đã đổi số liệu).</b> Giải phương trình $2x + 7 = 15$.</p>`,
            summary: 'Đã tạo biến thể đổi số liệu tương đương, giữ nguyên cấu trúc.',
        };
    }
    return {
        html: original.replace(/\s+/g, ' ').trim() || '<p>Nội dung đã được chuẩn hoá.</p>',
        summary: 'Đã biên tập và chuẩn hoá diễn đạt câu hỏi.',
    };
}

function offlineLatexAssist(userPrompt: string): { latex: string; display: boolean } {
    const lower = userPrompt.toLowerCase();
    if (/tích phân|nguyên hàm|integral/.test(lower)) {
        return { latex: '\\int_{0}^{1} (x^{2} + 1)\\,dx', display: true };
    }
    if (/hệ phương trình|hpt|system/.test(lower)) {
        return { latex: '\\begin{cases} 2x + y = 5 \\\\ x - y = 1 \\end{cases}', display: true };
    }
    if (/giới hạn|lim/.test(lower)) {
        return { latex: '\\lim_{x \\to +\\infty} \\frac{2x + 1}{x - 3} = 2', display: false };
    }
    if (/bậc hai|nghiệm|căn|delta/.test(lower)) {
        return { latex: 'x = \\frac{-b \\pm \\sqrt{b^{2} - 4ac}}{2a}', display: false };
    }
    if (/ảnh|ocr|image/.test(lower)) {
        return { latex: '\\frac{a^{2} + b^{2}}{2} \\ge ab', display: false };
    }
    return { latex: 'x^{2} - 4x + 3 = 0', display: false };
}
