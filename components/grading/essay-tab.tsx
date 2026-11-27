'use client';

/**
 * Reviewing essay answers.
 *
 * Shows the student's scanned paper alongside the frozen rubric steps, quoted AI evidence,
 * 1-click quick mark chips (0 / ½ / Đủ), and rapid paper-to-paper navigation.
 */
import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  formatMark,
  gradingApi,
  GradingApiError,
  pageUrl,
  type SessionDetail,
  type SubmissionSummary,
} from '@/lib/grading-client';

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
        <div className="mt-3 grid gap-4 lg:grid-cols-[300px_1fr]">
          <div>
            <div className="max-h-[480px] space-y-2 overflow-y-auto rounded-lg border border-line bg-surface-2 p-2">
              {active.pages.length === 0 ? (
                <p className="py-12 text-center text-[12px] text-ink-4">Bài này chưa có ảnh trang làm bài.</p>
              ) : (
                active.pages.map((page) => (
                  <a key={page.id} href={pageUrl(page.id)} target="_blank" rel="noreferrer" className="block">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={pageUrl(page.id)}
                      alt={`Trang ${page.pageIndex + 1}`}
                      className="w-full rounded-sm border border-line"
                    />
                  </a>
                ))
              )}
            </div>

            <div className="mt-2.5 space-y-1.5">
              <Button
                variant="blue"
                className="w-full"
                onClick={() => void confirm(active.id, false)}
                disabled={saving === active.id}
              >
                {saving === active.id ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                Xác nhận bài này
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
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="text-[13px] font-medium text-ink">{step.text}</p>
                              {row?.evidence ? (
                                <p className="mt-1 border-l-2 border-line pl-2 text-[12px] text-ink-3 italic">
                                  “{row.evidence}”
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
                        <a
                          href={pageUrl(submission.pages[0].id)}
                          target="_blank"
                          rel="noreferrer"
                          className="ml-auto text-[12px] font-medium text-accent hover:underline"
                        >
                          Xem ảnh bài làm
                        </a>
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
                              <p className="text-[12.5px] text-ink">{step.text}</p>
                              {row?.evidence ? (
                                <p className="mt-0.5 border-l-2 border-line pl-2 text-[11.5px] text-ink-3 italic">
                                  “{row.evidence}”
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
    </div>
  );
}
