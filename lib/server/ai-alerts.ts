/**
 * Proactive Admin Alerting Engine:
 * - Persists incident alerts (`ai_alert_incidents`) with deduplication & auto-resolution on recovery.
 * - Dispatches real-time push alerts to Admin-configured external channels:
 *   Telegram Bot, Discord Webhook, Slack Webhook, and custom JSON Webhooks.
 * - Built-in anti-spam cooldown per (channelId + endpointId + kind).
 */
import { isDatabaseConfigured, query, queryOne } from './db';
import { decryptSecret, encryptSecret } from './secrets';

export type AlertSeverity = 'critical' | 'warning' | 'info';
export type AlertKind = 'circuit_open' | 'all_models_down' | 'failover' | 'recovered';
export type AlertStatus = 'open' | 'acknowledged' | 'resolved';
export type AlertChannelType = 'telegram' | 'discord' | 'slack' | 'webhook';

export type AlertIncidentRow = {
  id: string;
  endpoint_id: string | null;
  endpoint_name: string;
  model_id: string;
  severity: AlertSeverity;
  kind: AlertKind;
  title: string;
  message: string;
  fallback_model: string | null;
  status: AlertStatus;
  acknowledged_at: string | Date | null;
  resolved_at: string | Date | null;
  created_at: string | Date;
};

export type AlertChannelRow = {
  id: string;
  name: string;
  channel_type: AlertChannelType;
  enabled: boolean;
  target_enc: string;
  target_hint: string;
  notify_on: string[];
  min_interval_seconds: number;
  last_sent_at: string | Date | null;
  last_error: string | null;
  created_at: string | Date;
  updated_at: string | Date;
};

export type ChannelTargetConfig =
  | { channelType: 'telegram'; botToken: string; chatId: string }
  | { channelType: 'discord' | 'slack' | 'webhook'; webhookUrl: string };

export type AlertDispatchPayload = {
  severity: AlertSeverity;
  kind: AlertKind;
  title: string;
  message: string;
  endpointId?: string | null;
  endpointName: string;
  modelId: string;
  fallbackModel?: string | null;
  timestamp: string;
};

// In-memory anti-spam throttle map: `${channelId}:${endpointKey}:${kind}` -> last sent ms
const channelDispatchCooldown = new Map<string, number>();

function toIso(val: string | Date | null | undefined): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toISOString();
}

export function serializeChannelTarget(cfg: ChannelTargetConfig): {
  targetEnc: string;
  targetHint: string;
} {
  if (cfg.channelType === 'telegram') {
    const token = cfg.botToken.trim();
    const chatId = cfg.chatId.trim();
    const maskedChat = chatId.length > 4 ? `•••${chatId.slice(-4)}` : chatId;
    return {
      targetEnc: encryptSecret(JSON.stringify({ botToken: token, chatId })),
      targetHint: `Telegram Chat ${maskedChat}`,
    };
  }
  const url = cfg.webhookUrl.trim();
  let hint = url;
  try {
    const u = new URL(url);
    const tail = u.pathname.length > 14 ? `${u.pathname.slice(0, 12)}•••${u.pathname.slice(-4)}` : u.pathname;
    hint = `${u.origin}${tail}`;
  } catch {
    hint = `${url.slice(0, 20)}•••`;
  }
  return {
    targetEnc: encryptSecret(JSON.stringify({ webhookUrl: url })),
    targetHint: hint,
  };
}

export function deserializeChannelTarget(
  channelType: AlertChannelType,
  targetEnc: string,
): ChannelTargetConfig | null {
  try {
    const raw = decryptSecret(targetEnc);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (channelType === 'telegram') {
      const botToken = String(parsed.botToken ?? '').trim();
      const chatId = String(parsed.chatId ?? '').trim();
      if (!botToken || !chatId) return null;
      return { channelType: 'telegram', botToken, chatId };
    }
    const webhookUrl = String(parsed.webhookUrl ?? '').trim();
    if (!webhookUrl) return null;
    return { channelType, webhookUrl };
  } catch {
    return null;
  }
}

export function toPublicIncident(row: AlertIncidentRow) {
  return {
    id: row.id,
    endpointId: row.endpoint_id,
    endpointName: row.endpoint_name,
    modelId: row.model_id,
    severity: row.severity,
    kind: row.kind,
    title: row.title,
    message: row.message,
    fallbackModel: row.fallback_model,
    status: row.status,
    acknowledgedAt: toIso(row.acknowledged_at),
    resolvedAt: toIso(row.resolved_at),
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
  };
}

export function toPublicChannel(row: AlertChannelRow) {
  return {
    id: row.id,
    name: row.name,
    channelType: row.channel_type,
    enabled: Boolean(row.enabled),
    targetHint: row.target_hint,
    notifyOn: Array.isArray(row.notify_on) ? row.notify_on : ['circuit_open', 'all_models_down', 'recovered'],
    minIntervalSeconds: Number(row.min_interval_seconds) || 120,
    lastSentAt: toIso(row.last_sent_at),
    lastError: row.last_error,
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
  };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function severityEmoji(sev: AlertSeverity, kind: AlertKind): string {
  if (kind === 'recovered') return '✅';
  if (sev === 'critical') return '🚨';
  return '⚠️';
}

export async function deliverToChannelTarget(
  target: ChannelTargetConfig,
  payload: AlertDispatchPayload,
): Promise<{ ok: boolean; statusCode: number; latencyMs: number; error?: string }> {
  const startedAt = Date.now();
  const emoji = severityEmoji(payload.severity, payload.kind);
  const timeVn = new Date(payload.timestamp).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
  });

  try {
    let url = '';
    let body = '';
    const headers: Record<string, string> = { 'content-type': 'application/json' };

    if (target.channelType === 'telegram') {
      url = `https://api.telegram.org/bot${target.botToken}/sendMessage`;
      const lines = [
        `${emoji} <b>${escapeHtml(payload.title)}</b>`,
        `• <b>Model:</b> <code>${escapeHtml(payload.endpointName)}</code> (<code>${escapeHtml(payload.modelId)}</code>)`,
        payload.fallbackModel
          ? `• <b>Dự phòng đang chạy:</b> <code>${escapeHtml(payload.fallbackModel)}</code>`
          : '',
        `• <b>Chi tiết:</b> ${escapeHtml(payload.message)}`,
        `• <b>Thời gian:</b> ${escapeHtml(timeVn)}`,
      ].filter(Boolean);
      body = JSON.stringify({
        chat_id: target.chatId,
        text: lines.join('\n'),
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      });
    } else if (target.channelType === 'discord') {
      url = target.webhookUrl;
      const color =
        payload.kind === 'recovered' ? 0x1a7f4b : payload.severity === 'critical' ? 0xc0362c : 0xd97706;
      body = JSON.stringify({
        username: 'AI Monitor · Hỗ trợ Giáo viên',
        embeds: [
          {
            title: `${emoji} ${payload.title}`,
            description: payload.message,
            color,
            fields: [
              { name: 'Model', value: `${payload.endpointName} (\`${payload.modelId}\`)`, inline: true },
              ...(payload.fallbackModel
                ? [{ name: 'Dự phòng đang phục vụ', value: `\`${payload.fallbackModel}\``, inline: true }]
                : []),
            ],
            timestamp: payload.timestamp,
          },
        ],
      });
    } else if (target.channelType === 'slack') {
      url = target.webhookUrl;
      const fallbackLine = payload.fallbackModel
        ? `\n*Dự phòng đang chạy:* \`${payload.fallbackModel}\``
        : '';
      body = JSON.stringify({
        text: `${emoji} *${payload.title}*\n*Model:* ${payload.endpointName} (\`${payload.modelId}\`)${fallbackLine}\n*Chi tiết:* ${payload.message}\n*Thời gian:* ${timeVn}`,
      });
    } else {
      url = target.webhookUrl;
      headers['x-giaovien-alert'] = '1';
      body = JSON.stringify({
        event: payload.kind,
        severity: payload.severity,
        title: payload.title,
        message: payload.message,
        endpointId: payload.endpointId ?? null,
        endpointName: payload.endpointName,
        modelId: payload.modelId,
        fallbackModel: payload.fallbackModel ?? null,
        timestamp: payload.timestamp,
      });
    }

    const res = await fetch(url, {
      method: 'POST',
      headers,
      body,
      signal: AbortSignal.timeout(10_000),
    });
    const latencyMs = Date.now() - startedAt;
    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 240);
      return {
        ok: false,
        statusCode: res.status,
        latencyMs,
        error: `HTTP ${res.status}: ${detail || res.statusText}`,
      };
    }
    return { ok: true, statusCode: res.status, latencyMs };
  } catch (err) {
    return {
      ok: false,
      statusCode: 0,
      latencyMs: Date.now() - startedAt,
      error: err instanceof Error ? err.message : 'Không kết nối được kênh cảnh báo',
    };
  }
}

async function dispatchToExternalChannels(payload: AlertDispatchPayload): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    const channels = await query<AlertChannelRow>(
      `select * from ai_alert_channels where enabled = true order by created_at asc`,
    );
    if (!channels.length) return;

    const now = Date.now();
    await Promise.all(
      channels.map(async (ch) => {
        const notifyOn = Array.isArray(ch.notify_on) ? ch.notify_on : [];
        if (!notifyOn.includes(payload.kind)) return;

        const throttleKey = `${ch.id}:${payload.endpointId ?? 'global'}:${payload.kind}`;
        const minMs = Math.max(0, Number(ch.min_interval_seconds) || 120) * 1000;
        const prevSent = channelDispatchCooldown.get(throttleKey) ?? 0;
        // Always let 'recovered' and 'all_models_down' bypass throttle if > 10s, otherwise honor minInterval
        const effectiveMinMs = payload.kind === 'recovered' ? Math.min(minMs, 10_000) : minMs;
        if (now - prevSent < effectiveMinMs) return;

        const target = deserializeChannelTarget(ch.channel_type, ch.target_enc);
        if (!target) return;

        channelDispatchCooldown.set(throttleKey, now);
        const res = await deliverToChannelTarget(target, payload);
        await query(
          `update ai_alert_channels
              set last_sent_at = case when $2 then now() else last_sent_at end,
                  last_error = $3,
                  updated_at = now()
            where id = $1`,
          [ch.id, res.ok, res.ok ? null : (res.error ?? 'Gửi thất bại').slice(0, 300)],
        ).catch(() => {});
      }),
    );
  } catch (err) {
    console.error('[ai-alerts] dispatchToExternalChannels failed:', err);
  }
}

/**
 * Raises (or updates) an active incident alert and dispatches external notifications asynchronously.
 */
export async function raiseModelAlert(input: {
  endpointId?: string | null;
  endpointName: string;
  modelId: string;
  severity: AlertSeverity;
  kind: AlertKind;
  title: string;
  message: string;
  fallbackModel?: string | null;
}): Promise<void> {
  if (!isDatabaseConfigured()) return;
  const timestamp = new Date().toISOString();

  try {
    // Avoid flooding duplicate active alerts for the exact same endpoint + kind
    const existing = input.endpointId
      ? await queryOne<{ id: string }>(
          `select id from ai_alert_incidents
            where endpoint_id = $1 and kind = $2 and status in ('open', 'acknowledged')
            order by created_at desc
            limit 1`,
          [input.endpointId, input.kind],
        )
      : await queryOne<{ id: string }>(
          `select id from ai_alert_incidents
            where endpoint_id is null and kind = $1 and status = 'open'
              and created_at >= now() - interval '2 minutes'
            order by created_at desc
            limit 1`,
          [input.kind],
        );

    if (existing) {
      await query(
        `update ai_alert_incidents
            set title = $2,
                message = $3,
                fallback_model = $4,
                severity = $5,
                status = 'open',
                created_at = now()
          where id = $1`,
        [
          existing.id,
          input.title.slice(0, 180),
          input.message.slice(0, 600),
          input.fallbackModel ?? null,
          input.severity,
        ],
      );
    } else {
      await query(
        `insert into ai_alert_incidents (
           endpoint_id, endpoint_name, model_id, severity, kind,
           title, message, fallback_model, status
         ) values ($1, $2, $3, $4, $5, $6, $7, $8, 'open')`,
        [
          input.endpointId ?? null,
          input.endpointName,
          input.modelId,
          input.severity,
          input.kind,
          input.title.slice(0, 180),
          input.message.slice(0, 600),
          input.fallbackModel ?? null,
        ],
      );
    }

    // Fire-and-forget external channel dispatch (Telegram/Discord/Slack/Webhook)
    void dispatchToExternalChannels({
      severity: input.severity,
      kind: input.kind,
      title: input.title,
      message: input.message,
      endpointId: input.endpointId ?? null,
      endpointName: input.endpointName,
      modelId: input.modelId,
      fallbackModel: input.fallbackModel ?? null,
      timestamp,
    });
  } catch (err) {
    console.error('[ai-alerts] raiseModelAlert failed:', err);
  }
}

/**
 * Automatically resolves open alerts when a model recovers and pushes a green recovery notice.
 */
export async function resolveEndpointAlerts(input: {
  endpointId: string;
  endpointName: string;
  modelId: string;
  latencyMs?: number;
}): Promise<void> {
  if (!isDatabaseConfigured()) return;
  try {
    const resolved = await query<{ id: string }>(
      `update ai_alert_incidents
          set status = 'resolved',
              resolved_at = now()
        where (endpoint_id = $1 or kind = 'all_models_down')
          and status in ('open', 'acknowledged')
        returning id`,
      [input.endpointId],
    );

    if (!resolved.length) return;

    const latencyText = input.latencyMs ? ` (độ trễ ${Math.round(input.latencyMs)}ms)` : '';
    const title = `Model ${input.endpointName} đã phục hồi`;
    const message = `Model ${input.endpointName} (${input.modelId}) đã hoạt động ổn định trở lại${latencyText} và tự động đóng mạch.`;

    await query(
      `insert into ai_alert_incidents (
         endpoint_id, endpoint_name, model_id, severity, kind,
         title, message, status, resolved_at
       ) values ($1, $2, $3, 'info', 'recovered', $4, $5, 'resolved', now())`,
      [input.endpointId, input.endpointName, input.modelId, title, message],
    );

    void dispatchToExternalChannels({
      severity: 'info',
      kind: 'recovered',
      title,
      message,
      endpointId: input.endpointId,
      endpointName: input.endpointName,
      modelId: input.modelId,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[ai-alerts] resolveEndpointAlerts failed:', err);
  }
}
