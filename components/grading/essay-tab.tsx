'use client';

/**
 * Reviewing essay answers.
 *
 * Shows the student's scanned paper alongside the frozen rubric steps, quoted AI evidence,
 * 1-click quick mark chips (0 / ½ / Đủ), and rapid paper-to-paper navigation.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  Maximize2,
  RotateCw,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { renderMathInHtml } from '@/lib/math';
import { cn } from '@/lib/utils';
import {
  formatMark,
  gradingApi,
  GradingApiError,
  pageUrl,
  type SessionDetail,
  type SubmissionSummary,
} from '@/lib/grading-client';

function escapeHtmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function MathInline({ text, className }: { text: string; className?: string }) {
  const html = useMemo(() => {
    const escaped = escapeHtmlText(text).replace(/\r?\n/g, '<br />');
    return /\$|\\\[|\\\(|\\begin\{/.test(text) ? renderMathInHtml(escaped) : escaped;
  }, [text]);
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

function extractFailureReasons(flags: string[] | undefined): string[] {
  if (!Array.isArray(flags)) return [];
  const out: string[] = [];
  for (const f of flags) {
    if (f.startsWith('grading-failed:')) {
      const msg = f.slice('grading-failed:'.length).trim();
      if (msg && !out.includes(msg)) out.push(msg);
    }
  }
  return out;
}

type EssayRow = {
  submissionId: string;
  questionNo: number;
  criterionKey: string;
  maxPoints: number;
  aiPoints: number | null;
  finalPoints: number | null;
  evidence: string | null;
  confidence: number | null;
  flags: string[];
  source: string;
};

function halfMark(points: number): number {
  return Math.round((points / 2) * 100) / 100;
}

export function EssayTab({
  session,
  submissions,
  onRefresh,
}: {
  session: SessionDetail;
  submissions: SubmissionSummary[];
  onRefresh: () => void;
}) {
  const [rows, setRows] = useState<EssayRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState('');
  const [activeId, setActiveId] = useState<string | null>(null);
  const [view, setView] = useState<'paper' | 'question'>('paper');
  const [questionNo, setQuestionNo] = useState<number | null>(null);
  const [rotations, setRotations] = useState<Record<string, number>>({});
  const [lightbox, setLightbox] = useState<{ url: string; title: string; pageId: string; zoom: number } | null>(null);

  const rotatePage = (pageId: string) => {
    setRotations((prev) => ({ ...prev, [pageId]: ((prev[pageId] ?? 0) + 90) % 360 }));
  };

  useEffect(() => {
    if (!lightbox) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightbox(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightbox]);

  const essayQuestions = session.rubric.questions.filter((question) => question.type === 'essay');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await gradingApi.get<{ essay: EssayRow[] }>(`/api/grading/sessions/${session.id}/review`);
      setRows(data.essay);
      setError('');
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không tải được điểm tự luận.');
    } finally {
      setLoading(false);
    }
  }, [session.id]);

  useEffect(() => {
    void load();
  }, [load, submissions]);

  useEffect(() => {
    if (!activeId && submissions.length > 0) setActiveId(submissions[0].id);
  }, [submissions, activeId]);

  const activeIndex = submissions.findIndex((s) => s.id === activeId);
  const active = activeIndex >= 0 ? submissions[activeIndex] : null;

  async function saveMark(row: EssayRow, value: string) {
    const key = `${row.submissionId}:${row.questionNo}:${row.criterionKey}`;
    setSaving(key);
    try {
      const parsed = value.trim() === '' ? null : Number(value.replace(',', '.'));
      await gradingApi.patch(`/api/grading/submissions/${row.submissionId}`, {
        essay: [{ questionNo: row.questionNo, criterionKey: row.criterionKey, finalPoints: parsed }],
      });
      onRefresh();
      void load();
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không lưu được điểm.');
    } finally {
      setSaving('');
    }
  }

  async function confirm(submissionId: string, advanceNext = false) {
    setSaving(submissionId);
    try {
      await gradingApi.patch(`/api/grading/submissions/${submissionId}`, { confirm: true });
      onRefresh();
      void load();
      if (advanceNext && activeIndex >= 0 && activeIndex + 1 < submissions.length) {
        setActiveId(submissions[activeIndex + 1].id);
      }
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không xác nhận được bài.');
    } finally {
      setSaving('');
    }
  }

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-5 animate-spin text-ink-4" />
      </div>
    );
  }

  if (submissions.length === 0) {
    return <p className="py-12 text-center text-[13.5px] text-ink-4">Chưa có bài nào để chấm.</p>;
  }

  return (
    <div>
      {error ? (
        <div className="mb-3 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-[13px] text-warn">
          {error}
        </div>
      ) : null}

      <div className="mt-1 flex flex-wrap items-center gap-2">
        <div className="inline-flex rounded-md border border-line bg-surface p-0.5">
          <button
            type="button"
            onClick={() => setView('paper')}
            className={cn(
              'rounded-sm px-2.5 py-1 text-[12.5px] font-medium transition-colors',
              view === 'paper' ? 'bg-accent text-white' : 'text-ink-3 hover:text-ink',
            )}
          >
            Từng bài
          </button>
          <button
            type="button"
            onClick={() => {
              setView('question');
              if (questionNo === null && essayQuestions[0]) setQuestionNo(essayQuestions[0].no);
            }}
            className={cn(
              'rounded-sm px-2.5 py-1 text-[12.5px] font-medium transition-colors',
              view === 'question' ? 'bg-accent text-white' : 'text-ink-3 hover:text-ink',
            )}
          >
            Theo câu cho cả lớp
          </button>
        </div>

        {view === 'question' ? (
          <span className="flex flex-wrap items-center gap-1">
            {essayQuestions.map((question) => (
              <button
                key={question.no}
                type="button"
                onClick={() => setQuestionNo(question.no)}
                className={cn(
                  'rounded-sm px-2.5 py-1 text-[12px] font-medium transition-colors',
                  questionNo === question.no ? 'bg-ink text-surface' : 'bg-surface-2 text-ink-2 hover:bg-surface-3',
                )}
              >
                Câu {question.no}
              </button>
            ))}
          </span>
        ) : null}
      </div>

      {/* Student Selector Strip */}
      <div className={`mt-3 flex gap-2 overflow-x-auto pb-2 ${view === 'paper' ? '' : 'hidden'}`}>
        {submissions.map((submission) => (
          <button
            key={submission.id}
            type="button"
            onClick={() => setActiveId(submission.id)}
            className={cn(
              'shrink-0 rounded-md border px-2.5 py-1.5 text-[12.5px] transition-colors',
              submission.id === activeId
                ? 'border-accent bg-accent-soft font-medium text-ink'
                : 'border-line bg-surface text-ink-2 hover:bg-surface-2',
            )}
          >
            <span>{submission.studentName || submission.label}</span>
            <span
              className={cn(
                'ml-1.5 tabular-nums',
                submission.status === 'confirmed' ? 'text-ok' : 'text-ink-4',
              )}
            >
              {formatMark(submission.essayScore)}
            </span>
          </button>
        ))}
      </div>

      {view === 'paper' && active ? (
        <div className="mt-3 grid gap-4 xl:grid-cols-[290px_minmax(0,1fr)]">
          <div>
            <div className="max-h-[520px] space-y-2.5 overflow-y-auto rounded-lg border border-line bg-surface-2 p-2">
              {active.pages.length === 0 ? (
                <p className="py-12 text-center text-[12px] text-ink-4">Bài này chưa có ảnh trang làm bài.</p>
              ) : (
                active.pages.map((page) => {
                  const deg = rotations[page.id] ?? 0;
                  const title = `${active.studentName || active.label || 'Bài'} · Trang ${page.pageIndex + 1}`;
                  return (
                    <div key={page.id} className="overflow-hidden rounded-sm border border-line bg-surface">
                      <div className="flex items-center justify-between border-b border-line bg-surface-2 px-2 py-1 text-[11px] text-ink-3">
                        <span>Trang {page.pageIndex + 1}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => rotatePage(page.id)}
                            title="Xoay ảnh 90°"
                            aria-label={`Xoay trang ${page.pageIndex + 1}`}
                            className="inline-flex h-6 items-center gap-1 rounded-sm px-1.5 text-ink-2 hover:bg-surface-3 hover:text-ink"
                          >
                            <RotateCw className="size-3" />
                            Xoay
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setLightbox({ url: pageUrl(page.id), title, pageId: page.id, zoom: 1 })
                            }
                            title="Phóng to toàn màn hình"
                            aria-label={`Phóng to trang ${page.pageIndex + 1}`}
                            className="inline-flex h-6 items-center gap-1 rounded-sm px-1.5 text-accent hover:bg-accent-soft"
                          >
                            <Maximize2 className="size-3" />
                            Phóng to
                          </button>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setLightbox({ url: pageUrl(page.id), title, pageId: page.id, zoom: 1 })
                        }
                        className="block w-full overflow-hidden p-1 text-left"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={pageUrl(page.id)}
                          alt={`Trang ${page.pageIndex + 1}`}
                          style={deg ? { transform: `rotate(${deg}deg)` } : undefined}
                          className="w-full rounded-sm transition-transform"
                        />
                      </button>
                    </div>
                  );
                })
              )}
            </div>

            <div className="mt-2.5 space-y-1.5">
              {error ? (
                <div
                  role="alert"
                  className="flex items-start gap-1.5 rounded-md border border-danger/35 bg-danger-soft px-2.5 py-2 text-[12px] text-danger"
                >
                  <AlertCircle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                  <span>{error}</span>
                </div>
              ) : null}
              <Button
                variant={active.status === 'confirmed' ? 'outline' : 'blue'}
                className="w-full"
                onClick={() => void confirm(active.id, false)}
                disabled={saving === active.id || active.status === 'confirmed'}
              >
                {saving === active.id ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                {active.status === 'confirmed' ? 'Đã xác nhận bài này' : 'Xác nhận bài này'}
              </Button>

              {submissions.length > 1 ? (
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    disabled={activeIndex <= 0}
                    onClick={() => {
                      if (activeIndex > 0) setActiveId(submissions[activeIndex - 1].id);
                    }}
                  >
                    <ArrowLeft className="size-3.5" />
                    Bài trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1"
                    disabled={activeIndex >= submissions.length - 1 || saving === active.id}
                    onClick={() => void confirm(active.id, true)}
                  >
                    Duyệt &amp; tiếp
                    <ArrowRight className="size-3.5" />
                  </Button>
                </div>
              ) : null}
            </div>
          </div>

          <div className="space-y-3">
            {active.essayStatus === 'failed' || extractFailureReasons(active.flags).length > 0 ? (
              <div className="flex items-start gap-2 rounded-md border border-danger/35 bg-danger-soft px-3.5 py-2.5 text-[12.5px] text-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                <div className="space-y-0.5">
                  <p className="font-semibold">AI không chấm tự động được bài này — thầy/cô có thể nhập điểm thủ công ngay bên dưới:</p>
                  {extractFailureReasons(active.flags).map((reason) => (
                    <p key={reason}>{reason}</p>
                  ))}
                </div>
              </div>
            ) : null}
            {essayQuestions.map((question) => {
              const questionRows = rows.filter(
                (row) => row.submissionId === active.id && row.questionNo === question.no,
              );
              const steps = question.type === 'essay' ? question.steps : [];

              return (
                <div key={question.no} className="rounded-lg border border-line bg-surface p-3.5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-[14px] font-semibold text-ink">
                      Câu {question.no}
                      <span className="ml-1.5 font-normal text-ink-4">{question.points} điểm</span>
                    </h3>
                  </div>

                  <div className="mt-2.5 space-y-2">
                    {steps.map((step) => {
                      const row = questionRows.find((entry) => entry.criterionKey === step.key);
                      const key = `${active.id}:${question.no}:${step.key}`;
                      const value = row?.finalPoints ?? row?.aiPoints ?? null;
                      const fallbackRow: EssayRow = row ?? {
                        submissionId: active.id,
                        questionNo: question.no,
                        criterionKey: step.key,
                        maxPoints: step.points,
                        aiPoints: null,
                        finalPoints: null,
                        evidence: null,
                        confidence: null,
                        flags: [],
                        source: 'teacher',
                      };

                      return (
                        <div key={step.key} className="rounded-md border border-surface-3 bg-surface-2 p-2.5">
                          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
                            <div className="min-w-[180px] flex-1">
                              <p className="text-[13px] font-medium text-ink">
                                <MathInline text={step.text} />
                              </p>
                              {row?.evidence ? (
                                <p className="mt-1 border-l-2 border-line pl-2 text-[12px] text-ink-3 italic">
                                  “<MathInline text={row.evidence} />”
                                </p>
                              ) : (
                                <p className="mt-1 text-[12px] text-ink-4">Chưa có căn cứ trích dẫn.</p>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-1">
                              {[
                                { label: '0', pts: 0 },
                                { label: '½', pts: halfMark(step.points) },
                                { label: 'Đủ', pts: step.points },
                              ].map((chip) => (
                                <button
                                  key={chip.label}
                                  type="button"
                                  disabled={saving === key}
                                  onClick={() => void saveMark(fallbackRow, String(chip.pts))}
                                  className={cn(
                                    'h-7 rounded-sm border px-1.5 text-[11px] font-medium transition-colors',
                                    value !== null && Math.abs(value - chip.pts) < 0.005
                                      ? 'border-accent bg-accent text-white'
                                      : 'border-line bg-surface text-ink-3 hover:border-line-strong hover:text-ink',
                                  )}
                                >
                                  {chip.label}
                                </button>
                              ))}
                              <input
                                key={`${key}:${value ?? ''}`}
                                type="number"
                                step="0.25"
                                min={0}
                                max={step.points}
                                defaultValue={value ?? ''}
                                onBlur={(event) => {
                                  if (event.target.value === String(value ?? '')) return;
                                  void saveMark(fallbackRow, event.target.value);
                                }}
                                className="ml-0.5 h-8 w-16 rounded-sm border border-line-strong bg-surface px-2 text-right text-[13px] text-ink"
                              />
                              <span className="text-[11.5px] text-ink-4">/{step.points}</span>
                              {saving === key ? <Loader2 className="size-3.5 animate-spin text-ink-4" /> : null}
                            </div>
                          </div>

                          {row?.flags?.length ? (
                            <p className="mt-1.5 text-[11.5px] text-warn">
                              {row.flags.includes('unreadable')
                                ? 'Không đọc rõ bài làm'
                                : row.flags.includes('low-confidence')
                                  ? 'Máy chưa chắc chắn'
                                  : row.flags.includes('partial')
                                    ? 'Điểm một phần'
                                    : row.flags.join(', ')}
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {view === 'question'
        ? essayQuestions
            .filter((question) => question.no === questionNo)
            .map((question) => (
              <div key={question.no} className="mt-3 space-y-2.5">
                <p className="text-[12.5px] text-ink-3">
                  Đang chấm câu {question.no} ({question.points} điểm) cho {submissions.length} bài — đối chiếu ngang giúp cho điểm đều tay hơn.
                </p>
                {submissions.map((submission) => (
                  <div key={submission.id} className="rounded-lg border border-line bg-surface p-3.5">
                    <div className="flex items-center gap-2">
                      <span className="text-[13.5px] font-semibold text-ink">
                        {submission.studentName || submission.label}
                      </span>
                      <span className="text-[12px] text-ink-3">
                        {formatMark(submission.essayScore)} điểm tự luận
                      </span>
                      {submission.pages[0] ? (
                        <button
                          type="button"
                          onClick={() =>
                            setLightbox({
                              url: pageUrl(submission.pages[0].id),
                              title: `${submission.studentName || submission.label || 'Bài'} · Trang 1`,
                              pageId: submission.pages[0].id,
                              zoom: 1,
                            })
                          }
                          className="ml-auto inline-flex items-center gap-1 text-[12px] font-medium text-accent hover:underline"
                        >
                          <Maximize2 className="size-3" />
                          Xem ảnh bài làm
                        </button>
                      ) : null}
                    </div>

                    <div className="mt-2 space-y-2">
                      {question.steps.map((step) => {
                        const row = rows.find(
                          (entry) =>
                            entry.submissionId === submission.id &&
                            entry.questionNo === question.no &&
                            entry.criterionKey === step.key,
                        );
                        const value = row?.finalPoints ?? row?.aiPoints ?? null;
                        const key = `${submission.id}:${question.no}:${step.key}`;
                        const fallbackRow: EssayRow = row ?? {
                          submissionId: submission.id,
                          questionNo: question.no,
                          criterionKey: step.key,
                          maxPoints: step.points,
                          aiPoints: null,
                          finalPoints: null,
                          evidence: null,
                          confidence: null,
                          flags: [],
                          source: 'teacher',
                        };

                        return (
                          <div key={step.key} className="flex flex-wrap items-start gap-2 rounded-sm bg-surface-2 p-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-[12.5px] text-ink">
                                <MathInline text={step.text} />
                              </p>
                              {row?.evidence ? (
                                <p className="mt-0.5 border-l-2 border-line pl-2 text-[11.5px] text-ink-3 italic">
                                  “<MathInline text={row.evidence} />”
                                </p>
                              ) : null}
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              {[
                                { label: '0', pts: 0 },
                                { label: '½', pts: halfMark(step.points) },
                                { label: 'Đủ', pts: step.points },
                              ].map((chip) => (
                                <button
                                  key={chip.label}
                                  type="button"
                                  disabled={saving === key}
                                  onClick={() => void saveMark(fallbackRow, String(chip.pts))}
                                  className={cn(
                                    'h-7 rounded-sm border px-1.5 text-[11px] font-medium transition-colors',
                                    value !== null && Math.abs(value - chip.pts) < 0.005
                                      ? 'border-accent bg-accent text-white'
                                      : 'border-line bg-surface text-ink-3 hover:text-ink',
                                  )}
                                >
                                  {chip.label}
                                </button>
                              ))}
                              <input
                                key={`${key}:${value ?? ''}`}
                                type="number"
                                step="0.25"
                                min={0}
                                max={step.points}
                                defaultValue={value ?? ''}
                                onBlur={(event) => {
                                  if (event.target.value === String(value ?? '')) return;
                                  void saveMark(fallbackRow, event.target.value);
                                }}
                                className="h-8 w-16 shrink-0 rounded-sm border border-line-strong bg-surface px-2 text-right text-[13px] text-ink"
                              />
                              <span className="w-8 shrink-0 text-[11px] text-ink-4">/{step.points}</span>
                              {saving === key ? (
                                <Loader2 className="size-3.5 shrink-0 animate-spin text-ink-4" />
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            ))
        : null}

      {/* Inline Zoom & Rotate Lightbox for scanned essay pages */}
      {lightbox ? (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-ink/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={lightbox.title}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-lg border border-line bg-surface px-4 py-2.5">
            <span className="text-[13.5px] font-semibold text-ink">{lightbox.title}</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => rotatePage(lightbox.pageId)}
                className="inline-flex h-8 items-center gap-1 rounded-sm border border-line bg-surface-2 px-2.5 text-[12px] font-medium text-ink hover:bg-surface-3"
              >
                <RotateCw className="size-3.5" /> Xoay 90°
              </button>
              <button
                type="button"
                onClick={() =>
                  setLightbox((prev) => (prev ? { ...prev, zoom: Math.max(0.5, Number((prev.zoom - 0.25).toFixed(2))) } : null))
                }
                aria-label="Thu nhỏ"
                className="grid size-8 place-items-center rounded-sm border border-line bg-surface-2 text-ink hover:bg-surface-3"
              >
                <ZoomOut className="size-4" />
              </button>
              <span className="w-12 text-center font-mono text-[12px] tabular-nums text-ink-2">
                {Math.round(lightbox.zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() =>
                  setLightbox((prev) => (prev ? { ...prev, zoom: Math.min(3, Number((prev.zoom + 0.25).toFixed(2))) } : null))
                }
                aria-label="Phóng to"
                className="grid size-8 place-items-center rounded-sm border border-line bg-surface-2 text-ink hover:bg-surface-3"
              >
                <ZoomIn className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setLightbox(null)}
                aria-label="Đóng xem ảnh"
                className="ml-1 grid size-8 place-items-center rounded-sm bg-surface-3 text-ink hover:bg-danger-soft hover:text-danger"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
          <div
            className="flex min-h-0 flex-1 items-center justify-center overflow-auto rounded-b-lg border-x border-b border-line bg-surface-2 p-6"
            onClick={(e) => {
              if (e.target === e.currentTarget) setLightbox(null);
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightbox.url}
              alt={lightbox.title}
              style={{
                transform: `scale(${lightbox.zoom}) rotate(${rotations[lightbox.pageId] ?? 0}deg)`,
                transformOrigin: 'center center',
              }}
              className="max-h-full max-w-full rounded-sm border border-line bg-surface transition-transform"
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
