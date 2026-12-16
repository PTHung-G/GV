'use client';

/**
 * The workspace for one grading session.
 *
 * Papers arrive in "Nhận bài", get reviewed per section, and finalize in "Bảng điểm".
 * Progress streams over SSE so desktop updates live while a phone scans papers.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileText,
  Loader2,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AppFrame } from '@/components/shell/app-frame';
import { ShellHeader } from '@/components/shell/app-shell';
import { basePath } from '@/lib/api-url';
import { cn } from '@/lib/utils';
import {
  GradingApiError,
  gradingApi,
  type SessionDetail,
  type SubmissionSummary,
} from '@/lib/grading-client';
import { PairDialog } from './pair-dialog';
import { ReceiveTab } from './receive-tab';
import { McTab } from './mc-tab';
import { EssayTab } from './essay-tab';
import { ScoresTab } from './scores-tab';
import { SettingsTab } from './settings-tab';
import { StatsTab } from './stats-tab';

export type GradingTabId = 'receive' | 'mc' | 'essay' | 'scores' | 'stats' | 'settings';

type Progress = {
  submissions: number;
  needsReview: number;
  confirmed: number;
  processing: number;
  failed?: number;
  pages: number;
};

const EMPTY_PROGRESS: Progress = {
  submissions: 0,
  needsReview: 0,
  confirmed: 0,
  processing: 0,
  failed: 0,
  pages: 0,
};

export function GradingWorkspace({ sessionId }: { sessionId: string }) {
  const [session, setSession] = useState<SessionDetail | null>(null);
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [progress, setProgress] = useState<Progress>(EMPTY_PROGRESS);
  const [tab, setTab] = useState<GradingTabId>('receive');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshError, setRefreshError] = useState('');
  const [pairOpen, setPairOpen] = useState(false);
  const sseInitializedRef = useRef(false);

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get('tab');
    if (requested && ['receive', 'mc', 'essay', 'scores', 'stats', 'settings'].includes(requested)) {
      setTab(requested as GradingTabId);
    }
  }, []);

  const selectTab = useCallback((next: GradingTabId) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState(null, '', url.toString());
  }, []);

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setLoading(true);
      try {
        const [detail, list] = await Promise.all([
          gradingApi.get<{ session: SessionDetail }>(`/api/grading/sessions/${sessionId}`),
          gradingApi.get<{ submissions: SubmissionSummary[]; progress: Progress }>(
            `/api/grading/sessions/${sessionId}/submissions`,
          ),
        ]);
        setSession(detail.session);
        setSubmissions(list.submissions);
        setProgress(list.progress);
        setError('');
        setRefreshError('');
      } catch (err) {
        const msg = err instanceof GradingApiError ? err.message : 'Không tải được đợt chấm.';
        if (quiet) setRefreshError(msg);
        else setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [sessionId],
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (typeof EventSource === 'undefined') return;
    const source = new EventSource(basePath(`/api/grading/sessions/${sessionId}/events`));

    sseInitializedRef.current = false;
    source.addEventListener('progress', (event) => {
      try {
        const next = JSON.parse((event as MessageEvent).data) as Progress;
        setProgress(next);
        if (sseInitializedRef.current) {
          void load(true);
        } else {
          sseInitializedRef.current = true;
        }
      } catch {
        /* ignore malformed frames */
      }
    });

    return () => source.close();
  }, [sessionId, load]);

  if (loading) {
    return (
      <AppFrame>
        <ShellHeader title="Đợt chấm" />
        <div className="flex flex-1 items-center justify-center">
          <Loader2 className="size-5 animate-spin text-ink-4" />
        </div>
      </AppFrame>
    );
  }

  if (error || !session) {
    return (
      <AppFrame>
        <ShellHeader title="Đợt chấm" />
        <div className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center px-6 py-24 text-center">
          <p className="text-[13.5px] text-danger">{error || 'Không tìm thấy đợt chấm.'}</p>
          <Link href="/grading">
            <Button variant="outline" className="mt-4">
              Về danh sách đợt chấm
            </Button>
          </Link>
        </div>
      </AppFrame>
    );
  }

  const locked = session.status !== 'active';
  const showMc = session.mode !== 'essay-only';
  const showEssay = session.mode !== 'mc-only';
  const totalTarget = Math.max(session.studentCount, progress.submissions);
  const donePct = totalTarget > 0 ? Math.round((progress.confirmed / totalTarget) * 100) : 0;

  const tabs: Array<{ id: GradingTabId; label: string; badge?: number; warnBadge?: boolean }> = [
    { id: 'receive', label: 'Nhận bài', badge: progress.submissions > 0 ? progress.submissions : undefined },
    ...(showMc ? [{ id: 'mc' as GradingTabId, label: 'Trắc nghiệm' }] : []),
    ...(showEssay ? [{ id: 'essay' as GradingTabId, label: 'Tự luận' }] : []),
    {
      id: 'scores',
      label: 'Bảng điểm',
      badge: progress.needsReview > 0 ? progress.needsReview : undefined,
      warnBadge: progress.needsReview > 0,
    },
    { id: 'stats', label: 'Thống kê' },
    { id: 'settings', label: 'Đề & thang điểm' },
  ];

  const aside = (
    <div className="space-y-3 p-3">
      <section className="rounded-md border border-line bg-surface p-3.5">
        <div className="flex items-center justify-between">
          <p className="text-[11px] font-semibold tracking-[0.1em] text-ink-4 uppercase">Tiến độ chấm</p>
          <span className="text-[11.5px] font-semibold tabular-nums text-ink">{donePct}%</span>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
          <div
            className={cn('h-full rounded-full transition-[width]', progress.needsReview > 0 ? 'bg-warn' : 'bg-ok')}
            style={{ width: `${donePct}%` }}
          />
        </div>
        <dl className="mt-3 space-y-1.5">
          {[
            ['Bài đã nhận', progress.submissions],
            ['Đang xử lý', progress.processing],
            ...((progress.failed ?? 0) > 0 ? [['Chấm AI lỗi', progress.failed ?? 0] as [string, number]] : []),
            ['Cần duyệt', progress.needsReview],
            ['Đã duyệt', progress.confirmed],
            ['Trang ảnh', progress.pages],
          ].map(([label, value]) => (
            <div key={label as string} className="flex items-baseline justify-between gap-3">
              <dt className="text-[12px] text-ink-3">{label}</dt>
              <dd
                className={cn(
                  'text-[12.5px] font-semibold tabular-nums',
                  label === 'Chấm AI lỗi'
                    ? 'text-danger'
                    : label === 'Cần duyệt' && Number(value) > 0
                      ? 'text-warn'
                      : 'text-ink',
                )}
              >
                {value}
              </dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="rounded-md border border-line bg-surface p-3.5">
        <p className="text-[11px] font-semibold tracking-[0.1em] text-ink-4 uppercase">Thông tin đề</p>
        <dl className="mt-2 space-y-1.5">
          {[
            [
              'Hình thức',
              session.mode === 'mixed' ? 'TN + Tự luận' : session.mode === 'mc-only' ? 'Trắc nghiệm' : 'Tự luận',
            ],
            ['Thang điểm', `${session.totalPoints} điểm`],
            ['Lớp', session.className || 'Chưa gán'],
            ['Sĩ số', session.studentCount > 0 ? `${session.studentCount} học sinh` : 'Tự do'],
            [
              'Trạng thái',
              session.status === 'archived'
                ? 'Đã lưu trữ'
                : session.status === 'finalized'
                  ? 'Đã chốt'
                  : 'Đang chấm',
            ],
          ].map(([label, value]) => (
            <div key={label as string} className="flex items-baseline justify-between gap-3">
              <dt className="text-[12px] text-ink-3">{label}</dt>
              <dd className="min-w-0 truncate text-right text-[12.5px] font-medium text-ink">{value}</dd>
            </div>
          ))}
        </dl>

        {session.sourceExamId ? (
          <Link
            href={`/doc/${encodeURIComponent(session.sourceExamId)}`}
            className="mt-3 flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-line bg-surface-2 text-[12px] font-medium text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink"
          >
            <FileText className="size-3.5 text-ink-3" aria-hidden />
            Mở đề gốc trong trình soạn
          </Link>
        ) : null}
      </section>
    </div>
  );

  return (
    <AppFrame
      aside={aside}
      asideTitle="Tổng quan đợt chấm"
      asideIcon={<ClipboardCheck className="size-4" />}
    >
      <ShellHeader
        title={session.title}
        subtitle={`${progress.submissions} bài · ${progress.needsReview} cần duyệt${
          session.className ? ` · Lớp ${session.className}` : ''
        }`}
        actions={
          <div className="flex items-center gap-1.5">
            <Link
              href="/grading"
              className="hidden h-8 items-center gap-1 rounded-md border border-line bg-surface px-2.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink md:inline-flex"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              Đợt chấm
            </Link>
            <Button variant="blue" size="sm" onClick={() => setPairOpen(true)} disabled={locked}>
              <Smartphone className="size-3.5" aria-hidden />
              <span className="hidden sm:inline">Quét bằng điện thoại</span>
            </Button>
            <Button variant="ghost" size="icon" onClick={() => void load()} aria-label="Tải lại">
              <RefreshCw className="size-4" />
            </Button>
          </div>
        }
      />

      <nav
        className="scrollbar-none flex min-h-11 shrink-0 flex-wrap items-center gap-1 border-b border-line bg-surface px-3 py-1.5"
        aria-label="Các phần của đợt chấm"
      >
        {tabs.map((entry) => (
          <button
            key={entry.id}
            type="button"
            aria-label={entry.label}
            onClick={() => selectTab(entry.id)}
            aria-current={tab === entry.id ? 'page' : undefined}
            className={cn(
              'flex h-7.5 shrink-0 items-center gap-1 rounded-md px-2 text-[12px] whitespace-nowrap transition-colors',
              tab === entry.id
                ? 'bg-accent-soft font-semibold text-accent'
                : 'font-medium text-ink-2 hover:bg-surface-2 hover:text-ink',
            )}
          >
            <span>{entry.label}</span>
            {entry.badge !== undefined ? (
              <span
                aria-hidden
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10.5px] leading-none font-semibold tabular-nums',
                  entry.warnBadge ? 'bg-warn-soft text-warn' : 'bg-surface-3 text-ink-2',
                )}
              >
                {entry.badge}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
        {refreshError ? (
          <div
            role="status"
            className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-warn-line bg-warn-soft px-3.5 py-2 text-[12.5px] text-warn"
          >
            <span>Không thể cập nhật tự động: {refreshError}</span>
            <button
              type="button"
              onClick={() => void load(true)}
              className="inline-flex h-6 items-center rounded-sm border border-warn-line bg-surface px-2 text-[11.5px] font-medium text-warn hover:bg-surface-2"
            >
              Thử lại
            </button>
          </div>
        ) : null}

        {locked ? (
          <div className="mb-4 flex items-center gap-2 rounded-md border border-line bg-surface-2 px-3.5 py-2 text-[12.5px] text-ink-2">
            <AlertCircle className="size-4 shrink-0 text-ink-3" aria-hidden />
            <span>
              Đợt chấm {session.status === 'archived' ? 'đã được lưu trữ' : 'đã chốt điểm'} — chỉ xem và xuất bảng điểm.
            </span>
          </div>
        ) : null}

        {/* Failed Grading Alert Banner */}
        {(progress.failed ?? 0) > 0 ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-danger/35 bg-danger-soft px-3.5 py-2.5 text-[12.5px] text-danger">
            <span className="flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0" aria-hidden />
              <span>
                Có <strong className="font-semibold">{progress.failed} bài</strong> chấm tự động gặp lỗi. Mở mục <strong>Nhận bài</strong> để xem lý do chi tiết (quá 4 trang, thiếu credit, hoặc lỗi AI) và bấm <strong>Chấm lại</strong>.
              </span>
            </span>
            {tab !== 'receive' ? (
              <button
                type="button"
                onClick={() => selectTab('receive')}
                className="inline-flex h-7 items-center gap-1 rounded-sm border border-danger/40 bg-surface px-2.5 text-[12px] font-semibold text-danger hover:bg-danger hover:text-white"
              >
                Xem lỗi chi tiết
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Guided Next-Step Banner */}
        {progress.submissions > 0 && progress.needsReview > 0 && tab === 'receive' ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-warn-line bg-warn-soft px-3.5 py-2.5 text-[12.5px] text-ink">
            <span className="flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0 text-warn" aria-hidden />
              <span>
                Có <strong className="font-semibold text-warn">{progress.needsReview} bài</strong> cần thầy/cô kiểm tra đáp án hoặc duyệt điểm tự luận.
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              {showMc ? (
                <button
                  type="button"
                  onClick={() => selectTab('mc')}
                  className="inline-flex h-7 items-center gap-1 rounded-sm border border-line bg-surface px-2.5 text-[12px] font-medium text-ink hover:bg-surface-2"
                >
                  Dò trắc nghiệm
                </button>
              ) : null}
              {showEssay ? (
                <button
                  type="button"
                  onClick={() => selectTab('essay')}
                  className="inline-flex h-7 items-center gap-1 rounded-sm bg-accent px-2.5 text-[12px] font-semibold text-white hover:bg-accent-hover"
                >
                  Chấm tự luận
                  <ArrowRight className="size-3" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => selectTab('scores')}
                  className="inline-flex h-7 items-center gap-1 rounded-sm bg-accent px-2.5 text-[12px] font-semibold text-white hover:bg-accent-hover"
                >
                  Duyệt bảng điểm
                  <ArrowRight className="size-3" />
                </button>
              )}
            </div>
          </div>
        ) : progress.submissions > 0 &&
          progress.confirmed === progress.submissions &&
          progress.needsReview === 0 &&
          progress.processing === 0 &&
          (progress.failed ?? 0) === 0 &&
          session.status === 'active' &&
          tab !== 'scores' ? (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-ok/30 bg-ok-soft px-3.5 py-2 text-[12.5px] text-ink">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="size-4 shrink-0 text-ok" aria-hidden />
              <span>Tất cả bài nhận được đã sẵn sàng. Chuyển sang Bảng điểm để chốt đợt và xuất file Excel/CSV.</span>
            </span>
            <button
              type="button"
              onClick={() => selectTab('scores')}
              className="inline-flex h-7 items-center gap-1 rounded-sm bg-ok px-2.5 text-[12px] font-semibold text-white"
            >
              Mở Bảng điểm →
            </button>
          </div>
        ) : null}

        {tab === 'receive' ? (
          <ReceiveTab
            session={session}
            submissions={submissions}
            locked={locked}
            onRefresh={() => void load(true)}
            onOpenTab={selectTab}
          />
        ) : null}
        {tab === 'mc' && showMc ? (
          <McTab session={session} submissions={submissions} locked={locked} onRefresh={() => void load(true)} />
        ) : null}
        {tab === 'essay' && showEssay ? (
          <EssayTab session={session} submissions={submissions} locked={locked} onRefresh={() => void load(true)} />
        ) : null}
        {tab === 'scores' ? (
          <ScoresTab session={session} submissions={submissions} locked={locked} onRefresh={() => void load(true)} />
        ) : null}
        {tab === 'stats' ? <StatsTab session={session} /> : null}
        {tab === 'settings' ? <SettingsTab session={session} /> : null}
      </div>

      <PairDialog sessionId={sessionId} open={pairOpen} onClose={() => setPairOpen(false)} />
    </AppFrame>
  );
}
