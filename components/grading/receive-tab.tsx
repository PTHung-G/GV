'use client';

/**
 * Receiving student papers.
 *
 * Supports multi-photo upload & drag-and-drop, student roster assignment,
 * status filtering, and direct jump into MC / Essay review.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRight, ImagePlus, Loader2, RefreshCcw, Trash2, Upload } from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  STATUS_LABELS,
  formatMark,
  gradingApi,
  GradingApiError,
  pageUrl,
  type SessionDetail,
  type SubmissionSummary,
} from '@/lib/grading-client';
import { OmrInspector } from './omr-inspector';
import {
  describeOmr,
  readBestSheetFromFiles,
  readBestSheetFromSources,
  warpSheetFileIfDetected,
} from '@/lib/grading/omr-browser';
import { shrinkForUpload } from '@/lib/image-client';
import type { GradingTabId } from './workspace';

type PaperFilter = 'all' | 'attention' | 'confirmed';

function extractFailureReasons(flags: string[] | undefined): string[] {
  if (!Array.isArray(flags)) return [];
  const reasons: string[] = [];
  for (const flag of flags) {
    if (flag.startsWith('grading-failed:')) {
      const msg = flag.slice('grading-failed:'.length).trim();
      if (msg && !reasons.includes(msg)) reasons.push(msg);
    }
  }
  return reasons;
}

const MAX_PDF_UPLOAD_PAGES = 60;

async function expandInputFiles(rawFiles: File[]): Promise<{ images: File[]; notes: string[] }> {
  const images: File[] = [];
  const notes: string[] = [];
  for (const file of rawFiles) {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (isPdf) {
      const pdfjs = await import('pdfjs-dist');
      pdfjs.GlobalWorkerOptions.workerSrc = basePath('/pdf.worker.min.mjs');
      const ab = await file.arrayBuffer();
      const pdf = await pdfjs.getDocument({ data: new Uint8Array(ab) }).promise;
      const total = Math.min(pdf.numPages, MAX_PDF_UPLOAD_PAGES);
      if (pdf.numPages > MAX_PDF_UPLOAD_PAGES) {
        notes.push(`Tệp "${file.name}" có ${pdf.numPages} trang — chỉ xử lý ${MAX_PDF_UPLOAD_PAGES} trang đầu.`);
      }
      const stem = file.name.replace(/\.pdf$/i, '') || 'scan';
      for (let i = 1; i <= total; i += 1) {
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 2.0 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9),
        );
        if (blob) {
          images.push(new File([blob], `${stem}-tr${i}.jpg`, { type: 'image/jpeg' }));
        }
      }
    } else if (file.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(file.name)) {
      images.push(file);
    }
  }
  return { images, notes };
}

export function ReceiveTab({
  session,
  submissions,
  locked = false,
  onRefresh,
  onOpenTab,
}: {
  session: SessionDetail;
  submissions: SubmissionSummary[];
  locked?: boolean;
  onRefresh: () => void;
  onOpenTab?: (tab: GradingTabId) => void;
}) {
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [dragging, setDragging] = useState(false);
  const [filter, setFilter] = useState<PaperFilter>('all');
  const [uploadMode, setUploadMode] = useState<'single' | 'split'>(() =>
    session.mode === 'mc-only' && session.sheetMode === 'template' ? 'split' : 'single',
  );
  const [uploadProgress, setUploadProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [failedUploads, setFailedUploads] = useState<Array<{ id: string; label: string; files: File[]; reason: string }>>([]);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const batchInput = useRef<HTMLInputElement>(null);
  const [inspect, setInspect] = useState<{ url: string; title: string } | null>(null);
  const [roster, setRoster] = useState<Array<{ id: string; code: string | null; name: string }>>([]);

  useEffect(() => {
    if (!session.classId) {
      setRoster([]);
      return;
    }
    let active = true;
    gradingApi
      .get<{ students: Array<{ id: string; code: string | null; name: string }> }>(
        `/api/classes?classId=${encodeURIComponent(session.classId)}`,
      )
      .then((d) => {
        if (active) setRoster(d.students ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [session.classId]);

  async function assignStudent(
    submissionId: string,
    identity: { studentId?: string | null; studentName?: string | null; studentCode?: string | null },
  ) {
    setBusy(submissionId);
    setError('');
    try {
      await gradingApi.patch(`/api/grading/submissions/${submissionId}`, { identity });
      onRefresh();
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không cập nhật được tên học sinh.');
    } finally {
      setBusy('');
    }
  }

  async function uploadSingleGroup(fileList: File[], collected: string[]) {
    const created = await gradingApi.post<{ submission: SubmissionSummary }>(
      `/api/grading/sessions/${session.id}/submissions`,
      {},
    );
    for (const file of fileList) {
      const prepared =
        session.sheetTemplate && session.mode !== 'essay-only'
          ? await warpSheetFileIfDetected(file, session.sheetTemplate)
          : file;
      const form = new FormData();
      form.append('file', await shrinkForUpload(prepared));
      const result = await gradingApi.postForm<{ warnings: string[] }>(
        `/api/grading/submissions/${created.submission.id}/pages`,
        form,
      );
      collected.push(...(result.warnings ?? []));
    }

    if (session.sheetTemplate && session.mode !== 'essay-only' && fileList.length > 0) {
      const result = await readBestSheetFromFiles(fileList, session.sheetTemplate);
      if (result) {
        if (result.quality.anchorsFound && result.answers.length > 0) {
          await gradingApi.post(`/api/grading/submissions/${created.submission.id}/omr`, {
            answers: result.answers,
            qr: result.qr,
            sbd: result.sbd?.code ?? null,
            warnings: result.quality.warnings,
          });
        }
        const omrNote = describeOmr(result);
        if (omrNote) collected.push(omrNote);
      } else {
        collected.push('Không đọc được phiếu trên thiết bị.');
      }
    }

    await gradingApi.post(`/api/grading/submissions/${created.submission.id}/complete`);
  }

  async function uploadBatch(files: FileList | File[], modeOverride?: 'single' | 'split') {
    if (locked) return;
    const rawList = Array.from(files);
    if (rawList.length === 0) return;
    setBusy('new');
    setError('');
    setWarnings([]);
    const collected: string[] = [];
    const failed: Array<{ id: string; label: string; files: File[]; reason: string }> = [];
    try {
      setUploadProgress({ done: 0, total: rawList.length, label: 'Đang chuẩn bị tệp…' });
      const { images, notes } = await expandInputFiles(rawList);
      collected.push(...notes);
      if (images.length === 0) {
        setError('Vui lòng chọn tệp ảnh (JPG, PNG, WebP) hoặc PDF.');
        return;
      }
      const mode = modeOverride ?? uploadMode;
      const groups = mode === 'split' ? images.map((f) => [f]) : [images];
      setUploadProgress({ done: 0, total: groups.length, label: `0/${groups.length} bài` });
      for (let i = 0; i < groups.length; i += 1) {
        const group = groups[i];
        const label = group.length === 1 ? group[0].name : `${group.length} trang (${group[0].name})`;
        setUploadProgress({ done: i, total: groups.length, label: `Đang tải ${i + 1}/${groups.length}: ${label}` });
        try {
          await uploadSingleGroup(group, collected);
        } catch (err) {
          failed.push({
            id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
            label,
            files: group,
            reason: err instanceof GradingApiError ? err.message : 'Không tải được bài này.',
          });
        }
      }
      setUploadProgress({ done: groups.length, total: groups.length, label: 'Hoàn tất' });
      if (collected.length > 0) setWarnings(collected.slice(0, 12));
      if (failed.length > 0) {
        setFailedUploads((prev) => [...prev, ...failed]);
        setError(`Có ${failed.length}/${groups.length} mục tải lên bị lỗi. Bạn có thể bấm “Thử lại” bên dưới.`);
      }
      onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tải được tệp lên.');
    } finally {
      setBusy('');
      setUploadProgress(null);
      if (batchInput.current) batchInput.current.value = '';
    }
  }

  async function addPages(submission: SubmissionSummary, files: FileList) {
    const fileList = Array.from(files).filter(
      (f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp)$/i.test(f.name),
    );
    if (fileList.length === 0) return;
    setBusy(submission.id);
    setError('');
    setWarnings([]);
    try {
      const collected: string[] = [];
      for (const file of fileList) {
        const form = new FormData();
        form.append('file', await shrinkForUpload(file));
        const res = await gradingApi.postForm<{ warnings?: string[] }>(
          `/api/grading/submissions/${submission.id}/pages`,
          form,
        );
        collected.push(...(res.warnings ?? []));
      }

      // Adding a page clears previous mc_answers server-side to prevent drift,
      // so re-run OMR across both existing and newly added pages before completing.
      if (session.sheetTemplate && session.mode !== 'essay-only') {
        const existingUrls = submission.pages.map((p) => pageUrl(p.id));
        const result = await readBestSheetFromSources([...fileList, ...existingUrls], session.sheetTemplate);
        if (result) {
          if (result.quality.anchorsFound && result.answers.length > 0) {
            await gradingApi.post(`/api/grading/submissions/${submission.id}/omr`, {
              answers: result.answers,
              qr: result.qr,
              sbd: result.sbd?.code ?? null,
              warnings: result.quality.warnings,
            });
          }
          const note = describeOmr(result);
          if (note) collected.push(note);
        } else {
          collected.push('Không đọc được phiếu OMR trên thiết bị.');
        }
      }

      await gradingApi.post(`/api/grading/submissions/${submission.id}/complete`);
      if (collected.length > 0) setWarnings(collected);
      onRefresh();
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không thêm được trang.');
    } finally {
      setBusy('');
    }
  }

  async function remove(submissionId: string) {
    setBusy(submissionId);
    setError('');
    try {
      await gradingApi.remove(`/api/grading/submissions/${submissionId}`);
      onRefresh();
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không xoá được bài.');
    } finally {
      setBusy('');
    }
  }

  async function regrade(submission: SubmissionSummary) {
    if (locked) return;
    const submissionId = submission.id;
    setBusy(submissionId);
    setError('');
    try {
      if (session.mode !== 'essay-only' && session.sheetMode === 'template' && session.sheetTemplate && submission.pages.length > 0) {
        const urls = submission.pages.map((p) => pageUrl(p.id));
        const result = await readBestSheetFromSources(urls, session.sheetTemplate);
        if (result && result.quality.anchorsFound && result.answers.length > 0) {
          await gradingApi.post(`/api/grading/submissions/${submissionId}/omr`, {
            answers: result.answers,
            qr: result.qr,
            sbd: result.sbd?.code ?? null,
            warnings: result.quality.warnings,
          });
          setWarnings([describeOmr(result)].filter(Boolean));
        } else {
          setWarnings([result ? describeOmr(result) : 'Không đọc lại được phiếu OMR trên thiết bị — hãy kiểm tra 4 góc neo.']);
        }
        try {
          await gradingApi.post(`/api/grading/submissions/${submissionId}/complete`);
        } catch (err) {
          if (!(err instanceof GradingApiError) || err.status !== 409) throw err;
        }
      } else {
        try {
          await gradingApi.post(`/api/grading/submissions/${submissionId}/complete`);
        } catch (err) {
          if (!(err instanceof GradingApiError) || err.status !== 409) throw err;
        }
        if (session.mode !== 'essay-only') {
          await gradingApi.patch(`/api/grading/submissions/${submissionId}`, { regrade: 'mc' });
        }
      }
      if (session.mode !== 'mc-only') {
        await gradingApi.patch(`/api/grading/submissions/${submissionId}`, { regrade: 'essay' });
      }
      onRefresh();
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không chấm lại được.');
    } finally {
      setBusy('');
    }
  }

  const attentionCount = useMemo(
    () =>
      submissions.filter(
        (s) => s.status === 'needs-review' || s.identityStatus !== 'verified',
      ).length,
    [submissions],
  );
  const confirmedCount = useMemo(
    () => submissions.filter((s) => s.status === 'confirmed').length,
    [submissions],
  );

  const visibleSubmissions = useMemo(() => {
    if (filter === 'attention') {
      return submissions.filter((s) => s.status === 'needs-review' || s.identityStatus !== 'verified');
    }
    if (filter === 'confirmed') {
      return submissions.filter((s) => s.status === 'confirmed');
    }
    return submissions;
  }, [submissions, filter]);

  return (
    <div>
      {/* Drag-and-Drop + Primary Upload Bar */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          if (!locked && e.dataTransfer.files?.length) void uploadBatch(e.dataTransfer.files);
        }}
        className={cn(
          'flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3.5 transition-colors',
          dragging && !locked ? 'border-accent bg-accent-soft' : 'border-line bg-surface',
        )}
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={batchInput}
            type="file"
            accept="image/*,application/pdf,.pdf"
            multiple
            disabled={locked}
            className="hidden"
            onChange={(event) => event.target.files && void uploadBatch(event.target.files)}
          />
          <Button variant="blue" onClick={() => batchInput.current?.click()} disabled={locked || busy === 'new'}>
            {busy === 'new' ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
            Tải ảnh / PDF
          </Button>
          <div className="inline-flex rounded-md border border-line bg-surface-2 p-0.5 text-[11.5px]">
            <button
              type="button"
              disabled={locked || busy === 'new'}
              onClick={() => setUploadMode('split')}
              className={cn(
                'rounded-sm px-2 py-1 font-medium transition-colors',
                uploadMode === 'split' ? 'bg-surface text-ink shadow-[var(--shadow-xs)]' : 'text-ink-3 hover:text-ink',
              )}
            >
              Mỗi ảnh/trang = 1 bài
            </button>
            <button
              type="button"
              disabled={locked || busy === 'new'}
              onClick={() => setUploadMode('single')}
              className={cn(
                'rounded-sm px-2 py-1 font-medium transition-colors',
                uploadMode === 'single' ? 'bg-surface text-ink shadow-[var(--shadow-xs)]' : 'text-ink-3 hover:text-ink',
              )}
            >
              Gộp thành 1 bài
            </button>
          </div>
          <span className="text-[12px] text-ink-3">
            Hỗ trợ kéo thả ảnh hoặc tệp PDF máy scan nhiều trang.
          </span>
        </div>

        {submissions.length > 0 ? (
          <div className="inline-flex rounded-md border border-line bg-surface-2 p-0.5 text-[11.5px]">
            {(
              [
                ['all', `Tất cả (${submissions.length})`],
                ['attention', `Cần xem (${attentionCount})`],
                ['confirmed', `Đã duyệt (${confirmedCount})`],
              ] as Array<[PaperFilter, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setFilter(id)}
                className={cn(
                  'rounded-sm px-2 py-1 font-medium transition-colors',
                  filter === id ? 'bg-surface text-ink shadow-[var(--shadow-xs)]' : 'text-ink-3 hover:text-ink',
                )}
              >
                {label}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {uploadProgress ? (
        <div className="mt-3 rounded-md border border-line bg-surface px-3.5 py-2.5">
          <div className="flex items-center justify-between text-[12px] text-ink-2">
            <span className="truncate">{uploadProgress.label}</span>
            <span className="ml-2 font-mono tabular-nums text-ink-4">
              {uploadProgress.done}/{uploadProgress.total}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-3">
            <div
              className="h-full rounded-full bg-accent transition-[width]"
              style={{ width: `${uploadProgress.total > 0 ? Math.round((uploadProgress.done / uploadProgress.total) * 100) : 0}%` }}
            />
          </div>
        </div>
      ) : null}

      {error ? (
        <div className="mt-4 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-[13px] text-warn">
          {error}
        </div>
      ) : null}

      {failedUploads.length > 0 ? (
        <div className="mt-3 space-y-1.5 rounded-md border border-danger/35 bg-danger-soft px-3 py-2 text-[12px] text-danger">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Mục tải lên lỗi ({failedUploads.length})</span>
            <button
              type="button"
              onClick={() => setFailedUploads([])}
              className="text-[11px] underline"
            >
              Ẩn
            </button>
          </div>
          {failedUploads.map((item) => (
            <div key={item.id} className="flex items-center justify-between gap-2">
              <span className="truncate">
                {item.label}: {item.reason}
              </span>
              <button
                type="button"
                disabled={busy === 'new'}
                onClick={() => {
                  setFailedUploads((prev) => prev.filter((x) => x.id !== item.id));
                  void uploadBatch(item.files, 'single');
                }}
                className="shrink-0 rounded-sm border border-danger/40 bg-surface px-2 py-0.5 text-[11px] font-medium text-danger hover:bg-danger hover:text-white"
              >
                Thử lại
              </button>
            </div>
          ))}
        </div>
      ) : null}

      {warnings.length > 0 ? (
        <div className="mt-4 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-[13px] text-warn">
          {warnings.map((warning) => (
            <p key={warning}>{warning}</p>
          ))}
        </div>
      ) : null}

      {submissions.length === 0 ? (
        <div className="mt-6 rounded-lg border border-dashed border-line-strong bg-surface p-12 text-center">
          <ImagePlus className="mx-auto size-8 text-ink-4" />
          <p className="mt-3 text-[14px] font-medium text-ink">Chưa nhận được bài nào</p>
          <p className="mt-1 text-[13px] text-ink-3">
            Kéo thả ảnh bài làm vào khung trên, hoặc bấm “Quét bằng điện thoại” ở góc phải để chụp trực tiếp.
          </p>
        </div>
      ) : visibleSubmissions.length === 0 ? (
        <p className="py-10 text-center text-[13px] text-ink-4">Không có bài nào trong bộ lọc này.</p>
      ) : (
        <div className="mt-4 space-y-3">
          {visibleSubmissions.map((submission) => {
            const failureReasons = extractFailureReasons(submission.flags);
            const hasFailure =
              submission.mcStatus === 'failed' ||
              submission.essayStatus === 'failed' ||
              failureReasons.length > 0;
            return (
            <div
              key={submission.id}
              className={cn(
                'rounded-lg border bg-surface p-3.5',
                hasFailure ? 'border-danger/45' : 'border-line',
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-semibold text-ink">
                  {submission.studentName || submission.label || 'Bài chưa gán'}
                </span>
                {submission.studentCode ? (
                  <span className="rounded-sm bg-surface-2 px-1.5 py-0.5 font-mono text-[11.5px] text-ink-3">
                    {submission.studentCode}
                  </span>
                ) : null}
                <span
                  className={cn(
                    'rounded-sm px-1.5 py-0.5 text-[11.5px] font-medium',
                    submission.status === 'confirmed'
                      ? 'bg-ok-soft text-ok'
                      : submission.status === 'needs-review'
                        ? 'bg-warn-soft text-warn'
                        : 'bg-surface-3 text-ink-2',
                  )}
                >
                  {STATUS_LABELS[submission.status] ?? submission.status}
                </span>
                {hasFailure ? (
                  <span className="inline-flex items-center gap-1 rounded-sm bg-danger-soft px-1.5 py-0.5 text-[11.5px] font-semibold text-danger">
                    <AlertCircle className="size-3" aria-hidden />
                    Chấm AI lỗi
                  </span>
                ) : null}
                {submission.identityStatus === 'suggested' ? (
                  <span className="inline-flex items-center gap-1 rounded-sm bg-warn-soft px-1.5 py-0.5 text-[11.5px] text-warn">
                    Tên do máy đọc, cần xác nhận
                    {submission.studentName ? (
                      <button
                        type="button"
                        onClick={() =>
                          void assignStudent(submission.id, {
                            studentName: submission.studentName,
                            studentCode: submission.studentCode,
                          })
                        }
                        className="ml-1 font-semibold underline"
                      >
                        Xác nhận
                      </button>
                    ) : null}
                  </span>
                ) : null}
                {roster.length > 0 ? (
                  <select
                    aria-label={`Gán học sinh cho ${submission.label || 'bài'}`}
                    value={submission.studentId ?? ''}
                    disabled={locked || busy === submission.id}
                    onChange={(e) => {
                      const studentId = e.target.value;
                      if (studentId) void assignStudent(submission.id, { studentId });
                    }}
                    className="h-7 rounded-sm border border-line-strong bg-surface-2 px-2 text-[11.5px] text-ink"
                  >
                    <option value="">Gán học sinh…</option>
                    {roster.map((st) => (
                      <option key={st.id} value={st.id}>
                        {st.code ? `${st.code} · ` : ''}
                        {st.name}
                      </option>
                    ))}
                  </select>
                ) : null}
                <span className="text-[12px] text-ink-4">{submission.pageCount} trang</span>
                {submission.totalScore !== null ? (
                  <span className="rounded-sm bg-surface-2 px-2 py-0.5 text-[12.5px] font-semibold text-ink">
                    Tổng {formatMark(submission.totalScore)}đ
                  </span>
                ) : null}

                <div className="ml-auto flex flex-wrap items-center gap-1.5">
                  {onOpenTab && submission.status !== 'processing' ? (
                    <button
                      type="button"
                      onClick={() => onOpenTab(session.mode !== 'mc-only' ? 'essay' : 'mc')}
                      className="inline-flex h-8 items-center gap-1 rounded-md border border-line bg-surface-2 px-2.5 text-[12px] font-medium text-accent transition-colors hover:border-accent hover:bg-accent-soft"
                    >
                      Xem chấm
                      <ArrowRight className="size-3" />
                    </button>
                  ) : null}
                  <label className={locked ? 'pointer-events-none opacity-50' : 'cursor-pointer'}>
                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      disabled={locked}
                      className="hidden"
                      onChange={(event) => event.target.files && void addPages(submission, event.target.files)}
                    />
                    <span className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line bg-surface-2 px-2.5 text-[12px] font-medium text-ink-2 transition-colors hover:bg-surface-3 hover:text-ink">
                      <ImagePlus className="size-3.5" />
                      Thêm trang
                    </span>
                  </label>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => void regrade(submission)}
                    disabled={locked || busy === submission.id}
                  >
                    {busy === submission.id ? (
                      <Loader2 className="size-3.5 animate-spin" />
                    ) : (
                      <RefreshCcw className="size-3.5" />
                    )}
                    Chấm lại
                  </Button>
                  {confirmDeleteId === submission.id ? (
                    <span className="ml-1 inline-flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busy === submission.id}
                        onClick={() => {
                          setConfirmDeleteId(null);
                          void remove(submission.id);
                        }}
                        className="inline-flex h-7 items-center rounded-sm bg-danger px-2 text-[11.5px] font-medium text-white hover:opacity-90"
                      >
                        Xoá
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="inline-flex h-7 items-center rounded-sm border border-line bg-surface px-2 text-[11.5px] text-ink-2 hover:bg-surface-2"
                      >
                        Huỷ
                      </button>
                    </span>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={locked || busy === submission.id}
                      onClick={() => setConfirmDeleteId(submission.id)}
                      aria-label="Xoá bài"
                      className="ml-1"
                    >
                      <Trash2 className="size-3.5 text-danger" />
                    </Button>
                  )}
                </div>
              </div>

              {hasFailure ? (
                <div className="mt-2.5 flex items-start gap-2 rounded-md border border-danger/30 bg-danger-soft px-3 py-2 text-[12px] text-danger">
                  <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="font-semibold">
                      Không thể chấm tự động bằng AI
                      {submission.mcStatus === 'failed' && submission.essayStatus === 'failed'
                        ? ' (Trắc nghiệm & Tự luận)'
                        : submission.mcStatus === 'failed'
                          ? ' (Phần Trắc nghiệm)'
                          : submission.essayStatus === 'failed'
                            ? ' (Phần Tự luận)'
                            : ''}
                      :
                    </p>
                    {failureReasons.length > 0 ? (
                      failureReasons.map((reason) => (
                        <p key={reason} className="break-words">
                          {reason}
                        </p>
                      ))
                    ) : (
                      <p>Vui lòng kiểm tra chất lượng ảnh, số dư credit hoặc kết nối AI rồi bấm “Chấm lại”.</p>
                    )}
                  </div>
                </div>
              ) : null}

              {submission.pages.length > 0 ? (
                <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                  {submission.pages.map((page) => (
                    <button
                      key={page.id}
                      type="button"
                      onClick={() =>
                        setInspect({
                          url: pageUrl(page.id),
                          title: `${submission.studentName || submission.label || 'Bài chưa gán'} · trang ${page.pageIndex + 1}`,
                        })
                      }
                      title="Xem máy đọc trang này"
                      className="group relative shrink-0"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={pageUrl(page.id)}
                        alt={`Trang ${page.pageIndex + 1}`}
                        className="h-24 w-auto rounded-sm border border-line object-cover group-hover:border-accent"
                      />
                      <span className="absolute inset-0 flex items-center justify-center rounded-sm bg-ink/55 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100">
                        Xem máy đọc
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            );
          })}
        </div>
      )}

      {inspect && session.sheetTemplate ? (
        <OmrInspector
          imageUrl={inspect.url}
          template={session.sheetTemplate}
          title={inspect.title}
          onClose={() => setInspect(null)}
        />
      ) : inspect ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={inspect.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setInspect(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setInspect(null);
          }}
        >
          <div className="flex max-h-[90vh] max-w-4xl flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-xl">
            <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
              <p className="text-[13.5px] font-semibold text-ink">{inspect.title}</p>
              <button
                type="button"
                onClick={() => setInspect(null)}
                className="rounded-sm bg-surface-2 px-2.5 py-1 text-[12px] font-medium text-ink hover:bg-surface-3"
              >
                Đóng
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-auto bg-surface-2 p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={inspect.url} alt={inspect.title} className="mx-auto max-h-[75vh] rounded-sm border border-line bg-surface" />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
