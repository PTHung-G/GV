'use client';

/**
 * Reviewing multiple choice, True/False 4-part, and Short Answer as a live matrix:
 * papers down the side, questions + frozen answer key across the top.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Eye, Filter, Loader2 } from 'lucide-react';
import {
  formatMark,
  pageUrl,
  gradingApi,
  GradingApiError,
  type SessionDetail,
  type SubmissionSummary,
} from '@/lib/grading-client';
import { formatTfStatements, normalizeShortValue } from '@/lib/grading/rubric';
import { cn } from '@/lib/utils';
import { OmrInspector } from './omr-inspector';

type McRow = {
  submissionId: string;
  questionNo: number;
  picked: string | null;
  confidence: number | null;
  flags: string[];
  source: string;
};

const LETTERS = ['', 'A', 'B', 'C', 'D'];

function needsAttention(row: McRow | undefined): boolean {
  if (!row) return true;
  return row.flags.some(
    (flag) =>
      flag === 'blank' ||
      flag === 'double-mark' ||
      flag === 'low-confidence' ||
      flag === 'unstable-anchors' ||
      flag === 'out-of-bounds',
  );
}

export function McTab({
  session,
  submissions,
  locked = false,
  onRefresh,
}: {
  session: SessionDetail;
  submissions: SubmissionSummary[];
  locked?: boolean;
  onRefresh: () => void;
}) {
  const [rows, setRows] = useState<McRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState('');
  const [onlyFlagged, setOnlyFlagged] = useState(false);
  const [inspect, setInspect] = useState<{ submissionId: string; pageIndex: number } | null>(null);

  const mcQuestions = useMemo(
    () =>
      session.rubric.questions.filter(
        (question) => question.type === 'mc' || question.type === 'tf' || question.type === 'short',
      ),
    [session.rubric.questions],
  );

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const data = await gradingApi.get<{ mc: McRow[] }>(`/api/grading/sessions/${session.id}/review`);
      setRows(data.mc);
      setError('');
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không tải được đáp án.');
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [session.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const lookup = useMemo(
    () => new Map(rows.map((row) => [`${row.submissionId}:${row.questionNo}`, row])),
    [rows],
  );

  const flaggedSubmissionIds = useMemo(() => {
    const ids = new Set<string>();
    for (const sub of submissions) {
      for (const q of mcQuestions) {
        if (needsAttention(lookup.get(`${sub.id}:${q.no}`))) {
          ids.add(sub.id);
          break;
        }
      }
    }
    return ids;
  }, [submissions, mcQuestions, lookup]);

  const visibleSubmissions = useMemo(
    () => (onlyFlagged ? submissions.filter((s) => flaggedSubmissionIds.has(s.id)) : submissions),
    [submissions, onlyFlagged, flaggedSubmissionIds],
  );

  async function change(submissionId: string, questionNo: number, picked: string) {
    const key = `${submissionId}:${questionNo}`;
    setSaving(key);
    setRows((current) => {
      const next = current.filter((row) => !(row.submissionId === submissionId && row.questionNo === questionNo));
      next.push({
        submissionId,
        questionNo,
        picked: picked || null,
        confidence: 1,
        flags: [],
        source: 'teacher',
      });
      return next;
    });

    try {
      await gradingApi.patch(`/api/grading/submissions/${submissionId}`, {
        mc: [{ questionNo, picked: picked || null }],
      });
      onRefresh();
      void load(true);
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không lưu được đáp án.');
      void load(true);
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

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] text-ink-3">
          Hàng <strong className="font-medium text-accent">Đáp án chuẩn</strong> hiển thị ngay dưới số câu. Ô tô vàng là chỗ máy đọc chưa chắc — sửa trực tiếp vào bảng, điểm tự cập nhật.
        </p>

        <button
          type="button"
          onClick={() => setOnlyFlagged((v) => !v)}
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[12px] font-medium transition-colors',
            onlyFlagged
              ? 'border-warn-line bg-warn-soft text-warn'
              : 'border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink',
          )}
        >
          <Filter className="size-3.5" aria-hidden />
          Chỉ bài cần dò ({flaggedSubmissionIds.size})
        </button>
      </div>

      {visibleSubmissions.length === 0 ? (
        <div className="rounded-lg border border-dashed border-line-strong bg-surface p-8 text-center text-[13px] text-ink-3">
          Không còn bài nào có ô nghi ngờ. Bấm lại bộ lọc để xem toàn bộ danh sách lớp.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-line bg-surface">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr className="bg-surface-2">
                <th className="sticky left-0 z-10 min-w-44 border-b border-line bg-surface-2 px-3 py-2 text-left font-medium text-ink-2">
                  Học sinh
                </th>
                {mcQuestions.map((question) => {
                  const keyTitle =
                    question.type === 'mc'
                      ? question.answer
                      : question.type === 'tf'
                        ? formatTfStatements(question.statements)
                        : question.type === 'short'
                          ? question.answer
                          : '';
                  const badge = question.type === 'tf' ? ' Đ/S' : question.type === 'short' ? ' TLN' : '';
                  return (
                    <th
                      key={question.no}
                      className="border-b border-line px-2 py-2 text-center font-medium text-ink-2"
                      title={`Đáp án đúng: ${keyTitle}`}
                    >
                      <span>{question.displayNo ?? question.no}</span>
                      {badge ? <span className="ml-0.5 text-[10px] text-ink-4">{badge}</span> : null}
                    </th>
                  );
                })}
                <th className="border-b border-line px-3 py-2 text-right font-medium text-ink-2">TN</th>
              </tr>

              {/* Frozen Key Reference Row */}
              <tr className="bg-accent-soft/60 text-[11.5px]">
                <th className="sticky left-0 z-10 border-b border-line bg-surface-2 px-3 py-1 text-left font-medium text-accent">
                  Đáp án chuẩn
                </th>
                {mcQuestions.map((question) => {
                  const keyText =
                    question.type === 'mc'
                      ? question.answer
                      : question.type === 'tf'
                        ? formatTfStatements(question.statements)
                        : question.type === 'short'
                          ? question.answer
                          : '';
                  return (
                    <th
                      key={`key-${question.no}`}
                      className="border-b border-line px-1.5 py-1 text-center font-mono font-semibold text-accent"
                    >
                      {keyText}
                    </th>
                  );
                })}
                <th className="border-b border-line px-3 py-1 text-right font-medium text-ink-3">
                  {formatMark(session.mcPoints)}
                </th>
              </tr>
            </thead>
            <tbody>
              {visibleSubmissions.map((submission) => (
                <tr key={submission.id} className="hover:bg-surface-2">
                  <th className="sticky left-0 z-10 border-b border-surface-3 bg-surface px-3 py-1.5 text-left font-normal">
                    <span className="flex items-center gap-1.5">
                      <span className="font-medium text-ink">{submission.studentName || submission.label}</span>
                      {submission.pages.length > 0 && session.sheetTemplate ? (
                        <button
                          type="button"
                          onClick={() => setInspect({ submissionId: submission.id, pageIndex: 0 })}
                          title="Xem máy đọc tờ này"
                          aria-label={`Xem máy đọc bài của ${submission.studentName ?? submission.label}`}
                          className="text-ink-4 transition-colors hover:text-accent"
                        >
                          <Eye className="size-3.5" />
                        </button>
                      ) : null}
                    </span>
                  </th>
                  {mcQuestions.map((question) => {
                    const row = lookup.get(`${submission.id}:${question.no}`);
                    const attention = needsAttention(row);
                    const busy = saving === `${submission.id}:${question.no}`;
                    const studentLabel = submission.studentName ?? submission.label;

                    if (question.type === 'tf') {
                      const chars = (row?.picked ?? '????').padEnd(4, '?').slice(0, 4).split('');
                      return (
                        <td key={question.no} className="border-b border-surface-3 p-0.5 text-center">
                          <div
                            className={cn(
                              'inline-flex items-center gap-0.5 rounded-sm border px-0.5 py-0.5',
                              attention ? 'border-warn-line bg-warn-soft' : 'border-transparent',
                            )}
                          >
                            {(['a', 'b', 'c', 'd'] as const).map((sub, sIdx) => {
                              const ch = chars[sIdx] ?? '?';
                              return (
                                <button
                                  key={sub}
                                  type="button"
                                  disabled={busy || locked}
                                  title={`Ý ${sub}) hiện là ${ch === '?' ? 'trống' : ch}`}
                                  aria-label={`Câu ${question.displayNo ?? question.no} ý ${sub} của ${studentLabel}`}
                                  onClick={() => {
                                    const nextCh = ch === 'Đ' ? 'S' : ch === 'S' ? '?' : 'Đ';
                                    const next = [...chars];
                                    next[sIdx] = nextCh;
                                    const joined = next.join('');
                                    void change(submission.id, question.no, joined === '????' ? '' : joined);
                                  }}
                                  className={cn(
                                    'h-6 w-5 rounded-sm text-[11px] font-medium transition-colors',
                                    ch === 'Đ'
                                      ? 'bg-ok-soft text-ok'
                                      : ch === 'S'
                                        ? 'bg-danger-soft text-danger'
                                        : 'bg-surface-2 text-ink-4',
                                  )}
                                >
                                  {ch === '?' ? sub : ch}
                                </button>
                              );
                            })}
                          </div>
                        </td>
                      );
                    }

                    if (question.type === 'short') {
                      const pickedVal = row?.picked ?? '';
                      const isCorrect =
                        pickedVal !== '' &&
                        normalizeShortValue(pickedVal) === normalizeShortValue(question.answer);
                      return (
                        <td key={question.no} className="border-b border-surface-3 p-0.5 text-center">
                          <input
                            key={`${submission.id}:${question.no}:${pickedVal}`}
                            type="text"
                            defaultValue={pickedVal}
                            disabled={busy || locked}
                            placeholder="—"
                            aria-label={`Câu ${question.displayNo ?? question.no} của ${studentLabel}`}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter') event.currentTarget.blur();
                            }}
                            onBlur={(event) => {
                              const val = event.currentTarget.value.trim();
                              if (val !== pickedVal) {
                                void change(submission.id, question.no, val);
                              }
                            }}
                            className={cn(
                              'h-7 w-16 rounded-sm border px-1 text-center font-mono text-[12.5px] outline-none',
                              attention
                                ? 'border-warn-line bg-warn-soft text-warn'
                                : isCorrect
                                  ? 'border-line bg-surface-2 font-semibold text-ok'
                                  : pickedVal
                                    ? 'border-line bg-surface-2 text-danger'
                                    : 'border-line bg-surface-2 text-ink',
                            )}
                          />
                        </td>
                      );
                    }

                    const pickedLetter = row?.picked ?? '';
                    const isMcCorrect = pickedLetter !== '' && pickedLetter === question.answer;

                    return (
                      <td key={question.no} className="border-b border-surface-3 p-0.5 text-center">
                        <select
                          value={pickedLetter}
                          onChange={(event) => void change(submission.id, question.no, event.target.value)}
                          disabled={busy || locked}
                          aria-label={`Câu ${question.displayNo ?? question.no} của ${studentLabel}`}
                          className={cn(
                            'h-7 w-11 rounded-sm border text-center text-[12.5px] outline-none',
                            attention
                              ? 'border-warn-line bg-warn-soft font-medium text-warn'
                              : isMcCorrect
                                ? 'border-transparent bg-transparent font-semibold text-ok'
                                : pickedLetter
                                  ? 'border-transparent bg-transparent font-medium text-danger'
                                  : 'border-transparent bg-transparent text-ink-3',
                          )}
                        >
                          {pickedLetter && !LETTERS.includes(pickedLetter) ? (
                            <option value={pickedLetter}>
                              {pickedLetter.length > 1 ? `${pickedLetter} (nhiều ô)` : pickedLetter}
                            </option>
                          ) : null}
                          {LETTERS.map((letter) => (
                            <option key={letter || 'blank'} value={letter}>
                              {letter || '—'}
                            </option>
                          ))}
                        </select>
                      </td>
                    );
                  })}
                  <td className="border-b border-surface-3 px-3 py-1.5 text-right font-semibold tabular-nums text-ink">
                    {formatMark(submission.mcScore)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {inspect && session.sheetTemplate
        ? (() => {
            const sub = submissions.find((s) => s.id === inspect.submissionId);
            const page = sub?.pages[inspect.pageIndex] ?? sub?.pages[0];
            if (!sub || !page) return null;
            const safeIdx = sub.pages.findIndex((p) => p.id === page.id);
            return (
              <OmrInspector
                imageUrl={pageUrl(page.id)}
                template={session.sheetTemplate}
                title={`${sub.studentName || sub.label || 'Bài chưa gán'} · trang ${safeIdx + 1}`}
                pages={sub.pages.map((p, idx) => ({ id: p.id, url: pageUrl(p.id), label: `Tr. ${idx + 1}` }))}
                activePageIndex={safeIdx}
                onSelectPage={(idx) => setInspect({ submissionId: sub.id, pageIndex: idx })}
                onChangeAnswer={locked ? undefined : (q, next) => void change(sub.id, q, next)}
                onClose={() => setInspect(null)}
              />
            );
          })()
        : null}
    </div>
  );
}
