'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Maximize2,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { cn } from '@/lib/utils';

type AlignMode = 'left' | 'center' | 'right';

type PaddingState = {
  padT: number;
  padR: number;
  padB: number;
  padL: number;
};

function clampPad(val: number): number {
  return Number.isFinite(val) ? Math.max(-48, Math.min(80, Math.round(val))) : 0;
}

function readFigureState(fig: HTMLElement): {
  scale: number;
  rotate: number;
  align: AlignMode;
  hasSpec: boolean;
} & PaddingState {
  const scaleRaw = Number(fig.getAttribute('data-fig-scale'));
  const rotateRaw = Number(fig.getAttribute('data-fig-rotate'));
  const alignRaw = fig.getAttribute('data-fig-align');
  return {
    scale: Number.isFinite(scaleRaw) && scaleRaw >= 25 && scaleRaw <= 200 ? Math.round(scaleRaw) : 100,
    rotate: Number.isFinite(rotateRaw) ? ((Math.round(rotateRaw) % 360) + 360) % 360 : 0,
    align: alignRaw === 'left' || alignRaw === 'right' ? alignRaw : 'center',
    hasSpec: fig.hasAttribute('data-figure'),
    padT: clampPad(Number(fig.getAttribute('data-fig-pad-t'))),
    padR: clampPad(Number(fig.getAttribute('data-fig-pad-r'))),
    padB: clampPad(Number(fig.getAttribute('data-fig-pad-b'))),
    padL: clampPad(Number(fig.getAttribute('data-fig-pad-l'))),
  };
}

function resolveBaseWidth(fig: HTMLElement, media: HTMLElement, pageZoom: number): number {
  const stored = Number(fig.getAttribute('data-fig-base-width'));
  if (Number.isFinite(stored) && stored >= 40 && stored <= 2000) {
    return stored;
  }

  const zoomScale = Math.max(0.25, pageZoom / 100);
  const inlineW = media.style.width?.trim() ?? '';
  const attrW = Number(media.getAttribute('width'));
  const renderedW = media.getBoundingClientRect().width / zoomScale;

  let base = 0;
  if (inlineW.endsWith('px')) {
    const px = parseFloat(inlineW);
    const prevScale = Number(fig.getAttribute('data-fig-scale'));
    const factor = Number.isFinite(prevScale) && prevScale >= 25 ? prevScale / 100 : 1;
    if (Number.isFinite(px) && px > 0) base = px / factor;
  } else if (!inlineW.endsWith('%')) {
    // Unscaled figure: current rendered width (or intrinsic width attribute) IS 100%
    if (Number.isFinite(renderedW) && renderedW >= 40) {
      base = renderedW;
    } else if (Number.isFinite(attrW) && attrW >= 40) {
      base = attrW;
    }
  } else {
    // Legacy percentage width: normalize to current rendered width / scale
    const prevScale = Number(fig.getAttribute('data-fig-scale'));
    const factor = Number.isFinite(prevScale) && prevScale >= 25 ? prevScale / 100 : 1;
    if (Number.isFinite(renderedW) && renderedW >= 40) {
      base = renderedW / factor;
    }
  }

  if (!Number.isFinite(base) || base < 40) {
    base = Number.isFinite(attrW) && attrW >= 40 ? attrW : 320;
  }

  const rounded = Math.round(base);
  fig.setAttribute('data-fig-base-width', String(rounded));
  return rounded;
}

function applyFigureTransform(
  fig: HTMLElement,
  next: { scale: number; rotate: number; align: AlignMode } & PaddingState,
  pageZoom: number,
) {
  const scale = Math.max(25, Math.min(200, Math.round(next.scale)));
  const rotate = ((Math.round(next.rotate) % 360) + 360) % 360;
  const align = next.align;
  const padT = clampPad(next.padT);
  const padR = clampPad(next.padR);
  const padB = clampPad(next.padB);
  const padL = clampPad(next.padL);

  fig.setAttribute('data-fig-scale', String(scale));
  fig.setAttribute('data-fig-rotate', String(rotate));
  fig.setAttribute('data-fig-align', align);
  fig.setAttribute('data-fig-pad-t', String(padT));
  fig.setAttribute('data-fig-pad-r', String(padR));
  fig.setAttribute('data-fig-pad-b', String(padB));
  fig.setAttribute('data-fig-pad-l', String(padL));

  fig.style.textAlign = align;
  fig.style.padding = '';

  const media = fig.querySelector<HTMLElement>('svg, img');
  if (media) {
    const baseWidth = resolveBaseWidth(fig, media, pageZoom);
    const targetPx = Math.max(40, Math.round(baseWidth * (scale / 100)));
    media.style.width = `${targetPx}px`;
    media.style.maxWidth = '100%';
    media.style.height = 'auto';
    media.style.display = 'inline-block';
    media.style.transformOrigin = 'center center';
    media.style.transform = rotate !== 0 ? `rotate(${rotate}deg)` : '';
    // Add breathing room when rotated so the drawing never overlaps figcaption ("Hình 1")
    const rad = (rotate * Math.PI) / 180;
    const extraPad = rotate !== 0 ? Math.round(Math.abs(Math.sin(rad)) * 28) : 0;
    const mT = padT + extraPad;
    const mB = padB + extraPad;
    media.style.margin =
      mT !== 0 || padR !== 0 || mB !== 0 || padL !== 0
        ? `${mT}px ${padR}px ${mB}px ${padL}px`
        : '';
  }
}

export function FigureInspectorOverlay({
  surfaceRef,
  sheetRef,
  zoom,
  selectedFigure,
  onClearSelection,
  onEditSpec,
  onCommitChange,
  onBeforeMutate,
}: {
  surfaceRef: RefObject<HTMLDivElement | null>;
  sheetRef: RefObject<HTMLDivElement | null>;
  zoom: number;
  selectedFigure: HTMLElement | null;
  onClearSelection: () => void;
  onEditSpec?: (fig: HTMLElement) => void;
  onCommitChange: () => void;
  onBeforeMutate: () => void;
}) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ top: number; left: number; width: number; height: number } | null>(null);
  const [paddingOpen, setPaddingOpen] = useState(false);
  const [state, setState] = useState<
    ({
      scale: number;
      rotate: number;
      align: AlignMode;
      hasSpec: boolean;
    } & PaddingState) | null
  >(null);

  const measure = useCallback(() => {
    const sheet = sheetRef.current;
    if (!sheet || !selectedFigure || !selectedFigure.isConnected || !surfaceRef.current?.contains(selectedFigure)) {
      setBox(null);
      setState(null);
      return;
    }
    const scale = Math.max(0.25, zoom / 100);
    const sheetRect = sheet.getBoundingClientRect();
    const media = selectedFigure.querySelector<HTMLElement>('svg, img') ?? selectedFigure;
    const rect = media.getBoundingClientRect();
    setBox({
      top: (rect.top - sheetRect.top) / scale,
      left: (rect.left - sheetRect.left) / scale,
      width: Math.max(40, rect.width / scale),
      height: Math.max(32, rect.height / scale),
    });
    setState(readFigureState(selectedFigure));
  }, [selectedFigure, sheetRef, surfaceRef, zoom]);

  useEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    if (!selectedFigure) return;
    const onDown = (e: MouseEvent) => {
      const node = e.target as Node | null;
      if (!node) return;
      if (overlayRef.current?.contains(node)) return;
      if (selectedFigure.contains(node)) return;
      onClearSelection();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClearSelection();
    };
    let rafId: number | null = null;
    const scheduleMeasure = () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        measure();
      });
    };

    const surface = surfaceRef.current;
    const mo = surface
      ? new MutationObserver(scheduleMeasure)
      : null;
    mo?.observe(surface!, { childList: true, attributes: true, subtree: true });

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleMeasure) : null;
    if (surface) ro?.observe(surface);
    ro?.observe(selectedFigure);

    window.addEventListener('resize', scheduleMeasure);
    document.addEventListener('mousedown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
      mo?.disconnect();
      ro?.disconnect();
      window.removeEventListener('resize', scheduleMeasure);
      document.removeEventListener('mousedown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [measure, onClearSelection, selectedFigure, surfaceRef]);

  if (!selectedFigure || !box || !state) return null;

  const updateTransform = (
    patch: Partial<{ scale: number; rotate: number; align: AlignMode } & PaddingState>,
  ) => {
    onBeforeMutate();
    const next = {
      scale: patch.scale ?? state.scale,
      rotate: patch.rotate ?? state.rotate,
      align: patch.align ?? state.align,
      padT: patch.padT ?? state.padT,
      padR: patch.padR ?? state.padR,
      padB: patch.padB ?? state.padB,
      padL: patch.padL ?? state.padL,
    };
    applyFigureTransform(selectedFigure, next, zoom);
    setState((prev) => (prev ? { ...prev, ...next } : prev));
    requestAnimationFrame(() => {
      measure();
      onCommitChange();
    });
  };

  const startResizeDrag = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const startScale = state.scale;
    const startWidth = box.width;
    const zoomScale = Math.max(0.25, zoom / 100);
    let mutated = false;

    const onMove = (ev: MouseEvent) => {
      const dx = (ev.clientX - startX) / zoomScale;
      if (!mutated && Math.abs(dx) < 3) return;
      if (!mutated) {
        onBeforeMutate();
        mutated = true;
      }
      const ratio = (startWidth + dx) / Math.max(40, startWidth);
      const nextScale = Math.max(25, Math.min(200, Math.round(startScale * ratio)));
      applyFigureTransform(
        selectedFigure,
        {
          scale: nextScale,
          rotate: state.rotate,
          align: state.align,
          padT: state.padT,
          padR: state.padR,
          padB: state.padB,
          padL: state.padL,
        },
        zoom,
      );
      setState((prev) => (prev ? { ...prev, scale: nextScale } : prev));
      measure();
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (mutated) {
        measure();
        onCommitChange();
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleDelete = () => {
    onBeforeMutate();
    selectedFigure.remove();
    onClearSelection();
    onCommitChange();
  };

  return (
    <div
      ref={overlayRef}
      data-figure-inspector=""
      className="no-print pointer-events-none absolute z-30"
      style={{
        top: box.top - 4,
        left: box.left - 4,
        width: box.width + 8,
        height: box.height + 8,
      }}
    >
      {/* Crisp sub-box outline around the selected figure */}
      <div className="h-full w-full rounded-sm border-2 border-accent bg-accent/5" />

      {/* Bottom-right drag-to-resize handle */}
      <button
        type="button"
        aria-label="Kéo để phóng to hoặc thu nhỏ hình"
        title="Kéo để phóng to / thu nhỏ hình"
        onMouseDown={startResizeDrag}
        className="pointer-events-auto absolute -right-1.5 -bottom-1.5 size-3.5 cursor-nwse-resize rounded-sm border-2 border-accent bg-surface shadow-[var(--shadow-xs)]"
      />

      {/* Floating Figure Toolbar */}
      <div
        role="toolbar"
        aria-label="Tuỳ chỉnh kích thước và góc xoay hình"
        onMouseDown={(e) => e.preventDefault()}
        className="pointer-events-auto absolute -top-10 left-1/2 flex -translate-x-1/2 items-center gap-0.5 rounded-md border border-line-strong bg-surface px-1.5 py-1 whitespace-nowrap shadow-[var(--shadow-md)]"
      >
        <button
          type="button"
          title="Thu nhỏ (-10%)"
          aria-label="Thu nhỏ hình"
          onClick={() => updateTransform({ scale: state.scale - 10 })}
          className="grid size-6 place-items-center rounded-sm text-ink-2 hover:bg-surface-2 hover:text-ink"
        >
          <ZoomOut className="size-3.5" />
        </button>
        <span className="min-w-[36px] text-center text-[11px] font-semibold text-ink tabular-nums">
          {state.scale}%
        </span>
        <button
          type="button"
          title="Phóng to (+10%)"
          aria-label="Phóng to hình"
          onClick={() => updateTransform({ scale: state.scale + 10 })}
          className="grid size-6 place-items-center rounded-sm text-ink-2 hover:bg-surface-2 hover:text-ink"
        >
          <ZoomIn className="size-3.5" />
        </button>

        <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />

        <button
          type="button"
          title="Xoay trái 15°"
          aria-label="Xoay trái 15 độ"
          onClick={() => updateTransform({ rotate: state.rotate - 15 })}
          className="grid size-6 place-items-center rounded-sm text-ink-2 hover:bg-surface-2 hover:text-ink"
        >
          <RotateCcw className="size-3.5" />
        </button>
        <button
          type="button"
          title="Xoay phải 15°"
          aria-label="Xoay phải 15 độ"
          onClick={() => updateTransform({ rotate: state.rotate + 15 })}
          className="grid size-6 place-items-center rounded-sm text-ink-2 hover:bg-surface-2 hover:text-ink"
        >
          <RotateCw className="size-3.5" />
        </button>
        {state.rotate !== 0 ? (
          <button
            type="button"
            title="Đặt lại góc xoay 0°"
            onClick={() => updateTransform({ rotate: 0 })}
            className="rounded-sm px-1 text-[10.5px] font-medium text-accent hover:bg-accent-soft"
          >
            {state.rotate}°
          </button>
        ) : null}

        <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />

        {(
          [
            { id: 'left', icon: AlignLeft, label: 'Căn trái' },
            { id: 'center', icon: AlignCenter, label: 'Căn giữa' },
            { id: 'right', icon: AlignRight, label: 'Căn phải' },
          ] as const
        ).map((a) => {
          const Icon = a.icon;
          return (
            <button
              key={a.id}
              type="button"
              title={a.label}
              aria-label={a.label}
              onClick={() => updateTransform({ align: a.id })}
              className={cn(
                'grid size-6 place-items-center rounded-sm transition-colors',
                state.align === a.id
                  ? 'bg-accent-soft text-accent'
                  : 'text-ink-3 hover:bg-surface-2 hover:text-ink',
              )}
            >
              <Icon className="size-3.5" />
            </button>
          );
        })}

        <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />

        <button
          type="button"
          title="Chỉnh lề / padding trên dưới trái phải"
          aria-label="Chỉnh padding hình"
          onClick={() => setPaddingOpen((v) => !v)}
          className={cn(
            'inline-flex h-6 items-center gap-1 rounded-sm px-1.5 text-[11px] font-medium transition-colors',
            paddingOpen || state.padT !== 0 || state.padR !== 0 || state.padB !== 0 || state.padL !== 0
              ? 'bg-accent-soft text-accent'
              : 'text-ink-2 hover:bg-surface-2 hover:text-ink',
          )}
        >
          <Maximize2 className="size-3" />
          <span>Lề</span>
        </button>

        {state.hasSpec && onEditSpec ? (
          <>
            <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />
            <button
              type="button"
              title="Chỉnh thông số hình"
              onClick={() => onEditSpec(selectedFigure)}
              className="inline-flex h-6 items-center gap-1 rounded-sm px-1.5 text-[11px] font-medium text-accent hover:bg-accent-soft"
            >
              <SlidersHorizontal className="size-3" />
              <span>Thông số</span>
            </button>
          </>
        ) : null}

        <span className="mx-0.5 h-4 w-px bg-line" aria-hidden />
        <button
          type="button"
          title="Xoá hình này"
          aria-label="Xoá hình"
          onClick={handleDelete}
          className="grid size-6 place-items-center rounded-sm text-ink-3 hover:bg-danger-soft hover:text-danger"
        >
          <Trash2 className="size-3.5" />
        </button>
      </div>

      {paddingOpen ? (
        <div
          onMouseDown={(e) => e.preventDefault()}
          className="pointer-events-auto absolute -top-[146px] left-1/2 w-[236px] -translate-x-1/2 rounded-lg border border-line-strong bg-surface p-2.5 shadow-[var(--shadow-md)]"
        >
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-semibold text-ink">Khoảng đệm (Padding px)</span>
            <button
              type="button"
              onClick={() => updateTransform({ padT: 0, padR: 0, padB: 0, padL: 0 })}
              className="text-[10.5px] font-medium text-accent hover:underline"
            >
              Đặt lại 0
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                { key: 'padT', label: 'Trên', val: state.padT },
                { key: 'padB', label: 'Dưới', val: state.padB },
                { key: 'padL', label: 'Trái', val: state.padL },
                { key: 'padR', label: 'Phải', val: state.padR },
              ] as const
            ).map((item) => (
              <div
                key={item.key}
                className="flex items-center justify-between rounded border border-line bg-surface-2 px-1.5 py-1 text-[11px]"
              >
                <span className="font-medium text-ink-2">{item.label}</span>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    aria-label={`Giảm padding ${item.label}`}
                    onClick={() => updateTransform({ [item.key]: item.val - 4 })}
                    className="grid size-5 place-items-center rounded text-ink-2 hover:bg-surface-3 hover:text-ink"
                  >
                    <Minus className="size-3" />
                  </button>
                  <span className="min-w-[24px] text-center font-mono text-[11px] font-semibold tabular-nums text-ink">
                    {item.val}
                  </span>
                  <button
                    type="button"
                    aria-label={`Tăng padding ${item.label}`}
                    onClick={() => updateTransform({ [item.key]: item.val + 4 })}
                    className="grid size-5 place-items-center rounded text-ink-2 hover:bg-surface-3 hover:text-ink"
                  >
                    <Plus className="size-3" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
