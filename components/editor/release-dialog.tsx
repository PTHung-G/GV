'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileDown,
  Layers,
  Loader2,
  Printer,
  Shuffle,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { downloadDocx, safeDocxFilename } from '@/lib/docx-export';
import { downloadPdf } from '@/lib/pdf-download';
import { examContentHash } from '@/lib/exam-revision';
import { parsePoints, type AnswerKeyQuestion } from '@/lib/grading/rubric';
import { RubricEditorDialog, seedQuestionsFromHtml } from './rubric-editor-dialog';
import {
  exportKeyStatus,
  exportPrintHtml,
  type ExportSnapshot,
} from '@/lib/editor-export';
import type { ReleaseBuild, ReleaseInput } from '@/lib/exam-release/types';
import { parseAnswerKeyHtml } from '@/lib/grading/answer-key-html';
import { renderAnswerKeyHtml } from '@/lib/grading/answer-key-render';
import { splitEmbeddedAnswerKey } from '@/lib/exam-answer-split';
import { escapeHtml } from '@/lib/editor-model';
import { renderMathInHtml } from '@/lib/math';
import { cn } from '@/lib/utils';

type Summary = {
  id: string;
  title: string;
  createdAt: string;
  variantCount?: number;
};

const CODE_PRESETS = [
  { label: '2 mã', value: '101, 102' },
  { label: '4 mã', value: '101, 102, 103, 104' },
  { label: '6 mã', value: '101, 102, 103, 104, 105, 106' },
  { label: '1 mã gốc', value: '101' },
] as const;

export function ReleaseDialog({
  snapshot,
  hidden = false,
  onClose,
  onQuickPrint,
  onSaveAnswerKey,
}: {
  snapshot: ExportSnapshot;
  hidden?: boolean;
  onClose: () => void;
  onQuickPrint: () => void;
  onSaveAnswerKey?: (questions: AnswerKeyQuestion[]) => void;
}) {
  const [codes, setCodes] = useState('101, 102, 103, 104');
  const [seed, setSeed] = useState(() => crypto.randomUUID());
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [shuffleOptions, setShuffleOptions] = useState(true);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [groupsText, setGroupsText] = useState('');
  const [pinned, setPinned] = useState('');
  const [pinnedOptions, setPinnedOptions] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [legacyReviewed, setLegacyReviewed] = useState(false);
  const [preview, setPreview] = useState<ReleaseBuild | null>(null);
  const [previewInput, setPreviewInput] = useState<ReleaseInput | null>(null);
  const [previewView, setPreviewView] = useState<'paper' | 'key' | 'mapping'>('paper');
  const [selectedCode, setSelectedCode] = useState('');
  const [busy, setBusy] = useState<'' | 'ai-key' | 'preview' | 'publish' | 'docx'>('');
  const [error, setError] = useState('');
  const [releases, setReleases] = useState<Summary[]>([]);
  const [published, setPublished] = useState<{ id: string; title: string } | null>(null);
  const [printHtml, setPrintHtml] = useState('');
  const [printPending, setPrintPending] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [artifact, setArtifact] = useState<'exam' | 'key' | 'sheet'>('exam');
  const [ready, setReady] = useState(false);
  const [rubricOpen, setRubricOpen] = useState(false);
  const [editedQuestions, setEditedQuestions] = useState<AnswerKeyQuestion[] | null>(null);
  const [classId, setClassId] = useState('');
  const [savedClasses, setSavedClasses] = useState<
    Array<{ id: string; name: string; studentCount: number }>
  >([]);

  const frame = useRef<HTMLIFrameElement>(null);
  const modal = useRef<HTMLElement>(null);
  const idempotency = useRef(crypto.randomUUID());

  // Gateways/CDNs may force X-Frame-Options on frame-navigations, so the
  // published preview is fetched with the session and rendered via srcDoc —
  // the same sandboxed preview contract as the pre-release view.
  useEffect(() => {
    if (!published) {
      setPrintHtml('');
      return;
    }
    let cancelled = false;
    setPrintPending(true);
    void (async () => {
      try {
        const res = await fetch(basePath(`/api/exam-releases/${published.id}/print?kind=${artifact}`));
        const html = res.ok ? await res.text() : '';
        if (!cancelled) setPrintHtml(html);
      } catch {
        if (!cancelled) setPrintHtml('');
      } finally {
        if (!cancelled) setPrintPending(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [published, artifact]);

  const status = editedQuestions ? 'current' : exportKeyStatus(snapshot);
  const effectiveHash = editedQuestions
    ? examContentHash(snapshot.content)
    : snapshot.answerKey?.sourceContentHash;

  const keyQuestions = useMemo(
    () =>
      editedQuestions ??
      (snapshot.answerKey?.answerKeyQuestions?.length
        ? snapshot.answerKey.answerKeyQuestions
        : parseAnswerKeyHtml(snapshot.answerKey?.content ?? '')),
    [editedQuestions, snapshot.answerKey?.answerKeyQuestions, snapshot.answerKey?.content],
  );

  const detectedCount = useMemo(
    () => seedQuestionsFromHtml(snapshot.content).length,
    [snapshot.content],
  );

  const totalKeyPoints = useMemo(() => {
    const sum = keyQuestions.reduce((acc, q) => acc + (parsePoints(q.points) ?? 0), 0);
    return (Math.round(sum * 100) / 100).toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
  }, [keyQuestions]);

  const parseNumberList = (value: string) =>
    value.trim()
      ? value.split(/[,;\s]+/).map((n) => {
          if (!/^\d+$/.test(n)) {
            throw new Error('Số câu phải là số nguyên dương, phân cách bằng dấu phẩy.');
          }
          return Number(n);
        })
      : [];

  const invalidate = () => {
    setPreview(null);
    setPreviewInput(null);
    setReviewed(false);
    setError('');
    setReady(false);
    idempotency.current = crypto.randomUUID();
  };

  useEffect(() => {
    if (hidden) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modal.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener('keydown', handler);
      previous?.focus();
    };
  }, [hidden, onClose]);

  useEffect(() => {
    let active = true;
    fetch(basePath('/api/classes'), { cache: 'no-store' })
      .then(async (r) => {
        const d = (await r.json()) as {
          classes?: Array<{ id: string; name: string; studentCount: number }>;
        };
        if (r.ok && active && d.classes) setSavedClasses(d.classes);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!snapshot.sourceExamId) return;
    let active = true;
    fetch(
      basePath(`/api/exam-releases?sourceExamId=${encodeURIComponent(snapshot.sourceExamId)}`),
    )
      .then(async (r) => {
        const d = (await r.json()) as { releases?: Summary[] };
        if (r.ok && active) setReleases(d.releases ?? []);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [snapshot.sourceExamId]);

  const handleGenerateAiKey = async () => {
    if (busy) return;
    setBusy('ai-key');
    setError('');
    try {
      const res = await fetch(basePath('/api/exam-answer-key'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ exam: { title: snapshot.title, content: snapshot.content } }),
      });
      const data = (await res.json()) as {
        codes?: Array<{ questions?: AnswerKeyQuestion[] }>;
        error?: string;
        message?: string;
      };
      const qs = data.codes?.[0]?.questions ?? [];
      if (!res.ok || !qs.length) {
        throw new Error(data.error || data.message || 'AI chưa tạo được đáp án tự động.');
      }
      setEditedQuestions(qs);
      onSaveAnswerKey?.(qs);
      invalidate();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không gọi được AI tạo đáp án.');
    } finally {
      setBusy('');
    }
  };

  const buildInput = (): ReleaseInput => {
    if (!snapshot.sourceExamId) {
      throw new Error('Hãy lưu đề vào tài khoản trước khi chốt bộ in.');
    }
    if (status === 'stale') {
      throw new Error('Đề vừa chỉnh sửa so với barem. Bấm “Cập nhật bằng AI” hoặc “Sửa barem” trước.');
    }
    if (status === 'unverified' && !legacyReviewed) {
      throw new Error('Hãy tích xác nhận đã đối chiếu barem cũ với đề hiện tại.');
    }
    if (!keyQuestions.length) {
      throw new Error('Cần có đáp án & điểm từng câu để trộn mã đề và tạo đợt chấm.');
    }
    const parsedCodes = codes.split(/[,;\s]+/).filter(Boolean);
    const shouldTransform =
      parsedCodes.length === 1 && !shuffleQuestions && !shuffleOptions
        ? false
        : shuffleQuestions || shuffleOptions;

    return {
      sourceExamId: snapshot.sourceExamId,
      title: snapshot.title,
      content: snapshot.content,
      answerKey: keyQuestions,
      sourceContentHash: effectiveHash,
      reviewed: true,
      codes: parsedCodes,
      seed,
      shuffleQuestions: shouldTransform ? shuffleQuestions : false,
      globalInstructionsReviewed: true,
      shuffleOptions: shouldTransform ? shuffleOptions : false,
      groups: groupsText
        .split(/\n|;/)
        .filter((s) => s.trim())
        .map((s) => ({ questionNos: parseNumberList(s) })),
      pinnedQuestionNos: parseNumberList(pinned),
      pinnedOptionNos: parseNumberList(pinnedOptions),
      recipes: [],
      ...(classId ? { classId } : {}),
    };
  };

  const generate = async (overrideSeed?: string) => {
    setBusy('preview');
    setError('');
    setReviewed(false);
    setReady(false);
    try {
      const base = buildInput();
      const input = overrideSeed ? { ...base, seed: overrideSeed } : base;
      const r = await fetch(basePath('/api/exam-releases/preview'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(input),
      });
      const d = (await r.json()) as ReleaseBuild & { error?: string };
      if (!r.ok) throw new Error(d.error || 'Không tạo được bản xem trước các mã đề.');
      setPreview(d);
      setPreviewInput(input);
      setPreviewView('paper');
      setSelectedCode(d.variants[0]?.code ?? '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không xem trước được các mã đề.');
    } finally {
      setBusy('');
    }
  };

  const publish = async () => {
    if (!previewInput || !reviewed) return;
    setBusy('publish');
    setError('');
    try {
      const r = await fetch(basePath('/api/exam-releases'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          input: previewInput,
          idempotencyKey: idempotency.current,
        }),
      });
      const d = (await r.json()) as { release?: { id: string; title: string }; error?: string };
      if (!r.ok || !d.release) throw new Error(d.error || 'Không chốt được bộ in.');
      setPublished(d.release);
      setArtifact('exam');
      setReady(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không chốt được bộ in.');
    } finally {
      setBusy('');
    }
  };

  const variant = preview?.variants.find((v) => v.code === selectedCode);
  const cleanStudentContent = useMemo(
    () => splitEmbeddedAnswerKey(snapshot.content).cleanExamHtml,
    [snapshot.content],
  );
  const variantKeyHtml = useMemo(() => {
    if (!variant || typeof document === 'undefined') return '';
    return renderAnswerKeyHtml(variant.answerKey, document);
  }, [variant]);

  const previewHtml = useMemo(() => {
    if (variant && previewView === 'key') {
      return exportPrintHtml(
        `${snapshot.title} — Đáp án & Barem Mã ${variant.code}`,
        `<p style="text-align:right;font-size:11pt;margin-bottom:6px"><b>Mã đề ${escapeHtml(variant.code)} · Bản chấm giáo viên</b></p>${variantKeyHtml}`,
      );
    }
    if (variant) {
      const hasInlineCodeBanner = new RegExp(`Mã\\s*đề\\s+${variant.code}\\b`, 'iu').test(
        variant.examHtml,
      );
      const codeStrip = hasInlineCodeBanner
        ? ''
        : `<p style="text-align:right;font-size:11pt;margin-bottom:6px"><b>Mã đề ${escapeHtml(variant.code)}</b></p>`;
      return exportPrintHtml(
        `${snapshot.title} — Mã đề ${variant.code}`,
        `${codeStrip}${variant.examHtml}`,
      );
    }
    return exportPrintHtml(snapshot.title, cleanStudentContent);
  }, [variant, previewView, variantKeyHtml, snapshot.title, cleanStudentContent]);

  const canGenerate =
    !busy &&
    status !== 'stale' &&
    status !== 'missing' &&
    keyQuestions.length > 0 &&
    (status !== 'unverified' || legacyReviewed);

  return (
    <div
      className={cn(
        'fixed inset-0 z-[60] flex items-center justify-center bg-ink/40 p-2 backdrop-blur-[1px] sm:p-5',
        hidden && 'hidden',
      )}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        ref={modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="release-title"
        className="flex h-[90dvh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--shadow-lg)]"
      >
        {/* Top Studio Header + Clear 2-Mode Switcher */}
        <header className="shrink-0 border-b border-line bg-surface px-5 py-3">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="release-title" className="text-[16px] font-semibold text-ink">
                Xuất đề &amp; Bộ mã đề
              </h2>
              <p className="mt-0.5 text-[12px] text-ink-3">
                Trộn nhiều mã đề độc lập kèm phiếu OMR chấm tự động, hoặc xuất nhanh PDF / Word (.docx).
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {!published ? (
                <div className="hidden rounded-md bg-surface-2 p-0.5 text-[12.5px] lg:flex">
                  <button
                    type="button"
                    aria-pressed="true"
                    className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-sm bg-surface px-3 font-semibold text-ink shadow-[var(--shadow-xs)]"
                  >
                    <Layers className="size-3.5 text-accent" />
                    <span>Trộn mã đề &amp; Chốt chấm</span>
                  </button>
                  <button
                    type="button"
                    onClick={onQuickPrint}
                    className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-sm px-3 font-medium text-ink-3 transition-colors hover:text-ink"
                  >
                    <Printer className="size-3.5" />
                    <span>Xuất nhanh PDF · Word · Phiếu OMR</span>
                  </button>
                </div>
              ) : null}

              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng bộ mã đề"
                className="grid size-8 shrink-0 place-items-center rounded-md text-ink-3 hover:bg-surface-3 hover:text-ink"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          {!published ? (
            <div className="mt-2.5 inline-flex max-w-full overflow-x-auto rounded-md bg-surface-2 p-0.5 text-[12px] lg:hidden">
              <button
                type="button"
                aria-pressed="true"
                className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-sm bg-surface px-2.5 font-semibold text-ink shadow-[var(--shadow-xs)]"
              >
                <Layers className="size-3.5 text-accent" />
                <span>Trộn mã đề &amp; Chốt chấm</span>
              </button>
              <button
                type="button"
                onClick={onQuickPrint}
                className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-sm px-2.5 font-medium text-ink-3 transition-colors hover:text-ink"
              >
                <Printer className="size-3.5" />
                <span>Xuất nhanh PDF · Word · Phiếu OMR</span>
              </button>
            </div>
          ) : null}
        </header>

        {/* Main Workspace Body */}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-4 lg:overflow-hidden">
          {published ? (
            <div className="flex min-h-0 flex-1 flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-ok/30 bg-ok-soft px-4 py-3 text-[13px] text-ink">
                <div>
                  <strong className="font-semibold text-ok">
                    Đã chốt bộ in: {published.title}
                  </strong>
                  <p className="mt-0.5 text-[12px] text-ink-2">
                    Đợt chấm và phiếu OMR có mã QR riêng cho từng mã đề đã sẵn sàng.
                  </p>
                </div>
                <a
                  href={basePath(`/exam-releases/${published.id}`)}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-ok px-3 text-[12.5px] font-semibold text-white hover:opacity-95"
                >
                  <span>Mở bộ in &amp; chụp chấm</span>
                  <ExternalLink className="size-3.5" />
                </a>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {(['exam', 'key', 'sheet'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => {
                      setArtifact(k);
                      setReady(false);
                    }}
                    className={cn(
                      'h-8 rounded-md border px-3 text-[12.5px] font-medium transition-colors',
                      artifact === k
                        ? 'border-accent bg-accent-soft font-semibold text-accent'
                        : 'border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink',
                    )}
                  >
                    {k === 'exam'
                      ? 'Đề thi các mã'
                      : k === 'key'
                        ? 'Đáp án & barem'
                        : 'Phiếu tô trắc nghiệm'}
                  </button>
                ))}
              </div>

              {printPending ? (
                <div className="grid min-h-0 flex-1 place-items-center text-[13px] text-ink-3">
                  <span className="inline-flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin text-accent" /> Đang dựng bản in…
                  </span>
                </div>
              ) : (
                <iframe
                  ref={frame}
                  title="Bộ in đã chốt"
                  sandbox="allow-same-origin allow-modals"
                  srcDoc={printHtml}
                  onLoad={() => setReady(true)}
                  className="min-h-0 flex-1 w-full rounded-md border border-line bg-surface"
                />
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-4 lg:grid lg:min-h-0 lg:flex-1 lg:grid-cols-[356px_minmax(0,1fr)]">
              {/* LEFT CONFIGURATION RAIL (Full natural flow on narrow screens; independent scroll + pinned CTA on lg+) */}
              <div className="flex flex-col gap-2.5 text-[13px] lg:min-h-0">
                <div className="flex flex-col gap-3 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:[scrollbar-width:none] lg:[&::-webkit-scrollbar]:hidden">
                {/* Answer Key & Rubric Status: 1-line compact strip when synced; action card only when missing/stale/unverified */}
                {status === 'current' && keyQuestions.length > 0 ? (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-line bg-surface-2 px-3 py-2 text-[12px]">
                    <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-ink">
                      <CheckCircle2 className="size-3.5 shrink-0 text-ok" />
                      <span className="truncate">
                        Đáp án đã khớp · <strong>{keyQuestions.length} câu · {totalKeyPoints}đ</strong>
                      </span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setRubricOpen(true)}
                      className="shrink-0 text-[12px] font-medium text-accent hover:underline"
                    >
                      Sửa
                    </button>
                  </div>
                ) : (
                  <div className="rounded-md border border-warn-line bg-warn-soft/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-semibold text-ink">
                        Đáp án &amp; Thang điểm
                      </span>
                      <span className="rounded-full bg-warn-soft px-2 py-0.5 text-[11px] font-semibold text-warn">
                        {status === 'stale' ? 'Cần cập nhật' : status === 'unverified' ? 'Chưa xác nhận' : 'Chưa có'}
                      </span>
                    </div>

                    {status === 'missing' ? (
                      <p role="status" className="mt-1.5 text-[12px] leading-snug text-ink-3">
                        Chưa có đáp án liên kết. Tạo tự động bằng AI hoặc nhập barem để trộn mã đề và tự cập nhật đáp án.
                      </p>
                    ) : status === 'stale' ? (
                      <p role="status" className="mt-1.5 text-[12px] leading-snug text-warn">
                        Đề thi đã thay đổi so với barem cũ. Hãy cập nhật lại đáp án trước khi trộn.
                      </p>
                    ) : null}

                    {status === 'unverified' ? (
                      <label className="mt-2 flex items-start gap-2 rounded-sm border border-warn-line bg-surface p-2 text-[11.5px] text-warn">
                        <input
                          type="checkbox"
                          checked={legacyReviewed}
                          onChange={(e) => {
                            setLegacyReviewed(e.target.checked);
                            invalidate();
                          }}
                          className="mt-0.5"
                        />
                        <span>Tôi đã đối chiếu barem cũ chưa có dấu phiên bản với đề hiện tại.</span>
                      </label>
                    ) : null}

                    <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        disabled={!!busy}
                        onClick={() => void handleGenerateAiKey()}
                        className="inline-flex h-8 items-center justify-center gap-1 rounded-md bg-accent px-2 text-[12px] font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-50"
                      >
                        {busy === 'ai-key' ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <Sparkles className="size-3.5" />
                        )}
                        <span>{busy === 'ai-key' ? 'Đang giải…' : 'Tạo bằng AI'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRubricOpen(true)}
                        className="inline-flex h-8 items-center justify-center rounded-md border border-line-strong bg-surface px-2 text-[12px] font-medium text-ink hover:bg-surface-3"
                      >
                        Nhập barem ({keyQuestions.length || detectedCount} câu)
                      </button>
                    </div>
                  </div>
                )}

                {/* CARD 2: Variant Codes, Class & Shuffle Rules */}
                <div className="space-y-2.5 rounded-md border border-line bg-surface-2 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="whitespace-nowrap text-[12.5px] font-semibold text-ink">
                      Thiết lập bộ mã đề
                    </span>
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-medium text-ink-2">Các mã đề (1–12 mã)</span>
                      <div className="flex gap-1">
                        {CODE_PRESETS.map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              setCodes(preset.value);
                              if (preset.value === '101') {
                                setShuffleQuestions(false);
                                setShuffleOptions(false);
                              } else if (!shuffleQuestions && !shuffleOptions) {
                                setShuffleQuestions(true);
                                setShuffleOptions(true);
                              }
                              invalidate();
                            }}
                            className={cn(
                              'whitespace-nowrap rounded-sm px-1.5 py-0.5 text-[11px] font-medium transition-colors',
                              codes.trim() === preset.value
                                ? 'bg-accent text-white'
                                : 'bg-surface text-ink-3 hover:bg-surface-3 hover:text-ink',
                            )}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      aria-label="Các mã đề"
                      value={codes}
                      onChange={(e) => {
                        setCodes(e.target.value);
                        invalidate();
                      }}
                      placeholder="101, 102, 103, 104"
                      className="mt-1 h-8 w-full rounded-md border border-line bg-surface px-2.5 text-[13px] font-medium text-ink outline-none focus:border-accent"
                    />
                  </div>

                  <label className="block text-[12px] font-medium text-ink-2">
                    Gắn lớp học (để in sẵn danh sách SBD &amp; ghép bảng điểm)
                    <select
                      aria-label="Gắn lớp học"
                      value={classId}
                      onChange={(e) => {
                        setClassId(e.target.value);
                        invalidate();
                      }}
                      className="mt-1 h-8 w-full rounded-md border border-line bg-surface px-2 text-[12.5px] text-ink outline-none focus:border-accent"
                    >
                      <option value="">Không gắn lớp — phát phiếu trống</option>
                      {savedClasses.map((c) => (
                        <option key={c.id} value={c.id}>
                          Lớp {c.name} ({c.studentCount} học sinh)
                        </option>
                      ))}
                    </select>
                  </label>

                  <div className="space-y-1.5 pt-0.5">
                    <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-ink">
                      <input
                        type="checkbox"
                        checked={shuffleQuestions}
                        onChange={(e) => {
                          setShuffleQuestions(e.target.checked);
                          invalidate();
                        }}
                      />
                      <span>Xáo thứ tự câu trong cùng từng phần</span>
                    </label>
                    <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-ink">
                      <input
                        type="checkbox"
                        checked={shuffleOptions}
                        onChange={(e) => {
                          setShuffleOptions(e.target.checked);
                          invalidate();
                        }}
                      />
                      <span>Xáo phương án A–D / ý a–d &amp; tự cập nhật đáp án</span>
                    </label>
                  </div>

                  {/* Clean Optional Advanced Section */}
                  <div className="border-t border-line pt-2">
                    <button
                      type="button"
                      onClick={() => setAdvancedOpen((v) => !v)}
                      className="flex w-full items-center justify-between text-left text-[12px] font-medium text-ink-3 hover:text-ink"
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <SlidersHorizontal className="size-3.5" />
                        Tuỳ chọn nâng cao (ghim câu, nhóm ngữ liệu)
                      </span>
                      {advancedOpen ? (
                        <ChevronDown className="size-3.5" />
                      ) : (
                        <ChevronRight className="size-3.5" />
                      )}
                    </button>

                    {advancedOpen ? (
                      <div className="mt-2.5 space-y-2 text-[12px]">
                        <label className="block text-ink-2">
                          Nhóm câu chung ngữ liệu (mỗi dòng 1 nhóm)
                          <textarea
                            aria-label="Nhóm câu"
                            placeholder={'1, 2, 3\n7, 8'}
                            value={groupsText}
                            onChange={(e) => {
                              setGroupsText(e.target.value);
                              invalidate();
                            }}
                            rows={2}
                            className="mt-1 w-full rounded-md border border-line bg-surface px-2 py-1.5 text-[12.5px] text-ink"
                          />
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="block text-ink-2">
                            Ghim vị trí câu
                            <input
                              value={pinned}
                              onChange={(e) => {
                                setPinned(e.target.value);
                                invalidate();
                              }}
                              placeholder="VD: 4, 10"
                              className="mt-1 h-7 w-full rounded-sm border border-line bg-surface px-2 text-[12.5px] text-ink"
                            />
                          </label>
                          <label className="block text-ink-2">
                            Giữ nguyên A–D câu
                            <input
                              value={pinnedOptions}
                              onChange={(e) => {
                                setPinnedOptions(e.target.value);
                                invalidate();
                              }}
                              placeholder="VD: 5, 9"
                              className="mt-1 h-7 w-full rounded-sm border border-line bg-surface px-2 text-[12.5px] text-ink"
                            />
                          </label>
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* Pinned Generate / Re-shuffle Action Row */}
                </div>
                <div className="shrink-0 space-y-2 border-t border-line pt-2.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={!canGenerate}
                    onClick={() => void generate()}
                    className="flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-semibold text-white transition-colors hover:bg-accent-hover disabled:opacity-40"
                  >
                    {busy === 'preview' ? <Loader2 className="size-4 animate-spin" /> : null}
                    <span>Tạo &amp; kiểm tra các mã đề</span>
                  </button>
                  <button
                    type="button"
                    title="Đổi hạt giống ngẫu nhiên để sinh lượt xáo khác"
                    aria-label="Tạo lượt xáo khác"
                    disabled={!canGenerate}
                    onClick={() => {
                      const nextSeed = crypto.randomUUID();
                      setSeed(nextSeed);
                      void generate(nextSeed);
                    }}
                    className="grid size-9 shrink-0 place-items-center rounded-md border border-line-strong bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink disabled:opacity-40"
                  >
                    <Shuffle className="size-4" />
                  </button>
                </div>

                {error ? (
                  <p
                    role="alert"
                    className="rounded-md bg-danger-soft px-3 py-2 text-[12px] leading-snug text-danger"
                  >
                    {error}
                  </p>
                ) : null}

                {releases.length > 0 ? (
                  <div className="rounded-md border border-line bg-surface p-2.5 text-[12px]">
                    <p className="font-semibold text-ink-2">
                      Bộ mã đề đã chốt trước đây ({releases.length})
                    </p>
                    <ul className="mt-1.5 max-h-24 space-y-1 overflow-y-auto">
                      {releases.map((r) => (
                        <li key={r.id} className="flex items-center justify-between gap-2">
                          <a
                            href={basePath(`/exam-releases/${r.id}`)}
                            className="truncate font-medium text-accent hover:underline"
                          >
                            {r.title}
                          </a>
                          <span className="shrink-0 text-[11px] text-ink-4">
                            {new Date(r.createdAt).toLocaleDateString('vi-VN')}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                </div>
              </div>

              {/* RIGHT LIVE PREVIEW PANE */}
              <div className="flex h-[460px] min-w-0 flex-col overflow-hidden rounded-md border border-line bg-surface-2 lg:h-auto lg:min-h-0">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-3 py-2">
                  {preview ? (
                    <>
                      <div className="flex flex-wrap items-center gap-1">
                        {preview.variants.map((v) => (
                          <button
                            key={v.code}
                            type="button"
                            onClick={() => {
                              setSelectedCode(v.code);
                              setReady(false);
                            }}
                            className={cn(
                              'h-7 rounded-sm px-2.5 text-[12px] font-semibold transition-colors',
                              selectedCode === v.code
                                ? 'bg-accent text-white'
                                : 'bg-surface-2 text-ink-2 hover:bg-surface-3 hover:text-ink',
                            )}
                          >
                            Mã {v.code}
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <div className="flex shrink-0 rounded-sm bg-surface-2 p-0.5 text-[11.5px]">
                          <button
                            type="button"
                            onClick={() => setPreviewView('paper')}
                            className={cn(
                              'whitespace-nowrap rounded-sm px-2 py-0.5 font-medium',
                              previewView === 'paper'
                                ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                                : 'text-ink-3 hover:text-ink',
                            )}
                          >
                            Đề thi
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewView('key')}
                            className={cn(
                              'whitespace-nowrap rounded-sm px-2 py-0.5 font-medium',
                              previewView === 'key'
                                ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                                : 'text-ink-3 hover:text-ink',
                            )}
                          >
                            Đáp án &amp; Barem
                          </button>
                          <button
                            type="button"
                            onClick={() => setPreviewView('mapping')}
                            className={cn(
                              'whitespace-nowrap rounded-sm px-2 py-0.5 font-medium',
                              previewView === 'mapping'
                                ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                                : 'text-ink-3 hover:text-ink',
                            )}
                          >
                            Đối chiếu
                          </button>
                        </div>

                        {variant ? (
                          <button
                            type="button"
                            onClick={() => {
                              const isKey = previewView === 'key';
                              void downloadDocx({
                                title: `${snapshot.title} — ${isKey ? 'Đáp án ' : ''}Mã đề ${variant.code}`,
                                html: isKey ? variantKeyHtml : variant.examHtml,
                                filename: safeDocxFilename(
                                  `${snapshot.title} - ${isKey ? 'Dap an ' : ''}Ma de ${variant.code}`,
                                ),
                              }).catch(() => setError('Không tạo được tệp Word (.docx).'));
                            }}
                            className="inline-flex h-7 shrink-0 items-center gap-1 whitespace-nowrap rounded-sm border border-line-strong bg-surface px-2 text-[11.5px] font-medium text-ink hover:bg-surface-2"
                          >
                            <FileDown className="size-3.5 shrink-0" />
                            <span>
                              {previewView === 'key'
                                ? `Word đáp án ${variant.code}`
                                : `Word mã ${variant.code}`}
                            </span>
                          </button>
                        ) : null}
                      </div>
                    </>
                  ) : (
                    <div className="flex w-full items-center justify-between gap-2 text-[12px]">
                      <span className="font-medium text-ink-2">
                        Xem trước đề gốc · Thiết lập cấu hình rồi bấm <strong>Tạo &amp; kiểm tra các mã đề</strong>
                      </span>
                    </div>
                  )}
                </div>

                {preview?.warnings.length ? (
                  <div className="border-b border-warn-line bg-warn-soft px-3 py-1.5 text-[11.5px] text-warn">
                    {preview.warnings.join(' · ')}
                  </div>
                ) : null}

                <div className="min-h-0 flex-1 overflow-auto">
                  {preview && previewView === 'mapping' && variant ? (
                    <div className="p-4">
                      <table className="w-full border-collapse text-left text-[12.5px]">
                        <thead>
                          <tr className="border-b border-line text-ink-3">
                            <th className="py-2 pr-3 font-semibold">Câu gốc → Mã {variant.code}</th>
                            <th className="py-2 pr-3 font-semibold">Hoán vị phương án</th>
                            <th className="py-2 font-semibold">Đáp án mới</th>
                          </tr>
                        </thead>
                        <tbody>
                          {variant.mapping.map((m, idx) => {
                            const ansItem = variant.answerKey[idx];
                            const labelText = ansItem?.sectionNo
                              ? `Phần ${ansItem.sectionNo} · Câu ${ansItem.displayNo ?? m.printedNo}`
                              : `Câu ${m.printedNo}`;
                            return (
                              <tr key={m.sourceNo} className="border-b border-line/70">
                                <td className="py-1.5 pr-3 font-medium text-ink">
                                  Câu #{m.sourceNo} → <strong>{labelText}</strong>
                                </td>
                                <td className="py-1.5 pr-3 text-ink-2">
                                  {m.optionOrder?.join(' · ') ?? 'Giữ nguyên'}
                                </td>
                                <td
                                  className="py-1.5 font-semibold text-accent"
                                  dangerouslySetInnerHTML={{
                                    __html: ansItem?.answer
                                      ? renderMathInHtml(escapeHtml(ansItem.answer))
                                      : '—',
                                  }}
                                />
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <iframe
                      ref={frame}
                      title={preview ? 'Xem trước mã đề' : 'Xem trước đề gốc'}
                      sandbox="allow-same-origin allow-modals"
                      srcDoc={previewHtml}
                      onLoad={() => setReady(true)}
                      className="h-full w-full bg-surface"
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Clean Action Footer */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2 px-5 py-3">
          {!published ? (
            <button
              type="button"
              disabled={busy === 'docx'}
              onClick={() => {
                setBusy('docx');
                void fetch(basePath('/api/question-bank/auto-sync'), {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    docId: snapshot.sourceExamId,
                    title: snapshot.title,
                    rawHtml: cleanStudentContent,
                    answerKeyQuestions: keyQuestions,
                  }),
                }).catch(() => {});
                void downloadDocx({ title: snapshot.title, html: cleanStudentContent })
                  .catch(() => setError('Không tạo được tệp Word (.docx).'))
                  .finally(() => setBusy(''));
              }}
              className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md border border-line-strong bg-surface px-3 text-[12.5px] font-medium text-ink hover:bg-surface-3 disabled:opacity-50"
            >
              {busy === 'docx' ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <FileDown className="size-3.5" />
              )}
              <span>Tải Word đề gốc (.docx)</span>
            </button>
          ) : (
            <span className="text-[12px] text-ink-3">
              Chọn loại tài liệu ở trên rồi bấm Tải PDF hoặc Tải Word.
            </span>
          )}

          {published ? (
            <div className="flex items-center gap-2">
              {artifact !== 'sheet' ? (
                <button
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    const bodyHtml = frame.current?.contentDocument?.body?.innerHTML ?? '';
                    if (!bodyHtml.trim()) {
                      setError('Chưa tải xong nội dung để xuất Word.');
                      return;
                    }
                    void downloadDocx({
                      title: `${published.title}${artifact === 'key' ? ' — Đáp án' : ''}`,
                      html: bodyHtml,
                    }).catch(() => setError('Không tạo được tệp Word (.docx).'));
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3.5 text-[13px] font-medium text-ink hover:bg-surface-3 disabled:opacity-40"
                >
                  <FileDown className="size-4" />
                  <span>Tải Word (.docx)</span>
                </button>
              ) : null}
              <button
                type="button"
                disabled={!ready || !printHtml || pdfBusy}
                onClick={() => {
                  if (!printHtml) return;
                  const suffix =
                    artifact === 'key' ? ' — Đáp án' : artifact === 'sheet' ? ' — Phiếu OMR' : '';
                  setPdfBusy(true);
                  setError('');
                  void downloadPdf({ title: `${published.title}${suffix}`, html: printHtml })
                    .catch((err) =>
                      setError(err instanceof Error ? err.message : 'Không tạo được tệp PDF.'),
                    )
                    .finally(() => setPdfBusy(false));
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-[13px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40"
              >
                {pdfBusy ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
                <span>{pdfBusy ? 'Đang tạo PDF...' : 'Tải PDF'}</span>
              </button>
            </div>
          ) : (
            <div className="ml-auto flex flex-wrap items-center justify-end gap-3">
              {preview ? (
                <label className="flex cursor-pointer items-center gap-2 text-[12.5px] text-ink-2">
                  <input
                    type="checkbox"
                    checked={reviewed}
                    onChange={(e) => setReviewed(e.target.checked)}
                  />
                  <span>Tôi đã rà soát tất cả mã đề và đáp án</span>
                </label>
              ) : null}

              <button
                type="button"
                disabled={!preview || !reviewed || !!busy}
                onClick={() => void publish()}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-accent px-4 text-[13px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40"
              >
                {busy === 'publish' ? <Loader2 className="size-4 animate-spin" /> : null}
                <span>Chốt bộ in &amp; tạo đợt chấm</span>
              </button>
            </div>
          )}
        </footer>
      </section>

      <RubricEditorDialog
        open={rubricOpen}
        initialQuestions={keyQuestions}
        examTitle={snapshot.title}
        examHtml={snapshot.content}
        onClose={() => setRubricOpen(false)}
        onSave={(qs) => {
          setEditedQuestions(qs);
          onSaveAnswerKey?.(qs);
          invalidate();
        }}
      />
    </div>
  );
}
