'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BellRing,
  Check,
  Coins,
  Cpu,
  DollarSign,
  FileText,
  GitBranch,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import { SiteHeader } from '@/components/site-header';
import { AiPipelinePanel } from '@/components/admin/ai-pipeline-panel';
import { AdminAlertsPanel } from '@/components/admin/admin-alerts-panel';
import { basePath } from '@/lib/api-url';
import { useAuth } from '@/lib/auth-context';
import { cn } from '@/lib/utils';

type AdminTab = 'overview' | 'pipeline' | 'users' | 'events' | 'audit';
type ChartMetric = 'calls' | 'credits' | 'tokens' | 'costUsd' | 'newUsers';

type AdminOverview = {
  days: number;
  kpi: {
    totalUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    adminUsers: number;
    newUsers7d: number;
    proUsers: number;
    schoolUsers: number;
    creditsRemaining: number;
    creditsUsedTotal: number;
    documents: number;
    bankQuestions: number;
    gradingSessions: number;
    examReleases: number;
    aiCalls: number;
    aiSuccess: number;
    aiErrors: number;
    aiBlocked: number;
    successRate: number;
    promptTokens: number;
    completionTokens: number;
    cachedTokens: number;
    thinkingTokens: number;
    totalTokens: number;
    creditsChargedWindow: number;
    totalCostUsd: number;
    avgLatencyMs: number;
  };
  series: Array<{
    day: string;
    label: string;
    calls: number;
    errors: number;
    tokens: number;
    credits: number;
    costUsd: number;
    newUsers: number;
  }>;
  byFeature: Array<{
    feature: string;
    label: string;
    calls: number;
    errors: number;
    totalTokens: number;
    credits: number;
    costUsd: number;
    avgLatencyMs: number;
  }>;
  byModel: Array<{
    model: string;
    calls: number;
    totalTokens: number;
    cachedTokens: number;
    costUsd: number;
  }>;
  topUsers: Array<{
    id: string;
    name: string;
    email: string;
    plan: string;
    credits: number;
    calls: number;
    tokens: number;
    creditsSpent: number;
    costUsd: number;
  }>;
  pricing: Array<{
    key: string;
    label: string;
    description: string;
    minCredits: number;
    maxCredits: number;
    freeOnSuccess?: boolean;
  }>;
  plans: Record<string, { label: string; monthlyQuota: number; priceVnd: number }>;
};

type AdminUserRow = {
  id: string;
  email: string;
  name: string;
  avatarColor: string;
  role: 'teacher' | 'admin';
  plan: 'free' | 'pro' | 'school';
  status: 'active' | 'suspended';
  credits: number;
  creditsUsedTotal: number;
  monthlyCreditQuota: number;
  school: string;
  subjectFocus: string;
  phone: string;
  createdAt: string;
  lastLoginAt: string | null;
  docCount: number;
  bankCount: number;
  aiCalls: number;
  tokensUsed: number;
  costUsd: number;
};

type AdminEventRow = {
  id: string;
  userId: string | null;
  userName: string;
  userEmail: string;
  feature: string;
  featureLabel: string;
  endpoint: string;
  model: string;
  reasoning: string;
  promptTokens: number;
  completionTokens: number;
  cachedTokens: number;
  thinkingTokens: number;
  totalTokens: number;
  costUsd: number;
  creditsCharged: number;
  latencyMs: number;
  status: string;
  errorCode: string | null;
  createdAt: string;
};

type AdminAuditRow = {
  id: string;
  action: string;
  targetType: string;
  targetId: string | null;
  detail: Record<string, unknown>;
  ip: string | null;
  createdAt: string;
  actorName: string;
  actorEmail: string;
  targetName: string;
  targetEmail: string;
};

const USD_TO_VND = 25500;

function fmtCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString('vi-VN');
}

function fmtUsd(usd: number): string {
  if (usd === 0) return '$0.0000';
  if (usd < 0.01) return `$${usd.toFixed(5)}`;
  return `$${usd.toFixed(4)}`;
}

function fmtDateTime(iso: string | null | undefined): string {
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

const AUDIT_LABELS: Record<string, string> = {
  'auth.login': 'Đăng nhập',
  'auth.register': 'Đăng ký mới',
  'profile.update': 'Sửa hồ sơ',
  'password.change': 'Đổi mật khẩu',
  'auth.revoke_other_sessions': 'Thu hồi phiên',
  'admin.credit_adjust': 'Admin chỉnh Credit',
  'admin.user_update': 'Admin sửa tài khoản',
  'admin.model_create': 'Admin thêm Model AI',
  'admin.model_update': 'Admin sửa Model AI',
  'admin.model_delete': 'Admin xóa Model AI',
  'admin.model_reorder': 'Admin đổi thứ tự Fallback',
  'admin.model_reset_circuit': 'Admin khôi phục mạch AI',
  'admin.alert_channel_create': 'Admin thêm kênh cảnh báo',
  'admin.alert_channel_update': 'Admin sửa kênh cảnh báo',
  'admin.alert_channel_delete': 'Admin xóa kênh cảnh báo',
};

type LiveAlertSummary = {
  badgeCount: number;
  openCount: number;
  criticalCount: number;
  allDown: boolean;
  activeServingName: string | null;
  unhealthyEndpoints: Array<{
    id: string;
    name: string;
    modelId: string;
    healthStatus: 'degraded' | 'open';
    cooldownRemainingSec: number;
    isHalfOpenReady: boolean;
    lastError: string | null;
  }>;
  incidents: Array<{
    id: string;
    severity: 'critical' | 'warning' | 'info';
    kind: string;
    title: string;
    message: string;
    status: 'open' | 'acknowledged' | 'resolved';
  }>;
};

function playAlertBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, ctx.currentTime);
    osc.frequency.setValueAtTime(660, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.34);
  } catch {
    /* ignore autoplay blocks */
  }
}

export function AdminDashboard() {
  const { user, ready, openDialog, refreshUser } = useAuth();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [days, setDays] = useState<7 | 14 | 30 | 90>(14);
  const [chartMetric, setChartMetric] = useState<ChartMetric>('calls');

  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [events, setEvents] = useState<AdminEventRow[]>([]);
  const [eventsTotal, setEventsTotal] = useState(0);
  const [auditLogs, setAuditLogs] = useState<AdminAuditRow[]>([]);

  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [alertSummary, setAlertSummary] = useState<LiveAlertSummary | null>(null);
  const [alertRefreshKey, setAlertRefreshKey] = useState(0);
  const [quickProbing, setQuickProbing] = useState(false);
  const [desktopAlertsOn, setDesktopAlertsOn] = useState(false);
  const notifiedIncidentIds = useRef<Set<string>>(new Set());
  const firstAlertPollDone = useRef(false);

  // User filters
  const [userQ, setUserQ] = useState('');
  const [userRole, setUserRole] = useState('');
  const [userPlan, setUserPlan] = useState('');
  const [userStatus, setUserStatus] = useState('');
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  // Event filters
  const [eventQ, setEventQ] = useState('');
  const [eventFeature, setEventFeature] = useState('');
  const [eventStatus, setEventStatus] = useState('');
  const [eventOffset, setEventOffset] = useState(0);
  const EVENT_LIMIT = 50;

  // Audit filters
  const [auditQ, setAuditQ] = useState('');
  const [auditAction, setAuditAction] = useState('');

  // Credit modal state
  const [creditTarget, setCreditTarget] = useState<AdminUserRow | null>(null);
  const [creditDelta, setCreditDelta] = useState('500');
  const [creditKind, setCreditKind] = useState<'admin_topup' | 'plan_grant' | 'refund' | 'admin_deduct'>('admin_topup');
  const [creditNote, setCreditNote] = useState('');
  const [creditSubmitting, setCreditSubmitting] = useState(false);

  const isAdmin = Boolean(user && user.role === 'admin');

  // Deep-link support (?tab=pipeline|users|events|audit|overview) + desktop alert preference
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const t = sp.get('tab');
      if (t === 'overview' || t === 'pipeline' || t === 'users' || t === 'events' || t === 'audit') {
        setTab(t);
      }
      const saved = window.localStorage.getItem('sdt.admin.desktopAlerts');
      if (saved === '1' && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        setDesktopAlertsOn(true);
      }
    } catch {
      /* ignore */
    }
  }, []);

  const loadAlertSummary = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await fetch(basePath('/api/admin/alerts?compact=1'), { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as LiveAlertSummary;
      setAlertSummary(data);

      const openList = (data.incidents ?? []).filter((i) => i.status === 'open');
      if (!firstAlertPollDone.current) {
        for (const inc of openList) notifiedIncidentIds.current.add(inc.id);
        firstAlertPollDone.current = true;
      } else if (desktopAlertsOn) {
        for (const inc of openList) {
          if (notifiedIncidentIds.current.has(inc.id)) continue;
          notifiedIncidentIds.current.add(inc.id);
          playAlertBeep();
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            try {
              const n = new Notification(inc.title, { body: inc.message, tag: inc.id });
              n.onclick = () => {
                window.focus();
                setTab('pipeline');
                n.close();
              };
            } catch {
              /* ignore */
            }
          }
        }
      }
    } catch {
      /* ignore transient poll error */
    }
  }, [isAdmin, desktopAlertsOn]);

  useEffect(() => {
    if (!ready || !isAdmin) return;
    void loadAlertSummary();
    const timer = setInterval(() => {
      if (!document.hidden) void loadAlertSummary();
    }, 15_000);
    return () => clearInterval(timer);
  }, [ready, isAdmin, loadAlertSummary]);

  async function toggleDesktopAlerts() {
    if (desktopAlertsOn) {
      setDesktopAlertsOn(false);
      try {
        window.localStorage.setItem('sdt.admin.desktopAlerts', '0');
      } catch {
        /* ignore */
      }
      setBanner({ kind: 'ok', text: 'Đã tắt thông báo máy tính.' });
      return;
    }
    if (typeof Notification === 'undefined') {
      setBanner({ kind: 'err', text: 'Trình duyệt hiện tại không hỗ trợ Desktop Notification.' });
      return;
    }
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    if (perm !== 'granted') {
      setBanner({ kind: 'err', text: 'Bạn đã từ chối quyền thông báo trình duyệt. Hãy bật lại trong cài đặt trang web.' });
      return;
    }
    setDesktopAlertsOn(true);
    try {
      window.localStorage.setItem('sdt.admin.desktopAlerts', '1');
    } catch {
      /* ignore */
    }
    playAlertBeep();
    setBanner({
      kind: 'ok',
      text: 'Đã bật cảnh báo máy tính + âm báo: sẽ thông báo ngay khi có model AI gặp sự cố.',
    });
  }

  async function handleQuickProbeFromBanner() {
    setQuickProbing(true);
    try {
      const res = await fetch(basePath('/api/admin/models/test'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ probeAll: true }),
      });
      const data = (await res.json()) as {
        results?: Array<{ name: string; ok: boolean }>;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Kiểm tra thất bại.');
      const list = data.results ?? [];
      const okCount = list.filter((r) => r.ok).length;
      setBanner({
        kind: okCount === list.length ? 'ok' : 'err',
        text: `Đã kiểm tra ${list.length} model: ${okCount} hoạt động tốt, ${list.length - okCount} lỗi.`,
      });
      await loadAlertSummary();
      setAlertRefreshKey((k) => k + 1);
    } catch (err) {
      setBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Kiểm tra lỗi.' });
    } finally {
      setQuickProbing(false);
    }
  }

  async function handleAckAllFromBanner() {
    await fetch(basePath('/api/admin/alerts'), {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ action: 'acknowledge_all' }),
    });
    await loadAlertSummary();
    setAlertRefreshKey((k) => k + 1);
  }

  const loadOverview = useCallback(async () => {
    const res = await fetch(basePath(`/api/admin/overview?days=${days}`), { cache: 'no-store' });
    const payload = (await res.json()) as AdminOverview & { error?: string };
    if (!res.ok) throw new Error(payload.error || 'Không tải được tổng quan quản trị.');
    setOverview(payload);
  }, [days]);

  const loadUsers = useCallback(async () => {
    const params = new URLSearchParams();
    if (userQ.trim()) params.set('q', userQ.trim());
    if (userRole) params.set('role', userRole);
    if (userPlan) params.set('plan', userPlan);
    if (userStatus) params.set('status', userStatus);
    const res = await fetch(basePath(`/api/admin/users?${params.toString()}`), { cache: 'no-store' });
    const payload = (await res.json()) as { users?: AdminUserRow[]; error?: string };
    if (!res.ok) throw new Error(payload.error || 'Không tải được danh sách người dùng.');
    setUsers(payload.users ?? []);
  }, [userQ, userRole, userPlan, userStatus]);

  const loadEvents = useCallback(async () => {
    const params = new URLSearchParams({
      limit: String(EVENT_LIMIT),
      offset: String(eventOffset),
    });
    if (eventQ.trim()) params.set('q', eventQ.trim());
    if (eventFeature) params.set('feature', eventFeature);
    if (eventStatus) params.set('status', eventStatus);
    const res = await fetch(basePath(`/api/admin/events?${params.toString()}`), { cache: 'no-store' });
    const payload = (await res.json()) as { events?: AdminEventRow[]; total?: number; error?: string };
    if (!res.ok) throw new Error(payload.error || 'Không tải được nhật ký AI.');
    setEvents(payload.events ?? []);
    setEventsTotal(payload.total ?? 0);
  }, [eventQ, eventFeature, eventStatus, eventOffset]);

  const loadAudit = useCallback(async () => {
    const params = new URLSearchParams({ limit: '100' });
    if (auditQ.trim()) params.set('q', auditQ.trim());
    if (auditAction) params.set('action', auditAction);
    const res = await fetch(basePath(`/api/admin/audit?${params.toString()}`), { cache: 'no-store' });
    const payload = (await res.json()) as { logs?: AdminAuditRow[]; error?: string };
    if (!res.ok) throw new Error(payload.error || 'Không tải được nhật ký bảo mật.');
    setAuditLogs(payload.logs ?? []);
  }, [auditQ, auditAction]);

  const refreshActive = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    try {
      if (tab === 'overview') await loadOverview();
      else if (tab === 'pipeline') return;
      else if (tab === 'users') await loadUsers();
      else if (tab === 'events') await loadEvents();
      else await loadAudit();
    } catch (err) {
      setBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Lỗi tải dữ liệu.' });
    } finally {
      setLoading(false);
    }
  }, [isAdmin, tab, loadOverview, loadUsers, loadEvents, loadAudit]);

  useEffect(() => {
    if (ready && isAdmin) {
      void refreshActive();
    }
  }, [ready, isAdmin, refreshActive]);

  async function patchUser(
    target: AdminUserRow,
    patch: Partial<Pick<AdminUserRow, 'role' | 'plan' | 'status' | 'monthlyCreditQuota'>>,
  ) {
    setUpdatingUserId(target.id);
    setBanner(null);
    try {
      const res = await fetch(basePath(`/api/admin/users/${target.id}`), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(patch),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Không cập nhật được người dùng.');
      setBanner({ kind: 'ok', text: `Đã cập nhật tài khoản ${target.email}.` });
      await Promise.all([loadUsers(), loadOverview()]);
      if (target.id === user?.id) await refreshUser();
    } catch (err) {
      setBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Cập nhật thất bại.' });
    } finally {
      setUpdatingUserId(null);
    }
  }

  async function submitCreditAdjust(e: React.FormEvent) {
    e.preventDefault();
    if (!creditTarget) return;
    const deltaNum = Number(creditDelta);
    if (!Number.isFinite(deltaNum) || deltaNum === 0) {
      setBanner({ kind: 'err', text: 'Nhập số credit hợp lệ (khác 0).' });
      return;
    }
    setCreditSubmitting(true);
    setBanner(null);
    try {
      const res = await fetch(basePath(`/api/admin/users/${creditTarget.id}/credits`), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          delta: Math.round(deltaNum),
          kind: creditKind,
          note: creditNote.trim(),
        }),
      });
      const payload = (await res.json()) as { credits?: number; error?: string };
      if (!res.ok) throw new Error(payload.error || 'Điều chỉnh credit thất bại.');
      setBanner({
        kind: 'ok',
        text: `Đã điều chỉnh ${deltaNum > 0 ? `+${deltaNum}` : deltaNum} cr cho ${creditTarget.email}. Số dư mới: ${(payload.credits ?? 0).toLocaleString('vi-VN')} cr.`,
      });
      const adjustedSelf = creditTarget.id === user?.id;
      setCreditTarget(null);
      setCreditNote('');
      await Promise.all([loadUsers(), loadOverview()]);
      if (adjustedSelf) await refreshUser();
    } catch (err) {
      setBanner({ kind: 'err', text: err instanceof Error ? err.message : 'Có lỗi xảy ra.' });
    } finally {
      setCreditSubmitting(false);
    }
  }

  const chartStats = useMemo(() => {
    const items = overview?.series ?? [];
    const values = items.map((d) => {
      if (chartMetric === 'calls') return d.calls;
      if (chartMetric === 'credits') return d.credits;
      if (chartMetric === 'tokens') return d.tokens;
      if (chartMetric === 'costUsd') return d.costUsd;
      return d.newUsers;
    });
    const max = Math.max(0.00001, ...values);
    const total = values.reduce((a, b) => a + b, 0);
    return { items, values, max, total };
  }, [overview?.series, chartMetric]);

  const cacheHitPct = useMemo(() => {
    if (!overview || overview.kpi.promptTokens <= 0) return 0;
    return Number(((overview.kpi.cachedTokens / overview.kpi.promptTokens) * 100).toFixed(1));
  }, [overview]);

  return (
    <div className="min-h-screen bg-surface-2 text-ink">
      <SiteHeader />

      <main className="mx-auto max-w-7xl px-(--gutter) py-7">
        {!ready ? (
          <div className="rounded-lg border border-line bg-surface p-10 text-center text-[14px] text-ink-3">
            Đang kiểm tra quyền truy cập...
          </div>
        ) : !user ? (
          <div className="mx-auto max-w-md rounded-lg border border-line bg-surface p-8 text-center">
            <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-accent-soft text-accent">
              <ShieldCheck className="size-6" />
            </div>
            <h1 className="text-[20px] font-semibold text-ink">Đăng nhập tài khoản Quản trị</h1>
            <p className="mt-2 text-[14px] text-ink-2">
              Khu vực theo dõi telemetry AI, người dùng, sổ cái credit và nhật ký bảo mật hệ thống.
            </p>
            <button
              type="button"
              onClick={() => openDialog('Đăng nhập tài khoản quản trị')}
              className="mt-5 inline-flex h-10 items-center justify-center rounded-md bg-accent px-5 text-[14px] font-semibold text-white hover:bg-accent-hover"
            >
              Đăng nhập
            </button>
          </div>
        ) : !isAdmin ? (
          <div className="mx-auto max-w-lg rounded-lg border border-line bg-surface p-8 text-center">
            <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-danger-soft text-danger">
              <ShieldAlert className="size-6" />
            </div>
            <h1 className="text-[20px] font-semibold text-ink">Không có quyền truy cập (403)</h1>
            <p className="mt-2 text-[14px] text-ink-2">
              Tài khoản <strong>{user.email}</strong> hiện đang ở vai trò <strong>Giáo viên</strong>. Chỉ quản trị viên mới có thể xem bảng điều khiển tracking toàn hệ thống.
            </p>
            <div className="mt-5 flex justify-center gap-2">
              <Link
                href="/account"
                className="inline-flex h-9 items-center rounded-md bg-accent px-4 text-[13.5px] font-semibold text-white hover:bg-accent-hover"
              >
                Về trang Tài khoản
              </Link>
              <Link
                href="/hub"
                className="inline-flex h-9 items-center rounded-md border border-line bg-surface px-4 text-[13.5px] font-medium text-ink-2 hover:bg-surface-3"
              >
                Sảnh tính năng
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Top Admin Control Header */}
            <div className="flex flex-col gap-4 rounded-lg border border-line bg-surface p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-sm bg-accent-soft px-2 py-0.5 text-[11.5px] font-semibold text-accent">
                    <ShieldCheck className="size-3.5" /> Admin Console
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-sm bg-ok-soft px-2 py-0.5 text-[11.5px] font-medium text-ok">
                    Tracking trực tiếp
                  </span>
                </div>
                <h1 className="mt-1.5 text-[22px] font-semibold tracking-tight text-ink">
                  Quản trị Người dùng, Credit &amp; Tracking AI
                </h1>
                <p className="mt-0.5 text-[13px] text-ink-3">
                  Giám sát lưu lượng token thực tế, chi phí API, biến động credit và bảo mật toàn hệ thống.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {tab === 'overview' ? (
                  <div className="inline-flex rounded-md border border-line bg-surface-2 p-0.5">
                    {([7, 14, 30, 90] as const).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDays(d)}
                        className={cn(
                          'h-8 rounded-sm px-2.5 text-[12.5px] font-medium transition-colors',
                          days === d ? 'bg-accent text-white' : 'text-ink-2 hover:text-ink',
                        )}
                      >
                        {d} ngày
                      </button>
                    ))}
                  </div>
                ) : null}
                <button
                  type="button"
                  onClick={() => void toggleDesktopAlerts()}
                  title="Bật thông báo đẩy trên máy tính & âm báo khi có model AI lỗi"
                  className={cn(
                    'inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-[13px] font-medium transition-colors',
                    desktopAlertsOn
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-surface text-ink-2 hover:bg-surface-3 hover:text-ink',
                  )}
                >
                  {desktopAlertsOn ? <BellRing className="size-3.5" /> : <Bell className="size-3.5" />}
                  {desktopAlertsOn ? 'Đang bật cảnh báo' : 'Bật cảnh báo máy tính'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void refreshActive();
                    void loadAlertSummary();
                    setAlertRefreshKey((k) => k + 1);
                  }}
                  disabled={loading}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[13px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink disabled:opacity-60"
                >
                  <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
                  Làm mới
                </button>
              </div>
            </div>

            {/* Persistent Urgent AI Incident Alert Banner (visible across ALL admin tabs) */}
            {alertSummary && (alertSummary.unhealthyEndpoints.length > 0 || alertSummary.openCount > 0) ? (
              <div
                role="alert"
                className={cn(
                  'rounded-lg border p-4 space-y-2.5',
                  alertSummary.allDown || alertSummary.criticalCount > 0
                    ? 'border-danger bg-danger-soft text-danger'
                    : 'border-warn-line bg-warn-soft text-warn',
                )}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 size-5 shrink-0" />
                    <div className="space-y-1">
                      <p className="text-[14px] font-semibold">
                        {alertSummary.allDown
                          ? 'KHẨN CẤP: Toàn bộ model AI trong pipeline đều đang gặp sự cố!'
                          : `Cảnh báo AI: Có ${alertSummary.unhealthyEndpoints.length || alertSummary.openCount} model đang lỗi / ngắt mạch cần kiểm tra`}
                      </p>
                      <div className="space-y-0.5 text-[12.5px]">
                        {alertSummary.unhealthyEndpoints.map((ep) => (
                          <p key={ep.id}>
                            • <strong>{ep.name}</strong> ({ep.modelId}):{' '}
                            {ep.healthStatus === 'open'
                              ? ep.isHalfOpenReady
                                ? 'đang chờ thăm dò phục hồi'
                                : `ngắt mạch còn ${ep.cooldownRemainingSec}s`
                              : 'đang suy giảm'}
                            {ep.lastError ? ` — ${ep.lastError.slice(0, 120)}` : ''}
                          </p>
                        ))}
                        {!alertSummary.allDown && alertSummary.activeServingName ? (
                          <p className="font-medium text-ink">
                            Hệ thống đã tự chuyển dự phòng — Web vẫn đang hoạt động qua:{' '}
                            <strong className="font-mono">{alertSummary.activeServingName}</strong>
                          </p>
                        ) : null}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={quickProbing}
                      onClick={() => void handleQuickProbeFromBanner()}
                      className="inline-flex h-8 items-center gap-1 rounded-md bg-surface px-3 text-[12.5px] font-semibold text-ink border border-line hover:bg-surface-3 disabled:opacity-50"
                    >
                      <RefreshCw className={cn('size-3.5', quickProbing && 'animate-spin')} />
                      {quickProbing ? 'Đang kiểm tra...' : 'Kiểm tra lại ngay'}
                    </button>
                    {tab !== 'pipeline' ? (
                      <button
                        type="button"
                        onClick={() => setTab('pipeline')}
                        className="inline-flex h-8 items-center gap-1 rounded-md bg-accent px-3 text-[12.5px] font-semibold text-white hover:bg-accent-hover"
                      >
                        <GitBranch className="size-3.5" /> Mở Model &amp; Fallback
                      </button>
                    ) : null}
                    {alertSummary.openCount > 0 ? (
                      <button
                        type="button"
                        onClick={() => void handleAckAllFromBanner()}
                        className="inline-flex h-8 items-center gap-1 rounded-md border border-line bg-surface px-2.5 text-[12px] font-medium text-ink-2 hover:bg-surface-3"
                      >
                        <Check className="size-3.5" /> Đã xem
                      </button>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : null}

            {banner ? (
              <div
                className={cn(
                  'flex items-center justify-between rounded-md border border-line px-4 py-2.5 text-[13.5px]',
                  banner.kind === 'ok' ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger',
                )}
              >
                <span>{banner.text}</span>
                <button type="button" onClick={() => setBanner(null)} aria-label="Đóng thông báo">
                  <X className="size-4" />
                </button>
              </div>
            ) : null}

            {/* Tab Navigation */}
            <div className="flex flex-wrap gap-1.5 border-b border-line pb-2">
              {(
                [
                  { id: 'overview', label: 'Tổng quan & Tracking', icon: BarChart3 },
                  { id: 'pipeline', label: 'Model & Fallback', icon: GitBranch },
                  {
                    id: 'users',
                    label: `Người dùng & Credit${overview ? ` (${overview.kpi.totalUsers})` : ''}`,
                    icon: Users,
                  },
                  { id: 'events', label: 'Nhật ký AI & Token', icon: Cpu },
                  { id: 'audit', label: 'Audit & Bảo mật', icon: ShieldCheck },
                ] as const
              ).map((t) => {
                const Icon = t.icon;
                const active = tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setTab(t.id)}
                    className={cn(
                      'inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-[13.5px] font-medium transition-colors',
                      active
                        ? 'bg-accent text-white'
                        : 'bg-surface text-ink-2 hover:bg-surface-3 hover:text-ink',
                    )}
                  >
                    <Icon className="size-4" />
                    {t.label}
                    {t.id === 'pipeline' && (alertSummary?.badgeCount ?? 0) > 0 ? (
                      <span
                        className={cn(
                          'ml-0.5 rounded-full px-1.5 py-0.5 text-[10.5px] font-bold leading-none',
                          active ? 'bg-surface text-danger' : 'bg-danger text-white',
                        )}
                      >
                        {alertSummary?.badgeCount}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            {/* TAB 1: OVERVIEW & TRACKING */}
            {tab === 'overview' && overview ? (
              <div className="space-y-6">
                {/* 6 KPI Cards */}
                <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                  <div className="rounded-lg border border-line bg-surface p-4">
                    <div className="flex items-center justify-between text-[12px] text-ink-3">
                      <span>Người dùng</span>
                      <Users className="size-4 text-accent" />
                    </div>
                    <p className="mt-1.5 text-[24px] font-bold tabular-nums text-ink">
                      {overview.kpi.totalUsers.toLocaleString('vi-VN')}
                    </p>
                    <p className="mt-1.5 text-[11.5px] text-ink-3">
                      +{overview.kpi.newUsers7d} tuần này · {overview.kpi.proUsers + overview.kpi.schoolUsers} trả phí
                      {overview.kpi.suspendedUsers > 0 ? ` · ${overview.kpi.suspendedUsers} khóa` : ''}
                    </p>
                  </div>

                  <div className="rounded-lg border border-line bg-surface p-4">
                    <div className="flex items-center justify-between text-[12px] text-ink-3">
                      <span>Credit lưu hành</span>
                      <Coins className="size-4 text-accent" />
                    </div>
                    <p className="mt-1.5 text-[24px] font-bold tabular-nums text-ink">
                      {fmtCompact(overview.kpi.creditsRemaining)}
                    </p>
                    <p className="mt-1.5 text-[11.5px] text-ink-3">
                      Đã dùng {days}d: <strong className="text-ink">{overview.kpi.creditsChargedWindow.toLocaleString('vi-VN')}</strong> · Tổng: {fmtCompact(overview.kpi.creditsUsedTotal)}
                    </p>
                  </div>

                  <div className="rounded-lg border border-line bg-surface p-4">
                    <div className="flex items-center justify-between text-[12px] text-ink-3">
                      <span>Lượt gọi AI ({days}d)</span>
                      <Activity className="size-4 text-ok" />
                    </div>
                    <p className="mt-1.5 text-[24px] font-bold tabular-nums text-ink">
                      {overview.kpi.aiCalls.toLocaleString('vi-VN')}
                    </p>
                    <p className="mt-1.5 text-[11.5px] text-ink-3">
                      Thành công <strong className={overview.kpi.successRate >= 95 ? 'text-ok' : 'text-warn'}>{overview.kpi.successRate}%</strong>
                      {overview.kpi.aiErrors > 0 ? ` · ${overview.kpi.aiErrors} lỗi` : ''}
                      {overview.kpi.aiBlocked > 0 ? ` · ${overview.kpi.aiBlocked} hết cr` : ''}
                    </p>
                  </div>

                  <div className="rounded-lg border border-line bg-surface p-4">
                    <div className="flex items-center justify-between text-[12px] text-ink-3">
                      <span>Tổng Token ({days}d)</span>
                      <Cpu className="size-4 text-ink-2" />
                    </div>
                    <p className="mt-1.5 text-[24px] font-bold tabular-nums text-ink">
                      {fmtCompact(overview.kpi.totalTokens)}
                    </p>
                    <p className="mt-1.5 text-[11.5px] text-ink-3">
                      In {fmtCompact(overview.kpi.promptTokens)} · Out {fmtCompact(overview.kpi.completionTokens)} · Cache {cacheHitPct}%
                    </p>
                  </div>

                  <div className="rounded-lg border border-line bg-surface p-4">
                    <div className="flex items-center justify-between text-[12px] text-ink-3">
                      <span>Chi phí API ({days}d)</span>
                      <DollarSign className="size-4 text-warn" />
                    </div>
                    <p className="mt-1.5 text-[24px] font-bold tabular-nums text-ink">
                      {fmtUsd(overview.kpi.totalCostUsd)}
                    </p>
                    <p className="mt-1.5 text-[11.5px] text-ink-3">
                      ≈ {Math.round(overview.kpi.totalCostUsd * USD_TO_VND).toLocaleString('vi-VN')} đ · TB {(overview.kpi.avgLatencyMs / 1000).toFixed(2)}s/lượt
                    </p>
                  </div>

                  <div className="rounded-lg border border-line bg-surface p-4">
                    <div className="flex items-center justify-between text-[12px] text-ink-3">
                      <span>Học liệu hệ thống</span>
                      <FileText className="size-4 text-ink-2" />
                    </div>
                    <p className="mt-1.5 text-[24px] font-bold tabular-nums text-ink">
                      {overview.kpi.documents.toLocaleString('vi-VN')}
                      <span className="ml-1 text-[12px] font-normal text-ink-3">đề</span>
                    </p>
                    <p className="mt-1.5 text-[11.5px] text-ink-3">
                      {overview.kpi.bankQuestions} câu hỏi · {overview.kpi.gradingSessions} chấm · {overview.kpi.examReleases} mã đề
                    </p>
                  </div>
                </section>

                {/* Daily Trend Bar Chart */}
                <section className="rounded-lg border border-line bg-surface p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-[16px] font-semibold text-ink">Biểu đồ lưu lượng {days} ngày gần nhất</h2>
                      <p className="text-[12.5px] text-ink-3">
                        Tổng kỳ hiện tại:{' '}
                        <strong className="tabular-nums text-ink">
                          {chartMetric === 'costUsd'
                            ? fmtUsd(chartStats.total)
                            : chartMetric === 'tokens'
                              ? fmtCompact(chartStats.total)
                              : chartStats.total.toLocaleString('vi-VN')}
                        </strong>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          { id: 'calls', label: 'Lượt gọi AI' },
                          { id: 'credits', label: 'Credit' },
                          { id: 'tokens', label: 'Token' },
                          { id: 'costUsd', label: 'Chi phí USD' },
                          { id: 'newUsers', label: 'User mới' },
                        ] as const
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setChartMetric(m.id)}
                          className={cn(
                            'h-8 rounded-md px-2.5 text-[12px] font-medium transition-colors',
                            chartMetric === m.id
                              ? 'bg-accent-soft font-semibold text-accent'
                              : 'bg-surface-2 text-ink-3 hover:bg-surface-3 hover:text-ink',
                          )}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="mt-5 flex h-48 items-end gap-1.5 border-b border-line pb-2">
                    {chartStats.items.map((item, idx) => {
                      const val = chartStats.values[idx];
                      const pct = val > 0 ? Math.max(5, Math.round((val / chartStats.max) * 100)) : 2;
                      const formattedVal =
                        chartMetric === 'costUsd'
                          ? fmtUsd(val)
                          : chartMetric === 'tokens'
                            ? fmtCompact(val)
                            : val.toLocaleString('vi-VN');
                      return (
                        <div
                          key={item.day}
                          className="group relative flex h-full flex-1 flex-col items-center justify-end"
                          title={`${item.day}: ${formattedVal} (${item.calls} lượt, ${item.errors} lỗi, ${item.credits} cr)`}
                        >
                          <div className="pointer-events-none absolute -top-7 hidden whitespace-nowrap rounded-sm border border-line bg-surface px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-ink shadow-xs group-hover:block">
                            {formattedVal}
                          </div>
                          <div
                            className={cn(
                              'w-full max-w-[34px] rounded-t-sm transition-all',
                              val > 0 ? 'bg-accent group-hover:bg-accent-hover' : 'bg-surface-3',
                            )}
                            style={{ height: `${pct}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="mt-2 flex justify-between text-[11px] tabular-nums text-ink-3">
                    <span>{chartStats.items[0]?.label ?? ''}</span>
                    <span>{chartStats.items[Math.floor(chartStats.items.length / 2)]?.label ?? ''}</span>
                    <span>{chartStats.items[chartStats.items.length - 1]?.label ?? ''}</span>
                  </div>
                </section>

                {/* Feature Breakdown + Model Breakdown & Top Users */}
                <div className="grid gap-6 lg:grid-cols-12">
                  <section className="rounded-lg border border-line bg-surface p-5 lg:col-span-7">
                    <h2 className="text-[16px] font-semibold text-ink">Phân tích theo Tính năng AI ({days}d)</h2>
                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-left text-[13px]">
                        <thead>
                          <tr className="border-b border-line text-[11.5px] uppercase tracking-wider text-ink-3">
                            <th className="py-2 pr-3 font-semibold">Tính năng</th>
                            <th className="py-2 pr-3 text-right font-semibold">Lượt</th>
                            <th className="py-2 pr-3 text-right font-semibold">Lỗi</th>
                            <th className="py-2 pr-3 text-right font-semibold">Token</th>
                            <th className="py-2 pr-3 text-right font-semibold">TB</th>
                            <th className="py-2 pr-3 text-right font-semibold">Credit</th>
                            <th className="py-2 text-right font-semibold">Chi phí</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {!overview.byFeature.length ? (
                            <tr>
                              <td colSpan={7} className="py-6 text-center text-ink-3">
                                Chưa có sự kiện AI nào trong {days} ngày qua.
                              </td>
                            </tr>
                          ) : (
                            overview.byFeature.map((f) => (
                              <tr key={f.feature} className="hover:bg-surface-2">
                                <td className="py-2.5 pr-3 font-medium text-ink">{f.label}</td>
                                <td className="py-2.5 pr-3 text-right tabular-nums text-ink">{f.calls}</td>
                                <td className={cn('py-2.5 pr-3 text-right tabular-nums', f.errors > 0 ? 'font-semibold text-danger' : 'text-ink-3')}>
                                  {f.errors}
                                </td>
                                <td className="py-2.5 pr-3 text-right tabular-nums text-ink-2">
                                  {fmtCompact(f.totalTokens)}
                                </td>
                                <td className="py-2.5 pr-3 text-right tabular-nums text-ink-3">
                                  {(f.avgLatencyMs / 1000).toFixed(1)}s
                                </td>
                                <td className="py-2.5 pr-3 text-right font-semibold tabular-nums text-ink">
                                  {f.credits.toLocaleString('vi-VN')}
                                </td>
                                <td className="py-2.5 text-right font-mono text-[12px] tabular-nums text-ink-2">
                                  {fmtUsd(f.costUsd)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </section>

                  <div className="space-y-6 lg:col-span-5">
                    <section className="rounded-lg border border-line bg-surface p-5">
                      <h2 className="text-[16px] font-semibold text-ink">Theo Model AI ({days}d)</h2>
                      <div className="mt-3 space-y-2.5">
                        {!overview.byModel.length ? (
                          <p className="text-[13px] text-ink-3">Chưa có dữ liệu model.</p>
                        ) : (
                          overview.byModel.map((m) => (
                            <div key={m.model} className="rounded-md border border-line bg-surface-2 p-3">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate font-mono text-[12.5px] font-semibold text-ink">
                                  {m.model}
                                </span>
                                <span className="font-mono text-[12px] font-semibold tabular-nums text-ink">
                                  {fmtUsd(m.costUsd)}
                                </span>
                              </div>
                              <p className="mt-1 text-[12px] text-ink-3">
                                {m.calls} lượt · {fmtCompact(m.totalTokens)} token · Cache {fmtCompact(m.cachedTokens)}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    </section>

                    <section className="rounded-lg border border-line bg-surface p-5">
                      <h2 className="text-[16px] font-semibold text-ink">Top người dùng ({days}d)</h2>
                      <div className="mt-3 divide-y divide-line">
                        {overview.topUsers.map((u) => (
                          <div key={u.id} className="flex items-center justify-between gap-2 py-2.5 text-[13px]">
                            <div className="min-w-0">
                              <p className="truncate font-medium text-ink">{u.name}</p>
                              <p className="truncate text-[11.5px] text-ink-3">
                                {u.email} · {u.calls} lượt · {fmtCompact(u.tokens)} tok
                              </p>
                            </div>
                            <div className="text-right whitespace-nowrap">
                              <p className="font-semibold tabular-nums text-ink">{u.creditsSpent} cr</p>
                              <p className="text-[11.5px] tabular-nums text-ink-3">
                                Còn {u.credits.toLocaleString('vi-VN')} cr
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </section>
                  </div>
                </div>
              </div>
            ) : null}

            {/* TAB: MODEL & FALLBACK PIPELINE */}
            {tab === 'pipeline' ? (
              <div className="space-y-6">
                <AiPipelinePanel key={alertRefreshKey} onBanner={setBanner} />
                <AdminAlertsPanel
                  onBanner={setBanner}
                  onAlertsChanged={() => void loadAlertSummary()}
                  refreshKey={alertRefreshKey}
                />
              </div>
            ) : null}

            {/* TAB 2: USERS & CREDITS MANAGEMENT */}
            {tab === 'users' ? (
              <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-4" />
                    <input
                      type="search"
                      value={userQ}
                      onChange={(e) => setUserQ(e.target.value)}
                      placeholder="Tìm theo tên, email, trường..."
                      className="h-9 w-full rounded-md border border-line bg-surface pl-9 pr-3 text-[13.5px] text-ink outline-none focus:border-accent"
                    />
                  </div>
                  <select
                    value={userRole}
                    onChange={(e) => setUserRole(e.target.value)}
                    aria-label="Lọc vai trò"
                    className="h-9 rounded-md border border-line bg-surface px-2.5 text-[13px] text-ink outline-none focus:border-accent"
                  >
                    <option value="">Tất cả vai trò</option>
                    <option value="teacher">Giáo viên</option>
                    <option value="admin">Admin</option>
                  </select>
                  <select
                    value={userPlan}
                    onChange={(e) => setUserPlan(e.target.value)}
                    aria-label="Lọc gói dịch vụ"
                    className="h-9 rounded-md border border-line bg-surface px-2.5 text-[13px] text-ink outline-none focus:border-accent"
                  >
                    <option value="">Tất cả gói</option>
                    <option value="free">Miễn phí</option>
                    <option value="pro">Giáo viên Pro</option>
                    <option value="school">Trường học</option>
                  </select>
                  <select
                    value={userStatus}
                    onChange={(e) => setUserStatus(e.target.value)}
                    aria-label="Lọc trạng thái"
                    className="h-9 rounded-md border border-line bg-surface px-2.5 text-[13px] text-ink outline-none focus:border-accent"
                  >
                    <option value="">Tất cả trạng thái</option>
                    <option value="active">Hoạt động</option>
                    <option value="suspended">Tạm khóa</option>
                  </select>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[13px]">
                    <thead>
                      <tr className="border-b border-line text-[11.5px] uppercase tracking-wider text-ink-3">
                        <th className="py-2 pr-3 font-semibold">Người dùng</th>
                        <th className="py-2 pr-3 font-semibold">Vai trò</th>
                        <th className="py-2 pr-3 font-semibold">Gói</th>
                        <th className="py-2 pr-3 font-semibold">Trạng thái</th>
                        <th className="py-2 pr-3 text-right font-semibold">Hoạt động AI &amp; Đề</th>
                        <th className="py-2 pr-3 text-right font-semibold">Số dư Credit</th>
                        <th className="py-2 text-right font-semibold">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {!users.length ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-ink-3">
                            Không có người dùng nào phù hợp bộ lọc.
                          </td>
                        </tr>
                      ) : (
                        users.map((u) => {
                          const isSelf = u.id === user.id;
                          const busy = updatingUserId === u.id;
                          return (
                            <tr key={u.id} className="hover:bg-surface-2">
                              <td className="py-3 pr-3">
                                <div className="flex items-center gap-2.5">
                                  <span
                                    className="grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-semibold text-white"
                                    style={{ backgroundColor: u.avatarColor }}
                                  >
                                    {u.name.slice(0, 2).toUpperCase()}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate font-semibold text-ink">
                                      {u.name} {isSelf ? <span className="text-[11px] font-normal text-accent">(Bạn)</span> : null}
                                    </p>
                                    <p className="truncate text-[12px] text-ink-3">{u.email}</p>
                                    {u.school ? (
                                      <p className="truncate text-[11px] text-ink-4">{u.school}</p>
                                    ) : null}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 pr-3">
                                <select
                                  value={u.role}
                                  disabled={isSelf || busy}
                                  onChange={(e) =>
                                    void patchUser(u, { role: e.target.value as 'teacher' | 'admin' })
                                  }
                                  className="h-8 rounded-sm border border-line bg-surface px-2 text-[12.5px] text-ink disabled:opacity-60"
                                >
                                  <option value="teacher">Giáo viên</option>
                                  <option value="admin">Admin</option>
                                </select>
                              </td>
                              <td className="py-3 pr-3">
                                <select
                                  value={u.plan}
                                  disabled={busy}
                                  onChange={(e) =>
                                    void patchUser(u, { plan: e.target.value as 'free' | 'pro' | 'school' })
                                  }
                                  className="h-8 rounded-sm border border-line bg-surface px-2 text-[12.5px] text-ink disabled:opacity-60"
                                >
                                  <option value="free">Miễn phí</option>
                                  <option value="pro">Pro</option>
                                  <option value="school">Trường học</option>
                                </select>
                              </td>
                              <td className="py-3 pr-3 whitespace-nowrap">
                                <span
                                  className={cn(
                                    'rounded-sm px-2 py-0.5 text-[11.5px] font-semibold',
                                    u.status === 'active'
                                      ? 'bg-ok-soft text-ok'
                                      : 'bg-danger-soft text-danger',
                                  )}
                                >
                                  {u.status === 'active' ? 'Hoạt động' : 'Tạm khóa'}
                                </span>
                              </td>
                              <td className="py-3 pr-3 text-right tabular-nums text-[12px] text-ink-2 whitespace-nowrap">
                                <div>
                                  <strong className="text-ink">{u.aiCalls}</strong> lượt · {fmtCompact(u.tokensUsed)} tok
                                </div>
                                <div className="text-[11px] text-ink-3">
                                  {u.docCount} đề · {u.bankCount} câu · {fmtUsd(u.costUsd)}
                                </div>
                              </td>
                              <td className="py-3 pr-3 text-right tabular-nums whitespace-nowrap">
                                <div className="font-semibold text-ink">
                                  {u.credits.toLocaleString('vi-VN')} cr
                                </div>
                                <div className="text-[11px] text-ink-3">
                                  Đã dùng {u.creditsUsedTotal.toLocaleString('vi-VN')} · Hạn mức {u.monthlyCreditQuota.toLocaleString('vi-VN')}
                                </div>
                              </td>
                              <td className="py-3 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setCreditTarget(u);
                                      setCreditDelta('500');
                                      setCreditKind('admin_topup');
                                      setCreditNote('');
                                    }}
                                    className="inline-flex h-8 items-center gap-1 rounded-sm bg-accent-soft px-2.5 text-[12px] font-semibold text-accent hover:bg-accent hover:text-white"
                                  >
                                    <Plus className="size-3.5" /> Credit
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSelf || busy}
                                    onClick={() =>
                                      void patchUser(u, {
                                        status: u.status === 'active' ? 'suspended' : 'active',
                                      })
                                    }
                                    title={u.status === 'active' ? 'Tạm khóa tài khoản' : 'Mở khóa tài khoản'}
                                    className={cn(
                                      'inline-flex h-8 items-center gap-1 rounded-sm border border-line px-2 text-[12px] font-medium disabled:opacity-40',
                                      u.status === 'active'
                                        ? 'text-danger hover:bg-danger-soft'
                                        : 'text-ok hover:bg-ok-soft',
                                    )}
                                  >
                                    {u.status === 'active' ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}
                                    {u.status === 'active' ? 'Khóa' : 'Mở'}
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
            ) : null}

            {/* TAB 3: AI USAGE & TOKEN TELEMETRY LOGS */}
            {tab === 'events' ? (
              <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-4" />
                    <input
                      type="search"
                      value={eventQ}
                      onChange={(e) => {
                        setEventQ(e.target.value);
                        setEventOffset(0);
                      }}
                      placeholder="Tìm theo email, model, endpoint, mã lỗi..."
                      className="h-9 w-full rounded-md border border-line bg-surface pl-9 pr-3 text-[13.5px] text-ink outline-none focus:border-accent"
                    />
                  </div>
                  <select
                    value={eventFeature}
                    onChange={(e) => {
                      setEventFeature(e.target.value);
                      setEventOffset(0);
                    }}
                    aria-label="Lọc tính năng"
                    className="h-9 rounded-md border border-line bg-surface px-2.5 text-[13px] text-ink outline-none focus:border-accent"
                  >
                    <option value="">Tất cả tính năng</option>
                    {(overview?.pricing ?? []).map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={eventStatus}
                    onChange={(e) => {
                      setEventStatus(e.target.value);
                      setEventOffset(0);
                    }}
                    aria-label="Lọc trạng thái AI"
                    className="h-9 rounded-md border border-line bg-surface px-2.5 text-[13px] text-ink outline-none focus:border-accent"
                  >
                    <option value="">Tất cả trạng thái</option>
                    <option value="success">Thành công</option>
                    <option value="error">Lỗi hệ thống</option>
                    <option value="blocked_credits">Chặn hết Credit</option>
                  </select>
                  <span className="text-[12.5px] tabular-nums text-ink-3">
                    Tổng: <strong className="text-ink">{eventsTotal.toLocaleString('vi-VN')}</strong> sự kiện
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[12.5px]">
                    <thead>
                      <tr className="border-b border-line text-[11px] uppercase tracking-wider text-ink-3">
                        <th className="py-2 pr-3 font-semibold">Thời gian</th>
                        <th className="py-2 pr-3 font-semibold">Người dùng</th>
                        <th className="py-2 pr-3 font-semibold">Tính năng</th>
                        <th className="py-2 pr-3 font-semibold">Model</th>
                        <th className="py-2 pr-3 text-right font-semibold">In / Out (Cache)</th>
                        <th className="py-2 pr-3 text-right font-semibold">Độ trễ</th>
                        <th className="py-2 pr-3 text-right font-semibold">Credit</th>
                        <th className="py-2 pr-3 text-right font-semibold">Chi phí</th>
                        <th className="py-2 text-right font-semibold">Trạng thái</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {!events.length ? (
                        <tr>
                          <td colSpan={9} className="py-8 text-center text-ink-3">
                            Chưa có sự kiện gọi AI nào khớp bộ lọc.
                          </td>
                        </tr>
                      ) : (
                        events.map((ev) => (
                          <tr key={ev.id} className="hover:bg-surface-2">
                            <td className="py-2.5 pr-3 text-ink-3 whitespace-nowrap">
                              {fmtDateTime(ev.createdAt)}
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="max-w-[170px] truncate font-medium text-ink">{ev.userName}</div>
                              <div className="max-w-[170px] truncate text-[11px] text-ink-3">{ev.userEmail}</div>
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              <div className="font-medium text-ink">{ev.featureLabel}</div>
                              <div className="font-mono text-[11px] text-ink-4">{ev.endpoint}</div>
                            </td>
                            <td className="py-2.5 pr-3 font-mono text-[11.5px] text-ink-2 whitespace-nowrap">
                              <div>{ev.model}</div>
                              <div className="text-[10.5px] text-ink-4">{ev.reasoning}</div>
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono text-[11.5px] tabular-nums text-ink-2 whitespace-nowrap">
                              <div>
                                {ev.promptTokens.toLocaleString('vi-VN')} / {ev.completionTokens.toLocaleString('vi-VN')}
                              </div>
                              {ev.cachedTokens > 0 || ev.thinkingTokens > 0 ? (
                                <div className="text-[10.5px] text-ink-4">
                                  {ev.cachedTokens > 0 ? `cache ${ev.cachedTokens.toLocaleString('vi-VN')}` : ''}
                                  {ev.cachedTokens > 0 && ev.thinkingTokens > 0 ? ' · ' : ''}
                                  {ev.thinkingTokens > 0 ? `think ${ev.thinkingTokens.toLocaleString('vi-VN')}` : ''}
                                </div>
                              ) : null}
                            </td>
                            <td className="py-2.5 pr-3 text-right tabular-nums text-ink-3 whitespace-nowrap">
                              {(ev.latencyMs / 1000).toFixed(2)}s
                            </td>
                            <td className="py-2.5 pr-3 text-right font-semibold tabular-nums text-ink whitespace-nowrap">
                              {ev.creditsCharged > 0 ? `-${ev.creditsCharged} cr` : '0 cr'}
                            </td>
                            <td className="py-2.5 pr-3 text-right font-mono text-[11.5px] tabular-nums text-ink-2 whitespace-nowrap">
                              {fmtUsd(ev.costUsd)}
                            </td>
                            <td className="py-2.5 text-right whitespace-nowrap">
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1 rounded-sm px-2 py-0.5 text-[11px] font-semibold',
                                  ev.status === 'success'
                                    ? 'bg-ok-soft text-ok'
                                    : ev.status === 'blocked_credits'
                                      ? 'bg-warn-soft text-warn'
                                      : 'bg-danger-soft text-danger',
                                )}
                              >
                                {ev.status !== 'success' ? <AlertTriangle className="size-3" /> : null}
                                {ev.status === 'success'
                                  ? 'OK'
                                  : ev.status === 'blocked_credits'
                                    ? 'Hết credit'
                                    : ev.errorCode || 'Lỗi'}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                {eventsTotal > EVENT_LIMIT ? (
                  <div className="flex items-center justify-between border-t border-line pt-3 text-[13px]">
                    <span className="text-ink-3">
                      Hiển thị {eventOffset + 1}–{Math.min(eventOffset + EVENT_LIMIT, eventsTotal)} / {eventsTotal}
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={eventOffset === 0}
                        onClick={() => setEventOffset((o) => Math.max(0, o - EVENT_LIMIT))}
                        className="h-8 rounded-md border border-line px-3 text-ink-2 hover:bg-surface-3 disabled:opacity-40"
                      >
                        Trang trước
                      </button>
                      <button
                        type="button"
                        disabled={eventOffset + EVENT_LIMIT >= eventsTotal}
                        onClick={() => setEventOffset((o) => o + EVENT_LIMIT)}
                        className="h-8 rounded-md border border-line px-3 text-ink-2 hover:bg-surface-3 disabled:opacity-40"
                      >
                        Trang sau
                      </button>
                    </div>
                  </div>
                ) : null}
              </section>
            ) : null}

            {/* TAB 4: AUDIT & SECURITY */}
            {tab === 'audit' ? (
              <section className="rounded-lg border border-line bg-surface p-5 space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-4" />
                    <input
                      type="search"
                      value={auditQ}
                      onChange={(e) => setAuditQ(e.target.value)}
                      placeholder="Tìm theo email, hành động, chi tiết..."
                      className="h-9 w-full rounded-md border border-line bg-surface pl-9 pr-3 text-[13.5px] text-ink outline-none focus:border-accent"
                    />
                  </div>
                  <select
                    value={auditAction}
                    onChange={(e) => setAuditAction(e.target.value)}
                    aria-label="Lọc loại sự kiện bảo mật"
                    className="h-9 rounded-md border border-line bg-surface px-2.5 text-[13px] text-ink outline-none focus:border-accent"
                  >
                    <option value="">Tất cả hành động</option>
                    {Object.entries(AUDIT_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v} ({k})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-[12.5px]">
                    <thead>
                      <tr className="border-b border-line text-[11px] uppercase tracking-wider text-ink-3">
                        <th className="py-2 pr-3 font-semibold">Thời gian</th>
                        <th className="py-2 pr-3 font-semibold">Hành động</th>
                        <th className="py-2 pr-3 font-semibold">Người thực hiện</th>
                        <th className="py-2 pr-3 font-semibold">Đối tượng</th>
                        <th className="py-2 font-semibold">Chi tiết</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {!auditLogs.length ? (
                        <tr>
                          <td colSpan={5} className="py-8 text-center text-ink-3">
                            Chưa có bản ghi audit nào.
                          </td>
                        </tr>
                      ) : (
                        auditLogs.map((log) => (
                          <tr key={log.id} className="hover:bg-surface-2">
                            <td className="py-2.5 pr-3 text-ink-3 whitespace-nowrap">
                              {fmtDateTime(log.createdAt)}
                            </td>
                            <td className="py-2.5 pr-3 whitespace-nowrap">
                              <span className="rounded-sm bg-surface-3 px-2 py-0.5 text-[11.5px] font-medium text-ink">
                                {AUDIT_LABELS[log.action] ?? log.action}
                              </span>
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="font-medium text-ink">{log.actorName}</div>
                              <div className="text-[11px] text-ink-3">{log.actorEmail}</div>
                            </td>
                            <td className="py-2.5 pr-3">
                              <div className="font-medium text-ink">{log.targetName}</div>
                              <div className="text-[11px] text-ink-3">{log.targetEmail}</div>
                            </td>
                            <td className="py-2.5 font-mono text-[11.5px] text-ink-2">
                              <span className="block max-w-[360px] truncate" title={JSON.stringify(log.detail)}>
                                {Object.keys(log.detail).length ? JSON.stringify(log.detail) : '—'}
                              </span>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            ) : null}
          </div>
        )}
      </main>

      {/* Credit Adjustment Modal */}
      {creditTarget ? (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-ink/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="credit-modal-title"
        >
          <form
            onSubmit={submitCreditAdjust}
            className="w-full max-w-md rounded-lg border border-line bg-surface p-5 shadow-lg space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="credit-modal-title" className="text-[16px] font-semibold text-ink">
                  Điều chỉnh Credit người dùng
                </h2>
                <p className="mt-0.5 text-[12.5px] text-ink-3">
                  {creditTarget.name} ({creditTarget.email}) · Hiện có{' '}
                  <strong className="text-ink">{creditTarget.credits.toLocaleString('vi-VN')} cr</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreditTarget(null)}
                aria-label="Đóng"
                className="rounded-sm p-1 text-ink-3 hover:bg-surface-3 hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[100, 500, 1000, 5000, -100, -500].map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setCreditDelta(String(preset));
                    setCreditKind(preset > 0 ? 'admin_topup' : 'admin_deduct');
                  }}
                  className={cn(
                    'h-7 rounded-sm border px-2 text-[12px] font-semibold tabular-nums',
                    Number(creditDelta) === preset
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-surface-2 text-ink-2 hover:bg-surface-3',
                  )}
                >
                  {preset > 0 ? `+${preset}` : preset} cr
                </button>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-ink">Số lượng (+ cộng / - trừ)</span>
                <input
                  type="number"
                  value={creditDelta}
                  onChange={(e) => setCreditDelta(e.target.value)}
                  required
                  className="h-9 w-full rounded-md border border-line bg-surface px-3 text-[13.5px] tabular-nums text-ink outline-none focus:border-accent"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[12.5px] font-medium text-ink">Loại giao dịch</span>
                <select
                  value={creditKind}
                  onChange={(e) =>
                    setCreditKind(
                      e.target.value as 'admin_topup' | 'plan_grant' | 'refund' | 'admin_deduct',
                    )
                  }
                  className="h-9 w-full rounded-md border border-line bg-surface px-2.5 text-[13px] text-ink outline-none focus:border-accent"
                >
                  <option value="admin_topup">Admin cấp thêm</option>
                  <option value="plan_grant">Cấp theo gói tháng</option>
                  <option value="refund">Hoàn credit</option>
                  <option value="admin_deduct">Admin thu hồi</option>
                </select>
              </label>
            </div>

            <label className="block space-y-1">
              <span className="text-[12.5px] font-medium text-ink">Ghi chú sổ cái</span>
              <input
                type="text"
                value={creditNote}
                onChange={(e) => setCreditNote(e.target.value)}
                placeholder="VD: Nâng cấp gói Pro tháng 11 / Hoàn lỗi hệ thống"
                className="h-9 w-full rounded-md border border-line bg-surface px-3 text-[13.5px] text-ink outline-none focus:border-accent"
              />
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreditTarget(null)}
                className="h-9 rounded-md border border-line px-4 text-[13px] font-medium text-ink-2 hover:bg-surface-3"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={creditSubmitting}
                className="h-9 rounded-md bg-accent px-4 text-[13px] font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
              >
                {creditSubmitting ? 'Đang lưu...' : 'Xác nhận điều chỉnh'}
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
}
