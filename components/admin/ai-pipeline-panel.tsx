'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Eye,
  EyeOff,
  GitBranch,
  Pencil,
  Plus,
  Power,
  RefreshCw,
  RotateCcw,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { cn } from '@/lib/utils';

type ModelCapability = 'chat' | 'fast' | 'deep' | 'vision' | 'image';

type PublicModelEndpoint = {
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
  healthStatus: 'healthy' | 'degraded' | 'open';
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
};

type PipelineEvent = {
  id: string;
  endpointId: string | null;
  endpointName: string;
  modelId: string;
  eventType: string;
  fromModel: string | null;
  toModel: string | null;
  reason: string | null;
  latencyMs: number | null;
  createdAt: string;
};

type ProviderPreset = {
  id: string;
  label: string;
  baseUrl: string;
  defaultModel: string;
  inputCostPer1M: number;
  cachedCostPer1M: number;
  outputCostPer1M: number;
};

type PipelinePayload = {
  endpoints: PublicModelEndpoint[];
  events: PipelineEvent[];
  presets: ProviderPreset[];
  summary: {
    total: number;
    enabled: number;
    healthy: number;
    degraded: number;
    open: number;
    activeServingId: string | null;
    activeServingName: string | null;
    hasEnvKey: boolean;
  };
};

type FormState = {
  id: string | null;
  name: string;
  provider: string;
  baseUrl: string;
  modelId: string;
  apiKey: string;
  useEnvKey: boolean;
  enabled: boolean;
  capabilities: ModelCapability[];
  timeoutSec: string;
  maxRetries: string;
  cooldownSeconds: string;
  failureThreshold: string;
  inputCostPer1M: string;
  cachedCostPer1M: string;
  outputCostPer1M: string;
};

const EMPTY_FORM: FormState = {
  id: null,
  name: '',
  provider: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1',
  modelId: 'deepseek-chat',
  apiKey: '',
  useEnvKey: false,
  enabled: true,
  capabilities: ['chat', 'fast', 'deep'],
  timeoutSec: '120',
  maxRetries: '1',
  cooldownSeconds: '180',
  failureThreshold: '2',
  inputCostPer1M: '0.28',
  cachedCostPer1M: '0.028',
  outputCostPer1M: '0.42',
};

const CAP_OPTIONS: Array<{ id: ModelCapability; label: string }> = [
  { id: 'chat', label: 'Soạn đề / Chat' },
  { id: 'fast', label: 'Nhanh' },
  { id: 'deep', label: 'Suy luận kỹ' },
  { id: 'vision', label: 'Đọc ảnh (OCR)' },
  { id: 'image', label: 'Tạo ảnh AI' },
];

const EVENT_BADGE: Record<string, { label: string; cls: string }> = {
  failover: { label: 'Chuyển dự phòng', cls: 'bg-warn-soft text-warn' },
  circuit_open: { label: 'Ngắt mạch tự động', cls: 'bg-danger-soft text-danger' },
  half_open_probe: { label: 'Thăm dò phục hồi', cls: 'bg-accent-soft text-accent' },
  recovered: { label: 'Đã quay trở lại', cls: 'bg-ok-soft text-ok' },
  health_check_ok: { label: 'Kiểm tra OK', cls: 'bg-ok-soft text-ok' },
  health_check_fail: { label: 'Kiểm tra lỗi', cls: 'bg-danger-soft text-danger' },
  manual_reset: { label: 'Khôi phục thủ công', cls: 'bg-surface-3 text-ink-2' },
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

function isImageOnlyEndpoint(ep: Pick<PublicModelEndpoint, 'capabilities'>): boolean {
  return ep.capabilities.length > 0 && ep.capabilities.every((c) => c === 'image');
}

function statusMeta(ep: PublicModelEndpoint): { label: string; cls: string } {
  if (!ep.enabled) return { label: 'Đã tắt', cls: 'bg-surface-3 text-ink-3' };
  if (!ep.apiKeyAvailable) return { label: 'API key không dùng được', cls: 'bg-danger-soft text-danger' };
  if (ep.healthStatus === 'healthy') return { label: 'Hoạt động', cls: 'bg-ok-soft text-ok' };
  if (ep.healthStatus === 'degraded') {
    return {
      label: `Cảnh báo (${ep.consecutiveFailures}/${ep.failureThreshold})`,
      cls: 'bg-warn-soft text-warn',
    };
  }
  if (ep.isHalfOpenReady) {
    return { label: 'Chờ thăm dò phục hồi', cls: 'bg-accent-soft text-accent' };
  }
  return {
    label: `Ngắt mạch · thử lại sau ${ep.cooldownRemainingSec}s`,
    cls: 'bg-danger-soft text-danger',
  };
}

export function AiPipelinePanel({
  onBanner,
}: {
  onBanner: (banner: { kind: 'ok' | 'err'; text: string } | null) => void;
}) {
  const [data, setData] = useState<PipelinePayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [probingAll, setProbingAll] = useState(false);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draftTesting, setDraftTesting] = useState(false);
  const [draftTestResult, setDraftTestResult] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const loadPipeline = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(basePath('/api/admin/models'), { cache: 'no-store' });
      const payload = (await res.json()) as PipelinePayload & { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Không tải được cấu hình model.');
      setData(payload);
    } catch (err) {
      onBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Lỗi tải pipeline model.' });
    } finally {
      setLoading(false);
    }
  }, [onBanner]);

  useEffect(() => {
    void loadPipeline();
  }, [loadPipeline]);

  // Live countdown ticker while any circuit is open
  useEffect(() => {
    if (!data?.endpoints.some((e) => e.healthStatus === 'open' && e.cooldownRemainingSec > 0)) return;
    const timer = setInterval(() => {
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          endpoints: prev.endpoints.map((ep) => {
            if (ep.healthStatus !== 'open' || ep.cooldownRemainingSec <= 0) return ep;
            const next = Math.max(0, ep.cooldownRemainingSec - 1);
            return { ...ep, cooldownRemainingSec: next, isHalfOpenReady: next === 0 };
          }),
        };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [data?.endpoints]);

  function openCreateModal(kind: 'text' | 'image' = 'text') {
    setForm(
      kind === 'image'
        ? {
            ...EMPTY_FORM,
            provider: 'openrouter',
            baseUrl: 'https://openrouter.ai/api/v1',
            modelId: 'black-forest-labs/flux-2-klein-4b',
            capabilities: ['image'],
          }
        : EMPTY_FORM,
    );
    setShowKey(false);
    setDraftTestResult(null);
    setModalOpen(true);
  }

  function openEditModal(ep: PublicModelEndpoint) {
    setForm({
      id: ep.id,
      name: ep.name,
      provider: ep.provider,
      baseUrl: ep.baseUrl,
      modelId: ep.modelId,
      apiKey: '',
      useEnvKey: ep.usesEnvKey,
      enabled: ep.enabled,
      capabilities: ep.capabilities.length ? ep.capabilities : ['chat'],
      timeoutSec: String(Math.round(ep.timeoutMs / 1000)),
      maxRetries: String(ep.maxRetries),
      cooldownSeconds: String(ep.cooldownSeconds),
      failureThreshold: String(ep.failureThreshold),
      inputCostPer1M: String(ep.inputCostPer1M),
      cachedCostPer1M: String(ep.cachedCostPer1M),
      outputCostPer1M: String(ep.outputCostPer1M),
    });
    setShowKey(false);
    setDraftTestResult(null);
    setModalOpen(true);
  }

  function applyPreset(preset: ProviderPreset) {
    setForm((prev) => ({
      ...prev,
      provider: preset.id,
      baseUrl: preset.baseUrl,
      modelId: preset.defaultModel,
      name: prev.name.trim() ? prev.name : `${preset.label} — ${preset.defaultModel}`,
      inputCostPer1M: String(preset.inputCostPer1M),
      cachedCostPer1M: String(preset.cachedCostPer1M),
      outputCostPer1M: String(preset.outputCostPer1M),
    }));
  }

  function toggleCapability(cap: ModelCapability) {
    setForm((prev) => {
      const has = prev.capabilities.includes(cap);
      const next = has ? prev.capabilities.filter((c) => c !== cap) : [...prev.capabilities, cap];
      return { ...prev, capabilities: next.length ? next : ['chat'] };
    });
  }

  async function handleDraftTest() {
    setDraftTesting(true);
    setDraftTestResult(null);
    try {
      const body = {
        id: form.id,
        draft: true,
        baseUrl: form.baseUrl.trim(),
        provider: form.provider,
        modelId: form.modelId.trim(),
        apiKey: form.apiKey.trim(),
        useEnvKey: form.useEnvKey,
        capabilities: form.capabilities,
      };
      const res = await fetch(basePath('/api/admin/models/test'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        latencyMs?: number;
        resolvedModel?: string;
        replyPreview?: string;
        error?: string;
      };
      if (!res.ok || !payload.ok) {
        setDraftTestResult({
          ok: false,
          message: payload.error || 'Kết nối thất bại.',
        });
      } else {
        setDraftTestResult({
          ok: true,
          message: `Kết nối thành công (${payload.latencyMs}ms · model: ${payload.resolvedModel})`,
        });
      }
    } catch (err) {
      setDraftTestResult({
        ok: false,
        message: err instanceof Error ? err.message : 'Lỗi kết nối.',
      });
    } finally {
      setDraftTesting(false);
    }
  }

  async function handleSaveModel(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    onBanner(null);
    try {
      const payload = {
        name: form.name.trim(),
        provider: form.provider,
        baseUrl: form.baseUrl.trim(),
        modelId: form.modelId.trim(),
        ...(form.apiKey.trim() ? { apiKey: form.apiKey.trim() } : {}),
        useEnvKey: form.useEnvKey,
        enabled: form.enabled,
        capabilities: form.capabilities,
        timeoutMs: Math.max(5, Number(form.timeoutSec) || 120) * 1000,
        maxRetries: Math.max(0, Math.min(3, Number(form.maxRetries) || 0)),
        cooldownSeconds: Math.max(10, Number(form.cooldownSeconds) || 180),
        failureThreshold: Math.max(1, Number(form.failureThreshold) || 2),
        inputCostPer1M: Number(form.inputCostPer1M) || 0,
        cachedCostPer1M: Number(form.cachedCostPer1M) || 0,
        outputCostPer1M: Number(form.outputCostPer1M) || 0,
      };

      const url = form.id ? `/api/admin/models/${form.id}` : '/api/admin/models';
      const method = form.id ? 'PATCH' : 'POST';
      const res = await fetch(basePath(url), {
        method,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Lưu cấu hình model thất bại.');
      setModalOpen(false);
      onBanner({
        kind: 'ok',
        text: form.id
          ? `Đã cập nhật cấu hình model "${form.name}".`
          : `Đã thêm model "${form.name}" vào chuỗi fallback.`,
      });
      await loadPipeline();
    } catch (err) {
      onBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Không lưu được model.' });
    } finally {
      setSaving(false);
    }
  }

  async function handleMove(index: number, direction: -1 | 1) {
    if (!data) return;
    const target = index + direction;
    if (target < 0 || target >= data.endpoints.length) return;
    const next = [...data.endpoints];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setBusyId(moved.id);
    try {
      const res = await fetch(basePath('/api/admin/models/reorder'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ orderedIds: next.map((e) => e.id) }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Không đổi được thứ tự.');
      onBanner({ kind: 'ok', text: 'Đã cập nhật thứ tự ưu tiên pipeline fallback.' });
      await loadPipeline();
    } catch (err) {
      onBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Đổi thứ tự thất bại.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleEnabled(ep: PublicModelEndpoint) {
    setBusyId(ep.id);
    try {
      const res = await fetch(basePath(`/api/admin/models/${ep.id}`), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ enabled: !ep.enabled }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Không cập nhật được trạng thái.');
      await loadPipeline();
    } catch (err) {
      onBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Cập nhật thất bại.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleResetCircuit(ep: PublicModelEndpoint) {
    setBusyId(ep.id);
    try {
      const res = await fetch(basePath(`/api/admin/models/${ep.id}`), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'reset_circuit' }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Không khôi phục được mạch.');
      onBanner({ kind: 'ok', text: `Đã khôi phục mạch cho "${ep.name}" về trạng thái Hoạt động.` });
      await loadPipeline();
    } catch (err) {
      onBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Khôi phục thất bại.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleProbeOne(ep: PublicModelEndpoint) {
    setBusyId(ep.id);
    onBanner(null);
    try {
      const res = await fetch(basePath('/api/admin/models/test'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: ep.id }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        latencyMs?: number;
        resolvedModel?: string;
        error?: string;
      };
      if (res.ok && payload.ok) {
        onBanner({
          kind: 'ok',
          text: `"${ep.name}" phản hồi OK (${payload.latencyMs}ms · ${payload.resolvedModel}).`,
        });
      } else {
        onBanner({
          kind: 'err',
          text: `"${ep.name}" gặp lỗi: ${payload.error || 'Không phản hồi'}`,
        });
      }
      await loadPipeline();
    } catch (err) {
      onBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Kiểm tra thất bại.' });
    } finally {
      setBusyId(null);
    }
  }

  async function handleProbeAll() {
    setProbingAll(true);
    onBanner(null);
    try {
      const res = await fetch(basePath('/api/admin/models/test'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ probeAll: true }),
      });
      const payload = (await res.json()) as {
        results?: Array<{ name: string; ok: boolean; latencyMs: number; error?: string }>;
        error?: string;
      };
      if (!res.ok) throw new Error(payload.error || 'Kiểm tra hàng loạt thất bại.');
      const list = payload.results ?? [];
      const okCount = list.filter((r) => r.ok).length;
      onBanner({
        kind: list.length && okCount === list.length ? 'ok' : 'err',
        text: list.length ? `Đã kiểm tra ${list.length} model văn bản / OCR · ${okCount} hoạt động tốt · ${list.length - okCount} lỗi.` : 'Không có model văn bản hoặc OCR đang bật để kiểm tra.',
      });
      await loadPipeline();
    } catch (err) {
      onBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Lỗi kiểm tra kết nối.' });
    } finally {
      setProbingAll(false);
    }
  }

  async function handleDelete(ep: PublicModelEndpoint) {
    if (!window.confirm(`Xóa model "${ep.name}" (${ep.modelId}) khỏi pipeline fallback?`)) return;
    setBusyId(ep.id);
    try {
      const res = await fetch(basePath(`/api/admin/models/${ep.id}`), { method: 'DELETE' });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(json.error || 'Không xóa được model.');
      onBanner({ kind: 'ok', text: `Đã xóa "${ep.name}" khỏi pipeline.` });
      await loadPipeline();
    } catch (err) {
      onBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Xóa thất bại.' });
    } finally {
      setBusyId(null);
    }
  }

  const endpoints = data?.endpoints ?? [];
  const enabledChain = endpoints.filter((e) => e.enabled && e.apiKeyAvailable);
  const textEndpoints = endpoints.filter((e) => !isImageOnlyEndpoint(e));
  const imageEndpoints = endpoints.filter((e) => isImageOnlyEndpoint(e));
  const enabledTextChain = enabledChain.filter((e) => !isImageOnlyEndpoint(e));
  const enabledImageChain = enabledChain.filter((e) => isImageOnlyEndpoint(e));

  const renderChainBox = (title: string, chain: PublicModelEndpoint[], emptyNote?: string) => (
    <div className="rounded-md border border-line bg-surface-2 p-3.5">
      <p className="mb-2.5 text-[11.5px] font-semibold uppercase tracking-wider text-ink-3">
        {title}
      </p>
      {chain.length === 0 ? (
        <p className="text-[12.5px] text-ink-3">{emptyNote ?? 'Chưa có model nào đang bật.'}</p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {chain.map((ep, idx) => {
            const st = statusMeta(ep);
            const isServing = data?.summary.activeServingId === ep.id;
            return (
              <div key={ep.id} className="flex items-center gap-2">
                <div
                  className={cn(
                    'min-w-[180px] rounded-md border bg-surface px-3 py-2',
                    isServing ? 'border-accent' : 'border-line',
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-ink-3">
                      #{idx + 1} {idx === 0 ? 'CHÍNH' : `DỰ PHÒNG ${idx}`}
                    </span>
                    {isServing ? (
                      <span className="rounded-sm bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-white">
                        Đang chạy
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 truncate text-[13px] font-semibold text-ink">{ep.name}</p>
                  <p className="truncate font-mono text-[11px] text-ink-3">{ep.modelId}</p>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className={cn('rounded-sm px-1.5 py-0.5 text-[10.5px] font-semibold', st.cls)}>
                      {st.label}
                    </span>
                    {ep.lastLatencyMs !== null ? (
                      <span className="font-mono text-[10.5px] tabular-nums text-ink-4">
                        {ep.lastLatencyMs}ms
                      </span>
                    ) : null}
                  </div>
                </div>
                {idx < chain.length - 1 ? (
                  <ArrowRight className="size-4 shrink-0 text-ink-4" aria-hidden />
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {/* Pipeline Overview & Visual Chain */}
      <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <GitBranch className="size-4 text-accent" />
              <h2 className="text-[16px] font-semibold text-ink">
                Chuỗi Model AI &amp; Fallback Tự Động (Circuit Breaker)
              </h2>
            </div>
            <p className="mt-1 text-[13px] text-ink-3">
              Hệ thống luôn ưu tiên gọi từ <strong>#1 → #2 → #3</strong>. Khi một model lỗi (hết tiền, sai key, 429, 5xx hoặc timeout),
              mạch tự ngắt và chuyển liền sang model dự phòng kế tiếp; hết thời gian chờ (cooldown) hệ thống tự thăm dò và quay lại model chính ngay khi hoạt động lại.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleProbeAll()}
              disabled={probingAll || !enabledChain.length}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-surface-2 px-3 text-[13px] font-medium text-ink hover:bg-surface-3 disabled:opacity-50"
            >
              <Activity className={cn('size-3.5 text-accent', probingAll && 'animate-pulse')} />
              {probingAll ? 'Đang kiểm tra...' : 'Kiểm tra model văn bản / OCR'}
            </button>
            <button
              type="button"
              onClick={() => void loadPipeline()}
              disabled={loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[13px] font-medium text-ink-2 hover:bg-surface-3 disabled:opacity-50"
            >
              <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
              Làm mới
            </button>
            <button
              type="button"
              onClick={() => openCreateModal('text')}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[13px] font-semibold text-white hover:bg-accent-hover"
            >
              <Plus className="size-4" /> Thêm Model AI
            </button>
            <button
              type="button"
              onClick={() => openCreateModal('image')}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-accent/40 bg-accent-soft px-3 text-[13px] font-semibold text-accent hover:bg-accent hover:text-white"
            >
              <Plus className="size-4" /> Thêm Model Tạo ảnh
            </button>
          </div>
        </div>

        {/* Summary KPI Bar */}
        {data ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="min-w-0 overflow-hidden rounded-md border border-line bg-surface-2 p-3">
              <p className="text-[11.5px] text-ink-3">Model đang phục vụ Web</p>
              <p className="mt-1 truncate text-[14px] font-semibold text-accent">
                {data.summary.activeServingName ?? 'Chưa có model bật'}
              </p>
            </div>
            <div className="min-w-0 overflow-hidden rounded-md border border-line bg-surface-2 p-3">
              <p className="text-[11.5px] text-ink-3">Đang hoạt động tốt</p>
              <p className="mt-1 text-[18px] font-bold tabular-nums text-ok">
                {data.summary.healthy} / {data.summary.enabled}
                <span className="ml-1 text-[12px] font-normal text-ink-3">model bật</span>
              </p>
            </div>
            <div className="min-w-0 overflow-hidden rounded-md border border-line bg-surface-2 p-3">
              <p className="text-[11.5px] text-ink-3">Đang ngắt mạch (Fallback)</p>
              <p
                className={cn(
                  'mt-1 text-[18px] font-bold tabular-nums',
                  data.summary.open > 0 ? 'text-danger' : 'text-ink',
                )}
              >
                {data.summary.open}
                <span className="ml-1 text-[12px] font-normal text-ink-3">
                  model ({data.summary.degraded} cảnh báo)
                </span>
              </p>
            </div>
            <div className="min-w-0 overflow-hidden rounded-md border border-line bg-surface-2 p-3">
              <p className="text-[11.5px] text-ink-3">Bảo vệ API Key</p>
              <p className="mt-1 text-[13px] font-medium text-ink">
                Mã hóa AES-256-GCM tại DB
              </p>
            </div>
          </div>
        ) : null}

        {/* Visual Fallback Flow Diagrams (separated: Text/OCR vs Image Gen) */}
        <div className="space-y-3">
          {renderChainBox(
            'Luồng định tuyến Soạn đề / Chat / OCR (ưu tiên từ trái sang phải)',
            enabledTextChain,
            'Chưa bật model Soạn đề / Chat nào.',
          )}
          {imageEndpoints.length > 0
            ? renderChainBox(
                'Luồng định tuyến Tạo ảnh AI (Riêng biệt — không dùng làm fallback Chat)',
                enabledImageChain,
                'Chưa bật model Tạo ảnh AI nào.',
              )
            : null}
        </div>
      </section>

      {/* Endpoints Management Tables (Text/OCR vs Image Generation) */}
      {[
        {
          title: `Model Soạn đề, Chat & Chấm bài (OCR) (${textEndpoints.length})`,
          subtitle: 'Dùng cho soạn đề, trò chuyện và chấm bài. Tự động fallback theo thứ tự ưu tiên.',
          list: textEndpoints,
          kind: 'text' as const,
        },
        {
          title: `Model Tạo ảnh AI (${imageEndpoints.length})`,
          subtitle: 'Mục riêng cho tính năng Tạo ảnh minh họa AI. Không tham gia chuỗi fallback Chat/Soạn đề.',
          list: imageEndpoints,
          kind: 'image' as const,
        },
      ].map((section) => (
        <section key={section.kind} className="min-w-0 overflow-hidden rounded-lg border border-line bg-surface p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-[15px] font-semibold text-ink">{section.title}</h3>
              <p className="text-[12px] text-ink-3">{section.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => openCreateModal(section.kind)}
              className="inline-flex h-8 items-center gap-1 rounded-md border border-line bg-surface-2 px-2.5 text-[12px] font-medium text-ink hover:bg-surface-3"
            >
              <Plus className="size-3.5" /> {section.kind === 'image' ? 'Thêm Model Tạo ảnh' : 'Thêm Model Chat/OCR'}
            </button>
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-line text-[11.5px] uppercase tracking-wider text-ink-3">
                  <th className="py-2 pr-3 font-semibold">Ưu tiên</th>
                  <th className="py-2 pr-3 font-semibold">Model &amp; Endpoint</th>
                  <th className="py-2 pr-3 font-semibold">API Key &amp; Khả năng</th>
                  <th className="py-2 pr-3 font-semibold">Sức khỏe &amp; Circuit Breaker</th>
                  <th className="py-2 pr-3 text-right font-semibold">Độ tin cậy</th>
                  <th className="py-2 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {!section.list.length ? (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-ink-3">
                      {section.kind === 'image'
                        ? 'Chưa có model Tạo ảnh AI riêng. Bấm Thêm Model Tạo ảnh để cấu hình.'
                        : 'Chưa có model Soạn đề / Chat nào.'}
                    </td>
                  </tr>
                ) : (
                  section.list.map((ep, localIdx) => {
                    const idx = endpoints.findIndex((item) => item.id === ep.id);
                    const st = statusMeta(ep);
                    const busy = busyId === ep.id;
                    const totalCalls = ep.totalSuccesses + ep.totalFailures;
                    const okRate =
                      totalCalls > 0 ? Math.round((ep.totalSuccesses / totalCalls) * 100) : 100;
                    return (
                      <tr key={ep.id} className={cn('hover:bg-surface-2', !ep.enabled && 'opacity-65')}>
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <span className="grid size-6 place-items-center rounded-sm bg-surface-3 text-[12px] font-bold tabular-nums text-ink">
                              {localIdx + 1}
                            </span>
                            <div className="flex flex-col">
                              <button
                                type="button"
                                disabled={idx <= 0 || busy}
                                onClick={() => void handleMove(idx, -1)}
                                title="Tăng ưu tiên"
                                aria-label={`Đưa ${ep.name} lên trên`}
                                className="rounded-sm p-0.5 text-ink-3 hover:bg-surface-3 hover:text-ink disabled:opacity-30"
                              >
                                <ArrowUp className="size-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === endpoints.length - 1 || busy}
                                onClick={() => void handleMove(idx, 1)}
                                title="Giảm ưu tiên"
                                aria-label={`Đưa ${ep.name} xuống dưới`}
                                className="rounded-sm p-0.5 text-ink-3 hover:bg-surface-3 hover:text-ink disabled:opacity-30"
                              >
                                <ArrowDown className="size-3.5" />
                              </button>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-ink">{ep.name}</span>
                            {data?.summary.activeServingId === ep.id ? (
                              <span className="rounded-sm bg-accent-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-accent">
                                Đang chạy
                              </span>
                            ) : null}
                          </div>
                          <div className="mt-0.5 font-mono text-[12px] text-ink-2">{ep.modelId}</div>
                          <div className="max-w-[260px] truncate font-mono text-[11px] text-ink-4" title={ep.baseUrl}>
                            {ep.baseUrl}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-mono text-[11.5px] text-ink-2">{ep.apiKeyHint}</div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            {ep.capabilities.map((cap) => (
                              <span
                                key={cap}
                                className="rounded-sm bg-surface-3 px-1.5 py-0.5 text-[10.5px] font-medium text-ink-2"
                              >
                                {cap}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <span className={cn('inline-block rounded-sm px-2 py-0.5 text-[11.5px] font-semibold', st.cls)}>
                            {st.label}
                          </span>
                          <div className="mt-1 text-[11px] text-ink-3">
                            Ngắt sau {ep.failureThreshold} lỗi · Chờ {ep.cooldownSeconds}s · Timeout {Math.round(ep.timeoutMs / 1000)}s
                          </div>
                          {ep.lastError ? (
                            <div
                              className="mt-0.5 max-w-[260px] truncate text-[11px] text-danger"
                              title={ep.lastError}
                            >
                              Lỗi gần nhất: {ep.lastError}
                            </div>
                          ) : null}
                        </td>
                        <td className="py-3 pr-3 text-right tabular-nums whitespace-nowrap">
                          <div className="font-semibold text-ink">
                            {totalCalls > 0 ? `${okRate}% OK` : 'Chưa gọi'}
                          </div>
                          <div className="text-[11px] text-ink-3">
                            {ep.totalSuccesses} OK · {ep.totalFailures} lỗi
                          </div>
                          <div className="font-mono text-[11px] text-ink-4">
                            {ep.lastLatencyMs !== null ? `${ep.lastLatencyMs}ms` : '—'}
                          </div>
                        </td>
                        <td className="py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleProbeOne(ep)}
                              title={ep.capabilities.includes('image') ? 'Tạo một ảnh thử. Nhà cung cấp có thể tính phí.' : 'Kiểm tra kết nối trực tiếp'}
                              className="inline-flex h-8 items-center gap-1 rounded-sm bg-accent-soft px-2 text-[12px] font-semibold text-accent hover:bg-accent hover:text-white disabled:opacity-50"
                            >
                              <Zap className="size-3.5" /> {ep.capabilities.includes('image') ? 'Thử tạo ảnh' : 'Kiểm tra'}
                            </button>
                            {ep.healthStatus !== 'healthy' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleResetCircuit(ep)}
                                title="Khôi phục mạch ngay lập tức"
                                className="inline-flex h-8 items-center gap-1 rounded-sm bg-ok-soft px-2 text-[12px] font-semibold text-ok hover:bg-ok hover:text-white disabled:opacity-50"
                              >
                                <RotateCcw className="size-3.5" /> Khôi phục
                              </button>
                            ) : null}
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleToggleEnabled(ep)}
                              title={ep.enabled ? 'Tắt model này' : 'Bật model này'}
                              className="grid size-8 place-items-center rounded-sm border border-line text-ink-2 hover:bg-surface-3 hover:text-ink disabled:opacity-50"
                            >
                              <Power className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => openEditModal(ep)}
                              title="Chỉnh sửa API & thông số"
                              className="grid size-8 place-items-center rounded-sm border border-line text-ink-2 hover:bg-surface-3 hover:text-ink disabled:opacity-50"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDelete(ep)}
                              title="Xóa model"
                              className="grid size-8 place-items-center rounded-sm border border-line text-danger hover:bg-danger-soft disabled:opacity-50"
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      ))}

      {/* Failover & Auto-Recovery Timeline */}
      <section className="rounded-lg border border-line bg-surface p-5">
        <h3 className="text-[15px] font-semibold text-ink">
          Nhật ký Chuyển dự phòng (Failover) &amp; Tự phục hồi gần đây
        </h3>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-line text-[11px] uppercase tracking-wider text-ink-3">
                <th className="py-2 pr-3 font-semibold">Thời gian</th>
                <th className="py-2 pr-3 font-semibold">Sự kiện</th>
                <th className="py-2 pr-3 font-semibold">Model liên quan</th>
                <th className="py-2 pr-3 font-semibold">Chi tiết / Lý do</th>
                <th className="py-2 text-right font-semibold">Độ trễ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {!(data?.events.length ?? 0) ? (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-ink-3">
                    Chưa có sự cố failover hoặc kiểm tra sức khỏe nào được ghi nhận.
                  </td>
                </tr>
              ) : (
                data!.events.map((ev) => {
                  const badge = EVENT_BADGE[ev.eventType] ?? {
                    label: ev.eventType,
                    cls: 'bg-surface-3 text-ink-2',
                  };
                  return (
                    <tr key={ev.id} className="hover:bg-surface-2">
                      <td className="py-2.5 pr-3 text-ink-3 whitespace-nowrap">{fmtTime(ev.createdAt)}</td>
                      <td className="py-2.5 pr-3 whitespace-nowrap">
                        <span className={cn('rounded-sm px-2 py-0.5 text-[11px] font-semibold', badge.cls)}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3">
                        {ev.fromModel && ev.toModel ? (
                          <div className="flex flex-wrap items-center gap-1 font-medium text-ink">
                            <span className="text-danger">{ev.fromModel}</span>
                            <ArrowRight className="size-3 text-ink-4" />
                            <span className="text-ok">{ev.toModel}</span>
                          </div>
                        ) : (
                          <div className="font-medium text-ink">
                            {ev.endpointName}{' '}
                            <span className="font-mono text-[11px] text-ink-3">({ev.modelId})</span>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-ink-2">
                        <span className="block max-w-[380px] truncate" title={ev.reason ?? ''}>
                          {ev.reason ?? '—'}
                        </span>
                      </td>
                      <td className="py-2.5 text-right font-mono text-[11.5px] tabular-nums text-ink-3 whitespace-nowrap">
                        {ev.latencyMs !== null ? `${ev.latencyMs}ms` : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add / Edit Model Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="model-modal-title"
        >
          <form
            onSubmit={handleSaveModel}
            className="w-full max-w-2xl rounded-lg border border-line bg-surface p-5 shadow-lg space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="model-modal-title" className="text-[16px] font-semibold text-ink">
                  {form.id ? 'Chỉnh sửa Model AI & Thông số Fallback' : 'Thêm Model AI vào Pipeline Fallback'}
                </h2>
                <p className="mt-0.5 text-[12.5px] text-ink-3">
                  Hỗ trợ mọi API chuẩn OpenAI Chat Completions (DeepSeek, OpenAI, Gemini, OpenRouter, Groq, Ollama...).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Đóng"
                className="rounded-sm p-1 text-ink-3 hover:bg-surface-3 hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Quick Presets */}
            <div>
              <span className="block text-[12px] font-medium text-ink-3">Chọn nhanh nhà cung cấp</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(data?.presets ?? []).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyPreset(p)}
                    className={cn(
                      'h-7 rounded-sm border px-2.5 text-[12px] font-medium transition-colors',
                      form.provider === p.id
                        ? 'border-accent bg-accent-soft text-accent'
                        : 'border-line bg-surface-2 text-ink-2 hover:bg-surface-3',
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-ink">Tên hiển thị</span>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  required
                  placeholder="VD: Gemini 2.5 Flash (Dự phòng 1)"
                  className="h-9 w-full rounded-md border border-line bg-surface px-3 text-[13.5px] text-ink outline-none focus:border-accent"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-ink">Model ID</span>
                <input
                  type="text"
                  value={form.modelId}
                  onChange={(e) => setForm({ ...form, modelId: e.target.value })}
                  required
                  placeholder="VD: deepseek-flash, gpt-4o-mini, gemini-2.5-flash"
                  className="h-9 w-full rounded-md border border-line bg-surface px-3 font-mono text-[13px] text-ink outline-none focus:border-accent"
                />
              </label>
              <label className="block space-y-1 sm:col-span-2">
                <span className="text-[12.5px] font-medium text-ink">API Base URL</span>
                <input
                  type="url"
                  value={form.baseUrl}
                  onChange={(e) => setForm({ ...form, baseUrl: e.target.value })}
                  required
                  placeholder="https://api.deepseek.com/v1"
                  className="h-9 w-full rounded-md border border-line bg-surface px-3 font-mono text-[13px] text-ink outline-none focus:border-accent"
                />
              </label>

              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="text-[12.5px] font-medium text-ink">API Key</span>
                  {data?.summary.hasEnvKey ? (
                    <label className="inline-flex cursor-pointer items-center gap-1.5 text-[12px] text-ink-2">
                      <input
                        type="checkbox"
                        checked={form.useEnvKey}
                        onChange={(e) => setForm({ ...form, useEnvKey: e.target.checked })}
                      />
                      Dùng AI_API_KEY từ .env.local
                    </label>
                  ) : null}
                </div>
                {!form.useEnvKey ? (
                  <div className="relative">
                    <input
                      type={showKey ? 'text' : 'password'}
                      value={form.apiKey}
                      onChange={(e) => setForm({ ...form, apiKey: e.target.value })}
                      required={!form.id}
                      placeholder={
                        form.id
                          ? 'Để trống nếu giữ nguyên API key đang mã hóa trong DB'
                          : 'sk-...'
                      }
                      className="h-9 w-full rounded-md border border-line bg-surface pr-9 pl-3 font-mono text-[13px] text-ink outline-none focus:border-accent"
                    />
                    <button
                      type="button"
                      onClick={() => setShowKey((v) => !v)}
                      aria-label={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
                      className="absolute top-1/2 right-2 -translate-y-1/2 p-1 text-ink-4 hover:text-ink"
                    >
                      {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                    </button>
                  </div>
                ) : (
                  <div className="rounded-md border border-line bg-surface-2 px-3 py-2 text-[12.5px] text-ink-3">
                    Sẽ lấy tự động từ biến môi trường <code className="font-mono text-ink">AI_API_KEY</code> trên máy chủ.
                  </div>
                )}
              </div>
            </div>

            {/* Capabilities */}
            <div className="space-y-2.5">
              <span className="block text-[12.5px] font-medium text-ink">Vai trò của Model</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      capabilities: ['chat', 'fast', 'deep'],
                    }))
                  }
                  className={cn(
                    'rounded-md border px-3 py-2 text-left text-[12.5px]',
                    !(form.capabilities.length > 0 && form.capabilities.every((c) => c === 'image'))
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-surface-2 text-ink-2',
                  )}
                >
                  <div className="font-semibold">Model Soạn đề / Chat / OCR</div>
                  <div className="text-[11px] opacity-80">Chọn Đọc ảnh (OCR) nếu model hỗ trợ ảnh đầu vào</div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      capabilities: ['image'],
                    }))
                  }
                  className={cn(
                    'rounded-md border px-3 py-2 text-left text-[12.5px]',
                    form.capabilities.length > 0 && form.capabilities.every((c) => c === 'image')
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-surface-2 text-ink-2',
                  )}
                >
                  <div className="font-semibold">Model Tạo ảnh AI (Riêng biệt)</div>
                  <div className="text-[11px] opacity-80">Chỉ tạo ảnh minh họa, không làm fallback chat</div>
                </button>
              </div>
              {!(form.capabilities.length > 0 && form.capabilities.every((c) => c === 'image')) ? (
                <div className="flex flex-wrap gap-2 pt-1">
                  {CAP_OPTIONS.filter((c) => c.id !== 'image').map((cap) => {
                    const checked = form.capabilities.includes(cap.id);
                    return (
                      <button
                        key={cap.id}
                        type="button"
                        onClick={() => toggleCapability(cap.id)}
                        className={cn(
                          'h-8 rounded-md border px-2.5 text-[12.5px] font-medium',
                          checked
                            ? 'border-accent bg-accent-soft text-accent'
                            : 'border-line bg-surface-2 text-ink-3',
                        )}
                      >
                        {cap.label}
                      </button>
                    );
                  })}
                </div>
              ) : null}
            </div>

            {/* Circuit Breaker Settings */}
            <div className="grid gap-3 rounded-md border border-line bg-surface-2 p-3 sm:grid-cols-4">
              <label className="block space-y-1">
                <span className="text-[11.5px] font-medium text-ink-2">Ngắt sau (số lỗi)</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={form.failureThreshold}
                  onChange={(e) => setForm({ ...form, failureThreshold: e.target.value })}
                  className="h-8 w-full rounded-sm border border-line bg-surface px-2 text-[13px] tabular-nums text-ink"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11.5px] font-medium text-ink-2">Chờ phục hồi (giây)</span>
                <input
                  type="number"
                  min={10}
                  max={3600}
                  value={form.cooldownSeconds}
                  onChange={(e) => setForm({ ...form, cooldownSeconds: e.target.value })}
                  className="h-8 w-full rounded-sm border border-line bg-surface px-2 text-[13px] tabular-nums text-ink"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11.5px] font-medium text-ink-2">Retry nhanh (0–3)</span>
                <input
                  type="number"
                  min={0}
                  max={3}
                  value={form.maxRetries}
                  onChange={(e) => setForm({ ...form, maxRetries: e.target.value })}
                  className="h-8 w-full rounded-sm border border-line bg-surface px-2 text-[13px] tabular-nums text-ink"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11.5px] font-medium text-ink-2">Timeout (giây)</span>
                <input
                  type="number"
                  min={5}
                  max={300}
                  value={form.timeoutSec}
                  onChange={(e) => setForm({ ...form, timeoutSec: e.target.value })}
                  className="h-8 w-full rounded-sm border border-line bg-surface px-2 text-[13px] tabular-nums text-ink"
                />
              </label>
            </div>

            {/* Pricing Rates */}
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block space-y-1">
                <span className="text-[11.5px] font-medium text-ink-2">Giá Input ($ / 1M tok)</span>
                <input
                  type="number"
                  step="0.001"
                  min={0}
                  value={form.inputCostPer1M}
                  onChange={(e) => setForm({ ...form, inputCostPer1M: e.target.value })}
                  className="h-8 w-full rounded-sm border border-line bg-surface px-2 text-[13px] tabular-nums text-ink"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11.5px] font-medium text-ink-2">Giá Cache ($ / 1M tok)</span>
                <input
                  type="number"
                  step="0.001"
                  min={0}
                  value={form.cachedCostPer1M}
                  onChange={(e) => setForm({ ...form, cachedCostPer1M: e.target.value })}
                  className="h-8 w-full rounded-sm border border-line bg-surface px-2 text-[13px] tabular-nums text-ink"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[11.5px] font-medium text-ink-2">Giá Output ($ / 1M tok)</span>
                <input
                  type="number"
                  step="0.001"
                  min={0}
                  value={form.outputCostPer1M}
                  onChange={(e) => setForm({ ...form, outputCostPer1M: e.target.value })}
                  className="h-8 w-full rounded-sm border border-line bg-surface px-2 text-[13px] tabular-nums text-ink"
                />
              </label>
            </div>

            {draftTestResult ? (
              <div
                className={cn(
                  'flex items-center gap-2 rounded-md px-3 py-2 text-[12.5px]',
                  draftTestResult.ok ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger',
                )}
              >
                {draftTestResult.ok ? (
                  <CheckCircle2 className="size-4 shrink-0" />
                ) : (
                  <AlertTriangle className="size-4 shrink-0" />
                )}
                <span>{draftTestResult.message}</span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <button
                type="button"
                onClick={() => void handleDraftTest()}
                disabled={draftTesting}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-surface-2 px-3 text-[13px] font-medium text-ink hover:bg-surface-3 disabled:opacity-50"
              >
                <Zap className="size-3.5 text-accent" />
                {draftTesting ? 'Đang kiểm tra...' : form.capabilities.includes('image') ? 'Thử tạo ảnh (có thể tính phí)' : 'Kiểm tra kết nối'}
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
                  {saving ? 'Đang lưu...' : form.id ? 'Lưu thay đổi' : 'Thêm vào Pipeline'}
                </button>
              </div>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
