'use client';

/**
 * Class analysis after the marks are in.
 *
 * This is the screen that actually helps teaching: which questions the class
 * failed, and which wrong option they clustered on — a wrong option chosen by
 * most of the class usually means a shared misconception, not 30 separate
 * mistakes.
 */
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2, Sparkles } from 'lucide-react';
import { useDocs } from '@/lib/docs-store';
import { formatMark, gradingApi, GradingApiError, type SessionDetail } from '@/lib/grading-client';
import type { ScoreStatistics } from '@/lib/grading/scores';

type Stats = ScoreStatistics;

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-md border border-line bg-surface px-3 py-2.5">
      <p className="text-[11.5px] tracking-wide text-ink-4 uppercase">{label}</p>
      <p className="mt-0.5 text-[19px] leading-tight font-medium text-ink">{value}</p>
      {hint ? <p className="text-[11.5px] text-ink-4">{hint}</p> : null}
    </div>
  );
}

export function StatsTab({ session }: { session: SessionDetail }) {
  const router = useRouter();
  const { docs, create } = useDocs();
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await gradingApi.get<{ stats: Stats }>(`/api/grading/sessions/${session.id}/stats`);
      setStats(data.stats);
      setError('');
    } catch (err) {
      setError(err instanceof GradingApiError ? err.message : 'Không tải được thống kê.');
    } finally {
      setLoading(false);
    }
  }, [session.id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <div className="flex justify-center py-16">
        <Loader2 className="size-5 animate-spin text-ink-4" />
      </div>
    );
  }

  if (error) {
    return <p className="py-12 text-center text-[13px] text-danger">{error}</p>;
  }

  if (!stats || stats.count === 0) {
    return (
      <div className="rounded-md border border-dashed border-line-strong bg-surface-2 px-6 py-12 text-center">
        <p className="text-[13.5px] text-ink-2">Chưa có bài nào có điểm để thống kê.</p>
        <p className="mt-1 text-[12.5px] text-ink-4">Duyệt xong bài đầu tiên là bảng này có dữ liệu.</p>
      </div>
    );
  }

  const maxBucket = Math.max(1, ...stats.distribution);
  const totalScale = session.totalPoints > 0 ? session.totalPoints : 10;
  const passMark = totalScale / 2;
  const bucketStep = totalScale / 10;
  const formatBucketEdge = (val: number) =>
    Number.isInteger(Math.round(val * 100) / 100)
      ? String(Math.round(val))
      : (Math.round(val * 10) / 10).toString().replace('.', ',');
  const hardest = [...stats.perQuestion].sort((a, b) => a.correctRate - b.correctRate).slice(0, 3);
  const mcQuestions = session.rubric.questions.filter((question) => question.type === 'mc');
  const answerOf = new Map(
    mcQuestions.map((question) => [question.no, question.type === 'mc' ? question.answer : '']),
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-7">
        <StatCard label="Số bài có điểm" value={String(stats.count)} />
        <StatCard
          label="Trung bình"
          value={formatMark(stats.average)}
          hint={stats.stdDev !== null ? `ĐLC ±${formatMark(stats.stdDev)}` : undefined}
        />
        <StatCard label="Trung vị" value={formatMark(stats.median)} />
        <StatCard label="Cao nhất" value={formatMark(stats.highest)} />
        <StatCard label="Thấp nhất" value={formatMark(stats.lowest)} />
        <StatCard
          label="Tỉ lệ đạt"
          value={stats.passRate !== null ? `${String(stats.passRate).replace('.', ',')}%` : '—'}
          hint={`từ ${formatBucketEdge(passMark)}đ trở lên`}
        />
        <StatCard
          label={`Dưới ${formatBucketEdge(passMark)}`}
          value={String(stats.belowAverageCount)}
          hint="dưới 50% tổng điểm"
        />
      </div>

      {stats.ranks ? (
        <div className="rounded-md border border-line bg-surface p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[13.5px] font-medium text-ink">Phân loại học lực</h3>
            <span className="text-[11.5px] text-ink-4">Theo tỉ lệ % thang {formatBucketEdge(totalScale)}</span>
          </div>
          <div className="mt-2.5 flex h-3 w-full overflow-hidden rounded-full bg-surface-3">
            {[
              { key: 'gioi', count: stats.ranks.gioi, cls: 'bg-ok' },
              { key: 'kha', count: stats.ranks.kha, cls: 'bg-accent' },
              { key: 'dat', count: stats.ranks.dat, cls: 'bg-warn' },
              { key: 'chuaDat', count: stats.ranks.chuaDat, cls: 'bg-danger' },
            ].map((seg) =>
              seg.count > 0 ? (
                <div
                  key={seg.key}
                  className={seg.cls}
                  style={{ width: `${(seg.count / stats.count) * 100}%` }}
                />
              ) : null,
            )}
          </div>
          <div className="mt-2.5 grid grid-cols-2 gap-2 text-[12px] sm:grid-cols-4">
            {[
              { label: 'Giỏi (≥80%)', count: stats.ranks.gioi, tone: 'text-ok' },
              { label: 'Khá (65–79%)', count: stats.ranks.kha, tone: 'text-accent' },
              { label: 'Đạt (50–64%)', count: stats.ranks.dat, tone: 'text-warn' },
              { label: 'Chưa đạt (<50%)', count: stats.ranks.chuaDat, tone: 'text-danger' },
            ].map((item) => (
              <div key={item.label} className="flex items-baseline justify-between rounded-sm bg-surface-2 px-2.5 py-1.5">
                <span className="text-ink-3">{item.label}</span>
                <span className={`font-semibold tabular-nums ${item.tone}`}>
                  {item.count} ({Math.round((item.count / stats.count) * 100)}%)
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      <div className="rounded-md border border-line bg-surface p-4">
        <h3 className="text-[13.5px] font-medium text-ink">Phổ điểm (thang {formatBucketEdge(totalScale)})</h3>
        <div className="mt-3 flex items-end gap-1.5">
          {stats.distribution.map((count, index) => {
            const lo = formatBucketEdge(index * bucketStep);
            const hi = formatBucketEdge((index + 1) * bucketStep);
            const axisLabel = Math.abs(totalScale - 10) < 0.001 ? String(index) : `${lo}–${hi}`;
            return (
              <div key={index} className="flex flex-1 flex-col items-center gap-1">
                <span className="text-[11px] text-ink-4">{count || ''}</span>
                <div
                  className="w-full rounded-sm bg-accent"
                  style={{ height: `${Math.max(2, (count / maxBucket) * 96)}px` }}
                  title={`${lo}–${hi} điểm: ${count} bài`}
                />
                <span className="text-[10.5px] tabular-nums text-ink-4">{axisLabel}</span>
              </div>
            );
          })}
        </div>
        <p className="mt-1.5 text-[11.5px] text-ink-4">
          {Math.abs(totalScale - 10) < 0.001
            ? 'Cột 0 là 0–1 điểm, cột 9 là 9–10 điểm.'
            : `Chia đều 10 khoảng theo thang ${formatBucketEdge(totalScale)} điểm (mỗi cột ${formatBucketEdge(bucketStep)} điểm).`}
        </p>
      </div>

      {stats.perQuestion.length > 0 ? (
        <div className="rounded-md border border-line bg-surface p-4">
          <h3 className="text-[13.5px] font-medium text-ink">Tỉ lệ đúng từng câu</h3>
          <div className="mt-3 space-y-2">
            {stats.perQuestion.map((question) => {
              const percent = Math.round(question.correctRate * 100);
              const isHard = percent < 50;
              const qLabel = `Câu ${question.displayNo ?? question.questionNo}${question.type === 'tf' ? ' Đ/S' : question.type === 'short' ? ' TLN' : ''}`;
              const d = question.discrimination;
              const dTone =
                d === null || d === undefined
                  ? 'text-ink-4'
                  : d >= 0.3
                    ? 'text-ok'
                    : d >= 0.15
                      ? 'text-ink-3'
                      : 'text-danger';
              return (
                <div key={question.questionNo} className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="w-20 shrink-0 text-[12px] text-ink-2">{qLabel}</span>
                    <div className="h-4 flex-1 overflow-hidden rounded-sm bg-surface-3">
                      <div
                        className={`h-full rounded-sm ${isHard ? 'bg-warn' : 'bg-ok'}`}
                        style={{ width: `${Math.max(1, percent)}%` }}
                      />
                    </div>
                    <span className={`w-10 shrink-0 text-right text-[12px] tabular-nums ${isHard ? 'text-warn' : 'text-ink-2'}`}>
                      {percent}%
                    </span>
                    <span
                      className={`w-14 shrink-0 text-right font-mono text-[11px] tabular-nums ${dTone}`}
                      title="Độ phân cách D (top 27% − bottom 27%): ≥ 0,30 tốt; < 0,15 kém/dễ nhiễu"
                    >
                      {d !== null && d !== undefined ? `D=${d.toFixed(2).replace('.', ',')}` : ''}
                    </span>
                    <span className="w-16 shrink-0 text-right text-[11px] text-ink-4">
                      {question.blank > 0 ? `${question.blank} trống` : ''}
                    </span>
                  </div>
                  {question.tfSubRates ? (
                    <div className="flex flex-wrap gap-2 pl-22 text-[11px] text-ink-3">
                      {(['a', 'b', 'c', 'd'] as const).map((letter, idx) => {
                        const subPct = Math.round((question.tfSubRates?.[idx] ?? 0) * 100);
                        return (
                          <span key={letter} className="rounded-sm bg-surface-2 px-1.5 py-0.5 tabular-nums">
                            {letter}) <strong className={subPct < 50 ? 'text-warn' : 'text-ink-2'}>{subPct}%</strong>
                          </span>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
          {hardest.length > 0 ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-surface-3 pt-3">
              <p className="text-[12.5px] text-warn">
                {hardest[0].correctRate < 0.5
                  ? `Câu khó nhất: ${hardest.map((item) => `Câu ${item.questionNo} (${Math.round(item.correctRate * 100)}%)`).join(', ')} — nên chữa lại trên lớp.`
                  : `Các câu có tỉ lệ đúng thấp nhất: ${hardest.map((item) => `Câu ${item.questionNo} (${Math.round(item.correctRate * 100)}%)`).join(', ')}.`}
              </p>
              <button
                type="button"
                onClick={() => {
                  const sourceDoc = session.sourceExamId
                    ? docs.find((d) => d.id === session.sourceExamId)
                    : undefined;
                  const targetNums = hardest.map((h) => h.questionNo);
                  const details = hardest
                    .map((h) => {
                      const pct = Math.round(h.correctRate * 100);
                      const dRow = stats.distractors.find((d) => d.questionNo === h.questionNo);
                      const correct = answerOf.get(h.questionNo) ?? '';
                      let trapNote = '';
                      if (dRow && correct) {
                        const topWrong = Object.entries(dRow.counts)
                          .filter(([k, v]) => k !== correct && k !== '—' && v > 0)
                          .sort((a, b) => b[1] - a[1])[0];
                        if (topWrong) trapNote = `, nhiều em chọn nhầm ${topWrong[0]} (${topWrong[1]} bài)`;
                      }
                      return `Câu ${h.questionNo} (đúng ${pct}%${trapNote})`;
                    })
                    .join('; ');
                  let excerpt = '';
                  if (sourceDoc?.content) {
                    const plain = sourceDoc.content.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                    const picked: string[] = [];
                    for (const num of targetNums) {
                      const re = new RegExp(`((?:Câu|Bài)\\s+${num}\\b[\\s\\S]{0,420}?)(?=(?:Câu|Bài)\\s+\\d+\\b|$)`, 'iu');
                      const m = re.exec(plain);
                      if (m?.[1]) picked.push(m[1].trim());
                    }
                    if (picked.length) excerpt = `\n\nNội dung gốc các câu lớp hay sai:\n${picked.join('\n')}`;
                  }
                  const remedialPrompt = `Soạn phiếu ôn tập khắc phục lỗ hổng (khoảng 6 câu hỏi tương tự tăng dần độ khó, kèm đáp án & lời giải) dựa trên bài "${session.title}". Tập trung luyện lại các dạng bài lớp làm sai nhiều nhất: ${details}.${excerpt}`;
                  const newId = create({
                    title: `Phiếu ôn tập — ${session.title}`,
                    content: '',
                    subject: sourceDoc?.subject ?? '',
                    grade: sourceDoc?.grade ?? null,
                    folder: 'Ôn tập khắc phục',
                  });
                  try {
                    sessionStorage.setItem(`sdt.initialPrompt.${newId}`, remedialPrompt);
                    router.push(`/doc/${newId}`);
                  } catch {
                    router.push(`/doc/${newId}?initialPrompt=${encodeURIComponent(remedialPrompt.slice(0, 1200))}`);
                  }
                }}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-accent/40 bg-accent-soft px-3 text-[12px] font-semibold text-accent transition-colors hover:bg-accent hover:text-white"
              >
                <Sparkles className="size-3.5" aria-hidden />
                <span>Tạo phiếu ôn tập từ câu hay sai →</span>
              </button>
            </div>
          ) : null}
        </div>
      ) : null}

      {stats.distractors.length > 0 ? (
        <div className="rounded-md border border-line bg-surface p-4">
          <h3 className="text-[13.5px] font-medium text-ink">Phân bố phương án đã chọn</h3>
          <p className="mt-1 text-[12px] text-ink-4">
            Đáp án đúng in đậm. Nhiều em cùng chọn một phương án sai thường là lỗi hệ thống của lớp.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full border-collapse text-[12.5px]">
              <thead>
                <tr className="text-ink-4">
                  <th className="px-2 py-1 text-left font-medium">Câu</th>
                  {['A', 'B', 'C', 'D'].map((letter) => (
                    <th key={letter} className="px-2 py-1 text-right font-medium">
                      {letter}
                    </th>
                  ))}
                  <th className="px-2 py-1 text-right font-medium">Bỏ trống</th>
                </tr>
              </thead>
              <tbody>
                {stats.distractors.map((row) => {
                  const correct = answerOf.get(row.questionNo) ?? '';
                  return (
                    <tr key={row.questionNo} className="border-t border-surface-3">
                      <td className="px-2 py-1 text-ink-2">{row.questionNo}</td>
                      {['A', 'B', 'C', 'D'].map((letter) => (
                        <td
                          key={letter}
                          className={`px-2 py-1 text-right ${
                            letter === correct ? 'font-semibold text-ok' : 'text-ink-2'
                          }`}
                        >
                          {row.counts[letter] ?? 0}
                        </td>
                      ))}
                      <td className="px-2 py-1 text-right text-ink-4">{row.counts['—'] ?? 0}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
