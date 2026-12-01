'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  FolderKanban,
  Globe,
  GripHorizontal,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Shuffle,
  Sparkles,
  X,
} from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { renderMathInHtml } from '@/lib/math';
import { sanitizeExamHtml } from '@/lib/html-sanitize';
import {
  cognitiveLabel,
  curatedTypeLabel,
  renderCuratedQuestionHtml,
} from '@/lib/curated-bank/render';
import type { CuratedSimilarCandidate } from '@/lib/curated-bank/types';
import { cn } from '@/lib/utils';
import { useDraggableOffset } from '@/lib/use-draggable-offset';
import type { SwapSimilarTarget } from './block-gutter-handle';

type BankSourceMode = 'public' | 'private';
type DifficultyMode = 'same' | 'easier' | 'harder' | 'any';

type SimilarApiResponse = {
  mode: 'index' | 'semantic-local';
  sourceNodeName: string | null;
  sourceSubjectSlug: string | null;
  candidates: CuratedSimilarCandidate[];
  error?: string;
};

type PrivateSimilarCandidate = {
  id: string;
  label: string;
  topicLabel: string;
  sourceTitle: string;
  questionType: 'mc' | 'tf' | 'short' | 'essay';
  answer: string | null;
  points: number | null;
  preview: string;
  html: string;
  score: number;
};

type PrivateSimilarResponse = {
  totalQuestions: number;
  candidates: PrivateSimilarCandidate[];
  error?: string;
};

function privateTypeLabel(t: PrivateSimilarCandidate['questionType']): string {
  switch (t) {
    case 'mc':
      return 'Trắc nghiệm';
    case 'tf':
      return 'Đúng / Sai';
    case 'short':
      return 'Trả lời ngắn';
    case 'essay':
      return 'Tự luận';
  }
}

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
  const { offset, onDragStart } = useDraggableOffset(target, popRef);
  const [bankSource, setBankSource] = useState<BankSourceMode>('public');
  const [difficultyMode, setDifficultyMode] = useState<DifficultyMode>('same');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [sourceNodeName, setSourceNodeName] = useState<string | null>(null);

  // Public bank candidates
  const [candidates, setCandidates] = useState<CuratedSimilarCandidate[]>([]);
  const [extraExcluded, setExtraExcluded] = useState<string[]>([]);

  // Private bank candidates
  const [privateQuery, setPrivateQuery] = useState('');
  const [privateTotal, setPrivateTotal] = useState<number | null>(null);
  const [privateCandidates, setPrivateCandidates] = useState<PrivateSimilarCandidate[]>([]);
  const [privateExcluded, setPrivateExcluded] = useState<string[]>([]);

  const fetchPublicCandidates = useCallback(
    async (mode: DifficultyMode, extraExcl: string[]) => {
      setLoading(true);
      setError('');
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

  const fetchPrivateCandidates = useCallback(
    async (queryText: string, exclIds: string[]) => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(basePath('/api/question-bank/similar'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            text: target.text,
            query: queryText.trim() || undefined,
            questionNumber: target.questionNumber ?? 1,
            excludeIds: exclIds,
            limit: 10,
          }),
        });
        const data = (await res.json()) as PrivateSimilarResponse;
        if (!res.ok) {
          throw new Error(data.error || 'Không tải được kho câu hỏi cá nhân.');
        }
        setPrivateTotal(data.totalQuestions ?? 0);
        setPrivateCandidates(data.candidates ?? []);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Không tải được kho câu hỏi cá nhân.');
        setPrivateCandidates([]);
      } finally {
        setLoading(false);
      }
    },
    [target.questionNumber, target.text],
  );

  useEffect(() => {
    if (bankSource === 'public') {
      void fetchPublicCandidates(difficultyMode, extraExcluded);
    } else {
      const timer = setTimeout(() => {
        void fetchPrivateCandidates(privateQuery, privateExcluded);
      }, privateQuery ? 180 : 0);
      return () => clearTimeout(timer);
    }
  }, [
    bankSource,
    difficultyMode,
    extraExcluded,
    fetchPublicCandidates,
    fetchPrivateCandidates,
    privateExcluded,
    privateQuery,
  ]);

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

  const applyPublicSwap = (cand: CuratedSimilarCandidate) => {
    const qNum = target.questionNumber ?? 1;
    onReplace(target.blocks, renderCuratedQuestionHtml(cand, qNum));
    onClose();
  };

  const applyPublicInsertBelow = (cand: CuratedSimilarCandidate) => {
    if (!onInsertAfter) return;
    const tail = target.blocks[target.blocks.length - 1] ?? target.leadEl;
    const qNum = (target.questionNumber ?? 1) + 1;
    onInsertAfter(tail, renderCuratedQuestionHtml(cand, qNum));
    setExtraExcluded((prev) => [...prev, cand.uid]);
  };

  const applyPrivateSwap = (cand: PrivateSimilarCandidate) => {
    onReplace(target.blocks, cand.html);
    onClose();
  };

  const applyPrivateInsertBelow = (cand: PrivateSimilarCandidate) => {
    if (!onInsertAfter) return;
    const tail = target.blocks[target.blocks.length - 1] ?? target.leadEl;
    onInsertAfter(tail, cand.html);
    setPrivateExcluded((prev) => [...prev, cand.id]);
  };

  const applyRandomSwap = () => {
    if (bankSource === 'public') {
      if (!candidates.length) return;
      const picked = candidates[Math.floor(Math.random() * candidates.length)]!;
      applyPublicSwap(picked);
    } else {
      if (!privateCandidates.length) return;
      const picked = privateCandidates[Math.floor(Math.random() * privateCandidates.length)]!;
      applyPrivateSwap(picked);
    }
  };

  const activeCount = bankSource === 'public' ? candidates.length : privateCandidates.length;

  const originalHtml = useMemo(
    () => renderMathInHtml(sanitizeExamHtml(target.html, { renderMath: false })),
    [target.html],
  );

  return (
    <div
      ref={popRef}
      role="dialog"
      aria-label="Đổi câu tương tự tức thì"
      data-similar-swap-popover=""
      style={{ transform: `translate3d(${offset.x}px, ${offset.y}px, 0)` }}
      className="no-print fixed inset-x-3 bottom-3 z-50 flex max-h-[calc(100dvh-4rem)] flex-col overflow-hidden rounded-lg border border-line-strong bg-surface shadow-[var(--shadow-lg)] sm:inset-x-auto sm:top-16 sm:right-4 sm:bottom-auto sm:w-[min(452px,calc(100vw-32px))] sm:max-h-[calc(100dvh-5rem)]"
    >
      {/* Header */}
      <div
        onPointerDown={onDragStart}
        title="Kéo để di chuyển hộp thoại"
        className="flex shrink-0 touch-none cursor-grab select-none items-start justify-between gap-2 border-b border-line bg-surface-2/60 px-3 py-2.5 active:cursor-grabbing"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-ink">
              <RefreshCw className="size-3.5 text-accent" aria-hidden />
              Đổi câu tương tự
            </span>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-ink-3">
            {target.label}
            {bankSource === 'public' && sourceNodeName ? ` · ${sourceNodeName}` : ''}
            {bankSource === 'private' && privateTotal !== null
              ? ` · Kho cá nhân (${privateTotal} câu)`
              : ''}
          </p>
        </div>
        <GripHorizontal className="mt-1 size-4 shrink-0 text-ink-4" aria-hidden />
        <button
          type="button"
          aria-label="Đóng bảng đổi câu tương tự"
          onClick={onClose}
          className="grid size-6 shrink-0 place-items-center rounded-sm text-ink-3 hover:bg-surface-3 hover:text-ink"
        >
          <X className="size-3.5" />
        </button>
      </div>

      <details open className="shrink-0 border-b border-line px-3 py-2">
        <summary className="cursor-pointer text-xs font-semibold text-ink-2">Câu hiện tại</summary>
        <div className="mt-1 max-h-[min(112px,18dvh)] overflow-auto text-xs leading-relaxed text-ink" dangerouslySetInnerHTML={{ __html: originalHtml }} />
      </details>

      {/* Public / Private Bank Switcher */}
      <div className="border-b border-line bg-surface-2/40 px-3 py-1.5">
        <div
          role="tablist"
          aria-label="Nguồn đổi câu hỏi"
          className="grid grid-cols-2 gap-1 rounded-md bg-surface-2 p-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={bankSource === 'public'}
            onClick={() => setBankSource('public')}
            className={cn(
              'inline-flex h-7 items-center justify-center gap-1.5 rounded-sm text-[11.5px] font-medium transition-colors',
              bankSource === 'public'
                ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                : 'text-ink-3 hover:text-ink',
            )}
          >
            <Globe className="size-3" aria-hidden />
            Kho hệ thống
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={bankSource === 'private'}
            onClick={() => setBankSource('private')}
            className={cn(
              'inline-flex h-7 items-center justify-center gap-1.5 rounded-sm text-[11.5px] font-medium transition-colors',
              bankSource === 'private'
                ? 'bg-surface text-accent shadow-[var(--shadow-xs)]'
                : 'text-ink-3 hover:text-ink',
            )}
          >
            <FolderKanban className="size-3" aria-hidden />
            Kho cá nhân
          </button>
        </div>
      </div>

      {/* Sub-Controls: Difficulty Filter (Public) OR Search (Private) + Random Swap */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-line px-3 py-2">
        {bankSource === 'public' ? (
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
        ) : (
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2 text-ink-4" />
            <input
              type="search"
              value={privateQuery}
              onChange={(e) => setPrivateQuery(e.target.value)}
              placeholder="Tìm trong kho cá nhân…"
              aria-label="Tìm câu trong kho cá nhân"
              className="h-7 w-full rounded-md border border-line bg-surface-2 pr-2 pl-6.5 text-[11.5px] text-ink outline-none placeholder:text-ink-4 focus:border-accent focus:bg-surface"
            />
          </div>
        )}

        <button
          type="button"
          disabled={loading || activeCount === 0}
          onClick={applyRandomSwap}
          className="inline-flex h-6.5 shrink-0 items-center gap-1 rounded-md border border-line-strong bg-surface px-2 text-[11px] font-semibold text-ink transition-colors hover:border-accent hover:bg-accent-soft hover:text-accent disabled:opacity-45"
        >
          <Shuffle className="size-3" aria-hidden />
          Đổi ngẫu nhiên
        </button>
      </div>

      {/* Candidate List */}
      <div className="max-h-[460px] min-h-0 flex-1 overflow-y-auto p-2.5">
        {loading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-[12.5px] text-ink-3">
            <Loader2 className="size-4 animate-spin text-accent" />
            {bankSource === 'public'
              ? 'Đang tìm câu tương tự…'
              : 'Đang tìm trong kho cá nhân…'}
          </div>
        ) : error ? (
          <div className="rounded-md bg-danger-soft p-3 text-center text-[12px] text-danger">
            {error}
          </div>
        ) : bankSource === 'public' ? (
          candidates.length === 0 ? (
            <div className="space-y-2 py-6 text-center">
              <p className="text-[12.5px] font-medium text-ink-2">
                Chưa tìm thấy câu tương tự khớp bộ lọc trong Kho hệ thống.
              </p>
              <p className="text-[11.5px] text-ink-4">
                Bạn có thể chuyển sang Kho cá nhân, chọn mức “Bất kỳ” hoặc nhờ Trợ lý AI viết biến
                thể mới.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setBankSource('private')}
                  className="h-7.5 rounded-md border border-line px-3 text-[12px] font-medium text-ink-2 hover:bg-surface-2"
                >
                  Tìm trong Kho cá nhân
                </button>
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
                          ? 'Cùng dạng bài'
                          : cand.matchTier === 'L3-matched'
                            ? 'Cùng chủ đề'
                            : 'Liên quan'}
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
                        {cand.answer
                          ? `Đáp án: ${cand.answer.slice(0, 24)}`
                          : cand.reason || cand.subjectName}
                      </span>
                      <div className="flex shrink-0 items-center gap-1">
                        {onInsertAfter ? (
                          <button
                            type="button"
                            title="Chèn thêm câu này ngay bên dưới (giữ nguyên câu cũ)"
                            onClick={() => applyPublicInsertBelow(cand)}
                            className="inline-flex h-6.5 items-center gap-1 rounded-sm border border-line px-2 text-[11px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
                          >
                            <Plus className="size-3" /> Chèn thêm
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => applyPublicSwap(cand)}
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
          )
        ) : privateCandidates.length === 0 ? (
          <div className="space-y-2 py-6 text-center">
            <p className="text-[12.5px] font-medium text-ink-2">
              {privateTotal === 0
                ? 'Kho câu hỏi cá nhân của bạn chưa có câu nào.'
                : 'Không tìm thấy câu hỏi phù hợp trong kho cá nhân.'}
            </p>
            <p className="text-[11.5px] text-ink-4">
              {privateTotal === 0
                ? 'Khi bạn xuất đề hoặc lưu câu hỏi vào Kho, các câu sẽ tự động xuất hiện tại đây để đổi nhanh.'
                : 'Thử từ khoá khác hoặc chuyển sang Kho hệ thống để lấy câu tương tự.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setBankSource('public')}
                className="h-7.5 rounded-md border border-line px-3 text-[12px] font-medium text-ink-2 hover:bg-surface-2"
              >
                Dùng Kho hệ thống
              </button>
              <Link
                href="/question-bank"
                className="inline-flex h-7.5 items-center rounded-md bg-accent px-3 text-[12px] font-semibold text-white hover:bg-accent-hover"
              >
                Quản lý Kho cá nhân
              </Link>
            </div>
          </div>
        ) : (
          <ul className="space-y-2">
            {privateCandidates.map((cand) => (
              <li
                key={cand.id}
                className="rounded-md border border-line bg-surface p-2.5 transition-colors hover:border-line-strong"
              >
                <div className="mb-1.5 flex flex-wrap items-center gap-1 text-[10.5px]">
                  <span className="rounded-sm bg-accent-soft px-1.5 py-0.5 font-semibold text-accent">
                    {cand.topicLabel}
                  </span>
                  <span className="rounded-sm bg-surface-2 px-1.5 py-0.5 font-medium text-ink-2">
                    {privateTypeLabel(cand.questionType)}
                  </span>
                  {cand.sourceTitle ? (
                    <span className="max-w-[180px] truncate rounded-sm bg-surface-2 px-1.5 py-0.5 text-ink-3">
                      {cand.sourceTitle}
                    </span>
                  ) : null}
                </div>

                <div className="line-clamp-3 text-[12.5px] leading-relaxed text-ink">
                  <MathSpan text={cand.preview || cand.label} />
                </div>

                <div className="mt-2 flex items-center justify-between gap-1.5 border-t border-line pt-2">
                  <span className="truncate text-[10.5px] text-ink-4">
                    {cand.answer ? `Đáp án: ${cand.answer.slice(0, 24)}` : cand.label}
                  </span>
                  <div className="flex shrink-0 items-center gap-1">
                    {onInsertAfter ? (
                      <button
                        type="button"
                        title="Chèn thêm câu này ngay bên dưới"
                        onClick={() => applyPrivateInsertBelow(cand)}
                        className="inline-flex h-6.5 items-center gap-1 rounded-sm border border-line px-2 text-[11px] font-medium text-ink-2 hover:bg-surface-2 hover:text-ink"
                      >
                        <Plus className="size-3" /> Chèn thêm
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => applyPrivateSwap(cand)}
                      className="inline-flex h-6.5 items-center gap-1 rounded-sm bg-accent px-2.5 text-[11px] font-semibold text-white hover:bg-accent-hover"
                    >
                      <Check className="size-3" /> Thay câu này
                    </button>
                  </div>
                </div>
              </li>
            ))}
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
