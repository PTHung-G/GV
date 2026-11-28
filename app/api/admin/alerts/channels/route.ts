import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import {
  serializeChannelTarget,
  toPublicChannel,
  type AlertChannelRow,
  type AlertChannelType,
  type ChannelTargetConfig,
} from '@/lib/server/ai-alerts';
import { logAuditEvent } from '@/lib/server/credits';
import { queryOne } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const VALID_TYPES = new Set<AlertChannelType>(['telegram', 'discord', 'slack', 'webhook']);
const VALID_TRIGGERS = new Set(['circuit_open', 'all_models_down', 'recovered']);

type CreateChannelBody = {
  name?: string;
  channelType?: AlertChannelType;
  botToken?: string;
  chatId?: string;
  webhookUrl?: string;
  notifyOn?: string[];
  minIntervalSeconds?: number;
  enabled?: boolean;
};

export async function POST(req: NextRequest) {
  try {
    requireDatabase();
    const admin = await requireAdmin();
    const body = await readJson<CreateChannelBody>(req);

    const name = String(body.name ?? '').trim();
    if (name.length < 2 || name.length > 80) {
      throw new HttpError(400, 'Tên kênh cảnh báo cần từ 2 đến 80 ký tự.', 'invalid_name');
    }

    const channelType = body.channelType as AlertChannelType;
    if (!VALID_TYPES.has(channelType)) {
      throw new HttpError(400, 'Loại kênh cảnh báo không hợp lệ.', 'invalid_channel_type');
    }

    let target: ChannelTargetConfig;
    if (channelType === 'telegram') {
      const botToken = String(body.botToken ?? '').trim();
      const chatId = String(body.chatId ?? '').trim();
      if (!botToken || !chatId) {
        throw new HttpError(400, 'Cần nhập đầy đủ Telegram Bot Token và Chat ID.', 'missing_telegram_config');
      }
      target = { channelType: 'telegram', botToken, chatId };
    } else {
      const webhookUrl = String(body.webhookUrl ?? '').trim();
      if (!/^https?:\/\/.+/i.test(webhookUrl)) {
        throw new HttpError(400, 'Webhook URL không hợp lệ (phải bắt đầu bằng http:// hoặc https://).', 'invalid_webhook_url');
      }
      target = { channelType, webhookUrl };
    }

    const notifyOn = Array.isArray(body.notifyOn)
      ? [...new Set(body.notifyOn.map((s) => String(s).trim()).filter((s) => VALID_TRIGGERS.has(s)))]
      : ['circuit_open', 'all_models_down', 'recovered'];
    const finalNotify = notifyOn.length ? notifyOn : ['circuit_open', 'all_models_down', 'recovered'];
    const minIntervalSeconds = Math.max(0, Math.min(3600, Math.round(Number(body.minIntervalSeconds ?? 120))));

    const { targetEnc, targetHint } = serializeChannelTarget(target);

    const row = await queryOne<AlertChannelRow>(
      `insert into ai_alert_channels (
         name, channel_type, enabled, target_enc, target_hint, notify_on, min_interval_seconds
       ) values ($1, $2, $3, $4, $5, $6, $7)
       returning *`,
      [name, channelType, body.enabled !== false, targetEnc, targetHint, finalNotify, minIntervalSeconds],
    );
    if (!row) throw new HttpError(500, 'Không lưu được kênh cảnh báo.', 'create_failed');

    await logAuditEvent({
      actorId: admin.id,
      action: 'admin.alert_channel_create',
      targetType: 'ai_alert_channel',
      targetId: row.id,
      detail: { name, channelType, targetHint, notifyOn: finalNotify },
    });

    return NextResponse.json({ channel: toPublicChannel(row) }, { status: 201 });
  } catch (err) {
    return jsonError(err);
  }
}
