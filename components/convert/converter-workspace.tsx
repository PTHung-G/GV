'use client';

/**
 * Multi-page PDF / Image / Word -> Editable Exam converter (`/chuyen-doi`).
 * Renders PDF pages on the client via `pdfjs-dist` (local worker in `/pdf.worker.min.mjs`),
 * runs OCR page-by-page against `/api/exam-image` with live progress to avoid truncation,
 * supports interactive figure cropping from source pages, and opens the result directly
 * in the editor or downloads as Word / LaTeX / Markdown.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Crop,
  FileDown,
  FileText,
  FileUp,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { useDocs } from '@/lib/docs-store';
import { downloadDocx, safeDocxFilename } from '@/lib/docx-export';
import { importDocxFile } from '@/lib/docx-import';
import { exportPrintHtml } from '@/lib/editor-export';
import { downloadTextFile, exportExamToLatex, exportExamToMarkdown } from '@/lib/exam-text-export';
import { renderMathInHtml } from '@/lib/math';
import { downloadPdf } from '@/lib/pdf-download';
import { cn } from '@/lib/utils';

type PageStatus = 'idle' | 'processing' | 'done' | 'error';

type SourcePage = {
  id: string;
  label: string;
  mimeType: string;
  base64: string;
  dataUrl: string;
  selected: boolean;
  status: PageStatus;
  html: string;
  warnings: string[];
  error?: string;
};

type CropRect = { x: number; y: number; w: number; h: number };

const SUBJECTS = [
  '',
  'Toán',
  'Vật lí',
  'Hóa học',
  'Sinh học',
  'Ngữ văn',
  'Tiếng Anh',
  'Khoa học tự nhiên',
  'Lịch sử',
  'Địa lí',
  'GDCD / GDKTPL',
  'Tin học',
  'Tiếng Việt',
];

const MAX_PDF_PAGES = 30;
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

function readFileAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Không đọc được tệp.'));
    reader.readAsDataURL(file);
  });
}

function splitDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const m = /^data:([^;]+);base64,(.+)$/.exec(dataUrl);
  return {
    mimeType: m ? m[1].toLowerCase() : 'image/png',
    base64: m ? m[2] : dataUrl,
  };
}

export function ConverterWorkspace() {
  const router = useRouter();
  const { create } = useDocs();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [pages, setPages] = useState<SourcePage[]>([]);
  const [examTitle, setExamTitle] = useState('Đề chuyển đổi');
  const [subject, setSubject] = useState('');
  const [qualityScale, setQualityScale] = useState<1.6 | 2.2>(1.6);
  const [renderingPdf, setRenderingPdf] = useState(false);
  const [converting, setConverting] = useState(false);
  const [docxBusy, setDocxBusy] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [directDocxHtml, setDirectDocxHtml] = useState<string | null>(null);
  const [globalWarnings, setGlobalWarnings] = useState<string[]>([]);
  const [globalError, setGlobalError] = useState('');
  const [croppedFigures, setCroppedFigures] = useState<Array<{ id: string; pageLabel: string; dataUrl: string }>>([]);
  const ocrAbortRef = useRef<AbortController | null>(null);

  useEffect(() => () => ocrAbortRef.current?.abort(), []);

  // Crop modal state
  const [cropPage, setCropPage] = useState<SourcePage | null>(null);
  const [cropRect, setCropRect] = useState<CropRect | null>(null);
  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const cropImgRef = useRef<HTMLImageElement>(null);

  const addPdfFile = useCallback(
    async (file: File) => {
      setRenderingPdf(true);
      setGlobalError('');
      try {
        const pdfjs = await import('pdfjs-dist');
        pdfjs.GlobalWorkerOptions.workerSrc = basePath('/pdf.worker.min.mjs');
        const ab = await file.arrayBuffer();
        const pdf = await pdfjs.getDocument({ data: new Uint8Array(ab) }).promise;
        const total = Math.min(pdf.numPages, MAX_PDF_PAGES);
        if (pdf.numPages > MAX_PDF_PAGES) {
          setGlobalWarnings((prev) => [
            ...prev,
            `File PDF có ${pdf.numPages} trang — chỉ nạp tối đa ${MAX_PDF_PAGES} trang đầu mỗi lượt.`,
          ]);
        }
        const scale = qualityScale === 2.2 ? 2.2 : 1.6;
        const added: SourcePage[] = [];
        for (let p = 1; p <= total; p += 1) {
          const page = await pdf.getPage(p);
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;
          ctx.fillStyle = 'white';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          await page.render({ canvasContext: ctx, viewport, canvas }).promise;
          const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
          const { mimeType, base64 } = splitDataUrl(dataUrl);
          added.push({
            id: crypto.randomUUID(),
            label: `Trang ${p}`,
            mimeType,
            base64,
            dataUrl,
            selected: true,
            status: 'idle',
            html: '',
            warnings: [],
          });
        }
        setDirectDocxHtml(null);
        setPages((prev) => [...prev, ...added]);
        setExamTitle((prev) =>
          prev === 'Đề chuyển đổi' ? file.name.replace(/\.pdf$/i, '').trim() || prev : prev,
        );
      } catch (err) {
        setGlobalError(
          err instanceof Error
            ? `Không đọc được tệp PDF: ${err.message}`
            : 'Không đọc được tệp PDF. Hãy kiểm tra tệp có bị đặt mật khẩu không.',
        );
      } finally {
        setRenderingPdf(false);
      }
    },
    [qualityScale],
  );

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList);
      if (!files.length) return;
      setGlobalError('');

      for (const file of files) {
        if (file.size > MAX_UPLOAD_BYTES) {
          setGlobalError(`Tệp "${file.name}" vượt quá giới hạn 25 MB.`);
          continue;
        }
        const lower = file.name.toLowerCase();
        if (lower.endsWith('.docx')) {
          try {
            const res = await importDocxFile(file);
            setPages([]);
            setDirectDocxHtml(res.html);
            setExamTitle(res.title);
            setGlobalWarnings(res.warnings);
          } catch (err) {
            setGlobalError(err instanceof Error ? err.message : 'Không nhập được tệp Word.');
          }
          continue;
        }
        if (lower.endsWith('.pdf') || file.type === 'application/pdf') {
          await addPdfFile(file);
          continue;
        }
        if (file.type.startsWith('image/')) {
          const dataUrl = await readFileAsDataUrl(file);
          const { mimeType, base64 } = splitDataUrl(dataUrl);
          setDirectDocxHtml(null);
          setPages((prev) => [
            ...prev,
            {
              id: crypto.randomUUID(),
              label: file.name || `Ảnh ${prev.length + 1}`,
              mimeType,
              base64,
              dataUrl,
              selected: true,
              status: 'idle',
              html: '',
              warnings: [],
            },
          ]);
          setExamTitle((prev) =>
            prev === 'Đề chuyển đổi'
              ? file.name.replace(/\.(png|jpe?g|webp|gif)$/i, '').trim() || prev
              : prev,
          );
          continue;
        }
        setGlobalError(`Định dạng "${file.name}" chưa được hỗ trợ. Hãy chọn PDF, ảnh (PNG/JPG/WebP) hoặc Word (.docx).`);
      }
    },
    [addPdfFile],
  );

  // Support Ctrl+V image paste anywhere on the converter page.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items ?? []);
      const imgs = items
        .filter((it) => it.type.startsWith('image/'))
        .map((it) => it.getAsFile())
        .filter((f): f is File => Boolean(f));
      if (imgs.length) {
        e.preventDefault();
        void handleFiles(imgs);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [handleFiles]);

  const movePage = (index: number, delta: -1 | 1) => {
    setPages((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      [copy[index], copy[target]] = [copy[target], copy[index]];
      return copy;
    });
  };

  const ocrSinglePage = async (page: SourcePage, index: number, total: number, signal?: AbortSignal) => {
    setPages((prev) =>
      prev.map((p) => (p.id === page.id ? { ...p, status: 'processing', error: undefined } : p)),
    );
    try {
      const res = await fetch(basePath('/api/exam-image'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        signal,
        body: JSON.stringify({
          images: [{ data: page.base64, mimeType: page.mimeType }],
          subject: subject || undefined,
          pageIndex: index + 1,
          totalPages: total,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        exam?: { content?: string };
        warnings?: string[];
        error?: string;
        message?: string;
      };
      if (!res.ok || !data.exam?.content) {
        throw new Error(data.message || data.error || `HTTP ${res.status}`);
      }
      setPages((prev) =>
        prev.map((p) =>
          p.id === page.id
            ? { ...p, status: 'done', html: data.exam!.content!, warnings: data.warnings ?? [] }
            : p,
        ),
      );
    } catch (err) {
      if ((err instanceof DOMException || err instanceof Error) && err.name === 'AbortError') {
        setPages((prev) =>
          prev.map((p) => (p.id === page.id && p.status === 'processing' ? { ...p, status: 'idle' } : p)),
        );
        return;
      }
      const msg = err instanceof Error ? err.message : 'Lỗi đọc ảnh';
      setPages((prev) =>
        prev.map((p) => (p.id === page.id ? { ...p, status: 'error', error: msg } : p)),
      );
    }
  };

  const handleCancelConvert = () => {
    ocrAbortRef.current?.abort();
    ocrAbortRef.current = null;
  };

  const handleConvertSelected = async () => {
    const queue = pages.filter((p) => p.selected && p.status !== 'done');
    if (!queue.length) return;
    ocrAbortRef.current?.abort();
    const controller = new AbortController();
    ocrAbortRef.current = controller;
    setConverting(true);
    setGlobalError('');
    const total = pages.filter((p) => p.selected).length;
    const selectedOrder = pages.filter((p) => p.selected);

    // Concurrency of 2 keeps throughput high while preserving rate limits & low latency.
    let cursor = 0;
    const worker = async () => {
      while (cursor < queue.length && !controller.signal.aborted) {
        const current = queue[cursor];
        cursor += 1;
        const pos = selectedOrder.findIndex((x) => x.id === current.id);
        await ocrSinglePage(current, pos >= 0 ? pos : 0, total, controller.signal);
      }
    };
    try {
      await Promise.all([worker(), worker()]);
    } finally {
      if (ocrAbortRef.current === controller) ocrAbortRef.current = null;
      setConverting(false);
    }
  };

  const combinedHtml = useMemo(() => {
    const parts: string[] = [];
    if (directDocxHtml) {
      parts.push(directDocxHtml);
    } else {
      for (const p of pages) {
        if (p.selected && p.status === 'done' && p.html.trim()) {
          parts.push(p.html.trim());
        }
      }
    }
    if (croppedFigures.length) {
      for (const fig of croppedFigures) {
        parts.push(
          `<figure class="doc-figure"><img src="${fig.dataUrl}" alt="Hình cắt từ ${fig.pageLabel}" /><figcaption>Hình minh họa (${fig.pageLabel})</figcaption></figure>`,
        );
      }
    }
    return parts.join('\n');
  }, [directDocxHtml, pages, croppedFigures]);

  const previewHtml = useMemo(() => {
    if (!combinedHtml) return '';
    try {
      return renderMathInHtml(combinedHtml, { output: 'mathml' });
    } catch {
      return combinedHtml;
    }
  }, [combinedHtml]);

  const allWarnings = useMemo(() => {
    const list = [...globalWarnings];
    for (const p of pages) {
      for (const w of p.warnings) list.push(`${p.label}: ${w}`);
    }
    return list;
  }, [globalWarnings, pages]);

  const selectedCount = pages.filter((p) => p.selected).length;
  const doneCount = pages.filter((p) => p.selected && p.status === 'done').length;

  const handleOpenInEditor = () => {
    if (!combinedHtml.trim()) return;
    const newId = create({
      title: examTitle.trim() || 'Đề chuyển đổi',
      content: combinedHtml,
      subject: subject || undefined,
    });
    router.push(`/doc/${newId}`);
  };

  const confirmCrop = () => {
    if (!cropPage || !cropRect || !cropImgRef.current) return;
    const img = cropImgRef.current;
    const scaleX = img.naturalWidth / img.clientWidth;
    const scaleY = img.naturalHeight / img.clientHeight;
    const sx = Math.max(0, Math.round(cropRect.x * scaleX));
    const sy = Math.max(0, Math.round(cropRect.y * scaleY));
    const sw = Math.max(10, Math.round(cropRect.w * scaleX));
    const sh = Math.max(10, Math.round(cropRect.h * scaleY));
    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    const dataUrl = canvas.toDataURL('image/png');
    setCroppedFigures((prev) => [
      ...prev,
      { id: crypto.randomUUID(), pageLabel: cropPage.label, dataUrl },
    ]);
    setCropPage(null);
    setCropRect(null);
  };

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 py-6 sm:px-6">
      {/* Header & Dropzone */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-tight text-ink">
            Chuyển đổi PDF / Ảnh / Word sang đề thi
          </h1>
          <p className="mt-1 text-[13.5px] text-ink-3">
            Tự tách từng trang PDF (tối đa {MAX_PDF_PAGES} trang), đọc công thức LaTeX bằng AI chống cắt cụt, hỗ trợ cắt hình vẽ gốc và mở thẳng vào trình soạn thảo.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            aria-label="Môn học"
            className="h-9 rounded-md border border-line bg-surface px-2.5 text-[13px] text-ink outline-none focus:border-accent"
          >
            <option value="">Tự nhận diện môn</option>
            {SUBJECTS.filter(Boolean).map((s) => (
              <option key={s} value={s}>
                Môn {s}
              </option>
            ))}
          </select>
          <select
            value={qualityScale}
            onChange={(e) => setQualityScale(e.target.value === '2.2' ? 2.2 : 1.6)}
            aria-label="Độ nét PDF"
            className="h-9 rounded-md border border-line bg-surface px-2.5 text-[13px] text-ink outline-none focus:border-accent"
          >
            <option value="1.6">PDF nét chuẩn (nhanh)</option>
            <option value="2.2">PDF nét cao (công thức nhỏ)</option>
          </select>
        </div>
      </div>

      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void handleFiles(e.dataTransfer.files);
        }}
        className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-line-strong bg-surface-2/60 px-6 py-8 text-center transition-colors hover:border-accent/60"
      >
        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept=".pdf,.docx,image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) void handleFiles(e.target.files);
            e.target.value = '';
          }}
        />
        {renderingPdf ? (
          <div className="flex items-center gap-2 text-[14px] font-medium text-accent">
            <Loader2 className="size-5 animate-spin" /> Đang tách các trang PDF…
          </div>
        ) : (
          <>
            <FileUp className="size-8 text-accent" />
            <p className="mt-2.5 text-[14.5px] font-medium text-ink">
              Kéo thả tệp <b>PDF</b>, <b>ảnh chụp đề</b>, hoặc <b>Word (.docx)</b> vào đây (hoặc nhấn <kbd className="rounded border border-line bg-surface px-1.5 py-0.5 text-[11px]">Ctrl+V</kbd> để dán ảnh)
            </p>
            <p className="mt-1 text-[12px] text-ink-3">
              Mẹo: File Word cũ có MathType nên lưu sang PDF trong Word rồi tải lên đây để giữ trọn công thức.
            </p>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-4 text-[13px] font-semibold text-white hover:bg-accent-hover"
            >
              <FileUp className="size-4" /> Chọn tệp từ máy
            </button>
          </>
        )}
      </div>

      {globalError ? (
        <div role="alert" className="flex items-start gap-2 rounded-lg border border-danger/30 bg-danger-soft px-3.5 py-2.5 text-[13px] text-danger">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <span>{globalError}</span>
        </div>
      ) : null}

      {allWarnings.length > 0 ? (
        <div className="space-y-1 rounded-lg border border-warn-line bg-warn-soft px-3.5 py-2.5 text-[12.5px] text-warn">
          <p className="font-semibold">Lưu ý khi chuyển đổi:</p>
          <ul className="list-disc space-y-0.5 pl-4">
            {allWarnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Main 2-column workspace */}
      {(pages.length > 0 || directDocxHtml !== null) && (
        <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
          {/* Left: Page queue */}
          <section className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13.5px] font-semibold text-ink">
                {directDocxHtml !== null
                  ? 'Đã nhập từ Word (.docx)'
                  : `Trang nguồn (${doneCount}/${selectedCount} đã đọc)`}
              </h2>
              {pages.length > 0 ? (
                <button
                  type="button"
                  disabled={converting}
                  onClick={() => {
                    setPages([]);
                    setCroppedFigures([]);
                    setGlobalWarnings([]);
                  }}
                  className="text-[11.5px] text-ink-3 hover:text-danger disabled:opacity-40"
                >
                  Xóa hết
                </button>
              ) : null}
            </div>

            {pages.length > 0 ? (
              <>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={converting || selectedCount === 0}
                    onClick={() => void handleConvertSelected()}
                    className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-md bg-accent px-3 text-[13px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40"
                  >
                    {converting ? (
                      <>
                        <Loader2 className="size-4 animate-spin" />
                        <span>Đang đọc AI ({doneCount}/{selectedCount})…</span>
                      </>
                    ) : (
                      <>
                        <Sparkles className="size-4" />
                        <span>Chuyển đổi {pages.filter((p) => p.selected && p.status !== 'done').length || selectedCount} trang đã chọn</span>
                      </>
                    )}
                  </button>
                  {converting ? (
                    <button
                      type="button"
                      onClick={handleCancelConvert}
                      className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md border border-danger/40 bg-danger-soft px-2.5 text-[12px] font-semibold text-danger hover:bg-danger hover:text-white"
                    >
                      <Square className="size-3 fill-current" />
                      Dừng
                    </button>
                  ) : null}
                </div>

                <div className="max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
                  {pages.map((p, idx) => (
                    <div
                      key={p.id}
                      className={cn(
                        'flex gap-2.5 rounded-lg border p-2 transition-colors',
                        p.selected ? 'border-line-strong bg-surface' : 'border-line bg-surface-2/50 opacity-60',
                      )}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setPages((prev) =>
                            prev.map((x) => (x.id === p.id ? { ...x, selected: !x.selected } : x)),
                          )
                        }
                        aria-label={`Chọn ${p.label}`}
                        className="relative h-20 w-14 shrink-0 overflow-hidden rounded border border-line bg-surface-2"
                      >
                        <img src={p.dataUrl} alt={p.label} className="size-full object-cover" />
                        <span
                          className={cn(
                            'absolute top-1 left-1 grid size-4 place-items-center rounded-sm border text-white',
                            p.selected ? 'border-accent bg-accent' : 'border-line-strong bg-surface/90',
                          )}
                        >
                          {p.selected ? <Check className="size-3" /> : null}
                        </span>
                      </button>

                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <p className="truncate text-[12.5px] font-medium text-ink">{p.label}</p>
                          <p className="mt-0.5 text-[11px]">
                            {p.status === 'idle' && <span className="text-ink-3">Chờ đọc</span>}
                            {p.status === 'processing' && (
                              <span className="inline-flex items-center gap-1 text-accent">
                                <Loader2 className="size-3 animate-spin" /> Đang nhận dạng…
                              </span>
                            )}
                            {p.status === 'done' && (
                              <span className="inline-flex items-center gap-1 text-ok">
                                <CheckCircle2 className="size-3" /> Hoàn tất
                              </span>
                            )}
                            {p.status === 'error' && (
                              <span className="text-danger">{p.error || 'Lỗi OCR'}</span>
                            )}
                          </p>
                        </div>

                        <div className="flex items-center gap-1 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setCropPage(p);
                              setCropRect(null);
                            }}
                            className="inline-flex items-center gap-1 rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] text-ink-2 hover:text-ink"
                            title="Cắt hình vẽ từ trang này để chèn vào đề"
                          >
                            <Crop className="size-3" /> Cắt hình
                          </button>
                          {(p.status === 'error' || p.status === 'done') && !converting ? (
                            <button
                              type="button"
                              onClick={() => void ocrSinglePage(p, idx, selectedCount)}
                              className="inline-flex items-center gap-1 rounded border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] text-ink-2 hover:text-ink"
                              title="Đọc lại trang này"
                            >
                              <RefreshCw className="size-3" /> Đọc lại
                            </button>
                          ) : null}
                          <div className="ml-auto flex items-center gap-0.5">
                            <button
                              type="button"
                              disabled={converting || idx === 0}
                              onClick={() => movePage(idx, -1)}
                              aria-label={`Đưa ${p.label} lên`}
                              className="rounded p-1 text-ink-4 hover:bg-surface-2 hover:text-ink disabled:opacity-25"
                            >
                              <ArrowUp className="size-3" />
                            </button>
                            <button
                              type="button"
                              disabled={converting || idx === pages.length - 1}
                              onClick={() => movePage(idx, 1)}
                              aria-label={`Đưa ${p.label} xuống`}
                              className="rounded p-1 text-ink-4 hover:bg-surface-2 hover:text-ink disabled:opacity-25"
                            >
                              <ArrowDown className="size-3" />
                            </button>
                            <button
                              type="button"
                              disabled={converting}
                              onClick={() => setPages((prev) => prev.filter((x) => x.id !== p.id))}
                              className="rounded p-1 text-ink-4 hover:text-danger disabled:opacity-40"
                              aria-label={`Xóa ${p.label}`}
                            >
                              <Trash2 className="size-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="text-[12.5px] text-ink-3">
                Nội dung đã được trích xuất trực tiếp từ tệp Word. Bạn có thể kiểm tra bản xem trước bên phải rồi mở vào trình soạn thảo.
              </p>
            )}

            {croppedFigures.length > 0 ? (
              <div className="border-t border-line pt-2.5">
                <p className="mb-1.5 flex items-center gap-1 text-[11.5px] font-semibold text-ink-2">
                  <ImageIcon className="size-3.5 text-accent" /> Hình đã cắt ({croppedFigures.length})
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {croppedFigures.map((fig) => (
                    <div key={fig.id} className="group relative overflow-hidden rounded border border-line bg-surface-2 p-1">
                      <img src={fig.dataUrl} alt={fig.pageLabel} className="h-16 w-full object-contain" />
                      <button
                        type="button"
                        onClick={() => setCroppedFigures((prev) => prev.filter((x) => x.id !== fig.id))}
                        className="absolute top-0.5 right-0.5 rounded bg-surface/90 p-0.5 text-ink-3 hover:text-danger"
                        aria-label="Xóa hình đã cắt"
                      >
                        <X className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </section>

          {/* Right: Preview & export actions */}
          <section className="flex min-w-0 flex-col gap-3 rounded-lg border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2">
              <input
                value={examTitle}
                onChange={(e) => setExamTitle(e.target.value)}
                aria-label="Tên đề thi"
                className="h-9 min-w-[200px] flex-1 rounded-md border border-line bg-surface-2 px-3 text-[13.5px] font-medium text-ink outline-none focus:border-accent focus:bg-surface"
              />
              <button
                type="button"
                disabled={!combinedHtml.trim()}
                onClick={handleOpenInEditor}
                className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent px-3.5 text-[13px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40"
              >
                <FileText className="size-4" /> Mở trong trình soạn thảo
              </button>
              <button
                type="button"
                disabled={!combinedHtml.trim() || docxBusy}
                onClick={() => {
                  setDocxBusy(true);
                  setGlobalError('');
                  void downloadDocx({
                    title: examTitle.trim() || 'Đề chuyển đổi',
                    html: combinedHtml,
                    showPageNumbers: true,
                  })
                    .catch((err) => setGlobalError(err instanceof Error ? err.message : 'Không tạo được tệp Word.'))
                    .finally(() => setDocxBusy(false));
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 text-[12.5px] font-medium text-ink hover:bg-surface-2 disabled:opacity-40"
              >
                {docxBusy ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />} Word (.docx)
              </button>
              <button
                type="button"
                disabled={!combinedHtml.trim() || pdfBusy}
                onClick={() => {
                  const t = examTitle.trim() || 'Đề chuyển đổi';
                  setPdfBusy(true);
                  setGlobalError('');
                  void downloadPdf({
                    title: t,
                    html: exportPrintHtml(t, combinedHtml),
                    showPageNumbers: true,
                  })
                    .catch((err) => setGlobalError(err instanceof Error ? err.message : 'Không tạo được tệp PDF.'))
                    .finally(() => setPdfBusy(false));
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong bg-surface px-3 text-[12.5px] font-medium text-ink hover:bg-surface-2 disabled:opacity-40"
              >
                {pdfBusy ? <Loader2 className="size-4 animate-spin" /> : <FileDown className="size-4" />} Tải PDF
              </button>
              <button
                type="button"
                disabled={!combinedHtml.trim()}
                onClick={() => {
                  const base = safeDocxFilename(examTitle).replace(/\.docx$/i, '');
                  downloadTextFile(exportExamToLatex(examTitle, combinedHtml), `${base}.tex`);
                }}
                className="inline-flex h-9 items-center rounded-md border border-line bg-surface px-2.5 text-[12px] text-ink-2 hover:bg-surface-2 disabled:opacity-40"
              >
                .tex
              </button>
              <button
                type="button"
                disabled={!combinedHtml.trim()}
                onClick={() => {
                  const base = safeDocxFilename(examTitle).replace(/\.docx$/i, '');
                  downloadTextFile(exportExamToMarkdown(examTitle, combinedHtml), `${base}.md`);
                }}
                className="inline-flex h-9 items-center rounded-md border border-line bg-surface px-2.5 text-[12px] text-ink-2 hover:bg-surface-2 disabled:opacity-40"
              >
                .md
              </button>
            </div>

            <div className="min-h-[420px] max-h-[640px] overflow-y-auto rounded-lg border border-line bg-surface-2 p-4">
              {previewHtml ? (
                <div
                  className="doc-page doc-page-paper prose-sm max-w-none rounded-sm border border-line p-6"
                  dangerouslySetInnerHTML={{ __html: previewHtml }}
                />
              ) : (
                <div className="grid h-full min-h-[340px] place-items-center text-center text-[13.5px] text-ink-3">
                  <div>
                    <Sparkles className="mx-auto size-7 text-ink-4" />
                    <p className="mt-2">Bấm <b>Chuyển đổi</b> ở cột trái để AI trích xuất nội dung &amp; công thức LaTeX.</p>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Interactive Figure Crop Modal */}
      {cropPage ? (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4">
          <div className="flex max-h-[90dvh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-xl">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <p className="text-[14px] font-semibold text-ink">
                Kéo chuột khoanh vùng hình vẽ ({cropPage.label})
              </p>
              <button
                type="button"
                onClick={() => setCropPage(null)}
                className="rounded p-1 text-ink-3 hover:bg-surface-2"
                aria-label="Đóng cắt hình"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-auto bg-surface-2 p-4 text-center">
              <div
                className="relative inline-block cursor-crosshair touch-none select-none"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const rect = e.currentTarget.getBoundingClientRect();
                  const x = e.clientX - rect.left;
                  const y = e.clientY - rect.top;
                  dragStartRef.current = { x, y };
                  setCropRect({ x, y, w: 0, h: 0 });
                }}
                onPointerMove={(e) => {
                  if (!dragStartRef.current) return;
                  const rect = e.currentTarget.getBoundingClientRect();
                  const cx = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
                  const cy = Math.max(0, Math.min(rect.height, e.clientY - rect.top));
                  const sx = dragStartRef.current.x;
                  const sy = dragStartRef.current.y;
                  setCropRect({
                    x: Math.min(sx, cx),
                    y: Math.min(sy, cy),
                    w: Math.abs(cx - sx),
                    h: Math.abs(cy - sy),
                  });
                }}
                onPointerUp={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    e.currentTarget.releasePointerCapture(e.pointerId);
                  }
                  dragStartRef.current = null;
                }}
                onPointerCancel={() => {
                  dragStartRef.current = null;
                }}
              >
                <img
                  ref={cropImgRef}
                  src={cropPage.dataUrl}
                  alt={cropPage.label}
                  draggable={false}
                  className="max-h-[65dvh] max-w-full rounded border border-line"
                />
                {cropRect && cropRect.w > 4 && cropRect.h > 4 ? (
                  <div
                    className="pointer-events-none absolute border-2 border-accent bg-accent/15"
                    style={{
                      left: cropRect.x,
                      top: cropRect.y,
                      width: cropRect.w,
                      height: cropRect.h,
                    }}
                  />
                ) : null}
              </div>
            </div>
            <div className="flex justify-end gap-2 border-t border-line px-4 py-3">
              <button
                type="button"
                onClick={() => setCropPage(null)}
                className="h-8 rounded-md border border-line px-3 text-[12.5px] text-ink-2 hover:bg-surface-2"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={!cropRect || cropRect.w < 10 || cropRect.h < 10}
                onClick={confirmCrop}
                className="h-8 rounded-md bg-accent px-4 text-[12.5px] font-semibold text-white hover:bg-accent-hover disabled:opacity-40"
              >
                Lưu hình vào đề
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
