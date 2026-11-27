'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Shuffle,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { renderMathInHtml } from '@/lib/math';
import {
  cognitiveLabel,
  curatedTypeLabel,
  renderCuratedQuestionHtml,
} from '@/lib/curated-bank/render';
import type { CuratedSimilarCandidate } from '@/lib/curated-bank/types';
import { cn } from '@/lib/utils';
import type { SwapSimilarTarget } from './block-gutter-handle';

type DifficultyMode = 'same' | 'easier' | 'harder' | 'any';

type SimilarApiResponse = {
  mode: 'index' | 'semantic-local';
  sourceNodeName: string | null;
  sourceSubjectSlug: string | null;
  candidates: CuratedSimilarCandidate[];
  error?: string;
};

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function MathSpan({ text, className }: { text: string; className?: string }) {
  const html = useMemo(() => renderMathInHtml(escapeHtml(text)), [text]);
  return <span className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

export function SimilarSwapPopover({
  target,
  docTitle,
  docSubject,
  docGrade,
  existingUids,
  onReplace,
  onInsertAfter,
  onFallbackAi,
  onClose,
}: {
  target: SwapSimilarTarget;
  docTitle: string;
  docSubject?: string;
  docGrade?: number | null;
  existingUids: string[];
  onReplace: (blocks: HTMLElement[], html: string) => void;
  onInsertAfter?: (afterBlock: HTMLElement, html: string) => void;
  onFallbackAi: () => void;
  onClose: () => void;
}) {
  const popRef = useRef<HTMLDivElement>(null);
  const [difficultyMode, setDifficultyMode] = useState<DifficultyMode>('same');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [elapsedMs, setElapsedMs] = useState<number | null>(null);
  const [matchMode, setMatchMode] = useState<'index' | 'semantic-local'>('index');
  const [sourceNodeName, setSourceNodeName] = useState<string | null>(null);
  const [candidates, setCandidates] = useState<CuratedSimilarCandidate[]>([]);
  const [extraExcluded, setExtraExcluded] = useState<string[]>([]);

  const fetchCandidates = useCallback(
    async (mode: DifficultyMode, extraExcl: string[]) => {
      setLoading(true);
      setError('');
      const started = performance.now();
      try {
        const res = await fetch(basePath('/api/curated-bank/similar'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            uid: target.bankUid,
            text: target.text,
            subjectHint: target.bankSubject || docSubject,
            gradeHint: docGrade ?? null,
            docTitle,
            difficultyMode: mode,
            excludeUids: Array.from(new Set([...existingUids, ...extraExcl])),
            limit: 8,
          }),
        });
        const data = (await res.json()) as SimilarApiResponse;
        if (!res.ok) {
          throw new Error(data.error || 'Không tìm được câu tương tự.');
        }
        setElapsedMs(Math.max(1, Math.round(performance.now() - started)));
        setMatchMode(data.mode);
        setSourceNodeName(data.sourceNodeName);
        setCandidates(data.candidates ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không tải được gợi ý câu tương tự.');
        setCandidates([]);
      } finally {
        setLoading(false);
      }
    },
    [docGrade, docSubject, docTitle, existingUids, target.bankSubject, target.bankUid, target.text],
  );

  useEffect(() => {
    void fetchCandidates(difficultyMode, extraExcluded);
  }, [difficultyMode, extraExcluded, fetchCandidates]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const node = e.target as Node | null;
      if (node && popRef.current?.contains(node)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [onClose]);

  const applySwap = (cand: CuratedSimilarCandidate) => {
    const qNum = target.questionNumber ?? 1;
    const html = renderCuratedQuestionHtml(cand, qNum);
    onReplace(target.blocks, html);
    onClose();
  };

  const applyInsertBelow = (cand: CuratedSimilarCandidate) => {
    if (!onInsertAfter) return;
    const tail = target.blocks[target.blocks.length - 1] ?? target.leadEl;
    const qNum = (target.questionNumber ?? 1) + 1;
    const html = renderCuratedQuestionHtml(cand, qNum);
    onInsertAfter(tail, html);
    setExtraExcluded((prev) => [...prev, cand.uid]);
  };

  const applyRandomSwap = () => {
    if (!candidates.length) return;
    const picked = candidates[Math.floor(Math.random() * candidates.length)]!;
    applySwap(picked);
  };

  const clampedTop =
    typeof window === 'undefined'
      ? target.top
      : Math.max(56, Math.min(target.top, window.innerHeight - 460));
  const clampedLeft =
    typeof window === 'undefined'
      ? target.left
      : Math.max(12, Math.min(target.left, window.innerWidth - 468));

  return (
    <div
      ref={popRef}
      role="dialog"
      aria-label="Đổi câu tương tự tức thì"
      data-similar-swap-popover=""
      style={{ top: clampedTop, left: clampedLeft }}
      className="no-print fixed z-50 flex w-[min(452px,calc(100vw-24px))] flex-col overflow-hidden rounded-lg border border-line-strong bg-surface shadow-[var(--shadow-lg)]"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-line bg-surface-2/60 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-ink">
              <RefreshCw className="size-3.5 text-accent" aria-hidden />
              Đổi câu tương tự
            </span>
            <span className="inline-flex items-center gap-0.5 rounded-full bg-ok-soft px-1.5 py-0.5 text-[10.5px] font-semibold text-ok">
              <Zap className="size-2.5" aria-hidden />
              {elapsedMs !== null ? `${elapsedMs}ms · Không tốn AI` : 'Tức thì · 0 AI'}
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-ink-3">
            {target.label}
            {sourceNodeName ? ` · ${sourceNodeName}` : ''}
            {matchMode === 'index' ? ' (chỉ mục L3)' : ' (khớp ngữ nghĩa cục bộ)'}
          </p>
        </div>
        <button
          type="button"
          aria-label="Đóng bảng đổi câu tương tự"
          onClick={onClose}
          className="grid size-6 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-surface-3 hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      </div>

      {/* Controls: Difficulty Mode + 1-click Random Swap */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-line px-3 py-2">
        <div className="inline-flex items-center gap-1">
          {(
            [
              { id: 'same', label: 'Cùng mức' },
              { id: 'easier', label: 'Dễ hơn' },
              { id: 'harder', label: 'Khó hơn' },
              { id: 'any', label: 'Bất kỳ' },
            ] as const
          ).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setDifficultyMode(m.id)}
              className={cn(
                'h-6.5 rounded-full px-2.5 text-[11px] font-medium transition-colors',
                difficultyMode === m.id
                  ? 'bg-accent text-white'
                  : 'bg-surface-2 text-ink-2 hover:bg-surface-3 hover:text-ink',
              )}
            >
              {m.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={loading || candidates.length === 0}
          onClick={applyRandomSwap}
          className="inline-flex h-6.5 items-center gap-1 rounded-md border border-line-strong bg-surface px-2 text-[11px] font-semibold text-ink transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent disabled:opacity-45"
        >
          <Shuffle className="size-3" aria-hidden />
          Đổi ngẫu nhiên
        </button>
      </div>

      {/* Candidate List */}
      <div className="max-h-[320px] min-h-[120px] overflow-y-auto p-2.5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-[12.5px] text-ink-3">
            <Loader2 className="size-4 animate-spin text-accent" />
            Đang tìm câu tương tự từ kho 15.000+ câu…
          </div>
        ) : error ? (
          <div className="rounded-md bg-danger-soft p-3 text-center text-[12px] text-danger">
            {error}
          </div>
        ) : candidates.length === 0 ? (
          <div className="space-y-2 py-6 text-center">
            <p className="text-[12.5px] font-medium text-ink-2">
              Chưa tìm thấy câu tương tự khớp bộ lọc trong Kho hệ thống (Lớp 8–9).
            </p>
            <p className="text-[11.5px] text-ink-4">
              Bạn có thể chuyển sang mức “Bất kỳ” hoặc nhờ Trợ lý AI viết biến thể mới ngay tại chỗ.
            </p>
            <div className="flex items-center justify-center gap-2 pt-1">
              {difficultyMode !== 'any' ? (
                <button
                  type="button"
                  onClick={() => setDifficultyMode('any')}
                  className="h-7.5 rounded-md border border-line px-3 text-[12px] font-medium text-ink-2 hover:bg-surface-2"
                >
                  Thử mức Bất kỳ
                </button>
              ) : null}
              <button
                type="button"
                onClick={onFallbackAi}
                className="inline-flex h-7.5 items-center gap-1.5 rounded-md bg-accent px-3 text-[12px] font-semibold text-white hover:bg-accent-hover"
              >
                <Sparkles className="size-3.5" />
                Tạo câu tương tự bằng AI
              </button>
            </div>
          </div>
        ) : (
          <ul className="space-y-2">
            {candidates.map((cand) => {
              const cog = cognitiveLabel(cand.cognitive);
              return (
                <li
                  key={cand.uid}
                  className="rounded-md border border-line bg-surface p-2.5 transition-colors hover:border-line-strong"
                >
                  <div className="mb-1.5 flex flex-wrap items-center gap-1 text-[10.5px]">
                    <span className="rounded-sm bg-accent-soft px-1.5 py-0.5 font-semibold text-accent">
                      {cand.matchTier === 'L3-exact'
                        ? 'Cùng dạng L3'
                        : cand.matchTier === 'L3-matched'
                          ? 'Khớp chủ đề'
                          : 'Cùng nhánh'}
                    </span>
                    <span className="rounded-sm bg-surface-2 px-1.5 py-0.5 font-medium text-ink-2">
                      {curatedTypeLabel(cand.type)}
                    </span>
                    {cog ? (
                      <span className="rounded-sm bg-surface-2 px-1.5 py-0.5 text-ink-3">
                        {cog}
                      </span>
                    ) : null}
                    {typeof cand.difficulty === 'number' ? (
                      <span className="rounded-sm bg-surface-2 px-1.5 py-0.5 text-ink-3 tabular-nums">
                        Mức {cand.difficulty}/5
                      </span>
                    ) : null}
                    {cand.figureUrl ? (
                      <span className="inline-flex items-center gap-0.5 rounded-sm bg-warn-soft px-1.5 py-0.5 text-warn">
                        <ImageIcon className="size-2.5" /> Hình vẽ
                      </span>
                    ) : null}
                  </div>

                  {cand.primaryNodeName ? (
                    <p className="mb-1 truncate text-[10.5px] text-ink-4">
                      {cand.subjectName} › {cand.primaryNodeName}
                    </p>
                  ) : null}

                  <div className="text-[12.5px] leading-relaxed text-ink">
                    <MathSpan text={cand.stem} />
                  </div>

                  {cand.figureUrl ? (
                    <div className="mt-1.5 flex justify-center rounded-sm border border-line bg-surface-2/50 p-1.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={basePath(cand.figureUrl)}
                        alt="Hình minh hoạ"
                        className="max-h-24 w-auto object-contain"
                      />
                    </div>
                  ) : null}

                  {cand.options && cand.options.length > 0 ? (
                    <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11.5px] text-ink-2">
                      {cand.options.slice(0, 4).map((opt, idx) => (
                        <div key={idx} className="truncate">
                          <MathSpan text={opt} />
                        </div>
                      ))}
                    </div>
                  ) : null}

                  {cand.subQuestions && cand.subQuestions.length > 0 ? (
                    <div className="mt-1.5 space-y-0.5 text-[11.5px] text-ink-2">
                      {cand.subQuestions.slice(0, 3).map((sub, idx) => (
                        <div key={idx} className="line-clamp-1">
                          <MathSpan text={sub} />
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="mt-2 flex items-center justify-between gap-1.5 border-t border-line pt-2">
                    <span className="truncate text-[10.5px] text-ink-4">
                      {cand.answer ? `Đáp án: ${cand.answer.slice(0, 24)}` : cand.reason || cand.subjectName}
                    </span>
                    <div className="flex shrink-0 items-center gap-1">
                      {onInsertAfter ? (
                        <button
                          type="button"
                          title="Chèn thêm câu này ngay bên dưới (giữ nguyên câu cũ)"
                          onClick={() => applyInsertBelow(cand)}
                          className="inline-flex h-6.5 items-center gap-1 rounded-sm border border-line px-2 text-[11px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
                        >
                          <Plus className="size-3" /> Chèn thêm
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => applySwap(cand)}
                        className="inline-flex h-6.5 items-center gap-1 rounded-sm bg-accent px-2.5 text-[11px] font-semibold text-white hover:bg-accent-hover"
                      >
                        <Check className="size-3" /> Thay câu này
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between gap-2 border-t border-line bg-surface-2/50 px-3 py-2 text-[11px]">
        <span className="text-ink-4">Hoàn tác bất kỳ lúc nào với Ctrl+Z</span>
        <button
          type="button"
          onClick={onFallbackAi}
          className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
        >
          <Sparkles className="size-3" /> Biến đổi bằng AI
        </button>
      </div>
    </div>
  );
}
