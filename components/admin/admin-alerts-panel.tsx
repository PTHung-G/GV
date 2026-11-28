'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CheckCircle2,
  Plus,
  Power,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { cn } from '@/lib/utils';

type AlertChannelType = 'telegram' | 'discord' | 'slack' | 'webhook';

type PublicAlertChannel = {
  id: string;
  name: string;
  channelType: AlertChannelType;
  enabled: boolean;
  targetHint: string;
  notifyOn: string[];
  minIntervalSeconds: number;
  lastSentAt: string | null;
  lastError: string | null;
};

type PublicAlertIncident = {
  id: string;
  endpointId: string | null;
  endpointName: string;
  modelId: string;
  severity: 'critical' | 'warning' | 'info';
  kind: 'circuit_open' | 'all_models_down' | 'failover' | 'recovered';
  title: string;
  message: string;
  fallbackModel: string | null;
  status: 'open' | 'acknowledged' | 'resolved';
  acknowledgedAt: string | null;
  resolvedAt: string | null;
  createdAt: string;
};

type AlertsPayload = {
  incidents: PublicAlertIncident[];
  channels: PublicAlertChannel[];
};

const CHANNEL_LABELS: Record<AlertChannelType, string> = {
  telegram: 'Telegram Bot',
  discord: 'Discord Webhook',
  slack: 'Slack Webhook',
  webhook: 'Webhook JSON',
};

const TRIGGER_LABELS: Record<string, string> = {
  circuit_open: 'Model bị ngắt mạch',
  all_models_down: 'Toàn bộ model sập (Khẩn cấp)',
  recovered: 'Model đã phục hồi',
};

function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function AdminAlertsPanel({
  onBanner,
  onAlertsChanged,
  refreshKey,
}: {
  onBanner: (banner: { kind: 'ok' | 'err'; text: string } | null) => void;
  onAlertsChanged?: () => void;
  refreshKey?: number;
}) {
  const [incidents, setIncidents] = useState<PublicAlertIncident[]>([]);
  const [channels, setChannels] = useState<PublicAlertChannel[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Add Channel Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState('');
  const [channelType, setChannelType] = useState<AlertChannelType>('telegram');
  const [botToken, setBotToken] = useState('');
  const [chatId, setChatId] = useState('');
  const [webhookUrl, setWebhookUrl] = useState('');
  const [notifyOn, setNotifyOn] = useState<string[]>(['circuit_open', 'all_models_down', 'recovered']);
  const [minIntervalSeconds, setMinIntervalSeconds] = useState('120');
  const [saving, setSaving] = useState(false);
  const [testingDraft, setTestingDraft] = useState(false);
  const [draftResult, setDraftResult] = useState<{ ok: boolean; text: string } | null>(null);

  const loadData = useCallback(async () => {
    try {
      const res = await fetch(basePath('/api/admin/alerts'), { cache: 'no-store' });
      const data = (await res.json()) as AlertsPayload & { error?: string };
      if (!res.ok) return;
      setIncidents(data.incidents ?? []);
      setChannels(data.channels ?? []);
    } catch {
      /* ignore transient poll error */
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshKey]);

  function openAddModal() {
    setName('');
    setChannelType('telegram');
    setBotToken('');
    setChatId('');
    setWebhookUrl('');
    setNotifyOn(['circuit_open', 'all_models_down', 'recovered']);
    setMinIntervalSeconds('120');
    setDraftResult(null);
    setModalOpen(true);
  }

  function toggleTrigger(key: string) {
    setNotifyOn((prev) => {
      const has = prev.includes(key);
      const next = has ? prev.filter((k) => k !== key) : [...prev, key];
      return next.length ? next : ['all_models_down'];
    });
  }

  async function handleTestDraft() {
    setTestingDraft(true);
    setDraftResult(null);
    try {
      const body =
        channelType === 'telegram'
          ? { channelType, botToken: botToken.trim(), chatId: chatId.trim() }
          : { channelType, webhookUrl: webhookUrl.trim() };
      const res = await fetch(basePath('/api/admin/alerts/test'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as { ok?: boolean; latencyMs?: number; error?: string };
      if (res.ok && json.ok) {
        setDraftResult({
          ok: true,
          text: `Đã gửi tin nhắn kiểm tra thành công (${json.latencyMs ?? 0}ms)!`,
        });
      } else {
        setDraftResult({ ok: false, text: json.error || 'Gửi thử thất bại.' });
      }
    } catch (err) {
      setDraftResult({ ok: false, text: err instanceof Error ? err.message : 'Lỗi kết nối.' });
    } finally {
      setTestingDraft(false);
    }
  }

  async function handleCreateChannel(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    onBanner(null);
    try {
      const payload = {
        name: name.trim(),
        channelType,
        ...(channelType === 'telegram'
          ? { botToken: botToken.trim(), chatId: chatId.trim() }
          : { webhookUrl: webhookUrl.trim() }),
        notifyOn,
        minIntervalSeconds: Math.max(0, Number(minIntervalSeconds) || 120),
      };
      const res = await fetch(basePath('/api/admin/alerts/channels'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Không thêm được kênh cảnh báo.');
      setModalOpen(false);
      onBanner({ kind: 'ok', text: `Đã thêm kênh cảnh báo "${name.trim()}".` });
      await loadData();
      onAlertsChanged?.();
    } catch (err) {
      onBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Lỗi lưu kênh.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleTestSaved(ch: PublicAlertChannel) {
    setBusyId(ch.id);
    onBanner(null);
    try {
      const res = await fetch(basePath('/api/admin/alerts/test'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: ch.id }),
      });
      const json = (await res.json()) as { ok?: boolean; latencyMs?: number; error?: string };
      if (res.ok && json.ok) {
        onBanner({
          kind: 'ok',
          text: `Đã gửi cảnh báo thử tới "${ch.name}" thành công (${json.latencyMs ?? 0}ms).`,
        });
      } else {
        onBanner({
          kind: 'err',
          text: `Gửi tới "${ch.name}" thất bại: ${json.error || 'Không rõ lỗi'}`,
        });
      }
      await loadData();
    } catch (err) {
      onBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Gửi thử lỗi.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleChannel(ch: PublicAlertChannel) {
    setBusyId(ch.id);
    try {
      await fetch(basePath(`/api/admin/alerts/channels/${ch.id}`), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ enabled: !ch.enabled }),
      });
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleDeleteChannel(ch: PublicAlertChannel) {
    if (!window.confirm(`Xóa kênh cảnh báo "${ch.name}"?`)) return;
    setBusyId(ch.id);
    try {
      await fetch(basePath(`/api/admin/alerts/channels/${ch.id}`), { method: 'DELETE' });
      onBanner({ kind: 'ok', text: `Đã xóa kênh cảnh báo "${ch.name}".` });
      await loadData();
    } finally {
      setBusyId(null);
    }
  }

  async function handleIncidentAction(id: string, action: 'acknowledge' | 'resolve') {
    setBusyId(id);
    try {
      await fetch(basePath('/api/admin/alerts'), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action, id }),
      });
      await loadData();
      onAlertsChanged?.();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* External Push Channels */}
      <section className="rounded-lg border border-line bg-surface p-5 space-y-4 lg:col-span-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Bell className="size-4 text-accent" />
              <h3 className="text-[15px] font-semibold text-ink">Kênh cảnh báo ra ngoài</h3>
            </div>
            <p className="mt-0.5 text-[12.5px] text-ink-3">
              Tự động bắn tin nhắn tới Telegram, Discord, Slack hoặc Webhook ngay cả khi bạn không mở web.
            </p>
          </div>
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-accent px-3 text-[12.5px] font-semibold text-white hover:bg-accent-hover"
          >
            <Plus className="size-3.5" /> Thêm kênh
          </button>
        </div>

        {!channels.length ? (
          <div className="rounded-md border border-line bg-surface-2 p-4 text-[12.5px] text-ink-3">
            Chưa cấu hình kênh đẩy cảnh báo ra ngoài. Bấm <strong>+ Thêm kênh</strong> để kết nối Telegram Bot, Discord hoặc Webhook riêng.
          </div>
        ) : (
          <div className="space-y-2.5">
            {channels.map((ch) => {
              const busy = busyId === ch.id;
              return (
                <div
                  key={ch.id}
                  className={cn(
                    'rounded-md border border-line bg-surface-2 p-3 space-y-2',
                    !ch.enabled && 'opacity-65',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-[13.5px] font-semibold text-ink">{ch.name}</span>
                        <span className="rounded-sm bg-surface-3 px-1.5 py-0.5 text-[10.5px] font-medium text-ink-2">
                          {CHANNEL_LABELS[ch.channelType]}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate font-mono text-[11px] text-ink-3">{ch.targetHint}</p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleTestSaved(ch)}
                        title="Gửi thử cảnh báo"
                        className="inline-flex h-7 items-center gap-1 rounded-sm bg-accent-soft px-2 text-[11.5px] font-semibold text-accent hover:bg-accent hover:text-white disabled:opacity-50"
                      >
                        <Send className="size-3" /> Thử
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleToggleChannel(ch)}
                        title={ch.enabled ? 'Tắt kênh' : 'Bật kênh'}
                        className="grid size-7 place-items-center rounded-sm border border-line text-ink-2 hover:bg-surface-3"
                      >
                        <Power className="size-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDeleteChannel(ch)}
                        title="Xóa kênh"
                        className="grid size-7 place-items-center rounded-sm border border-line text-danger hover:bg-danger-soft"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {ch.notifyOn.map((k) => (
                      <span
                        key={k}
                        className="rounded-sm bg-surface px-1.5 py-0.5 text-[10.5px] text-ink-2 border border-line"
                      >
                        {TRIGGER_LABELS[k] ?? k}
                      </span>
                    ))}
                    <span className="text-[10.5px] text-ink-4 ml-auto">
                      Chống spam {ch.minIntervalSeconds}s
                    </span>
                  </div>
                  {ch.lastSentAt ? (
                    <p className="text-[11px] text-ok">Gửi gần nhất: {fmtTime(ch.lastSentAt)}</p>
                  ) : null}
                  {ch.lastError ? (
                    <p className="truncate text-[11px] text-danger" title={ch.lastError}>
                      Lỗi gửi gần nhất: {ch.lastError}
                    </p>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Alert Incident Inbox */}
      <section className="rounded-lg border border-line bg-surface p-5 space-y-3 lg:col-span-7">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-[15px] font-semibold text-ink">Hộp thư Cảnh báo Sự cố AI</h3>
            <p className="text-[12.5px] text-ink-3">
              Cảnh báo tự động đóng về <strong>Đã khắc phục</strong> khi model hoạt động ổn định trở lại.
            </p>
          </div>
        </div>

        {!incidents.length ? (
          <div className="rounded-md border border-line bg-surface-2 p-6 text-center text-[13px] text-ink-3">
            Hệ thống AI đang ổn định, chưa có sự cố cảnh báo nào.
          </div>
        ) : (
          <div className="divide-y divide-line">
            {incidents.slice(0, 15).map((inc) => {
              const busy = busyId === inc.id;
              return (
                <div key={inc.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          'rounded-sm px-1.5 py-0.5 text-[10.5px] font-semibold',
                          inc.kind === 'recovered'
                            ? 'bg-ok-soft text-ok'
                            : inc.severity === 'critical'
                              ? 'bg-danger-soft text-danger'
                              : 'bg-warn-soft text-warn',
                        )}
                      >
                        {inc.kind === 'recovered'
                          ? 'Phục hồi'
                          : inc.severity === 'critical'
                            ? 'Khẩn cấp'
                            : 'Cảnh báo'}
                      </span>
                      <span
                        className={cn(
                          'rounded-sm px-1.5 py-0.5 text-[10.5px] font-medium',
                          inc.status === 'open'
                            ? 'bg-danger-soft text-danger'
                            : inc.status === 'acknowledged'
                              ? 'bg-surface-3 text-ink-2'
                              : 'bg-ok-soft text-ok',
                        )}
                      >
                        {inc.status === 'open'
                          ? 'Chưa xem'
                          : inc.status === 'acknowledged'
                            ? 'Đã xem'
                            : 'Đã khắc phục'}
                      </span>
                      <span className="text-[11px] text-ink-4">{fmtTime(inc.createdAt)}</span>
                    </div>
                    <p className="text-[13px] font-semibold text-ink">{inc.title}</p>
                    <p className="text-[12px] text-ink-2">{inc.message}</p>
                    {inc.fallbackModel ? (
                      <p className="text-[11.5px] text-ok">
                        Đang dự phòng bằng: <strong className="font-mono">{inc.fallbackModel}</strong>
                      </p>
                    ) : null}
                  </div>
                  {inc.status !== 'resolved' ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      {inc.status === 'open' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleIncidentAction(inc.id, 'acknowledge')}
                          className="inline-flex h-7 items-center gap-1 rounded-sm border border-line bg-surface-2 px-2 text-[11.5px] font-medium text-ink-2 hover:bg-surface-3"
                        >
                          <Check className="size-3" /> Đã xem
                        </button>
                      ) : null}
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleIncidentAction(inc.id, 'resolve')}
                        className="inline-flex h-7 items-center gap-1 rounded-sm bg-ok-soft px-2 text-[11.5px] font-medium text-ok hover:bg-ok hover:text-white"
                      >
                        Đóng
                      </button>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Add External Alert Channel Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="alert-channel-modal-title"
        >
          <form
            onSubmit={handleCreateChannel}
            className="w-full max-w-lg rounded-lg border border-line bg-surface p-5 shadow-lg space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="alert-channel-modal-title" className="text-[16px] font-semibold text-ink">
                  Thêm kênh nhận cảnh báo sự cố AI
                </h2>
                <p className="mt-0.5 text-[12.5px] text-ink-3">
                  Token / Webhook URL được mã hóa AES-256-GCM trước khi lưu vào cơ sở dữ liệu.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Đóng"
                className="rounded-sm p-1 text-ink-3 hover:bg-surface-3"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(['telegram', 'discord', 'slack', 'webhook'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setChannelType(t);
                    setDraftResult(null);
                  }}
                  className={cn(
                    'h-8 rounded-md border px-3 text-[12.5px] font-medium',
                    channelType === t
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-surface-2 text-ink-2 hover:bg-surface-3',
                  )}
                >
                  {CHANNEL_LABELS[t]}
                </button>
              ))}
            </div>

            <label className="block space-y-1">
              <span className="text-[12.5px] font-medium text-ink">Tên kênh hiển thị</span>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                placeholder="VD: Nhóm Telegram Vận hành AI"
                className="h-9 w-full rounded-md border border-line bg-surface px-3 text-[13.5px] text-ink outline-none focus:border-accent"
              />
            </label>

            {channelType === 'telegram' ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-[12.5px] font-medium text-ink">Telegram Bot Token</span>
                  <input
                    type="password"
                    value={botToken}
                    onChange={(e) => setBotToken(e.target.value)}
                    required
                    placeholder="123456789:AAH..."
                    className="h-9 w-full rounded-md border border-line bg-surface px-3 font-mono text-[13px] text-ink outline-none focus:border-accent"
                  />
                </label>
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-[12.5px] font-medium text-ink">Telegram Chat ID</span>
                  <input
                    type="text"
                    value={chatId}
                    onChange={(e) => setChatId(e.target.value)}
                    required
                    placeholder="VD: 512345678 hoặc -1001234567890 (nhóm)"
                    className="h-9 w-full rounded-md border border-line bg-surface px-3 font-mono text-[13px] text-ink outline-none focus:border-accent"
                  />
                  <span className="block text-[11px] text-ink-3">
                    Tạo bot qua @BotFather, nhắn 1 tin cho bot rồi lấy Chat ID qua @userinfobot.
                  </span>
                </label>
              </div>
            ) : (
              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-ink">
                  {channelType === 'discord'
                    ? 'Discord Webhook URL'
                    : channelType === 'slack'
                      ? 'Slack Incoming Webhook URL'
                      : 'URL nhận JSON POST'}
                </span>
                <input
                  type="url"
                  value={webhookUrl}
                  onChange={(e) => setWebhookUrl(e.target.value)}
                  required
                  placeholder={
                    channelType === 'discord'
                      ? 'https://discord.com/api/webhooks/...'
                      : channelType === 'slack'
                        ? 'https://hooks.slack.com/services/...'
                        : 'https://your-server.com/webhooks/ai-alerts'
                  }
                  className="h-9 w-full rounded-md border border-line bg-surface px-3 font-mono text-[13px] text-ink outline-none focus:border-accent"
                />
              </label>
            )}

            <div className="space-y-2 rounded-md border border-line bg-surface-2 p-3">
              <span className="block text-[12px] font-medium text-ink">Gửi thông báo khi:</span>
              <div className="flex flex-wrap gap-2">
                {Object.entries(TRIGGER_LABELS).map(([k, label]) => {
                  const checked = notifyOn.includes(k);
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => toggleTrigger(k)}
                      className={cn(
                        'h-7 rounded-sm border px-2 text-[12px] font-medium',
                        checked
                          ? 'border-accent bg-accent-soft text-accent'
                          : 'border-line bg-surface text-ink-3',
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <label className="flex items-center justify-between gap-2 pt-1 text-[12px] text-ink-2">
                <span>Khoảng chống spam tối thiểu (giây)</span>
                <input
                  type="number"
                  min={0}
                  max={3600}
                  value={minIntervalSeconds}
                  onChange={(e) => setMinIntervalSeconds(e.target.value)}
                  className="h-7 w-24 rounded-sm border border-line bg-surface px-2 text-right tabular-nums text-ink"
                />
              </label>
            </div>

            {draftResult ? (
              <div
                className={cn(
                  'flex items-center gap-2 rounded-md px-3 py-2 text-[12.5px]',
                  draftResult.ok ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger',
                )}
              >
                {draftResult.ok ? (
                  <CheckCircle2 className="size-4 shrink-0" />
                ) : (
                  <AlertTriangle className="size-4 shrink-0" />
                )}
                <span>{draftResult.text}</span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <button
                type="button"
                onClick={() => void handleTestDraft()}
                disabled={testingDraft}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-surface-2 px-3 text-[13px] font-medium text-ink hover:bg-surface-3 disabled:opacity-50"
              >
                <Send className="size-3.5 text-accent" />
                {testingDraft ? 'Đang gửi thử...' : 'Gửi thử ngay'}
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9 rounded-md border border-line px-4 text-[13px] font-medium text-ink-2 hover:bg-surface-3"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="h-9 rounded-md bg-accent px-4 text-[13px] font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
                >
                  {saving ? 'Đang lưu...' : 'Lưu kênh cảnh báo'}
                </button>
              </div>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
