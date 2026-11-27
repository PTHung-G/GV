'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Image as ImageIcon, Loader2, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { basePath } from '@/lib/api-url';
import { renderMath } from '@/lib/math';
import { cn } from '@/lib/utils';

/** A `math-field` element with the subset of MathLive's API used here. */
type MathField = HTMLElement & {
  value: string;
  setValue: (value: string, options?: { silenceNotifications?: boolean }) => void;
  focus: () => void;
  executeCommand: (command: string | [string, ...unknown[]]) => boolean;
};

export type MathTarget = {
  /** The `span.doc-math` being edited. */
  el: HTMLElement;
  latex: string;
  display: boolean;
  /** True when just created via toolbar button so Cancel/Esc removes untouched placeholder. */
  isNew?: boolean;
  /** Position in page coordinates. */
  top: number;
  left: number;
};

type SnippetGroup = 'algebra' | 'geo_chem';

const MATH_PALETTE: Record<
  SnippetGroup,
  Array<{ label: string; title: string; cmdTex: string; rawTex: string }>
> = {
  algebra: [
    { label: 'a/b', title: 'Phân số', cmdTex: '\\frac{#0}{#?}', rawTex: '\\frac{a}{b}' },
    { label: '√x', title: 'Căn bậc hai', cmdTex: '\\sqrt{#0}', rawTex: '\\sqrt{x}' },
    { label: 'ⁿ√x', title: 'Căn bậc n', cmdTex: '\\sqrt[#?]{#0}', rawTex: '\\sqrt[n]{x}' },
    { label: 'xⁿ', title: 'Số mũ', cmdTex: '^{#0}', rawTex: 'x^{2}' },
    { label: 'xₙ', title: 'Chỉ số dưới', cmdTex: '_{#0}', rawTex: 'x_{1}' },
    {
      label: 'Hệ PT',
      title: 'Hệ phương trình',
      cmdTex: '\\begin{cases} #0 \\\\ #? \\end{cases}',
      rawTex: '\\begin{cases} x + y = 1 \\\\ x - y = 0 \\end{cases}',
    },
    { label: '∫', title: 'Tích phân', cmdTex: '\\int_{#?}^{#?} #0\\,dx', rawTex: '\\int_{0}^{1} f(x)\\,dx' },
    { label: 'lim', title: 'Giới hạn', cmdTex: '\\lim_{x \\to #0}', rawTex: '\\lim_{x \\to +\\infty}' },
    { label: '∑', title: 'Tổng sigma', cmdTex: '\\sum_{i=1}^{n} #0', rawTex: '\\sum_{i=1}^{n} a_i' },
    { label: '±', title: 'Cộng trừ', cmdTex: '\\pm ', rawTex: '\\pm' },
    { label: '≤', title: 'Nhỏ hơn hoặc bằng', cmdTex: '\\le ', rawTex: '\\le' },
    { label: '≥', title: 'Lớn hơn hoặc bằng', cmdTex: '\\ge ', rawTex: '\\ge' },
    { label: '≠', title: 'Khác', cmdTex: '\\ne ', rawTex: '\\ne' },
    { label: '∞', title: 'Vô cực', cmdTex: '\\infty', rawTex: '\\infty' },
  ],
  geo_chem: [
    { label: 'AB⃗', title: 'Vectơ', cmdTex: '\\overrightarrow{#0}', rawTex: '\\overrightarrow{AB}' },
    { label: 'ÂBC', title: 'Góc hình học', cmdTex: '\\widehat{#0}', rawTex: '\\widehat{ABC}' },
    { label: '90°', title: 'Độ', cmdTex: '^{\\circ}', rawTex: '90^{\\circ}' },
    { label: '⊥', title: 'Vuông góc', cmdTex: '\\perp ', rawTex: '\\perp' },
    { label: '∥', title: 'Song song', cmdTex: '\\parallel ', rawTex: '\\parallel' },
    { label: '△', title: 'Tam giác', cmdTex: '\\triangle ', rawTex: '\\triangle ABC' },
    {
      label: '—t°→',
      title: 'Mũi tên phản ứng hoá học có điều kiện',
      cmdTex: '\\xrightarrow{#0}',
      rawTex: '\\xrightarrow{t^{\\circ}}',
    },
    {
      label: '⇌',
      title: 'Phản ứng thuận nghịch',
      cmdTex: '\\rightleftharpoons ',
      rawTex: '\\rightleftharpoons',
    },
    { label: '↓', title: 'Kết tủa', cmdTex: '\\downarrow ', rawTex: '\\downarrow' },
    { label: '↑', title: 'Chất khí bay hơi', cmdTex: '\\uparrow ', rawTex: '\\uparrow' },
    {
      label: 'H₂SO₄',
      title: 'Mẫu công thức phân tử hoá học',
      cmdTex: '\\text{H}_2\\text{SO}_4',
      rawTex: '\\text{H}_2\\text{SO}_4',
    },
  ],
};

type MathTab = 'visual' | 'describe' | 'image';

/**
 * Jenni-grade Formula Popover for a `span.doc-math` in the document.
 * Supports 3 clean modes:
 * 1. `(x) Công thức`: MathLive visual field + cursor-aware STEM palette (Toán / Hình & Hóa) + live LaTeX source
 * 2. `✦ Mô tả`: Vietnamese natural-language description -> LaTeX
 * 3. `🖼 Ảnh chụp`: Paste/upload formula screenshot -> LaTeX
 */
export function MathPopover({
  target,
  onSave,
  onDelete,
  onClose,
}: {
  target: MathTarget;
  onSave: (latex: string, display: boolean) => void;
  onDelete: () => void;
  onClose: (currentLatex?: string, currentDisplay?: boolean) => void;
}) {
  const popoverRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<MathField | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<MathTab>('visual');
  const [paletteGroup, setPaletteGroup] = useState<SnippetGroup>('algebra');
  const [value, setValue] = useState(target.latex);
  const [display, setDisplay] = useState(target.display);
  const [ready, setReady] = useState(false);

  const [descPrompt, setDescPrompt] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');

  // Register the custom element once, on the client.
  useEffect(() => {
    let cancelled = false;
    void import('mathlive').then((MathLive) => {
      const base = process.env.NEXT_PUBLIC_BASE_PATH ?? '';
      MathLive.MathfieldElement.fontsDirectory = `${base}/mathlive-fonts`;
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Mount MathLive inside hostRef while visual tab is active.
  useEffect(() => {
    if (tab !== 'visual' || !ready || !hostRef.current) return;
    const field = document.createElement('math-field') as MathField;
    field.value = value;
    field.style.display = 'block';
    field.style.width = '100%';
    field.style.fontSize = '1.15rem';
    field.style.padding = '8px 10px';
    field.style.borderRadius = '4px';
    field.style.background = 'var(--color-surface)';
    field.style.color = 'var(--color-ink)';
    field.style.outline = 'none';
    field.addEventListener('input', () => setValue(field.value));
    hostRef.current.appendChild(field);
    fieldRef.current = field;
    requestAnimationFrame(() => field.focus());

    return () => {
      field.remove();
      fieldRef.current = null;
    };
    // Intentionally mount once per tab activation so typing doesn't recreate math-field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, tab]);

  // Keep MathLive synchronized when external state (snippets/AI/raw input) updates value.
  useEffect(() => {
    const field = fieldRef.current;
    if (!field || field.value === value) return;
    field.setValue(value, { silenceNotifications: true });
  }, [value, display]);

  const insertPaletteSnippet = (cmdTex: string, rawTex: string) => {
    const field = fieldRef.current;
    if (field && tab === 'visual') {
      field.focus();
      const inserted = field.executeCommand(['insert', cmdTex]);
      if (inserted) {
        setValue(field.value);
        return;
      }
    }
    setValue((prev) => (prev ? `${prev} ${rawTex}` : rawTex));
  };

  const cancelOrDismiss = useCallback(
    (commitIfTyped: boolean) => {
      if (commitIfTyped && target.isNew && value.trim()) {
        onSave(value, display);
        return;
      }
      onClose('', display);
    },
    [display, onClose, onSave, target.isNew, value],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        cancelOrDismiss(false);
      }
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onSave(value, display);
      }
    };
    const onDown = (e: MouseEvent) => {
      const node = e.target as Node | null;
      if (!node) return;
      if (popoverRef.current?.contains(node)) return;
      if (target.el.contains(node)) return;
      if ((node as HTMLElement).closest?.('math-field, math-virtual-keyboard')) return;
      cancelOrDismiss(true);
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('mousedown', onDown, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('mousedown', onDown, true);
    };
  }, [cancelOrDismiss, onSave, value, display, target.el]);

  const convertDescription = async () => {
    if (!descPrompt.trim() || aiBusy) return;
    setAiBusy(true);
    setAiError('');
    try {
      const res = await fetch(basePath('/api/editor/inline-ai'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'latex', prompt: descPrompt.trim() }),
      });
      const json = (await res.json()) as { latex?: string; display?: boolean; error?: string };
      if (!res.ok || !json.latex) throw new Error(json.error ?? 'Không chuyển được sang LaTeX.');
      setValue(json.latex);
      if (typeof json.display === 'boolean') setDisplay(json.display);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Lỗi chuyển đổi công thức.');
    } finally {
      setAiBusy(false);
    }
  };

  const convertImageFile = async (file: File) => {
    if (!file.type.startsWith('image/') || aiBusy) return;
    setAiBusy(true);
    setAiError('');
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result ?? ''));
        reader.onerror = () => reject(new Error('Không đọc được ảnh công thức.'));
        reader.readAsDataURL(file);
      });
      const comma = dataUrl.indexOf(',');
      const base64 = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
      const res = await fetch(basePath('/api/editor/inline-ai'), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          kind: 'latex',
          image: { data: base64, mimeType: file.type || 'image/png' },
        }),
      });
      const json = (await res.json()) as { latex?: string; display?: boolean; error?: string };
      if (!res.ok || !json.latex) throw new Error(json.error ?? 'Không đọc được công thức từ ảnh.');
      setValue(json.latex);
      if (typeof json.display === 'boolean') setDisplay(json.display);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Lỗi đọc ảnh công thức.');
    } finally {
      setAiBusy(false);
    }
  };

  const previewHtml = useMemo(() => {
    if (!value.trim()) return '';
    return renderMath(value, display);
  }, [value, display]);

  return (
    <div
      ref={popoverRef}
      data-math-popover=""
      style={{
        position: 'fixed',
        top: Math.max(56, Math.min(target.top, window.innerHeight - 360)),
        left: Math.max(12, Math.min(target.left, window.innerWidth - 432)),
        width: 416,
      }}
      className="no-print z-50 max-w-[calc(100vw-1.5rem)] rounded-lg border border-line-strong bg-surface p-3 shadow-[var(--shadow-lg)]"
      onMouseDown={(e) => e.stopPropagation()}
    >
      {/* Top Jenni Tab Bar + Inline/Block Switch */}
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex flex-1 gap-0.5 rounded-md bg-surface-2 p-0.5">
          {(
            [
              { id: 'visual', label: '(x) Công thức' },
              { id: 'describe', label: '✦ Mô tả' },
              { id: 'image', label: '🖼 Ảnh chụp' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              data-math-tab={item.id}
              aria-pressed={tab === item.id}
              onClick={() => {
                setTab(item.id);
                setAiError('');
              }}
              className={cn(
                'flex-1 rounded-sm px-2 py-1 text-[11.5px] font-medium transition-colors',
                tab === item.id
                  ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                  : 'text-ink-3 hover:text-ink',
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex shrink-0 gap-0.5 rounded-md border border-line bg-surface-2 p-0.5">
          <button
            type="button"
            onClick={() => setDisplay(false)}
            className={cn(
              'rounded-sm px-2 py-0.5 text-[11px] font-medium transition-colors',
              !display ? 'bg-accent text-white' : 'text-ink-3 hover:text-ink',
            )}
          >
            Trong dòng
          </button>
          <button
            type="button"
            onClick={() => setDisplay(true)}
            className={cn(
              'rounded-sm px-2 py-0.5 text-[11px] font-medium transition-colors',
              display ? 'bg-accent text-white' : 'text-ink-3 hover:text-ink',
            )}
          >
            Riêng dòng
          </button>
        </div>
      </div>

      {tab === 'visual' && (
        <div className="space-y-2">
          {/* MathLive visual canvas (kept strictly inside bordered parent box) */}
          <div
            ref={hostRef}
            className="relative min-h-[50px] overflow-hidden rounded-md border border-line-strong bg-surface focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/15 [&>math-field]:min-h-[46px]"
          />

          {/* Symbol Palette Category Switcher */}
          <div className="rounded-md border border-line bg-surface-2 p-2">
            <div className="mb-1.5 flex items-center justify-between">
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setPaletteGroup('algebra')}
                  className={cn(
                    'rounded-sm px-2 py-0.5 text-[11px] font-medium transition-colors',
                    paletteGroup === 'algebra'
                      ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                      : 'text-ink-3 hover:text-ink',
                  )}
                >
                  Đại số &amp; Giải tích
                </button>
                <button
                  type="button"
                  onClick={() => setPaletteGroup('geo_chem')}
                  className={cn(
                    'rounded-sm px-2 py-0.5 text-[11px] font-medium transition-colors',
                    paletteGroup === 'geo_chem'
                      ? 'bg-surface text-ink shadow-[var(--shadow-xs)]'
                      : 'text-ink-3 hover:text-ink',
                  )}
                >
                  Hình học &amp; Hoá học
                </button>
              </div>
              <span className="text-[10.5px] text-ink-4">Chèn tại con trỏ</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {MATH_PALETTE[paletteGroup].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  title={s.title}
                  onClick={() => insertPaletteSnippet(s.cmdTex, s.rawTex)}
                  className="h-6 min-w-7 rounded-sm border border-line bg-surface px-1.5 text-[11.5px] font-medium text-ink-2 transition-colors hover:border-accent/50 hover:bg-accent-soft hover:text-accent"
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          {/* Direct LaTeX Code Input */}
          <div className="flex items-center gap-1.5 rounded-md border border-line bg-surface-2 px-2.5 py-1 focus-within:border-accent focus-within:bg-surface">
            <span className="shrink-0 font-mono text-[10.5px] font-semibold text-ink-4">TeX</span>
            <input
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  onSave(value, display);
                }
              }}
              aria-label="Mã LaTeX"
              placeholder="Nhập hoặc dán mã LaTeX (VD: \frac{-b \pm \sqrt{\Delta}}{2a})…"
              className="h-6 min-w-0 flex-1 bg-transparent font-mono text-[12px] text-ink outline-none placeholder:text-ink-4"
            />
          </div>
        </div>
      )}

      {tab === 'describe' && (
        <div className="space-y-2">
          <div className="flex gap-1.5">
            <input
              value={descPrompt}
              onChange={(e) => setDescPrompt(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  void convertDescription();
                }
              }}
              aria-label="Mô tả công thức bằng tiếng Việt"
              placeholder="VD: tích phân từ 0 đến 1 của x bình phương…"
              className="h-8 min-w-0 flex-1 rounded-md border border-line bg-surface-2 px-2.5 text-[12.5px] text-ink outline-none focus:border-accent focus:bg-surface"
              autoFocus
            />
            <button
              type="button"
              disabled={!descPrompt.trim() || aiBusy}
              onClick={() => void convertDescription()}
              className="inline-flex h-8 shrink-0 items-center gap-1 rounded-md bg-accent px-2.5 text-[12px] font-semibold text-white hover:bg-accent-hover disabled:opacity-45"
            >
              {aiBusy ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden />
              ) : (
                <Sparkles className="size-3.5" aria-hidden />
              )}
              Tạo LaTeX
            </button>
          </div>
          <div className="flex min-h-[60px] items-center justify-center rounded-md border border-line bg-surface-2 px-3 py-2.5 text-center">
            {previewHtml ? (
              <div
                className="text-[15px] text-ink"
                dangerouslySetInnerHTML={{ __html: previewHtml }}
              />
            ) : (
              <span className="text-[12px] text-ink-4">Xem trước công thức KaTeX sẽ hiện tại đây</span>
            )}
          </div>
        </div>
      )}

      {tab === 'image' && (
        <div className="space-y-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = '';
              if (f) void convertImageFile(f);
            }}
          />
          <div
            tabIndex={0}
            onPaste={(e) => {
              const img = Array.from(e.clipboardData?.files ?? []).find((f) =>
                f.type.startsWith('image/'),
              );
              if (img) {
                e.preventDefault();
                void convertImageFile(img);
              }
            }}
            className="flex flex-col items-center justify-center gap-1.5 rounded-md border border-dashed border-line-strong bg-surface-2 px-3 py-4 text-center outline-none focus:border-accent"
          >
            <ImageIcon className="size-5 text-ink-3" aria-hidden />
            <p className="text-[12px] text-ink-2">
              Dán ảnh chụp công thức (Ctrl+V) hoặc chọn tệp từ máy
            </p>
            <button
              type="button"
              disabled={aiBusy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-line bg-surface px-2.5 text-[11.5px] font-medium text-ink hover:bg-surface-3 disabled:opacity-50"
            >
              {aiBusy ? <Loader2 className="size-3.5 animate-spin" /> : <Upload className="size-3.5" />}
              Chọn ảnh công thức
            </button>
          </div>
          {previewHtml ? (
            <div
              className="flex min-h-[52px] items-center justify-center rounded-md border border-line bg-surface-2 p-2.5 text-center text-[15px] text-ink"
              dangerouslySetInnerHTML={{ __html: previewHtml }}
            />
          ) : null}
        </div>
      )}

      {aiError ? <p className="mt-2 text-[11.5px] text-danger">{aiError}</p> : null}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-line pt-2.5">
        <div className="flex items-center gap-2">
          {!target.isNew ? (
            <button
              type="button"
              onClick={onDelete}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-danger/30 px-2 text-xs font-medium text-danger hover:bg-danger-soft"
            >
              <Trash2 aria-hidden className="size-3.5" />
              Xoá
            </button>
          ) : (
            <span className="text-[11px] text-ink-4">
              <kbd className="rounded-sm border border-line bg-surface-2 px-1 py-0.5 font-mono text-[10px]">
                Esc
              </kbd>{' '}
              để đóng
            </span>
          )}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => cancelOrDismiss(false)}
            className="inline-flex h-7 items-center gap-1 rounded-md border border-line px-2.5 text-xs font-medium text-ink-2 hover:bg-surface-3"
          >
            <X aria-hidden className="size-3.5" />
            Huỷ
          </button>
          <button
            type="button"
            onClick={() => onSave(value, display)}
            className="inline-flex h-7 items-center gap-1 rounded-md bg-accent px-3 text-xs font-semibold text-white hover:bg-accent-hover"
          >
            <Check aria-hidden className="size-3.5" />
            Lưu
          </button>
        </div>
      </div>
    </div>
  );
}
