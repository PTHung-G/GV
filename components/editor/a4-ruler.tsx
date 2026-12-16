'use client';

/** Subtle horizontal A4 ruler (in cm) showing left/right printable margin zones. */
export function A4Ruler({
  widthPx,
  widthMm,
  marginLeftMm,
  marginRightMm,
}: {
  widthPx: number;
  widthMm: number;
  marginLeftMm: number;
  marginRightMm: number;
}) {
  const totalCm = Math.floor(widthMm / 10);
  const pxPerMm = widthPx / widthMm;
  const leftPx = marginLeftMm * pxPerMm;
  const rightPx = marginRightMm * pxPerMm;

  return (
    <div
      aria-hidden
      className="no-print relative h-5 shrink-0 overflow-hidden border border-b-0 border-line bg-surface-2 text-[9px] text-ink-4 select-none"
      style={{ width: widthPx }}
    >
      {/* Active printable area */}
      <div
        className="absolute inset-y-0 bg-surface"
        style={{ left: leftPx, right: rightPx }}
      />
      {/* Left/right margin markers */}
      <div className="absolute inset-y-0 w-[1.5px] bg-accent/60" style={{ left: leftPx }} />
      <div className="absolute inset-y-0 w-[1.5px] bg-accent/60" style={{ right: rightPx }} />
      {/* Centimeter ticks */}
      {Array.from({ length: totalCm + 1 }, (_, cm) => {
        const x = cm * 10 * pxPerMm;
        return (
          <div key={cm} className="absolute bottom-0" style={{ left: x }}>
            <div className="h-2.5 w-px bg-line-strong" />
            {cm > 0 && cm < totalCm ? (
              <span className="absolute -top-2.5 -translate-x-1/2 font-mono">{cm}</span>
            ) : null}
          </div>
        );
      })}
      {/* Half-centimeter ticks */}
      {Array.from({ length: totalCm }, (_, cm) => {
        const x = (cm * 10 + 5) * pxPerMm;
        return (
          <div
            key={`h-${cm}`}
            className="absolute bottom-0 h-1.5 w-px bg-line-strong/60"
            style={{ left: x }}
          />
        );
      })}
    </div>
  );
}
