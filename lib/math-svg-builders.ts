/**
 * Zero-dependency, zero-eval SVG builders for Vietnamese K-12 math exam authoring:
 *   1. Safe recursive-descent math expression evaluator (no `eval` / `new Function`).
 *   2. General 2D function grapher (`y = f(x)`) with asymptotes, discontinuity splitting & points.
 *   3. Variation table (`Bảng biến thiên`) with diagonal arrows `↗`/`↘` and double bars `||`.
 *   4. Interactive 3D solids (`Chóp`, `Lăng trụ`, `Hộp`, `Trụ`, `Nón`, `Cầu`) with hidden dashed edges.
 */

export const GRAPH_CURVE_COLORS = ['#111827', '#2563eb', '#dc2626'] as const;

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtNum(n: number): string {
  const r = Math.round(n * 100) / 100;
  if (Object.is(r, -0)) return '0';
  return String(r).replace('.', ',');
}

// ---------------------------------------------------------------------------
// 1. Safe recursive-descent math expression parser
// ---------------------------------------------------------------------------
type Tok =
  | { kind: 'num'; val: number }
  | { kind: 'id'; val: string }
  | { kind: 'op'; val: string }
  | { kind: 'lp' }
  | { kind: 'rp' }
  | { kind: 'comma' };

const FUNCS: Record<string, (x: number, y?: number) => number> = {
  sin: (x) => Math.sin(x),
  cos: (x) => Math.cos(x),
  tan: (x) => Math.tan(x),
  tg: (x) => Math.tan(x),
  cot: (x) => 1 / Math.tan(x),
  cotg: (x) => 1 / Math.tan(x),
  asin: (x) => Math.asin(x),
  acos: (x) => Math.acos(x),
  atan: (x) => Math.atan(x),
  sqrt: (x) => (x < 0 ? Number.NaN : Math.sqrt(x)),
  cbrt: (x) => Math.cbrt(x),
  abs: (x) => Math.abs(x),
  ln: (x) => (x <= 0 ? Number.NaN : Math.log(x)),
  log: (x, base) => (x <= 0 ? Number.NaN : base !== undefined ? Math.log(x) / Math.log(base) : Math.log10(x)),
  log2: (x) => (x <= 0 ? Number.NaN : Math.log2(x)),
  exp: (x) => Math.exp(x),
  floor: (x) => Math.floor(x),
  ceil: (x) => Math.ceil(x),
};

function tokenize(raw: string): Tok[] {
  const s = raw
    .replace(/,/g, '.')
    .replace(/−|–/g, '-')
    .replace(/×|·/g, '*')
    .replace(/÷|:/g, '/')
    .replace(/π/g, 'pi')
    .trim();
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j += 1;
      const val = Number(s.slice(i, j));
      if (!Number.isFinite(val)) return [];
      out.push({ kind: 'num', val });
      i = j;
      continue;
    }
    if (/[A-Za-z]/.test(ch)) {
      let j = i;
      while (j < s.length && /[A-Za-z0-9]/.test(s[j])) j += 1;
      out.push({ kind: 'id', val: s.slice(i, j).toLowerCase() });
      i = j;
      continue;
    }
    if ('+-*/^'.includes(ch)) {
      out.push({ kind: 'op', val: ch });
      i += 1;
      continue;
    }
    if (ch === '(') {
      out.push({ kind: 'lp' });
      i += 1;
      continue;
    }
    if (ch === ')') {
      out.push({ kind: 'rp' });
      i += 1;
      continue;
    }
    if (ch === ';') {
      out.push({ kind: 'comma' });
      i += 1;
      continue;
    }
    return [];
  }

  // Insert implicit `*` (e.g. 2x -> 2*x, 2(x+1) -> 2*(x+1), x sin(x) -> x*sin(x), (x)(x) -> (x)*(x)).
  const withMul: Tok[] = [];
  for (let k = 0; k < out.length; k += 1) {
    const cur = out[k];
    if (k > 0) {
      const prev = out[k - 1];
      const prevIsVal =
        prev.kind === 'num' ||
        prev.kind === 'rp' ||
        (prev.kind === 'id' && !FUNCS[prev.val]);
      const curStartsVal = cur.kind === 'id' || cur.kind === 'lp' || cur.kind === 'num';
      if (prevIsVal && curStartsVal) {
        withMul.push({ kind: 'op', val: '*' });
      }
    }
    withMul.push(cur);
  }
  return withMul;
}

export function compileMathExpr(raw: string): ((x: number) => number) | null {
  const cleaned = raw.replace(/^y\s*=\s*|^f\s*\(\s*x\s*\)\s*=\s*/i, '').trim();
  if (!cleaned || cleaned.length > 200) return null;
  const tokens = tokenize(cleaned);
  if (!tokens.length) return null;

  return (x: number) => {
    let pos = 0;
    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    const parseAdd = (): number => {
      let left = parseMul();
      while (peek()?.kind === 'op' && ((peek() as { val: string }).val === '+' || (peek() as { val: string }).val === '-')) {
        const op = (consume() as { val: string }).val;
        const right = parseMul();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };

    const parseMul = (): number => {
      let left = parseUnary();
      while (peek()?.kind === 'op' && ((peek() as { val: string }).val === '*' || (peek() as { val: string }).val === '/')) {
        const op = (consume() as { val: string }).val;
        const right = parseUnary();
        left = op === '*' ? left * right : right === 0 ? Number.NaN : left / right;
      }
      return left;
    };

    const parseUnary = (): number => {
      if (peek()?.kind === 'op') {
        const op = (peek() as { val: string }).val;
        if (op === '+') {
          consume();
          return parseUnary();
        }
        if (op === '-') {
          consume();
          return -parsePow();
        }
      }
      return parsePow();
    };

    const parsePow = (): number => {
      const base = parsePrimary();
      if (peek()?.kind === 'op' && (peek() as { val: string }).val === '^') {
        consume();
        const exp = parseUnary();
        return Math.pow(base, exp);
      }
      return base;
    };

    const parsePrimary = (): number => {
      const t = consume();
      if (!t) return Number.NaN;
      if (t.kind === 'num') return t.val;
      if (t.kind === 'lp') {
        const v = parseAdd();
        if (peek()?.kind === 'rp') consume();
        return v;
      }
      if (t.kind === 'id') {
        if (t.val === 'x') return x;
        if (t.val === 'pi') return Math.PI;
        if (t.val === 'e') return Math.E;
        const fn = FUNCS[t.val];
        if (fn) {
          if (peek()?.kind === 'lp') {
            consume();
            const a = parseAdd();
            let b: number | undefined;
            if (peek()?.kind === 'comma') {
              consume();
              b = parseAdd();
            }
            if (peek()?.kind === 'rp') consume();
            return fn(a, b);
          }
          return fn(parsePrimary());
        }
      }
      return Number.NaN;
    };

    const val = parseAdd();
    return Number.isFinite(val) ? val : Number.NaN;
  };
}

// ---------------------------------------------------------------------------
// 2. General Function Grapher SVG
// ---------------------------------------------------------------------------
export type GraphCurve = {
  expr: string;
  color: string;
  label?: string;
};

export type GraphPoint = {
  x: number;
  y: number;
  label?: string;
  project?: boolean;
};

export type FunctionGraphSpec = {
  curves: GraphCurve[];
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  showGrid?: boolean;
  vAsymptotes?: number[];
  hAsymptotes?: number[];
  points?: GraphPoint[];
};

export const GRAPH_PRESETS: Array<{ label: string; spec: FunctionGraphSpec }> = [
  {
    label: 'Bậc 3',
    spec: {
      curves: [{ expr: 'x^3 - 3x + 1', color: '#111827', label: 'y = x³ - 3x + 1' }],
      xMin: -3, xMax: 3, yMin: -3, yMax: 5, showGrid: true,
      points: [
        { x: -1, y: 3, label: '(-1; 3)', project: true },
        { x: 1, y: -1, label: '(1; -1)', project: true },
      ],
    },
  },
  {
    label: 'Bậc 4 trùng phương',
    spec: {
      curves: [{ expr: 'x^4 - 2x^2', color: '#111827', label: 'y = x⁴ - 2x²' }],
      xMin: -2.5, xMax: 2.5, yMin: -2, yMax: 4, showGrid: true,
      points: [
        { x: -1, y: -1, project: true },
        { x: 1, y: -1, project: true },
        { x: 0, y: 0 },
      ],
    },
  },
  {
    label: 'Phân thức 1/1',
    spec: {
      curves: [{ expr: '(2x - 1)/(x - 1)', color: '#111827' }],
      xMin: -3, xMax: 5, yMin: -2, yMax: 6, showGrid: true,
      vAsymptotes: [1],
      hAsymptotes: [2],
    },
  },
  {
    label: 'Parabol & Đường thẳng',
    spec: {
      curves: [
        { expr: 'x^2', color: '#111827', label: 'P' },
        { expr: 'x + 2', color: '#2563eb', label: 'd' },
      ],
      xMin: -3, xMax: 4, yMin: -1, yMax: 6, showGrid: true,
      points: [
        { x: -1, y: 1, project: true },
        { x: 2, y: 4, project: true },
      ],
    },
  },
  {
    label: 'y = sin(x)',
    spec: {
      curves: [{ expr: 'sin(x)', color: '#111827', label: 'y = sin x' }],
      xMin: -6.5, xMax: 6.5, yMin: -1.8, yMax: 1.8, showGrid: true,
    },
  },
  {
    label: 'y = 2^x & ln(x)',
    spec: {
      curves: [
        { expr: '2^x', color: '#111827' },
        { expr: 'ln(x)', color: '#dc2626' },
      ],
      xMin: -3, xMax: 5, yMin: -3, yMax: 6, showGrid: true,
    },
  },
];

function shortHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36).slice(0, 6);
}

export function renderFunctionGraphSvg(spec: FunctionGraphSpec): string {
  const uid = shortHash(JSON.stringify(spec));
  const clipId = `gclip-${uid}`;
  const arrId = `garr-${uid}`;
  const W = 400;
  const H = 310;
  const pad = 28;
  const plotW = W - pad * 2;
  const plotH = H - pad * 2;
  const xMin = Math.min(spec.xMin, spec.xMax - 0.5);
  const xMax = Math.max(spec.xMax, spec.xMin + 0.5);
  const yMin = Math.min(spec.yMin, spec.yMax - 0.5);
  const yMax = Math.max(spec.yMax, spec.yMin + 0.5);

  const sx = (x: number) => pad + ((x - xMin) / (xMax - xMin)) * plotW;
  const sy = (y: number) => pad + ((yMax - y) / (yMax - yMin)) * plotH;

  const ox = Math.max(pad, Math.min(W - pad, sx(0)));
  const oy = Math.max(pad, Math.min(H - pad, sy(0)));
  const stepX = Math.max(1, Math.ceil((xMax - xMin) / 10));
  const stepY = Math.max(1, Math.ceil((yMax - yMin) / 10));

  const pieces: string[] = [
    `<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`,
    `<defs>
      <clipPath id="${clipId}"><rect x="${pad}" y="${pad}" width="${plotW}" height="${plotH}"/></clipPath>
      <marker id="${arrId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M 0 1 L 10 5 L 0 9 z" fill="#111827"/></marker>
    </defs>`,
  ];

  // Grid
  if (spec.showGrid !== false) {
    for (let x = Math.ceil(xMin); x <= Math.floor(xMax); x += stepX) {
      const px = sx(x).toFixed(1);
      pieces.push(`<line x1="${px}" y1="${pad}" x2="${px}" y2="${H - pad}" stroke="#e5e7eb" stroke-width="0.9"/>`);
    }
    for (let y = Math.ceil(yMin); y <= Math.floor(yMax); y += stepY) {
      const py = sy(y).toFixed(1);
      pieces.push(`<line x1="${pad}" y1="${py}" x2="${W - pad}" y2="${py}" stroke="#e5e7eb" stroke-width="0.9"/>`);
    }
  }

  // Asymptotes
  for (const va of spec.vAsymptotes ?? []) {
    if (!Number.isFinite(va) || va < xMin || va > xMax) continue;
    const px = sx(va).toFixed(1);
    pieces.push(`<line x1="${px}" y1="${pad}" x2="${px}" y2="${H - pad}" stroke="#6b7280" stroke-width="1.2" stroke-dasharray="5,4"/>`);
  }
  for (const ha of spec.hAsymptotes ?? []) {
    if (!Number.isFinite(ha) || ha < yMin || ha > yMax) continue;
    const py = sy(ha).toFixed(1);
    pieces.push(`<line x1="${pad}" y1="${py}" x2="${W - pad}" y2="${py}" stroke="#6b7280" stroke-width="1.2" stroke-dasharray="5,4"/>`);
  }

  // Axes
  pieces.push(
    `<line x1="${pad - 6}" y1="${oy.toFixed(1)}" x2="${W - pad + 10}" y2="${oy.toFixed(1)}" stroke="#111827" stroke-width="1.4" marker-end="url(#${arrId})"/>`,
    `<line x1="${ox.toFixed(1)}" y1="${H - pad + 6}" x2="${ox.toFixed(1)}" y2="${pad - 10}" stroke="#111827" stroke-width="1.4" marker-end="url(#${arrId})"/>`,
    `<text x="${W - pad + 13}" y="${(oy + 4).toFixed(1)}" font-family="Times New Roman, serif" font-size="14" font-style="italic" fill="#111827">x</text>`,
    `<text x="${(ox + 6).toFixed(1)}" y="${pad - 8}" font-family="Times New Roman, serif" font-size="14" font-style="italic" fill="#111827">y</text>`,
  );

  if (xMin <= 0 && xMax >= 0 && yMin <= 0 && yMax >= 0) {
    pieces.push(`<text x="${(ox - 12).toFixed(1)}" y="${(oy + 14).toFixed(1)}" font-family="Times New Roman, serif" font-size="13" font-style="italic" fill="#111827">O</text>`);
  }

  // Tick labels
  for (let x = Math.ceil(xMin); x <= Math.floor(xMax); x += stepX) {
    if (x === 0) continue;
    const px = sx(x).toFixed(1);
    pieces.push(`<line x1="${px}" y1="${(oy - 2.5).toFixed(1)}" x2="${px}" y2="${(oy + 2.5).toFixed(1)}" stroke="#111827" stroke-width="1"/>`);
    pieces.push(`<text x="${px}" y="${(oy + 14).toFixed(1)}" text-anchor="middle" font-family="Times New Roman, serif" font-size="11.5" fill="#111827">${x}</text>`);
  }
  for (let y = Math.ceil(yMin); y <= Math.floor(yMax); y += stepY) {
    if (y === 0) continue;
    const py = sy(y).toFixed(1);
    pieces.push(`<line x1="${(ox - 2.5).toFixed(1)}" y1="${py}" x2="${(ox + 2.5).toFixed(1)}" y2="${py}" stroke="#111827" stroke-width="1"/>`);
    pieces.push(`<text x="${(ox - 6).toFixed(1)}" y="${(Number(py) + 4).toFixed(1)}" text-anchor="end" font-family="Times New Roman, serif" font-size="11.5" fill="#111827">${y}</text>`);
  }

  // Curves (clipped with discontinuity detection)
  const samples = 520;
  const dx = (xMax - xMin) / samples;
  const jumpLimit = (yMax - yMin) * 1.4;
  pieces.push(`<g clip-path="url(#${clipId})">`);
  for (const curve of spec.curves) {
    if (!curve.expr.trim()) continue;
    const fn = compileMathExpr(curve.expr);
    if (!fn) continue;
    const stroke = /^#[0-9a-f]{3,6}$/i.test(curve.color) ? curve.color : '#111827';
    let pathD = '';
    let prevY: number | null = null;
    for (let i = 0; i <= samples; i += 1) {
      const x = xMin + i * dx;
      const y = fn(x);
      if (!Number.isFinite(y) || y < yMin - jumpLimit || y > yMax + jumpLimit) {
        prevY = null;
        continue;
      }
      if (prevY !== null && Math.abs(y - prevY) > jumpLimit) {
        prevY = null;
      }
      const cmd = prevY === null ? 'M' : 'L';
      pathD += `${cmd}${sx(x).toFixed(2)},${sy(y).toFixed(2)}`;
      prevY = y;
    }
    if (pathD) {
      pieces.push(`<path d="${pathD}" fill="none" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`);
    }
  }
  pieces.push('</g>');

  // Highlighted points
  for (const pt of spec.points ?? []) {
    if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) continue;
    const px = sx(pt.x);
    const py = sy(pt.y);
    if (pt.project) {
      pieces.push(`<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${px.toFixed(1)}" y2="${oy.toFixed(1)}" stroke="#6b7280" stroke-width="1" stroke-dasharray="3,3"/>`);
      pieces.push(`<line x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${ox.toFixed(1)}" y2="${py.toFixed(1)}" stroke="#6b7280" stroke-width="1" stroke-dasharray="3,3"/>`);
    }
    pieces.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="3.2" fill="#111827"/>`);
    if (pt.label?.trim()) {
      pieces.push(`<text x="${(px + 6).toFixed(1)}" y="${(py - 6).toFixed(1)}" font-family="Times New Roman, serif" font-size="11.5" fill="#111827">${esc(pt.label.trim())}</text>`);
    } else if (pt.x !== 0 || pt.y !== 0) {
      pieces.push(`<text x="${(px + 5).toFixed(1)}" y="${(py - 5).toFixed(1)}" font-family="Times New Roman, serif" font-size="10.5" fill="#374151">(${fmtNum(pt.x)}; ${fmtNum(pt.y)})</text>`);
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-label="Đồ thị hàm số">${pieces.join('')}</svg>`;
}

// ---------------------------------------------------------------------------
// 3. Variation Table (Bảng biến thiên) SVG
// ---------------------------------------------------------------------------
export type VariationNode = {
  x: string;
  /** Mark in y' row directly under x: '', '0', or '||' */
  ypMark: '' | '0' | '||';
  /** Vertical level in y row: 'top' | 'mid' | 'bot' */
  yPos: 'top' | 'mid' | 'bot';
  /** Value shown in y row (for '||' double bar, split left/right with '||', e.g. '+∞ || -∞') */
  yVal: string;
  /** Optional split yPos when ypMark === '||' */
  yPosRight?: 'top' | 'mid' | 'bot';
};

export type VariationTableSpec = {
  xLabel?: string;
  ypLabel?: string;
  yLabel?: string;
  nodes: VariationNode[];
  /** Sign between node i and node i+1: '+', '-', or '' */
  signs: Array<'+' | '-' | ''>;
};

export const BBT_PRESETS: Array<{ label: string; spec: VariationTableSpec }> = [
  {
    label: 'Bậc 2 (a > 0)',
    spec: {
      nodes: [
        { x: '-∞', ypMark: '', yPos: 'top', yVal: '+∞' },
        { x: '1', ypMark: '0', yPos: 'bot', yVal: '-2' },
        { x: '+∞', ypMark: '', yPos: 'top', yVal: '+∞' },
      ],
      signs: ['-', '+'],
    },
  },
  {
    label: 'Bậc 3 (2 cực trị)',
    spec: {
      nodes: [
        { x: '-∞', ypMark: '', yPos: 'bot', yVal: '-∞' },
        { x: '-1', ypMark: '0', yPos: 'top', yVal: '3' },
        { x: '1', ypMark: '0', yPos: 'bot', yVal: '-1' },
        { x: '+∞', ypMark: '', yPos: 'top', yVal: '+∞' },
      ],
      signs: ['+', '-', '+'],
    },
  },
  {
    label: 'Bậc 4 trùng phương',
    spec: {
      nodes: [
        { x: '-∞', ypMark: '', yPos: 'top', yVal: '+∞' },
        { x: '-1', ypMark: '0', yPos: 'bot', yVal: '-1' },
        { x: '0', ypMark: '0', yPos: 'mid', yVal: '0' },
        { x: '1', ypMark: '0', yPos: 'bot', yVal: '-1' },
        { x: '+∞', ypMark: '', yPos: 'top', yVal: '+∞' },
      ],
      signs: ['-', '+', '-', '+'],
    },
  },
  {
    label: 'Phân thức 1/1 (||)',
    spec: {
      nodes: [
        { x: '-∞', ypMark: '', yPos: 'top', yVal: '2' },
        { x: '1', ypMark: '||', yPos: 'bot', yVal: '-∞ || +∞', yPosRight: 'top' },
        { x: '+∞', ypMark: '', yPos: 'bot', yVal: '2' },
      ],
      signs: ['-', '-'],
    },
  },
];

export function renderVariationTableSvg(spec: VariationTableSpec): string {
  const arrId = `bbtarr-${shortHash(JSON.stringify(spec))}`;
  const nodes = spec.nodes.length >= 2 ? spec.nodes : BBT_PRESETS[0].spec.nodes;
  const n = nodes.length;
  const labelW = 54;
  const colW = n <= 3 ? 150 : n === 4 ? 120 : 102;
  const W = labelW + (n - 1) * colW + 44;
  const row1H = 34;
  const row2H = 34;
  const row3H = 92;
  const H = row1H + row2H + row3H + 2;

  const yRow1Mid = 1 + row1H / 2 + 5;
  const yRow2Top = 1 + row1H;
  const yRow2Mid = yRow2Top + row2H / 2 + 5;
  const yRow3Top = yRow2Top + row2H;
  const yRow3Bot = H - 1;

  const posToY = (p: 'top' | 'mid' | 'bot') =>
    p === 'top' ? yRow3Top + 20 : p === 'bot' ? yRow3Bot - 14 : (yRow3Top + yRow3Bot) / 2 + 4;

  const nodeX = (i: number) => labelW + 22 + i * colW;

  const parts: string[] = [
    `<rect x="1" y="1" width="${W - 2}" height="${H - 2}" fill="#ffffff" stroke="#111827" stroke-width="1.4"/>`,
    `<defs>
      <marker id="${arrId}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="#111827"/>
      </marker>
    </defs>`,
    `<line x1="${labelW}" y1="1" x2="${labelW}" y2="${H - 1}" stroke="#111827" stroke-width="1.2"/>`,
    `<line x1="1" y1="${yRow2Top}" x2="${W - 1}" y2="${yRow2Top}" stroke="#111827" stroke-width="1.2"/>`,
    `<line x1="1" y1="${yRow3Top}" x2="${W - 1}" y2="${yRow3Top}" stroke="#111827" stroke-width="1.2"/>`,
    `<text x="${labelW / 2}" y="${yRow1Mid}" text-anchor="middle" font-family="Times New Roman, serif" font-size="15" font-style="italic" fill="#111827">${esc(spec.xLabel || 'x')}</text>`,
    `<text x="${labelW / 2}" y="${yRow2Mid}" text-anchor="middle" font-family="Times New Roman, serif" font-size="15" font-style="italic" fill="#111827">${esc(spec.ypLabel || "y'")}</text>`,
    `<text x="${labelW / 2}" y="${(yRow3Top + yRow3Bot) / 2 + 5}" text-anchor="middle" font-family="Times New Roman, serif" font-size="15" font-style="italic" fill="#111827">${esc(spec.yLabel || 'y')}</text>`,
  ];

  // Nodes (x, y' mark, double bars, y values)
  for (let i = 0; i < n; i += 1) {
    const nd = nodes[i];
    const cx = nodeX(i);
    parts.push(
      `<text x="${cx}" y="${yRow1Mid}" text-anchor="middle" font-family="Times New Roman, serif" font-size="14.5" fill="#111827">${esc(nd.x)}</text>`,
    );

    if (nd.ypMark === '||') {
      // Double vertical bar across y' and y rows
      parts.push(
        `<line x1="${cx - 2.2}" y1="${yRow2Top}" x2="${cx - 2.2}" y2="${yRow3Bot}" stroke="#111827" stroke-width="1.15"/>`,
        `<line x1="${cx + 2.2}" y1="${yRow2Top}" x2="${cx + 2.2}" y2="${yRow3Bot}" stroke="#111827" stroke-width="1.15"/>`,
      );
      const [leftTxt, rightTxt] = nd.yVal.includes('||')
        ? nd.yVal.split('||').map((s) => s.trim())
        : [nd.yVal.trim(), nd.yVal.trim()];
      if (leftTxt) {
        parts.push(
          `<text x="${cx - 8}" y="${posToY(nd.yPos)}" text-anchor="end" font-family="Times New Roman, serif" font-size="13.5" fill="#111827">${esc(leftTxt)}</text>`,
        );
      }
      if (rightTxt) {
        parts.push(
          `<text x="${cx + 8}" y="${posToY(nd.yPosRight ?? nd.yPos)}" text-anchor="start" font-family="Times New Roman, serif" font-size="13.5" fill="#111827">${esc(rightTxt)}</text>`,
        );
      }
    } else {
      if (nd.ypMark === '0') {
        parts.push(
          `<text x="${cx}" y="${yRow2Mid}" text-anchor="middle" font-family="Times New Roman, serif" font-size="14" fill="#111827">0</text>`,
        );
      }
      if (nd.yVal.trim()) {
        parts.push(
          `<text x="${cx}" y="${posToY(nd.yPos)}" text-anchor="middle" font-family="Times New Roman, serif" font-size="14" fill="#111827">${esc(nd.yVal.trim())}</text>`,
        );
      }
    }
  }

  // Signs & arrows between consecutive nodes
  for (let i = 0; i < n - 1; i += 1) {
    const a = nodes[i];
    const b = nodes[i + 1];
    const x1 = nodeX(i) + (a.ypMark === '||' ? 30 : 18);
    const x2 = nodeX(i + 1) - (b.ypMark === '||' ? 30 : 18);
    const midX = (nodeX(i) + nodeX(i + 1)) / 2;
    const sign = spec.signs[i] ?? '';
    if (sign) {
      parts.push(
        `<text x="${midX}" y="${yRow2Mid}" text-anchor="middle" font-family="Times New Roman, serif" font-size="16" font-weight="700" fill="#111827">${sign === '-' ? '−' : '+'}</text>`,
      );
    }
    const startPos = a.ypMark === '||' ? (a.yPosRight ?? a.yPos) : a.yPos;
    const endPos = b.yPos;
    const y1 = posToY(startPos) - 4;
    const y2 = posToY(endPos) - 4;
    if (x2 > x1 + 8) {
      parts.push(
        `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#111827" stroke-width="1.35" marker-end="url(#${arrId})"/>`,
      );
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-label="Bảng biến thiên">${parts.join('')}</svg>`;
}

// ---------------------------------------------------------------------------
// 4. 3D Solid SVG (Hình học không gian)
// ---------------------------------------------------------------------------
export type Solid3dKind =
  | 'pyramid-tri'
  | 'pyramid-rect'
  | 'pyramid-reg'
  | 'prism-tri'
  | 'box'
  | 'cylinder'
  | 'cone'
  | 'sphere';

export const SOLID_3D_OPTIONS: Array<{ id: Solid3dKind; label: string }> = [
  { id: 'pyramid-tri', label: 'Chóp S.ABC (SA ⊥ đáy)' },
  { id: 'pyramid-rect', label: 'Chóp S.ABCD (SA ⊥ đáy)' },
  { id: 'pyramid-reg', label: 'Chóp đều S.ABCD' },
  { id: 'prism-tri', label: 'Lăng trụ ABC.A\'B\'C\'' },
  { id: 'box', label: 'Hình hộp / lập phương' },
  { id: 'cylinder', label: 'Hình trụ' },
  { id: 'cone', label: 'Hình nón' },
  { id: 'sphere', label: 'Hình cầu' },
];

export type Solid3dSpec = {
  kind: Solid3dKind;
  height?: number; // 0.7..1.4
  showRightAngle?: boolean;
};

type P2 = [number, number];

function seg(a: P2, b: P2, dashed = false): string {
  return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="#111827" stroke-width="1.45"${dashed ? ' stroke-dasharray="5,4"' : ''}/>`;
}

function lbl(p: P2, text: string, dx = 0, dy = 0): string {
  return `<text x="${p[0] + dx}" y="${p[1] + dy}" font-family="Times New Roman, serif" font-size="14" font-style="italic" fill="#111827">${esc(text)}</text>`;
}

function rightAngle(v: P2, u: P2, w: P2, size = 10): string {
  const nu = Math.hypot(u[0] - v[0], u[1] - v[1]) || 1;
  const nw = Math.hypot(w[0] - v[0], w[1] - v[1]) || 1;
  const ux = ((u[0] - v[0]) / nu) * size;
  const uy = ((u[1] - v[1]) / nu) * size;
  const wx = ((w[0] - v[0]) / nw) * size;
  const wy = ((w[1] - v[1]) / nw) * size;
  const p1: P2 = [v[0] + ux, v[1] + uy];
  const p2: P2 = [v[0] + ux + wx, v[1] + uy + wy];
  const p3: P2 = [v[0] + wx, v[1] + wy];
  return `<polyline points="${p1[0].toFixed(1)},${p1[1].toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)} ${p3[0].toFixed(1)},${p3[1].toFixed(1)}" fill="none" stroke="#111827" stroke-width="1.1"/>`;
}

export function renderSolid3dSvg(spec: Solid3dSpec): string {
  const W = 280;
  const H = 235;
  const hScale = Math.max(0.7, Math.min(1.4, spec.height ?? 1));
  const dyH = Math.round(135 * hScale);
  const ra = spec.showRightAngle !== false;
  const parts: string[] = [`<rect x="0" y="0" width="${W}" height="${H}" fill="#ffffff"/>`];

  switch (spec.kind) {
    case 'pyramid-tri': {
      const A: P2 = [72, 175];
      const B: P2 = [132, 212];
      const C: P2 = [228, 175];
      const S: P2 = [72, Math.max(24, A[1] - dyH)];
      parts.push(
        seg(A, C, true),
        seg(A, B), seg(B, C), seg(S, A), seg(S, B), seg(S, C),
        ra ? rightAngle(A, S, B) : '',
        lbl(S, 'S', -5, -8), lbl(A, 'A', -16, 4), lbl(B, 'B', -4, 16), lbl(C, 'C', 6, 4),
      );
      break;
    }
    case 'pyramid-rect': {
      const A: P2 = [92, 162];
      const B: P2 = [50, 206];
      const C: P2 = [188, 206];
      const D: P2 = [230, 162];
      const S: P2 = [92, Math.max(22, A[1] - dyH)];
      parts.push(
        seg(S, A, true), seg(A, B, true), seg(A, D, true),
        seg(B, C), seg(C, D), seg(S, B), seg(S, C), seg(S, D),
        ra ? rightAngle(A, S, D) : '',
        lbl(S, 'S', -5, -8), lbl(A, 'A', -15, 2), lbl(B, 'B', -15, 10), lbl(C, 'C', 4, 12), lbl(D, 'D', 6, 4),
      );
      break;
    }
    case 'pyramid-reg': {
      const A: P2 = [92, 162];
      const B: P2 = [50, 206];
      const C: P2 = [188, 206];
      const D: P2 = [230, 162];
      const O: P2 = [140, 184];
      const S: P2 = [140, Math.max(22, O[1] - dyH)];
      parts.push(
        seg(S, A, true), seg(A, B, true), seg(A, D, true),
        seg(A, C, true), seg(B, D, true), seg(S, O, true),
        seg(B, C), seg(C, D), seg(S, B), seg(S, C), seg(S, D),
        ra ? rightAngle(O, S, C) : '',
        `<circle cx="${O[0]}" cy="${O[1]}" r="2.2" fill="#111827"/>`,
        lbl(S, 'S', -4, -8), lbl(A, 'A', -15, 2), lbl(B, 'B', -15, 10), lbl(C, 'C', 4, 12), lbl(D, 'D', 6, 4), lbl(O, 'O', -13, 12),
      );
      break;
    }
    case 'prism-tri': {
      const h = Math.round(120 * hScale);
      const A: P2 = [76, 174];
      const B: P2 = [132, 210];
      const C: P2 = [216, 174];
      const A1: P2 = [A[0], A[1] - h];
      const B1: P2 = [B[0], B[1] - h];
      const C1: P2 = [C[0], C[1] - h];
      parts.push(
        seg(A, C, true),
        seg(A, B), seg(B, C),
        seg(A1, B1), seg(B1, C1), seg(C1, A1),
        seg(A, A1), seg(B, B1), seg(C, C1),
        lbl(A, 'A', -16, 4), lbl(B, 'B', -4, 16), lbl(C, 'C', 6, 4),
        lbl(A1, "A'", -20, -4), lbl(B1, "B'", -6, -8), lbl(C1, "C'", 6, -4),
      );
      break;
    }
    case 'box': {
      const h = Math.round(108 * hScale);
      const A: P2 = [94, 160];
      const B: P2 = [52, 204];
      const C: P2 = [184, 204];
      const D: P2 = [226, 160];
      const A1: P2 = [A[0], A[1] - h];
      const B1: P2 = [B[0], B[1] - h];
      const C1: P2 = [C[0], C[1] - h];
      const D1: P2 = [D[0], D[1] - h];
      parts.push(
        seg(A, B, true), seg(A, D, true), seg(A, A1, true),
        seg(B, C), seg(C, D), seg(B1, C1), seg(C1, D1), seg(D1, A1), seg(A1, B1),
        seg(B, B1), seg(C, C1), seg(D, D1),
        lbl(A, 'A', -14, 2), lbl(B, 'B', -15, 10), lbl(C, 'C', 4, 12), lbl(D, 'D', 6, 4),
        lbl(A1, "A'", -14, -6), lbl(B1, "B'", -18, 2), lbl(C1, "C'", 4, 12), lbl(D1, "D'", 6, -4),
      );
      break;
    }
    case 'cylinder': {
      const cx = 140;
      const rx = 68;
      const ry = 20;
      const topY = Math.max(36, Math.round(188 - 125 * hScale));
      const botY = 188;
      parts.push(
        `<ellipse cx="${cx}" cy="${topY}" rx="${rx}" ry="${ry}" fill="none" stroke="#111827" stroke-width="1.45"/>`,
        `<path d="M ${cx - rx} ${botY} A ${rx} ${ry} 0 0 0 ${cx + rx} ${botY}" fill="none" stroke="#111827" stroke-width="1.45"/>`,
        `<path d="M ${cx - rx} ${botY} A ${rx} ${ry} 0 0 1 ${cx + rx} ${botY}" fill="none" stroke="#111827" stroke-width="1.35" stroke-dasharray="5,4"/>`,
        seg([cx - rx, topY], [cx - rx, botY]),
        seg([cx + rx, topY], [cx + rx, botY]),
        seg([cx, topY], [cx, botY], true),
        seg([cx, botY], [cx + rx, botY], true),
        ra ? rightAngle([cx, botY], [cx, topY], [cx + rx, botY]) : '',
        `<circle cx="${cx}" cy="${topY}" r="2.2" fill="#111827"/>`,
        `<circle cx="${cx}" cy="${botY}" r="2.2" fill="#111827"/>`,
        lbl([cx, topY], "O'", -16, -4), lbl([cx, botY], 'O', -16, 12),
        lbl([cx + rx / 2 - 4, botY], 'r', 0, 14),
        lbl([cx - rx - 14, (topY + botY) / 2], 'h', 0, 4),
      );
      break;
    }
    case 'cone': {
      const cx = 140;
      const rx = 72;
      const ry = 22;
      const botY = 190;
      const topY = Math.max(24, botY - dyH);
      parts.push(
        `<path d="M ${cx - rx} ${botY} A ${rx} ${ry} 0 0 0 ${cx + rx} ${botY}" fill="none" stroke="#111827" stroke-width="1.45"/>`,
        `<path d="M ${cx - rx} ${botY} A ${rx} ${ry} 0 0 1 ${cx + rx} ${botY}" fill="none" stroke="#111827" stroke-width="1.35" stroke-dasharray="5,4"/>`,
        seg([cx, topY], [cx - rx, botY]),
        seg([cx, topY], [cx + rx, botY]),
        seg([cx, topY], [cx, botY], true),
        seg([cx, botY], [cx + rx, botY], true),
        ra ? rightAngle([cx, botY], [cx, topY], [cx + rx, botY]) : '',
        `<circle cx="${cx}" cy="${botY}" r="2.2" fill="#111827"/>`,
        lbl([cx, topY], 'S', -4, -8), lbl([cx, botY], 'O', -16, 10),
        lbl([cx + rx / 2 - 4, botY], 'r', 0, 14),
        lbl([cx + rx / 2 + 12, (topY + botY) / 2], 'l', 0, 0),
      );
      break;
    }
    case 'sphere': {
      const cx = 140;
      const cy = 118;
      const r = 82;
      const ry = 24;
      parts.push(
        `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#111827" stroke-width="1.5"/>`,
        `<path d="M ${cx - r} ${cy} A ${r} ${ry} 0 0 0 ${cx + r} ${cy}" fill="none" stroke="#111827" stroke-width="1.3"/>`,
        `<path d="M ${cx - r} ${cy} A ${r} ${ry} 0 0 1 ${cx + r} ${cy}" fill="none" stroke="#111827" stroke-width="1.2" stroke-dasharray="5,4"/>`,
        seg([cx, cy], [cx + r * 0.72, cy - r * 0.69], true),
        `<circle cx="${cx}" cy="${cy}" r="2.4" fill="#111827"/>`,
        lbl([cx, cy], 'O', -16, 12),
        lbl([cx + 28, cy - 34], 'R', 0, 0),
      );
      break;
    }
  }

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-label="Hình học không gian 3D">${parts.join('')}</svg>`;
}
