'use client';

import { useState } from 'react';
import type { ReleaseSuggestion } from '@/lib/exam-release/types';
import { replacementKey } from '@/lib/exam-release/replacement-content';
import { renderMathInHtml } from '@/lib/math';
import { escapeHtml } from '@/lib/editor-model';
import { cn } from '@/lib/utils';

export type ReplacementDecision = { use: boolean; teacherAnswer?: string };

type ReviewSource = { no: number; label: string; stem?: string; options?: string[] };

function Question({ stem, options, answer }: { stem: string; options?: string[]; answer?: string }) {
  return (
    <div className="space-y-1.5 text-[13px] text-ink">
      <p className="break-words" dangerouslySetInnerHTML={{ __html: renderMathInHtml(escapeHtml(stem)) }} />
      <ol className="grid gap-1 sm:grid-cols-2">
        {options?.map((option, index) => (
          <li key={index} className={cn('min-w-0 break-words', answer === 'ABCD'[index] && 'font-semibold text-accent')}>
            <span className="mr-1 font-semibold">{'ABCD'[index]}.</span>
            <span dangerouslySetInnerHTML={{ __html: renderMathInHtml(escapeHtml(option)) }} />
          </li>
        ))}
      </ol>
    </div>
  );
}

export function ReleaseReplacementReview({
  suggestions, sources, decisions, onDecision, onKeepPending,
}: {
  suggestions: ReleaseSuggestion[];
  sources: ReviewSource[];
  decisions: Record<string, ReplacementDecision>;
  onDecision: (key: string, value: ReplacementDecision | undefined) => void;
  onKeepPending: () => void;
}) {
  const codes = [...new Set(suggestions.map(row => row.code))];
  const [code, setCode] = useState(codes[0]);
  const [filter, setFilter] = useState<'all' | 'pending'>('all');
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const switchCode = (next: string) => { setCode(next); setFilter('all'); };
  const remaining = suggestions.filter(row => row.candidate && !decisions[replacementKey(row)]).length;
  const matches = suggestions.filter(row => row.code === code &&
    (filter === 'all' || (row.candidate && !decisions[replacementKey(row)])));

  return (
    <div className="flex min-h-0 flex-1 flex-col" aria-label="Duyệt câu thay thế">
      <div className="shrink-0 space-y-2 border-b border-line bg-surface px-3 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1" aria-label="Mã đang duyệt">
            {codes.map(value => (
              <button key={value} type="button" aria-pressed={value === code} onClick={() => switchCode(value)}
                className={cn('rounded px-2 py-1 text-[12px] font-semibold', value === code ? 'bg-accent text-white' : 'bg-surface-2 text-ink-2 hover:bg-surface-3')}>
                Mã {value}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-1.5 text-[12px] text-ink-2">
            <input type="checkbox" checked={filter === 'pending'} onChange={event => setFilter(event.target.checked ? 'pending' : 'all')} />
            Chỉ hiện câu chờ duyệt
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <p role="status" className="text-ink-3">{remaining ? `Còn ${remaining} câu chờ duyệt trong cả bộ.` : 'Đã duyệt hết các gợi ý.'}</p>
          {remaining > 0 ? (
            <button type="button" onClick={onKeepPending} className="font-medium text-accent hover:underline">Giữ câu gốc cho các gợi ý còn lại</button>
          ) : null}
        </div>
      </div>
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3">
        {matches.length === 0 ? <p className="px-1 py-3 text-[13px] text-ink-3">Mã này đã duyệt hết các gợi ý.</p> : null}
        {matches.map(row => {
          const id = replacementKey(row);
          const candidate = row.candidate;
          const source = sources.find(question => question.no === row.questionNo);
          const decision = decisions[id];
          const answer = answers[id] ?? decision?.teacherAnswer ?? candidate?.answer ?? '';
          return (
            <article key={id} className="rounded-md border border-line bg-surface px-3 py-2.5">
              <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-1 text-[12px]">
                <h4 className="font-semibold text-ink">{source?.label ?? `Câu ${row.questionNo}`}</h4>
                <span className={decision?.use ? 'font-medium text-accent' : 'text-ink-3'}>
                  {decision?.use ? 'Đã chọn câu thay' : decision || !candidate ? 'Giữ câu gốc' : candidate.mode === 'bank' ? 'Câu tương đồng từ kho' : 'Đổi số liệu bằng AI'}
                </span>
              </div>
              {candidate ? (
                <>
                  <Question stem={candidate.stem} options={candidate.options} answer={answer} />
                  {source?.stem ? (
                    <details className="mt-2 rounded border border-line bg-surface-2 px-2.5 py-1.5">
                      <summary className="cursor-pointer text-[12px] font-medium text-ink-2">Xem câu gốc để đối chiếu</summary>
                      <div className="mt-1.5"><Question stem={source.stem} options={source.options} /></div>
                    </details>
                  ) : null}
                  {candidate.note ? <p className="mt-2 text-[12px] text-ink-3">{candidate.note}</p> : null}
                  {candidate.explanation && answer === candidate.answer ? (
                    <p className="mt-1 break-words text-[12px] text-ink-2" dangerouslySetInnerHTML={{ __html: renderMathInHtml(escapeHtml(candidate.explanation)) }} />
                  ) : null}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-2">
                    {candidate.mode === 'bank' ? (
                      <label className="flex items-center gap-1.5 text-[12px] font-medium text-ink-2">
                        {candidate.answer ? 'Đáp án' : 'Nhập đáp án'}
                        <select value={answer} aria-label={`Đáp án ${source?.label ?? row.questionNo} mã ${row.code}`}
                          onChange={event => {
                            const next = event.target.value;
                            setAnswers(previous => ({ ...previous, [id]: next }));
                            if (decision?.use) onDecision(id, undefined);
                          }}
                          className="rounded border border-line bg-surface px-1.5 py-1">
                          <option value="">Chọn A–D</option>
                          {[...'ABCD'].map(letter => <option key={letter}>{letter}</option>)}
                        </select>
                      </label>
                    ) : <span className="text-[12px] font-medium text-ink-2">Hai lượt AI cùng chọn {answer}</span>}
                    <div className="ml-auto flex gap-1.5">
                      <button type="button" onClick={() => onDecision(id, { use: false })}
                        className="rounded border border-line px-2 py-1 text-[12px] font-medium text-ink-2 hover:bg-surface-2">Giữ câu gốc</button>
                      <button type="button" disabled={!answer} onClick={() => onDecision(id, {
                        use: true, ...(candidate.mode === 'bank' && answer !== candidate.answer ? { teacherAnswer: answer } : {}),
                      })} className="rounded bg-accent px-2 py-1 text-[12px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40">
                        Dùng câu thay
                      </button>
                    </div>
                  </div>
                </>
              ) : <p className="text-[12px] text-ink-3">{row.reason}</p>}
            </article>
          );
        })}
      </div>
    </div>
  );
}
