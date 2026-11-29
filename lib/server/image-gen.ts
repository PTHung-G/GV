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
import { assertSufficientCredits, recordAiUsage } from '@/lib/server/credits';
import { HttpError } from '@/lib/server/http';
import { buildKey, newObjectName, putObject } from '@/lib/server/storage';

const DEFAULT_LINE_ART_STYLE =
  'Clean black-and-white line art ink illustration on a pure white background. Crisp thin black outlines only, zero color fill, no gradients, no heavy shading, minimalist educational textbook / printable A4 exam worksheet style, clear anatomy and composition, no gibberish text.';

const CUSTOM_STYLE_PATTERNS = [
  /\b(tô màu|có màu|đầy màu|nhiều màu|màu sắc|màu nước|watercolor|colorful|colored|full color)\b/i,
  /\b(ảnh thật|chụp thực tế|photorealistic|realistic|photo|3d|hoạt hình|cartoon|anime|manga|pastel|sơn dầu|oil painting|pixel art|sketch màu|chì màu)\b/i,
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

export async function generateExamImage(input: {
  ownerId: string;
  prompt: string;
  style?: string | null;
  size?: '1024x1024' | '1024x1792' | '1792x1024';
  signal?: AbortSignal;
}): Promise<GeneratedImageResult> {
  const rawPrompt = input.prompt.trim();
  if (!rawPrompt) {
    throw new HttpError(400, 'Vui lòng nhập mô tả hình ảnh cần tạo.', 'EMPTY_IMAGE_PROMPT');
  }

  const isRealUser = Boolean(input.ownerId && input.ownerId !== 'system');
  if (isRealUser) {
    await assertSufficientCredits(input.ownerId, 'image-gen', '/api/images/generate');
  }

  const candidates = await resolveModelPipeline({ requiresImage: true });
  if (!candidates.length) {
    throw new HttpError(
      503,
      'Chưa cấu hình model tạo ảnh (capability "Tạo ảnh AI") trong Admin. Vào /admin để thêm API tạo ảnh.',
      'IMAGE_MODEL_NOT_CONFIGURED',
    );
  }

  const { finalPrompt, styleMode } = buildImagePrompt(rawPrompt, input.style);
  const size = input.size ?? '1024x1024';

  let lastError: Error | null = null;

  for (const candidate of candidates) {
    const startedAt = Date.now();
    try {
      const base = candidate.baseUrl.replace(/\/+$/, '');
      const isOpenRouter =
        candidate.provider === 'openrouter' || base.includes('openrouter.ai');
      const endpointUrl =
        /\/images(?:\/generations)?$/i.test(base)
          ? base
          : isOpenRouter
            ? `${base}/images`
            : `${base}/images/generations`;

      const payload: Record<string, unknown> = isOpenRouter
        ? {
            model: candidate.modelId,
            prompt: finalPrompt,
            aspect_ratio: size === '1024x1792' ? '9:16' : size === '1792x1024' ? '16:9' : '1:1',
          }
        : {
            model: candidate.modelId,
            prompt: finalPrompt,
            n: 1,
            size,
            response_format: 'b64_json',
          };

      const res = await fetch(endpointUrl, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${candidate.apiKey}`,
        },
        body: JSON.stringify(payload),
        signal: input.signal ?? AbortSignal.timeout(candidate.timeoutMs),
      });

      if (!res.ok) {
        const errBody = (await res.text().catch(() => '')).slice(0, 300);
        const msg = `HTTP ${res.status}: ${errBody || res.statusText}`;
        await recordEndpointFailure(candidate, msg, {
          immediateTrip: isHardFatalProviderError(res.status, msg),
        });
        lastError = new HttpError(502, `Lỗi từ model tạo ảnh (${candidate.name}): ${msg}`, 'IMAGE_PROVIDER_ERROR');
        continue;
      }

      type ImagePayloadItem = { b64_json?: string; url?: string; image_url?: { url?: string } };
      const json = (await res.json()) as {
        data?: ImagePayloadItem[];
        images?: ImagePayloadItem[];
      };
      const first = json.data?.[0] ?? json.images?.[0];
      if (!first) {
        throw new Error('Provider không trả về dữ liệu ảnh.');
      }

      const inlineUrl = first.url ?? first.image_url?.url;

      let imageBuffer: Buffer;
      if (first.b64_json) {
        imageBuffer = Buffer.from(first.b64_json, 'base64');
      } else if (inlineUrl && inlineUrl.startsWith('data:image/')) {
        const base64Part = inlineUrl.split(',')[1] ?? '';
        imageBuffer = Buffer.from(base64Part, 'base64');
      } else if (inlineUrl) {
        const imgRes = await fetch(inlineUrl, {
          signal: input.signal ?? AbortSignal.timeout(30_000),
        });
        if (!imgRes.ok) {
          throw new Error(`Không tải được ảnh trả về (${imgRes.status}).`);
        }
        imageBuffer = Buffer.from(await imgRes.arrayBuffer());
      } else {
        throw new Error('Provider trả về thiếu b64_json và url.');
      }

      const key = buildKey('generated-images', input.ownerId, newObjectName('png'));
      await putObject(key, imageBuffer);

      const latencyMs = Date.now() - startedAt;
      await recordEndpointSuccess(candidate, latencyMs);
      await recordAiUsage({
        userId: isRealUser ? input.ownerId : null,
        feature: 'image-gen',
        endpoint: '/api/images/generate',
        model: candidate.modelId,
        usage: {
          promptTokens: 0,
          completionTokens: 6000,
          cachedTokens: 0,
          thinkingTokens: 0,
          totalTokens: 6000,
          latencyMs,
        },
        status: 'success',
        overrideCostUsd: 0.009,
        overrideCredits: 12,
        forceDirectCharge: true,
        meta: { styleMode, size },
      });

      return {
        key,
        url: `/api/images/${key}`,
        model: candidate.modelId,
        styleMode,
        finalPrompt,
      };
    } catch (err) {
      if (err instanceof HttpError) {
        lastError = err;
        continue;
      }
      const msg = err instanceof Error ? err.message : 'Lỗi không xác định khi tạo ảnh.';
      await recordEndpointFailure(candidate, msg);
      lastError = new HttpError(502, `Không tạo được ảnh (${candidate.name}): ${msg}`, 'IMAGE_GEN_FAILED');
    }
  }

  throw lastError ?? new HttpError(502, 'Không thể tạo ảnh từ các endpoint hiện có.', 'IMAGE_GEN_FAILED');
}
