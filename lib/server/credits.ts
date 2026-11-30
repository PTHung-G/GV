/**
 * Credit pricing, atomic wallet ledger, AI token usage tracking, and audit logs.
 *
 * Uses AsyncLocalStorage so any API route handler can wrap its request in
 * `withAiUsageContext(...)` and every `complete()` / `completeStream()` call
 * inside it is automatically metered, billed, and logged with real token counts.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { hasActiveLiveProvider } from './ai-router';
import { isDatabaseConfigured, query, queryOne } from './db';
import { HttpError } from './http';

export type AiFeatureKey =
  | 'chat-exam'
  | 'chat-exam-patch'
  | 'chat-exam-plan'
  | 'chat-exam-reply'
  | 'inline-ai'
  | 'figure-gen'
  | 'image-gen'
  | 'answer-key'
  | 'exam-image'
  | 'autocomplete'
  | 'grading'
  | 'question-bank'
  | 'other';

export type FeaturePricingRule = {
  key: AiFeatureKey;
  label: string;
  description: string;
  minCredits: number;
  maxCredits: number;
  freeOnSuccess?: boolean;
};

export const FEATURE_PRICING: Record<AiFeatureKey, FeaturePricingRule> = {
  'chat-exam': {
    key: 'chat-exam',
    label: 'Soạn đề thi AI',
    description: 'Sinh đề thi đầy đủ 4 phần theo chuẩn Sở GD&ĐT / THPT 2025',
    minCredits: 5,
    maxCredits: 30,
  },
  'chat-exam-patch': {
    key: 'chat-exam-patch',
    label: 'Sửa câu chọn lọc',
    description: 'Sửa/bổ sung đúng các câu hỏi giáo viên chỉ định',
    minCredits: 2,
    maxCredits: 12,
  },
  'chat-exam-plan': {
    key: 'chat-exam-plan',
    label: 'Lập ma trận đề',
    description: 'Phân tích yêu cầu & lên cấu trúc ma trận câu hỏi',
    minCredits: 1,
    maxCredits: 4,
  },
  'chat-exam-reply': {
    key: 'chat-exam-reply',
    label: 'Hỏi đáp & thẩm định',
    description: 'Trao đổi chuyên môn, kiểm tra sai sót đề thi',
    minCredits: 1,
    maxCredits: 6,
  },
  'inline-ai': {
    key: 'inline-ai',
    label: 'Sửa / Hỏi inline',
    description: 'Chỉnh sửa câu hỏi, đổi số liệu, giải thích hoặc viết LaTeX trực tiếp',
    minCredits: 1,
    maxCredits: 8,
  },
  'figure-gen': {
    key: 'figure-gen',
    label: 'Vẽ hình đa môn AI',
    description: 'Dựng hình Toán 2D/3D, Hóa SMILES, biểu đồ Địa lý, sơ đồ Sinh học',
    minCredits: 2,
    maxCredits: 6,
  },
  'image-gen': {
    key: 'image-gen',
    label: 'Tạo ảnh chất lượng AI',
    description: 'Sinh hình minh họa chất lượng cao theo mô tả đề thi qua Image API',
    minCredits: 12,
    maxCredits: 15,
  },
  'answer-key': {
    key: 'answer-key',
    label: 'Tạo đáp án & barem',
    description: 'Sinh lời giải chi tiết và biểu điểm chấm tự động',
    minCredits: 4,
    maxCredits: 25,
  },
  'exam-image': {
    key: 'exam-image',
    label: 'Đọc ảnh đề thi (OCR)',
    description: 'Nhận diện đề thi, công thức toán từ ảnh chụp',
    minCredits: 3,
    maxCredits: 12,
  },
  autocomplete: {
    key: 'autocomplete',
    label: 'Gợi ý gõ tiếp',
    description: 'Gợi ý câu tiếp theo ngay trong trình soạn thảo (miễn phí)',
    minCredits: 0,
    maxCredits: 0,
    freeOnSuccess: true,
  },
  grading: {
    key: 'grading',
    label: 'Chấm bài AI Vision',
    description: 'Đọc phiếu trả lời & chấm tự luận từ ảnh bài làm học sinh',
    minCredits: 2,
    maxCredits: 10,
  },
  'question-bank': {
    key: 'question-bank',
    label: 'Phân loại ngân hàng câu',
    description: 'Tách câu hỏi, gắn chủ đề và mức độ nhận thức',
    minCredits: 2,
    maxCredits: 10,
  },
  other: {
    key: 'other',
    label: 'Tác vụ AI khác',
    description: 'Các yêu cầu xử lý AI bổ trợ',
    minCredits: 1,
    maxCredits: 8,
  },
};

export const PLAN_CATALOG = {
  free: { label: 'Miễn phí', monthlyQuota: 500, priceVnd: 0 },
  pro: { label: 'Giáo viên Pro', monthlyQuota: 5000, priceVnd: 149000 },
  school: { label: 'Trường học', monthlyQuota: 25000, priceVnd: 590000 },
} as const;

export type UserPlan = keyof typeof PLAN_CATALOG;

export type TokenUsage = {
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  thinkingTokens: number;
  totalTokens: number;
  latencyMs: number;
};

export type AiUsageContext = {
  userId: string | null;
  feature: AiFeatureKey;
  endpoint: string;
  meta?: Record<string, unknown>;
};

type RecordedCall = {
  eventId: string | null;
  model: string;
  usage: TokenUsage;
  status: 'success' | 'error' | 'blocked_credits';
};

type InternalUsageStore = AiUsageContext & {
  _calls: RecordedCall[];
  _failed: boolean;
};

const usageContextStore = new AsyncLocalStorage<InternalUsageStore>();

export function markAiUsageFailed(): void {
  const store = usageContextStore.getStore();
  if (store) store._failed = true;
}

async function settleContextCredits(store: InternalUsageStore): Promise<void> {
  if (!isDatabaseConfigured() || !store.userId || store._failed) return;
  const successes = store._calls.filter((c) => c.status === 'success');
  if (!successes.length) return;

  const last = successes[successes.length - 1];
  const agg: TokenUsage = {
    promptTokens: successes.reduce((s, c) => s + c.usage.promptTokens, 0),
    completionTokens: successes.reduce((s, c) => s + c.usage.completionTokens, 0),
    cachedTokens: successes.reduce((s, c) => s + c.usage.cachedTokens, 0),
    thinkingTokens: successes.reduce((s, c) => s + c.usage.thinkingTokens, 0),
    totalTokens: successes.reduce((s, c) => s + c.usage.totalTokens, 0),
    latencyMs: successes.reduce((s, c) => s + c.usage.latencyMs, 0),
  };

  const creditsCharged = calculateCreditsForUsage(store.feature, last.model, agg, 'success');
  if (creditsCharged <= 0) return;

  try {
    const updated = await queryOne<{ credits: number }>(
      `update users
          set credits = greatest(0, credits - $2),
              credits_used_total = credits_used_total + $2,
              updated_at = now()
        where id = $1
        returning credits`,
      [store.userId, creditsCharged],
    );
    if (!updated) return;

    if (last.eventId) {
      await query(`update ai_usage_events set credits_charged = $2 where id = $1`, [
        last.eventId,
        creditsCharged,
      ]);
    }

    const rule = FEATURE_PRICING[store.feature] ?? FEATURE_PRICING.other;
    await query(
      `insert into credit_ledger (user_id, delta, balance_after, kind, feature, note, usage_event_id)
       values ($1, $2, $3, 'ai_usage', $4, $5, $6)`,
      [
        store.userId,
        -creditsCharged,
        updated.credits,
        store.feature,
        rule.label,
        last.eventId,
      ],
    );
  } catch (err) {
    console.error('[credits] settleContextCredits failed:', err);
  }
}

export async function withAiUsageContext<T>(ctx: AiUsageContext, fn: () => Promise<T>): Promise<T> {
  const store: InternalUsageStore = { ...ctx, _calls: [], _failed: false };
  return usageContextStore.run(store, async () => {
    const result = await fn();
    await settleContextCredits(store);
    return result;
  });
}

export function getAiUsageContext(): AiUsageContext | undefined {
  return usageContextStore.getStore();
}

export type ApiCostRates = {
  inputCostPer1M: number;
  cachedCostPer1M: number;
  outputCostPer1M: number;
};

/**
 * Estimates real upstream API cost in USD from actual token usage.
 */
export function estimateApiCostUsd(
  model: string,
  usage: TokenUsage,
  rates?: ApiCostRates,
): number {
  const m = model.toLowerCase();
  if (m === 'offline-deterministic' || m.startsWith('offline')) return 0;

  let inMissPer1M = 0.28;
  let inHitPer1M = 0.028;
  let outPer1M = 0.42;

  if (rates) {
    inMissPer1M = Math.max(0, rates.inputCostPer1M);
    inHitPer1M = Math.max(0, rates.cachedCostPer1M);
    outPer1M = Math.max(0, rates.outputCostPer1M);
  } else if (m.includes('deepseek-reasoner') || m.includes('r1')) {
    inMissPer1M = 0.55;
    inHitPer1M = 0.14;
    outPer1M = 2.19;
  } else if (m.includes('deepseek')) {
    // DeepSeek-V4.1-Flash / DeepSeek-Chat pricing
    inMissPer1M = 0.28;
    inHitPer1M = 0.028;
    outPer1M = 0.42;
  } else if (m.includes('gpt-4o-mini')) {
    inMissPer1M = 0.15;
    inHitPer1M = 0.075;
    outPer1M = 0.6;
  } else if (m.includes('gpt-4o') || m.includes('gpt-5')) {
    inMissPer1M = 2.5;
    inHitPer1M = 1.25;
    outPer1M = 10.0;
  }

  const cached = Math.max(0, Math.min(usage.cachedTokens, usage.promptTokens));
  const uncachedPrompt = Math.max(0, usage.promptTokens - cached);
  const cost =
    (uncachedPrompt * inMissPer1M + cached * inHitPer1M + usage.completionTokens * outPer1M) / 1_000_000;
  return Number(cost.toFixed(6));
}

/**
 * Calculates fair, transparent credits from actual token usage + feature bounds.
 * Weighted formula: 1 credit per ~500 weighted tokens (prompt x 0.25 + completion x 1.0),
 * bounded by feature [minCredits, maxCredits].
 */
export function calculateCreditsForUsage(
  feature: AiFeatureKey,
  model: string,
  usage: TokenUsage,
  status: 'success' | 'error' | 'blocked_credits',
): number {
  if (status !== 'success') return 0;
  if (model.toLowerCase().startsWith('offline')) return 0;
  const rule = FEATURE_PRICING[feature] ?? FEATURE_PRICING.other;
  if (rule.freeOnSuccess || rule.maxCredits <= 0) return 0;

  const weightedTokens = usage.promptTokens * 0.25 + usage.completionTokens * 1.0;
  const rawCredits = Math.ceil(weightedTokens / 500);
  return Math.max(rule.minCredits, Math.min(rule.maxCredits, rawCredits));
}

function isOfflineProvider(): boolean {
  return process.env.AI_FORCE_OFFLINE === '1' || !process.env.AI_API_KEY;
}

/**
 * Pre-flight guard before invoking an LLM endpoint:
 * - Blocks suspended users immediately (403).
 * - In live API mode, verifies the user holds at least `minCredits` (402).
 * - In offline deterministic mode (E2E tests), never blocks on credits.
 */
export async function assertSufficientCredits(
  userId: string | null | undefined,
  feature: AiFeatureKey,
  endpoint: string,
): Promise<void> {
  if (!userId || !isDatabaseConfigured()) return;
  const rule = FEATURE_PRICING[feature] ?? FEATURE_PRICING.other;

  const row = await queryOne<{ status: string; credits: number; role: string }>(
    `select status, credits, role from users where id = $1`,
    [userId],
  );
  if (!row) return;
  if (row.status === 'suspended') {
    throw new HttpError(403, 'Tài khoản của bạn đang bị tạm khóa. Vui lòng liên hệ quản trị viên.', 'account_suspended');
  }
  const hasLive = await hasActiveLiveProvider({
    requiresImage: feature === 'image-gen',
    requiresVision: feature === 'exam-image',
  });
  if (!hasLive || rule.freeOnSuccess || rule.minCredits <= 0) return;

  if (row.credits < rule.minCredits) {
    await query(
      `insert into ai_usage_events
         (user_id, feature, endpoint, model, status, error_code, meta)
       values ($1, $2, $3, $4, 'blocked_credits', 'insufficient_credits', $5)`,
      [
        userId,
        feature,
        endpoint,
        process.env.AI_MODEL ?? 'unknown',
        JSON.stringify({ requiredCredits: rule.minCredits, balance: row.credits }),
      ],
    ).catch(() => {});
    throw new HttpError(
      402,
      `Số dư credit không đủ (cần tối thiểu ${rule.minCredits} credit cho "${rule.label}", hiện còn ${row.credits} credit).`,
      'insufficient_credits',
    );
  }
}

/**
 * Records an AI call in `ai_usage_events` and atomically settles credits in `users` + `credit_ledger`.
 */
export async function recordAiUsage(input: {
  userId: string | null;
  feature: AiFeatureKey;
  endpoint: string;
  model: string;
  reasoning?: string;
  usage: TokenUsage;
  status: 'success' | 'error' | 'blocked_credits';
  errorCode?: string | null;
  meta?: Record<string, unknown>;
  costRates?: ApiCostRates;
  overrideCostUsd?: number;
  overrideCredits?: number;
  forceDirectCharge?: boolean;
}): Promise<{ eventId: string | null; creditsCharged: number; balanceAfter: number | null }> {
  if (!isDatabaseConfigured()) {
    return { eventId: null, creditsCharged: 0, balanceAfter: null };
  }

  const store = usageContextStore.getStore();
  const deferredToContext = Boolean(store) && !input.forceDirectCharge;
  const estimatedCostUsd =
    typeof input.overrideCostUsd === 'number'
      ? input.overrideCostUsd
      : estimateApiCostUsd(input.model, input.usage, input.costRates);
  const creditsCharged = deferredToContext
    ? 0
    : typeof input.overrideCredits === 'number' && input.status === 'success'
      ? input.overrideCredits
      : calculateCreditsForUsage(input.feature, input.model, input.usage, input.status);

  try {
    const eventRow = await queryOne<{ id: string }>(
      `insert into ai_usage_events (
         user_id, feature, endpoint, model, reasoning,
         prompt_tokens, completion_tokens, cached_tokens, thinking_tokens, total_tokens,
         estimated_cost_usd, credits_charged, latency_ms, status, error_code, meta
       ) values (
         $1, $2, $3, $4, $5,
         $6, $7, $8, $9, $10,
         $11, $12, $13, $14, $15, $16
       )
       returning id`,
      [
        input.userId,
        input.feature,
        input.endpoint,
        input.model,
        input.reasoning ?? 'balanced',
        Math.max(0, Math.round(input.usage.promptTokens)),
        Math.max(0, Math.round(input.usage.completionTokens)),
        Math.max(0, Math.round(input.usage.cachedTokens)),
        Math.max(0, Math.round(input.usage.thinkingTokens)),
        Math.max(0, Math.round(input.usage.totalTokens)),
        estimatedCostUsd,
        creditsCharged,
        Math.max(0, Math.round(input.usage.latencyMs)),
        input.status,
        input.errorCode ?? null,
        JSON.stringify(input.meta ?? {}),
      ],
    );

    const eventId = eventRow?.id ?? null;
    if (store) {
      store._calls.push({
        eventId,
        model: input.model,
        usage: input.usage,
        status: input.status,
      });
      return { eventId, creditsCharged: 0, balanceAfter: null };
    }

    let balanceAfter: number | null = null;

    if (input.userId && creditsCharged > 0) {
      const updated = await queryOne<{ credits: number }>(
        `update users
            set credits = greatest(0, credits - $2),
                credits_used_total = credits_used_total + $2,
                updated_at = now()
          where id = $1
          returning credits`,
        [input.userId, creditsCharged],
      );
      if (updated) {
        balanceAfter = updated.credits;
        const rule = FEATURE_PRICING[input.feature] ?? FEATURE_PRICING.other;
        await query(
          `insert into credit_ledger (user_id, delta, balance_after, kind, feature, note, usage_event_id)
           values ($1, $2, $3, 'ai_usage', $4, $5, $6)`,
          [
            input.userId,
            -creditsCharged,
            balanceAfter,
            input.feature,
            rule.label,
            eventId,
          ],
        );
      }
    }

    return { eventId, creditsCharged, balanceAfter };
  } catch (err) {
    // Telemetry must never break an already-completed user request.
    console.error('[credits] recordAiUsage failed:', err);
    return { eventId: null, creditsCharged: 0, balanceAfter: null };
  }
}

/**
 * Admin credit adjustment (top-up, plan grant, refund, or deduction) with ledger + audit trail.
 */
export async function adjustUserCredits(input: {
  userId: string;
  delta: number;
  kind: 'admin_topup' | 'admin_deduct' | 'plan_grant' | 'refund';
  note: string;
  actorId: string;
}): Promise<{ credits: number }> {
  const delta = Math.round(input.delta);
  if (!Number.isFinite(delta) || delta === 0) {
    throw new HttpError(400, 'Số credit điều chỉnh phải khác 0.', 'invalid_delta');
  }
  const updated = await queryOne<{ credits: number }>(
    `update users
        set credits = greatest(0, credits + $2),
            updated_at = now()
      where id = $1
      returning credits`,
    [input.userId, delta],
  );
  if (!updated) throw new HttpError(404, 'Không tìm thấy người dùng.', 'user_not_found');

  await query(
    `insert into credit_ledger (user_id, delta, balance_after, kind, feature, note, actor_id)
     values ($1, $2, $3, $4, 'admin', $5, $6)`,
    [input.userId, delta, updated.credits, input.kind, input.note.trim() || 'Điều chỉnh bởi quản trị viên', input.actorId],
  );

  await logAuditEvent({
    userId: input.userId,
    actorId: input.actorId,
    action: 'admin.credit_adjust',
    targetType: 'user',
    targetId: input.userId,
    detail: { delta, kind: input.kind, balanceAfter: updated.credits, note: input.note.trim() },
  });

  return { credits: updated.credits };
}

export async function logAuditEvent(input: {
  userId?: string | null;
  actorId?: string | null;
  action: string;
  targetType?: string;
  targetId?: string | null;
  detail?: Record<string, unknown>;
  ip?: string | null;
}): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    await query(
      `insert into audit_logs (user_id, actor_id, action, target_type, target_id, detail, ip)
       values ($1, $2, $3, $4, $5, $6, $7)`,
      [
        input.userId ?? null,
        input.actorId ?? null,
        input.action,
        input.targetType ?? 'user',
        input.targetId ?? null,
        JSON.stringify(input.detail ?? {}),
        input.ip ?? null,
      ],
    );
  } catch (err) {
    console.error('[audit] logAuditEvent failed:', err);
  }
}
