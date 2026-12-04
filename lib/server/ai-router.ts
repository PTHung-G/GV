/**
 * Dynamic AI Model Registry, Intelligent Fallback Pipeline & Circuit Breaker.
 *
 * Features:
 * - Admin-managed ordered list of OpenAI-compatible AI endpoints stored in Postgres.
 * - AES-256-GCM encryption at rest for stored API keys (never returned raw to clients).
 * - Automatic seeding of the `.env.local` primary model if no endpoints exist yet.
 * - Three-state circuit breaker (`healthy` -> `degraded` -> `open` -> half-open recovery probe -> `healthy`):
 *     * Hard auth/quota/config errors (401/402/403/404) trip the circuit OPEN immediately
 *       so traffic fails over to the next model with zero wasted latency.
 *     * Transient outages (5xx/429/timeout/network) trip OPEN after `failureThreshold` failures.
 *     * While OPEN (until `circuit_open_until`), traffic skips straight to the next healthy fallback.
 *     * Once `circuit_open_until` expires, ONE half-open probe automatically tries the primary model:
 *       if it succeeds, the circuit closes (`healthy`), logs `recovered`, and traffic returns to primary!
 */
import { isDatabaseConfigured, query, queryOne } from './db';
import { HttpError } from './http';
import { isImageEndpoint, requestProviderImage } from './image-provider';
import { raiseModelAlert, resolveEndpointAlerts } from './ai-alerts';
import { decryptSecret, encryptSecret, ENV_KEY_SENTINEL, maskSecret } from './secrets';

export { ENV_KEY_SENTINEL };
export const encryptApiKey = encryptSecret;
export const decryptApiKey = decryptSecret;
export const maskApiKey = maskSecret;

export type ModelCapability = 'chat' | 'fast' | 'deep' | 'vision' | 'image';
export type HealthStatus = 'healthy' | 'degraded' | 'open';

export type AiModelEndpointRow = {
  id: string;
  name: string;
  provider: string;
  base_url: string;
  model_id: string;
  api_key_enc: string;
  api_key_hint: string;
  enabled: boolean;
  priority: number;
  capabilities: string[];
  timeout_ms: number;
  max_retries: number;
  cooldown_seconds: number;
  failure_threshold: number;
  input_cost_per_1m: string | number;
  cached_cost_per_1m: string | number;
  output_cost_per_1m: string | number;
  health_status: HealthStatus;
  consecutive_failures: number;
  total_successes: number;
  total_failures: number;
  last_error: string | null;
  last_error_at: string | Date | null;
  last_success_at: string | Date | null;
  last_latency_ms: number | null;
  circuit_open_until: string | Date | null;
  created_at: string | Date;
  updated_at: string | Date;
};

export type PublicModelEndpoint = {
  id: string;
  name: string;
  provider: string;
  baseUrl: string;
  modelId: string;
  apiKeyHint: string;
  apiKeyAvailable: boolean;
  usesEnvKey: boolean;
  enabled: boolean;
  priority: number;
  capabilities: ModelCapability[];
  timeoutMs: number;
  maxRetries: number;
  cooldownSeconds: number;
  failureThreshold: number;
  inputCostPer1M: number;
  cachedCostPer1M: number;
  outputCostPer1M: number;
  healthStatus: HealthStatus;
  consecutiveFailures: number;
  totalSuccesses: number;
  totalFailures: number;
  lastError: string | null;
  lastErrorAt: string | null;
  lastSuccessAt: string | null;
  lastLatencyMs: number | null;
  circuitOpenUntil: string | null;
  cooldownRemainingSec: number;
  isHalfOpenReady: boolean;
  createdAt: string;
  updatedAt: string;
};

export type ResolvedCandidate = {
  id: string | null; // null only when DB is not configured (pure env fallback)
  name: string;
  provider: string;
  baseUrl: string;
  modelId: string;
  apiKey: string;
  priority: number;
  timeoutMs: number;
  maxRetries: number;
  cooldownSeconds: number;
  failureThreshold: number;
  inputCostPer1M: number;
  cachedCostPer1M: number;
  outputCostPer1M: number;
  healthStatus: HealthStatus;
  isHalfOpenProbe: boolean;
};

export type PipelineEventRow = {
  id: string;
  endpoint_id: string | null;
  endpoint_name: string;
  model_id: string;
  event_type: string;
  from_model: string | null;
  to_model: string | null;
  reason: string | null;
  latency_ms: number | null;
  created_at: string | Date;
};

export const PROVIDER_PRESETS = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    inputCostPer1M: 0.28,
    cachedCostPer1M: 0.028,
    outputCostPer1M: 0.42,
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    inputCostPer1M: 0.15,
    cachedCostPer1M: 0.075,
    outputCostPer1M: 0.6,
  },
  {
    id: 'gemini-compat',
    label: 'Google Gemini (OpenAI-compat)',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.5-flash',
    inputCostPer1M: 0.15,
    cachedCostPer1M: 0.0375,
    outputCostPer1M: 0.6,
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    defaultModel: 'google/gemini-2.5-flash',
    inputCostPer1M: 0.15,
    cachedCostPer1M: 0.04,
    outputCostPer1M: 0.6,
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    defaultModel: 'llama-3.3-70b-versatile',
    inputCostPer1M: 0.59,
    cachedCostPer1M: 0.59,
    outputCostPer1M: 0.79,
  },
  {
    id: 'openai-compatible',
    label: 'OpenAI-Compatible (Tùy chỉnh)',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    inputCostPer1M: 0.3,
    cachedCostPer1M: 0.05,
    outputCostPer1M: 0.6,
  },
] as const;

// ------------------------------------------------ Serialization & Cache

function toIso(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toISOString();
}

export function toPublicEndpoint(row: AiModelEndpointRow): PublicModelEndpoint {
  const openUntilIso = toIso(row.circuit_open_until);
  const openUntilMs = openUntilIso ? Date.parse(openUntilIso) : 0;
  const now = Date.now();
  const remainingSec =
    row.health_status === 'open' && openUntilMs > now
      ? Math.ceil((openUntilMs - now) / 1000)
      : 0;
  const isHalfOpenReady = row.health_status === 'open' && openUntilMs <= now;

  return {
    id: row.id,
    name: row.name,
    provider: row.provider,
    baseUrl: row.base_url,
    modelId: row.model_id,
    apiKeyHint:
      row.api_key_enc === ENV_KEY_SENTINEL ? maskApiKey(ENV_KEY_SENTINEL) : row.api_key_hint,
    apiKeyAvailable: Boolean(decryptApiKey(row.api_key_enc)),
    usesEnvKey: row.api_key_enc === ENV_KEY_SENTINEL,
    enabled: Boolean(row.enabled),
    priority: Number(row.priority),
    capabilities: isImageEndpoint(row.base_url)
      ? ['image']
      : (Array.isArray(row.capabilities) ? row.capabilities : ['chat']) as ModelCapability[],
    timeoutMs: Number(row.timeout_ms),
    maxRetries: Number(row.max_retries),
    cooldownSeconds: Number(row.cooldown_seconds),
    failureThreshold: Number(row.failure_threshold),
    inputCostPer1M: Number(row.input_cost_per_1m),
    cachedCostPer1M: Number(row.cached_cost_per_1m),
    outputCostPer1M: Number(row.output_cost_per_1m),
    healthStatus: row.health_status,
    consecutiveFailures: Number(row.consecutive_failures),
    totalSuccesses: Number(row.total_successes),
    totalFailures: Number(row.total_failures),
    lastError: row.last_error,
    lastErrorAt: toIso(row.last_error_at),
    lastSuccessAt: toIso(row.last_success_at),
    lastLatencyMs: row.last_latency_ms === null ? null : Number(row.last_latency_ms),
    circuitOpenUntil: openUntilIso,
    cooldownRemainingSec: remainingSec,
    isHalfOpenReady,
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    updatedAt: toIso(row.updated_at) ?? new Date().toISOString(),
  };
}

// Short in-memory cache so high-throughput requests don't hammer Postgres,
// invalidated immediately on any admin write or circuit-breaker transition.
let cachedRows: { at: number; rows: AiModelEndpointRow[] } | null = null;
const CACHE_TTL_MS = 3_000;
let envSeedAttempted = false;

// In-memory lock so only ONE concurrent request probes a half-open endpoint at a time.
const activeHalfOpenProbes = new Map<string, number>();
const HALF_OPEN_LOCK_MS = 30_000;

export function invalidateRouterCache(): void {
  cachedRows = null;
}

/**
 * Ensures the `.env.local` provider is automatically seeded as Priority #1
 * the very first time the database has zero rows in `ai_model_endpoints`.
 */
export async function ensureDefaultEndpointSeeded(): Promise<void> {
  if (!isDatabaseConfigured() || envSeedAttempted) return;
  try {
    const existing = await queryOne<{ count: string }>(
      `select count(*)::text as count from ai_model_endpoints`,
    );
    if (Number(existing?.count ?? 0) > 0) {
      envSeedAttempted = true;
      return;
    }
    const envKey = (process.env.AI_API_KEY ?? '').trim();
    const envBase = (process.env.AI_BASE_URL ?? 'https://api.openai.com/v1').trim().replace(/\/+$/, '');
    const envModel = (process.env.AI_MODEL ?? 'gpt-4o-mini').trim();
    if (!envKey) return;

    const provider = envBase.includes('deepseek')
      ? 'deepseek'
      : envBase.includes('openrouter')
        ? 'openrouter'
        : envBase.includes('generativelanguage.googleapis')
          ? 'gemini-compat'
          : envBase.includes('groq')
            ? 'groq'
            : envBase.includes('api.openai.com')
              ? 'openai'
              : 'openai-compatible';

    const capabilities = ['chat', 'fast', 'deep'];
    if (process.env.AI_ENV_SUPPORTS_VISION === '1') capabilities.push('vision');
    await query(
      `insert into ai_model_endpoints (
         name, provider, base_url, model_id, api_key_enc, api_key_hint,
         enabled, priority, capabilities, timeout_ms, max_retries, cooldown_seconds, failure_threshold
       ) values (
         $1, $2, $3, $4, $5, $6,
         true, 1, $7::text[], 120000, 1, 180, 2
       )`,
      [
        `${envModel} (Mặc định .env)`,
        provider,
        envBase,
        envModel,
        ENV_KEY_SENTINEL,
        maskApiKey(ENV_KEY_SENTINEL),
        capabilities,
      ],
    );
    envSeedAttempted = true;
    invalidateRouterCache();
  } catch (err) {
    // Table might not exist before migration 0017 runs in certain environments
    console.error('[ai-router] seed check skipped:', err instanceof Error ? err.message : err);
  }
}

export async function listRawEndpoints(bypassCache = false): Promise<AiModelEndpointRow[]> {
  if (!isDatabaseConfigured()) return [];
  await ensureDefaultEndpointSeeded();
  if (!bypassCache && cachedRows && Date.now() - cachedRows.at < CACHE_TTL_MS) {
    return cachedRows.rows;
  }
  try {
    const rows = await query<AiModelEndpointRow>(
      `select *
         from ai_model_endpoints
        order by priority asc, created_at asc`,
    );
    cachedRows = { at: Date.now(), rows };
    return rows;
  } catch {
    return [];
  }
}

type ModelRequirements = { requiresVision?: boolean; requiresImage?: boolean; reasoning?: string };

function matchesCapability(capabilities: string[] | null, requirements?: ModelRequirements): boolean {
  if (requirements?.requiresImage) return capabilities?.includes('image') ?? false;
  if (requirements?.requiresVision) return capabilities?.includes('vision') ?? false;
  return !capabilities?.length || capabilities.some((capability) => capability !== 'image');
}

function canUseEnvModel(requirements?: ModelRequirements): boolean {
  return Boolean((process.env.AI_API_KEY ?? '').trim()) && !requirements?.requiresImage &&
    !isImageEndpoint((process.env.AI_BASE_URL ?? '').trim()) &&
    (!requirements?.requiresVision || process.env.AI_ENV_SUPPORTS_VISION === '1');
}

function configuredModels(rows: AiModelEndpointRow[], requirements?: ModelRequirements) {
  return rows.flatMap((row) => {
    const capabilities = isImageEndpoint(row.base_url) ? ['image'] : row.capabilities;
    if (!row.enabled || !matchesCapability(capabilities, requirements)) return [];
    const apiKey = decryptApiKey(row.api_key_enc);
    return apiKey ? [{ row, apiKey }] : [];
  });
}

export async function hasActiveLiveProvider(requirements?: ModelRequirements): Promise<boolean> {
  if (process.env.AI_FORCE_OFFLINE === '1') return false;
  const rows = await listRawEndpoints();
  return rows.length ? configuredModels(rows, requirements).length > 0 : canUseEnvModel(requirements);
}

/**
 * Resolves the ordered list of candidate AI endpoints to try for this request.
 *
 * Smart Routing Algorithm:
 * 1. Filters enabled endpoints with usable keys and the required capability.
 * 2. When `opts.reasoning` is `'fast'` or `'deep'` (non-image calls), endpoints tagged
 *    with that capability are prioritized first (preserving relative priority order),
 *    followed by remaining eligible endpoints as automatic fallback.
 * 3. Classifies each endpoint:
 *    - `healthy` / `degraded`: immediately eligible in priority order.
 *    - `open` with expired cooldown (`circuit_open_until <= now()`): promoted to
 *      **half-open recovery probe** (only 1 concurrent request acquires the probe lock)
 *      in its natural priority position — so when Primary #1 cools down, traffic automatically
 *      probes it and restores Primary #1 on success!
 *    - `open` with active cooldown: skipped (0ms penalty!) unless ALL endpoints are open
 *      (in which case they are appended at the tail ordered by earliest cooldown expiry as a last-resort safety net).
 */
export async function resolveModelPipeline(opts?: ModelRequirements): Promise<ResolvedCandidate[]> {
  if (process.env.AI_FORCE_OFFLINE === '1') return [];
  const rows = await listRawEndpoints();

  const buildEnvFallback = (): ResolvedCandidate[] => {
    const key = (process.env.AI_API_KEY ?? '').trim();
    if (!canUseEnvModel(opts)) return [];
    const base = (process.env.AI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/+$/, '');
    const modelId = (process.env.AI_MODEL ?? 'gpt-4o-mini').trim();
    return [
      {
        id: null,
        name: `${modelId} (.env)`,
        provider: 'openai-compatible',
        baseUrl: base,
        modelId,
        apiKey: key,
        priority: 1,
        timeoutMs: 120_000,
        maxRetries: 2,
        cooldownSeconds: 180,
        failureThreshold: 2,
        inputCostPer1M: 0.28,
        cachedCostPer1M: 0.028,
        outputCostPer1M: 0.42,
        healthStatus: 'healthy',
        isHalfOpenProbe: false,
      },
    ];
  };

  if (!rows.length) {
    return buildEnvFallback();
  }

  const now = Date.now();
  const preferredReasoning =
    !opts?.requiresImage && (opts?.reasoning === 'fast' || opts?.reasoning === 'deep')
      ? opts.reasoning
      : null;
  const preferredActive: ResolvedCandidate[] = [];
  const fallbackActive: ResolvedCandidate[] = [];
  const openSkipped: Array<{ candidate: ResolvedCandidate; openUntilMs: number; matchesReasoning: boolean }> = [];

  for (const { row, apiKey } of configuredModels(rows, opts)) {
    const openUntilMs = row.circuit_open_until ? Date.parse(String(row.circuit_open_until)) : 0;
    const matchesReasoning = preferredReasoning
      ? (row.capabilities?.includes(preferredReasoning) ?? false)
      : false;

    const baseCandidate: ResolvedCandidate = {
      id: row.id,
      name: row.name,
      provider: row.provider,
      baseUrl: row.base_url.replace(/\/+$/, ''),
      modelId: row.model_id,
      apiKey,
      priority: Number(row.priority),
      timeoutMs: Math.max(5_000, Math.min(300_000, Number(row.timeout_ms) || 120_000)),
      maxRetries: Math.max(0, Math.min(3, Number(row.max_retries) ?? 1)),
      cooldownSeconds: Math.max(10, Math.min(3600, Number(row.cooldown_seconds) || 180)),
      failureThreshold: Math.max(1, Math.min(10, Number(row.failure_threshold) || 2)),
      inputCostPer1M: Number(row.input_cost_per_1m) || 0.28,
      cachedCostPer1M: Number(row.cached_cost_per_1m) || 0.028,
      outputCostPer1M: Number(row.output_cost_per_1m) || 0.42,
      healthStatus: row.health_status,
      isHalfOpenProbe: false,
    };

    const pushActive = (candidate: ResolvedCandidate) => {
      if (matchesReasoning) preferredActive.push(candidate);
      else fallbackActive.push(candidate);
    };

    if (row.health_status !== 'open') {
      pushActive(baseCandidate);
      continue;
    }

    if (openUntilMs <= now) {
      // Cooldown expired — allow ONE concurrent half-open probe to test recovery!
      const lockUntil = activeHalfOpenProbes.get(row.id) ?? 0;
      if (lockUntil <= now) {
        activeHalfOpenProbes.set(row.id, now + HALF_OPEN_LOCK_MS);
        pushActive({ ...baseCandidate, isHalfOpenProbe: true });
        void logPipelineEvent({
          endpointId: row.id,
          endpointName: row.name,
          modelId: row.model_id,
          eventType: 'half_open_probe',
          reason: 'Hết thời gian chờ (cooldown) — tự động thử gọi lại để kiểm tra phục hồi',
        });
        continue;
      }
    }

    openSkipped.push({ candidate: baseCandidate, openUntilMs, matchesReasoning });
  }

  // If at least one healthy/half-open model exists, use ONLY those (skipping known-broken circuits!).
  // Preferred reasoning endpoints (fast/deep) go first, with remaining endpoints as seamless fallback.
  const active = [...preferredActive, ...fallbackActive];
  if (active.length > 0) {
    return active;
  }

  openSkipped.sort((a, b) => {
    if (a.matchesReasoning !== b.matchesReasoning) return a.matchesReasoning ? -1 : 1;
    return a.openUntilMs - b.openUntilMs;
  });
  return openSkipped.map((x) => x.candidate);
}

// ------------------------------------------------ Circuit-Breaker State Updates

export async function logPipelineEvent(input: {
  endpointId?: string | null;
  endpointName: string;
  modelId: string;
  eventType:
    | 'failover'
    | 'circuit_open'
    | 'half_open_probe'
    | 'recovered'
    | 'health_check_ok'
    | 'health_check_fail'
    | 'manual_reset';
  fromModel?: string | null;
  toModel?: string | null;
  reason?: string | null;
  latencyMs?: number | null;
}): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    await query(
      `insert into ai_pipeline_events (
         endpoint_id, endpoint_name, model_id, event_type,
         from_model, to_model, reason, latency_ms
       ) values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        input.endpointId ?? null,
        input.endpointName,
        input.modelId,
        input.eventType,
        input.fromModel ?? null,
        input.toModel ?? null,
        input.reason ? input.reason.slice(0, 400) : null,
        input.latencyMs ?? null,
      ],
    );
  } catch (err) {
    console.error('[ai-router] logPipelineEvent failed:', err);
  }
}

export async function recordEndpointSuccess(
  candidate: ResolvedCandidate,
  latencyMs: number,
): Promise<void> {
  if (!candidate.id || !isDatabaseConfigured()) return;
  activeHalfOpenProbes.delete(candidate.id);
  const wasUnhealthy = candidate.healthStatus !== 'healthy' || candidate.isHalfOpenProbe;
  try {
    await query(
      `update ai_model_endpoints
          set health_status = 'healthy',
              consecutive_failures = 0,
              total_successes = total_successes + 1,
              last_success_at = now(),
              last_latency_ms = $2,
              circuit_open_until = null,
              updated_at = now()
        where id = $1`,
      [candidate.id, Math.max(0, Math.round(latencyMs))],
    );
    invalidateRouterCache();
    if (wasUnhealthy) {
      await logPipelineEvent({
        endpointId: candidate.id,
        endpointName: candidate.name,
        modelId: candidate.modelId,
        eventType: 'recovered',
        reason: 'Model đã hoạt động ổn định trở lại — tự động đóng mạch và khôi phục ưu tiên',
        latencyMs: Math.round(latencyMs),
      });
      await resolveEndpointAlerts({
        endpointId: candidate.id,
        endpointName: candidate.name,
        modelId: candidate.modelId,
        latencyMs,
      });
    }
  } catch (err) {
    console.error('[ai-router] recordEndpointSuccess failed:', err);
  }
}

/**
 * Classifies whether an HTTP status / error message should trip the circuit OPEN immediately
 * (bad API key, exhausted provider credit, invalid model name) vs after `failureThreshold`.
 */
export function isHardFatalProviderError(status: number | null, message: string): boolean {
  if (status === 401 || status === 402 || status === 403 || status === 404) return true;
  if (/(invalid.?api.?key|insufficient.?balance|quota|unauthorized|model.?not.?found|account.?deactivated)/i.test(message)) {
    return true;
  }
  return false;
}

export async function recordEndpointFailure(
  candidate: ResolvedCandidate,
  errorMessage: string,
  opts?: { immediateTrip?: boolean; nextCandidate?: ResolvedCandidate | null },
): Promise<void> {
  if (!candidate.id || !isDatabaseConfigured()) return;
  activeHalfOpenProbes.delete(candidate.id);

  try {
    const current = await queryOne<{
      consecutive_failures: number;
      failure_threshold: number;
      cooldown_seconds: number;
      health_status: HealthStatus;
    }>(
      `select consecutive_failures, failure_threshold, cooldown_seconds, health_status
         from ai_model_endpoints
        where id = $1`,
      [candidate.id],
    );
    if (!current) return;

    const nextFailures = current.consecutive_failures + 1;
    const shouldOpen =
      opts?.immediateTrip ||
      candidate.isHalfOpenProbe ||
      nextFailures >= Math.max(1, current.failure_threshold);

    const nextStatus: HealthStatus = shouldOpen ? 'open' : 'degraded';
    // Exponential cooldown on repeated probe failures (1x -> 2x -> 4x, capped at 30 min)
    const backoffFactor = shouldOpen
      ? Math.min(4, 2 ** Math.max(0, nextFailures - current.failure_threshold))
      : 1;
    const effectiveCooldownSec = Math.min(1800, Math.max(10, current.cooldown_seconds * backoffFactor));

    await query(
      `update ai_model_endpoints
          set health_status = $2,
              consecutive_failures = $3,
              total_failures = total_failures + 1,
              last_error = $4,
              last_error_at = now(),
              circuit_open_until = case when $2 = 'open' then now() + make_interval(secs => $5::int) else null end,
              updated_at = now()
        where id = $1`,
      [candidate.id, nextStatus, nextFailures, errorMessage.slice(0, 400), effectiveCooldownSec],
    );
    invalidateRouterCache();

    if (shouldOpen && (current.health_status !== 'open' || candidate.isHalfOpenProbe)) {
      await logPipelineEvent({
        endpointId: candidate.id,
        endpointName: candidate.name,
        modelId: candidate.modelId,
        eventType: 'circuit_open',
        reason: `Ngắt mạch ${effectiveCooldownSec}s sau ${nextFailures} lỗi liên tiếp: ${errorMessage.slice(0, 220)}`,
      });
      await raiseModelAlert({
        endpointId: candidate.id,
        endpointName: candidate.name,
        modelId: candidate.modelId,
        severity: opts?.immediateTrip ? 'critical' : 'warning',
        kind: 'circuit_open',
        title: `Model ${candidate.name} bị ngắt mạch`,
        message: `${errorMessage.slice(0, 240)} (tạm ngắt ${effectiveCooldownSec}s sau ${nextFailures} lỗi liên tiếp)`,
        fallbackModel: opts?.nextCandidate
          ? `${opts.nextCandidate.name} (${opts.nextCandidate.modelId})`
          : null,
      });
    }

    if (opts?.nextCandidate) {
      await logPipelineEvent({
        endpointId: candidate.id,
        endpointName: candidate.name,
        modelId: candidate.modelId,
        eventType: 'failover',
        fromModel: `${candidate.name} (${candidate.modelId})`,
        toModel: `${opts.nextCandidate.name} (${opts.nextCandidate.modelId})`,
        reason: errorMessage.slice(0, 260),
      });
    }
  } catch (err) {
    console.error('[ai-router] recordEndpointFailure failed:', err);
  }
}

export async function resetEndpointCircuit(endpointId: string): Promise<PublicModelEndpoint> {
  activeHalfOpenProbes.delete(endpointId);
  const row = await queryOne<AiModelEndpointRow>(
    `update ai_model_endpoints
        set health_status = 'healthy',
            consecutive_failures = 0,
            circuit_open_until = null,
            updated_at = now()
      where id = $1
      returning *`,
    [endpointId],
  );
  if (!row) throw new HttpError(404, 'Không tìm thấy cấu hình model.', 'model_not_found');
  invalidateRouterCache();
  await logPipelineEvent({
    endpointId: row.id,
    endpointName: row.name,
    modelId: row.model_id,
    eventType: 'manual_reset',
    reason: 'Quản trị viên khôi phục mạch thủ công về trạng thái Hoạt động',
  });
  await resolveEndpointAlerts({
    endpointId: row.id,
    endpointName: row.name,
    modelId: row.model_id,
  });
  return toPublicEndpoint(row);
}

/**
 * Active lightweight health probe against a saved endpoint or unsaved draft config.
 */
export async function probeEndpointConnection(input: {
  endpointId?: string;
  baseUrl: string;
  provider?: string;
  modelId: string;
  apiKey: string;
  name?: string;
  timeoutMs?: number;
  capabilities?: string[];
}): Promise<{
  ok: boolean;
  latencyMs: number;
  resolvedModel: string;
  replyPreview: string;
  error?: string;
}> {
  const startedAt = Date.now();
  const base = input.baseUrl.trim().replace(/\/+$/, '');
  const timeoutMs = Math.max(4_000, Math.min(30_000, input.timeoutMs ?? 15_000));
  const key = input.apiKey.trim();

  if (!base || !input.modelId.trim() || !key) {
    return {
      ok: false,
      latencyMs: 0,
      resolvedModel: input.modelId,
      replyPreview: '',
      error: 'Thiếu Base URL, Model ID hoặc API Key.',
    };
  }

  const dedicatedImageUrl = isImageEndpoint(base);
  const hasImage = dedicatedImageUrl || input.capabilities?.includes('image');
  const hasText = !dedicatedImageUrl && (!hasImage || Boolean(input.capabilities?.some((capability) => capability !== 'image')));
  const hasVision = input.capabilities?.includes('vision');
  const modelId = input.modelId.trim();

  try {
    let replyText = 'Đã tạo được ảnh thử.';
    let resolvedModel = modelId;
    if (hasText) {
      const content = hasVision
        ? [
            { type: 'text', text: 'Describe this test image in one short phrase.' },
            {
              type: 'image_url',
              image_url: { url: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAAAAACPAi4CAAAAf0lEQVR4nO3WMQ6AMAwDwPz/07CwgJ2W4qitkD0GfBNKiENMGDBgYAIQV74BccswEJAhAOspQae8zwU2zPpUILO8zwQctfpEqAfafRTKgV4fhO2Afv8pGPgjsP5L1IH1+2CDnaivdf2w6KdNP676eUcify19Iv/ivIwBAwaKgBOivPiixWKgewAAAABJRU5ErkJggg==' },
            },
          ]
        : 'Reply with OK only.';
      const res = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model: modelId,
          messages: [{ role: 'user', content }],
          max_tokens: 128,
        }),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        const detail = (await res.text().catch(() => '')).slice(0, 260);
        throw new Error(`HTTP ${res.status}: ${detail || res.statusText}`);
      }
      const response = (await res.json()) as {
        model?: string;
        choices?: Array<{ message?: { content?: unknown } }>;
      };
      const result = response.choices?.[0]?.message?.content;
      if (typeof result !== 'string' || !result.trim()) {
        throw new Error('Model không trả về nội dung văn bản kiểm tra.');
      }
      resolvedModel = response.model ?? modelId;
      replyText = result.trim();
    }
    if (hasImage) {
      await requestProviderImage({
        baseUrl: base,
        provider: input.provider,
        apiKey: key,
        modelId,
        prompt: 'A black circle on a white background, simple monochrome line art.',
        signal: AbortSignal.timeout(timeoutMs),
      });
      replyText = hasText ? 'Đã nhận phản hồi văn bản và ảnh thử.' : 'Đã tạo được ảnh thử.';
    }
    const latencyMs = Date.now() - startedAt;

    if (input.endpointId) {
      const prev = await queryOne<{ health_status: HealthStatus }>(
        `select health_status from ai_model_endpoints where id = $1`,
        [input.endpointId],
      );
      activeHalfOpenProbes.delete(input.endpointId);
      await query(
        `update ai_model_endpoints
            set health_status = 'healthy',
                consecutive_failures = 0,
                circuit_open_until = null,
                last_success_at = now(),
                last_latency_ms = $2,
                last_error = null,
                updated_at = now()
          where id = $1`,
        [input.endpointId, latencyMs],
      ).catch(() => {});
      invalidateRouterCache();
      await logPipelineEvent({
        endpointId: input.endpointId,
        endpointName: input.name ?? input.modelId,
        modelId: resolvedModel,
        eventType: prev && prev.health_status !== 'healthy' ? 'recovered' : 'health_check_ok',
        reason:
          prev && prev.health_status !== 'healthy'
            ? `Kiểm tra chủ động thành công (${latencyMs}ms) — đã khôi phục model`
            : `Kết nối ổn định (${latencyMs}ms)`,
        latencyMs,
      });
      if (prev && prev.health_status !== 'healthy') {
        await resolveEndpointAlerts({
          endpointId: input.endpointId,
          endpointName: input.name ?? input.modelId,
          modelId: resolvedModel,
          latencyMs,
        });
      }
    }

    return {
      ok: true,
      latencyMs,
      resolvedModel,
      replyPreview: replyText.slice(0, 80),
    };
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const errMsg = err instanceof Error ? err.message : 'Không kết nối được endpoint';
    if (input.endpointId) {
      await query(
        `update ai_model_endpoints
            set health_status = case when health_status = 'healthy' then 'degraded' else health_status end,
                last_error = $2,
                last_error_at = now(),
                last_latency_ms = $3,
                updated_at = now()
          where id = $1`,
        [input.endpointId, errMsg.slice(0, 400), latencyMs],
      ).catch(() => {});
      invalidateRouterCache();
      await logPipelineEvent({
        endpointId: input.endpointId,
        endpointName: input.name ?? input.modelId,
        modelId: input.modelId,
        eventType: 'health_check_fail',
        reason: errMsg.slice(0, 260),
        latencyMs,
      });
    }
    return { ok: false, latencyMs, resolvedModel: input.modelId, replyPreview: '', error: errMsg };
  }
}
