'use client';

/**
 * Unified Grading & Multi-Code OMR Dashboard (`/grading`).
 *
 * Leads with actionable review queues, KPI summary cards, instant filtering,
 * and seamless cross-navigation with multi-code exam releases (`/exam-releases`).
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Smartphone,
  Users,
} from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { basePath } from '@/lib/api-url';
import { cn, relativeTime } from '@/lib/utils';
import {
  GradingApiError,
  gradingApi,
  type SessionSummary,
} from '@/lib/grading-client';
import { AppFrame } from '@/components/shell/app-frame';
import { ShellHeader } from '@/components/shell/app-shell';

type ReleaseSummary = {
  id: string;
  title: string;
  sourceExamId: string;
  classId: string | null;
  className: string | null;
  createdAt: string;
  variantCount: number;
};

type FilterKind = 'all' | 'needs-review' | 'active' | 'finalized' | 'archived' | 'releases';

function SessionRow({
  session,
  focused,
  indented = false,
  archiving = false,
  onFocusSession,
  onToggleArchive,
}: {
  session: SessionSummary;
  focused: boolean;
  indented?: boolean;
  archiving?: boolean;
  onFocusSession: () => void;
  onToggleArchive?: (session: SessionSummary) => void;
}) {
  const graded = session.confirmedCount;
  const total = Math.max(session.studentCount, session.submissionCount);
  const percent = total > 0 ? Math.round((graded / total) * 100) : 0;
  const modeLabel =
    session.mode === 'mixed'
      ? 'TN + Tự luận'
      : session.mode === 'mc-only'
        ? 'Trắc nghiệm'
        : 'Tự luận';

  return (
    <div
      className={cn(
        'group flex items-center gap-2 transition-colors',
        indented ? 'bg-surface-2/50 pl-6 pr-3' : 'px-4',
        focused ? 'bg-surface-2' : 'hover:bg-surface-2',
      )}
    >
      <Link
        href={`/grading/${session.id}`}
        onMouseEnter={onFocusSession}
        onFocus={onFocusSession}
        className="flex min-w-0 flex-1 items-center gap-3.5 py-3"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="min-w-0 truncate text-[14px] leading-snug font-semibold text-ink group-hover:text-accent">
              {session.title}
            </h3>
            {session.className ? (
              <span className="inline-flex items-center gap-1 rounded-sm bg-surface-3 px-1.5 py-0.5 text-[11px] font-medium text-ink-2">
                <Users className="size-3 text-ink-4" aria-hidden />
                {session.className}
              </span>
            ) : null}
            {session.status === 'archived' ? (
              <Badge>Đã lưu trữ</Badge>
            ) : session.status === 'finalized' ? (
              <Badge>Đã chốt</Badge>
            ) : null}
            {session.needsReviewCount > 0 ? (
              <span className="shrink-0 rounded-sm bg-warn-soft px-1.5 py-0.5 text-[11px] font-semibold text-warn">
                {session.needsReviewCount} cần duyệt
              </span>
            ) : null}
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-ink-3">
            <span>{session.submissionCount} bài đã nhận</span>
            <span aria-hidden>·</span>
            <span>{session.confirmedCount} đã duyệt</span>
            <span aria-hidden>·</span>
            <span>{modeLabel}</span>
            <span aria-hidden>·</span>
            <span>{session.totalPoints} điểm</span>
            <span aria-hidden>·</span>
            <span className="text-ink-4">{relativeTime(session.createdAt)}</span>
          </p>
        </div>

        <div className="hidden w-28 shrink-0 items-center gap-2 sm:flex">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-3">
            <div
              className={cn(
                'h-full rounded-full transition-[width]',
                session.needsReviewCount > 0 ? 'bg-warn' : 'bg-ok',
              )}
              style={{ width: `${percent}%` }}
            />
          </div>
          <span className="w-9 text-right text-[11.5px] font-medium tabular-nums text-ink-3">
            {percent}%
          </span>
        </div>

        <ArrowRight
          aria-hidden
          className="size-4 shrink-0 text-ink-4 transition-transform group-hover:translate-x-0.5 group-hover:text-accent"
        />
      </Link>
      {onToggleArchive ? (
        <button
          type="button"
          disabled={archiving}
          onClick={() => onToggleArchive(session)}
          title={session.status === 'archived' ? 'Khôi phục từ lưu trữ' : 'Lưu trữ đợt chấm'}
          aria-label={session.status === 'archived' ? `Khôi phục ${session.title}` : `Lưu trữ ${session.title}`}
          className="grid size-7 shrink-0 place-items-center rounded-sm text-ink-4 transition-colors hover:bg-surface-3 hover:text-ink disabled:opacity-40"
        >
          {archiving ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : session.status === 'archived' ? (
            <ArchiveRestore className="size-3.5" />
          ) : (
            <Archive className="size-3.5" />
          )}
        </button>
      ) : null}
    </div>
  );
}

export function GradingSessionList() {
  const { user, ready, openDialog } = useAuth();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [releases, setReleases] = useState<ReleaseSummary[]>([]);
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKind>('all');
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [expandedReleases, setExpandedReleases] = useState<Record<string, boolean>>({});

  const toggleArchive = useCallback(async (session: SessionSummary) => {
    setArchivingId(session.id);
    setError('');
    try {
      const nextStatus = session.status === 'archived' ? 'active' : 'archived';
      const res = await gradingApi.patch<{ session: SessionSummary }>(
        `/api/grading/sessions/${session.id}`,
        { status: nextStatus },
      );
      setSessions((prev) =>
        prev.map((item) => (item.id === session.id ? { ...item, status: res.session.status } : item)),
      );
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không cập nhật được trạng thái lưu trữ.');
    } finally {
      setArchivingId(null);
    }
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [sessionData, releaseRes] = await Promise.all([
        gradingApi.get<{ sessions: SessionSummary[] }>('/api/grading/sessions'),
        fetch(basePath('/api/exam-releases'), { cache: 'no-store' })
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null),
      ]);
      setSessions(sessionData.sessions);
      setReleases(Array.isArray(releaseRes?.releases) ? (releaseRes.releases as ReleaseSummary[]) : []);
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không tải được danh sách đợt chấm.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      setLoading(false);
      return;
    }
    void load();
  }, [ready, user, load]);

  const pending = useMemo(
    () => sessions.reduce((sum, s) => sum + s.needsReviewCount, 0),
    [sessions],
  );
  const needsReviewSessionsCount = useMemo(
    () => sessions.filter((s) => s.needsReviewCount > 0).length,
    [sessions],
  );
  const activeCount = useMemo(
    () => sessions.filter((s) => s.status === 'active').length,
    [sessions],
  );
  const finalizedCount = useMemo(
    () => sessions.filter((s) => s.status === 'finalized').length,
    [sessions],
  );
  const archivedCount = useMemo(
    () => sessions.filter((s) => s.status === 'archived').length,
    [sessions],
  );

  const term = query.trim().toLocaleLowerCase('vi');

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (filter === 'archived') {
        if (s.status !== 'archived') return false;
      } else if (s.status === 'archived') {
        return false;
      }
      if (filter === 'needs-review' && s.needsReviewCount === 0) return false;
      if (filter === 'active' && s.status !== 'active') return false;
      if (filter === 'finalized' && s.status !== 'finalized') return false;
      if (term) {
        const hay = `${s.title} ${s.className ?? ''}`.toLocaleLowerCase('vi');
        if (!hay.includes(term)) return false;
      }
      return true;
    });
  }, [sessions, filter, term]);

  const releaseById = useMemo(() => new Map(releases.map((r) => [r.id, r])), [releases]);

  const groupedItems = useMemo(() => {
    type Item =
      | { kind: 'session'; session: SessionSummary }
      | { kind: 'group'; releaseId: string; title: string; className: string | null; children: SessionSummary[] };
    const out: Item[] = [];
    const seenGroups = new Map<string, Extract<Item, { kind: 'group' }>>();
    for (const s of filteredSessions) {
      if (s.releaseId) {
        const existing = seenGroups.get(s.releaseId);
        if (existing) {
          existing.children.push(s);
          continue;
        }
        const rel = releaseById.get(s.releaseId);
        const group: Extract<Item, { kind: 'group' }> = {
          kind: 'group',
          releaseId: s.releaseId,
          title: rel?.title ?? s.title.replace(/\s*·\s*Mã\s+[^·]+$/i, ''),
          className: rel?.className ?? s.className,
          children: [s],
        };
        seenGroups.set(s.releaseId, group);
        out.push(group);
      } else {
        out.push({ kind: 'session', session: s });
      }
    }
    return out.map((item) => (item.kind === 'group' && item.children.length === 1 ? { kind: 'session' as const, session: item.children[0] } : item));
  }, [filteredSessions, releaseById]);

  const filteredReleases = useMemo(() => {
    return releases.filter((r) => {
      if (!term) return true;
      return `${r.title} ${r.className ?? ''}`.toLocaleLowerCase('vi').includes(term);
    });
  }, [releases, term]);

  const focusedSession = useMemo(() => {
    if (focusedId) {
      const hit = sessions.find((s) => s.id === focusedId);
      if (hit) return hit;
    }
    return sessions.find((s) => s.needsReviewCount > 0) ?? sessions[0] ?? null;
  }, [sessions, focusedId]);

  if (!ready) {
    return (
      <AppFrame>
        <ShellHeader title="Chấm bài" />
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="size-5 animate-spin text-ink-4" />
        </div>
      </AppFrame>
    );
  }

  if (!user) {
    return (
      <AppFrame>
        <ShellHeader title="Chấm bài" subtitle="Chưa đăng nhập" />
        <div className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center px-6 py-24 text-center">
          <ClipboardCheck className="size-9 text-ink-4" />
          <h1 className="mt-4 text-[22px] font-semibold tracking-tight text-ink">Chấm bài thi</h1>
          <p className="mt-2 text-[13.5px] leading-relaxed text-ink-3">
            Đăng nhập để tạo đợt chấm, nhận bài từ điện thoại và duyệt điểm cho cả lớp.
          </p>
          <Button className="mt-6" size="lg" onClick={() => openDialog('Đăng nhập để bắt đầu chấm bài.')}>
            Đăng nhập
          </Button>
        </div>
      </AppFrame>
    );
  }

  const aside = (
    <div className="space-y-3 p-3">
      {focusedSession ? (
        <section className="rounded-md border border-line bg-surface p-3.5">
          <p className="text-[11px] font-semibold tracking-[0.1em] text-ink-4 uppercase">
            Đợt đang chọn
          </p>
          <p className="mt-1.5 text-[13.5px] leading-snug font-semibold text-ink">
            {focusedSession.title}
          </p>
          <dl className="mt-3 space-y-1.5">
            {[
              ['Lớp học', focusedSession.className || 'Chưa gán lớp'],
              ['Đã nhận', `${focusedSession.submissionCount} bài`],
              ['Cần duyệt', `${focusedSession.needsReviewCount} bài`],
              ['Đã duyệt', `${focusedSession.confirmedCount} bài`],
              ['Thang điểm', `${focusedSession.totalPoints} điểm`],
              [
                'Trạng thái',
                focusedSession.status === 'archived'
                  ? 'Đã lưu trữ'
                  : focusedSession.status === 'finalized'
                    ? 'Đã chốt'
                    : 'Đang chấm',
              ],
            ].map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-3">
                <dt className="text-[12px] text-ink-3">{label}</dt>
                <dd className="text-[12.5px] font-medium text-ink">{value}</dd>
              </div>
            ))}
          </dl>
          <Link
            href={`/grading/${focusedSession.id}`}
            className="mt-3.5 flex h-8 items-center justify-center gap-1.5 rounded-md bg-accent text-[12.5px] font-semibold text-white transition-colors hover:bg-accent-hover"
          >
            {focusedSession.needsReviewCount > 0 ? 'Mở & duyệt điểm' : 'Mở bàn chấm bài'}
            <ArrowRight className="size-3.5" aria-hidden />
          </Link>
        </section>
      ) : null}

      <section className="rounded-md border border-line bg-surface p-3.5">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.1em] text-ink-4 uppercase">
          <Layers className="size-3.5 text-accent" aria-hidden /> Đề trộn nhiều mã
        </p>
        <p className="mt-1.5 text-[12px] leading-relaxed text-ink-3">
          Nếu lớp thi nhiều mã đề (101, 102…) kèm phiếu OMR, quét tập trung tại mục Bộ mã đề để tự chia bài theo QR.
        </p>
        <Link
          href="/exam-releases"
          className="mt-2.5 inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline"
        >
          Mở Bộ mã đề ({releases.length}) →
        </Link>
      </section>

      <section className="rounded-md border border-line bg-surface p-3.5">
        <p className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.1em] text-ink-4 uppercase">
          <Smartphone className="size-3.5 text-ink-3" aria-hidden /> Quét bằng điện thoại
        </p>
        <p className="mt-1.5 text-[12px] leading-relaxed text-ink-3">
          Trong từng đợt chấm, bấm “Quét bằng điện thoại” để quét QR ghép máy tức thì mà không cần cài ứng dụng.
        </p>
      </section>
    </div>
  );

  return (
    <AppFrame aside={aside} asideTitle="Chi tiết đợt chấm" asideIcon={<ClipboardCheck className="size-4" />}>
      <ShellHeader
        title="Chấm bài"
        subtitle={`${sessions.length} đợt chấm${releases.length ? ` · ${releases.length} bộ mã đề` : ''}`}
      />

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-5xl px-6 py-7">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h1 className="text-[24px] leading-tight font-semibold tracking-tight text-ink">
                Chấm bài thi
              </h1>
              <p className="mt-1 text-[13px] text-ink-3">
                Quản lý đợt chấm đơn lẻ và bộ mã đề OMR nhiều mã theo từng lớp.
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Button variant="ghost" size="icon" onClick={() => void load()} aria-label="Tải lại">
                <RefreshCw className="size-4" />
              </Button>
              <Link href="/grading/new">
                <Button variant="blue">
                  <Plus className="size-4" />
                  Đợt chấm mới
                </Button>
              </Link>
            </div>
          </div>

          {/* KPI Strip */}
          {!loading && (sessions.length > 0 || releases.length > 0) ? (
            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <button
                type="button"
                onClick={() => setFilter('active')}
                className={cn(
                  'rounded-lg border px-3.5 py-2.5 text-left transition-colors',
                  filter === 'active'
                    ? 'border-accent bg-accent-soft'
                    : 'border-line bg-surface hover:border-line-strong',
                )}
              >
                <p className="text-[11.5px] text-ink-3">Đợt đang chấm</p>
                <p className="mt-0.5 text-xl font-semibold tabular-nums text-ink">{activeCount}</p>
              </button>
              <button
                type="button"
                onClick={() => setFilter('needs-review')}
                className={cn(
                  'rounded-lg border px-3.5 py-2.5 text-left transition-colors',
                  filter === 'needs-review'
                    ? 'border-accent bg-accent-soft'
                    : 'border-line bg-surface hover:border-line-strong',
                )}
              >
                <p className="text-[11.5px] text-ink-3">Bài chờ duyệt</p>
                <p
                  className={cn(
                    'mt-0.5 text-xl font-semibold tabular-nums',
                    pending > 0 ? 'text-warn' : 'text-ink',
                  )}
                >
                  {pending}
                </p>
              </button>
              <button
                type="button"
                onClick={() => setFilter('finalized')}
                className={cn(
                  'rounded-lg border px-3.5 py-2.5 text-left transition-colors',
                  filter === 'finalized'
                    ? 'border-accent bg-accent-soft'
                    : 'border-line bg-surface hover:border-line-strong',
                )}
              >
                <p className="text-[11.5px] text-ink-3">Đợt đã chốt</p>
                <p className="mt-0.5 text-xl font-semibold tabular-nums text-ok">{finalizedCount}</p>
              </button>
              <button
                type="button"
                onClick={() => setFilter('releases')}
                className={cn(
                  'rounded-lg border px-3.5 py-2.5 text-left transition-colors',
                  filter === 'releases'
                    ? 'border-accent bg-accent-soft'
                    : 'border-line bg-surface hover:border-line-strong',
                )}
              >
                <p className="text-[11.5px] text-ink-3">Bộ mã đề OMR</p>
                <p className="mt-0.5 text-xl font-semibold tabular-nums text-ink">{releases.length}</p>
              </button>
            </div>
          ) : null}

          {error ? (
            <div className="mt-5 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-[12.5px] text-warn">
              {error}
            </div>
          ) : null}

          {loading ? (
            <div className="mt-16 flex justify-center">
              <Loader2 className="size-5 animate-spin text-ink-4" />
            </div>
          ) : sessions.length === 0 && releases.length === 0 ? (
            <div className="mt-8 rounded-lg border border-dashed border-line-strong bg-surface p-10 text-center">
              <ClipboardCheck className="mx-auto size-8 text-ink-4" />
              <h2 className="mt-3 text-[15px] font-semibold text-ink">Chưa có đợt chấm nào</h2>
              <p className="mx-auto mt-1.5 max-w-md text-[12.5px] leading-relaxed text-ink-3">
                Chọn một đề thi đã soạn hoặc tải ảnh đề giấy lên để xác nhận thang điểm và bắt đầu nhận bài.
              </p>
              <ol className="mx-auto mt-5 max-w-sm space-y-1.5 text-left text-[12.5px] text-ink-2">
                <li>1. Chọn đề có sẵn hoặc nhập đề bên ngoài</li>
                <li>2. Đối chiếu bảng đáp án &amp; thang điểm</li>
                <li>3. Gắn danh sách lớp và quét bài bằng điện thoại</li>
                <li>4. Duyệt nhanh các ô máy chưa chắc và xuất điểm Excel / CSV</li>
              </ol>
              <Link href="/grading/new">
                <Button variant="blue" className="mt-6">
                  <Plus className="size-4" />
                  Tạo đợt chấm đầu tiên
                </Button>
              </Link>
            </div>
          ) : (
            <>
              {/* Filter Pills + Search */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1 rounded-md border border-line bg-surface p-1">
                  {(
                    [
                      ['all', `Tất cả (${sessions.length - archivedCount})`],
                      ['needs-review', `Cần duyệt (${needsReviewSessionsCount})`],
                      ['active', `Đang chấm (${activeCount})`],
                      ['finalized', `Đã chốt (${finalizedCount})`],
                      ...(archivedCount > 0 ? [['archived', `Lưu trữ (${archivedCount})`] as [FilterKind, string]] : []),
                      ['releases', `Bộ mã đề (${releases.length})`],
                    ] as Array<[FilterKind, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setFilter(id)}
                      className={cn(
                        'rounded-sm px-2.5 py-1 text-[12px] font-medium transition-colors',
                        filter === id
                          ? 'bg-accent text-white'
                          : 'text-ink-3 hover:bg-surface-2 hover:text-ink',
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex h-8.5 w-full items-center gap-2 rounded-md border border-line bg-surface px-2.5 sm:w-64">
                  <Search className="size-3.5 shrink-0 text-ink-4" aria-hidden />
                  <input
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm tên đề, lớp…"
                    aria-label="Tìm đợt chấm"
                    className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink-4"
                  />
                </div>
              </div>

              {filter === 'releases' ? (
                filteredReleases.length === 0 ? (
                  <div className="mt-4 rounded-lg border border-dashed border-line-strong bg-surface p-8 text-center text-[13px] text-ink-3">
                    Chưa có bộ mã đề nào khớp bộ lọc. Mở một đề trong{' '}
                    <Link href="/my-exams" className="font-medium text-accent underline">
                      Đề thi của tôi
                    </Link>{' '}
                    và bấm <b>Xuất đề</b> để trộn mã đề &amp; in phiếu OMR.
                  </div>
                ) : (
                  <div className="mt-3 divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                    {filteredReleases.map((rel) => (
                      <Link
                        key={rel.id}
                        href={`/exam-releases/${rel.id}`}
                        className="group flex items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-surface-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="truncate text-[14px] font-semibold text-ink group-hover:text-accent">
                              {rel.title}
                            </span>
                            <span className="shrink-0 rounded-sm bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                              {rel.variantCount} mã đề
                            </span>
                          </div>
                          <p className="mt-0.5 text-[12px] text-ink-3">
                            {rel.className ? `Lớp ${rel.className} · ` : ''}
                            Chốt {new Date(rel.createdAt).toLocaleString('vi-VN')}
                          </p>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[12px] font-medium text-accent">
                          Quét &amp; bảng điểm
                          <ArrowRight className="size-3.5" />
                        </span>
                      </Link>
                    ))}
                  </div>
                )
              ) : filteredSessions.length === 0 ? (
                <div className="mt-4 rounded-lg border border-dashed border-line-strong bg-surface p-8 text-center text-[13px] text-ink-3">
                  Không có đợt chấm nào trong mục này.
                </div>
              ) : (
                <div className="mt-3 divide-y divide-line overflow-hidden rounded-lg border border-line bg-surface">
                  {groupedItems.map((item) => {
                    if (item.kind === 'session') {
                      return (
                        <SessionRow
                          key={item.session.id}
                          session={item.session}
                          focused={focusedSession?.id === item.session.id}
                          archiving={archivingId === item.session.id}
                          onFocusSession={() => setFocusedId(item.session.id)}
                          onToggleArchive={(s) => void toggleArchive(s)}
                        />
                      );
                    }
                    const totalSubs = item.children.reduce((acc, c) => acc + c.submissionCount, 0);
                    const totalReview = item.children.reduce((acc, c) => acc + c.needsReviewCount, 0);
                    const expanded = Boolean(expandedReleases[item.releaseId] || term);
                    return (
                      <div key={`rel-${item.releaseId}`} className="divide-y divide-line/70">
                        <div className="flex items-center gap-2 px-4 py-2.5 hover:bg-surface-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedReleases((prev) => ({
                                ...prev,
                                [item.releaseId]: !prev[item.releaseId],
                              }))
                            }
                            aria-expanded={expanded}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left"
                          >
                            {expanded ? (
                              <ChevronDown className="size-4 shrink-0 text-ink-3" />
                            ) : (
                              <ChevronRight className="size-4 shrink-0 text-ink-3" />
                            )}
                            <Layers className="size-4 shrink-0 text-accent" aria-hidden />
                            <span className="min-w-0 truncate text-[13.5px] font-semibold text-ink">
                              {item.title}
                            </span>
                            <span className="shrink-0 rounded-sm bg-accent-soft px-1.5 py-0.5 text-[11px] font-medium text-accent">
                              {item.children.length} mã đề
                            </span>
                            {totalReview > 0 ? (
                              <span className="shrink-0 rounded-sm bg-warn-soft px-1.5 py-0.5 text-[11px] font-semibold text-warn">
                                {totalReview} cần duyệt
                              </span>
                            ) : null}
                            <span className="ml-auto hidden text-[11.5px] text-ink-4 sm:inline">
                              {totalSubs} bài đã nhận
                            </span>
                          </button>
                          <Link
                            href={`/exam-releases/${item.releaseId}`}
                            className="shrink-0 rounded-sm border border-line bg-surface px-2 py-1 text-[11.5px] font-medium text-accent hover:bg-accent-soft"
                          >
                            Mở bộ đề →
                          </Link>
                        </div>
                        {expanded
                          ? item.children.map((child) => (
                              <SessionRow
                                key={child.id}
                                session={child}
                                indented
                                focused={focusedSession?.id === child.id}
                                archiving={archivingId === child.id}
                                onFocusSession={() => setFocusedId(child.id)}
                                onToggleArchive={(s) => void toggleArchive(s)}
                              />
                            ))
                          : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </AppFrame>
  );
}
