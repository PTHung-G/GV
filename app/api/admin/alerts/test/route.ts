import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/server/auth';
import {
  deliverToChannelTarget,
  deserializeChannelTarget,
  type AlertChannelRow,
  type AlertChannelType,
  type ChannelTargetConfig,
} from '@/lib/server/ai-alerts';
import { query, queryOne } from '@/lib/server/db';
import { HttpError, jsonError, readJson, requireDatabase } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type TestChannelBody = {
  id?: string;
  channelType?: AlertChannelType;
  botToken?: string;
  chatId?: string;
  webhookUrl?: string;
};

export async function POST(req: NextRequest) {
  try {
    requireDatabase();
    await requireAdmin();
    const body = await readJson<TestChannelBody>(req);

    let target: ChannelTargetConfig | null = null;
    let channelId: string | null = null;

    if (body.id) {
      const row = await queryOne<AlertChannelRow>(
        `select * from ai_alert_channels where id = $1`,
        [body.id],
      );
      if (!row) throw new HttpError(404, 'Không tìm thấy kênh cảnh báo.', 'channel_not_found');
      target = deserializeChannelTarget(row.channel_type, row.target_enc);
      channelId = row.id;
    } else if (body.channelType === 'telegram') {
      const botToken = String(body.botToken ?? '').trim();
      const chatId = String(body.chatId ?? '').trim();
      if (!botToken || !chatId) {
        throw new HttpError(400, 'Cần nhập Telegram Bot Token và Chat ID.', 'missing_fields');
      }
      target = { channelType: 'telegram', botToken, chatId };
    } else if (
      body.channelType === 'discord' ||
      body.channelType === 'slack' ||
      body.channelType === 'webhook'
    ) {
      const webhookUrl = String(body.webhookUrl ?? '').trim();
      if (!/^https?:\/\/.+/i.test(webhookUrl)) {
        throw new HttpError(400, 'Webhook URL không hợp lệ.', 'invalid_webhook_url');
      }
      target = { channelType: body.channelType, webhookUrl };
    }

    if (!target) {
      throw new HttpError(400, 'Thông tin kênh cảnh báo không hợp lệ.', 'invalid_target');
    }

    const res = await deliverToChannelTarget(target, {
      severity: 'info',
      kind: 'recovered',
      title: 'Kiểm tra kết nối cảnh báo AI thành công',
      message:
        'Kênh cảnh báo đã kết nối ổn định. Khi có model AI bị lỗi hoặc tự động phục hồi, hệ thống sẽ gửi thông báo ngay tới đây.',
      endpointName: 'Hệ thống Giám sát AI',
      modelId: 'health-check',
      timestamp: new Date().toISOString(),
    });

    if (channelId) {
      await query(
        `update ai_alert_channels
            set last_sent_at = case when $2 then now() else last_sent_at end,
                last_error = $3,
                updated_at = now()
          where id = $1`,
        [channelId, res.ok, res.ok ? null : (res.error ?? 'Gửi thất bại').slice(0, 300)],
      ).catch(() => {});
    }

    return NextResponse.json(res);
  } catch (err) {
    return jsonError(err);
  }
}
