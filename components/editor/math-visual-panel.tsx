'use client';

/**
 * Interactive zero-credit Math SVG builder panel embedded inside `FigureDialog`:
 *   - Function Grapher (`y = f(x)`)
 *   - Variation Table (`Bảng biến thiên`)
 *   - 3D Solids (`Hình không gian`)
 */
import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  BBT_PRESETS,
  GRAPH_CURVE_COLORS,
  GRAPH_PRESETS,
  renderFunctionGraphSvg,
  renderSolid3dSvg,
  renderVariationTableSvg,
  SOLID_3D_OPTIONS,
  type FunctionGraphSpec,
  type Solid3dKind,
  type VariationNode,
  type VariationTableSpec,
} from '@/lib/math-svg-builders';
import { cn } from '@/lib/utils';

export type MathVisualMode = 'graph' | 'bbt' | 'solid3d';

export function MathVisualPanel({
  initialMode = 'graph',
  onInsertSvg,
}: {
  initialMode?: MathVisualMode;
  onInsertSvg: (svg: string, caption: string) => void;
}) {
  const [mode, setMode] = useState<MathVisualMode>(initialMode);
  const [caption, setCaption] = useState('');

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode]);

  // 1. Graph state
  const [graph, setGraph] = useState<FunctionGraphSpec>(() => GRAPH_PRESETS[0].spec);
  const [vAsymText, setVAsymText] = useState('');
  const [hAsymText, setHAsymText] = useState('');
  const [pointsText, setPointsText] = useState('-1, 3; 1, -1');

  const parsedGraph = useMemo<FunctionGraphSpec>(() => {
    const parseNums = (t: string) =>
      t
        .split(/[,;\s]+/)
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isFinite(n));
    const pts = pointsText
      .split(';')
      .map((pair) => {
        const [xs, ys] = pair.split(',').map((s) => Number(s.trim()));
        if (!Number.isFinite(xs) || !Number.isFinite(ys)) return null;
        return { x: xs, y: ys, project: true };
      })
      .filter((p): p is { x: number; y: number; project: boolean } => p !== null);
    return {
      ...graph,
      vAsymptotes: parseNums(vAsymText),
      hAsymptotes: parseNums(hAsymText),
      points: pts,
    };
  }, [graph, vAsymText, hAsymText, pointsText]);

  // 2. Variation table state
  const [bbt, setBbt] = useState<VariationTableSpec>(() => BBT_PRESETS[1].spec);

  // 3. 3D solid state
  const [solidKind, setSolidKind] = useState<Solid3dKind>('pyramid-rect');
  const [solidHeight, setSolidHeight] = useState(1);
  const [showRightAngle, setShowRightAngle] = useState(true);

  const svgMarkup = useMemo(() => {
    if (mode === 'graph') return renderFunctionGraphSvg(parsedGraph);
    if (mode === 'bbt') return renderVariationTableSvg(bbt);
    return renderSolid3dSvg({ kind: solidKind, height: solidHeight, showRightAngle });
  }, [mode, parsedGraph, bbt, solidKind, solidHeight, showRightAngle]);

  const applyGraphPreset = (spec: FunctionGraphSpec) => {
    setGraph(spec);
    setVAsymText((spec.vAsymptotes ?? []).join(', '));
    setHAsymText((spec.hAsymptotes ?? []).join(', '));
    setPointsText((spec.points ?? []).map((p) => `${p.x}, ${p.y}`).join('; '));
  };

  const updateBbtNode = (idx: number, patch: Partial<VariationNode>) => {
    setBbt((prev) => ({
      ...prev,
      nodes: prev.nodes.map((nd, i) => (i === idx ? { ...nd, ...patch } : nd)),
    }));
  };

  const addBbtNode = () => {
    setBbt((prev) => {
      if (prev.nodes.length >= 6) return prev;
      const last = prev.nodes[prev.nodes.length - 1];
      const before = prev.nodes.slice(0, -1);
      return {
        ...prev,
        nodes: [...before, { x: '2', ypMark: '0', yPos: 'mid', yVal: '0' }, last],
        signs: [...prev.signs, '+'],
      };
    });
  };

  const removeBbtNode = (idx: number) => {
    setBbt((prev) => {
      if (prev.nodes.length <= 2) return prev;
      const nextNodes = prev.nodes.filter((_, i) => i !== idx);
      const nextSigns = prev.signs.slice(0, nextNodes.length - 1);
      return { ...prev, nodes: nextNodes, signs: nextSigns };
    });
  };

  return (
    <div className="space-y-3">
      {/* Sub-mode switcher */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            ['graph', 'Đồ thị hàm số y = f(x)'],
            ['bbt', 'Bảng biến thiên (BBT)'],
            ['solid3d', 'Hình học không gian 3D'],
          ] as Array<[MathVisualMode, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMode(id)}
            className={cn(
              'h-8 rounded-md border px-3 text-[12.5px] font-medium transition-colors',
              mode === id
                ? 'border-accent bg-accent-soft text-accent font-semibold'
                : 'border-line bg-surface-2 text-ink-2 hover:text-ink',
            )}
          >
            {label}
          </button>
        ))}
        <span className="ml-auto self-center text-[11px] font-medium text-ok">
          Vẽ SVG trực tiếp · Không tốn Credit AI
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(280px,1fr)]">
        {/* Controls */}
        <div className="space-y-3 text-[12px]">
          {mode === 'graph' ? (
            <>
              <div className="flex flex-wrap gap-1">
                {GRAPH_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => applyGraphPreset(p.spec)}
                    className="rounded border border-line bg-surface-2 px-2 py-0.5 text-[11px] text-ink-2 hover:border-accent/60 hover:text-ink"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-ink-2">Hàm số (tối đa 3 đường)</span>
                  {graph.curves.length < 3 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setGraph((prev) => ({
                          ...prev,
                          curves: [
                            ...prev.curves,
                            {
                              expr: 'x',
                              color:
                                GRAPH_CURVE_COLORS[
                                  prev.curves.length % GRAPH_CURVE_COLORS.length
                                ],
                            },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-0.5 text-[11px] text-accent hover:underline"
                    >
                      <Plus className="size-3" /> Thêm hàm
                    </button>
                  ) : null}
                </div>
                {graph.curves.map((c, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <span className="text-ink-3 font-serif italic">y =</span>
                    <input
                      value={c.expr}
                      onChange={(e) =>
                        setGraph((prev) => ({
                          ...prev,
                          curves: prev.curves.map((x, j) => (j === i ? { ...x, expr: e.target.value } : x)),
                        }))
                      }
                      placeholder="VD: x^3 - 3x + 1, (2x-1)/(x-1), sin(x)"
                      className="h-8 flex-1 rounded-md border border-line bg-surface px-2 font-mono text-[12px] text-ink outline-none focus:border-accent"
                    />
                    <input
                      type="color"
                      value={c.color}
                      onChange={(e) =>
                        setGraph((prev) => ({
                          ...prev,
                          curves: prev.curves.map((x, j) => (j === i ? { ...x, color: e.target.value } : x)),
                        }))
                      }
                      className="h-8 w-8 cursor-pointer rounded border border-line bg-surface p-0.5"
                    />
                    {graph.curves.length > 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setGraph((prev) => ({
                            ...prev,
                            curves: prev.curves.filter((_, j) => j !== i),
                          }))
                        }
                        className="p-1 text-ink-4 hover:text-danger"
                        aria-label="Xóa hàm"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ['xMin', 'x min'],
                    ['xMax', 'x max'],
                    ['yMin', 'y min'],
                    ['yMax', 'y max'],
                  ] as const
                ).map(([k, lbl]) => (
                  <label key={k} className="block">
                    <span className="text-[11px] text-ink-3">{lbl}</span>
                    <input
                      type="number"
                      step="0.5"
                      value={graph[k]}
                      onChange={(e) => setGraph((prev) => ({ ...prev, [k]: Number(e.target.value) || 0 }))}
                      className="mt-0.5 h-8 w-full rounded-md border border-line bg-surface px-2 text-ink outline-none focus:border-accent"
                    />
                  </label>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <label className="block">
                  <span className="text-[11px] text-ink-3">Tiệm cận đứng x =</span>
                  <input
                    value={vAsymText}
                    onChange={(e) => setVAsymText(e.target.value)}
                    placeholder="VD: 1"
                    className="mt-0.5 h-8 w-full rounded-md border border-line bg-surface px-2 text-ink outline-none focus:border-accent"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] text-ink-3">Tiệm cận ngang y =</span>
                  <input
                    value={hAsymText}
                    onChange={(e) => setHAsymText(e.target.value)}
                    placeholder="VD: 2"
                    className="mt-0.5 h-8 w-full rounded-md border border-line bg-surface px-2 text-ink outline-none focus:border-accent"
                  />
                </label>
              </div>
              <label className="block">
                <span className="text-[11px] text-ink-3">Điểm nổi bật (dạng x, y cách nhau bởi ;)</span>
                <input
                  value={pointsText}
                  onChange={(e) => setPointsText(e.target.value)}
                  placeholder="VD: -1, 3; 1, -1"
                  className="mt-0.5 h-8 w-full rounded-md border border-line bg-surface px-2 text-ink outline-none focus:border-accent"
                />
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 text-ink-2">
                <input
                  type="checkbox"
                  checked={graph.showGrid !== false}
                  onChange={(e) => setGraph((prev) => ({ ...prev, showGrid: e.target.checked }))}
                  className="size-3.5 accent-accent"
                />
                <span>Hiển thị lưới tọa độ</span>
              </label>
            </>
          ) : mode === 'bbt' ? (
            <>
              <div className="flex flex-wrap gap-1">
                {BBT_PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => setBbt(p.spec)}
                    className="rounded border border-line bg-surface-2 px-2 py-0.5 text-[11px] text-ink-2 hover:border-accent/60 hover:text-ink"
                  >
                    {p.label}
                  </button>
                ))}
              </div>
              <div className="max-h-[230px] space-y-1.5 overflow-y-auto pr-1">
                {bbt.nodes.map((nd, idx) => (
                  <div key={idx} className="space-y-1 rounded-md border border-line bg-surface-2/50 p-2">
                    <div className="grid grid-cols-[60px_64px_70px_1fr_24px] items-center gap-1">
                      <input
                        value={nd.x}
                        onChange={(e) => updateBbtNode(idx, { x: e.target.value })}
                        placeholder="x"
                        className="h-7 rounded border border-line bg-surface px-1.5 text-center"
                        title="Giá trị x"
                      />
                      <select
                        value={nd.ypMark}
                        onChange={(e) => updateBbtNode(idx, { ypMark: e.target.value as VariationNode['ypMark'] })}
                        className="h-7 rounded border border-line bg-surface px-1"
                        title="Ký hiệu tại dòng y'"
                      >
                        <option value="">Trống</option>
                        <option value="0">0</option>
                        <option value="||">||</option>
                      </select>
                      <select
                        value={nd.yPos}
                        onChange={(e) => updateBbtNode(idx, { yPos: e.target.value as VariationNode['yPos'] })}
                        className="h-7 rounded border border-line bg-surface px-1"
                        title="Vị trí dòng y"
                      >
                        <option value="top">Cao</option>
                        <option value="mid">Giữa</option>
                        <option value="bot">Thấp</option>
                      </select>
                      <input
                        value={nd.yVal}
                        onChange={(e) => updateBbtNode(idx, { yVal: e.target.value })}
                        placeholder={nd.ypMark === '||' ? '-∞ || +∞' : 'Giá trị y'}
                        className="h-7 rounded border border-line bg-surface px-1.5"
                      />
                      <button
                        type="button"
                        disabled={bbt.nodes.length <= 2}
                        onClick={() => removeBbtNode(idx)}
                        className="text-ink-4 hover:text-danger disabled:opacity-30"
                        aria-label="Xóa mốc"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>
                    {idx < bbt.nodes.length - 1 ? (
                      <div className="flex items-center gap-2 pl-2 text-[11px] text-ink-3">
                        <span>Dấu y&apos; khoảng ({nd.x}; {bbt.nodes[idx + 1].x}):</span>
                        {(['+', '-', ''] as const).map((s) => (
                          <button
                            key={s || 'none'}
                            type="button"
                            onClick={() =>
                              setBbt((prev) => ({
                                ...prev,
                                signs: prev.signs.map((x, j) => (j === idx ? s : x)),
                              }))
                            }
                            className={cn(
                              'h-5 min-w-6 rounded border px-1.5 font-bold',
                              bbt.signs[idx] === s
                                ? 'border-accent bg-accent text-white'
                                : 'border-line bg-surface text-ink-2',
                            )}
                          >
                            {s || '—'}
                          </button>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
              {bbt.nodes.length < 6 ? (
                <button
                  type="button"
                  onClick={addBbtNode}
                  className="inline-flex items-center gap-1 rounded-md border border-line bg-surface-2 px-2.5 py-1 text-[11.5px] font-medium text-ink hover:bg-surface-3"
                >
                  <Plus className="size-3.5" /> Thêm mốc x
                </button>
              ) : null}
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-1.5">
                {SOLID_3D_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSolidKind(opt.id)}
                    className={cn(
                      'rounded-md border px-2.5 py-2 text-left text-[12px] font-medium transition-colors',
                      solidKind === opt.id
                        ? 'border-accent bg-accent-soft/50 text-ink'
                        : 'border-line bg-surface-2 text-ink-2 hover:text-ink',
                    )}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {solidKind !== 'sphere' ? (
                <label className="block pt-1">
                  <span className="text-[11.5px] text-ink-3">Chiều cao hình ({Math.round(solidHeight * 100)}%)</span>
                  <input
                    type="range"
                    min={0.7}
                    max={1.35}
                    step={0.05}
                    value={solidHeight}
                    onChange={(e) => setSolidHeight(Number(e.target.value))}
                    className="mt-1 w-full accent-accent"
                  />
                </label>
              ) : null}
              <label className="inline-flex cursor-pointer items-center gap-2 text-ink-2">
                <input
                  type="checkbox"
                  checked={showRightAngle}
                  onChange={(e) => setShowRightAngle(e.target.checked)}
                  className="size-3.5 accent-accent"
                />
                <span>Hiện ký hiệu góc vuông đường cao</span>
              </label>
            </>
          )}
        </div>

        {/* Live SVG Preview */}
        <div className="flex flex-col justify-between gap-2.5 rounded-lg border border-line bg-surface p-3">
          <div
            className="doc-page-paper flex min-h-[210px] items-center justify-center overflow-auto rounded-md border border-line/60 p-2"
            dangerouslySetInnerHTML={{ __html: svgMarkup }}
          />
          <div className="flex items-center gap-2 border-t border-line/70 pt-2">
            <input
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Chú thích hình (tuỳ chọn, VD: Hình 1)"
              className="h-8 flex-1 rounded-md border border-line bg-surface-2 px-2.5 text-[12px] text-ink outline-none focus:border-accent"
            />
            <button
              type="button"
              onClick={() => onInsertSvg(svgMarkup, caption.trim())}
              className="h-8 shrink-0 rounded-md bg-accent px-3.5 text-[12.5px] font-semibold text-white hover:bg-accent-hover"
            >
              Chèn vào đề
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
