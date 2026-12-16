'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { AnswerKeyReview } from './answer-key-review';
import { Dialog } from '@/components/ui/dialog';
import { basePath } from '@/lib/api-url';
import { escapeHtml, renderMathInHtml } from '@/lib/math';
import {
  formatTfStatements,
  parsePoints,
  parseTfStatements,
  type AnswerKeyQuestion,
} from '@/lib/grading/rubric';

function hasLatexSyntax(text: string): boolean {
  return /\$|\\\(|\\\[/.test(text);
}

/**
 * Click-to-edit field that displays rendered KaTeX math cleanly when idle
 * (with full line wrapping) and shows an input + live KaTeX preview while editing.
 */
function MathEditableField({
  value,
  onChange,
  placeholder,
  ariaLabel,
  compact = false,
  className = '',
}: {
  value: string;
  onChange: (next: string) => void;
  placeholder: string;
  ariaLabel?: string;
  compact?: boolean;
  className?: string;
}) {
  const [editing, setEditing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      inputRef.current?.focus();
    }
  }, [editing]);

  const renderedHtml = useMemo(
    () => (value.trim() ? renderMathInHtml(escapeHtml(value)) : ''),
    [value],
  );

  if (editing) {
    return (
      <div className={`min-w-0 flex-1 ${className}`}>
        <input
          ref={inputRef}
          value={value}
          aria-label={ariaLabel}
          onChange={(e) => onChange(e.target.value)}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === 'Escape') {
              e.preventDefault();
              setEditing(false);
            }
          }}
          placeholder={placeholder}
          className={`w-full rounded-md border border-accent bg-surface px-2 text-ink outline-none ring-2 ring-accent/15 ${
            compact ? 'h-7 text-[12.5px]' : 'h-8 text-[13px]'
          }`}
        />
        {value.trim() && hasLatexSyntax(value) ? (
          <div
            className="mt-1 rounded-sm border border-line bg-surface-2 px-2 py-1 text-[12.5px] leading-relaxed text-ink [&_.katex]:text-[1em]"
            dangerouslySetInnerHTML={{ __html: renderedHtml }}
          />
        ) : null}
      </div>
    );
  }

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={ariaLabel || placeholder}
      onClick={() => setEditing(true)}
      onFocus={() => setEditing(true)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          setEditing(true);
        }
      }}
      className={`min-w-0 flex-1 cursor-text rounded-md border border-line bg-surface px-2 transition-colors hover:border-line-strong ${
        compact ? 'min-h-7 py-1 text-[12.5px]' : 'min-h-8 py-1.5 text-[13px]'
      } ${className}`}
    >
      {value.trim() ? (
        <span
          className="block leading-relaxed break-words text-ink [&_.katex]:text-[1em]"
          dangerouslySetInnerHTML={{ __html: renderedHtml }}
        />
      ) : (
        <span className="text-ink-4">{placeholder}</span>
      )}
    </div>
  );
}

type EditableRow = {
  reviewNotes?: string[];
  id: string;
  type: 'mc' | 'tf' | 'short' | 'essay';
  label: string;
  sectionNo?: number;
  displayNo?: number;
  answer: string;
  points: string;
  steps: Array<{ text: string; points: string }>;
};

function formatDecimalVi(value: number): string {
  return (Math.round(value * 100) / 100)
    .toFixed(2)
    .replace(/\.?0+$/, '')
    .replace('.', ',');
}

function stripHtmlWithMath(el: Element): string {
  const clone = el.cloneNode(true) as Element;
  for (const span of Array.from(clone.querySelectorAll('span.doc-math'))) {
    const tex = span.getAttribute('data-latex') ?? span.textContent ?? '';
    span.replaceWith(` ${tex} `);
  }
  return (clone.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * Parses an exam's HTML blocks (with multi-section support) to build a smart
 * draft rubric with accurate question types (`mc`, `tf`, `short`, `essay`),
 * `sectionNo`, `displayNo`, and section-derived or inline points.
 */
export function seedQuestionsFromHtml(html: string): AnswerKeyQuestion[] {
  if (!html.trim() || typeof document === 'undefined') return [];
  const tpl = document.createElement('template');
  tpl.innerHTML = html;
  const blocks = Array.from(tpl.content.children);

  type RawItem = {
    sectionNo: number;
    sectionPoints: number | null;
    displayNo: number;
    explicitPoints: string | null;
    kind: 'mc' | 'tf' | 'short' | 'essay';
  };

  let sectionNo = 0;
  let sectionType: RawItem['kind'] | null = null;
  let sectionPoints: number | null = null;
  const rawItems: RawItem[] = [];

  for (let i = 0; i < blocks.length; i += 1) {
    const el = blocks[i];
    const plain = stripHtmlWithMath(el);
    if (!plain) continue;

    if (/^(?:(?:PHẦN|Phần|SECTION)\s+(?:[IVX]+|\d+|[A-Z])|(?:PART|Part|Section)\s+(?:[IVX]+|\d+|[A-Z]))(?=[.:–—-]|\s|$)/u.test(plain)) {
      sectionNo += 1;
      const ptMatch = /\((\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|pts?|marks?)\)/iu.exec(plain);
      sectionPoints = ptMatch ? parsePoints(ptMatch[1]) : null;
      if (/đúng\s*\/?\s*sai|trắc nghiệm đúng sai|true\s*\/?\s*false/iu.test(plain)) sectionType = 'tf';
      else if (/trả lời ngắn|short\s+answer/iu.test(plain)) sectionType = 'short';
      else if (/tự luận|writing|essay/iu.test(plain)) sectionType = 'essay';
      else if (/trắc nghiệm|multiple\s+choice/iu.test(plain)) sectionType = 'mc';
      else sectionType = null;
      continue;
    }

    const qMatch = /^(?:Câu|Bài|Question)\s+(\d+)(?:\s*\((\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|pts?|marks?)\))?\s*[.:)]/iu.exec(
      plain,
    );
    if (!qMatch) continue;
    const displayNo = Number(qMatch[1]);
    const explicitPoints = qMatch[2] ? qMatch[2].replace('.', ',') : null;

    // Inspect up to 4 following blocks before the next question/section to classify choices
    let hasGrid = el.classList.contains('doc-grid');
    let hasTf = el.classList.contains('doc-tf-list');
    const lookaheadParts = [plain];
    for (let j = i + 1; j < Math.min(blocks.length, i + 6); j += 1) {
      const nextEl = blocks[j];
      const nextText = stripHtmlWithMath(nextEl);
      if (
        /^(?:(?:PHẦN|Phần|SECTION)\s|(?:PART|Part|Section)\s+(?:[IVX]+|\d+|[A-Z])(?=[.:–—-]|\s|$))/u.test(nextText) ||
        /^(?:Câu|Bài|Question)\s+\d+(?:\s*\([^)]*\))?\s*[.:)]/iu.test(nextText)
      ) {
        break;
      }
      if (nextEl.classList.contains('doc-grid')) hasGrid = true;
      if (nextEl.classList.contains('doc-tf-list')) hasTf = true;
      lookaheadParts.push(nextText);
    }
    const joined = lookaheadParts.join(' ');
    const looksTf = hasTf || (/\ba\)\s/.test(joined) && /\bb\)\s/.test(joined));
    const looksMc = hasGrid || (/\bA\.\s/.test(joined) && /\bB\.\s/.test(joined));
    const kind: RawItem['kind'] = looksTf
      ? 'tf'
      : looksMc
        ? 'mc'
        : sectionType ?? 'essay';

    rawItems.push({
      sectionNo,
      sectionPoints,
      displayNo,
      explicitPoints,
      kind,
    });
  }

  const hasPerSectionNumbering =
    new Set(rawItems.map((r) => r.displayNo)).size !== rawItems.length ||
    rawItems.some((r) => r.sectionNo > 0);

  // Count questions per section to divide section total points when individual points aren't printed
  const countBySection = new Map<number, number>();
  for (const item of rawItems) {
    countBySection.set(item.sectionNo, (countBySection.get(item.sectionNo) ?? 0) + 1);
  }

  return rawItems.map((item): AnswerKeyQuestion => {
    const secCount = countBySection.get(item.sectionNo) ?? 1;
    const derivedPts =
      item.explicitPoints ??
      (item.sectionPoints && secCount > 0
        ? formatDecimalVi(item.sectionPoints / secCount)
        : item.kind === 'tf'
          ? '1,0'
          : item.kind === 'essay'
            ? '1,5'
            : '0,5');
    const meta =
      hasPerSectionNumbering && item.sectionNo > 0
        ? { sectionNo: item.sectionNo, displayNo: item.displayNo }
        : {};

    if (item.kind === 'tf') {
      return {
        type: 'tf',
        label: `Câu ${item.displayNo}`,
        answer: 'ĐSĐS',
        statements: { a: true, b: false, c: true, d: false },
        points: derivedPts,
        ...meta,
      };
    }
    if (item.kind === 'short') {
      return {
        type: 'short',
        label: `Câu ${item.displayNo}`,
        answer: '0',
        points: derivedPts,
        ...meta,
      };
    }
    if (item.kind === 'essay') {
      return {
        type: 'essay',
        label: `Câu ${item.displayNo}`,
        answer: 'Đáp án mẫu',
        points: derivedPts,
        steps: [{ text: 'Trình bày đúng phương pháp và kết quả', points: derivedPts }],
        ...meta,
      };
    }
    return {
      type: 'mc',
      label: `Câu ${item.displayNo}`,
      answer: 'A',
      points: derivedPts,
      ...meta,
    };
  });
}

export function detectSheetCountsFromHtml(
  html: string,
  answerKey?: AnswerKeyQuestion[],
): { mc: number; tf: number; short: number; essay: number } {
  const source = answerKey?.length ? answerKey : seedQuestionsFromHtml(html);
  if (!source.length) return { mc: 20, tf: 0, short: 0, essay: 0 };
  let mc = 0;
  let tf = 0;
  let short = 0;
  let essay = 0;
  for (const q of source) {
    const t =
      q.type ??
      (q.statements || parseTfStatements(q.answer)
        ? 'tf'
        : q.steps?.length
          ? 'essay'
          : /^[A-D]$/i.test(q.answer.trim())
            ? 'mc'
            : 'short');
    if (t === 'mc') mc += 1;
    else if (t === 'tf') tf += 1;
    else if (t === 'short') short += 1;
    else essay += 1;
  }
  return {
    mc: Math.min(60, mc),
    tf: Math.min(16, tf),
    short: Math.min(20, short),
    essay: Math.min(10, essay),
  };
}

function toEditable(questions: AnswerKeyQuestion[]): EditableRow[] {
  if (!questions.length) {
    return [
      {
        id: crypto.randomUUID(),
        type: 'mc',
        label: 'Câu 1',
        answer: 'A',
        points: '0,5',
        steps: [],
      },
    ];
  }
  return questions.map((q) => {
    const st = q.statements ?? (q.type === 'tf' ? parseTfStatements(q.answer) : null);
    const inferredType: EditableRow['type'] =
      q.type ?? (st ? 'tf' : q.steps?.length ? 'essay' : /^[A-D]$/i.test(q.answer.trim()) ? 'mc' : 'short');
    return {
      id: crypto.randomUUID(),
      type: inferredType,
      reviewNotes: q.reviewNotes,
      label: q.label,
      sectionNo: q.sectionNo,
      displayNo: q.displayNo,
      answer: inferredType === 'tf' && st ? formatTfStatements(st) : q.answer,
      points: q.points ?? '',
      steps: (q.steps ?? []).map((s) => ({ text: s.text, points: s.points ?? '' })),
    };
  });
}

export function RubricEditorDialog({
  open,
  initialQuestions,
  examTitle,
  examHtml,
  onClose,
  onSave,
}: {
  open: boolean;
  initialQuestions: AnswerKeyQuestion[];
  examTitle?: string;
  examHtml?: string;
  onClose: () => void;
  onSave: (questions: AnswerKeyQuestion[]) => void;
}) {
  const [rows, setRows] = useState<EditableRow[]>([]);
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    const source = initialQuestions.length
      ? initialQuestions
      : examHtml
        ? seedQuestionsFromHtml(examHtml)
        : [];
    setRows(toEditable(source));
  }, [open, initialQuestions, examHtml]);

  const totalPoints = useMemo(
    () =>
      rows.reduce((sum, row) => {
        const pts = parsePoints(row.points);
        return sum + (pts && pts > 0 ? pts : 0);
      }, 0),
    [rows],
  );

  const handleAutoSolveWithAi = async () => {
    if (!examHtml?.trim() || aiBusy) return;
    setAiBusy(true);
    setError('');
    try {
      const res = await fetch(basePath('/api/exam-answer-key'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ exam: { title: examTitle || 'Đề thi', content: examHtml } }),
      });
      const data = (await res.json()) as {
        codes?: Array<{ questions?: AnswerKeyQuestion[] }>;
        error?: string;
        message?: string;
      };
      const qs = data.codes?.[0]?.questions ?? [];
      if (!res.ok || !qs.length) {
        throw new Error(data.error || data.message || 'AI chưa tạo được đáp án cho đề này.');
      }
      setRows(toEditable(qs));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không gọi được AI giải đề.');
    } finally {
      setAiBusy(false);
    }
  };

  const distribute10 = () => {
    if (!rows.length) return;
    const formatted = formatDecimalVi(10 / rows.length);
    setRows((prev) =>
      prev.map((row) => ({
        ...row,
        points: formatted,
        steps:
          row.type === 'essay' && row.steps.length <= 1
            ? [{ text: row.steps[0]?.text || 'Trình bày đúng phương pháp và kết quả', points: formatted }]
            : row.steps,
      })),
    );
  };

  const applyThpt2025Preset = () => {
    setRows((prev) =>
      prev.map((row) => {
        const pts =
          row.type === 'mc'
            ? '0,25'
            : row.type === 'tf'
              ? '1,0'
              : row.type === 'short'
                ? '0,5'
                : row.points || '1,5';
        return { ...row, points: pts };
      }),
    );
  };

  const updateRow = (id: string, patch: Partial<EditableRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const handleSave = () => {
    setError('');
    const out: AnswerKeyQuestion[] = [];
    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const label = r.label.trim() || `Câu ${i + 1}`;
      const ptsNum = parsePoints(r.points);
      if (!r.points.trim() || ptsNum === null || ptsNum <= 0) {
        setError(`${label}: vui lòng nhập điểm dương (ví dụ 0,25 hoặc 1,5).`);
        return;
      }
      const sectionMeta = {
        ...(r.reviewNotes?.length ? { reviewNotes: r.reviewNotes } : {}),
        ...(r.sectionNo ? { sectionNo: r.sectionNo } : {}),
        ...(r.displayNo ? { displayNo: r.displayNo } : {}),
      };
      if (r.type === 'mc') {
        const letter = r.answer.trim().toUpperCase();
        if (!/^[A-D]$/.test(letter)) {
          setError(`${label}: trắc nghiệm A–D cần chọn A, B, C hoặc D.`);
          return;
        }
        out.push({
          type: 'mc',
          label,
          answer: letter,
          points: r.points.trim(),
          ...sectionMeta,
        });
      } else if (r.type === 'tf') {
        const st = parseTfStatements(r.answer);
        if (!st) {
          setError(`${label}: cần đủ 4 đáp án Đúng/Sai (a, b, c, d).`);
          return;
        }
        out.push({
          type: 'tf',
          label,
          answer: formatTfStatements(st),
          statements: st,
          points: r.points.trim(),
          ...sectionMeta,
        });
      } else if (r.type === 'short') {
        if (!r.answer.trim()) {
          setError(`${label}: vui lòng nhập đáp án trả lời ngắn.`);
          return;
        }
        out.push({
          type: 'short',
          label,
          answer: r.answer.trim(),
          points: r.points.trim(),
          ...sectionMeta,
        });
      } else {
        const cleanSteps = r.steps
          .map((s) => ({
            text: s.text.trim(),
            ...(s.points.trim() ? { points: s.points.trim() } : { points: r.points.trim() }),
          }))
          .filter((s) => s.text);
        if (!cleanSteps.length) {
          setError(`${label}: câu tự luận cần ít nhất 1 ý chấm điểm.`);
          return;
        }
        out.push({
          type: 'essay',
          label,
          answer: r.answer.trim() || 'Đáp án mẫu',
          points: r.points.trim(),
          steps: cleanSteps,
          ...sectionMeta,
        });
      }
    }
    onSave(out);
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} labelledBy="rubric-editor-title" className="max-w-[820px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="rubric-editor-title" className="text-[16px] font-semibold text-ink">
            Đáp án &amp; Thang điểm chấm ({rows.length} câu)
          </h2>
          <p className="mt-0.5 text-[12px] text-ink-3">
            Hỗ trợ đầy đủ 4 dạng câu chuẩn GDPT 2018 / THPT 2025. Lưu xong sẽ đồng bộ sang bảng đáp án và bộ mã đề.
          </p>
        </div>
        <div className="rounded-md border border-line bg-surface-2 px-3 py-1.5 text-[13px] font-semibold text-ink">
          Tổng: {formatDecimalVi(totalPoints)} điểm
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {examHtml?.trim() ? (
          <button
            type="button"
            disabled={aiBusy}
            onClick={() => void handleAutoSolveWithAi()}
            className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent-soft px-3 text-[12.5px] font-semibold text-accent transition-colors hover:bg-accent hover:text-white disabled:opacity-50"
          >
            {aiBusy ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <Sparkles className="size-3.5" />
            )}
            <span>{aiBusy ? 'AI đang giải đề…' : 'Giải & điền tự động bằng AI'}</span>
          </button>
        ) : null}
        <button
          type="button"
          onClick={distribute10}
          className="h-8 rounded-md border border-line bg-surface px-2.5 text-[12px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
        >
          Chia đều thang 10
        </button>
        <button
          type="button"
          onClick={applyThpt2025Preset}
          className="h-8 rounded-md border border-line bg-surface px-2.5 text-[12px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
        >
          Thang chuẩn (0,25 / 1,0 / 0,5)
        </button>
        <button
          type="button"
          onClick={() =>
            setRows((prev) => [
              ...prev,
              {
                id: crypto.randomUUID(),
                type: 'mc',
                label: `Câu ${prev.length + 1}`,
                answer: 'A',
                points: '0,25',
                steps: [],
              },
            ])
          }
          className="ml-auto inline-flex h-8 items-center gap-1 rounded-md border border-line-strong bg-surface px-2.5 text-[12px] font-medium text-ink hover:bg-surface-2"
        >
          <Plus className="size-3.5" /> Thêm câu
        </button>
      </div>

      <div className="mt-3 max-h-[52dvh] space-y-2 overflow-y-auto pr-1">
        {rows.map((row, idx) => (
          <div key={row.id} className="rounded-md border border-line bg-surface-2 p-2.5 text-[13px]">
            <AnswerKeyReview notes={row.reviewNotes} onReviewed={() => updateRow(row.id, { reviewNotes: undefined })} />
            <div className="flex flex-wrap items-center gap-2">
              {row.sectionNo ? (
                <span className="rounded-sm bg-surface-3 px-1.5 py-0.5 text-[11px] font-semibold text-ink-2">
                  Phần {row.sectionNo}
                </span>
              ) : null}
              <input
                value={row.label}
                onChange={(e) => updateRow(row.id, { label: e.target.value })}
                aria-label={`Nhãn câu ${idx + 1}`}
                className="h-8 w-24 rounded-md border border-line bg-surface px-2 text-[13px] font-medium text-ink"
              />
              <select
                value={row.type}
                onChange={(e) => {
                  const nextType = e.target.value as EditableRow['type'];
                  updateRow(row.id, {
                    type: nextType,
                    answer:
                      nextType === 'mc'
                        ? 'A'
                        : nextType === 'tf'
                          ? 'ĐSĐS'
                          : nextType === 'short'
                            ? '0'
                            : row.answer || 'Đáp án mẫu',
                    steps:
                      nextType === 'essay' && !row.steps.length
                        ? [
                            {
                              text: 'Trình bày đúng phương pháp và kết quả',
                              points: row.points || '1,0',
                            },
                          ]
                        : row.steps,
                  });
                }}
                className="h-8 rounded-md border border-line bg-surface px-2 text-[12.5px] text-ink"
              >
                <option value="mc">Trắc nghiệm A–D</option>
                <option value="tf">Đúng/Sai (4 ý)</option>
                <option value="short">Trả lời ngắn</option>
                <option value="essay">Tự luận</option>
              </select>

              {row.type === 'mc' ? (
                <div className="flex items-center gap-1">
                  {(['A', 'B', 'C', 'D'] as const).map((letter) => {
                    const active = row.answer.trim().toUpperCase() === letter;
                    return (
                      <button
                        key={letter}
                        type="button"
                        onClick={() => updateRow(row.id, { answer: letter })}
                        className={`grid size-8 place-items-center rounded-md border text-[12.5px] font-semibold transition-colors ${
                          active
                            ? 'border-accent bg-accent text-white'
                            : 'border-line bg-surface text-ink-2 hover:bg-surface-3'
                        }`}
                      >
                        {letter}
                      </button>
                    );
                  })}
                </div>
              ) : row.type === 'tf' ? (
                <div className="flex items-center gap-1">
                  {(['a', 'b', 'c', 'd'] as const).map((sub, i) => {
                    const ch =
                      row.answer.toUpperCase()[i] === 'Đ' || row.answer.toUpperCase()[i] === 'T'
                        ? 'Đ'
                        : 'S';
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => {
                          const chars = row.answer.padEnd(4, 'S').slice(0, 4).split('');
                          chars[i] = ch === 'Đ' ? 'S' : 'Đ';
                          updateRow(row.id, { answer: chars.join('') });
                        }}
                        className={`h-8 rounded-md border px-2 text-[12px] font-medium ${
                          ch === 'Đ'
                            ? 'border-accent bg-accent-soft text-accent'
                            : 'border-line bg-surface text-ink-3'
                        }`}
                      >
                        {sub}) {ch}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <MathEditableField
                  value={row.answer}
                  onChange={(next) => updateRow(row.id, { answer: next })}
                  placeholder={row.type === 'short' ? 'Ví dụ: -2,5' : 'Kết quả / đáp số'}
                  ariaLabel={`Đáp án ${row.label}`}
                  className="min-w-[160px]"
                />
              )}

              <div className="ml-auto flex items-center gap-1.5">
                <input
                  value={row.points}
                  onChange={(e) => updateRow(row.id, { points: e.target.value })}
                  placeholder="Điểm"
                  aria-label={`Điểm ${row.label}`}
                  className="h-8 w-16 rounded-md border border-line bg-surface px-2 text-right text-[13px] text-ink"
                />
                <span className="text-[11.5px] text-ink-4">đ</span>
                <button
                  type="button"
                  aria-label={`Xoá ${row.label}`}
                  onClick={() => setRows((prev) => prev.filter((item) => item.id !== row.id))}
                  className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </div>

            {row.type === 'essay' ? (
              <div className="mt-2 space-y-1.5 border-t border-line pt-2">
                {row.steps.map((step, sIdx) => (
                  <div key={sIdx} className="flex items-start gap-1.5">
                    <MathEditableField
                      value={step.text}
                      onChange={(nextText) => {
                        const next = [...row.steps];
                        next[sIdx] = { ...next[sIdx], text: nextText };
                        updateRow(row.id, { steps: next });
                      }}
                      placeholder={`Ý chấm ${sIdx + 1}`}
                      ariaLabel={`Ý chấm ${sIdx + 1} của ${row.label}`}
                      compact
                    />
                    <input
                      value={step.points}
                      onChange={(e) => {
                        const next = [...row.steps];
                        next[sIdx] = { ...next[sIdx], points: e.target.value };
                        updateRow(row.id, { steps: next });
                      }}
                      placeholder="Điểm"
                      className="h-7 w-16 shrink-0 rounded-sm border border-line bg-surface px-1.5 text-right text-[12.5px] text-ink"
                    />
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() =>
                    updateRow(row.id, { steps: [...row.steps, { text: '', points: '' }] })
                  }
                  className="text-[12px] font-medium text-accent hover:underline"
                >
                  + Thêm ý chấm
                </button>
              </div>
            ) : null}
          </div>
        ))}
      </div>

      {error ? (
        <p role="alert" className="mt-2 rounded-sm bg-danger-soft px-2.5 py-1.5 text-[12.5px] text-danger">
          {error}
        </p>
      ) : null}

      <div className="mt-4 flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="h-8 rounded-md px-3 text-[13px] font-medium text-ink-2 hover:bg-surface-3"
        >
          Huỷ
        </button>
        <button
          type="button"
          onClick={handleSave}
          className="h-8 rounded-md bg-accent px-4 text-[13px] font-semibold text-white hover:bg-accent-hover"
        >
          Lưu đáp án &amp; barem
        </button>
      </div>
    </Dialog>
  );
}
