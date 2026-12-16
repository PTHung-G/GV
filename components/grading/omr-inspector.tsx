'use client';

/**
 * Shows what the reader actually saw on one scanned page.
 *
 * A teacher who suspects a wrong mark needs more than a final score: they need
 * to know whether the machine locked onto the four corners, which bubbles it
 * sampled, and how dark each one looked. Everything drawn here comes from
 * `inspectSheet`, the same code that produced the grade, so a green bubble here
 * is exactly the bubble that earned the point.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import { inspectSheet, type SheetInspection } from '@/lib/grading/omr';
import type { SheetTemplate } from '@/lib/grading/sheet-template';

export type OmrInspectorPage = {
  id: string;
  url: string;
  label: string;
};

type Props = {
  imageUrl: string;
  template: SheetTemplate;
  title: string;
  onClose: () => void;
  pages?: OmrInspectorPage[];
  activePageIndex?: number;
  onSelectPage?: (index: number) => void;
  onChangeAnswer?: (questionNo: number, next: string) => void;
};

const MAX_EDGE = 3000;
const GREEN = 'var(--color-ok)';
const RED = 'var(--color-danger)';

export function OmrInspector({
  imageUrl,
  template,
  title,
  onClose,
  pages,
  activePageIndex = 0,
  onSelectPage,
  onChangeAnswer,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [result, setResult] = useState<SheetInspection | null>(null);
  const [error, setError] = useState('');
  const [showMarks, setShowMarks] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [contrast, setContrast] = useState(100);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    setResult(null);
    setError('');
    const image = new Image();
    image.decoding = 'async';
    image.src = imageUrl;

    image
      .decode()
      .then(() => {
        if (cancelled) return;
        const canvas = canvasRef.current;
        if (!canvas) return;
        const longest = Math.max(image.naturalWidth, image.naturalHeight, 1);
        const scale = longest > MAX_EDGE ? MAX_EDGE / longest : 1;
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d', { willReadFrequently: true });
        if (!context) throw new Error('no 2d context');
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
        const inspection = inspectSheet(
          { width: pixels.width, height: pixels.height, data: pixels.data },
          template,
        );
        if (!cancelled) setResult(inspection);
      })
      .catch(() => {
        if (!cancelled) setError('Không mở được ảnh trang này.');
      });

    return () => {
      cancelled = true;
    };
  }, [imageUrl, template]);

  const picked = useMemo(() => {
    const map = new Map<number, string | null>();
    for (const answer of result?.answers ?? []) map.set(answer.q, answer.picked);
    return map;
  }, [result]);

  const markedCount = useMemo(
    () => (result?.answers ?? []).filter((answer) => answer.picked).length,
    [result],
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-3" role="dialog" aria-modal>
      <div className="flex h-full max-h-[92vh] w-full max-w-[1180px] flex-col overflow-hidden rounded-lg border border-line bg-surface shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <div>
            <p className="text-[14px] font-semibold text-ink">Máy đọc được gì trên trang này</p>
            <p className="text-[12px] text-ink-3">{title}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-md p-1.5 text-ink-3 hover:bg-surface-3"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="grid flex-1 grid-cols-1 gap-4 overflow-hidden p-4 md:grid-cols-[minmax(0,1fr)_320px]">
          <div className="flex min-h-0 flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1.5 rounded-md border border-line bg-surface-2 px-2.5 py-1.5 text-[12px]">
              {pages && pages.length > 1 && onSelectPage ? (
                <div className="mr-2 flex items-center gap-1">
                  {pages.map((p, idx) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => onSelectPage(idx)}
                      className={
                        idx === activePageIndex
                          ? 'rounded-sm bg-accent px-2 py-0.5 font-medium text-white'
                          : 'rounded-sm border border-line bg-surface px-2 py-0.5 text-ink-2 hover:bg-surface-3'
                      }
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              ) : null}
              <button
                type="button"
                aria-label="Thu nhỏ"
                onClick={() => setZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                className="grid size-7 place-items-center rounded-sm border border-line bg-surface text-ink hover:bg-surface-3"
              >
                <ZoomOut className="size-3.5" />
              </button>
              <span className="w-11 text-center font-mono text-[11.5px] tabular-nums text-ink-2">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Phóng to"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                className="grid size-7 place-items-center rounded-sm border border-line bg-surface text-ink hover:bg-surface-3"
              >
                <ZoomIn className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="inline-flex h-7 items-center gap-1 rounded-sm border border-line bg-surface px-2 text-ink hover:bg-surface-3"
              >
                <RotateCw className="size-3" />
                Xoay
              </button>
              <label className="ml-auto flex items-center gap-1.5 text-[11.5px] text-ink-3">
                Tương phản
                <input
                  type="range"
                  min={80}
                  max={200}
                  step={10}
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-20 accent-accent"
                />
                <span className="w-9 font-mono tabular-nums">{contrast}%</span>
              </label>
            </div>
            <div className="relative flex min-h-0 flex-1 overflow-auto rounded-md bg-surface-3 p-3">
              <div
                className="relative m-auto inline-block shrink-0 transition-transform"
                style={{
                  transform: rotation ? `rotate(${rotation}deg)` : undefined,
                  filter: contrast !== 100 ? `contrast(${contrast}%)` : undefined,
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl}
                  alt="Trang bài làm"
                  style={{ height: `${Math.round(64 * zoom)}vh`, width: 'auto', maxWidth: 'none' }}
                  className="block rounded-sm"
                />
              {result && showMarks ? (
                <svg
                  className="pointer-events-none absolute inset-0 h-full w-full"
                  viewBox={`0 0 ${result.width} ${result.height}`}
                  preserveAspectRatio="none"
                >
                  {result.qrCorners ? (
                    <polygon
                      points={result.qrCorners.map((corner) => `${corner.x},${corner.y}`).join(' ')}
                      fill="none"
                      stroke="var(--color-warn)"
                      strokeWidth={3}
                      strokeDasharray="10 6"
                    />
                  ) : null}
                  {result.anchors?.map((anchor, index) => {
                    const substituted = result.substitutedCorners.includes(index);
                    return (
                      <rect
                        key={`anchor-${index}`}
                        x={anchor.x - 22}
                        y={anchor.y - 22}
                        width={44}
                        height={44}
                        fill={substituted ? 'rgba(217,115,13,0.18)' : 'rgba(15,123,108,0.18)'}
                        stroke={substituted ? 'var(--color-warn)' : GREEN}
                        strokeWidth={2.5}
                      />
                    );
                  })}
                  {result.sbdMarks.map((mark) => (
                    <circle
                      key={`sbd-${mark.column}-${mark.digit}`}
                      cx={mark.x}
                      cy={mark.y}
                      r={Math.max(mark.radius * 1.1, 4)}
                      fill={mark.picked ? 'rgba(15,123,108,0.5)' : 'none'}
                      stroke={mark.picked ? GREEN : 'rgba(35,131,226,0.55)'}
                      strokeWidth={1.6}
                    />
                  ))}
                  {result.marks.map((mark) => {
                    const choice = picked.get(mark.q) ?? null;
                    let isPicked = choice === mark.label;
                    let ambiguous =
                      (choice === null && mark.fill > 18) ||
                      (choice !== null && choice.length > 1 && choice.includes(mark.label)) ||
                      (choice !== null && choice !== mark.label && mark.fill > 24);
                    if (mark.label.includes(':')) {
                      const [prefix, sym] = mark.label.split(':');
                      const subIdx = 'abcd'.indexOf(prefix);
                      if (subIdx >= 0) {
                        const subChar = choice?.[subIdx];
                        isPicked = subChar === sym;
                        ambiguous = (!subChar || subChar === '?' || subChar === '!') && mark.fill > 22;
                      } else {
                        isPicked = mark.fill > 30 && choice !== null && !choice.includes('?');
                        ambiguous = (!choice || choice.includes('?')) && mark.fill > 24;
                      }
                    }
                    return (
                      <circle
                        key={`m-${mark.q}-${mark.label}`}
                        cx={mark.x}
                        cy={mark.y}
                        r={Math.max((mark.radius ?? 6) * 1.1, 4)}
                        fill={isPicked ? 'rgba(15,123,108,0.5)' : 'none'}
                        stroke={ambiguous ? RED : isPicked ? GREEN : 'rgba(35,131,226,0.5)'}
                        strokeWidth={isPicked || ambiguous ? 2.2 : 1.4}
                      />
                    );
                  })}
                </svg>
              ) : null}
              <canvas ref={canvasRef} className="hidden" />
              {!result && !error ? (
                <div className="absolute inset-0 flex items-center justify-center bg-surface/70">
                  <Loader2 className="size-5 animate-spin text-ink-3" />
                </div>
              ) : null}
              </div>
            </div>
          </div>

          <div className="flex min-h-0 flex-col gap-3 overflow-y-auto">
            {error ? <p className="text-[13px] text-danger">{error}</p> : null}

            {result?.anchorsSuspect ? (
              <div className="rounded-md border border-danger bg-danger-soft p-3 text-[12.5px] text-danger">
                <p className="font-semibold">Lớp phủ này sai — đừng tin điểm của trang.</p>
                <ul className="mt-1 space-y-0.5">
                  {result.anchorReasons.map((reason) => (
                    <li key={reason}>{reason}</li>
                  ))}
                </ul>
                <p className="mt-1 text-[12px] text-danger/80">
                  Trang đã được đánh dấu “cần xem lại”. Chụp lại tờ này (đủ 4 góc, đủ sáng, không chói) rồi
                  chấm lại.
                </p>
              </div>
            ) : null}

            <label className="flex items-center gap-2 text-[12.5px] text-ink-2">
              <input
                type="checkbox"
                checked={showMarks}
                onChange={(event) => setShowMarks(event.target.checked)}
                className="size-3.5 accent-ok"
              />
              Hiện lớp phủ ô đã dò
            </label>

            {result ? (
              <dl className="space-y-1.5 rounded-md border border-line p-3 text-[12.5px]">
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-3">4 điểm neo</dt>
                  <dd
                    className={
                      !result.anchors
                        ? 'font-medium text-danger'
                        : result.anchorSource === 'qr'
                          ? 'font-medium text-warn'
                          : 'font-medium text-ok'
                    }
                  >
                    {!result.anchors
                      ? 'không thấy'
                      : result.anchorSource === 'qr'
                        ? 'định vị bằng mã QR'
                        : 'đã bắt được'}
                  </dd>
                </div>
                {result.substitutedCorners.length > 0 ? (
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-3">Góc phải bù</dt>
                    <dd className="font-medium text-warn">
                      {result.substitutedCorners.map((index) => index + 1).join(', ')}
                    </dd>
                  </div>
                ) : null}
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-3">Cỡ phiếu trong ảnh</dt>
                  <dd className="font-medium text-ink">{result.scale.toFixed(2)}×</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-3">Số báo danh đọc được</dt>
                  <dd className="font-medium text-ink">{result.sbd?.digits ?? '—'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-3">Mã QR</dt>
                  <dd className="font-medium text-ink">{result.qr ? 'đọc được' : 'không thấy'}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-3">Số câu có tô</dt>
                  <dd className="font-medium text-ink">
                    {markedCount}/{result.answers.length}
                  </dd>
                </div>
              </dl>
            ) : null}

            {result?.warnings.length ? (
              <ul className="space-y-1 rounded-md border border-warn-line bg-warn-soft p-3 text-[12px] text-warn">
                {result.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            ) : null}

            {result && result.answers.length > 0 ? (
              <div className="min-h-0 flex-1">
                <p className="mb-1 text-[12px] text-ink-4">Từng câu</p>
                <div className="space-y-1.5 text-[12px]">
                  {result.answers.map((answer) => {
                    const fills = result.marks.filter((mark) => mark.q === answer.q);
                    const sorted = [...fills].sort((a, b) => b.fill - a.fill);
                    const darkest = sorted[0];
                    const gap = sorted.length >= 2 ? Math.round(sorted[0].fill - sorted[1].fill) : null;
                    const isMc = fills.length > 0 && fills.every((m) => !m.label.includes(':'));
                    return (
                      <div key={answer.q} className="rounded-sm border border-line/70 bg-surface-2 px-2 py-1">
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-medium text-ink-2">Câu {answer.q}</span>
                          <span
                            className={
                              answer.picked && !answer.flags.includes('double-mark')
                                ? 'font-semibold text-ok'
                                : answer.flags.length
                                  ? 'font-semibold text-danger'
                                  : 'text-ink-4'
                            }
                          >
                            {answer.picked ?? 'trống'}
                            {answer.flags.includes('double-mark') ? ' (2 ô)' : ''}
                          </span>
                          <span className="font-mono text-[10.5px] text-ink-4 tabular-nums" title="Độ đậm tối đa / chênh lệch với ô kế">
                            {darkest ? Math.round(darkest.fill) : 0}
                            {gap !== null ? ` Δ${gap}` : ''}
                          </span>
                        </div>
                        {isMc ? (
                          <div className="mt-1 grid grid-cols-4 gap-1">
                            {fills.map((mark) => {
                              const pct = Math.max(0, Math.min(100, Math.round((mark.fill / 180) * 100)));
                              const selected = answer.picked === mark.label;
                              return (
                                <button
                                  key={mark.label}
                                  type="button"
                                  disabled={!onChangeAnswer}
                                  onClick={() => onChangeAnswer?.(answer.q, mark.label)}
                                  title={`${mark.label}: độ đậm ${Math.round(mark.fill)}`}
                                  className={
                                    selected
                                      ? 'rounded-sm border border-ok bg-ok-soft px-1 py-0.5 text-left text-[10px]'
                                      : 'rounded-sm border border-line bg-surface px-1 py-0.5 text-left text-[10px] hover:border-line-strong disabled:cursor-default'
                                  }
                                >
                                  <div className="flex justify-between font-mono text-[10px]">
                                    <span className={selected ? 'font-semibold text-ok' : 'text-ink-2'}>{mark.label}</span>
                                    <span className="text-ink-4">{Math.round(mark.fill)}</span>
                                  </div>
                                  <div className="mt-0.5 h-1 w-full overflow-hidden rounded-full bg-surface-3">
                                    <div
                                      className={selected ? 'h-full bg-ok' : mark.fill > 24 ? 'h-full bg-danger' : 'h-full bg-accent/60'}
                                      style={{ width: `${pct}%` }}
                                    />
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-ink-4">
                  Số bên phải là độ chênh sáng giữa ô và nền giấy (0–255) và khoảng cách Δ tới ô đậm thứ hai. Ô
                  viền xanh là ô máy chọn; viền đỏ là ô đậm nhưng không được chọn (có thể tô hai ô).
                </p>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
