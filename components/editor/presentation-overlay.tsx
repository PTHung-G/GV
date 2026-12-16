'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  KeyRound,
  LayoutList,
  Maximize2,
  Minimize2,
  Minus,
  Moon,
  Plus,
  Presentation,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { sanitizeExamHtml } from '@/lib/html-sanitize';
import { renderMathInHtml } from '@/lib/math';
import type { AnswerKeyQuestion } from '@/lib/grading/rubric';
import { cn } from '@/lib/utils';

type PresentationSlide = {
  index: number;
  label: string;
  sectionTitle: string;
  renderedHtml: string;
  contextHtml: string;
  answerKey: AnswerKeyQuestion | null;
};

function normalizeQuestionKey(label: string): string {
  const m = /(?:Câu|Bài|Question)\s*(\d+)/iu.exec(label);
  return m ? m[1] : label.trim().toLowerCase();
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function renderKeyText(raw: string): string {
  return renderMathInHtml(escapeHtml(raw).replace(/\n/g, '<br/>'));
}

function parsePresentationSlides(
  rawHtml: string,
  answerKeyQuestions: AnswerKeyQuestion[],
): PresentationSlide[] {
  if (typeof window === 'undefined' || !rawHtml.trim()) return [];
  const tpl = document.createElement('template');
  tpl.innerHTML = sanitizeExamHtml(rawHtml, { renderMath: false });
  const children = Array.from(tpl.content.children) as HTMLElement[];

  const rawSlides: Array<{
    label: string;
    sectionTitle: string;
    blocks: HTMLElement[];
    contextBlocks: HTMLElement[];
  }> = [];

  let currentSection = '';
  let activeContext: HTMLElement[] = [];

  for (const el of children) {
    if (el.hasAttribute('data-page-spacer') || el.classList.contains('page-break')) continue;
    const txt = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    const hasVisual = Boolean(el.querySelector('img, svg, table, figure'));
    if (!txt && !hasVisual) continue;

    // Skip top exam header box, main title H1, and footer "HẾT"
    if (
      el.classList.contains('doc-header') ||
      el.tagName === 'H1' ||
      /^[-—–\s]*HẾT[-—–\s]*$/iu.test(txt) ||
      /^Thí sinh không được sử dụng tài liệu/iu.test(txt)
    ) {
      continue;
    }

    // Section heading (PHẦN I, PHẦN II, H2, H3)
    if (
      el.tagName === 'H2' ||
      el.tagName === 'H3' ||
      /^(?:(?:PHẦN|Phần|SECTION)\s+(?:[IVXLC\d]+|[A-Z])|(?:PART|Part|Section)\s+(?:[IVXLC\d]+|[A-Z]))(?=[.:–—-]|\s|$)/u.test(txt)
    ) {
      currentSection = txt;
      activeContext = [];
      continue;
    }

    // Shared reading passage / context block
    if (el.classList.contains('doc-context') || el.classList.contains('reading-passage')) {
      activeContext = [el];
      continue;
    }

    // Detect start of a new question
    const qMatch = /^((?:Câu|Bài|Question)\s+\d+)/iu.exec(txt);
    if (qMatch || el.classList.contains('doc-question')) {
      rawSlides.push({
        label: qMatch ? qMatch[1] : `Câu ${rawSlides.length + 1}`,
        sectionTitle: currentSection,
        blocks: [el],
        contextBlocks: activeContext.slice(),
      });
      continue;
    }

    // Attach continuation blocks (options grid, sub-parts a/b/c/d, figures, tables) to active question
    if (rawSlides.length > 0) {
      rawSlides[rawSlides.length - 1].blocks.push(el);
    }
  }

  // Match each slide to its corresponding answer-key item cleanly
  const usedKeyIndices = new Set<number>();
  const findAnswerForSlide = (slideIdx: number, label: string): AnswerKeyQuestion | null => {
    if (!answerKeyQuestions.length) return null;
    // 1. Direct positional match if count matches and label number aligns
    const slideNum = normalizeQuestionKey(label);
    const byPos = answerKeyQuestions[slideIdx];
    if (byPos && !usedKeyIndices.has(slideIdx) && normalizeQuestionKey(byPos.label) === slideNum) {
      usedKeyIndices.add(slideIdx);
      return byPos;
    }
    // 2. First unused key with matching question number
    const matchedIdx = answerKeyQuestions.findIndex(
      (q, i) => !usedKeyIndices.has(i) && normalizeQuestionKey(q.label) === slideNum,
    );
    if (matchedIdx >= 0) {
      usedKeyIndices.add(matchedIdx);
      return answerKeyQuestions[matchedIdx];
    }
    // 3. Fallback positional if counts are identical
    if (answerKeyQuestions.length === rawSlides.length && byPos && !usedKeyIndices.has(slideIdx)) {
      usedKeyIndices.add(slideIdx);
      return byPos;
    }
    return null;
  };

  return rawSlides.map((slide, idx) => {
    const bodyRaw = slide.blocks.map((b) => b.outerHTML).join('\n');
    const contextRaw = slide.contextBlocks.map((b) => b.outerHTML).join('\n');
    return {
      index: idx,
      label: slide.label,
      sectionTitle: slide.sectionTitle,
      renderedHtml: renderMathInHtml(bodyRaw),
      contextHtml: contextRaw ? renderMathInHtml(contextRaw) : '',
      answerKey: findAnswerForSlide(idx, slide.label),
    };
  });
}

const FONT_SCALES = [115, 130, 145, 165, 185] as const;

export function PresentationOverlay({
  open,
  onClose,
  title,
  examHtml,
  answerKeyQuestions = [],
  onGenerateAnswerKey,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  examHtml: string;
  answerKeyQuestions?: AnswerKeyQuestion[];
  onGenerateAnswerKey?: () => void;
}) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [revealedIds, setRevealedIds] = useState<Set<number>>(() => new Set());
  const [viewMode, setViewMode] = useState<'slide' | 'scroll'>('slide');
  const [scaleIdx, setScaleIdx] = useState(2); // 145% default for crisp projector visibility
  const [darkBoard, setDarkBoard] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const slides = useMemo(
    () => (open ? parsePresentationSlides(examHtml, answerKeyQuestions) : []),
    [open, examHtml, answerKeyQuestions],
  );

  const fullRenderedHtml = useMemo(
    () => (open && viewMode === 'scroll' ? renderMathInHtml(sanitizeExamHtml(examHtml, { renderMath: false })) : ''),
    [open, viewMode, examHtml],
  );

  useEffect(() => {
    if (!open) return;
    setCurrentIndex(0);
    setRevealedIds(new Set());
  }, [open, examHtml]);

  useEffect(() => {
    if (!open) return;
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, [open]);

  const toggleFullscreen = () => {
    if (typeof document === 'undefined') return;
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      void document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleClose = () => {
    if (typeof document !== 'undefined' && document.fullscreenElement) {
      void document.exitFullscreen?.().catch(() => {});
    }
    onClose();
  };

  const toggleRevealCurrent = () => {
    setRevealedIds((prev) => {
      const next = new Set(prev);
      if (next.has(currentIndex)) next.delete(currentIndex);
      else next.add(currentIndex);
      return next;
    });
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
        return;
      }
      if (viewMode === 'slide' && slides.length > 0) {
        if (e.key === 'ArrowRight' || e.key === 'PageDown') {
          e.preventDefault();
          setCurrentIndex((i) => Math.min(slides.length - 1, i + 1));
        } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          e.preventDefault();
          setCurrentIndex((i) => Math.max(0, i - 1));
        } else if (e.key === ' ' && !(e.target instanceof HTMLButtonElement)) {
          e.preventDefault();
          toggleRevealCurrent();
        }
      }
      if (e.key === '+' || e.key === '=') {
        setScaleIdx((s) => Math.min(FONT_SCALES.length - 1, s + 1));
      } else if (e.key === '-') {
        setScaleIdx((s) => Math.max(0, s - 1));
      } else if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey) {
        toggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, viewMode, slides.length, currentIndex]);

  if (!open) return null;

  const fontScale = FONT_SCALES[scaleIdx];
  const currentSlide = slides[currentIndex] ?? null;
  const isRevealed = revealedIds.has(currentIndex);
  const hasAnyAnswerKey = answerKeyQuestions.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Chế độ chữa bài & trình chiếu lớp học"
      data-presentation-overlay=""
      className={cn(
        'fixed inset-0 z-50 flex flex-col transition-colors',
        darkBoard ? 'bg-[#0F172A] text-[#F1F5F9]' : 'bg-[#F8FAFC] text-[#0F172A]',
      )}
    >
      {/* Top classroom control bar */}
      <header
        className={cn(
          'flex h-13 shrink-0 items-center justify-between gap-2 border-b px-3 sm:px-5',
          darkBoard ? 'border-slate-800 bg-[#1E293B]' : 'border-slate-200 bg-white',
        )}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className={cn(
              'grid size-8 shrink-0 place-items-center rounded-lg',
              darkBoard ? 'bg-indigo-500/20 text-indigo-300' : 'bg-accent-soft text-accent',
            )}
          >
            <Presentation className="size-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-[14px] font-semibold">{title || 'Trình chiếu chữa bài'}</h2>
            <p className={cn('text-[11px]', darkBoard ? 'text-slate-400' : 'text-slate-500')}>
              {slides.length > 0
                ? `${slides.length} câu hỏi · Phím ←/→ chuyển câu · Space hiện đáp án · Esc thoát`
                : 'Chế độ trình chiếu phóng to'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Slide vs Scroll toggle */}
          {slides.length > 0 ? (
            <div
              className={cn(
                'hidden items-center rounded-lg border p-0.5 text-[11.5px] font-medium sm:flex',
                darkBoard ? 'border-slate-700 bg-slate-900/60' : 'border-slate-200 bg-slate-100',
              )}
            >
              <button
                type="button"
                onClick={() => setViewMode('slide')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors',
                  viewMode === 'slide'
                    ? darkBoard
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-slate-900 shadow-xs'
                    : darkBoard
                      ? 'text-slate-400 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900',
                )}
              >
                <Presentation className="size-3.5" /> Từng câu
              </button>
              <button
                type="button"
                onClick={() => setViewMode('scroll')}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md px-2.5 py-1 transition-colors',
                  viewMode === 'scroll'
                    ? darkBoard
                      ? 'bg-indigo-600 text-white'
                      : 'bg-white text-slate-900 shadow-xs'
                    : darkBoard
                      ? 'text-slate-400 hover:text-white'
                      : 'text-slate-600 hover:text-slate-900',
                )}
              >
                <LayoutList className="size-3.5" /> Cả đề
              </button>
            </div>
          ) : null}

          {/* Font size adjuster */}
          <div
            className={cn(
              'flex items-center rounded-lg border',
              darkBoard ? 'border-slate-700 bg-slate-900/60' : 'border-slate-200 bg-slate-50',
            )}
          >
            <button
              type="button"
              aria-label="Giảm cỡ chữ"
              title="Giảm cỡ chữ (-)"
              disabled={scaleIdx === 0}
              onClick={() => setScaleIdx((s) => Math.max(0, s - 1))}
              className="grid size-8 place-items-center rounded-l-lg hover:bg-black/5 disabled:opacity-35"
            >
              <Minus className="size-3.5" />
            </button>
            <span className="min-w-[44px] text-center text-[11.5px] font-semibold tabular-nums">
              {fontScale}%
            </span>
            <button
              type="button"
              aria-label="Tăng cỡ chữ"
              title="Tăng cỡ chữ (+)"
              disabled={scaleIdx === FONT_SCALES.length - 1}
              onClick={() => setScaleIdx((s) => Math.min(FONT_SCALES.length - 1, s + 1))}
              className="grid size-8 place-items-center rounded-r-lg hover:bg-black/5 disabled:opacity-35"
            >
              <Plus className="size-3.5" />
            </button>
          </div>

          {/* Dark/Light board toggle */}
          <button
            type="button"
            aria-label={darkBoard ? 'Chuyển nền sáng' : 'Chuyển bảng tối chống chói'}
            title={darkBoard ? 'Nền sáng' : 'Bảng tối chống chói'}
            onClick={() => setDarkBoard((v) => !v)}
            className={cn(
              'grid size-8 place-items-center rounded-lg border transition-colors',
              darkBoard
                ? 'border-slate-700 bg-slate-800 text-amber-300 hover:bg-slate-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100',
            )}
          >
            {darkBoard ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>

          {/* Browser fullscreen */}
          <button
            type="button"
            aria-label={isFullscreen ? 'Thu nhỏ màn hình' : 'Toàn màn hình'}
            title="Toàn màn hình (F)"
            onClick={toggleFullscreen}
            className={cn(
              'hidden size-8 place-items-center rounded-lg border transition-colors sm:grid',
              darkBoard
                ? 'border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100',
            )}
          >
            {isFullscreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
          </button>

          {/* Close button */}
          <button
            type="button"
            onClick={handleClose}
            className={cn(
              'inline-flex h-8 items-center gap-1 rounded-lg px-3 text-[12.5px] font-semibold transition-colors',
              darkBoard
                ? 'bg-slate-700 text-white hover:bg-slate-600'
                : 'bg-slate-900 text-white hover:bg-slate-800',
            )}
          >
            <X className="size-3.5" />
            <span>Thoát</span>
          </button>
        </div>
      </header>

      {/* Main projection stage */}
      <main className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-10 sm:py-8">
        {slides.length === 0 ? (
          <div className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-8 text-slate-900 shadow-sm">
            {examHtml.replace(/<[^>]+>/g, '').trim() ? (
              <div
                style={{ fontSize: `${fontScale}%` }}
                className="leading-relaxed [&_figure]:my-4 [&_figure_img]:mx-auto [&_figure_svg]:mx-auto [&_h1]:mb-3 [&_h1]:text-center [&_h1]:font-bold [&_p]:mb-3"
                dangerouslySetInnerHTML={{
                  __html: renderMathInHtml(sanitizeExamHtml(examHtml, { renderMath: false })),
                }}
              />
            ) : (
              <p className="py-12 text-center text-base text-slate-500">
                Đề thi chưa có nội dung câu hỏi để trình chiếu.
              </p>
            )}
          </div>
        ) : viewMode === 'scroll' ? (
          <div
            className={cn(
              'mx-auto max-w-5xl rounded-2xl border p-6 shadow-sm sm:p-10',
              darkBoard
                ? 'border-slate-800 bg-[#1E293B] text-slate-100 [&_figure_svg]:rounded-lg [&_figure_svg]:bg-white [&_figure_svg]:p-2'
                : 'border-slate-200 bg-white text-slate-900',
            )}
          >
            <div
              style={{ fontSize: `${fontScale}%` }}
              className="leading-relaxed [&_figure]:my-4 [&_figure_img]:mx-auto [&_figure_svg]:mx-auto [&_h1]:mb-3 [&_h1]:text-center [&_h1]:font-bold [&_h3]:mt-6 [&_h3]:mb-3 [&_h3]:font-bold [&_p]:mb-2.5 [&_.doc-grid]:my-2.5 [&_.doc-grid]:grid [&_.doc-grid]:grid-cols-2 [&_.doc-grid]:gap-2.5"
              dangerouslySetInnerHTML={{ __html: fullRenderedHtml }}
            />
          </div>
        ) : currentSlide ? (
          <div className="mx-auto flex max-w-5xl flex-col gap-5">
            {/* Slide meta header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={cn(
                    'rounded-full px-3 py-1 text-xs font-bold tracking-wide uppercase',
                    darkBoard ? 'bg-indigo-500/20 text-indigo-300' : 'bg-accent-soft text-accent',
                  )}
                >
                  {currentSlide.label} / {slides.length}
                </span>
                {currentSlide.sectionTitle ? (
                  <span
                    className={cn(
                      'text-xs font-semibold',
                      darkBoard ? 'text-slate-300' : 'text-slate-600',
                    )}
                  >
                    {currentSlide.sectionTitle}
                  </span>
                ) : null}
                {currentSlide.answerKey?.points ? (
                  <span
                    className={cn(
                      'rounded-full border px-2.5 py-0.5 text-xs font-medium',
                      darkBoard
                        ? 'border-slate-700 bg-slate-800 text-slate-300'
                        : 'border-slate-200 bg-white text-slate-600',
                    )}
                  >
                    {currentSlide.answerKey.points} điểm
                  </span>
                ) : null}
              </div>

              {/* Reveal Answer button */}
              {currentSlide.answerKey ? (
                <button
                  type="button"
                  onClick={toggleRevealCurrent}
                  className={cn(
                    'inline-flex h-9 items-center gap-2 rounded-lg px-4 text-[13px] font-semibold transition-colors',
                    isRevealed
                      ? darkBoard
                        ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                        : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                      : 'bg-accent text-white hover:bg-accent-hover',
                  )}
                >
                  {isRevealed ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  <span>{isRevealed ? 'Ẩn đáp án & lời giải' : 'Hiện đáp án & lời giải (Space)'}</span>
                </button>
              ) : !hasAnyAnswerKey && onGenerateAnswerKey ? (
                <button
                  type="button"
                  onClick={() => {
                    handleClose();
                    onGenerateAnswerKey();
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-accent/40 bg-accent-soft px-3.5 text-[12.5px] font-semibold text-accent hover:bg-accent hover:text-white"
                >
                  <Sparkles className="size-3.5" />
                  <span>Tạo Đáp án &amp; Barem để chữa bài</span>
                </button>
              ) : null}
            </div>

            {/* Optional shared reading passage / context */}
            {currentSlide.contextHtml ? (
              <div
                style={{ fontSize: `${Math.max(105, fontScale - 15)}%` }}
                className={cn(
                  'rounded-xl border p-5 leading-relaxed',
                  darkBoard
                    ? 'border-slate-700 bg-slate-800/70 text-slate-200'
                    : 'border-slate-200 bg-slate-50 text-slate-800',
                )}
                dangerouslySetInnerHTML={{ __html: currentSlide.contextHtml }}
              />
            ) : null}

            {/* Enlarged Question Card */}
            <article
              className={cn(
                'rounded-2xl border p-6 shadow-sm sm:p-10',
                darkBoard
                  ? 'border-slate-800 bg-[#1E293B] text-slate-100 [&_figure_svg]:rounded-lg [&_figure_svg]:bg-white [&_figure_svg]:p-3 [&_table]:border-slate-600 [&_td]:border-slate-600 [&_th]:border-slate-600'
                  : 'border-slate-200 bg-white text-slate-900',
              )}
            >
              <div
                style={{ fontSize: `${fontScale}%` }}
                className="leading-[1.65] [&_figure]:my-5 [&_figure_img]:mx-auto [&_figure_img]:max-h-[420px] [&_figure_img]:rounded-lg [&_figure_svg]:mx-auto [&_figure_svg]:max-h-[380px] [&_figure_svg]:w-auto [&_p]:mb-3 [&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_td]:border [&_td]:px-3 [&_td]:py-2 [&_th]:border [&_th]:px-3 [&_th]:py-2 [&_.doc-grid]:mt-4 [&_.doc-grid]:grid [&_.doc-grid]:grid-cols-1 [&_.doc-grid]:gap-3 sm:[&_.doc-grid]:grid-cols-2 [&_.doc-grid-cell]:rounded-xl [&_.doc-grid-cell]:border [&_.doc-grid-cell]:border-current/15 [&_.doc-grid-cell]:px-4 [&_.doc-grid-cell]:py-2.5"
                dangerouslySetInnerHTML={{ __html: currentSlide.renderedHtml }}
              />
            </article>

            {/* Revealed Answer & Solution Panel */}
            {isRevealed && currentSlide.answerKey ? (
              <section
                data-presentation-answer=""
                className={cn(
                  'rounded-2xl border-2 p-6 sm:p-8',
                  darkBoard
                    ? 'border-emerald-500/50 bg-emerald-950/40 text-emerald-50'
                    : 'border-emerald-500/40 bg-emerald-50/90 text-emerald-950',
                )}
              >
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <CheckCircle2 className="size-5 shrink-0 text-emerald-500" />
                  <h3 className="text-base font-bold">
                    Đáp án &amp; Hướng dẫn chấm ({currentSlide.answerKey.label})
                  </h3>
                  {currentSlide.answerKey.points ? (
                    <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-xs font-semibold text-white">
                      {currentSlide.answerKey.points} điểm
                    </span>
                  ) : null}
                </div>

                {currentSlide.answerKey.statements ? (
                  <div
                    style={{ fontSize: `${Math.max(110, fontScale - 10)}%` }}
                    className="mb-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4"
                  >
                    {(['a', 'b', 'c', 'd'] as const).map((k) => {
                      const val = currentSlide.answerKey?.statements?.[k];
                      return (
                        <div
                          key={k}
                          className={cn(
                            'rounded-xl border px-3.5 py-2 font-semibold',
                            val
                              ? darkBoard
                                ? 'border-emerald-500/40 bg-emerald-900/40 text-emerald-200'
                                : 'border-emerald-300 bg-white text-emerald-800'
                              : darkBoard
                                ? 'border-rose-500/40 bg-rose-900/30 text-rose-200'
                                : 'border-rose-200 bg-white text-rose-700',
                          )}
                        >
                          {k}) {val ? 'Đúng' : 'Sai'}
                        </div>
                      );
                    })}
                  </div>
                ) : currentSlide.answerKey.answer ? (
                  <div
                    style={{ fontSize: `${Math.max(115, fontScale - 5)}%` }}
                    className="mb-3 flex items-baseline gap-2.5 font-semibold"
                  >
                    <KeyRound className="size-5 shrink-0 text-emerald-500" />
                    <div
                      dangerouslySetInnerHTML={{
                        __html: renderKeyText(currentSlide.answerKey.answer),
                      }}
                    />
                  </div>
                ) : null}

                {currentSlide.answerKey.steps?.length ? (
                  <ol
                    style={{ fontSize: `${Math.max(105, fontScale - 15)}%` }}
                    className="mt-3 space-y-2 border-t border-emerald-500/20 pt-3 leading-relaxed"
                  >
                    {currentSlide.answerKey.steps.map((step, i) => (
                      <li key={i} className="flex items-start justify-between gap-4">
                        <div
                          className="min-w-0 flex-1"
                          dangerouslySetInnerHTML={{ __html: renderKeyText(step.text) }}
                        />
                        {step.points ? (
                          <span className="shrink-0 rounded-md bg-emerald-600/15 px-2 py-0.5 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
                            {step.points} đ
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ol>
                ) : null}
              </section>
            ) : null}
          </div>
        ) : null}
      </main>

      {/* Bottom Question Navigator Strip (Slide mode only) */}
      {viewMode === 'slide' && slides.length > 0 ? (
        <footer
          className={cn(
            'flex shrink-0 items-center justify-between gap-3 border-t px-3 py-2.5 sm:px-5',
            darkBoard ? 'border-slate-800 bg-[#1E293B]' : 'border-slate-200 bg-white',
          )}
        >
          <button
            type="button"
            disabled={currentIndex === 0}
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            className={cn(
              'inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border px-3 text-[13px] font-medium transition-colors disabled:opacity-35',
              darkBoard
                ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100',
            )}
          >
            <ChevronLeft className="size-4" />
            <span className="hidden sm:inline">Câu trước</span>
          </button>

          <div className="flex min-w-0 flex-1 items-center justify-center gap-1 overflow-x-auto py-0.5">
            {slides.map((s, idx) => {
              const active = idx === currentIndex;
              const revealed = revealedIds.has(idx);
              return (
                <button
                  key={`${s.label}-${idx}`}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={cn(
                    'h-8 min-w-[34px] shrink-0 rounded-lg px-2 text-[12px] font-semibold transition-colors tabular-nums',
                    active
                      ? 'bg-accent text-white shadow-xs'
                      : revealed
                        ? darkBoard
                          ? 'bg-emerald-900/50 text-emerald-300 hover:bg-emerald-800/60'
                          : 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200'
                        : darkBoard
                          ? 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200',
                  )}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={currentIndex >= slides.length - 1}
            onClick={() => setCurrentIndex((i) => Math.min(slides.length - 1, i + 1))}
            className={cn(
              'inline-flex h-9 shrink-0 items-center gap-1 rounded-lg border px-3 text-[13px] font-medium transition-colors disabled:opacity-35',
              darkBoard
                ? 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100',
            )}
          >
            <span className="hidden sm:inline">Câu tiếp</span>
            <ChevronRight className="size-4" />
          </button>
        </footer>
      ) : null}
    </div>
  );
}
