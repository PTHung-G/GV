/**
 * Figure specifications.
 *
 * The assistant never draws. It picks one of these shapes and fills in the
 * numbers; `solve()` turns that into exact coordinates, and only then is
 * anything rendered. That split is what makes a figure checkable: a right angle
 * either is one, or the spec is rejected.
 */
import { Circle, Line, Point as EuclidPoint, Triangle, intersections } from '@mathigon/euclid';

export const FIGURE_KINDS = [
  'triangle-right',
  'triangle-sides',
  'circle-tangents',
  'semicircle-tangents',
  'parabola',
  'geometry-2d',
] as const;

export type FigureKind = (typeof FIGURE_KINDS)[number];

export type FigureSpec = {
  kind: FigureKind;
  /** Numbers in centimetres or, for a parabola, plain coefficients. */
  params: Record<string, unknown>;
  /** Shown under the drawing, e.g. "Hình 1". Optional. */
  caption?: string;
};

export type Point = { name: string; x: number; y: number; label?: string };

/** Eight compass positions, plus the middle ones; matches TikZ anchor names. */
export type Anchor =
  | 'above'
  | 'below'
  | 'left'
  | 'right'
  | 'above left'
  | 'above right'
  | 'below left'
  | 'below right';

export type LabelAt = { name: string; anchor: Anchor; text?: string };

export type RightAngle = { at: string; from: string; to: string; size?: number };

export type Scene = {
  points: Record<string, { x: number; y: number }>;
  labels: LabelAt[];
  segments: Array<[string, string]>;
  /** Dashed segments: auxiliary lines such as an altitude. */
  dashed: Array<[string, string]>;
  circles: Array<{ center: string; radius: number }>;
  rightAngles: RightAngle[];
  /** Free polylines, already in TikZ units. */
  polylines: Array<{ points: Array<[number, number]> }>;
  axes: { xRange: [number, number]; yAt: number } | null;
};

export class FigureError extends Error {
  constructor(
    message: string,
    readonly reason: string,
  ) {
    super(message);
    this.name = 'FigureError';
  }
}

const num = (params: Record<string, unknown>, key: string): number => {
  const raw = params[key];
  const value = typeof raw === 'string' ? Number(raw.replace(',', '.')) : Number(raw);
  if (!Number.isFinite(value)) {
    throw new FigureError(`Thiếu hoặc sai số đo "${key}".`, 'bad_param');
  }
  return value;
};

/** Rejects zero and negative lengths before they reach the renderer. */
const length = (params: Record<string, unknown>, key: string): number => {
  const value = num(params, key);
  if (value <= 0) throw new FigureError(`Độ dài "${key}" phải lớn hơn 0.`, 'bad_length');
  return value;
};

export function solve(spec: FigureSpec): Scene {
  switch (spec.kind) {
    case 'triangle-right':
      return triangleRight(spec.params);
    case 'triangle-sides':
      return triangleSides(spec.params);
    case 'circle-tangents':
      return circleTangents(spec.params);
    case 'semicircle-tangents':
      return semicircleTangents(spec.params);
    case 'parabola':
      return parabola(spec.params);
    case 'geometry-2d':
      return geometry2d(spec.params);
    default:
      throw new FigureError(`Chưa hỗ trợ loại hình "${String(spec.kind)}".`, 'unknown_kind');
  }
}

/**
 * Tam giác ABC vuông tại A.
 *
 * AB and AC are the legs; the altitude from A to BC is optional. Everything —
 * including the foot H — is computed here, never guessed by the renderer.
 */
function triangleRight(params: Record<string, unknown>): Scene {
  const ab = length(params, 'ab');
  const ac = length(params, 'ac');
  const withAltitude = params.altitude === true || params.altitude === 'true';

  const A = { x: 0, y: 0 };
  const B = { x: ab, y: 0 };
  const C = { x: 0, y: ac };

  const points: Scene['points'] = { A, B, C };
  const labels: LabelAt[] = [
    { name: 'A', anchor: 'below left' },
    { name: 'B', anchor: 'below right' },
    { name: 'C', anchor: 'above left' },
  ];
  const segments: Array<[string, string]> = [
    ['A', 'B'],
    ['B', 'C'],
    ['C', 'A'],
  ];
  const dashed: Array<[string, string]> = [];
  const rightAngles: RightAngle[] = [{ at: 'A', from: 'B', to: 'C' }];

  if (withAltitude) {
    // Foot of the perpendicular from A onto BC.
    const bcx = C.x - B.x;
    const bcy = C.y - B.y;
    const t = ((A.x - B.x) * bcx + (A.y - B.y) * bcy) / (bcx * bcx + bcy * bcy);
    if (t <= 0 || t >= 1) {
      throw new FigureError(
        'Chân đường cao rơi ra ngoài đoạn BC nên không dựng được hình này.',
        'altitude_outside',
      );
    }
    const H = { x: B.x + t * bcx, y: B.y + t * bcy };
    points.H = H;
    labels.push({ name: 'H', anchor: 'above right' });
    dashed.push(['A', 'H']);
    rightAngles.push({ at: 'H', from: 'A', to: 'C', size: 0.28 });
  }

  return {
    points,
    labels,
    segments,
    dashed,
    circles: [],
    rightAngles,
    polylines: [],
    axes: null,
  };
}

/**
 * Tam giác biết ba cạnh (a = BC, b = CA, c = AB).
 *
 * The three lengths must satisfy the triangle inequality; if they do not, no
 * drawing is produced at all rather than an impossible one.
 */
function triangleSides(params: Record<string, unknown>): Scene {
  const a = length(params, 'a');
  const b = length(params, 'b');
  const c = length(params, 'c');

  const violations: string[] = [];
  if (b + c <= a) violations.push(`b + c = ${(b + c).toFixed(2)} ≤ a = ${a}`);
  if (a + c <= b) violations.push(`a + c = ${(a + c).toFixed(2)} ≤ b = ${b}`);
  if (a + b <= c) violations.push(`a + b = ${(a + b).toFixed(2)} ≤ c = ${c}`);
  if (violations.length) {
    throw new FigureError(
      `Ba cạnh không tạo thành tam giác (${violations.join('; ')}).`,
      'triangle_inequality',
    );
  }

  const A = { x: 0, y: 0 };
  const B = { x: c, y: 0 };
  const x = (b * b + c * c - a * a) / (2 * c);
  const y = Math.sqrt(Math.max(b * b - x * x, 0));
  const C = { x, y };

  return {
    points: { A, B, C },
    labels: [
      { name: 'A', anchor: 'below left' },
      { name: 'B', anchor: 'below right' },
      { name: 'C', anchor: 'above' },
    ],
    segments: [
      ['A', 'B'],
      ['B', 'C'],
      ['C', 'A'],
    ],
    dashed: [],
    circles: [],
    rightAngles: [],
    polylines: [],
    axes: null,
  };
}

/**
 * Hai tiếp tuyến kẻ từ A tới đường tròn (O; R).
 *
 * Requires A to be strictly outside the circle. The tangent points are solved
 * analytically, so the right angles at B and C are true by construction.
 */
function circleTangents(params: Record<string, unknown>): Scene {
  const r = length(params, 'r');
  const d = length(params, 'd');

  if (d <= r) {
    throw new FigureError(
      `Điểm A cách tâm ${d} nhưng bán kính là ${r}: A nằm trong hoặc trên đường tròn nên không có tiếp tuyến.`,
      'point_inside_circle',
    );
  }

  const O = { x: 0, y: 0 };
  const A = { x: d, y: 0 };
  const x = (r * r) / d;
  const y = (r * Math.sqrt(d * d - r * r)) / d;
  const B = { x, y };
  const C = { x, y: -y };

  return {
    points: { O, A, B, C },
    labels: [
      { name: 'O', anchor: 'left' },
      { name: 'A', anchor: 'right' },
      { name: 'B', anchor: 'above right' },
      { name: 'C', anchor: 'below right' },
    ],
    segments: [
      ['A', 'B'],
      ['A', 'C'],
      ['O', 'B'],
      ['O', 'C'],
    ],
    dashed: [],
    circles: [{ center: 'O', radius: r }],
    rightAngles: [
      { at: 'B', from: 'A', to: 'O', size: 0.26 },
      { at: 'C', from: 'A', to: 'O', size: 0.26 },
    ],
    polylines: [],
    axes: null,
  };
}

/**
 * Đồ thị y = ax² + bx + c.
 *
 * The curve is sampled here, so the vertex and the axis ranges are known values
 * rather than something TeX decided.
 */
function parabola(params: Record<string, unknown>): Scene {
  const a = num(params, 'a');
  const b = num(params, 'b');
  const c = num(params, 'c');

  if (a === 0) {
    throw new FigureError('Hệ số a phải khác 0 thì mới là parabol.', 'not_parabola');
  }

  const vertexX = -b / (2 * a);
  const vertexY = a * vertexX * vertexX + b * vertexX + c;

  // The domain is chosen so the drawing stays roughly square.
  //
  // Over [x0 - s, x0 + s] the curve is 2s wide and |a|s² tall, so a steep or
  // wide-sampled parabola becomes a thin streak tens of centimetres long — far
  // taller than an A4 page. Capping |a|s² at 4s keeps height ≈ width.
  const requested = Number(params.span);
  const wanted = Number.isFinite(requested) && requested > 0 ? requested : 2;
  const halfSpan = Math.max(0.5, Math.min(wanted, 4 / Math.abs(a)));

  const xMin = vertexX - halfSpan;
  const xMax = vertexX + halfSpan;

  // Sample the curve densely; the polyline is visually smooth at print size.
  const samples = 97;
  const curve: Array<[number, number]> = [];
  for (let i = 0; i < samples; i += 1) {
    const x = xMin + ((xMax - xMin) * i) / (samples - 1);
    curve.push([x, a * x * x + b * x + c]);
  }

  // Axes span enough to contain both the curve and the origin.
  const ys = curve.map(([, y]) => y);
  const yLo = Math.min(...ys, 0);
  const yHi = Math.max(...ys, 0);
  const xLo = Math.min(xMin, 0);
  const xHi = Math.max(xMax, 0);

  return {
    points: { V: { x: vertexX, y: vertexY }, O: { x: 0, y: 0 } },
    labels: [],
    segments: [],
    dashed: [],
    circles: [],
    rightAngles: [],
    polylines: [{ points: curve }],
    axes: { xRange: [xLo, xHi], yAt: Math.min(Math.max(0, yLo), yHi) },
  };
}

/** Human-readable description of a kind, used by the insert dialog. */
/**
 * Đường tròn (O; R) đường kính AB, tiếp tuyến tại C cắt hai tiếp tuyến tại A và B
 * lần lượt ở M và N; tùy chọn I = OM ∩ AC, J = ON ∩ BC.
 */
function semicircleTangents(params: Record<string, unknown>): Scene {
  const r = params.r !== undefined ? length(params, 'r') : 2.5;
  const rawAngle = params.angle !== undefined ? num(params, 'angle') : 55;
  const angleDeg = Math.max(25, Math.min(155, rawAngle));
  const showIJ = params.showIJ !== false && params.showIJ !== 'false';
  const connectIJ = params.connectIJ === true || params.connectIJ === 'true';

  const theta = (angleDeg * Math.PI) / 180;
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const O = { x: 0, y: 0 };
  const A = { x: -r, y: 0 };
  const B = { x: r, y: 0 };
  const C = { x: r * cosT, y: r * sinT };
  const M = { x: -r, y: (r * (1 + cosT)) / sinT };
  const N = { x: r, y: (r * (1 - cosT)) / sinT };
  const I = { x: (A.x + C.x) / 2, y: (A.y + C.y) / 2 };
  const J = { x: (B.x + C.x) / 2, y: (B.y + C.y) / 2 };

  const points: Scene['points'] = showIJ ? { O, A, B, C, M, N, I, J } : { O, A, B, C, M, N };
  const labels: LabelAt[] = [
    { name: 'O', anchor: 'below' },
    { name: 'A', anchor: 'below left' },
    { name: 'B', anchor: 'below right' },
    { name: 'C', anchor: 'above right' },
    { name: 'M', anchor: 'above left' },
    { name: 'N', anchor: 'above right' },
    ...(showIJ
      ? [
          { name: 'I', anchor: 'above left' } as LabelAt,
          { name: 'J', anchor: 'above right' } as LabelAt,
        ]
      : []),
  ];

  const segments: Array<[string, string]> = [
    ['A', 'B'],
    ['A', 'M'],
    ['B', 'N'],
    ['M', 'N'],
    ['O', 'C'],
    ...(showIJ
      ? [
          ['O', 'M'] as [string, string],
          ['O', 'N'] as [string, string],
          ['A', 'C'] as [string, string],
          ['B', 'C'] as [string, string],
        ]
      : []),
  ];

  const dashed: Array<[string, string]> = showIJ && connectIJ ? [['I', 'J']] : [];
  const rightAngles: RightAngle[] = [
    { at: 'A', from: 'O', to: 'M' },
    { at: 'B', from: 'O', to: 'N' },
    { at: 'C', from: 'O', to: 'N' },
    ...(showIJ
      ? [
          { at: 'I', from: 'O', to: 'C', size: 0.22 } as RightAngle,
          { at: 'J', from: 'O', to: 'C', size: 0.22 } as RightAngle,
        ]
      : []),
  ];

  return {
    points,
    labels,
    segments,
    dashed,
    circles: [{ center: 'O', radius: r }],
    rightAngles,
    polylines: [],
    axes: null,
  };
}

type Geo2dStep =
  | { op: 'point'; name: string; x: number; y: number }
  | { op: 'onCircle'; name: string; center: string; r: number; angle: number }
  | { op: 'midpoint'; name: string; a: string; b: string }
  | { op: 'ratio'; name: string; a: string; b: string; t: number }
  | { op: 'foot'; name: string; from: string; a: string; b: string }
  | { op: 'reflect'; name: string; point: string; across: [string, string] | string }
  | { op: 'intersect'; name: string; l1: [string, string]; l2: [string, string] }
  | {
      op: 'intersectLineCircle';
      name: string;
      line: [string, string];
      center: string;
      r?: number;
      through?: string;
      pick?: 0 | 1 | 'farFrom';
      ref?: string;
    }
  | {
      op: 'intersectCircles';
      name: string;
      c1: { center: string; r?: number; through?: string };
      c2: { center: string; r?: number; through?: string };
      pick?: 0 | 1 | 'top' | 'bottom';
    }
  | { op: 'tangentIntersect'; name: string; center: string; r?: number; at: string; line: [string, string] }
  | { op: 'tangentsFrom'; names: [string, string]; from: string; center: string; r?: number; through?: string }
  | {
      op: 'triangleCenter';
      kind: 'circumcenter' | 'incenter' | 'orthocenter' | 'centroid';
      name: string;
      a: string;
      b: string;
      c: string;
    }
  | { op: 'angleBisector'; name: string; a: string; vertex: string; b: string; dist?: number }
  | { op: 'perpAt'; name: string; at: string; to: [string, string]; dist?: number }
  | { op: 'parallelAt'; name: string; at: string; to: [string, string]; dist?: number };

/**
 * General declarative 2D Euclidean geometry solver powered by @mathigon/euclid:
 * computes exact coordinates, intersections, tangents, triangle centers,
 * midpoints, reflections, and perpendicular feet on the server.
 */
function geometry2d(params: Record<string, unknown>): Scene {
  const steps = Array.isArray(params.steps) ? (params.steps as Geo2dStep[]) : [];
  const pts: Record<string, EuclidPoint> = {};

  // Seed initial points if the model supplied `params.points` (object or array) alongside/instead of `point` steps.
  const rawPoints = params.points;
  if (Array.isArray(rawPoints)) {
    for (const item of rawPoints) {
      if (item && typeof item === 'object' && 'name' in item) {
        const rec = item as { name?: unknown; x?: unknown; y?: unknown; coords?: unknown };
        const coords = Array.isArray(rec.coords) ? rec.coords : [rec.x, rec.y];
        if (typeof rec.name === 'string' && Number.isFinite(Number(coords[0])) && Number.isFinite(Number(coords[1]))) {
          pts[rec.name] = new EuclidPoint(Number(coords[0]), Number(coords[1]));
        }
      }
    }
  } else if (rawPoints && typeof rawPoints === 'object') {
    for (const [name, val] of Object.entries(rawPoints as Record<string, unknown>)) {
      if (Array.isArray(val) && val.length >= 2 && Number.isFinite(Number(val[0])) && Number.isFinite(Number(val[1]))) {
        pts[name] = new EuclidPoint(Number(val[0]), Number(val[1]));
      } else if (val && typeof val === 'object') {
        const v = val as { x?: unknown; y?: unknown };
        if (Number.isFinite(Number(v.x)) && Number.isFinite(Number(v.y))) {
          pts[name] = new EuclidPoint(Number(v.x), Number(v.y));
        }
      }
    }
  }

  if (!steps.length && !Object.keys(pts).length) {
    throw new FigureError('Thiếu danh sách bước dựng hình "steps" cho geometry-2d.', 'bad_param');
  }

  const need = (name: string): EuclidPoint => {
    const p = pts[name];
    if (!p) throw new FigureError(`Điểm "${name}" chưa được định nghĩa trước khi dùng.`, 'bad_param');
    return p;
  };
  const radiusOf = (centerName: string, r?: number, through?: string): number => {
    if (typeof r === 'number' && Number.isFinite(r) && r > 0) return r;
    if (through) {
      const d = EuclidPoint.distance(need(centerName), need(through));
      if (d > 1e-6) return d;
    }
    throw new FigureError(`Thiếu bán kính hợp lệ cho đường tròn tâm "${centerName}".`, 'bad_length');
  };

  for (const s of steps) {
    if (!s || typeof s !== 'object') continue;
    switch (s.op) {
      case 'point': {
        const raw = s as unknown as { name?: string; x?: unknown; y?: unknown; coords?: unknown[]; pos?: unknown[] };
        const arr = Array.isArray(raw.coords) ? raw.coords : Array.isArray(raw.pos) ? raw.pos : [raw.x, raw.y];
        if (raw.name && Number.isFinite(Number(arr[0])) && Number.isFinite(Number(arr[1]))) {
          pts[raw.name] = new EuclidPoint(Number(arr[0]), Number(arr[1]));
        }
        break;
      }
      case 'onCircle': {
        const c = need(s.center);
        const rad = (Number(s.angle) * Math.PI) / 180;
        const r = Number(s.r);
        pts[s.name] = new EuclidPoint(c.x + r * Math.cos(rad), c.y + r * Math.sin(rad));
        break;
      }
      case 'midpoint':
        pts[s.name] = EuclidPoint.interpolate(need(s.a), need(s.b), 0.5);
        break;
      case 'ratio':
        pts[s.name] = EuclidPoint.interpolate(need(s.a), need(s.b), Number(s.t));
        break;
      case 'foot': {
        const line = new Line(need(s.a), need(s.b));
        pts[s.name] = line.project(need(s.from));
        break;
      }
      case 'reflect': {
        const p = need(s.point);
        if (Array.isArray(s.across)) {
          const line = new Line(need(s.across[0]), need(s.across[1]));
          pts[s.name] = p.reflect(line);
        } else {
          const c = need(s.across);
          pts[s.name] = new EuclidPoint(2 * c.x - p.x, 2 * c.y - p.y);
        }
        break;
      }
      case 'intersect': {
        if (!Array.isArray(s.l1) || s.l1.length < 2 || !Array.isArray(s.l2) || s.l2.length < 2) {
          throw new FigureError(`Bước intersect "${s.name}" thiếu l1 hoặc l2 dạng ["A","B"].`, 'bad_param');
        }
        const hits = intersections(new Line(need(s.l1[0]), need(s.l1[1])), new Line(need(s.l2[0]), need(s.l2[1])));
        if (!hits.length) {
          throw new FigureError(`Hai đường thẳng tạo "${s.name}" song song hoặc trùng nhau.`, 'bad_geometry');
        }
        pts[s.name] = hits[0];
        break;
      }
      case 'intersectLineCircle': {
        if (!Array.isArray(s.line) || s.line.length < 2) {
          throw new FigureError(`Bước intersectLineCircle "${s.name}" thiếu line dạng ["A","B"].`, 'bad_param');
        }
        const c = need(s.center);
        const r = radiusOf(s.center, s.r, s.through);
        const hits = intersections(new Line(need(s.line[0]), need(s.line[1])), new Circle(c, r));
        if (!hits.length) {
          throw new FigureError(`Đường thẳng và đường tròn không cắt nhau tại "${s.name}".`, 'bad_geometry');
        }
        if (s.pick === 'farFrom' && s.ref && hits.length > 1) {
          const refPt = need(s.ref);
          pts[s.name] =
            EuclidPoint.distance(hits[0], refPt) >= EuclidPoint.distance(hits[1], refPt) ? hits[0] : hits[1];
        } else {
          const idx = s.pick === 1 && hits.length > 1 ? 1 : 0;
          pts[s.name] = hits[idx];
        }
        break;
      }
      case 'intersectCircles': {
        if (!s.c1?.center || !s.c2?.center) {
          throw new FigureError(`Bước intersectCircles "${s.name}" thiếu c1 hoặc c2.`, 'bad_param');
        }
        const c1 = new Circle(need(s.c1.center), radiusOf(s.c1.center, s.c1.r, s.c1.through));
        const c2 = new Circle(need(s.c2.center), radiusOf(s.c2.center, s.c2.r, s.c2.through));
        const hits = intersections(c1, c2);
        if (!hits.length) {
          throw new FigureError(`Hai đường tròn không cắt nhau tại "${s.name}".`, 'bad_geometry');
        }
        if (s.pick === 'top' && hits.length > 1) {
          pts[s.name] = hits[0].y >= hits[1].y ? hits[0] : hits[1];
        } else if (s.pick === 'bottom' && hits.length > 1) {
          pts[s.name] = hits[0].y <= hits[1].y ? hits[0] : hits[1];
        } else {
          pts[s.name] = hits[s.pick === 1 && hits.length > 1 ? 1 : 0];
        }
        break;
      }
      case 'tangentIntersect': {
        if (!Array.isArray(s.line) || s.line.length < 2) {
          throw new FigureError(`Bước tangentIntersect "${s.name}" thiếu line dạng ["A","B"].`, 'bad_param');
        }
        const c = need(s.center);
        const tPt = need(s.at);
        const r = EuclidPoint.distance(c, tPt);
        const circle = new Circle(c, r);
        const offset = Math.atan2(tPt.y - c.y, tPt.x - c.x) / (2 * Math.PI);
        const tangent = circle.tangentAt(((offset % 1) + 1) % 1);
        const hits = intersections(tangent, new Line(need(s.line[0]), need(s.line[1])));
        if (!hits.length) {
          throw new FigureError(`Tiếp tuyến tại "${s.at}" song song đường thẳng.`, 'bad_geometry');
        }
        pts[s.name] = hits[0];
        break;
      }
      case 'tangentsFrom': {
        if (!Array.isArray(s.names) || s.names.length < 2) {
          throw new FigureError('Bước tangentsFrom thiếu names dạng ["T1","T2"].', 'bad_param');
        }
        const p = need(s.from);
        const c = need(s.center);
        const r = radiusOf(s.center, s.r, s.through);
        const d = EuclidPoint.distance(p, c);
        if (d <= r + 1e-6) {
          throw new FigureError(`Điểm "${s.from}" phải nằm ngoài đường tròn tâm "${s.center}".`, 'bad_geometry');
        }
        const mid = EuclidPoint.interpolate(p, c, 0.5);
        const thales = new Circle(mid, d / 2);
        const hits = intersections(new Circle(c, r), thales);
        if (hits.length < 2) {
          throw new FigureError(`Không tìm được hai tiếp điểm từ "${s.from}".`, 'bad_geometry');
        }
        // Order consistently: upper/left first
        const sorted = [...hits].sort((u, v) => v.y - u.y || u.x - v.x);
        pts[s.names[0]] = sorted[0];
        pts[s.names[1]] = sorted[1];
        break;
      }
      case 'triangleCenter': {
        const tri = new Triangle(need(s.a), need(s.b), need(s.c));
        switch (s.kind) {
          case 'circumcenter': {
            const cc = tri.circumcircle;
            if (!cc) throw new FigureError(`Ba điểm "${s.a}, ${s.b}, ${s.c}" thẳng hàng.`, 'bad_geometry');
            pts[s.name] = cc.c;
            break;
          }
          case 'incenter': {
            const ic = tri.incircle;
            if (!ic) throw new FigureError(`Ba điểm "${s.a}, ${s.b}, ${s.c}" thẳng hàng.`, 'bad_geometry');
            pts[s.name] = ic.c;
            break;
          }
          case 'orthocenter':
            pts[s.name] = tri.orthocenter;
            break;
          case 'centroid': {
            const A = need(s.a);
            const B = need(s.b);
            const C = need(s.c);
            pts[s.name] = new EuclidPoint((A.x + B.x + C.x) / 3, (A.y + B.y + C.y) / 3);
            break;
          }
        }
        break;
      }
      case 'angleBisector': {
        const A = need(s.a);
        const V = need(s.vertex);
        const B = need(s.b);
        const u1 = A.subtract(V).unitVector;
        const u2 = B.subtract(V).unitVector;
        const dir = u1.add(u2).unitVector;
        const dist = Number.isFinite(s.dist) ? Number(s.dist) : 2;
        pts[s.name] = V.add(dir.scale(dist));
        break;
      }
      case 'perpAt': {
        const at = need(s.at);
        const p1 = need(s.to[0]);
        const p2 = need(s.to[1]);
        const perp = new Line(p1, p2).perpendicularVector;
        const d = Number.isFinite(s.dist) ? Number(s.dist) : 1;
        pts[s.name] = at.add(perp.scale(d));
        break;
      }
      case 'parallelAt': {
        const at = need(s.at);
        const p1 = need(s.to[0]);
        const p2 = need(s.to[1]);
        const dir = p2.subtract(p1).unitVector;
        const d = Number.isFinite(s.dist) ? Number(s.dist) : 2;
        pts[s.name] = at.add(dir.scale(d));
        break;
      }
    }
  }

  const points: Scene['points'] = {};
  for (const [k, v] of Object.entries(pts)) {
    points[k] = { x: v.x, y: v.y };
  }

  const rawCircles = Array.isArray(params.circles)
    ? (params.circles as Array<{ center?: string; radius?: number; r?: number; through?: string }>)
    : [];
  const circles = rawCircles
    .filter((c) => c && typeof c.center === 'string')
    .map((c) => ({
      center: c.center!,
      radius: radiusOf(c.center!, c.radius ?? c.r, c.through),
    }));

  const parsePairList = (input: unknown): Array<[string, string]> => {
    if (!Array.isArray(input)) return [];
    const out: Array<[string, string]> = [];
    for (const item of input) {
      if (Array.isArray(item) && item.length >= 2 && typeof item[0] === 'string' && typeof item[1] === 'string') {
        out.push([item[0], item[1]]);
      } else if (item && typeof item === 'object') {
        const rec = item as { from?: unknown; to?: unknown; a?: unknown; b?: unknown };
        const p1 = rec.from ?? rec.a;
        const p2 = rec.to ?? rec.b;
        if (typeof p1 === 'string' && typeof p2 === 'string') out.push([p1, p2]);
      }
    }
    return out;
  };
  const rawSegments = parsePairList(params.segments);
  const rawDashed = parsePairList(params.dashed);
  const rawRightAngles = Array.isArray(params.rightAngles) ? (params.rightAngles as RightAngle[]) : [];
  const rawLabels = Array.isArray(params.labels) ? (params.labels as LabelAt[]) : [];

  const validAnchors = new Set<Anchor>([
    'above',
    'below',
    'left',
    'right',
    'above left',
    'above right',
    'below left',
    'below right',
  ]);
  const labels: LabelAt[] = rawLabels.length
    ? rawLabels.map((l) => ({
        name: l.name,
        anchor: validAnchors.has(l.anchor) ? l.anchor : 'above right',
        text: l.text,
      }))
    : Object.keys(points).map((name) => ({ name, anchor: 'above right' as Anchor }));

  return {
    points,
    labels,
    segments: rawSegments,
    dashed: rawDashed,
    circles,
    rightAngles: rawRightAngles,
    polylines: [],
    axes: null,
  };
}

export const FIGURE_META: Record<
  FigureKind,
  { label: string; description: string; fields: Array<{ key: string; label: string; def: number }> }
> = {
  'triangle-right': {
    label: 'Tam giác vuông',
    description: 'Tam giác ABC vuông tại A, có thể kèm đường cao AH.',
    fields: [
      { key: 'ab', label: 'AB (cm)', def: 6 },
      { key: 'ac', label: 'AC (cm)', def: 8 },
    ],
  },
  'triangle-sides': {
    label: 'Tam giác biết ba cạnh',
    description: 'Dựng tam giác từ độ dài ba cạnh (a = BC, b = CA, c = AB).',
    fields: [
      { key: 'a', label: 'a = BC', def: 5 },
      { key: 'b', label: 'b = CA', def: 6 },
      { key: 'c', label: 'c = AB', def: 7 },
    ],
  },
  'circle-tangents': {
    label: 'Hai tiếp tuyến',
    description: 'Hai tiếp tuyến kẻ từ điểm A nằm ngoài đường tròn (O; R).',
    fields: [
      { key: 'r', label: 'Bán kính R', def: 2 },
      { key: 'd', label: 'Khoảng cách OA', def: 4 },
    ],
  },
  'semicircle-tangents': {
    label: 'Tiếp tuyến nửa đường tròn',
    description: 'Đường tròn (O; R) đường kính AB, tiếp tuyến tại C cắt tiếp tuyến tại A, B ở M, N.',
    fields: [
      { key: 'r', label: 'Bán kính R', def: 2.5 },
      { key: 'angle', label: 'Góc BOC (độ)', def: 55 },
    ],
  },
  parabola: {
    label: 'Parabol',
    description: 'Đồ thị hàm số y = ax² + bx + c cùng hệ trục.',
    fields: [
      { key: 'a', label: 'a', def: 1 },
      { key: 'b', label: 'b', def: 0 },
      { key: 'c', label: 'c', def: 0 },
    ],
  },
  'geometry-2d': {
    label: 'Hình học 2D (tự động tính tọa độ)',
    description: 'Dựng hình học phẳng tổng quát qua các ràng buộc tiếp tuyến, giao điểm, trung điểm.',
    fields: [],
  },
};
