/**
 * AI Image Generation service for complex exam illustrations (people, scenes,
 * biology/physics/chemistry setups, literature illustrations, etc.).
 *
 * Uses admin-managed endpoints tagged with capability `'image'` in `ai-router.ts`.
 * Default style is crisp black-and-white line art (no color fill) optimized for
 * A4 exam printing, unless the user explicitly asks for another style.
 */
import {
  isHardFatalProviderError,
  recordEndpointFailure,
  recordEndpointSuccess,
  resolveModelPipeline,
} from '@/lib/server/ai-router';
import { recordAiUsage, withAiUsageContext } from '@/lib/server/credits';
import { ImageProviderError, requestProviderImage, type ImageSize } from './image-provider';
import { HttpError } from '@/lib/server/http';
import { buildKey, newObjectName, putObject } from '@/lib/server/storage';

const DEFAULT_LINE_ART_STYLE =
  'Clean black-and-white line art ink illustration on a pure white background. Crisp thin black outlines only, zero color fill, no gradients, no heavy shading, minimalist educational textbook / printable A4 exam worksheet style, clear anatomy and composition, no gibberish text.';

const CUSTOM_STYLE_PATTERNS = [
  /(?:^|[^\p{L}\p{N}_])(?:tô màu|có màu|đầy màu|nhiều màu|màu sắc|màu nước|watercolor|colorful|colored|full color|(?:màu|áo|quần|nền)\s+(?:đỏ|cam|vàng|xanh|lam|tím|hồng|nâu|xám|be|bạc))(?=$|[^\p{L}\p{N}_])/iu,
  /(?:^|[^\p{L}\p{N}_])(?:ảnh thật|chụp thực tế|photorealistic|realistic|photo|3d|hoạt hình|cartoon|anime|manga|pastel|sơn dầu|oil painting|pixel art|sketch màu|chì màu)(?=$|[^\p{L}\p{N}_])/iu,
  /\bstyle\s*[:=]/i,
  /\bphong cách\b/i,
];

export function hasCustomImageStyle(prompt: string, explicitStyle?: string | null): boolean {
  if (explicitStyle && explicitStyle.trim() && explicitStyle.trim() !== 'line_art') {
    return true;
  }
  return CUSTOM_STYLE_PATTERNS.some((re) => re.test(prompt));
}

export function buildImagePrompt(rawPrompt: string, explicitStyle?: string | null): {
  finalPrompt: string;
  styleMode: 'line_art' | 'custom';
} {
  const clean = rawPrompt.trim();
  const isCustom = hasCustomImageStyle(clean, explicitStyle);
  if (isCustom) {
    const styleHint =
      explicitStyle && explicitStyle.trim() && explicitStyle.trim() !== 'line_art'
        ? ` Style: ${explicitStyle.trim()}.`
        : '';
    return {
      finalPrompt: `${clean}.${styleHint} Educational exam illustration, clear composition, avoid garbled text.`,
      styleMode: 'custom',
    };
  }
  return {
    finalPrompt: `${clean}. ${DEFAULT_LINE_ART_STYLE}`,
    styleMode: 'line_art',
  };
}

export type GeneratedImageResult = {
  key: string;
  url: string;
  model: string;
  styleMode: 'line_art' | 'custom';
  finalPrompt: string;
};

type GenerateExamImageInput = {
  ownerId: string;
  prompt: string;
  style?: string | null;
  size?: ImageSize;
  signal?: AbortSignal;
};

export async function generateExamImage(input: GenerateExamImageInput): Promise<GeneratedImageResult> {
  const rawPrompt = input.prompt.trim();
  if (!rawPrompt) {
    throw new HttpError(400, 'Vui lòng nhập mô tả hình ảnh cần tạo.', 'EMPTY_IMAGE_PROMPT');
  }

  const userId = input.ownerId && input.ownerId !== 'system' ? input.ownerId : null;
  return withAiUsageContext({ userId, feature: 'image-gen', endpoint: '/api/images/generate' }, () =>
    generateImage(input, userId),
  );
}

async function generateImage(input: GenerateExamImageInput, userId: string | null): Promise<GeneratedImageResult> {
  const candidates = await resolveModelPipeline({ requiresImage: true });
  if (!candidates.length) {
    throw new HttpError(
      503,
      'Chưa cấu hình model tạo ảnh (capability "Tạo ảnh AI") trong Admin. Vào /admin để thêm API tạo ảnh.',
      'IMAGE_MODEL_NOT_CONFIGURED',
    );
  }

  const { finalPrompt, styleMode } = buildImagePrompt(input.prompt, input.style);
  const size = input.size ?? '1024x1024';

  let lastError: Error | null = null;

  for (const candidate of candidates) {
    const startedAt = Date.now();
    input.signal?.throwIfAborted();
    const timeout = AbortSignal.timeout(candidate.timeoutMs);
    const signal = input.signal ? AbortSignal.any([input.signal, timeout]) : timeout;
    let imageBuffer: Buffer;
    try {
      imageBuffer = await requestProviderImage({
        ...candidate,
        prompt: finalPrompt,
        size,
        signal,
      });
    } catch (err) {
      input.signal?.throwIfAborted();
      const reason = err instanceof Error ? err.message : 'Lỗi không xác định khi tạo ảnh.';
      await recordEndpointFailure(candidate, reason, {
        immediateTrip: err instanceof ImageProviderError && isHardFatalProviderError(err.status, reason),
      });
      lastError = new HttpError(502, 'Không tạo được ảnh minh họa từ dịch vụ AI. Vui lòng thử lại sau.', 'IMAGE_GEN_FAILED');
      continue;
    }

    input.signal?.throwIfAborted();
    const key = buildKey('generated-images', input.ownerId, newObjectName('png'));
    await putObject(key, imageBuffer);

    const latencyMs = Date.now() - startedAt;
    await recordEndpointSuccess(candidate, latencyMs);
    await recordAiUsage({
      userId,
      feature: 'image-gen',
      endpoint: '/api/images/generate',
      model: candidate.modelId,
      usage: {
        promptTokens: 0,
        completionTokens: 0,
        cachedTokens: 0,
        thinkingTokens: 0,
        totalTokens: 0,
        latencyMs,
      },
      status: 'success',
      overrideCostUsd: 0.009,
      meta: { styleMode, size, costSource: 'fixed_image_estimate' },
    });

    return {
      key,
      url: `/api/images/${key}`,
      model: candidate.modelId,
      styleMode,
      finalPrompt,
    };
  }

  throw lastError ?? new HttpError(502, 'Không thể tạo ảnh từ các endpoint hiện có.', 'IMAGE_GEN_FAILED');
}
