'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, FileDown, FolderArchive, GraduationCap, Layers, Loader2, Printer, Sparkles, X } from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { printFontStackForChoice } from '@/lib/doc-settings';
import { exportKeyStatus, exportPrintHtml, type ExportSnapshot } from '@/lib/editor-export';
import { splitEmbeddedAnswerKey } from '@/lib/exam-answer-split';
import { downloadDocx, exportDocxBuffer, safeDocxFilename } from '@/lib/docx-export';
import { downloadTextFile, exportExamToLatex, exportExamToMarkdown } from '@/lib/exam-text-export';
import { downloadPdf } from '@/lib/pdf-download';
import { Dropdown } from '@/components/ui/dropdown';
import type { AnswerKeyQuestion } from '@/lib/grading/rubric';
import { detectSheetCountsFromHtml, RubricEditorDialog } from './rubric-editor-dialog';
import { cn } from '@/lib/utils';

export type { ExportSnapshot } from '@/lib/editor-export';

type Artifact = 'exam' | 'key' | 'combined' | 'sheet';

export function ExportDialog({
  snapshot,
  onClose,
  onSwitchToShuffle,
  onSaveAnswerKey,
}: {
  snapshot: ExportSnapshot;
  onClose: () => void;
  onSwitchToShuffle?: () => void;
  onSaveAnswerKey?: (questions: AnswerKeyQuestion[]) => void;
}) {
  const [artifact, setArtifact] = useState<Artifact>('exam');
  const [reviewedKey, setReviewedKey] = useState(true);
  const [allowStaleKey, setAllowStaleKey] = useState(false);
  const [includeExplanations, setIncludeExplanations] = useState(false);
  const [warning, setWarning] = useState('');
  const detected = useMemo(
    () => detectSheetCountsFromHtml(snapshot.content, snapshot.answerKey?.answerKeyQuestions),
    [snapshot.content, snapshot.answerKey?.answerKeyQuestions],
  );
  const [counts, setCounts] = useState(detected);
  const [sheet, setSheet] = useState('');
  const [pending, setPending] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [docxBusy, setDocxBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [rubricOpen, setRubricOpen] = useState(false);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const modal = useRef<HTMLElement>(null);
  const lastSheetKeyRef = useRef<string>('');
  const lastLoadedHtmlRef = useRef<string>('');

  useEffect(() => {
    setCounts(detected);
    setSheet('');
  }, [detected]);

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modal.current?.querySelector<HTMLButtonElement>('button')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [onClose]);

  const status = exportKeyStatus(snapshot);
  const keyAllowed =
    Boolean(snapshot.answerKey?.content?.trim()) &&
    (status === 'current' ||
      (status === 'unverified' && reviewedKey) ||
      (status === 'stale' && allowStaleKey));

  const generateSheet = useCallback(
    async (nextCounts = counts) => {
      const attemptKey = `${nextCounts.mc}:${nextCounts.tf}:${nextCounts.short}`;
      lastSheetKeyRef.current = attemptKey;
      if (nextCounts.mc + nextCounts.tf + nextCounts.short < 1) {
        setSheet('');
        setError('Phiếu tô OMR chỉ dành cho phần trắc nghiệm (A–D, Đúng/Sai, Trả lời ngắn).');
        return;
      }
      setPending(true);
      setError('');
      try {
        const response = await fetch(basePath('/api/editor/export-sheet'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: snapshot.title,
            counts: { mc: nextCounts.mc, tf: nextCounts.tf, short: nextCounts.short },
          }),
        });
        const data = (await response.json()) as { html?: string; error?: string };
        if (!response.ok || typeof data.html !== 'string') {
          throw new Error(data.error || 'Không tạo được phiếu tô trắc nghiệm.');
        }
        setSheet((prev) => {
          if (prev !== data.html) setReady(false);
          return data.html!;
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Không tạo được phiếu tô trắc nghiệm.');
      } finally {
        setPending(false);
      }
    },
    [counts, snapshot.title],
  );

  useEffect(() => {
    const attemptKey = `${counts.mc}:${counts.tf}:${counts.short}`;
    if (artifact === 'sheet' && !sheet && !pending && !error && lastSheetKeyRef.current !== attemptKey) {
      void generateSheet(counts);
    }
  }, [artifact, counts, error, generateSheet, pending, sheet]);

  const handleGenerateKeyByAi = async () => {
    if (aiBusy) return;
    setAiBusy(true);
    setError('');
    try {
      const res = await fetch(basePath('/api/exam-answer-key'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          exam: { title: snapshot.title, content: snapshot.content },
          includeExplanations,
        }),
      });
      const data = (await res.json()) as {
        codes?: Array<{ questions?: AnswerKeyQuestion[] }>;
        error?: string;
        message?: string;
      };
      const qs = data.codes?.[0]?.questions ?? [];
      if (!res.ok || !qs.length) {
        throw new Error(data.error || data.message || 'AI chưa tạo được đáp án.');
      }
      onSaveAnswerKey?.(qs);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không tạo được đáp án tự động.');
    } finally {
      setAiBusy(false);
    }
  };

  const cleanStudentContent = useMemo(
    () => splitEmbeddedAnswerKey(snapshot.content).cleanExamHtml,
    [snapshot.content],
  );

  const combinedContent = useMemo(() => {
    if (!keyAllowed || !snapshot.answerKey?.content?.trim()) return '';
    return `${cleanStudentContent}<div class="page-break" data-page-break="true"></div>${snapshot.answerKey.content}`;
  }, [keyAllowed, snapshot.answerKey?.content, cleanStudentContent]);

  const html = useMemo(() => {
    if (artifact === 'sheet') return sheet;
    const printOpts = snapshot.docSettings ? { settings: snapshot.docSettings } : {};
    if (artifact === 'key') {
      return keyAllowed
        ? exportPrintHtml(`${snapshot.title} — Đáp án & barem`, snapshot.answerKey?.content ?? '', printOpts)
        : '';
    }
    if (artifact === 'combined') {
      return combinedContent
        ? exportPrintHtml(`${snapshot.title} — Đề & Đáp án`, combinedContent, printOpts)
        : '';
    }
    return exportPrintHtml(snapshot.title, cleanStudentContent, printOpts);
  }, [artifact, sheet, keyAllowed, combinedContent, snapshot.title, snapshot.answerKey?.content, snapshot.docSettings, cleanStudentContent]);

  const switchArtifact = (next: Artifact) => {
    if (next === artifact) return;
    setArtifact(next);
    setReady(false);
    setError('');
  };

  const triggerSilentBankSync = useCallback(() => {
    if (!snapshot.sourceExamId || !cleanStudentContent.trim()) return;
    void fetch(basePath('/api/question-bank/auto-sync'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        docId: snapshot.sourceExamId,
        title: snapshot.title,
        rawHtml: cleanStudentContent,
        answerKeyQuestions: snapshot.answerKey?.answerKeyQuestions,
      }),
    }).catch(() => {});
  }, [snapshot.sourceExamId, snapshot.title, snapshot.answerKey?.answerKeyQuestions, cleanStudentContent]);

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/40 p-2 backdrop-blur-[1px] sm:p-5"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section
        ref={modal}
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-title"
        className="flex h-[90dvh] w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-[var(--shadow-lg)]"
      >
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-surface px-5 py-3.5">
          <div>
            <h2 id="export-title" className="text-[16px] font-semibold text-ink">
              Xem trước bản in
            </h2>
            <p className="mt-0.5 text-[12px] text-ink-3">
              Chọn bản in và tải xuống dưới dạng PDF hoặc Word.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {onSwitchToShuffle ? (
              <div className="flex rounded-md bg-surface-2 p-0.5 text-[12.5px]">
                <button
                  type="button"
                  onClick={onSwitchToShuffle}
                  className="inline-flex h-8 items-center gap-1.5 rounded-sm px-3 font-medium text-ink-3 transition-colors hover:text-ink"
                >
                  <Layers className="size-3.5" />
                  <span>Tạo bộ mã đề</span>
                </button>
                <button
                  type="button"
                  aria-pressed="true"
                  className="inline-flex h-8 items-center gap-1.5 rounded-sm bg-surface px-3 font-semibold text-ink shadow-[var(--shadow-xs)]"
                >
                  <Printer className="size-3.5 text-accent" />
                  <span>Xuất PDF, Word, OMR</span>
                </button>
              </div>
            ) : null}

            <button
              type="button"
              aria-label="Đóng xuất PDF"
              onClick={onClose}
              className="grid size-8 place-items-center rounded-md text-ink-3 hover:bg-surface-3 hover:text-ink"
            >
              <X className="size-4" />
            </button>
          </div>
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-hidden px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
            <div className="flex flex-wrap gap-1.5" aria-label="Chọn bản in">
              {(
                [
                  ['exam', '1. Đề thi (Phát học sinh)'],
                  ['key', '2. Đáp án & Barem (Giáo viên)'],
                  ['combined', '3. Đề + Đáp án (gộp)'],
                  ['sheet', '4. Phiếu tô OMR'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={artifact === id}
                  onClick={() => switchArtifact(id)}
                  className={cn(
                    'h-8 rounded-md border px-3 text-[12.5px] font-medium transition-colors',
                    artifact === id
                      ? 'border-accent bg-accent-soft font-semibold text-accent'
                      : 'border-line bg-surface text-ink-2 hover:bg-surface-2 hover:text-ink',
                  )}
                >
                  {label}
                </button>
              ))}
            </div>

            {artifact === 'sheet' ? (
              <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-2">
                <label className="flex items-center gap-1">
                  <span>A–D:</span>
                  <input
                    aria-label="Số câu A–D"
                    type="number"
                    min={0}
                    max={60}
                    value={counts.mc}
                    onChange={(e) =>
                      setCounts((p) => ({ ...p, mc: Math.max(0, Math.min(60, Number(e.target.value) || 0)) }))
                    }
                    className="h-7 w-14 rounded-sm border border-line bg-surface px-1.5 text-center font-medium text-ink"
                  />
                </label>
                <label className="flex items-center gap-1">
                  <span>Đúng/Sai:</span>
                  <input
                    aria-label="Số câu Đúng/Sai"
                    type="number"
                    min={0}
                    max={16}
                    value={counts.tf}
                    onChange={(e) =>
                      setCounts((p) => ({ ...p, tf: Math.max(0, Math.min(16, Number(e.target.value) || 0)) }))
                    }
                    className="h-7 w-14 rounded-sm border border-line bg-surface px-1.5 text-center font-medium text-ink"
                  />
                </label>
                <label className="flex items-center gap-1">
                  <span>Trả lời ngắn:</span>
                  <input
                    aria-label="Số câu Trả lời ngắn"
                    type="number"
                    min={0}
                    max={20}
                    value={counts.short}
                    onChange={(e) =>
                      setCounts((p) => ({
                        ...p,
                        short: Math.max(0, Math.min(20, Number(e.target.value) || 0)),
                      }))
                    }
                    className="h-7 w-14 rounded-sm border border-line bg-surface px-1.5 text-center font-medium text-ink"
                  />
                </label>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => void generateSheet(counts)}
                  className="inline-flex h-7 items-center gap-1 rounded-md border border-line-strong bg-surface-2 px-2.5 text-[12px] font-medium text-ink hover:bg-surface-3 disabled:opacity-50"
                >
                  {pending ? <Loader2 className="size-3.5 animate-spin" /> : null}
                  Cập nhật phiếu
                </button>
              </div>
            ) : null}
          </div>

          {(artifact === 'key' || artifact === 'combined') && status === 'unverified' ? (
            <label className="mb-3 flex items-center gap-2 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-[12.5px] text-warn">
              <input
                type="checkbox"
                checked={reviewedKey}
                onChange={(e) => setReviewedKey(e.target.checked)}
              />
              <span>Đáp án cũ chưa gắn mã phiên bản — tích để cho phép in và tải về.</span>
            </label>
          ) : null}

          {(artifact === 'key' || artifact === 'combined') && status === 'stale' && snapshot.answerKey?.content?.trim() ? (
            <label className="mb-3 flex items-center gap-2 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-[12.5px] text-warn">
              <input
                type="checkbox"
                checked={allowStaleKey}
                onChange={(e) => setAllowStaleKey(e.target.checked)}
              />
              <span>Dùng tạm bản đáp án cũ (đề đã chỉnh sửa — nhớ đối chiếu lại trước khi chấm).</span>
            </label>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="mb-3 rounded-md bg-danger-soft px-3 py-2 text-[12.5px] text-danger"
            >
              {error}
            </p>
          ) : null}

          {warning ? (
            <p className="mb-3 rounded-md border border-warn-line bg-warn-soft px-3 py-2 text-[12px] text-warn">
              {warning}
            </p>
          ) : null}

          <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-line bg-surface-2">
            {(artifact === 'key' || artifact === 'combined') && !keyAllowed ? (
              <div className="grid h-full place-items-center p-6 text-center">
                <div className="max-w-md space-y-3">
                  <p className="text-[14.5px] font-semibold text-ink">
                    {status === 'stale'
                      ? 'Đề thi vừa thay đổi so với bản đáp án cũ'
                      : 'Đề thi này chưa có bảng đáp án & hướng dẫn chấm'}
                  </p>
                  <p className="text-[12.5px] leading-relaxed text-ink-3">
                    Bấm nút bên dưới để AI tự động giải toàn bộ các câu trắc nghiệm, Đúng/Sai và lập thang điểm tự luận trong vài giây.
                  </p>
                  {onSaveAnswerKey ? (
                    <label className="inline-flex cursor-pointer items-center justify-center gap-2 text-[12px] text-ink-2">
                      <input
                        type="checkbox"
                        checked={includeExplanations}
                        onChange={(e) => setIncludeExplanations(e.target.checked)}
                        className="size-3.5 accent-accent"
                      />
                      <span>Kèm lời giải chi tiết cho câu trắc nghiệm &amp; Đúng/Sai</span>
                    </label>
                  ) : null}
                  <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                    {onSaveAnswerKey ? (
                      <>
                        <button
                          type="button"
                          disabled={aiBusy}
                          onClick={() => void handleGenerateKeyByAi()}
                          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-[13px] font-semibold text-white hover:bg-accent-hover disabled:opacity-50"
                        >
                          {aiBusy ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Sparkles className="size-4" />
                          )}
                          <span>{aiBusy ? 'Đang giải đề & tạo barem…' : 'Tạo đáp án tự động bằng AI'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setRubricOpen(true)}
                          className="inline-flex h-9 items-center rounded-md border border-line-strong bg-surface px-3.5 text-[13px] font-medium text-ink hover:bg-surface-3"
                        >
                          Nhập barem thủ công
                        </button>
                      </>
                    ) : null}
                  </div>
                </div>
              </div>
            ) : pending ? (
              <div className="grid h-full place-items-center text-[13px] text-ink-3">
                <span className="inline-flex items-center gap-2">
                  <Loader2 className="size-4 animate-spin text-accent" /> Đang dựng phiếu trả lời A4…
                </span>
              </div>
            ) : html ? (
              <iframe
                key={artifact}
                ref={frame}
                title="Xem trước bản in"
                sandbox="allow-same-origin"
                srcDoc={html}
                onLoad={() => {
                  lastLoadedHtmlRef.current = html;
                  setReady(true);
                }}
                className="h-full w-full bg-surface"
              />
            ) : null}
          </div>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-surface-2 px-5 py-3">
          <div>
            {snapshot.sourceExamId ? (
              <Link
                href={`/grading/new?examId=${encodeURIComponent(snapshot.sourceExamId)}`}
                onClick={() => {
                  triggerSilentBankSync();
                  onClose();
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-accent/35 bg-accent-soft/60 px-3.5 text-[13px] font-medium text-accent transition-colors hover:bg-accent hover:text-white"
              >
                <GraduationCap className="size-4" aria-hidden />
                <span>Chấm bài cho đề này →</span>
              </Link>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-md border border-line bg-surface px-3.5 text-[13px] font-medium text-ink-2 hover:bg-surface-3 hover:text-ink"
            >
              Đóng
            </button>
            {artifact !== 'sheet' ? (
              <div className="inline-flex items-center">
                <button
                  type="button"
                  disabled={docxBusy || ((artifact === 'key' || artifact === 'combined') && !keyAllowed)}
                  onClick={() => {
                    const targetHtml =
                      artifact === 'key'
                        ? (snapshot.answerKey?.content ?? '')
                        : artifact === 'combined'
                          ? combinedContent
                          : cleanStudentContent;
                    const targetTitle =
                      artifact === 'key'
                        ? `${snapshot.title} — Đáp án`
                        : artifact === 'combined'
                          ? `${snapshot.title} — Đề & Đáp án`
                          : snapshot.title;
                    if (!targetHtml.trim()) return;
                    triggerSilentBankSync();
                    setDocxBusy(true);
                    setError('');
                    setWarning('');
                    const notes: string[] = [];
                    void downloadDocx({
                      title: targetTitle,
                      html: targetHtml,
                      settings: snapshot.docSettings,
                      showPageNumbers: snapshot.docSettings?.showPageNumbers ?? true,
                      onWarning: (msg) => notes.push(msg),
                    })
                      .then(() => {
                        if (notes.length) setWarning(notes.slice(0, 3).join(' • '));
                      })
                      .catch(() => setError('Không tạo được tệp Word (.docx). Vui lòng thử lại.'))
                      .finally(() => setDocxBusy(false));
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-l-md border border-line-strong bg-surface px-3.5 text-[13px] font-medium text-ink hover:bg-surface-3 disabled:opacity-40"
                >
                  {docxBusy ? (
                    <Loader2 className="size-4 animate-spin" />
                  ) : (
                    <FileDown className="size-4" />
                  )}
                  <span>Tải Word (.docx)</span>
                </button>
                <Dropdown
                  align="end"
                  placement="above"
                  className="w-64 p-1"
                  trigger={({ toggle }) => (
                    <button
                      type="button"
                      aria-label="Chọn định dạng xuất khác"
                      disabled={docxBusy || ((artifact === 'key' || artifact === 'combined') && !keyAllowed)}
                      onClick={toggle}
                      className="inline-flex h-9 items-center justify-center rounded-r-md border border-l-0 border-line-strong bg-surface px-2 text-ink-2 hover:bg-surface-3 hover:text-ink disabled:opacity-40"
                    >
                      <ChevronDown className="size-4" />
                    </button>
                  )}
                >
                  {(close) => {
                    const targetHtml =
                      artifact === 'key'
                        ? (snapshot.answerKey?.content ?? '')
                        : artifact === 'combined'
                          ? combinedContent
                          : cleanStudentContent;
                    const targetTitle =
                      artifact === 'key'
                        ? `${snapshot.title} — Đáp án`
                        : artifact === 'combined'
                          ? `${snapshot.title} — Đề & Đáp án`
                          : snapshot.title;
                    const baseName = safeDocxFilename(targetTitle).replace(/\.docx$/i, '');
                    return (
                      <div className="space-y-0.5 text-[12.5px]">
                        <button
                          type="button"
                          onClick={() => {
                            close();
                            if (!targetHtml.trim()) return;
                            triggerSilentBankSync();
                            setDocxBusy(true);
                            setError('');
                            setWarning('Mẹo MathType: mở file Word vừa tải, bôi đen (Ctrl+A) rồi nhấn Alt+\\ (Toggle TeX) để chuyển toàn bộ sang MathType.');
                            void downloadDocx({
                              title: targetTitle,
                              html: targetHtml,
                              filename: `${baseName}-mathtype-tex.docx`,
                              settings: snapshot.docSettings,
                              showPageNumbers: snapshot.docSettings?.showPageNumbers ?? true,
                              mathMode: 'latex',
                            })
                              .catch(() => setError('Không tạo được tệp Word (.docx).'))
                              .finally(() => setDocxBusy(false));
                          }}
                          className="flex w-full flex-col rounded-sm px-2.5 py-1.5 text-left text-ink hover:bg-surface-2"
                        >
                          <span className="font-medium">Word cho MathType (giữ $LaTeX$)</span>
                          <span className="text-[11px] text-ink-3">Dùng Toggle TeX (Alt+\) trong Word</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            close();
                            if (!targetHtml.trim()) return;
                            downloadTextFile(exportExamToLatex(targetTitle, targetHtml), `${baseName}.tex`, 'application/x-tex;charset=utf-8');
                          }}
                          className="flex w-full flex-col rounded-sm px-2.5 py-1.5 text-left text-ink hover:bg-surface-2"
                        >
                          <span className="font-medium">LaTeX (.tex)</span>
                          <span className="text-[11px] text-ink-3">Tương thích Overleaf / MiKTeX</span>
                        </button>
                        {keyAllowed && snapshot.answerKey?.content?.trim() ? (
                          <button
                            type="button"
                            onClick={() => {
                              close();
                              triggerSilentBankSync();
                              setDocxBusy(true);
                              setError('');
                              void (async () => {
                                const { zipSync } = await import('fflate');
                                const examBuf = await exportDocxBuffer({
                                  title: snapshot.title,
                                  html: cleanStudentContent,
                                  settings: snapshot.docSettings,
                                  showPageNumbers: snapshot.docSettings?.showPageNumbers ?? true,
                                });
                                const keyBuf = await exportDocxBuffer({
                                  title: `${snapshot.title} — Đáp án`,
                                  html: snapshot.answerKey!.content,
                                  settings: snapshot.docSettings,
                                  showPageNumbers: snapshot.docSettings?.showPageNumbers ?? true,
                                });
                                const examSlug = safeDocxFilename(snapshot.title).replace(/\.docx$/i, '');
                                const zipped = zipSync(
                                  { [`${examSlug}.docx`]: examBuf, [`${examSlug}-dap-an.docx`]: keyBuf },
                                  { level: 6 },
                                );
                                const copy = new Uint8Array(zipped.byteLength);
                                copy.set(zipped);
                                const url = URL.createObjectURL(new Blob([copy.buffer], { type: 'application/zip' }));
                                const a = document.createElement('a');
                                a.href = url;
                                a.download = `${examSlug}-tron-bo.zip`;
                                document.body.appendChild(a);
                                a.click();
                                a.remove();
                                window.setTimeout(() => URL.revokeObjectURL(url), 1500);
                              })()
                                .catch(() => setError('Không đóng gói được tệp ZIP trọn bộ.'))
                                .finally(() => setDocxBusy(false));
                            }}
                            className="flex w-full items-center gap-2 rounded-sm px-2.5 py-1.5 text-left text-accent hover:bg-surface-2"
                          >
                            <FolderArchive className="size-3.5 shrink-0" />
                            <span className="font-medium">ZIP trọn bộ (Đề + Đáp án .docx)</span>
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            close();
                            if (!targetHtml.trim()) return;
                            downloadTextFile(exportExamToMarkdown(targetTitle, targetHtml), `${baseName}.md`, 'text/markdown;charset=utf-8');
                          }}
                          className="flex w-full flex-col rounded-sm px-2.5 py-1.5 text-left text-ink hover:bg-surface-2"
                        >
                          <span className="font-medium">Markdown (.md)</span>
                          <span className="text-[11px] text-ink-3">Gọn nhẹ, giữ nguyên $LaTeX$</span>
                        </button>
                      </div>
                    );
                  }}
                </Dropdown>
              </div>
            ) : null}
            <button
              type="button"
              disabled={!html || !ready || pending || pdfBusy}
              onClick={() => {
                if (!html) return;
                if (artifact !== 'sheet') triggerSilentBankSync();
                const suffix =
                  artifact === 'key'
                    ? ' — Đáp án'
                    : artifact === 'combined'
                      ? ' — Đề & Đáp án'
                      : artifact === 'sheet'
                        ? ' — Phiếu OMR'
                        : '';
                setPdfBusy(true);
                setError('');
                void downloadPdf({
                  title: `${snapshot.title}${suffix}`,
                  html,
                  showPageNumbers:
                    artifact === 'sheet' ? false : (snapshot.docSettings?.showPageNumbers ?? true),
                  footerPrefix: artifact === 'sheet' ? '' : (snapshot.docSettings?.footerPrefix ?? ''),
                  fontFamily: snapshot.docSettings
                    ? printFontStackForChoice(snapshot.docSettings.font)
                    : undefined,
                })
                  .catch((err) =>
                    setError(err instanceof Error ? err.message : 'Không tạo được tệp PDF. Vui lòng thử lại.'),
                  )
                  .finally(() => setPdfBusy(false));
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-[13px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40"
            >
              {pdfBusy ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />}
              <span>{pdfBusy ? 'Đang tạo PDF...' : 'Tải PDF'}</span>
            </button>
          </div>
        </footer>
      </section>

      {onSaveAnswerKey ? (
        <RubricEditorDialog
          open={rubricOpen}
          initialQuestions={snapshot.answerKey?.answerKeyQuestions ?? []}
          examTitle={snapshot.title}
          examHtml={snapshot.content}
          onClose={() => setRubricOpen(false)}
          onSave={onSaveAnswerKey}
        />
      ) : null}
    </div>
  );
}
