'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Check,
  Coins,
  FileText,
  History,
  KeyRound,
  Layers,
  Lock,
  LogOut,
  MessageSquareHeart,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  UserRound,
} from 'lucide-react';
import { SiteHeader } from '@/components/site-header';
import { AVATAR_SWATCHES } from '@/lib/avatar-colors';
import { basePath } from '@/lib/api-url';
import { getPlanDailyQuotas } from '@/lib/plan-quotas';
import { useAuth, type User } from '@/lib/auth-context';
import { cn } from '@/lib/utils';

type FeaturePricingItem = {
  key: string;
  label: string;
  description: string;
  minCredits: number;
  maxCredits: number;
  freeOnSuccess?: boolean;
};

type PlanInfo = {
  label: string;
  monthlyQuota: number;
  priceVnd: number;
};

type AccountOverview = {
  user: User;
  stats: {
    documents: number;
    bankQuestions: number;
    aiCalls: number;
    totalTokens: number;
    creditsSpent: number;
    estimatedCostUsd: number;
  };
  featureBreakdown: Array<{
    feature: string;
    label: string;
    calls: number;
    tokens: number;
    credits: number;
  }>;
  ledger: Array<{
    id: string;
    delta: number;
    balance_after: number;
    kind: string;
    feature: string;
    note: string;
    created_at: string;
  }>;
  events: Array<{
    id: string;
    feature: string;
    model: string;
    prompt_tokens: number;
    completion_tokens: number;
    cached_tokens: number;
    total_tokens: number;
    credits_charged: number;
    latency_ms: number;
    status: string;
    error_code: string | null;
    created_at: string;
  }>;
  sessions: Array<{
    id: string;
    kind: string;
    current: boolean;
    createdAt: string;
    expiresAt: string;
    lastSeenAt: string | null;
  }>;
  pricing: FeaturePricingItem[];
  plans: Record<string, PlanInfo>;
};

type TabKey = 'wallet' | 'history' | 'feedback' | 'profile' | 'security';

type UserFeedbackItem = {
  id: string;
  category: 'survey' | 'improvement' | 'bug';
  rating: number;
  favoriteFeature: string;
  improvementNote: string;
  detail: string;
  pagePath: string;
  status: 'pending' | 'reviewed';
  creditsAwarded: number;
  adminReply: string;
  reviewedAt: string | null;
  createdAt: string;
};

const LEDGER_KIND_LABEL: Record<string, string> = {
  welcome: 'Quà chào mừng',
  ai_usage: 'Tiêu thụ AI',
  admin_topup: 'Admin cấp thêm',
  admin_deduct: 'Admin thu hồi',
  plan_grant: 'Hạn mức gói',
  refund: 'Hoàn credit',
};

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatCompact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 10_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString('vi-VN');
}

export function AccountDashboard() {
  const { user, ready, openDialog, refreshUser } = useAuth();
  const [tab, setTab] = useState<TabKey>('wallet');
  const [data, setData] = useState<AccountOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Profile form state
  const [name, setName] = useState('');
  const [school, setSchool] = useState('');
  const [subjectFocus, setSubjectFocus] = useState('');
  const [phone, setPhone] = useState('');
  const [avatarColor, setAvatarColor] = useState<string>(AVATAR_SWATCHES[0].hex);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  // Sessions revoke state
  const [revokingSessions, setRevokingSessions] = useState(false);
  const [sessionMessage, setSessionMessage] = useState('');

  // Saved user feedback / survey items
  const [feedbackItems, setFeedbackItems] = useState<UserFeedbackItem[]>([]);
  const [feedbackLoading, setFeedbackLoading] = useState(false);

  const loadFeedbackItems = useCallback(async () => {
    setFeedbackLoading(true);
    try {
      const res = await fetch(basePath('/api/feedback'), { cache: 'no-store' });
      if (!res.ok) return;
      const payload = (await res.json()) as { items?: UserFeedbackItem[] };
      if (Array.isArray(payload.items)) setFeedbackItems(payload.items);
    } catch {
      /* ignore */
    } finally {
      setFeedbackLoading(false);
    }
  }, []);

  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      if (sp.get('tab') === 'feedback') setTab('feedback');
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (user) void loadFeedbackItems();
  }, [user, loadFeedbackItems]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(basePath('/api/account/overview'), { cache: 'no-store' });
      const payload = (await res.json()) as AccountOverview & { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Không tải được thông tin tài khoản.');
      setData(payload);
      setName(payload.user.name);
      setSchool(payload.user.school || '');
      setSubjectFocus(payload.user.subjectFocus || '');
      setPhone(payload.user.phone || '');
      setAvatarColor(payload.user.avatarColor || AVATAR_SWATCHES[0].hex);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lỗi kết nối máy chủ.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (ready && user) {
      void loadOverview();
    }
  }, [ready, user?.id, loadOverview]);

  async function handleProfileSave(e: React.FormEvent) {
    e.preventDefault();
    setProfileSaving(true);
    setProfileMessage(null);
    try {
      const res = await fetch(basePath('/api/account/profile'), {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, school, subjectFocus, phone, avatarColor }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Không lưu được hồ sơ.');
      setProfileMessage({ kind: 'ok', text: 'Đã cập nhật hồ sơ cá nhân thành công.' });
      await Promise.all([refreshUser(), loadOverview()]);
    } catch (err) {
      setProfileMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Không cập nhật được hồ sơ.',
      });
    } finally {
      setProfileSaving(false);
    }
  }

  async function handlePasswordSave(e: React.FormEvent) {
    e.preventDefault();
    setPasswordMessage(null);
    if (newPassword.length < 8) {
      setPasswordMessage({ kind: 'err', text: 'Mật khẩu mới cần tối thiểu 8 ký tự.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage({ kind: 'err', text: 'Xác nhận mật khẩu mới không khớp.' });
      return;
    }
    setPasswordSaving(true);
    try {
      const res = await fetch(basePath('/api/account/password'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const payload = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(payload.error || 'Không đổi được mật khẩu.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordMessage({
        kind: 'ok',
        text: 'Đã đổi mật khẩu và tự động đăng xuất khỏi các thiết bị khác.',
      });
      await loadOverview();
    } catch (err) {
      setPasswordMessage({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Đổi mật khẩu thất bại.',
      });
    } finally {
      setPasswordSaving(false);
    }
  }

  async function handleRevokeOtherSessions() {
    setRevokingSessions(true);
    setSessionMessage('');
    try {
      const res = await fetch(basePath('/api/account/sessions'), { method: 'DELETE' });
      const payload = (await res.json()) as { revokedCount?: number; error?: string };
      if (!res.ok) throw new Error(payload.error || 'Không thu hồi được phiên.');
      setSessionMessage(`Đã đăng xuất khỏi ${payload.revokedCount ?? 0} phiên thiết bị khác.`);
      await loadOverview();
    } catch (err) {
      setSessionMessage(err instanceof Error ? err.message : 'Có lỗi xảy ra.');
    } finally {
      setRevokingSessions(false);
    }
  }

  const featureLabelMap = new Map((data?.pricing ?? []).map((p) => [p.key, p.label]));
  const quotaRatio =
    data && data.user.monthlyCreditQuota > 0
      ? Math.min(100, Math.round((data.user.credits / data.user.monthlyCreditQuota) * 100))
      : 100;

  return (
    <div className="min-h-screen bg-surface-2 text-ink">
      <SiteHeader />

      <main className="mx-auto max-w-6xl px-(--gutter) py-8">
        {!ready ? (
          <div className="rounded-lg border border-line bg-surface p-10 text-center text-[14px] text-ink-3">
            Đang tải thông tin tài khoản...
          </div>
        ) : !user ? (
          <div className="mx-auto max-w-md rounded-lg border border-line bg-surface p-8 text-center">
            <div className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-accent-soft text-accent">
              <UserRound className="size-6" />
            </div>
            <h1 className="text-[20px] font-semibold text-ink">Đăng nhập để xem tài khoản</h1>
            <p className="mt-2 text-[14px] text-ink-2">
              Theo dõi số dư credit AI, lịch sử trừ token minh bạch, hồ sơ giảng dạy và bảo mật phiên đăng nhập.
            </p>
            <button
              type="button"
              onClick={() => openDialog('Đăng nhập để quản lý tài khoản và credit AI')}
              className="mt-5 inline-flex h-10 items-center justify-center rounded-md bg-accent px-5 text-[14px] font-semibold text-white hover:bg-accent-hover"
            >
              Đăng nhập ngay
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Identity & Credit Hero */}
            <section className="rounded-lg border border-line bg-surface p-5 sm:p-6">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-start gap-4">
                  <div
                    className="grid size-14 shrink-0 place-items-center rounded-full text-[18px] font-bold text-white"
                    style={{ backgroundColor: data?.user.avatarColor ?? user.avatarColor }}
                  >
                    {(data?.user.name ?? user.name).slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h1 className="truncate text-[21px] font-semibold tracking-tight text-ink">
                        {data?.user.name ?? user.name}
                      </h1>
                      <span className="rounded-sm bg-accent-soft px-2 py-0.5 text-[11.5px] font-semibold text-accent">
                        {data?.plans?.[data.user.plan]?.label ?? user.plan.toUpperCase()}
                      </span>
                      {user.role === 'admin' ? (
                        <span className="inline-flex items-center gap-1 rounded-sm bg-ok-soft px-2 py-0.5 text-[11.5px] font-semibold text-ok">
                          <ShieldCheck className="size-3.5" /> Quản trị viên
                        </span>
                      ) : null}
                      <span
                        className={cn(
                          'rounded-sm px-2 py-0.5 text-[11.5px] font-medium',
                          user.status === 'active'
                            ? 'bg-ok-soft text-ok'
                            : 'bg-danger-soft text-danger',
                        )}
                      >
                        {user.status === 'active' ? 'Đang hoạt động' : 'Tạm khóa'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13.5px] text-ink-3">{user.email}</p>
                    <p className="mt-1 text-[12.5px] text-ink-3">
                      {data?.user.school ? `${data.user.school} · ` : ''}
                      {data?.user.subjectFocus ? `Chuyên môn: ${data.user.subjectFocus} · ` : ''}
                      Tham gia từ {formatDateTime(data?.user.createdAt ?? user.createdAt)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {user.role === 'admin' ? (
                    <Link
                      href="/admin"
                      className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[13.5px] font-semibold text-white hover:bg-accent-hover"
                    >
                      <ShieldCheck className="size-4" /> Mở trang Quản trị
                    </Link>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      void refreshUser();
                      void loadOverview();
                    }}
                    disabled={loading}
                    className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-surface px-3 text-[13.5px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink disabled:opacity-60"
                  >
                    <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
                    Làm mới
                  </button>
                </div>
              </div>

              {/* KPI Strip */}
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-md border border-line bg-surface-2 p-4">
                  <div className="flex items-center justify-between text-[12px] font-medium text-ink-3">
                    <span>Số dư Credit AI</span>
                    <Coins className="size-4 text-accent" />
                  </div>
                  <p className="mt-1.5 text-[26px] font-bold leading-none tabular-nums text-ink">
                    {(data?.user.credits ?? user.credits).toLocaleString('vi-VN')}
                    <span className="ml-1 text-[13px] font-medium text-ink-3">cr</span>
                  </p>
                  <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
                    <div
                      className="h-full rounded-full bg-accent transition-all"
                      style={{ width: `${quotaRatio}%` }}
                    />
                  </div>
                  <p className="mt-1.5 text-[11.5px] text-ink-3">
                    Hạn mức gói: {(data?.user.monthlyCreditQuota ?? user.monthlyCreditQuota).toLocaleString('vi-VN')} cr/tháng
                  </p>
                </div>

                <div className="rounded-md border border-line bg-surface-2 p-4">
                  <div className="flex items-center justify-between text-[12px] font-medium text-ink-3">
                    <span>Credit đã tiêu thụ</span>
                    <Sparkles className="size-4 text-ink-3" />
                  </div>
                  <p className="mt-1.5 text-[26px] font-bold leading-none tabular-nums text-ink">
                    {(data?.user.creditsUsedTotal ?? user.creditsUsedTotal).toLocaleString('vi-VN')}
                    <span className="ml-1 text-[13px] font-medium text-ink-3">cr</span>
                  </p>
                  <p className="mt-3 text-[12px] text-ink-3">
                    Qua <strong className="text-ink">{(data?.stats.aiCalls ?? 0).toLocaleString('vi-VN')}</strong> lượt gọi AI
                  </p>
                </div>

                <div className="rounded-md border border-line bg-surface-2 p-4">
                  <div className="flex items-center justify-between text-[12px] font-medium text-ink-3">
                    <span>Tần suất dùng AI</span>
                    <Activity className="size-4 text-ink-3" />
                  </div>
                  <p className="mt-1.5 text-[26px] font-bold leading-none tabular-nums text-ink">
                    {(data?.stats.aiCalls ?? 0).toLocaleString('vi-VN')}
                    <span className="ml-1 text-[13px] font-medium text-ink-3">lượt</span>
                  </p>
                  <p className="mt-3 text-[12px] text-ink-3">
                    Tính credit theo tác vụ thực tế
                  </p>
                </div>

                <div className="rounded-md border border-line bg-surface-2 p-4">
                  <div className="flex items-center justify-between text-[12px] font-medium text-ink-3">
                    <span>Học liệu đã tạo</span>
                    <FileText className="size-4 text-ink-3" />
                  </div>
                  <p className="mt-1.5 text-[26px] font-bold leading-none tabular-nums text-ink">
                    {(data?.stats.documents ?? 0).toLocaleString('vi-VN')}
                    <span className="ml-1 text-[13px] font-medium text-ink-3">đề thi</span>
                  </p>
                  <p className="mt-3 text-[12px] text-ink-3">
                    Kho cá nhân: <strong className="text-ink">{(data?.stats.bankQuestions ?? 0).toLocaleString('vi-VN')}</strong> câu hỏi
                  </p>
                </div>
              </div>
            </section>

            {error ? (
              <div className="rounded-md border border-line bg-danger-soft px-4 py-3 text-[13.5px] text-danger">
                {error}
              </div>
            ) : null}

            {/* Tabs */}
            <div className="flex gap-1.5 overflow-x-auto border-b border-line pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:flex-wrap">
              {(
                [
                  { id: 'wallet', label: 'Ví Credit & Biểu phí', icon: Coins },
                  { id: 'history', label: 'Lịch sử giao dịch & AI', icon: History },
                  { id: 'feedback', label: 'Khảo sát & Góp ý', icon: MessageSquareHeart },
                  { id: 'profile', label: 'Hồ sơ cá nhân', icon: UserRound },
                  { id: 'security', label: 'Bảo mật & Phiên', icon: KeyRound },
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
                      'inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md px-3.5 text-[13.5px] font-medium whitespace-nowrap transition-colors',
                      active
                        ? 'bg-accent text-white'
                        : 'bg-surface text-ink-2 hover:bg-surface-3 hover:text-ink',
                    )}
                  >
                    <Icon className="size-4" />
                    {t.label}
                  </button>
                );
              })}
            </div>

            {/* Tab 1: Wallet & Pricing */}
            {tab === 'wallet' ? (
              <div className="grid gap-6 lg:grid-cols-12">
                <div className="min-w-0 space-y-6 lg:col-span-7">
                  <div className="min-w-0 overflow-hidden rounded-lg border border-line bg-surface p-4 sm:p-5">
                    <h2 className="text-[16px] font-semibold text-ink">Bảng tính Credit theo từng tính năng AI</h2>
                    <p className="mt-1 text-[13px] text-ink-3">
                      Công thức minh bạch: <strong>1 credit ≈ 500 token quy đổi</strong> (Input × 0.25 + Output × 1.0),
                      khóa trong khung tối thiểu–tối đa của từng tác vụ. Các yêu cầu lỗi kỹ thuật hoặc Gợi ý gõ tiếp
                      đều <strong>không bị trừ credit (0 cr)</strong>.
                    </p>
                    {/* Mobile cards */}
                    <div className="mt-4 space-y-2.5 sm:hidden">
                      {(data?.pricing ?? []).map((p) => (
                        <div key={p.key} className="rounded-md border border-line bg-surface-2/50 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-medium text-[13px] text-ink">{p.label}</span>
                            <span className="shrink-0 font-semibold tabular-nums text-[12px]">
                              {p.freeOnSuccess || p.maxCredits === 0 ? (
                                <span className="rounded-sm bg-ok-soft px-2 py-0.5 text-[11px] text-ok">
                                  Miễn phí
                                </span>
                              ) : (
                                <span className="text-ink">
                                  {p.minCredits} – {p.maxCredits} cr
                                </span>
                              )}
                            </span>
                          </div>
                          <p className="mt-1 text-[12px] leading-relaxed text-ink-3">{p.description}</p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 hidden overflow-x-auto sm:block">
                      <table className="w-full text-left text-[13px]">
                        <thead>
                          <tr className="border-b border-line text-[11.5px] uppercase tracking-wider text-ink-3">
                            <th className="py-2 pr-3 font-semibold">Tính năng</th>
                            <th className="py-2 pr-3 font-semibold">Mô tả</th>
                            <th className="py-2 text-right font-semibold whitespace-nowrap">Mức Credit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                          {(data?.pricing ?? []).map((p) => (
                            <tr key={p.key} className="hover:bg-surface-2">
                              <td className="py-2.5 pr-3 font-medium text-ink whitespace-nowrap">{p.label}</td>
                              <td className="py-2.5 pr-3 text-ink-3">{p.description}</td>
                              <td className="py-2.5 text-right font-semibold tabular-nums whitespace-nowrap">
                                {p.freeOnSuccess || p.maxCredits === 0 ? (
                                  <span className="rounded-sm bg-ok-soft px-2 py-0.5 text-[11.5px] text-ok">
                                    Miễn phí
                                  </span>
                                ) : (
                                  <span className="text-ink">
                                    {p.minCredits} – {p.maxCredits} cr
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>

                <div className="min-w-0 space-y-6 lg:col-span-5">
                  <div className="min-w-0 overflow-hidden rounded-lg border border-line bg-surface p-4 sm:p-5">
                    <h2 className="text-[16px] font-semibold text-ink">Phân bổ sử dụng của bạn</h2>
                    {!data?.featureBreakdown.length ? (
                      <p className="mt-3 text-[13px] text-ink-3">
                        Chưa có lượt gọi AI nào được ghi nhận. Khi bạn soạn đề, vẽ hình hoặc tạo đáp án, thống kê chi tiết sẽ hiển thị tại đây.
                      </p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {data.featureBreakdown.map((item) => {
                          const maxCredits = Math.max(1, ...data.featureBreakdown.map((x) => x.credits));
                          const widthPct = Math.max(6, Math.round((item.credits / maxCredits) * 100));
                          return (
                            <div key={item.feature}>
                              <div className="flex items-center justify-between text-[13px]">
                                <span className="font-medium text-ink">{item.label}</span>
                                <span className="tabular-nums text-ink-3">
                                  <strong className="text-ink">{item.credits} cr</strong> · {item.calls} lượt
                                </span>
                              </div>
                              <div className="mt-1 h-1.5 w-full rounded-full bg-surface-3">
                                <div className="h-full rounded-full bg-accent" style={{ width: `${widthPct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="rounded-lg border border-line bg-surface p-5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Layers className="size-4 text-accent" />
                        <h2 className="text-[16px] font-semibold text-ink">Các gói hạn mức Credit</h2>
                      </div>
                      <span className="rounded-sm bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">
                        Gói nâng cấp: Coming soon
                      </span>
                    </div>
                    <p className="mt-1.5 text-[12px] text-ink-3">
                      Các gói đăng ký trả phí đang tạm khóa để hoàn thiện. Tài khoản mới hiện được tặng sẵn 500 Credit AI miễn phí.
                    </p>
                    <div className="mt-3 space-y-2.5">
                      {Object.entries(data?.plans ?? {}).map(([key, plan]) => {
                        const isCurrent = data?.user.plan === key;
                        const isLocked = key !== 'free';
                        const q = getPlanDailyQuotas(key);
                        return (
                          <div
                            key={key}
                            aria-disabled={isLocked || undefined}
                            className={cn(
                              'rounded-md border p-3',
                              isCurrent
                                ? 'border-accent bg-accent-soft'
                                : isLocked
                                  ? 'border-line bg-surface-2 opacity-80'
                                  : 'border-line bg-surface-2',
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-[14px] font-semibold text-ink">{plan.label}</span>
                                  {isCurrent ? (
                                    <span className="rounded-sm bg-accent px-1.5 py-0.5 text-[10.5px] font-semibold text-white">
                                      Đang dùng
                                    </span>
                                  ) : isLocked ? (
                                    <span className="rounded-sm bg-surface-3 px-1.5 py-0.5 text-[10.5px] font-semibold text-ink-3">
                                      Coming soon
                                    </span>
                                  ) : null}
                                </div>
                                <p className="mt-0.5 text-[12px] font-medium text-ink-2">
                                  {plan.monthlyQuota.toLocaleString('vi-VN')} credit AI / tháng
                                </p>
                              </div>
                              <span className="shrink-0 text-[13px] font-semibold tabular-nums text-ink-3">
                                {plan.priceVnd === 0 ? '0 đ' : 'Coming soon'}
                              </span>
                            </div>
                            <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-line/60 pt-2 text-[11px] text-ink-3">
                              <span>
                                Kho câu: <strong className="text-ink-2">{q.curatedBankQuery.toLocaleString('vi-VN')}/ngày</strong>
                              </span>
                              <span>
                                Đổi câu: <strong className="text-ink-2">{q.curatedBankSimilar.toLocaleString('vi-VN')}/ngày</strong>
                              </span>
                              <span>
                                Thư viện: <strong className="text-ink-2">{q.libraryUpload.toLocaleString('vi-VN')} tệp/ngày</strong>
                              </span>
                              <span>
                                Tạo ảnh chất lượng: <strong className="text-ink-2">{q.imageGenerate.toLocaleString('vi-VN')}/ngày</strong>
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {/* Tab 2: Ledger & AI Events */}
            {tab === 'history' ? (
              <div className="space-y-6">
                <section className="min-w-0 overflow-hidden rounded-lg border border-line bg-surface p-4 sm:p-5">
                  <h2 className="text-[16px] font-semibold text-ink">Sổ cái giao dịch Credit gần đây</h2>
                  <p className="mt-0.5 text-[13px] text-ink-3">
                    Mọi biến động cộng/trừ credit đều được đối soát nguyên tử kèm số dư ngay sau giao dịch.
                  </p>
                  {/* Mobile cards */}
                  <div className="mt-4 space-y-2 sm:hidden">
                    {!data?.ledger.length ? (
                      <p className="py-6 text-center text-[13px] text-ink-3">Chưa có giao dịch credit nào.</p>
                    ) : (
                      data.ledger.map((row) => (
                        <div key={row.id} className="rounded-md border border-line bg-surface-2/50 p-3 text-[12.5px]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="rounded-sm bg-surface-3 px-2 py-0.5 text-[11px] font-medium text-ink-2">
                              {LEDGER_KIND_LABEL[row.kind] ?? row.kind}
                            </span>
                            <span
                              className={cn(
                                'font-semibold tabular-nums',
                                row.delta >= 0 ? 'text-ok' : 'text-danger',
                              )}
                            >
                              {row.delta >= 0 ? `+${row.delta.toLocaleString('vi-VN')}` : row.delta.toLocaleString('vi-VN')} cr
                            </span>
                          </div>
                          <p className="mt-1.5 text-ink">{row.note}</p>
                          <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-3">
                            <span>{formatDateTime(row.created_at)}</span>
                            <span className="tabular-nums font-medium text-ink-2">
                              Số dư: {row.balance_after.toLocaleString('vi-VN')} cr
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="mt-4 hidden overflow-x-auto sm:block">
                    <table className="w-full text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-line text-[11.5px] uppercase tracking-wider text-ink-3">
                          <th className="py-2 pr-3 font-semibold">Thời gian</th>
                          <th className="py-2 pr-3 font-semibold">Loại</th>
                          <th className="py-2 pr-3 font-semibold">Diễn giải</th>
                          <th className="py-2 pr-3 text-right font-semibold">Biến động</th>
                          <th className="py-2 text-right font-semibold">Số dư sau</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {!data?.ledger.length ? (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-ink-3">
                              Chưa có giao dịch credit nào.
                            </td>
                          </tr>
                        ) : (
                          data.ledger.map((row) => (
                            <tr key={row.id} className="hover:bg-surface-2">
                              <td className="py-2.5 pr-3 text-ink-3 whitespace-nowrap">
                                {formatDateTime(row.created_at)}
                              </td>
                              <td className="py-2.5 pr-3 whitespace-nowrap">
                                <span className="rounded-sm bg-surface-3 px-2 py-0.5 text-[11.5px] font-medium text-ink-2">
                                  {LEDGER_KIND_LABEL[row.kind] ?? row.kind}
                                </span>
                              </td>
                              <td className="py-2.5 pr-3 text-ink">{row.note}</td>
                              <td
                                className={cn(
                                  'py-2.5 pr-3 text-right font-semibold tabular-nums whitespace-nowrap',
                                  row.delta >= 0 ? 'text-ok' : 'text-danger',
                                )}
                              >
                                {row.delta >= 0 ? `+${row.delta.toLocaleString('vi-VN')}` : row.delta.toLocaleString('vi-VN')} cr
                              </td>
                              <td className="py-2.5 text-right font-medium tabular-nums text-ink whitespace-nowrap">
                                {row.balance_after.toLocaleString('vi-VN')} cr
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="rounded-lg border border-line bg-surface p-5">
                  <h2 className="text-[16px] font-semibold text-ink">Nhật ký sử dụng AI của bạn</h2>
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-line text-[11.5px] uppercase tracking-wider text-ink-3">
                          <th className="py-2 pr-3 font-semibold">Thời gian</th>
                          <th className="py-2 pr-3 font-semibold">Tính năng</th>
                          <th className="py-2 pr-3 text-right font-semibold">Thời gian xử lý</th>
                          <th className="py-2 pr-3 text-right font-semibold">Credit</th>
                          <th className="py-2 text-right font-semibold">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-line">
                        {!data?.events.length ? (
                          <tr>
                            <td colSpan={5} className="py-6 text-center text-ink-3">
                              Chưa có lịch sử gọi AI.
                            </td>
                          </tr>
                        ) : (
                          data.events.map((ev) => (
                            <tr key={ev.id} className="hover:bg-surface-2">
                              <td className="py-2.5 pr-3 text-ink-3 whitespace-nowrap">
                                {formatDateTime(ev.created_at)}
                              </td>
                              <td className="py-2.5 pr-3 font-medium text-ink whitespace-nowrap">
                                {featureLabelMap.get(ev.feature) ?? ev.feature}
                              </td>
                              <td className="py-2.5 pr-3 text-right tabular-nums text-ink-3 whitespace-nowrap">
                                {(ev.latency_ms / 1000).toFixed(2)}s
                              </td>
                              <td className="py-2.5 pr-3 text-right font-semibold tabular-nums text-ink whitespace-nowrap">
                                {ev.credits_charged > 0 ? `-${ev.credits_charged} cr` : '0 cr'}
                              </td>
                              <td className="py-2.5 text-right whitespace-nowrap">
                                <span
                                  className={cn(
                                    'rounded-sm px-2 py-0.5 text-[11.5px] font-medium',
                                    ev.status === 'success'
                                      ? 'bg-ok-soft text-ok'
                                      : ev.status === 'blocked_credits'
                                        ? 'bg-warn-soft text-warn'
                                        : 'bg-danger-soft text-danger',
                                  )}
                                >
                                  {ev.status === 'success'
                                    ? 'Thành công'
                                    : ev.status === 'blocked_credits'
                                      ? 'Thiếu credit'
                                      : ev.error_code || 'Lỗi'}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            ) : null}

            {/* Tab 3: Profile */}
            {tab === 'profile' ? (
              <form onSubmit={handleProfileSave} className="max-w-2xl rounded-lg border border-line bg-surface p-6 space-y-5">
                <div>
                  <h2 className="text-[16px] font-semibold text-ink">Thông tin giáo viên</h2>
                  <p className="mt-0.5 text-[13px] text-ink-3">
                    Thông tin này giúp cá nhân hóa tiêu đề trường/môn khi soạn đề thi và hỗ trợ quản trị.
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="block space-y-1.5">
                    <span className="text-[13px] font-medium text-ink">Họ và tên</span>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                      minLength={2}
                      maxLength={80}
                      className="h-10 w-full rounded-md border border-line bg-surface px-3 text-[14px] text-ink outline-none focus:border-accent"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-[13px] font-medium text-ink">Email đăng nhập</span>
                    <input
                      type="email"
                      value={user.email}
                      disabled
                      className="h-10 w-full rounded-md border border-line bg-surface-3 px-3 text-[14px] text-ink-3"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-[13px] font-medium text-ink">Trường / Đơn vị công tác</span>
                    <input
                      type="text"
                      value={school}
                      onChange={(e) => setSchool(e.target.value)}
                      placeholder="VD: THPT Chuyên Lê Hồng Phong"
                      maxLength={120}
                      className="h-10 w-full rounded-md border border-line bg-surface px-3 text-[14px] text-ink outline-none focus:border-accent"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-[13px] font-medium text-ink">Môn giảng dạy chính</span>
                    <input
                      type="text"
                      value={subjectFocus}
                      onChange={(e) => setSubjectFocus(e.target.value)}
                      placeholder="VD: Toán học, Vật lý, Hóa học..."
                      maxLength={80}
                      className="h-10 w-full rounded-md border border-line bg-surface px-3 text-[14px] text-ink outline-none focus:border-accent"
                    />
                  </label>
                  <label className="block space-y-1.5 sm:col-span-2">
                    <span className="text-[13px] font-medium text-ink">Số điện thoại liên hệ</span>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="VD: 09xx xxx xxx"
                      maxLength={30}
                      className="h-10 w-full rounded-md border border-line bg-surface px-3 text-[14px] text-ink outline-none focus:border-accent"
                    />
                  </label>
                </div>

                <div>
                  <span className="block text-[13px] font-medium text-ink">Màu biểu tượng đại diện</span>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {AVATAR_SWATCHES.map((swatch) => {
                      const selected = avatarColor === swatch.hex;
                      return (
                        <button
                          key={swatch.hex}
                          type="button"
                          onClick={() => setAvatarColor(swatch.hex)}
                          aria-label={swatch.label}
                          title={swatch.label}
                          className={cn(
                            'grid size-8 place-items-center rounded-full text-white transition-transform',
                            selected ? 'scale-110 ring-2 ring-accent ring-offset-2 ring-offset-surface' : 'opacity-85 hover:opacity-100',
                          )}
                          style={{ backgroundColor: swatch.hex }}
                        >
                          {selected ? <Check className="size-4" /> : null}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {profileMessage ? (
                  <div
                    className={cn(
                      'rounded-md px-3.5 py-2.5 text-[13px]',
                      profileMessage.kind === 'ok' ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger',
                    )}
                  >
                    {profileMessage.text}
                  </div>
                ) : null}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={profileSaving}
                    className="inline-flex h-10 items-center rounded-md bg-accent px-5 text-[14px] font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
                  >
                    {profileSaving ? 'Đang lưu...' : 'Lưu thay đổi'}
                  </button>
                </div>
              </form>
            ) : null}

            {/* Tab 4: Security & Sessions */}
            {tab === 'security' ? (
              <div className="grid gap-6 lg:grid-cols-12">
                <form
                  onSubmit={handlePasswordSave}
                  className="space-y-4 rounded-lg border border-line bg-surface p-6 lg:col-span-5"
                >
                  <div>
                    <h2 className="text-[16px] font-semibold text-ink">Đổi mật khẩu</h2>
                    <p className="mt-0.5 text-[13px] text-ink-3">
                      Mật khẩu mạnh tối thiểu 8 ký tự. Đổi mật khẩu sẽ tự động đăng xuất các phiên thiết bị khác.
                    </p>
                  </div>
                  <label className="block space-y-1.5">
                    <span className="text-[13px] font-medium text-ink">Mật khẩu hiện tại</span>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                      className="h-10 w-full rounded-md border border-line bg-surface px-3 text-[14px] text-ink outline-none focus:border-accent"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-[13px] font-medium text-ink">Mật khẩu mới</span>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      minLength={8}
                      className="h-10 w-full rounded-md border border-line bg-surface px-3 text-[14px] text-ink outline-none focus:border-accent"
                    />
                  </label>
                  <label className="block space-y-1.5">
                    <span className="text-[13px] font-medium text-ink">Nhập lại mật khẩu mới</span>
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      required
                      minLength={8}
                      className="h-10 w-full rounded-md border border-line bg-surface px-3 text-[14px] text-ink outline-none focus:border-accent"
                    />
                  </label>

                  {passwordMessage ? (
                    <div
                      className={cn(
                        'rounded-md px-3.5 py-2.5 text-[13px]',
                        passwordMessage.kind === 'ok' ? 'bg-ok-soft text-ok' : 'bg-danger-soft text-danger',
                      )}
                    >
                      {passwordMessage.text}
                    </div>
                  ) : null}

                  <button
                    type="submit"
                    disabled={passwordSaving}
                    className="inline-flex h-10 w-full items-center justify-center rounded-md bg-accent px-4 text-[14px] font-semibold text-white hover:bg-accent-hover disabled:opacity-60"
                  >
                    {passwordSaving ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                  </button>
                </form>

                <div className="rounded-lg border border-line bg-surface p-6 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-[16px] font-semibold text-ink">Phiên đăng nhập đang hoạt động</h2>
                      <p className="mt-0.5 text-[13px] text-ink-3">
                        Hiện có {data?.sessions.length ?? 0} phiên còn hiệu lực.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRevokeOtherSessions}
                      disabled={revokingSessions || (data?.sessions.length ?? 0) <= 1}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-surface-2 px-3 text-[13px] font-medium text-danger hover:bg-danger-soft disabled:opacity-50"
                    >
                      <LogOut className="size-3.5" />
                      Đăng xuất thiết bị khác
                    </button>
                  </div>

                  {sessionMessage ? (
                    <div className="mt-3 rounded-md bg-ok-soft px-3 py-2 text-[13px] text-ok">
                      {sessionMessage}
                    </div>
                  ) : null}

                  <div className="mt-4 divide-y divide-line">
                    {(data?.sessions ?? []).map((s) => (
                      <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-[13px]">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-[12px] font-semibold text-ink">#{s.id}</span>
                            <span className="rounded-sm bg-surface-3 px-1.5 py-0.5 text-[11px] uppercase text-ink-2">
                              {s.kind}
                            </span>
                            {s.current ? (
                              <span className="rounded-sm bg-ok-soft px-1.5 py-0.5 text-[11px] font-semibold text-ok">
                                Thiết bị hiện tại
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 text-[12px] text-ink-3">
                            Đăng nhập: {formatDateTime(s.createdAt)} · Hoạt động gần nhất: {formatDateTime(s.lastSeenAt)}
                          </p>
                        </div>
                        <span className="text-[12px] text-ink-3">Hết hạn: {formatDateTime(s.expiresAt)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}

            {tab === 'feedback' ? (
              <div className="space-y-4">
                <section className="rounded-lg border border-line bg-surface p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-[16px] font-semibold text-ink">
                        Khảo sát &amp; Góp ý đã lưu (tối đa 1.000 Credit AI)
                      </h2>
                      <p className="mt-0.5 text-[12.5px] text-ink-3">
                        Mỗi phần chỉ gửi 1 lần. Phần <strong>Chờ duyệt</strong> có thể chỉnh sửa lại; phần <strong>Đã duyệt</strong> được khóa cố định để bạn xem lại và đọc phản hồi từ Admin.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.dispatchEvent(new CustomEvent('sdt:open-feedback'))}
                      className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[13px] font-semibold text-white hover:bg-accent-hover"
                    >
                      <MessageSquareHeart className="size-4" />
                      Mở bảng khảo sát
                    </button>
                  </div>

                  {feedbackLoading ? (
                    <p className="py-8 text-center text-[13px] text-ink-3">Đang tải góp ý đã lưu...</p>
                  ) : feedbackItems.length === 0 ? (
                    <div className="mt-4 rounded-md border border-dashed border-line bg-surface-2/50 p-6 text-center text-[13px] text-ink-3">
                      Bạn chưa gửi phần khảo sát nào. Khảo sát sẽ tự động gợi ý khi Credit AI còn dưới 300, hoặc bạn có thể bấm nút <strong>Mở bảng khảo sát</strong> ở trên bất cứ lúc nào.
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      {feedbackItems.map((item) => {
                        const partLabel =
                          item.category === 'bug'
                            ? '3. Báo lỗi / Bug (+350 cr)'
                            : item.category === 'improvement'
                              ? '2. Đề xuất cải thiện (+150 cr)'
                              : '1. Khảo sát trải nghiệm (+500 cr)';
                        return (
                          <div
                            key={item.id}
                            className="rounded-lg border border-line bg-surface-2/40 p-4 text-[13px]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="font-semibold text-ink">
                                {partLabel}
                                {item.category === 'survey'
                                  ? ` · ${item.rating}★ (${item.favoriteFeature})`
                                  : ''}
                              </div>
                              {item.status === 'reviewed' ? (
                                <span className="inline-flex items-center gap-1 rounded bg-ok-soft px-2.5 py-0.5 text-[11.5px] font-semibold text-ok">
                                  <Lock className="size-3" />
                                  Đã duyệt · +{item.creditsAwarded} cr (Đã khóa)
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    window.dispatchEvent(
                                      new CustomEvent('sdt:open-feedback', { detail: { tab: 'form' } }),
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded bg-warn-soft px-2.5 py-0.5 text-[11.5px] font-semibold text-warn hover:opacity-80"
                                >
                                  <Pencil className="size-3" /> Chờ duyệt · Chỉnh sửa
                                </button>
                              )}
                            </div>
                            {item.improvementNote && (
                              <p className="mt-1.5 text-ink-2">{item.improvementNote}</p>
                            )}
                            {item.detail && <p className="mt-1 text-ink-2">{item.detail}</p>}
                            {item.adminReply && (
                              <div className="mt-2.5 rounded border border-accent/25 bg-accent-soft/50 p-2.5 text-[12.5px] text-ink">
                                <strong className="text-accent">Phản hồi từ Admin: </strong>
                                {item.adminReply}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            ) : null}
          </div>
        )}
      </main>
    </div>
  );
}
