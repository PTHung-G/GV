/**
 * Universal Multi-Subject Figure Engine.
 *
 * Routes each diagram to the right deterministic engine instead of letting
 * LLMs guess raw SVG coordinates:
 *   - 'script'    : Sandboxed JS (@mathigon/euclid + 3D projection + function plotter) -> Scene -> SVG
 *   - 'chemistry' : SMILES -> OpenChemLib -> SVG
 *   - 'chart'     : Vega-Lite JSON -> Vega -> SVG
 *   - 'mermaid'   : Mermaid DSL -> beautiful-mermaid -> SVG
 */
import vm from 'node:vm';
import {
  Angle,
  Arc,
  Circle,
  Line,
  Point as EuclidPoint,
  Polygon,
  Ray,
  Segment,
  Triangle,
  intersections,
} from '@mathigon/euclid';
import type { Anchor, RightAngle, Scene } from './spec';
import { sceneToSvg } from './svg';

export type UniversalFigureSpec =
  | { kind: 'script'; code: string; caption?: string }
  | { kind: 'chemistry'; smiles: string; caption?: string }
  | { kind: 'chart'; vegaLite: Record<string, unknown>; caption?: string }
  | { kind: 'mermaid'; code: string; caption?: string }
  | { kind: 'svg'; svg?: string; code?: string; content?: string; caption?: string };

const VALID_ANCHORS = new Set<Anchor>([
  'above',
  'below',
  'left',
  'right',
  'above left',
  'above right',
  'below left',
  'below right',
]);

function normalizeAnchor(anchor?: string): Anchor {
  if (anchor && VALID_ANCHORS.has(anchor as Anchor)) return anchor as Anchor;
  return 'above right';
}

/**
 * Executes LLM-generated geometry/math/physics JavaScript in a strict `node:vm`
 * sandbox (250ms timeout, no filesystem/network/process access) and renders to SVG.
 */
export function runGeometryScript(code: string): string {
  const cleanCode = typeof code === 'string' ? code.trim() : '';
  if (!cleanCode) {
    throw new Error('Thiếu mã JavaScript trong trường "code" của kind="script" (ví dụ {"kind":"script","code":"const O=pt(\'O\',0,0); ..."}).');
  }
  const scene: Scene = {
    points: Object.create(null),
    labels: [],
    segments: [],
    dashed: [],
    circles: [],
    rightAngles: [],
    polylines: [],
    axes: null,
  };

  let customSvg: string | null = null;
  let seq = 0;

  const registered = new WeakMap<object, string>();
  const ensurePoint = (pOrName: string | { x: number; y: number }): string => {
    if (typeof pOrName === 'string') {
      if (!scene.points[pOrName]) {
        throw new Error(`Điểm "${pOrName}" chưa được đăng ký qua pt("${pOrName}", ...).`);
      }
      return pOrName;
    }
    if (pOrName && typeof pOrName === 'object' && Number.isFinite(pOrName.x) && Number.isFinite(pOrName.y)) {
      const named = registered.get(pOrName);
      if (named && scene.points[named].x === pOrName.x && scene.points[named].y === pOrName.y) return named;
      do { seq += 1; } while (Object.hasOwn(scene.points, `__p${seq}`));
      const autoName = `__p${seq}`;
      scene.points[autoName] = { x: pOrName.x, y: pOrName.y };
      return autoName;
    }
    throw new Error('Tọa độ điểm không hợp lệ.');
  };

  const pt = (name: string, xOrPoint: number | { x: number; y: number }, y?: number, anchor?: Anchor) => {
    const coords =
      typeof xOrPoint === 'object' && xOrPoint !== null
        ? { x: Number(xOrPoint.x), y: Number(xOrPoint.y) }
        : { x: Number(xOrPoint), y: Number(y) };
    if (!Number.isFinite(coords.x) || !Number.isFinite(coords.y)) {
      throw new Error(`Tọa độ điểm "${name}" không hợp lệ (NaN/Infinity).`);
    }
    scene.points[name] = coords;
    if (anchor) {
      scene.labels.push({ name, anchor: normalizeAnchor(anchor) });
    }
    const point = new EuclidPoint(coords.x, coords.y);
    registered.set(point, name);
    return point;
  };

  type PointRef = Parameters<typeof ensurePoint>[0];
  const isPointRef = (v: unknown): v is PointRef =>
    typeof v === 'string' ? Object.hasOwn(scene.points, v) :
      !!v && typeof v === 'object' && 'x' in v && 'y' in v &&
      Number.isFinite(v.x) && Number.isFinite(v.y);
  const anchorOf = (value: unknown): Anchor => {
    if (value === undefined) return 'above right';
    if (VALID_ANCHORS.has(value as Anchor)) return value as Anchor;
    throw new Error('Vị trí chữ phải là above, below, left, right hoặc kết hợp như below left.');
  };
  const annotation = (at: PointRef, value: unknown, anchor?: unknown) => {
    if (typeof value !== 'string' && !(typeof value === 'number' && Number.isFinite(value)))
      throw new Error('Nhãn cần nội dung chữ hoặc số đo hữu hạn.');
    const point = typeof at === 'string' ? scene.points[ensurePoint(at)] : at;
    // Keep annotations independent of the editable vertex label at the same coordinates.
    const name = ensurePoint({ x: point.x, y: point.y });
    scene.labels.push({ name, anchor: anchorOf(anchor), text: String(value) });
  };
  const segmentLabel = (from: PointRef, to: PointRef, value: unknown, anchor?: Anchor) => {
    const a = scene.points[ensurePoint(from)], b = scene.points[ensurePoint(to)];
    annotation({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, value, anchor);
  };
  const labelAt = (x: number, y: number, text: string | number, anchor?: Anchor) =>
    annotation({ x, y }, text, anchor);

  const label = (at: unknown, second?: unknown, third?: unknown, fourth?: Anchor) => {
    // Coordinate-based annotations carry their own position and need no named vertex.
    if (typeof second === 'number' && typeof third === 'number' && typeof at === 'string')
      return labelAt(second, third, at, fourth);
    if (typeof at === 'number' && typeof second === 'number' && typeof third === 'string')
      return labelAt(at, second, third, fourth);
    if (!isPointRef(at)) {
      if (isPointRef(second)) return annotation(second, at, third);
      throw new Error('Nhãn thiếu vị trí: dùng labelAt(x,y,text) hoặc segmentLabel(A,B,text) với hai điểm đã đăng ký.');
    }
    if (second !== undefined && !VALID_ANCHORS.has(second as Anchor))
      return annotation(at, second, third);
    // Legacy label(name, anchor, text?) edits the existing vertex label.
    const name = ensurePoint(at);
    const existing = scene.labels.find((l) => l.name === name);
    if (third !== undefined && typeof third !== 'string' && typeof third !== 'number')
      throw new Error('Nội dung nhãn phải là chữ hoặc số.');
    const text = third === undefined ? undefined : String(third);
    if (!existing && typeof at !== 'string' && !registered.has(at) && text === undefined)
      throw new Error('Điểm theo tọa độ cần nội dung nhãn.');
    if (existing) {
      existing.anchor = anchorOf(second);
      if (text !== undefined) existing.text = text;
    } else scene.labels.push({ name, anchor: anchorOf(second), text });
  };

  const seg = (...names: Array<string | { x: number; y: number }>) => {
    for (let i = 0; i < names.length - 1; i += 1) {
      scene.segments.push([ensurePoint(names[i]), ensurePoint(names[i + 1])]);
    }
  };

  const dashed = (...names: Array<string | { x: number; y: number }>) => {
    for (let i = 0; i < names.length - 1; i += 1) {
      scene.dashed.push([ensurePoint(names[i]), ensurePoint(names[i + 1])]);
    }
  };

  const circle = (center: string, radiusOrThrough: number | string | { x: number; y: number }) => {
    const cName = ensurePoint(center);
    const cPt = scene.points[cName];
    let r: number;
    if (typeof radiusOrThrough === 'number') {
      r = radiusOrThrough;
    } else {
      const otherName = ensurePoint(radiusOrThrough);
      const otherPt = scene.points[otherName];
      r = Math.hypot(otherPt.x - cPt.x, otherPt.y - cPt.y);
    }
    if (!Number.isFinite(r) || r <= 0) {
      throw new Error(`Bán kính đường tròn tâm "${cName}" phải > 0.`);
    }
    scene.circles.push({ center: cName, radius: r });
  };

  const rightAngle = (at: string, from: string, to: string, size?: number) => {
    const item: RightAngle = {
      at: ensurePoint(at),
      from: ensurePoint(from),
      to: ensurePoint(to),
      ...(typeof size === 'number' && Number.isFinite(size) ? { size } : {}),
    };
    scene.rightAngles.push(item);
  };

  const polyline = (points: Array<[number, number] | { x: number; y: number }>) => {
    const clean: Array<[number, number]> = [];
    for (const item of points) {
      const x = Array.isArray(item) ? Number(item[0]) : Number(item?.x);
      const y = Array.isArray(item) ? Number(item[1]) : Number(item?.y);
      if (Number.isFinite(x) && Number.isFinite(y)) clean.push([x, y]);
    }
    if (clean.length >= 2) scene.polylines.push({ points: clean });
  };

  const plot = (fn: (x: number) => number, xMin: number, xMax: number, samples = 96) => {
    const pts: Array<[number, number]> = [];
    const step = (xMax - xMin) / Math.max(12, samples);
    for (let x = xMin; x <= xMax + step * 0.25; x += step) {
      const y = fn(x);
      if (Number.isFinite(y) && Math.abs(y) < 1e4) {
        pts.push([x, y]);
      } else if (pts.length >= 2) {
        scene.polylines.push({ points: [...pts] });
        pts.length = 0;
      } else {
        pts.length = 0;
      }
    }
    if (pts.length >= 2) scene.polylines.push({ points: pts });
  };

  const axes = (xMin: number, xMax: number, yAt = 0) => {
    scene.axes = { xRange: [xMin, xMax], yAt };
  };

  /** Standard Vietnamese textbook oblique projection (3D -> 2D). */
  const project3D = (x: number, y: number, z: number) => {
    // x comes forward-left at ~215 deg scaled by 0.55, y goes right, z goes up
    const angle = (215 * Math.PI) / 180;
    const scaleX = 0.55;
    return new EuclidPoint(y + x * scaleX * Math.cos(angle), z + x * scaleX * Math.sin(angle));
  };

  const setSvg = (svg: string) => {
    if (typeof svg === 'string' && /<svg\b/i.test(svg)) {
      customSvg = svg;
    }
  };

  const sandbox = {
    Math,
    Number,
    Array,
    Object,
    JSON,
    Point: EuclidPoint,
    Line,
    Ray,
    Segment,
    Circle,
    Arc,
    Triangle,
    Polygon,
    Angle,
    intersections,
    pt,
    label,
    labelAt,
    segmentLabel,
    seg,
    dashed,
    circle,
    rightAngle,
    polyline,
    plot,
    axes,
    project3D,
    setSvg,
    deg: (d: number) => (d * Math.PI) / 180,
  };

  const wrapped = `(function(){\n${cleanCode}\n})()`;
  const result = vm.runInNewContext(wrapped, sandbox, { timeout: 250 });
  if (typeof result === 'string' && /<svg\b/i.test(result)) {
    return result;
  }
  if (customSvg) return customSvg;

  if (
    !Object.keys(scene.points).length &&
    !scene.polylines.length &&
    !scene.circles.length
  ) {
    throw new Error('Script không tạo ra điểm, đường tròn hay đồ thị nào.');
  }

  return sceneToSvg(scene);
}

/**
 * Renders SMILES chemical formula into crisp SVG via OpenChemLib (pure Node.js).
 */
export async function renderChemistrySmiles(smiles: string): Promise<string> {
  const clean = smiles.trim();
  if (!clean) throw new Error('Thiếu chuỗi SMILES hóa học.');
  const OCL = await import('openchemlib');
  const mol = OCL.Molecule.fromSmiles(clean);
  if (!mol || mol.getAllAtoms() === 0) {
    throw new Error(`Không phân tích được chuỗi SMILES "${clean}".`);
  }
  return mol.toSVG(280, 180, undefined, {
    autoCrop: true,
    autoCropMargin: 12,
    noStereoProblem: true,
  });
}

/**
 * Renders Vega-Lite chart JSON (bar, pie, line, area, scatter) into crisp SVG.
 */
export async function renderVegaLiteChart(vegaLiteSpec: Record<string, unknown>): Promise<string> {
  if (!vegaLiteSpec || typeof vegaLiteSpec !== 'object') {
    throw new Error('Đặc tả biểu đồ Vega-Lite không hợp lệ.');
  }
  const vega = await import('vega');
  const vl = await import('vega-lite');
  const withDefaults: Record<string, unknown> = {
    width: 340,
    height: 220,
    background: 'transparent',
    ...vegaLiteSpec,
  };
  const compiled = vl.compile(withDefaults as unknown as Parameters<typeof vl.compile>[0]).spec;
  const view = new vega.View(vega.parse(compiled), { renderer: 'none' });
  const svg = await view.toSVG();
  view.finalize();
  return svg;
}

const MERMAID_VAR_COLORS: Record<string, string> = {
  '--bg': '#ffffff',
  '--fg': '#111827',
  '--accent': '#2563eb',
  '--_text': '#111827',
  '--_text-sec': '#4b5563',
  '--_text-muted': '#6b7280',
  '--_text-faint': '#9ca3af',
  '--_line': '#475569',
  '--_arrow': '#1e293b',
  '--_node-fill': '#f8fafc',
  '--_node-stroke': '#334155',
  '--_group-fill': '#ffffff',
  '--_group-hdr': '#f1f5f9',
  '--_inner-stroke': '#cbd5e1',
  '--_key-badge': '#e2e8f0',
};

function inlineMermaidSvgStyles(svg: string): string {
  return svg
    .replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/\sstyle="[^"]*--(?:bg|fg|accent)[^"]*"/gi, '')
    .replace(/var\(\s*(--[a-z0-9_-]+)\s*\)/gi, (_m, varName: string) => {
      return MERMAID_VAR_COLORS[varName] ?? '#111827';
    })
    .replace(/<svg\b([^>]*)>/i, (_m, attrs: string) => {
      const hasFont = /\bfont-family\s*=/i.test(attrs);
      return hasFont
        ? `<svg${attrs}>`
        : `<svg${attrs} font-family="'Inter', system-ui, -apple-system, sans-serif">`;
    });
}

/**
 * Renders Mermaid diagram (flowchart, mindmap, sequence, state) into crisp SVG.
 */
export async function renderMermaidDiagram(code: string): Promise<string> {
  const clean = code.trim();
  if (!clean) throw new Error('Thiếu mã sơ đồ Mermaid.');
  const bm = await import('beautiful-mermaid');
  const svg = await bm.renderMermaid(clean, {
    bg: '#ffffff',
    fg: '#111827',
    accent: '#2563eb',
    transparent: true,
  });
  if (!svg || !/<svg\b/i.test(svg)) {
    throw new Error('Không dựng được sơ đồ Mermaid.');
  }
  return inlineMermaidSvgStyles(svg);
}

/**
 * Dispatches any universal figure spec to its deterministic engine and returns SVG.
 */
export async function renderUniversalFigure(spec: UniversalFigureSpec): Promise<string> {
  const raw = spec as unknown as Record<string, unknown>;
  const params = (raw.params && typeof raw.params === 'object' ? raw.params : {}) as Record<string, unknown>;
  switch (spec.kind) {
    case 'script': {
      const code = String(raw.code ?? raw.script ?? params.code ?? params.script ?? '');
      return runGeometryScript(code);
    }
    case 'chemistry': {
      const smiles = String(raw.smiles ?? params.smiles ?? '');
      return renderChemistrySmiles(smiles);
    }
    case 'chart': {
      const vl = (raw.vegaLite ?? raw.spec ?? params.vegaLite ?? params.spec ?? raw) as Record<string, unknown>;
      return renderVegaLiteChart(vl);
    }
    case 'mermaid': {
      const code = String(raw.code ?? raw.mermaid ?? params.code ?? params.mermaid ?? '');
      return renderMermaidDiagram(code);
    }
    case 'svg': {
      const svgText = String(raw.svg ?? raw.code ?? raw.content ?? params.svg ?? params.code ?? params.content ?? '').trim();
      const match = /<svg\b[\s\S]*?<\/svg>/i.exec(svgText);
      if (!match) throw new Error('Thiếu thẻ <svg>...</svg> hợp lệ trong đặc tả kind="svg".');
      return match[0];
    }
    default:
      throw new Error(`Chưa hỗ trợ loại hình "${String((spec as { kind?: unknown }).kind)}".`);
  }
}
