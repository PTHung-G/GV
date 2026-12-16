/**
 * Credit pricing, atomic wallet ledger, AI token usage tracking, and audit logs.
 *
 * Uses AsyncLocalStorage so any API route handler can wrap its request in
 * `withAiUsageContext(...)` and every `complete()` / `completeStream()` call
 * inside it is automatically metered, billed, and logged with real token counts.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import { hasActiveLiveProvider } from './ai-router';
import { isDatabaseConfigured, query, queryOne, withTransaction } from './db';
import { activeReservedCredits, lockCreditWallet, refreshMonthlyCredits } from './credit-wallet';
import { HttpError } from './http';

export type AiFeatureKey =
  | 'chat-exam'
  | 'chat-exam-patch'
  | 'chat-exam-plan'
  | 'chat-exam-reply'
  | 'inline-ai'
  | 'exam-release-ai'
  | 'figure-gen'
  | 'image-gen'
  | 'answer-key'
  | 'exam-image'
  | 'autocomplete'
  | 'grading'
  | 'question-bank'
  | 'classroom-games'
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
  'classroom-games': {
    key: 'classroom-games', label: 'Soạn trò chơi lớp học',
    description: 'Tạo bộ câu hỏi theo chủ đề và luật chơi đã chọn',
    minCredits: 2, maxCredits: 10,
  },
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
    label: 'Chọn công cụ Trợ lý AI',
    description: 'Chọn công cụ phù hợp với yêu cầu',
    minCredits: 0,
    maxCredits: 0,
    freeOnSuccess: true,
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
  'exam-release-ai': {
    key: 'exam-release-ai',
    label: 'AI cho bộ mã đề',
    description: 'Đổi số liệu hoặc giải câu từ kho trước khi duyệt bộ mã đề',
    minCredits: 1,
    maxCredits: 8,
  },
  'image-gen': {
    key: 'image-gen',
    label: 'Tạo ảnh chất lượng AI',
    description: 'Sinh hình minh họa chất lượng cao theo mô tả đề thi qua Image API',
    minCredits: 12,
    maxCredits: 12,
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
    label: 'Gợi ý trong Trợ lý AI',
    description: 'Gợi ý yêu cầu để bắt đầu hoặc tiếp tục trao đổi (miễn phí)',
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
  free: { label: 'Miễn phí', monthlyQuota: 500 },
  pro: { label: 'Giáo viên Pro', monthlyQuota: 5000 },
  school: { label: 'Trường học', monthlyQuota: 25000 },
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
  _reservation: string | null;
};

const usageContextStore = new AsyncLocalStorage<InternalUsageStore>();

export function markAiUsageFailed(): void {
  const store = usageContextStore.getStore();
  if (store) store._failed = true;
}

async function reserveCredits(ctx: AiUsageContext) {
  const rule = FEATURE_PRICING[ctx.feature];
  const userId = ctx.userId;
  if (!userId || !isDatabaseConfigured() || rule.freeOnSuccess ||
      !await hasActiveLiveProvider({ requiresImage: ctx.feature === 'image-gen', requiresVision: ctx.feature === 'exam-image' || ctx.feature === 'grading' })) return null;
  const reservation = await withTransaction(async client => {
    const wallet = await lockCreditWallet(client, userId);
    if (wallet.status === 'suspended') throw new HttpError(403, 'Tài khoản đang bị tạm khóa.', 'account_suspended');
    await client.query('delete from credit_reservations where user_id = $1 and expires_at <= now()', [userId]);
    const available = Math.max(0, wallet.credits - await activeReservedCredits(client, userId));
    if (available < rule.minCredits) return { id: null, available };
    const { rows: [hold] } = await client.query<{ id: string }>(
      'insert into credit_reservations (user_id, amount) values ($1, $2) returning id',
      [userId, Math.min(available, rule.maxCredits)],
    );
    return { id: hold.id, available };
  });
  if (!reservation.id) {
    await logBlockedCredits(userId, ctx.feature, ctx.endpoint, reservation.available);
    throw insufficientCredits(rule, reservation.available);
  }
  return reservation.id;
}

async function settleContextCredits(store: InternalUsageStore): Promise<void> {
  const { userId, _reservation: reservation } = store;
  if (!userId || !reservation || store._failed) return;
  const successes = store._calls.filter(c => c.status === 'success' && !c.model.toLowerCase().startsWith('offline'));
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

  const requested = calculateCreditsForUsage(store.feature, last.model, agg, 'success');
  if (!requested || !last.eventId) return;

  await withTransaction(async client => {
    const wallet = await lockCreditWallet(client, userId);
    const { rows: [hold] } = await client.query<{ amount: number }>(
      'delete from credit_reservations where id = $1 and user_id = $2 and expires_at > now() returning amount',
      [reservation, userId],
    );
    if (!hold) return;
    const charge = Math.min(requested, hold.amount, wallet.credits);
    if (!charge) return;
    const balance = wallet.credits - charge;
    await client.query(
      `update users set credits = $2, monthly_credits_remaining = greatest(0, monthly_credits_remaining - $3),
              credits_used_total = credits_used_total + $3, updated_at = now() where id = $1`,
      [userId, balance, charge],
    );
    await client.query('update ai_usage_events set credits_charged = $2 where id = $1', [last.eventId, charge]);
    await client.query(
      `insert into credit_ledger (user_id, delta, balance_after, kind, feature, note, usage_event_id)
       values ($1, $2, $3, 'ai_usage', $4, $5, $6)`,
      [userId, -charge, balance, store.feature, FEATURE_PRICING[store.feature].label, last.eventId],
    );
  });
}

export async function withAiUsageContext<T>(ctx: AiUsageContext, fn: () => Promise<T>): Promise<T> {
  const store: InternalUsageStore = { ...ctx, _calls: [], _failed: false, _reservation: await reserveCredits(ctx) };
  return usageContextStore.run(store, async () => {
    try {
      const result = await fn();
      await finishAiUsage();
      return result;
    } finally {
      await releaseUsageReservation(store);
    }
  });
}

/** Streaming responses settle before publishing the terminal event. */
export async function finishAiUsage() {
  const store = usageContextStore.getStore();
  if (!store?._reservation) return;
  try {
    await settleContextCredits(store);
  } catch (error) {
    console.error('[credits] settlement failed:', error);
  } finally {
    await releaseUsageReservation(store);
  }
}

async function releaseUsageReservation(store: InternalUsageStore) {
  if (!store._reservation) return;
  try {
    await query('delete from credit_reservations where id = $1', [store._reservation]);
    store._reservation = null;
  } catch (error) {
    console.error('[credits] release reservation failed:', error);
  }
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

function insufficientCredits(rule: FeaturePricingRule, available: number) {
  return new HttpError(402, `Cần ít nhất ${rule.minCredits} credit cho “${rule.label}”. Hiện có ${available} credit khả dụng.`, 'insufficient_credits');
}

async function logBlockedCredits(userId: string, feature: AiFeatureKey, endpoint: string, balance: number) {
  await query(
    `insert into ai_usage_events (user_id, feature, endpoint, model, status, error_code, meta)
     values ($1, $2, $3, 'none', 'blocked_credits', 'insufficient_credits', $4)`,
    [userId, feature, endpoint, JSON.stringify({ requiredCredits: FEATURE_PRICING[feature].minCredits, balance })],
  ).catch(() => {});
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
  await refreshMonthlyCredits(userId);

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
    requiresVision: feature === 'exam-image' || feature === 'grading',
  });
  if (!hasLive || rule.freeOnSuccess || rule.minCredits <= 0) return;

  if (row.credits < rule.minCredits) {
    await logBlockedCredits(userId, feature, endpoint, row.credits);
    throw insufficientCredits(rule, row.credits);
  }
}

/**
 * Records provider usage. A completed task settles its reservation separately.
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
}): Promise<void> {
  if (!isDatabaseConfigured()) return;

  const store = usageContextStore.getStore();
  const estimatedCostUsd =
    typeof input.overrideCostUsd === 'number'
      ? input.overrideCostUsd
      : estimateApiCostUsd(input.model, input.usage, input.costRates);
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
        0,
        Math.max(0, Math.round(input.usage.latencyMs)),
        input.status,
        input.errorCode ?? null,
        JSON.stringify(input.meta ?? {}),
      ],
    );

    const eventId = eventRow?.id ?? null;
    if (store && store.userId === input.userId && store.feature === input.feature) {
      store._calls.push({
        eventId,
        model: input.model,
        usage: input.usage,
        status: input.status,
      });
    }
  } catch (err) {
    // Telemetry must never break an already-completed user request.
    console.error('[credits] recordAiUsage failed:', err);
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
}): Promise<{ credits: number; delta: number }> {
  const delta = Math.round(input.delta);
  if (!Number.isFinite(delta) || delta === 0) {
    throw new HttpError(400, 'Số credit điều chỉnh phải khác 0.', 'invalid_delta');
  }
  return withTransaction(async client => {
    const wallet = await lockCreditWallet(client, input.userId);
    const available = Math.max(0, wallet.credits - await activeReservedCredits(client, input.userId));
    const actualDelta = Math.max(-available, delta);
    if (!actualDelta) return { credits: wallet.credits, delta: 0 };
    const credits = wallet.credits + actualDelta;
    const note = input.note.trim() || 'Điều chỉnh bởi quản trị viên';
    await client.query(
      'update users set credits = $2, monthly_credits_remaining = least(monthly_credits_remaining, $2), updated_at = now() where id = $1',
      [input.userId, credits],
    );
    await client.query(
      `insert into credit_ledger (user_id, delta, balance_after, kind, feature, note, actor_id)
       values ($1, $2, $3, $4, 'admin', $5, $6)`,
      [input.userId, actualDelta, credits, input.kind, note, input.actorId],
    );
    await client.query(
      `insert into audit_logs (user_id, actor_id, action, target_type, target_id, detail)
       values ($1, $2, 'admin.credit_adjust', 'user', $3::text, $4)`,
      [input.userId, input.actorId, input.userId, JSON.stringify({ delta: actualDelta, requestedDelta: delta, kind: input.kind, balanceAfter: credits, note })],
    );
    return { credits, delta: actualDelta };
  });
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
