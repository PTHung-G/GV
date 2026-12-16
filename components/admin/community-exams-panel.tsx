'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Check, ExternalLink, Loader2, RefreshCw, X } from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { subjectLabel } from '@/lib/site';
import { cn } from '@/lib/utils';

type ModerationStatus = 'pending' | 'approved' | 'rejected';

type Submission = {
  id: string;
  slug: string;
  title: string;
  subject: string;
  grade: number;
  author: string;
  questionCount: number;
  durationMinutes: number;
  examStandard: string;
  status: ModerationStatus;
  rejectReason: string;
  createdAt: string;
};

const STATUS_TABS: Array<{ id: ModerationStatus; label: string }> = [
  { id: 'pending', label: 'Chờ duyệt' },
  { id: 'approved', label: 'Đã duyệt' },
  { id: 'rejected', label: 'Từ chối' },
];

export function CommunityExamsPanel({
  onBanner,
}: {
  onBanner: (banner: { kind: 'ok' | 'err'; text: string } | null) => void;
}) {
  const [status, setStatus] = useState<ModerationStatus>('pending');
  const [items, setItems] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reasons, setReasons] = useState<Record<string, string>>({});

  const load = useCallback(async (target: ModerationStatus) => {
    setLoading(true);
    try {
      const res = await fetch(basePath(`/api/community-exams?status=${target}`), {
        cache: 'no-store',
      });
      const data = (await res.json()) as { submissions?: Submission[]; error?: string };
      if (!res.ok) {
        onBanner({ kind: 'err', text: data.error || 'Không tải được danh sách đề cộng đồng.' });
        return;
      }
      setItems(Array.isArray(data.submissions) ? data.submissions : []);
    } catch {
      onBanner({ kind: 'err', text: 'Lỗi kết nối khi tải danh sách đề cộng đồng.' });
    } finally {
      setLoading(false);
    }
  }, [onBanner]);

  useEffect(() => {
    void load(status);
  }, [load, status]);

  const moderate = async (id: string, nextStatus: 'approved' | 'rejected') => {
    setBusyId(id);
    onBanner(null);
    try {
      const res = await fetch(basePath(`/api/community-exams/${encodeURIComponent(id)}/moderate`), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: nextStatus,
          reason: nextStatus === 'rejected' ? (reasons[id] ?? '').trim() : '',
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onBanner({ kind: 'err', text: data.error || 'Không cập nhật được trạng thái đề.' });
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== id));
      onBanner({
        kind: 'ok',
        text: nextStatus === 'approved' ? 'Đã duyệt và đăng đề lên kho cộng đồng.' : 'Đã từ chối đề gửi lên.',
      });
    } catch {
      onBanner({ kind: 'err', text: 'Lỗi kết nối khi duyệt đề.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="min-w-0 space-y-4 overflow-hidden rounded-lg border border-line bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-[16px] font-semibold text-ink">Duyệt kho đề cộng đồng</h2>
          <p className="text-[12.5px] text-ink-3">
            Xem và phê duyệt đề thi do giáo viên chia sẻ lên trang /exams.
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {STATUS_TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setStatus(t.id)}
              className={cn(
                'h-8 rounded-md border px-3 text-xs font-medium transition-colors',
                status === t.id
                  ? 'border-accent bg-accent text-white'
                  : 'border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink',
              )}
            >
              {t.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void load(status)}
            disabled={loading}
            aria-label="Tải lại"
            className="inline-flex size-8 items-center justify-center rounded-md border border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-50"
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-10 text-sm text-ink-3">
          <Loader2 className="mr-2 size-4 animate-spin" /> Đang tải…
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-md border border-dashed border-line bg-surface-2 py-10 text-center text-sm text-ink-3">
          Không có đề nào ở mục này.
        </div>
      ) : (
        <div className="divide-y divide-line rounded-md border border-line">
          {items.map((item) => {
            const busy = busyId === item.id;
            return (
              <div key={item.id} className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-ink">{item.title}</p>
                    {item.status === 'approved' ? (
                      <Link
                        href={`/exams/${item.slug}`}
                        target="_blank"
                        className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                      >
                        Mở trang <ExternalLink className="size-3" />
                      </Link>
                    ) : null}
                  </div>
                  <p className="text-xs text-ink-3">
                    {subjectLabel(item.subject)}
                    {item.grade > 0 ? ` · Lớp ${item.grade}` : ''}
                    {` · ${item.questionCount} câu`}
                    {item.durationMinutes ? ` · ${item.durationMinutes}p` : ''}
                    {item.examStandard ? ` · ${item.examStandard}` : ''}
                    {` · GV: ${item.author}`}
                    {item.createdAt ? ` · ${new Date(item.createdAt).toLocaleDateString('vi-VN')}` : ''}
                  </p>
                  {item.status === 'rejected' && item.rejectReason ? (
                    <p className="text-xs text-danger">Lý do: {item.rejectReason}</p>
                  ) : null}
                </div>

                {status !== 'approved' ? (
                  <div className="flex flex-col gap-2 sm:w-[280px] sm:shrink-0">
                    {status === 'pending' ? (
                      <input
                        type="text"
                        value={reasons[item.id] ?? ''}
                        onChange={(e) => setReasons((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        placeholder="Lý do từ chối (nếu từ chối)…"
                        className="h-8 rounded-md border border-line bg-surface px-2.5 text-xs text-ink outline-none focus:border-accent"
                      />
                    ) : null}
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void moderate(item.id, 'approved')}
                        className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-md bg-accent px-2.5 text-xs font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
                      >
                        <Check className="size-3.5" /> Duyệt
                      </button>
                      {status === 'pending' ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void moderate(item.id, 'rejected')}
                          className="inline-flex h-8 flex-1 items-center justify-center gap-1 rounded-md border border-danger/40 bg-surface px-2.5 text-xs font-semibold text-danger hover:bg-danger-soft disabled:opacity-50"
                        >
                          <X className="size-3.5" /> Từ chối
                        </button>
                      ) : null}
                    </div>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void moderate(item.id, 'rejected')}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md border border-line px-2.5 text-xs font-medium text-ink-2 hover:border-danger/40 hover:text-danger disabled:opacity-50"
                  >
                    <X className="size-3.5" /> Gỡ khỏi kho
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
