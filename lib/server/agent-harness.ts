/**
 * Multi-step Agent Harness (Thought -> Act -> Observe -> Verify).
 *
 * Works uniformly across every AI provider/fallback in `ai-router.ts` by using
 * a structured JSON action envelope (`{ thought, action, args }`) on top of
 * `completeWithRetry`, rather than relying on provider-specific tool-calling APIs.
 */
import { embedFigures } from '@/lib/geometry/embed';
import { renderUniversalFigure, type UniversalFigureSpec } from '@/lib/geometry/universal-figure';
import { solve, type FigureSpec } from '@/lib/geometry/spec';
import { sceneToSvg } from '@/lib/geometry/svg';
import { compileExamMarkdownToDraft } from '@/lib/exam-markdown';
import { getCuratedCatalog, queryCuratedQuestions } from '@/lib/server/curated-bank';
import { getAgentSkill, listAgentSkills } from '@/lib/server/agent-skills';
import { generateExamImage } from '@/lib/server/image-gen';
import { completeWithRetry, safeParseModelJson } from '@/lib/server/model';
import type { ReasoningLevel } from '@/lib/server/chat-exam-types';

export type HarnessToolContext = {
  signal?: AbortSignal;
  ownerId?: string;
};

export type HarnessToolDef = {
  name: string;
  description: string;
  argsSchema: string;
  run: (args: Record<string, unknown>, ctx: HarnessToolContext) => Promise<unknown>;
};

export type HarnessStepEvent = {
  step: number;
  maxSteps: number;
  thought: string;
  action: string;
  observationSummary?: string;
};

export type RunHarnessOptions<TFinal> = {
  rolePrompt: string;
  goal: string;
  finalSchemaDescription: string;
  tools?: HarnessToolDef[];
  includeBuiltinTools?: Array<
    | 'load_skill'
    | 'verify_figure'
    | 'generate_image'
    | 'lint_exam'
    | 'search_curated_bank'
    | 'get_curated_catalog'
  >;
  ownerId?: string;
  maxSteps?: number;
  reasoning?: ReasoningLevel;
  maxTokens?: number;
  signal?: AbortSignal;
  validateFinal?: (data: unknown) => TFinal;
  /** A well-formed final can still require another tool action. Keep the
   * observation in the same transcript and charge it against the step budget. */
  checkCompletion?: (result: TFinal) => string | undefined;
  /** Reserve a final assessment after tool work only when there is an
   * inspectable result. This step cannot run further tools. */
  hasResultToAssess?: () => boolean;
  onStep?: (event: HarnessStepEvent) => void | Promise<void>;
};

const BUILTIN_TOOLS: Record<string, HarnessToolDef> = {
  load_skill: {
    name: 'load_skill',
    description: 'Đọc hướng dẫn chuyên sâu của một skill trước khi thực hiện tác vụ.',
    argsSchema: '{"name":"exam_authoring|figure_builder|image_generation|curated_bank|exam_qa_linter|answer_key_extractor|grading_verifier"}',
    run: async (args) => {
      const name = String(args.name ?? '').trim();
      const skill = getAgentSkill(name);
      if (!skill) {
        return {
          ok: false,
          error: `Không tìm thấy skill "${name}". Các skill hợp lệ: ${listAgentSkills().map((s) => s.id).join(', ')}`,
        };
      }
      return { ok: true, id: skill.id, title: skill.title, instructions: skill.instructions };
    },
  },

  verify_figure: {
    name: 'verify_figure',
    description: 'Dựng thử đặc tả hình vẽ (script, mermaid, chemistry, chart, svg, triangle-right, ...) để kiểm tra có render ra SVG sạch không.',
    argsSchema: '{"spec":{"kind":"mermaid|script|chemistry|chart|svg|...","...":"..."}}',
    run: async (args) => {
      const spec = (args.spec ?? args) as Record<string, unknown>;
      const kind = typeof spec.kind === 'string' ? spec.kind : '';
      if (!kind) {
        return { ok: false, error: 'Thiếu trường "kind" trong đặc tả hình.' };
      }
      try {
        let svg = '';
        if (kind === 'script' || kind === 'chemistry' || kind === 'chart' || kind === 'mermaid' || kind === 'svg') {
          svg = await renderUniversalFigure(spec as unknown as UniversalFigureSpec);
        } else {
          const scene = solve({ ...(spec as unknown as FigureSpec), params: (spec.params as Record<string, unknown>) ?? {} });
          svg = sceneToSvg(scene);
        }
        const hasSvg = /<svg\b[\s\S]*<\/svg>/i.test(svg);
        const hasVar = /var\(--/i.test(svg);
        const labels = Array.from(svg.matchAll(/<text\b[^>]*>([^<]+)<\/text>/gi))
          .map((m) => m[1].trim())
          .filter(Boolean)
          .slice(0, 12);
        return {
          ok: hasSvg && !hasVar,
          svgLength: svg.length,
          labels,
          ...(hasVar ? { warning: 'SVG vẫn còn biến CSS var(--...)' } : {}),
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Không dựng được hình từ đặc tả này.',
        };
      }
    },
  },

  lint_exam: {
    name: 'lint_exam',
    description: 'Kiểm tra chất lượng bản nháp Exam Markdown (:::figure lỗi, lộ đáp án, dấu $ lẻ, số câu).',
    argsSchema: '{"markdown":"..."}',
    run: async (args) => {
      const markdown = String(args.markdown ?? '').trim();
      if (!markdown) return { ok: false, issues: ['Nội dung đề đang rỗng.'] };
      const draft = compileExamMarkdownToDraft(markdown);
      const rawHtml = draft.blocks.map((b) => b.html).join('\n');
      const embedded = await embedFigures(rawHtml);

      const issues: string[] = [...embedded.warnings];
      if (/:::figure/i.test(embedded.html)) {
        issues.push('Còn thẻ :::figure chưa biên dịch thành <figure>.');
      }
      if (/data-figure-error/i.test(embedded.html)) {
        issues.push('Có hình vẽ bị lỗi khi dựng SVG (data-figure-error).');
      }
      if (/(?:^|\n)\s*(?:Đáp án|Lời giải|Hướng dẫn chấm)\s*:/im.test(markdown)) {
        issues.push('Đề học sinh có dấu hiệu bị lộ Đáp án / Lời giải.');
      }
      const unescapedPairs = (markdown.match(/(?<!\\)\$/g) ?? []).length;
      if (unescapedPairs % 2 !== 0) {
        issues.push('Số lượng dấu $ LaTeX bị lẻ (có công thức chưa đóng).');
      }
      return {
        ok: issues.length === 0,
        questionCount: draft.questions.length,
        blockCount: draft.blocks.length,
        issues,
      };
    },
  },

  get_curated_catalog: {
    name: 'get_curated_catalog',
    description: 'Xem danh sách 55 môn học hiện có trong Kho hệ thống.',
    argsSchema: '{}',
    run: async () => {
      const cat = getCuratedCatalog();
      return {
        available: cat.available,
        totalQuestions: cat.stats.questionCount,
        subjects: cat.subjects.map((s) => ({
          slug: s.slug,
          name: s.name,
          grade: s.grade,
          questionCount: s.questionCount,
        })),
      };
    },
  },

  search_curated_bank: {
    name: 'search_curated_bank',
    description: 'Tìm câu hỏi thật trong Kho hệ thống 55 môn.',
    argsSchema: '{"subject":"toan9","q":"từ khóa","type":"mc|ds|p3|essay","cognitive":"nb|th|vd|vdc","limit":5}',
    run: async (args) => {
      const subject = String(args.subject ?? '').trim();
      if (!subject) return { ok: false, error: 'Thiếu mã môn "subject" (vd: toan9, sinh9).' };
      const limit = Math.min(10, Math.max(1, Number(args.limit ?? 5) || 5));
      const res = queryCuratedQuestions({
        subject,
        q: typeof args.q === 'string' ? args.q : undefined,
        type: typeof args.type === 'string' ? args.type : undefined,
        cognitive: typeof args.cognitive === 'string' ? args.cognitive : undefined,
        page: 1,
        pageSize: limit,
      });
      return {
        ok: true,
        total: res.total,
        items: res.items.map((item) => ({
          uid: item.uid,
          type: item.type,
          cognitive: item.cognitive,
          stem: item.stem.slice(0, 400),
          options: item.options,
          subQuestions: item.subQuestions,
          answer: item.answer,
        })),
      };
    },
  },

  generate_image: {
    name: 'generate_image',
    description:
      'Tạo ảnh minh họa phức tạp (con người, sinh vật, cảnh vật, thí nghiệm trực quan) qua Image API. Mặc định vẽ nét mực đen trắng trên nền trắng để in đề thi; chỉ đổi style nếu người dùng yêu cầu.',
    argsSchema: '{"prompt":"mô tả chi tiết bằng tiếng Anh/Việt","style":"line_art|custom (tùy chọn)"}',
    run: async (args, ctx) => {
      const prompt = String(args.prompt ?? '').trim();
      const style = typeof args.style === 'string' ? args.style : null;
      if (!prompt) return { ok: false, error: 'Thiếu trường "prompt" mô tả ảnh.' };
      try {
        const res = await generateExamImage({
          ownerId: ctx.ownerId ?? 'system',
          prompt,
          style,
          signal: ctx.signal,
        });
        return {
          ok: true,
          url: res.url,
          model: res.model,
          styleMode: res.styleMode,
        };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Không tạo được ảnh.',
        };
      }
    },
  },
};

type HarnessEnvelope = {
  thought?: string;
  action?: string;
  args?: Record<string, unknown>;
  result?: unknown;
};

export async function runAgentHarness<TFinal = Record<string, unknown>>(
  opts: RunHarnessOptions<TFinal>,
): Promise<{ result: TFinal; model: string; stepsUsed: number }> {
  const maxSteps = Math.max(2, Math.min(opts.checkCompletion ? 16 : 8, opts.maxSteps ?? 5));
  const toolMap = new Map<string, HarnessToolDef>();
  for (const builtinName of opts.includeBuiltinTools ?? ['load_skill']) {
    const def = BUILTIN_TOOLS[builtinName];
    if (def) toolMap.set(def.name, def);
  }
  for (const custom of opts.tools ?? []) {
    toolMap.set(custom.name, custom);
  }

  const toolsDoc = Array.from(toolMap.values())
    .map((t) => `- ${t.name}(${t.argsSchema}): ${t.description}`)
    .join('\n');

  const skillsSummary = listAgentSkills()
    .map((s) => `- ${s.id}: ${s.description}`)
    .join('\n');

  const systemPrompt = `${opts.rolePrompt}

BẠN ĐANG CHẠY TRONG AGENT HARNESS (THOUGHT -> ACT -> OBSERVE -> VERIFY):
- Ở mỗi bước, hãy trả về DUY NHẤT 1 JSON hợp lệ (không markdown fence):
  1) Để gọi công cụ:
     {"thought":"lý do ngắn gọn","action":"<tên_tool>","args":{...}}
  2) Khi đã kiểm chứng xong và sẵn sàng trả kết quả cuối:
     {"thought":"đã kiểm chứng xong","action":"final","result":${opts.finalSchemaDescription}}

CÔNG CỤ HIỆN CÓ:
${toolsDoc || '(không có tool ngoài, hãy trả action="final")'}

SKILLS CÓ THỂ NẠP QUA load_skill:
${skillsSummary}

NGUYÊN TẮC:
- Nếu cần quy chuẩn chi tiết hoặc gặp lỗi khi kiểm chứng, hãy gọi tool kiểm tra/nạp skill để tự sửa rồi mới xuất "final".
- Tối đa ${maxSteps} bước. ${opts.checkCompletion ? 'Dùng các bước còn lại để chỉnh và kiểm tra khi công cụ báo lỗi.' : 'Ở bước cuối cùng bắt buộc trả "action":"final".'}`;

  const transcript: Array<{ role: 'user' | 'assistant'; content: string }> = [
    { role: 'user', content: opts.goal },
  ];

  let lastModel = 'unknown';

  for (let step = 1; step <= maxSteps + (opts.hasResultToAssess ? 1 : 0); step += 1) {
    opts.signal?.throwIfAborted();
    const assessment = step > maxSteps;
    if (assessment && !opts.hasResultToAssess?.()) break;
    const isLast = step === maxSteps;
    if (assessment) {
      transcript.push({
        role: 'user',
        content: 'Đã hết lượt dùng công cụ. Đối chiếu yêu cầu ban đầu với các thay đổi đã được công cụ xác nhận. Trả action="final" và tóm tắt phần thực sự đã làm. Nếu còn việc dở dang, nêu cụ thể và trả outcome="partial".',
      });
    } else if (isLast) {
      transcript.push({
        role: 'user',
        content: opts.checkCompletion
          ? 'Đây là bước cuối. Nếu bản nháp đáp ứng yêu cầu, hãy tổng hợp kết quả thực tế bằng action="final". Nếu còn thao tác thiết yếu, hãy thực hiện ngay.'
          : 'Đây là bước cuối cùng. Hãy tổng hợp mọi kết quả đã quan sát và trả về ngay {"action":"final","result":...}.',
      });
    }

    const { result: envelope, model } = await completeWithRetry<HarnessEnvelope>(
      {
        reasoning: opts.reasoning ?? 'fast',
        json: true,
        maxTokens: opts.maxTokens ?? 4000,
        signal: opts.signal,
        messages: [{ role: 'system', content: systemPrompt }, ...transcript],
      },
      (raw) => {
        const parsed = safeParseModelJson<HarnessEnvelope>(raw);
        if (!parsed || typeof parsed !== 'object') {
          throw new Error('Phản hồi không phải JSON object hợp lệ.');
        }
        const action = typeof parsed.action === 'string' ? parsed.action.trim() : '';
        if (!action) {
          // Support models returning the final object directly without wrapper
          if (opts.validateFinal) {
            const direct = opts.validateFinal(parsed);
            return { action: 'final', result: direct, thought: 'Hoàn tất trực tiếp.' };
          }
          throw new Error('Thiếu trường "action" trong phản hồi JSON.');
        }
        if (action === 'final') {
          const payload = parsed.result !== undefined ? parsed.result : parsed.args ?? parsed;
          const validated = opts.validateFinal ? opts.validateFinal(payload) : (payload as TFinal);
          return { action: 'final', result: validated, thought: parsed.thought ?? '' };
        }
        if (assessment) throw new Error('Đã hết lượt dùng công cụ. Cần trả action="final" theo kết quả quan sát được.');
        return parsed;
      },
      { maxRetries: 1 },
    );

    lastModel = model;
    const action = (envelope.action ?? '').trim();
    const thought = typeof envelope.thought === 'string' ? envelope.thought : '';

    if (action === 'final') {
      const feedback = opts.checkCompletion?.(envelope.result as TFinal);
      if (feedback) {
        transcript.push({ role: 'assistant', content: JSON.stringify(envelope) });
        transcript.push({ role: 'user', content: feedback });
        continue;
      }
      await opts.onStep?.({ step, maxSteps, thought, action: 'final', observationSummary: 'Hoàn tất' });
      return { result: envelope.result as TFinal, model: lastModel, stepsUsed: step };
    }

    const tool = toolMap.get(action);
    let observation: unknown;
    if (!tool) {
      observation = {
        ok: false,
        error: `Tool "${action}" không tồn tại. Hãy dùng một trong: ${Array.from(toolMap.keys()).join(', ')} hoặc "final".`,
      };
    } else {
      try {
        observation = await tool.run((envelope.args ?? {}) as Record<string, unknown>, {
          signal: opts.signal,
          ownerId: opts.ownerId,
        });
      } catch (err) {
        observation = { ok: false, error: err instanceof Error ? err.message : 'Lỗi thực thi tool.' };
      }
    }

    const obsJson = JSON.stringify(observation);
    await opts.onStep?.({
      step,
      maxSteps,
      thought,
      action,
      observationSummary: obsJson.slice(0, 140),
    });

    transcript.push({ role: 'assistant', content: JSON.stringify({ thought, action, args: envelope.args ?? {} }) });
    transcript.push({
      role: 'user',
      content: `OBSERVATION từ ${action}:\n${obsJson.slice(0, 5000)}${opts.hasResultToAssess ? `\nCòn ${maxSteps - step} bước công cụ. Gộp các sửa đổi đã xác định vào một nhóm và kết thúc khi đạt yêu cầu.` : ''}`,
    });
  }

  throw new Error('Agent Harness đã hết số bước tối đa mà chưa trả về kết quả cuối.');
}
