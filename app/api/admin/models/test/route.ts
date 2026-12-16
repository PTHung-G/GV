import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import {
  decryptApiKey,
  ENV_KEY_SENTINEL,
  listRawEndpoints,
  probeEndpointConnection,
  type AiModelEndpointRow,
} from '@/lib/server/ai-router';
import { queryOne } from '@/lib/server/db';
import { isImageEndpoint } from '@/lib/server/image-provider';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type TestBody = {
  id?: string;
  draft?: boolean;
  provider?: string;
  probeAll?: boolean;
  baseUrl?: string;
  modelId?: string;
  apiKey?: string;
  useEnvKey?: boolean;
  capabilities?: string[];
};

export async function POST(req: NextRequest) {
  try {
    requireDatabase();
    await requireAdmin();
    const body = await readJson<TestBody>(req);

    if (body.probeAll) {
      const all = await listRawEndpoints(true);
      const targets = all.filter((e) => e.enabled && !e.capabilities.includes('image') && !isImageEndpoint(e.base_url));
      const results = await Promise.all(
        targets.map(async (ep) => {
          const res = await probeEndpointConnection({
            endpointId: ep.id,
            name: ep.name,
            baseUrl: ep.base_url,
            provider: ep.provider,
            modelId: ep.model_id,
            apiKey: decryptApiKey(ep.api_key_enc),
            timeoutMs: Math.min(ep.timeout_ms, 15_000),
            capabilities: ep.capabilities,
          });
          return { id: ep.id, name: ep.name, modelId: ep.model_id, ...res };
        }),
      );
      return NextResponse.json({ results });
    }

    const row = body.id ? await queryOne<AiModelEndpointRow>(
        `select * from ai_model_endpoints where id = $1`,
        [body.id],
    ) : null;
    if (body.id && !row) throw new HttpError(404, 'Không tìm thấy cấu hình model.', 'model_not_found');

    if (row && !body.draft) {
      const result = await probeEndpointConnection({
        endpointId: row.id,
        name: row.name,
        baseUrl: row.base_url,
        provider: row.provider,
        modelId: row.model_id,
        apiKey: decryptApiKey(row.api_key_enc),
        timeoutMs: Math.min(row.timeout_ms, 15_000),
        capabilities: row.capabilities,
      });
      return NextResponse.json({ id: row.id, name: row.name, ...result });
    }

    // Ad-hoc test before saving
    const baseUrl = String(body.baseUrl ?? '').trim();
    const modelId = String(body.modelId ?? '').trim();
    let parsedHost = '';
    try {
      const u = new URL(baseUrl);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('bad');
      parsedHost = u.hostname.toLowerCase();
    } catch {
      throw new HttpError(400, 'Base URL không hợp lệ.', 'invalid_base_url');
    }
    if (
      parsedHost === 'localhost' ||
      parsedHost.endsWith('.local') ||
      parsedHost.endsWith('.internal') ||
      /^(?:127\.|10\.|192\.168\.|169\.254\.|0\.|172\.(?:1[6-9]|2\d|3[01])\.|::1|fc|fd)/i.test(parsedHost)
    ) {
      throw new HttpError(400, 'Base URL không được trỏ tới địa chỉ nội bộ.', 'forbidden_base_url');
    }
    const explicitKey = String(body.apiKey ?? '').trim();
    const rowHost = row ? (() => { try { return new URL(row.base_url).hostname.toLowerCase(); } catch { return ''; } })() : '';
    const canReuseStoredKey = Boolean(row && rowHost && rowHost === parsedHost);
    const apiKey = explicitKey
      ? explicitKey
      : body.useEnvKey
        ? decryptApiKey(ENV_KEY_SENTINEL)
        : canReuseStoredKey && row
          ? decryptApiKey(row.api_key_enc)
          : '';

    if (!baseUrl || !modelId || !apiKey) {
      throw new HttpError(400, 'Cần nhập đủ Base URL, Model ID và API Key để kiểm tra.', 'missing_fields');
    }

    const result = await probeEndpointConnection({
      baseUrl,
      provider: body.provider,
      modelId,
      apiKey,
      timeoutMs: 15_000,
      capabilities: body.capabilities,
    });
    return NextResponse.json(result);
  } catch (err) {
    return jsonError(err);
  }
}
