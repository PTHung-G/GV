import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import {
  encryptApiKey,
  ENV_KEY_SENTINEL,
  invalidateRouterCache,
  maskApiKey,
  resetEndpointCircuit,
  toPublicEndpoint,
  type AiModelEndpointRow,
} from '@/lib/server/ai-router';
import { logAuditEvent } from '@/lib/server/credits';
import { query, queryOne } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_CAPABILITIES = new Set(['chat', 'fast', 'deep', 'vision', 'image']);

type PatchModelBody = {
  action?: 'reset_circuit';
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

export async function PATCH(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    requireDatabase();
    const admin = await requireAdmin();
    const { id } = await context.params;
    const body = await readJson<PatchModelBody>(req);

    if (body.action === 'reset_circuit') {
      const reset = await resetEndpointCircuit(id);
      await logAuditEvent({
        actorId: admin.id,
        action: 'admin.model_reset_circuit',
        targetType: 'ai_model',
        targetId: id,
        detail: { name: reset.name, modelId: reset.modelId },
      });
      return NextResponse.json({ endpoint: reset });
    }

    const existing = await queryOne<AiModelEndpointRow>(
      `select * from ai_model_endpoints where id = $1`,
      [id],
    );
    if (!existing) throw new HttpError(404, 'Không tìm thấy cấu hình model.', 'model_not_found');

    const name =
      typeof body.name === 'string' && body.name.trim().length >= 2
        ? body.name.trim().slice(0, 80)
        : existing.name;
    const provider =
      typeof body.provider === 'string' && body.provider.trim()
        ? body.provider.trim().slice(0, 40)
        : existing.provider;
    let baseUrl = existing.base_url;
    if (typeof body.baseUrl === 'string' && body.baseUrl.trim()) {
      const candidate = body.baseUrl.trim().replace(/\/+$/, '');
      if (!/^https?:\/\/.+/i.test(candidate)) {
        throw new HttpError(400, 'Base URL không hợp lệ.', 'invalid_base_url');
      }
      baseUrl = candidate;
    }
    const modelId =
      typeof body.modelId === 'string' && body.modelId.trim()
        ? body.modelId.trim().slice(0, 140)
        : existing.model_id;

    let apiKeyEnc = existing.api_key_enc;
    let apiKeyHint = existing.api_key_hint;
    if (body.useEnvKey === true) {
      apiKeyEnc = ENV_KEY_SENTINEL;
      apiKeyHint = maskApiKey(ENV_KEY_SENTINEL);
    } else if (typeof body.apiKey === 'string' && body.apiKey.trim()) {
      apiKeyEnc = encryptApiKey(body.apiKey.trim());
      apiKeyHint = maskApiKey(body.apiKey.trim());
    }

    const enabled = typeof body.enabled === 'boolean' ? body.enabled : existing.enabled;
    const priority =
      typeof body.priority === 'number' && Number.isFinite(body.priority)
        ? Math.max(1, Math.min(9999, Math.round(body.priority)))
        : existing.priority;

    let capabilities = existing.capabilities;
    if (Array.isArray(body.capabilities)) {
      const filtered = body.capabilities
        .map((v) => String(v ?? '').trim().toLowerCase())
        .filter((v) => VALID_CAPABILITIES.has(v));
      if (filtered.length) capabilities = [...new Set(filtered)];
    }

    const timeoutMs =
      typeof body.timeoutMs === 'number' && Number.isFinite(body.timeoutMs)
        ? Math.max(5_000, Math.min(300_000, Math.round(body.timeoutMs)))
        : existing.timeout_ms;
    const maxRetries =
      typeof body.maxRetries === 'number' && Number.isFinite(body.maxRetries)
        ? Math.max(0, Math.min(3, Math.round(body.maxRetries)))
        : existing.max_retries;
    const cooldownSeconds =
      typeof body.cooldownSeconds === 'number' && Number.isFinite(body.cooldownSeconds)
        ? Math.max(10, Math.min(3600, Math.round(body.cooldownSeconds)))
        : existing.cooldown_seconds;
    const failureThreshold =
      typeof body.failureThreshold === 'number' && Number.isFinite(body.failureThreshold)
        ? Math.max(1, Math.min(10, Math.round(body.failureThreshold)))
        : existing.failure_threshold;

    const inputCost =
      typeof body.inputCostPer1M === 'number' && Number.isFinite(body.inputCostPer1M)
        ? Math.max(0, body.inputCostPer1M)
        : Number(existing.input_cost_per_1m);
    const cachedCost =
      typeof body.cachedCostPer1M === 'number' && Number.isFinite(body.cachedCostPer1M)
        ? Math.max(0, body.cachedCostPer1M)
        : Number(existing.cached_cost_per_1m);
    const outputCost =
      typeof body.outputCostPer1M === 'number' && Number.isFinite(body.outputCostPer1M)
        ? Math.max(0, body.outputCostPer1M)
        : Number(existing.output_cost_per_1m);

    // If API credentials/URL/model changed, automatically reset circuit so new credentials take effect right away.
    const credsChanged =
      baseUrl !== existing.base_url ||
      modelId !== existing.model_id ||
      apiKeyEnc !== existing.api_key_enc;

    const updated = await queryOne<AiModelEndpointRow>(
      `update ai_model_endpoints
          set name = $2,
              provider = $3,
              base_url = $4,
              model_id = $5,
              api_key_enc = $6,
              api_key_hint = $7,
              enabled = $8,
              priority = $9,
              capabilities = $10,
              timeout_ms = $11,
              max_retries = $12,
              cooldown_seconds = $13,
              failure_threshold = $14,
              input_cost_per_1m = $15,
              cached_cost_per_1m = $16,
              output_cost_per_1m = $17,
              health_status = case when $18 then 'healthy' else health_status end,
              consecutive_failures = case when $18 then 0 else consecutive_failures end,
              circuit_open_until = case when $18 then null else circuit_open_until end,
              updated_at = now()
        where id = $1
        returning *`,
      [
        id,
        name,
        provider,
        baseUrl,
        modelId,
        apiKeyEnc,
        apiKeyHint,
        enabled,
        priority,
        capabilities,
        timeoutMs,
        maxRetries,
        cooldownSeconds,
        failureThreshold,
        inputCost,
        cachedCost,
        outputCost,
        credsChanged,
      ],
    );

    if (!updated) throw new HttpError(404, 'Không tìm thấy cấu hình model.', 'model_not_found');
    invalidateRouterCache();

    await logAuditEvent({
      actorId: admin.id,
      action: 'admin.model_update',
      targetType: 'ai_model',
      targetId: id,
      detail: { name, provider, baseUrl, modelId, enabled, priority, credsChanged },
    });

    return NextResponse.json({ endpoint: toPublicEndpoint(updated) });
  } catch (err) {
    return jsonError(err);
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    requireDatabase();
    const admin = await requireAdmin();
    const { id } = await context.params;

    const deleted = await queryOne<{ id: string; name: string; model_id: string }>(
      `delete from ai_model_endpoints where id = $1 returning id, name, model_id`,
      [id],
    );
    if (!deleted) throw new HttpError(404, 'Không tìm thấy cấu hình model.', 'model_not_found');
    invalidateRouterCache();

    await logAuditEvent({
      actorId: admin.id,
      action: 'admin.model_delete',
      targetType: 'ai_model',
      targetId: id,
      detail: { name: deleted.name, modelId: deleted.model_id },
    });

    // Re-normalize remaining priorities cleanly 1..N
    const remaining = await query<{ id: string }>(
      `select id from ai_model_endpoints order by priority asc, created_at asc`,
    );
    for (let i = 0; i < remaining.length; i += 1) {
      await query(`update ai_model_endpoints set priority = $2 where id = $1`, [remaining[i].id, i + 1]);
    }
    invalidateRouterCache();

    return NextResponse.json({ success: true, id });
  } catch (err) {
    return jsonError(err);
  }
}
