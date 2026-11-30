import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import {
  encryptApiKey,
  ENV_KEY_SENTINEL,
  invalidateRouterCache,
  listRawEndpoints,
  maskApiKey,
  PROVIDER_PRESETS,
  toPublicEndpoint,
  type AiModelEndpointRow,
  type PipelineEventRow,
} from '@/lib/server/ai-router';
import { logAuditEvent } from '@/lib/server/credits';
import { query, queryOne } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_CAPABILITIES = new Set(['chat', 'fast', 'deep', 'vision', 'image']);

function sanitizeCapabilities(input: unknown): string[] {
  if (!Array.isArray(input)) return ['chat', 'fast', 'deep'];
  const filtered = input
    .map((v) => String(v ?? '').trim().toLowerCase())
    .filter((v) => VALID_CAPABILITIES.has(v));
  return filtered.length ? [...new Set(filtered)] : ['chat'];
}

function validateBaseUrl(raw: unknown): string {
  const url = String(raw ?? '').trim().replace(/\/+$/, '');
  if (!url || !/^https?:\/\/.+/i.test(url)) {
    throw new HttpError(400, 'Base URL không hợp lệ (phải bắt đầu bằng http:// hoặc https://).', 'invalid_base_url');
  }
  return url;
}

export async function GET() {
  try {
    requireDatabase();
    await requireAdmin();

    const [rawEndpoints, events] = await Promise.all([
      listRawEndpoints(true),
      query<PipelineEventRow>(
        `select id, endpoint_id, endpoint_name, model_id, event_type,
                from_model, to_model, reason, latency_ms, created_at
           from ai_pipeline_events
          order by created_at desc
          limit 40`,
      ),
    ]);

    const endpoints = rawEndpoints.map(toPublicEndpoint);
    const enabledList = endpoints.filter((e) => e.enabled && e.apiKeyAvailable);
    const activeServing =
      enabledList.find((e) => e.healthStatus !== 'open' || e.isHalfOpenReady) ??
      enabledList[0] ??
      null;

    return NextResponse.json(
      {
        endpoints,
        events: events.map((ev) => ({
          id: ev.id,
          endpointId: ev.endpoint_id,
          endpointName: ev.endpoint_name,
          modelId: ev.model_id,
          eventType: ev.event_type,
          fromModel: ev.from_model,
          toModel: ev.to_model,
          reason: ev.reason,
          latencyMs: ev.latency_ms,
          createdAt:
            ev.created_at instanceof Date ? ev.created_at.toISOString() : String(ev.created_at),
        })),
        presets: PROVIDER_PRESETS,
        summary: {
          total: endpoints.length,
          enabled: enabledList.length,
          healthy: enabledList.filter((e) => e.healthStatus === 'healthy').length,
          degraded: enabledList.filter((e) => e.healthStatus === 'degraded').length,
          open: enabledList.filter((e) => e.healthStatus === 'open').length,
          activeServingId: activeServing?.id ?? null,
          activeServingName: activeServing ? `${activeServing.name} (${activeServing.modelId})` : null,
          hasEnvKey: Boolean((process.env.AI_API_KEY ?? '').trim()),
        },
      },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch (err) {
    return jsonError(err);
  }
}

type CreateModelBody = {
  name?: string;
  provider?: string;
  baseUrl?: string;
  modelId?: string;
  apiKey?: string;
  useEnvKey?: boolean;
  enabled?: boolean;
  priority?: number;
  capabilities?: string[];
  timeoutMs?: number;
  maxRetries?: number;
  cooldownSeconds?: number;
  failureThreshold?: number;
  inputCostPer1M?: number;
  cachedCostPer1M?: number;
  outputCostPer1M?: number;
};

export async function POST(req: NextRequest) {
  try {
    requireDatabase();
    const admin = await requireAdmin();
    const body = await readJson<CreateModelBody>(req);

    const name = String(body.name ?? '').trim();
    if (name.length < 2 || name.length > 80) {
      throw new HttpError(400, 'Tên hiển thị model cần từ 2 đến 80 ký tự.', 'invalid_name');
    }
    const baseUrl = validateBaseUrl(body.baseUrl);
    const modelId = String(body.modelId ?? '').trim();
    if (!modelId || modelId.length > 140) {
      throw new HttpError(400, 'Vui lòng nhập Model ID hợp lệ (VD: deepseek-chat, gpt-4o-mini).', 'invalid_model_id');
    }
    const provider = String(body.provider ?? 'openai-compatible').trim().slice(0, 40) || 'openai-compatible';

    const rawKey = body.useEnvKey ? ENV_KEY_SENTINEL : String(body.apiKey ?? '').trim();
    if (!rawKey) {
      throw new HttpError(400, 'Vui lòng nhập API Key hoặc chọn dùng khóa từ .env.', 'missing_api_key');
    }

    const maxPriorityRow = await queryOne<{ max_p: number | null }>(
      `select max(priority) as max_p from ai_model_endpoints`,
    );
    const priority =
      typeof body.priority === 'number' && Number.isFinite(body.priority)
        ? Math.max(1, Math.min(9999, Math.round(body.priority)))
        : (maxPriorityRow?.max_p ?? 0) + 1;

    const capabilities = sanitizeCapabilities(body.capabilities);
    const timeoutMs = Math.max(5_000, Math.min(300_000, Math.round(Number(body.timeoutMs) || 120_000)));
    const maxRetries = Math.max(0, Math.min(3, Math.round(Number(body.maxRetries ?? 1))));
    const cooldownSeconds = Math.max(10, Math.min(3600, Math.round(Number(body.cooldownSeconds) || 180)));
    const failureThreshold = Math.max(1, Math.min(10, Math.round(Number(body.failureThreshold) || 2)));
    const inputCost = Math.max(0, Number(body.inputCostPer1M ?? 0.28) || 0);
    const cachedCost = Math.max(0, Number(body.cachedCostPer1M ?? 0.028) || 0);
    const outputCost = Math.max(0, Number(body.outputCostPer1M ?? 0.42) || 0);

    const row = await queryOne<AiModelEndpointRow>(
      `insert into ai_model_endpoints (
         name, provider, base_url, model_id, api_key_enc, api_key_hint,
         enabled, priority, capabilities, timeout_ms, max_retries,
         cooldown_seconds, failure_threshold,
         input_cost_per_1m, cached_cost_per_1m, output_cost_per_1m
       ) values (
         $1, $2, $3, $4, $5, $6,
         $7, $8, $9, $10, $11,
         $12, $13,
         $14, $15, $16
       )
       returning *`,
      [
        name,
        provider,
        baseUrl,
        modelId,
        encryptApiKey(rawKey),
        maskApiKey(rawKey),
        body.enabled !== false,
        priority,
        capabilities,
        timeoutMs,
        maxRetries,
        cooldownSeconds,
        failureThreshold,
        inputCost,
        cachedCost,
        outputCost,
      ],
    );

    if (!row) throw new HttpError(500, 'Không lưu được cấu hình model.', 'create_failed');
    invalidateRouterCache();

    await logAuditEvent({
      actorId: admin.id,
      action: 'admin.model_create',
      targetType: 'ai_model',
      targetId: row.id,
      detail: { name, provider, baseUrl, modelId, priority, enabled: row.enabled },
    });

    return NextResponse.json({ endpoint: toPublicEndpoint(row) }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
