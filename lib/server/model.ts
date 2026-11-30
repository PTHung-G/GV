/**
 * Model access layer.
 *
 * The deterministic provider is available when explicitly enabled for local testing.
 */
import type { ReasoningLevel } from './chat-exam-types';
import { raiseModelAlert } from './ai-alerts';
import {
  isHardFatalProviderError,
  recordEndpointFailure,
  recordEndpointSuccess,
  resolveModelPipeline,
  type ResolvedCandidate,
} from './ai-router';
import { getAiUsageContext, recordAiUsage, type TokenUsage } from './credits';
import { HttpError } from './http';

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

type RawProviderUsage = {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  prompt_cache_hit_tokens?: number;
  prompt_tokens_details?: { cached_tokens?: number };
  completion_tokens_details?: { reasoning_tokens?: number };
};

function estimateTokens(text: string): number {
  const len = text.trim().length;
  return len ? Math.max(1, Math.ceil(len / 3.5)) : 0;
}

function buildTokenUsage(
  raw: RawProviderUsage | undefined,
  messages: ChatMessage[],
  outputText: string,
  latencyMs: number,
  isOffline = false,
): TokenUsage {
  if (isOffline) {
    return { promptTokens: 0, completionTokens: 0, cachedTokens: 0, thinkingTokens: 0, totalTokens: 0, latencyMs };
  }
  const inputStr = messages.map((m) => asText(m.content)).join('\n');
  const promptTokens =
    typeof raw?.prompt_tokens === 'number' && Number.isFinite(raw.prompt_tokens)
      ? raw.prompt_tokens
      : estimateTokens(inputStr);
  const completionTokens =
    typeof raw?.completion_tokens === 'number' && Number.isFinite(raw.completion_tokens)
      ? raw.completion_tokens
      : estimateTokens(outputText);
  const cachedTokens = Number(raw?.prompt_cache_hit_tokens ?? raw?.prompt_tokens_details?.cached_tokens ?? 0) || 0;
  const thinkingTokens = Number(raw?.completion_tokens_details?.reasoning_tokens ?? 0) || 0;
  const totalTokens =
    typeof raw?.total_tokens === 'number' && Number.isFinite(raw.total_tokens)
      ? raw.total_tokens
      : promptTokens + completionTokens;
  return { promptTokens, completionTokens, cachedTokens, thinkingTokens, totalTokens, latencyMs };
}

export type ModelCall = {
  messages: ChatMessage[];
  reasoning?: ReasoningLevel;
  /** Ask the provider for JSON output where supported. */
  json?: boolean;
  maxTokens?: number;
  signal?: AbortSignal;
};

export type ModelReply = { text: string; model: string; usage?: TokenUsage };

export type ProviderKind = 'offline' | 'openai-compatible';

/**
 * Extracts and parses a JSON object from model output, repairing common unescaped
 * LaTeX backslashes (e.g. `\sqrt`, `\int`, `\cdot` emitted as single `\`).
 */
export function safeParseModelJson<T = unknown>(raw: string): T {
  const trimmed = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```\s*$/i, '')
    .trim();
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  const candidate =
    trimmed.startsWith('{') ? trimmed : start >= 0 && end > start ? trimmed.slice(start, end + 1) : trimmed;
  try {
    return JSON.parse(candidate) as T;
  } catch {
    const repaired = candidate.replace(/\\(?!["\\/bfnrtu])/g, '\\\\');
    return JSON.parse(repaired) as T;
  }
}

/**
 * Formats an execution/validation error as explicit feedback for the model
 * so the retry attempt knows exactly what failed and what to avoid.
 */
export function buildModelRetryFeedback(err: unknown, extraHint?: string): string {
  const msg = err instanceof Error ? err.message : String(err);
  return [
    `Phản hồi trước của bạn bị lỗi hệ thống và không thể áp dụng: "${msg}".`,
    extraHint ?? '',
    'Hãy kiểm tra nguyên nhân lỗi trên, tránh lặp lại lỗi đó và trả về đúng định dạng đã yêu cầu.',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Runs `complete(call)` and validates the result with `parseAndValidate`.
 * Whenever parsing or validation throws, feeds the exact error back to the model
 * (alongside its previous faulty reply) so it can self-correct on retry.
 */
export async function completeWithRetry<T>(
  call: ModelCall,
  parseAndValidate: (rawText: string, model: string) => Promise<T> | T,
  options?: { maxRetries?: number; hint?: string },
): Promise<{ result: T; text: string; model: string }> {
  const maxRetries = options?.maxRetries ?? 2;
  const attemptMessages: ChatMessage[] = [...call.messages];

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    call.signal?.throwIfAborted();
    const reply = await complete({ ...call, messages: attemptMessages });
    try {
      const result = await parseAndValidate(reply.text, reply.model);
      return { result, text: reply.text, model: reply.model };
    } catch (err) {
      if (call.signal?.aborted || attempt >= maxRetries) {
        throw err;
      }
      if (reply.text.trim()) {
        attemptMessages.push({ role: 'assistant', content: reply.text.slice(0, 3000) });
      }
      attemptMessages.push({
        role: 'user',
        content: buildModelRetryFeedback(err, options?.hint),
      });
    }
  }

  throw new Error('model_retry_exhausted');
}

export function providerKind(): ProviderKind {
  return process.env.AI_FORCE_OFFLINE === '1' ? 'offline' : 'openai-compatible';
}

async function resolveCallModels(call: ModelCall) {
  const requiresVision = callHasImages(call.messages);
  const candidates = await resolveModelPipeline({ requiresVision, reasoning: call.reasoning });
  if (!candidates.length) {
    throw new HttpError(
      503,
      requiresVision
        ? 'Hiện chưa có model đọc ảnh khả dụng. Quản trị viên có thể kiểm tra mục Model & Fallback.'
        : 'Hiện chưa có model AI văn bản khả dụng. Quản trị viên có thể kiểm tra mục Model & Fallback.',
      requiresVision ? 'VISION_MODEL_UNAVAILABLE' : 'AI_MODEL_UNAVAILABLE',
    );
  }
  return candidates;
}

function modelName(): string {
  return process.env.AI_MODEL ?? 'gpt-4o-mini';
}

function isReasoningModel(name: string): boolean {
  return /(?:^|\/)(?:gpt-5|o1|o3|o4)/i.test(name);
}

function isDeepSeekThinkingModel(name: string): boolean {
  return /(?:^|\/)deepseek-(?:flash|reasoner|v4)/i.test(name);
}

function thinkingBodyExtras(name: string, level: ReasoningLevel | undefined, includeEffort: boolean): Record<string, unknown> {
  if (isDeepSeekThinkingModel(name)) {
    return level === 'fast' ? { thinking: { type: 'disabled' } } : {};
  }
  if (includeEffort && isReasoningModel(name)) {
    return { reasoning_effort: reasoningEffortFor(level) };
  }
  return {};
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
  if (isDeepSeekThinkingModel(model)) {
    return level === 'fast' ? base : Math.max(base, 8192);
  }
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

function callHasImages(messages: ChatMessage[]): boolean {
  return messages.some(
    (m) => Array.isArray(m.content) && m.content.some((part) => part.type === 'image_url'),
  );
}

class CandidateFailure extends Error {
  constructor(
    message: string,
    readonly immediateTrip: boolean,
    readonly status: number | null = null,
  ) {
    super(message);
    this.name = 'CandidateFailure';
  }
}

async function executeCandidateBlocking(
  call: ModelCall,
  candidate: ResolvedCandidate,
  hasFallback: boolean,
  forceNoThinking = false,
): Promise<{ text: string; model: string; usage: TokenUsage; latencyMs: number }> {
  const startedAt = Date.now();
  const base = candidate.baseUrl.replace(/\/+$/, '');
  const activeModel = candidate.modelId;
  const useReasoningEffort = isReasoningModel(activeModel);
  const messages = [
    ...call.messages.slice(0, 1),
    { role: 'system' as const, content: effortHint(call.reasoning) },
    ...call.messages.slice(1),
  ];

  // When fallback models exist behind this one, fail over quickly after at most 1 retry.
  const attempts = hasFallback
    ? Math.max(1, Math.min(2, candidate.maxRetries + 1))
    : Math.max(1, Math.min(MAX_ATTEMPTS, candidate.maxRetries + 1));

  let allowEffort = useReasoningEffort;
  let forceDisableThinking = forceNoThinking;
  let lastError: CandidateFailure = new CandidateFailure('provider_error', false);

  const buildAttemptBody = () =>
    JSON.stringify({
      model: activeModel,
      messages,
      max_tokens: effectiveMaxTokens(call.maxTokens, activeModel, forceDisableThinking ? 'fast' : call.reasoning),
      temperature: 0.6,
      ...thinkingBodyExtras(activeModel, forceDisableThinking ? 'fast' : call.reasoning, allowEffort),
      ...(call.json ? { response_format: { type: 'json_object' } } : {}),
    });

  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const timeoutMs = candidate.timeoutMs || CALL_TIMEOUT_MS;
    const signal = call.signal
      ? AbortSignal.any([call.signal, AbortSignal.timeout(timeoutMs)])
      : AbortSignal.timeout(timeoutMs);
    let res: Response;
    try {
      res = await withAbort(
        () =>
          fetch(`${base}/chat/completions`, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              authorization: `Bearer ${candidate.apiKey}`,
            },
            body: buildAttemptBody(),
            signal,
          }),
        signal,
      );
    } catch (error) {
      call.signal?.throwIfAborted();
      const msg = `provider_unreachable: ${error instanceof Error ? error.message : 'unknown'}`;
      lastError = new CandidateFailure(msg, false, null);
      if (attempt === attempts - 1) throw lastError;
      await sleep(pauseFor(attempt, null));
      continue;
    }

    if (res.ok) {
      const json = (await withAbort(() => res.json(), signal)) as {
        choices?: Array<{ message?: { content?: string; reasoning_content?: string } }>;
        model?: string;
        usage?: RawProviderUsage;
      };
      const text = json.choices?.[0]?.message?.content ?? '';
      if (!text.trim()) {
        lastError = new CandidateFailure('provider_empty_response', false, 200);
        if (attempt < attempts - 1) {
          forceDisableThinking = true;
          await sleep(pauseFor(attempt, null));
          continue;
        }
        throw lastError;
      }
      const latencyMs = Date.now() - startedAt;
      const resolvedModel = json.model ?? activeModel;
      const usage = buildTokenUsage(json.usage, call.messages, text, latencyMs);
      return { text, model: resolvedModel, usage, latencyMs };
    }

    const detail = await withAbort(() => res.text().catch(() => ''), signal);
    const errMsg = `provider_error ${res.status}: ${detail.slice(0, 300)}`;

    if (res.status === 400 && allowEffort && /reasoning_effort/i.test(detail)) {
      allowEffort = false;
      continue;
    }

    const fatal = isHardFatalProviderError(res.status, detail);
    lastError = new CandidateFailure(errMsg, fatal, res.status);
    if (fatal || !RETRYABLE_STATUS.has(res.status) || attempt === attempts - 1) {
      throw lastError;
    }
    await sleep(pauseFor(attempt, res.headers.get('retry-after')));
  }

  throw lastError;
}

export async function complete(call: ModelCall): Promise<ModelReply> {
  call.signal?.throwIfAborted();
  const startedAt = Date.now();
  const ctx = getAiUsageContext();

  const runOffline = async (): Promise<ModelReply> => {
    const text = await offlineComplete(call);
    const usage = buildTokenUsage(undefined, call.messages, text, Date.now() - startedAt, true);
    if (ctx) {
      await recordAiUsage({
        userId: ctx.userId,
        feature: ctx.feature,
        endpoint: ctx.endpoint,
        model: 'offline-deterministic',
        reasoning: call.reasoning,
        usage,
        status: 'success',
        meta: ctx.meta,
      });
    }
    return { text, model: 'offline-deterministic', usage };
  };

  if (process.env.AI_FORCE_OFFLINE === '1') {
    return runOffline();
  }

  const candidates = await resolveCallModels(call);

  const failedModels: string[] = [];
  let lastError: Error = new Error('provider_error');

  for (let i = 0; i < candidates.length; i += 1) {
    call.signal?.throwIfAborted();
    const candidate = candidates[i];
    const nextCandidate = candidates[i + 1] ?? null;
    const attemptStartedAt = Date.now();

    try {
      const res = await executeCandidateBlocking(call, candidate, Boolean(nextCandidate));
      await recordEndpointSuccess(candidate, res.latencyMs);
      if (ctx) {
        await recordAiUsage({
          userId: ctx.userId,
          feature: ctx.feature,
          endpoint: ctx.endpoint,
          model: res.model,
          reasoning: call.reasoning,
          usage: res.usage,
          status: 'success',
          costRates: {
            inputCostPer1M: candidate.inputCostPer1M,
            cachedCostPer1M: candidate.cachedCostPer1M,
            outputCostPer1M: candidate.outputCostPer1M,
          },
          meta: {
            ...ctx.meta,
            endpointName: candidate.name,
            failoverDepth: i,
            ...(failedModels.length ? { failoverFrom: failedModels } : {}),
          },
        });
      }
      return { text: res.text, model: res.model, usage: res.usage };
    } catch (err) {
      if (call.signal?.aborted) throw err;
      const failure =
        err instanceof CandidateFailure
          ? err
          : new CandidateFailure(err instanceof Error ? err.message : 'provider_error', false);
      lastError = failure;
      failedModels.push(candidate.modelId);

      await recordEndpointFailure(candidate, failure.message, {
        immediateTrip: failure.immediateTrip,
        nextCandidate,
      });

      if (ctx) {
        await recordAiUsage({
          userId: ctx.userId,
          feature: ctx.feature,
          endpoint: ctx.endpoint,
          model: candidate.modelId,
          reasoning: call.reasoning,
          usage: buildTokenUsage(undefined, call.messages, '', Date.now() - attemptStartedAt),
          status: 'error',
          errorCode: failure.message.slice(0, 120),
          meta: {
            ...ctx.meta,
            endpointName: candidate.name,
            failoverTo: nextCandidate?.modelId ?? null,
          },
        });
      }
    }
  }

  await raiseModelAlert({
    endpointId: null,
    endpointName: 'Toàn bộ Pipeline AI',
    modelId: failedModels.join(' → ') || 'all',
    severity: 'critical',
    kind: 'all_models_down',
    title: 'KHẨN CẤP: Toàn bộ model AI dự phòng đều lỗi!',
    message: `Tất cả ${candidates.length} model trong pipeline đều thất bại. Lỗi cuối: ${lastError.message.slice(0, 240)}`,
  });

  throw lastError;
}

/**
 * Streaming variant with transparent pipeline failover.
 * If a model fails before emitting any text deltas (connection refused, HTTP 4xx/5xx,
 * timeout, or empty stream), it trips/records the failure and immediately streams from
 * the next healthy fallback model in the pipeline.
 */
export async function completeStream(
  call: ModelCall,
  onDelta: (text: string) => void,
): Promise<ModelReply> {
  call.signal?.throwIfAborted();
  const startedAt = Date.now();
  const ctx = getAiUsageContext();

  const runOfflineStream = async (): Promise<ModelReply> => {
    const text = await offlineComplete(call);
    const delay = Number(process.env.AI_OFFLINE_DELAY_MS ?? 16);
    for (let i = 0; i < text.length; i += 90) {
      call.signal?.throwIfAborted();
      onDelta(text.slice(i, i + 90));
      if (delay > 0) await sleep(delay);
    }
    const usage = buildTokenUsage(undefined, call.messages, text, Date.now() - startedAt, true);
    if (ctx) {
      await recordAiUsage({
        userId: ctx.userId,
        feature: ctx.feature,
        endpoint: ctx.endpoint,
        model: 'offline-deterministic',
        reasoning: call.reasoning,
        usage,
        status: 'success',
        meta: ctx.meta,
      });
    }
    return { text, model: 'offline-deterministic', usage };
  };

  if (process.env.AI_FORCE_OFFLINE === '1') {
    return runOfflineStream();
  }

  const candidates = await resolveCallModels(call);

  const messages = [
    ...call.messages.slice(0, 1),
    { role: 'system' as const, content: effortHint(call.reasoning) },
    ...call.messages.slice(1),
  ];

  const failedModels: string[] = [];
  let lastError: Error = new Error('provider_error');

  for (let i = 0; i < candidates.length; i += 1) {
    call.signal?.throwIfAborted();
    const candidate = candidates[i];
    const nextCandidate = candidates[i + 1] ?? null;
    const base = candidate.baseUrl.replace(/\/+$/, '');
    const activeModel = candidate.modelId;
    const attemptStartedAt = Date.now();
    const timeoutMs = candidate.timeoutMs || CALL_TIMEOUT_MS;
    const signal = call.signal
      ? AbortSignal.any([call.signal, AbortSignal.timeout(timeoutMs)])
      : AbortSignal.timeout(timeoutMs);

    let emittedAny = false;
    try {
      const res = await withAbort(
        () =>
          fetch(`${base}/chat/completions`, {
            method: 'POST',
            headers: {
              'content-type': 'application/json',
              authorization: `Bearer ${candidate.apiKey}`,
            },
            body: JSON.stringify({
              model: activeModel,
              messages,
              max_tokens: effectiveMaxTokens(call.maxTokens, activeModel, call.reasoning),
              temperature: 0.6,
              stream: true,
              stream_options: { include_usage: true },
              ...thinkingBodyExtras(activeModel, call.reasoning, true),
              ...(call.json ? { response_format: { type: 'json_object' } } : {}),
            }),
            signal,
          }),
        signal,
      );

      if (!res.ok || !res.body) {
        const detail = await withAbort(() => res.text().catch(() => ''), signal);
        // If this provider simply refuses stream/stream_options with 400, try blocking on the same model.
        if (res.status === 400 && /(stream|stream_options|reasoning_effort)/i.test(detail)) {
          const blocking = await executeCandidateBlocking(call, candidate, Boolean(nextCandidate));
          onDelta(blocking.text);
          await recordEndpointSuccess(candidate, blocking.latencyMs);
          if (ctx) {
            await recordAiUsage({
              userId: ctx.userId,
              feature: ctx.feature,
              endpoint: ctx.endpoint,
              model: blocking.model,
              reasoning: call.reasoning,
              usage: blocking.usage,
              status: 'success',
              costRates: {
                inputCostPer1M: candidate.inputCostPer1M,
                cachedCostPer1M: candidate.cachedCostPer1M,
                outputCostPer1M: candidate.outputCostPer1M,
              },
              meta: {
                ...ctx.meta,
                endpointName: candidate.name,
                failoverDepth: i,
                ...(failedModels.length ? { failoverFrom: failedModels } : {}),
              },
            });
          }
          return { text: blocking.text, model: blocking.model, usage: blocking.usage };
        }

        const fatal = isHardFatalProviderError(res.status, detail);
        throw new CandidateFailure(
          `provider_error ${res.status}: ${detail.slice(0, 300)}`,
          fatal,
          res.status,
        );
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let text = '';
      let model = activeModel;
      let streamUsage: RawProviderUsage | undefined;

      const consumeFrame = (frame: string) => {
        for (const line of frame.split(/\r?\n/)) {
          if (!line.startsWith('data:')) continue;
          const payload = line.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          let json: {
            model?: string;
            usage?: RawProviderUsage;
            choices?: Array<{ delta?: { content?: string } }>;
          };
          try {
            json = JSON.parse(payload);
          } catch {
            continue;
          }
          if (json.model) model = json.model;
          if (json.usage) streamUsage = json.usage;
          const piece = json.choices?.[0]?.delta?.content;
          if (piece) {
            emittedAny = true;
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

      if (!text.trim()) {
        // Retry once blocking with thinking disabled on this same candidate before failing over.
        const blocking = await executeCandidateBlocking(call, candidate, Boolean(nextCandidate), true);
        onDelta(blocking.text);
        await recordEndpointSuccess(candidate, blocking.latencyMs);
        if (ctx) {
          await recordAiUsage({
            userId: ctx.userId,
            feature: ctx.feature,
            endpoint: ctx.endpoint,
            model: blocking.model,
            reasoning: call.reasoning,
            usage: blocking.usage,
            status: 'success',
            costRates: {
              inputCostPer1M: candidate.inputCostPer1M,
              cachedCostPer1M: candidate.cachedCostPer1M,
              outputCostPer1M: candidate.outputCostPer1M,
            },
            meta: {
              ...ctx.meta,
              endpointName: candidate.name,
              failoverDepth: i,
              ...(failedModels.length ? { failoverFrom: failedModels } : {}),
            },
          });
        }
        return { text: blocking.text, model: blocking.model, usage: blocking.usage };
      }

      const latencyMs = Date.now() - attemptStartedAt;
      const usage = buildTokenUsage(streamUsage, call.messages, text, latencyMs);
      await recordEndpointSuccess(candidate, latencyMs);
      if (ctx) {
        await recordAiUsage({
          userId: ctx.userId,
          feature: ctx.feature,
          endpoint: ctx.endpoint,
          model,
          reasoning: call.reasoning,
          usage,
          status: 'success',
          costRates: {
            inputCostPer1M: candidate.inputCostPer1M,
            cachedCostPer1M: candidate.cachedCostPer1M,
            outputCostPer1M: candidate.outputCostPer1M,
          },
          meta: {
            ...ctx.meta,
            endpointName: candidate.name,
            failoverDepth: i,
            ...(failedModels.length ? { failoverFrom: failedModels } : {}),
          },
        });
      }
      return { text, model, usage };
    } catch (err) {
      if (call.signal?.aborted) throw err;
      const failure =
        err instanceof CandidateFailure
          ? err
          : new CandidateFailure(
              `provider_unreachable: ${err instanceof Error ? err.message : 'unknown'}`,
              false,
            );
      lastError = failure;
      failedModels.push(candidate.modelId);

      await recordEndpointFailure(candidate, failure.message, {
        immediateTrip: failure.immediateTrip,
        nextCandidate: emittedAny ? null : nextCandidate,
      });

      if (ctx) {
        await recordAiUsage({
          userId: ctx.userId,
          feature: ctx.feature,
          endpoint: ctx.endpoint,
          model: candidate.modelId,
          reasoning: call.reasoning,
          usage: buildTokenUsage(undefined, call.messages, '', Date.now() - attemptStartedAt),
          status: 'error',
          errorCode: failure.message.slice(0, 120),
          meta: {
            ...ctx.meta,
            endpointName: candidate.name,
            failoverTo: emittedAny ? null : (nextCandidate?.modelId ?? null),
          },
        });
      }

      // If text deltas were already streamed to the caller, don't splice a second response onto them.
      if (emittedAny) {
        throw failure;
      }
    }
  }

  await raiseModelAlert({
    endpointId: null,
    endpointName: 'Toàn bộ Pipeline AI',
    modelId: failedModels.join(' → ') || 'all',
    severity: 'critical',
    kind: 'all_models_down',
    title: 'KHẨN CẤP: Toàn bộ model AI dự phòng đều lỗi!',
    message: `Tất cả ${candidates.length} model trong pipeline streaming đều thất bại. Lỗi cuối: ${lastError.message.slice(0, 240)}`,
  });

  throw lastError;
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
