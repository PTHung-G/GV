'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ClipboardCheck, FileStack, FileText, Loader2, Search, Users } from 'lucide-react';
import { AppFrame } from '@/components/shell/app-frame';
import { ShellHeader } from '@/components/shell/app-shell';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/lib/auth-context';
import { basePath } from '@/lib/api-url';

type ReleaseItem = {
  id: string;
  title: string;
  sourceExamId: string;
  classId: string | null;
  className: string | null;
  createdAt: string;
  variantCount: number;
};

export default function ExamReleasesPage() {
  const { user, ready, openDialog } = useAuth();
  const [releases, setReleases] = useState<ReleaseItem[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!user) return;
    let active = true;
    setLoading(true);
    fetch(basePath('/api/exam-releases'), { cache: 'no-store' })
      .then(async (r) => {
        const d = (await r.json()) as { releases?: ReleaseItem[]; error?: string };
        if (!r.ok) throw new Error(d.error || 'Không tải được danh sách bộ mã đề.');
        if (active) setReleases(d.releases ?? []);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Không kết nối được máy chủ.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('vi');
    if (!q) return releases;
    return releases.filter((r) =>
      `${r.title} ${r.className ?? ''}`.toLocaleLowerCase('vi').includes(q),
    );
  }, [releases, query]);

  return (
    <AppFrame>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-surface-2">
        <ShellHeader
          title="Bộ mã đề & chấm lớp"
          subtitle="Quản lý các bộ đề đã trộn mã, phiếu in OMR và bảng điểm hợp nhất theo lớp"
          icon={<FileStack className="size-4" />}
          actions={
            <div className="flex items-center gap-1.5">
              <Link
                href="/grading"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface px-2.5 text-xs font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink"
              >
                <ClipboardCheck className="size-3.5 text-ink-3" aria-hidden />
                Đợt chấm đơn
              </Link>
              <Link
                href="/my-exams"
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent px-3 text-xs font-semibold text-white transition-colors hover:bg-accent-hover"
              >
                Chốt bộ mới từ Đề thi
              </Link>
            </div>
          }
        />
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
          {!ready ? (
            <div className="flex justify-center py-12">
              <Loader2 className="size-5 animate-spin text-ink-4" />
            </div>
          ) : !user ? (
            <section className="mx-auto max-w-md rounded-lg border border-line bg-surface p-8 text-center">
              <h1 className="text-lg font-semibold text-ink">Bộ mã đề &amp; bảng điểm lớp</h1>
              <p className="mt-2 text-sm text-ink-3">
                Đăng nhập để xem các bộ mã đề đã chốt và xuất bảng điểm hợp nhất cho từng lớp.
              </p>
              <Button variant="blue" className="mt-4" onClick={() => openDialog('Đăng nhập để mở bộ mã đề')}>
                Đăng nhập
              </Button>
            </section>
          ) : (
            <div className="mx-auto max-w-5xl space-y-4">
              {releases.length > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[13px] text-ink-3">
                    Tổng cộng <strong className="font-semibold text-ink">{releases.length}</strong> bộ mã đề đã chốt.
                  </p>
                  <div className="flex h-8.5 w-full items-center gap-2 rounded-md border border-line bg-surface px-2.5 sm:w-64">
                    <Search className="size-3.5 shrink-0 text-ink-4" aria-hidden />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Tìm bộ mã đề, lớp…"
                      aria-label="Tìm bộ mã đề"
                      className="min-w-0 flex-1 bg-transparent text-[12.5px] text-ink outline-none placeholder:text-ink-4"
                    />
                  </div>
                </div>
              ) : null}

              {error ? (
                <p role="alert" className="rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-sm text-danger">
                  {error}
                </p>
              ) : null}

              {loading ? (
                <div className="flex justify-center py-12">
                  <Loader2 className="size-5 animate-spin text-ink-4" />
                </div>
              ) : !releases.length ? (
                <div className="rounded-lg border border-dashed border-line-strong bg-surface p-10 text-center text-sm text-ink-3">
                  Chưa có bộ mã đề nào được chốt. Mở một đề trong{' '}
                  <Link href="/my-exams" className="font-medium text-accent underline">
                    Đề thi của tôi
                  </Link>{' '}
                  và bấm <b>Xuất đề</b> để trộn mã đề kèm phiếu tô OMR.
                </div>
              ) : filtered.length === 0 ? (
                <div className="rounded-lg border border-dashed border-line-strong bg-surface p-8 text-center text-sm text-ink-3">
                  Không tìm thấy bộ mã đề nào khớp từ khoá.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {filtered.map((rel) => (
                    <div
                      key={rel.id}
                      className="flex flex-col justify-between rounded-lg border border-line bg-surface p-4 transition-colors hover:border-line-strong"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            href={`/exam-releases/${rel.id}`}
                            className="text-[14.5px] font-semibold text-ink hover:text-accent"
                          >
                            {rel.title}
                          </Link>
                          <span className="shrink-0 rounded-sm bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
                            {rel.variantCount} mã đề
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap items-center gap-2.5 text-xs text-ink-3">
                          <span>{new Date(rel.createdAt).toLocaleString('vi-VN')}</span>
                          {rel.className ? (
                            <span className="inline-flex items-center gap-1 rounded-sm bg-surface-2 px-1.5 py-0.5 text-ink-2">
                              <Users className="size-3" />
                              Lớp {rel.className}
                            </span>
                          ) : null}
                        </div>
                      </div>

                      <div className="mt-3.5 flex items-center justify-between border-t border-surface-3 pt-2.5 text-xs">
                        {rel.sourceExamId ? (
                          <Link
                            href={`/doc/${encodeURIComponent(rel.sourceExamId)}`}
                            className="inline-flex items-center gap-1 text-ink-3 hover:text-ink"
                          >
                            <FileText className="size-3.5" aria-hidden />
                            Đề nguồn
                          </Link>
                        ) : (
                          <span />
                        )}
                        <Link
                          href={`/exam-releases/${rel.id}`}
                          className="inline-flex items-center gap-1 font-semibold text-accent hover:underline"
                        >
                          In phiếu &amp; chấm lớp
                          <ArrowRight className="size-3.5" aria-hidden />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </AppFrame>
  );
}
