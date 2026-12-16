'use client';

/**
 * Figure & Image Studio — Insert AI-generated vector diagrams, uploaded/pasted
 * images (GeoGebra, screenshots, scans), or exact parametric geometry figures.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Compass,
  ImagePlus,
  LineChart,
  Loader2,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { basePath } from '@/lib/api-url';
import { FIGURE_KINDS, FIGURE_META, type FigureKind, type FigureSpec } from '@/lib/geometry/spec';
import { MathVisualPanel, type MathVisualMode } from './math-visual-panel';
import { cn } from '@/lib/utils';

type Props = {
  open: boolean;
  initialSpec?: FigureSpec | null;
  initialTab?: StudioTab;
  initialMathMode?: MathVisualMode;
  onClose: () => void;
  onInsert: (html: string) => void;
};

export type StudioTab = 'ai' | 'math' | 'upload' | 'parametric';
type SizePreset = '45%' | '65%' | '85%' | '100%';

const SIZE_OPTIONS: Array<{ value: SizePreset; label: string }> = [
  { value: '45%', label: 'Nhỏ' },
  { value: '65%', label: 'Vừa' },
  { value: '85%', label: 'Lớn' },
  { value: '100%', label: 'Rộng' },
];

const AI_PRESETS: Array<{ label: string; prompt: string }> = [
  {
    label: 'Hình chóp S.ABCD',
    prompt: 'Vẽ hình chóp S.ABCD có đáy ABCD là hình vuông, cạnh bên SA vuông góc với đáy, có ký hiệu góc vuông tại A và nét đứt cho các cạnh khuất.',
  },
  {
    label: 'Đồ thị hàm bậc 3',
    prompt: 'Vẽ đồ thị hàm số y = x^3 - 3x + 1 trên hệ trục tọa độ Oxy có vạch chia số rõ ràng, đánh dấu 2 điểm cực trị (-1; 3) và (1; -1) bằng đường gióng nét đứt.',
  },
  {
    label: 'Bảng biến thiên',
    prompt: 'Vẽ bảng biến thiên của hàm số bậc ba y = x^3 - 3x + 1 gồm 3 hàng x, y\', y với đầy đủ dấu +, - và mũi tên tăng giảm rõ ràng.',
  },
  {
    label: 'Mạch điện Vật lý',
    prompt: 'Vẽ sơ đồ mạch điện kín gồm nguồn điện (E, r), khóa K, điện trở R1 mắc nối tiếp với cụm (R2 song song R3) và ampe kế A đo cường độ dòng mạch chính.',
  },
  {
    label: 'Đường tròn ngoại tiếp',
    prompt: 'Vẽ tam giác nhọn ABC nội tiếp đường tròn tâm O, có đường cao AH và đường kính AD, đánh dấu rõ các điểm A, B, C, O, H, D.',
  },
  {
    label: 'Biểu đồ cột',
    prompt: 'Vẽ biểu đồ cột biểu diễn số học sinh đạt điểm Giỏi của 4 lớp: 9A (18), 9B (24), 9C (15), 9D (21), có trục số và nhãn giá trị trên đầu mỗi cột.',
  },
];

const DEFAULT_PARAMS: Record<FigureKind, Record<string, number | boolean>> = {
  'triangle-right': { ab: 6, ac: 8, altitude: true },
  'triangle-sides': { a: 5, b: 6, c: 7 },
  'circle-tangents': { r: 2, d: 4 },
  'semicircle-tangents': { r: 2.5, angle: 55, showIJ: true },
  parabola: { a: 1, b: -2, c: -1 },
  'geometry-2d': {},
};

/** Resizes oversized raster images on a canvas so documents stay crisp and lightweight. */
async function readAndOptimizeImage(file: File): Promise<{ dataUrl: string; isSvgText?: string }> {
  if (file.type === 'image/svg+xml' || file.name.toLowerCase().endsWith('.svg')) {
    const text = await file.text();
    const match = text.match(/<svg[\s\S]*?<\/svg>/i);
    if (match) {
      return { dataUrl: '', isSvgText: match[0] };
    }
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Không đọc được tệp ảnh.'));
    reader.readAsDataURL(file);
  });

  if (file.type === 'image/gif') {
    return { dataUrl: rawDataUrl };
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const maxWidth = 1100;
      if (img.width <= maxWidth && file.size <= 350_000) {
        resolve({ dataUrl: rawDataUrl });
        return;
      }
      const scale = Math.min(1, maxWidth / Math.max(1, img.width));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl: rawDataUrl });
        return;
      }
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const mime = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      resolve({ dataUrl: canvas.toDataURL(mime, 0.88) });
    };
    img.onerror = () => resolve({ dataUrl: rawDataUrl });
    img.src = rawDataUrl;
  });
}

export function FigureDialog({ open, initialSpec, initialTab, initialMathMode, onClose, onInsert }: Props) {
  const [tab, setTab] = useState<StudioTab>('ai');
  const [size, setSize] = useState<SizePreset>('65%');
  const [caption, setCaption] = useState('');

  // Tab 1: AI Vector SVG or AI Image API
  const [aiMode, setAiMode] = useState<'svg' | 'image'>('svg');
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiSvg, setAiSvg] = useState('');
  const [aiImageUrl, setAiImageUrl] = useState('');
  const [aiImageStyle, setAiImageStyle] = useState<'line_art' | 'custom'>('line_art');
  const [aiPending, setAiPending] = useState(false);
  const [aiError, setAiError] = useState('');

  // Tab 2: Upload / Paste Image
  const [uploadedSrc, setUploadedSrc] = useState('');
  const [uploadedSvg, setUploadedSvg] = useState('');
  const [uploadName, setUploadName] = useState('');
  const [uploadError, setUploadError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Tab 3: Parametric Geometry Solver
  const [kind, setKind] = useState<FigureKind>('triangle-right');
  const [params, setParams] = useState<Record<string, number | boolean>>(DEFAULT_PARAMS['triangle-right']);
  const [paramSvg, setParamSvg] = useState('');
  const [paramError, setParamError] = useState('');
  const [paramPending, setParamPending] = useState(false);
  const requestId = useRef(0);

  useEffect(() => {
    if (!open) return;
    if (initialSpec && FIGURE_KINDS.includes(initialSpec.kind)) {
      setTab('parametric');
      setKind(initialSpec.kind);
      setParams({
        ...DEFAULT_PARAMS[initialSpec.kind],
        ...((initialSpec.params ?? {}) as Record<string, number | boolean>),
      });
      setCaption(initialSpec.caption ?? '');
      setSize('65%');
    } else if (!initialSpec) {
      setTab(initialTab ?? 'ai');
      setCaption('');
      setSize('65%');
      setAiError('');
      setUploadError('');
      setParamError('');
    }
  }, [open, initialSpec, initialTab]);

  // Support Ctrl+V image paste anywhere inside the dialog
  useEffect(() => {
    if (!open) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = Array.from(e.clipboardData?.items ?? []);
      const imgItem = items.find((it) => it.kind === 'file' && it.type.startsWith('image/'));
      const file = imgItem?.getAsFile();
      if (!file) return;
      e.preventDefault();
      setTab('upload');
      void handleImageFile(file);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleImageFile = async (file: File) => {
    setUploadError('');
    if (!file.type.startsWith('image/') && !file.name.toLowerCase().endsWith('.svg')) {
      setUploadError('Chỉ hỗ trợ tệp ảnh PNG, JPG, WebP, GIF hoặc SVG.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Ảnh vượt quá 10 MB. Hãy chọn ảnh nhẹ hơn.');
      return;
    }
    try {
      const res = await readAndOptimizeImage(file);
      setUploadName(file.name || 'Ảnh dán từ clipboard');
      if (res.isSvgText) {
        setUploadedSvg(res.isSvgText);
        setUploadedSrc('');
      } else {
        setUploadedSrc(res.dataUrl);
        setUploadedSvg('');
      }
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Không đọc được ảnh.');
    }
  };

  const generateAiFigure = async (overridePrompt?: string, refineCurrent = false) => {
    const promptText = (overridePrompt ?? aiPrompt).trim();
    if (!promptText || aiPending) return;
    if (overridePrompt) setAiPrompt(overridePrompt);
    setAiPending(true);
    setAiError('');
    try {
      if (aiMode === 'image') {
        const res = await fetch(basePath('/api/images/generate'), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            prompt: promptText,
            style: aiImageStyle === 'line_art' ? 'line_art' : undefined,
          }),
        });
        const data = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !data.url) {
          setAiError(data.error ?? 'Không tạo được ảnh AI lúc này. Hãy thử lại.');
          return;
        }
        setAiImageUrl(basePath(data.url));
        return;
      }

      const res = await fetch(basePath('/api/figures/generate'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          prompt: promptText,
          ...(refineCurrent && aiSvg ? { previousSvg: aiSvg } : {}),
        }),
      });
      const data = (await res.json()) as { svg?: string; caption?: string; error?: string };
      if (!res.ok || !data.svg) {
        setAiError(data.error ?? 'Không dựng được hình lúc này. Hãy thử lại.');
        return;
      }
      setAiSvg(data.svg);
      if (!caption && data.caption) setCaption(data.caption);
    } catch {
      setAiError('Không kết nối được tới dịch vụ vẽ hình AI.');
    } finally {
      setAiPending(false);
    }
  };

  const spec: FigureSpec = useMemo(
    () => ({ kind, params, ...(caption ? { caption } : {}) }),
    [kind, params, caption],
  );

  const previewParametric = useCallback(async (next: FigureSpec) => {
    const ticket = ++requestId.current;
    setParamPending(true);
    setParamError('');
    try {
      const res = await fetch(basePath('/api/figures'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ spec: next }),
      });
      const data = (await res.json()) as { svg?: string; error?: string };
      if (ticket !== requestId.current) return;
      if (!res.ok) {
        setParamSvg('');
        setParamError(data.error ?? 'Không vẽ được hình này.');
        return;
      }
      setParamSvg(data.svg ?? '');
    } catch {
      if (ticket === requestId.current) {
        setParamError('Không gọi được dịch vụ vẽ hình.');
        setParamSvg('');
      }
    } finally {
      if (ticket === requestId.current) setParamPending(false);
    }
  }, []);

  useEffect(() => {
    if (!open || tab !== 'parametric') return;
    const timer = setTimeout(() => void previewParametric(spec), 300);
    return () => clearTimeout(timer);
  }, [open, tab, spec, previewParametric]);

  const pickKind = (next: FigureKind) => {
    setKind(next);
    setParams(DEFAULT_PARAMS[next]);
  };

  const setNumber = (key: string, raw: string) => {
    const value = Number(raw.replace(',', '.'));
    setParams((prev) => ({ ...prev, [key]: Number.isFinite(value) ? value : 0 }));
  };

  const canInsert =
    (tab === 'ai' && (aiMode === 'svg' ? !!aiSvg : !!aiImageUrl) && !aiPending) ||
    (tab === 'upload' && (!!uploadedSrc || !!uploadedSvg)) ||
    (tab === 'parametric' && !!paramSvg && !paramPending);

  const insert = () => {
    if (!canInsert) return;
    const capHtml = caption.trim() ? `<figcaption>${escapeHtml(caption.trim())}</figcaption>` : '';
    const styleAttr = size !== '100%' ? ` style="max-width:${size};margin-left:auto;margin-right:auto"` : '';

    let figureHtml = '';
    if (tab === 'ai') {
      if (aiMode === 'image') {
        figureHtml = `<figure class="doc-figure" data-rendered="true"${styleAttr}><img src="${escapeAttr(aiImageUrl)}" alt="${escapeAttr(caption.trim() || 'Hình minh họa AI')}" />${capHtml}</figure><p><br></p>`;
      } else {
        figureHtml = `<figure class="doc-figure"${styleAttr}>${aiSvg}${capHtml}</figure><p><br></p>`;
      }
    } else if (tab === 'upload') {
      const body = uploadedSvg
        ? uploadedSvg
        : `<img src="${uploadedSrc}" alt="${escapeAttr(caption.trim() || uploadName || 'Hình minh họa')}" />`;
      figureHtml = `<figure class="doc-figure"${styleAttr}>${body}${capHtml}</figure><p><br></p>`;
    } else {
      figureHtml = `<figure class="doc-figure" data-figure="${escapeAttr(JSON.stringify(spec))}"${styleAttr}>${paramSvg}${capHtml}</figure><p><br></p>`;
    }

    onInsert(figureHtml);
    onClose();
  };

  const meta = FIGURE_META[kind];

  return (
    <Dialog open={open} onClose={onClose} labelledBy="figure-title" className={tab === 'math' ? 'max-w-[820px]' : 'max-w-[660px]'}>
      <div className="flex items-center justify-between gap-2">
        <div>
          <h2 id="figure-title" className="text-[16px] font-semibold tracking-tight text-ink">
            {initialSpec ? 'Chỉnh sửa hình vẽ' : 'Chèn hình & Đồ thị'}
          </h2>
          <p className="text-[12px] text-ink-3">
            Vẽ bằng AI, dựng trực tiếp đồ thị/BBT/3D không tốn credit, dán ảnh từ GeoGebra, hoặc dựng hình tham số.
          </p>
        </div>
      </div>

      {/* 4-Tab Switcher */}
      <div className="mt-3 grid grid-cols-2 gap-1 rounded-lg border border-line bg-surface-2 p-1 sm:grid-cols-4">
        <button
          type="button"
          onClick={() => setTab('ai')}
          className={cn(
            'flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[12px] font-medium transition-colors',
            tab === 'ai' ? 'bg-surface text-ink shadow-xs' : 'text-ink-3 hover:text-ink',
          )}
        >
          <Sparkles className="size-3.5 text-accent" />
          AI Vẽ hình
        </button>
        <button
          type="button"
          onClick={() => setTab('math')}
          className={cn(
            'flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[12px] font-medium transition-colors',
            tab === 'math' ? 'bg-surface text-ink shadow-xs' : 'text-ink-3 hover:text-ink',
          )}
        >
          <LineChart className="size-3.5 text-accent" />
          Đồ thị · BBT · 3D
        </button>
        <button
          type="button"
          onClick={() => setTab('upload')}
          className={cn(
            'flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[12px] font-medium transition-colors',
            tab === 'upload' ? 'bg-surface text-ink shadow-xs' : 'text-ink-3 hover:text-ink',
          )}
        >
          <ImagePlus className="size-3.5 text-accent" />
          Tải / Dán ảnh
        </button>
        <button
          type="button"
          onClick={() => setTab('parametric')}
          className={cn(
            'flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[12px] font-medium transition-colors',
            tab === 'parametric' ? 'bg-surface text-ink shadow-xs' : 'text-ink-3 hover:text-ink',
          )}
        >
          <Compass className="size-3.5 text-accent" />
          Hình chuẩn số liệu
        </button>
      </div>

      {/* TAB: DIRECT MATH SVG BUILDER (GRAPH / BBT / 3D) */}
      {tab === 'math' && (
        <div className="mt-3">
          <MathVisualPanel
            initialMode={initialMathMode}
            onInsertSvg={(svg, cap) => {
              const capHtml = cap ? `<figcaption>${escapeHtml(cap)}</figcaption>` : '';
              onInsert(`<figure class="doc-figure" style="max-width:78%;margin-left:auto;margin-right:auto">${svg}${capHtml}</figure><p><br></p>`);
              onClose();
            }}
          />
        </div>
      )}

      {/* TAB 1: AI VECTOR SVG OR AI IMAGE API */}
      {tab === 'ai' && (
        <div className="mt-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-md border border-line bg-surface-2 p-0.5 text-[11.5px]">
              <button
                type="button"
                onClick={() => {
                  setAiMode('svg');
                  setAiError('');
                }}
                className={cn(
                  'rounded px-2.5 py-1 font-medium transition-colors',
                  aiMode === 'svg' ? 'bg-surface text-ink shadow-xs' : 'text-ink-3 hover:text-ink',
                )}
              >
                Vẽ Vector (SVG)
              </button>
              <button
                type="button"
                onClick={() => {
                  setAiMode('image');
                  setAiError('');
                }}
                className={cn(
                  'rounded px-2.5 py-1 font-medium transition-colors',
                  aiMode === 'image' ? 'bg-surface text-ink shadow-xs' : 'text-ink-3 hover:text-ink',
                )}
              >
                Tạo ảnh AI (Minh họa)
              </button>
            </div>

            {aiMode === 'image' && (
              <div className="inline-flex items-center gap-1.5 text-[11px]">
                <span className="text-ink-3">Phong cách:</span>
                <button
                  type="button"
                  onClick={() => setAiImageStyle('line_art')}
                  className={cn(
                    'rounded border px-2 py-0.5 font-medium transition-colors',
                    aiImageStyle === 'line_art'
                      ? 'border-ink bg-ink text-surface'
                      : 'border-line bg-surface text-ink-3 hover:text-ink',
                  )}
                >
                  Nét đen trắng (Mặc định)
                </button>
                <button
                  type="button"
                  onClick={() => setAiImageStyle('custom')}
                  className={cn(
                    'rounded border px-2 py-0.5 font-medium transition-colors',
                    aiImageStyle === 'custom'
                      ? 'border-accent bg-accent-soft text-accent'
                      : 'border-line bg-surface text-ink-3 hover:text-ink',
                  )}
                >
                  Theo prompt
                </button>
              </div>
            )}
          </div>

          <div className="flex gap-2">
            <textarea
              rows={2}
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  void generateAiFigure(undefined, false);
                }
              }}
              placeholder={
                aiMode === 'image'
                  ? 'Mô tả hình minh họa (vd: học sinh đang làm thí nghiệm hóa học, khung cảnh làng quê... Mặc định nét đen trắng in đề; thêm "tô màu" nếu muốn đổi style)'
                  : 'Mô tả bất kỳ hình nào: hình chóp S.ABCD, đồ thị y = x³ - 3x + 1, bảng biến thiên, mạch điện Vật lý, biểu đồ cột...'
              }
              className="min-w-0 flex-1 resize-none rounded-md border border-line-strong bg-surface px-2.5 py-2 text-[13px] leading-snug text-ink outline-none focus:border-accent"
            />
            <div className="flex shrink-0 flex-col gap-1.5">
              <button
                type="button"
                disabled={!aiPrompt.trim() || aiPending}
                onClick={() => void generateAiFigure(undefined, false)}
                className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-accent px-3 text-[12.5px] font-medium text-white hover:bg-accent-hover disabled:opacity-50"
              >
                {aiPending ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
                {aiMode === 'image'
                  ? aiImageUrl
                    ? 'Tạo lại'
                    : 'Tạo ảnh'
                  : aiSvg
                    ? 'Vẽ mới'
                    : 'Vẽ hình'}
              </button>
              {aiMode === 'svg' && aiSvg ? (
                <button
                  type="button"
                  disabled={!aiPrompt.trim() || aiPending}
                  onClick={() => void generateAiFigure(undefined, true)}
                  title="Chỉnh sửa trực tiếp dựa trên hình hiện tại"
                  className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-line-strong bg-surface px-2.5 text-[11.5px] font-medium text-ink-2 hover:bg-surface-2 disabled:opacity-50"
                >
                  <RefreshCw className="size-3" /> Sửa hình này
                </button>
              ) : null}
            </div>
          </div>

          {/* Quick teaching templates (Vector SVG mode) */}
          {aiMode === 'svg' && (
            <div className="flex flex-wrap gap-1.5">
              {AI_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  disabled={aiPending}
                  onClick={() => void generateAiFigure(preset.prompt, false)}
                  className="rounded-md border border-line bg-surface-2 px-2 py-1 text-[11.5px] text-ink-2 transition-colors hover:border-accent/50 hover:bg-accent-soft/50 hover:text-ink disabled:opacity-50"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          )}

          <div className="grid min-h-[220px] place-items-center rounded-md border border-line bg-surface-2 p-3">
            {aiPending ? (
              <div className="flex flex-col items-center gap-2 text-ink-3">
                <Loader2 className="size-5 animate-spin text-accent" />
                <span className="text-[12.5px]">
                  {aiMode === 'image'
                    ? 'Đang gọi Image API tạo hình minh họa…'
                    : 'AI đang dựng hình vector chuẩn in ấn…'}
                </span>
              </div>
            ) : aiError ? (
              <p className="max-w-[420px] text-center text-[12.5px] leading-relaxed text-danger">{aiError}</p>
            ) : aiMode === 'image' ? (
              aiImageUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={aiImageUrl}
                  alt={caption || 'Ảnh AI minh họa'}
                  style={{ width: size }}
                  className="mx-auto max-h-[240px] rounded object-contain transition-all"
                />
              ) : (
                <p className="max-w-[400px] text-center text-[12.5px] leading-relaxed text-ink-4">
                  Dùng cho hình ảnh phức tạp (con người, sinh vật, thí nghiệm, bối cảnh). Mặc định vẽ <b>nét đen trắng không tô màu</b> để in đề sắc nét; trừ khi bạn ghi rõ style khác trong mô tả.
                </p>
              )
            ) : aiSvg ? (
              <div
                style={{ width: size }}
                className="mx-auto transition-all [&>svg]:mx-auto [&>svg]:block [&>svg]:h-auto [&>svg]:max-h-[240px] [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: aiSvg }}
              />
            ) : (
              <p className="max-w-[380px] text-center text-[12.5px] leading-relaxed text-ink-4">
                Nhập mô tả ở trên hoặc chọn nhanh một mẫu gợi ý (Toán, Lý, Hóa, Thống kê) để AI vẽ hình vector sắc nét.
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: UPLOAD / PASTE IMAGE */}
      {tab === 'upload' && (
        <div className="mt-3 space-y-2.5">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*,.svg"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void handleImageFile(file);
            }}
          />

          {!uploadedSrc && !uploadedSvg ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                const file = e.dataTransfer.files?.[0];
                if (file) void handleImageFile(file);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={cn(
                'flex min-h-[220px] cursor-pointer flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed p-6 text-center transition-colors',
                dragActive
                  ? 'border-accent bg-accent-soft/40'
                  : 'border-line-strong bg-surface-2/60 hover:border-accent/60 hover:bg-surface-2',
              )}
            >
              <span className="grid size-10 place-items-center rounded-lg bg-surface text-accent shadow-xs">
                <Upload className="size-5" />
              </span>
              <p className="text-[13.5px] font-medium text-ink">
                Kéo thả ảnh vào đây, bấm để chọn tệp, hoặc nhấn <kbd className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11.5px] text-ink-2">Ctrl+V</kbd> để dán ảnh
              </p>
              <p className="text-[12px] text-ink-4">
                Hỗ trợ ảnh chụp GeoGebra, Desmos, sơ đồ Word/PDF, bản đồ (PNG, JPG, WebP, SVG)
              </p>
              {uploadError ? <p className="mt-1 text-[12px] text-danger">{uploadError}</p> : null}
            </div>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 rounded-md border border-line bg-surface-2 px-3 py-1.5 text-[12px]">
                <span className="truncate font-medium text-ink">{uploadName}</span>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-accent hover:underline"
                  >
                    Đổi ảnh khác
                  </button>
                  <button
                    type="button"
                    aria-label="Xóa ảnh đã chọn"
                    onClick={() => {
                      setUploadedSrc('');
                      setUploadedSvg('');
                      setUploadName('');
                    }}
                    className="text-ink-3 hover:text-danger"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </div>
              </div>
              <div className="grid min-h-[210px] place-items-center rounded-md border border-line bg-surface-2 p-3">
                {uploadedSvg ? (
                  <div
                    style={{ width: size }}
                    className="mx-auto [&>svg]:mx-auto [&>svg]:block [&>svg]:h-auto [&>svg]:max-h-[240px] [&>svg]:w-full"
                    dangerouslySetInnerHTML={{ __html: uploadedSvg }}
                  />
                ) : (
                  <img
                    src={uploadedSrc}
                    alt={caption || uploadName}
                    style={{ width: size }}
                    className="mx-auto max-h-[240px] rounded-sm object-contain transition-all"
                  />
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PARAMETRIC EXACT GEOMETRY */}
      {tab === 'parametric' && (
        <div className="mt-3">
          <div className="flex flex-wrap gap-1.5">
            {FIGURE_KINDS.map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => pickKind(option)}
                aria-pressed={option === kind}
                className={
                  option === kind
                    ? 'rounded-md bg-accent px-2.5 py-1 text-[12.5px] font-medium text-white'
                    : 'rounded-md border border-line-strong bg-surface px-2.5 py-1 text-[12.5px] text-ink hover:bg-surface-2'
                }
              >
                {FIGURE_META[option].label}
              </button>
            ))}
          </div>

          <p className="mt-2 text-[12px] text-ink-3">{meta.description}</p>

          <div className="mt-2.5 flex flex-wrap items-end gap-2">
            {meta.fields.map((field) => (
              <label key={field.key} className="flex flex-col gap-1 text-[11.5px] text-ink-3">
                {field.label}
                <input
                  type="number"
                  step="0.5"
                  value={String(params[field.key] ?? field.def)}
                  onChange={(e) => setNumber(field.key, e.target.value)}
                  className="h-8 w-24 rounded-md border border-line-strong bg-surface px-2 text-[13px] text-ink outline-none focus-visible:border-accent"
                />
              </label>
            ))}

            {kind === 'triangle-right' ? (
              <label className="flex h-8 items-center gap-1.5 text-[12.5px] text-ink-2">
                <input
                  type="checkbox"
                  checked={params.altitude === true}
                  onChange={(e) => setParams((prev) => ({ ...prev, altitude: e.target.checked }))}
                  className="size-3.5 accent-[var(--color-accent)]"
                />
                Có đường cao AH
              </label>
            ) : null}
          </div>

          <div className="mt-3 grid min-h-[210px] place-items-center rounded-md border border-line bg-surface-2 p-3">
            {paramPending && !paramSvg ? <Loader2 className="size-5 animate-spin text-ink-4" /> : null}
            {!paramPending && !paramSvg && !paramError ? (
              <span className="text-[12.5px] text-ink-4">Chưa có hình.</span>
            ) : null}
            {paramError ? (
              <p className="max-w-[380px] text-center text-[12.5px] leading-relaxed text-danger">{paramError}</p>
            ) : null}
            {paramSvg ? (
              <div
                style={{ width: size }}
                className="mx-auto transition-all [&>svg]:mx-auto [&>svg]:block [&>svg]:h-auto [&>svg]:max-h-[220px] [&>svg]:w-full"
                dangerouslySetInnerHTML={{ __html: paramSvg }}
              />
            ) : null}
          </div>
        </div>
      )}

      {/* Shared Controls: Size on A4 + Caption + Actions */}
      {tab !== 'math' ? (
      <div className="mt-3 flex flex-wrap items-end justify-between gap-3 border-t border-line pt-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-[11.5px] text-ink-3">
            Chú thích dưới hình
            <input
              type="text"
              value={caption}
              placeholder="VD: Hình 1"
              onChange={(e) => setCaption(e.target.value)}
              className="h-8 w-40 rounded-md border border-line-strong bg-surface px-2 text-[12.5px] text-ink outline-none focus-visible:border-accent"
            />
          </label>
          <div className="flex flex-col gap-1 text-[11.5px] text-ink-3">
            <span>Cỡ trên trang A4</span>
            <div className="inline-flex h-8 items-center rounded-md border border-line bg-surface-2 p-0.5">
              {SIZE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSize(opt.value)}
                  className={cn(
                    'h-full rounded-sm px-2 text-[11.5px] font-medium transition-colors',
                    size === opt.value ? 'bg-surface text-ink shadow-xs' : 'text-ink-3 hover:text-ink',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 rounded-md px-3 text-[13px] font-medium text-ink-2 hover:bg-surface-3"
          >
            Huỷ
          </button>
          <button
            type="button"
            onClick={insert}
            disabled={!canInsert}
            className="h-8 rounded-md bg-accent px-3.5 text-[13px] font-medium text-white hover:bg-accent-hover disabled:opacity-50"
          >
            {initialSpec ? 'Cập nhật hình' : 'Chèn vào đề'}
          </button>
        </div>
      </div>
      ) : null}
    </Dialog>
  );
}

function escapeAttr(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
