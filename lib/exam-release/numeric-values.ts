type Point = '.' | ',';
type Style = { decimal?: Point; group?: string; fraction: number };
type Decimal = { whole: string; fraction: string; style: Style };
type Slot = { start: number; end: number; raw: string; decimal: Decimal };
type Rational = { numerator: bigint; denominator: bigint };

const NUMBER_TOKEN = /\d+(?:(?:[.,'’]\d)|(?:[ \u00a0\u202f]\d{3}(?!\d))|\d)*/gu;
const SPACE_GROUP = /[ \u00a0\u202f]/gu;
const MAX_DIGITS = 24;

function parseDecimal(raw: string): Decimal[] {
  const normalized = raw.replace(SPACE_GROUP, ' ');
  const formats: Decimal[] = [];
  if (!/^\d[0-9., '’]*$/u.test(normalized) || normalized.replace(/\D/g, '').length > MAX_DIGITS) return formats;

  for (const decimal of [undefined, '.', ','] as const) {
    const chunks = decimal ? normalized.split(decimal) : [normalized];
    if (chunks.length !== (decimal ? 2 : 1)) continue;
    const [integer, fraction = ''] = chunks;
    if (decimal && !/^\d+$/u.test(fraction)) continue;
    const separators = [...new Set(integer.match(/\D/gu) ?? [])];
    if (separators.length > 1) continue;
    const group = separators[0];
    const groups = group ? integer.split(group) : [integer];
    if (!groups.every((part, index) => /^\d+$/u.test(part) && (!group ||
      (index === 0 ? /^[1-9]\d{0,2}$/u.test(part) : part.length === 3)))) continue;
    formats.push({
      whole: groups.join('').replace(/^0+(?=\d)/u, ''), fraction,
      style: { decimal, fraction: fraction.length, group: group === ' ' ? raw.match(SPACE_GROUP)?.[0] : group },
    });
  }
  return formats;
}

function decimalPoint(value: Decimal): Point | undefined {
  return value.style.decimal ?? (value.style.group === '.' ? ',' : value.style.group === ',' ? '.' : undefined);
}

function explicitPoint(formats: Decimal[][]) {
  const hints = new Set(formats.flatMap(values => values.length === 1 ? [decimalPoint(values[0])] : []).filter(Boolean));
  return hints.size === 1 ? [...hints][0] : undefined;
}

function chooseDecimal(formats: Decimal[], point?: Point) {
  if (formats.length === 1) return formats[0];
  const matches = formats.filter(value => point && decimalPoint(value) === point);
  return matches.length === 1 ? matches[0] : undefined;
}

function magnitude(value: Decimal) {
  const fraction = value.fraction.replace(/0+$/u, '');
  return fraction ? `${value.whole}.${fraction}` : value.whole;
}

function protectedNumber(stem: string, start: number, end: number) {
  const before = stem.slice(0, start);
  return /[\p{L}]$|[\^_]\s*\{?\s*[-+−]?\s*$|[\d.]\s*[eE][+-]$/u.test(before) ||
    /(?:^|[^\p{L}])(?:lớp|khối|năm|niên khóa|tháng|ngày|câu|bài|hình|bảng|mục|mã|phiên bản|đề số|grade|year|question|table|figure|version)\s+$/iu.test(before) ||
    /^(?:st|nd|rd|th)\b/u.test(stem.slice(end));
}

export function scanReleaseData(stem: string, inheritedPoint?: Point) {
  const dates = [...stem.matchAll(/\b(?:\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|(?:19|20)\d{2}\s*[–—-]\s*(?:19|20)\d{2})\b/gu)];
  const parts = [...stem.matchAll(NUMBER_TOKEN)].flatMap(match => {
    const start = match.index;
    const raw = match[0];
    const end = start + raw.length;
    if (protectedNumber(stem, start, end) ||
      dates.some(date => start < date.index + date[0].length && end > date.index)) return [];
    return [{ start, end, raw, formats: parseDecimal(raw) }];
  });
  const point = inheritedPoint ?? explicitPoint(parts.map(part => part.formats));
  const slots: Slot[] = [];
  for (const { start, end, raw, formats } of parts) {
    const decimal = chooseDecimal(formats, point);
    if (!decimal) return { slots: [], point, issue: `Chưa xác định được cách viết số “${raw}”. Câu gốc được giữ lại.` };
    slots.push({ start, end, raw, decimal });
  }
  return { slots, point };
}

function replaceSlots(stem: string, slots: Slot[], getValue: (slot: Slot, index: number) => string) {
  let result = '';
  let offset = 0;
  slots.forEach((slot, index) => {
    result += stem.slice(offset, slot.start) + getValue(slot, index);
    offset = slot.end;
  });
  return result + stem.slice(offset);
}

export function releaseDataForModel(stem: string) {
  return scanReleaseData(stem).slots.map(slot => magnitude(slot.decimal));
}

function encodeSlot(slot: Slot, value: Decimal) {
  const { group, decimal, fraction } = slot.decimal.style;
  const significant = value.fraction.replace(/0+$/u, '');
  if (significant.length > fraction) return null;
  const integer = group ? value.whole.replace(/\B(?=(\d{3})+(?!\d))/gu, group) : value.whole;
  return decimal ? integer + decimal + significant.padEnd(fraction, '0') : integer;
}

export function writeReleaseData(stem: string, values: unknown) {
  const { slots } = scanReleaseData(stem);
  if (!Array.isArray(values) || values.length !== slots.length || !slots.length) return null;
  const replacements: string[] = [];
  for (let i = 0; i < slots.length; i++) {
    const raw = typeof values[i] === 'number' || typeof values[i] === 'string' ? String(values[i]) : '';
    if (!/^\d{1,15}(?:\.\d{1,12})?$/u.test(raw)) return null;
    const value = parseDecimal(raw).find(value => !value.style.group);
    if (!value) return null;
    const formatted = encodeSlot(slots[i], value);
    if (formatted === null) return null;
    replacements.push(magnitude(value) === magnitude(slots[i].decimal) ? slots[i].raw : formatted);
  }
  return replacements.every((value, i) => value === slots[i].raw) ? null :
    replaceSlots(stem, slots, (_, i) => replacements[i]);
}

export function checkReleaseData(source: string, proposed: string) {
  const from = scanReleaseData(source);
  const to = scanReleaseData(proposed, from.point);
  return !from.issue && !to.issue && from.slots.length === to.slots.length &&
    replaceSlots(source, from.slots, () => '⟦⟧') === replaceSlots(proposed, to.slots, () => '⟦⟧') &&
    from.slots.every((slot, index) => slot.raw === to.slots[index].raw || encodeSlot(slot, to.slots[index].decimal) === to.slots[index].raw) &&
    from.slots.some((slot, index) => magnitude(slot.decimal) !== magnitude(to.slots[index].decimal));
}

function gcd(a: bigint, b: bigint): bigint {
  return b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b);
}

function literalRational(raw: string, point?: Point): Rational | null {
  const sign = raw.startsWith('-') ? -1n : 1n;
  const parsed = chooseDecimal(parseDecimal(raw.replace(/^[-+]/u, '')), point);
  return parsed ? {
    numerator: sign * BigInt(parsed.whole + parsed.fraction),
    denominator: 10n ** BigInt(parsed.fraction.length),
  } : null;
}

// The base units are metres, grams, seconds, litres, and VND. Only explicit,
// dimensionally compatible conversions are used for comparison.
const UNITS = new Map<string, [dimension: string, factor: bigint, denominator?: bigint]>([
  ['mm', ['length', 1n, 1000n]], ['cm', ['length', 1n, 100n]], ['dm', ['length', 1n, 10n]], ['m', ['length', 1n]], ['km', ['length', 1000n]],
  ['mg', ['mass', 1n, 1000n]], ['g', ['mass', 1n]], ['kg', ['mass', 1000n]], ['tấn', ['mass', 1000000n]],
  ['ms', ['time', 1n, 1000n]], ['s', ['time', 1n]], ['giây', ['time', 1n]], ['min', ['time', 60n]], ['phút', ['time', 60n]],
  ['h', ['time', 3600n]], ['giờ', ['time', 3600n]],
  ['ml', ['volume', 1n, 1000n]], ['l', ['volume', 1n]], ['L', ['volume', 1n]], ['mL', ['volume', 1n, 1000n]],
  ['đ', ['vnd', 1n]], ['đồng', ['vnd', 1n]], ['VND', ['vnd', 1n]], ['₫', ['vnd', 1n]],
]);

function unitFactor(unit: string) {
  const [first, second, extra] = unit.replace(/\s+/gu, '').split('/');
  if (extra !== undefined) return null;
  const atom = (text: string) => {
    const base = text.replace(/(?:\^?[23]|[²³])$/u, '');
    const exponent = /(?:2|²)$/u.test(text) ? 2 : /(?:3|³)$/u.test(text) ? 3 : 1;
    const entry = UNITS.get(base);
    if (!entry) return null;
    const [dimension, factor, denominator = 1n] = entry;
    const power = BigInt(exponent);
    if (dimension === 'length' && exponent === 3) return { dimension: 'volume', factor: 1000n * factor ** power, denominator: denominator ** power };
    return { dimension: exponent === 1 ? dimension : `${dimension}^${exponent}`, factor: factor ** power, denominator: denominator ** power };
  };
  const numerator = atom(first);
  if (second === undefined || !numerator) return numerator;
  const denominator = atom(second);
  return denominator && {
    dimension: `${numerator.dimension}/${denominator.dimension}`,
    factor: numerator.factor * denominator.denominator,
    denominator: numerator.denominator * denominator.factor,
  };
}

function cleanOption(value: string) {
  return value.trim()
    .replace(/^\$\$?([\s\S]+?)\$\$?$/u, '$1')
    .replace(/^\\\(([\s\S]+)\\\)$/u, '$1')
    .replace(/\\(?:left|right)\b/gu, '')
    .replace(/\\(?:dfrac|tfrac|frac)\s*\{([^{}]+)\}\s*\{([^{}]+)\}/gu, '$1/$2')
    .replace(/\\(?:text|mathrm)\{([^{}]+)\}/gu, '$1')
    .replace(/\\[,;! ]/gu, ' ')
    .replace(/\\%/gu, '%')
    .replace(/(?:×|\\times|\\cdot)\s*10\s*\^\s*\{?([+-−]?\d+)\}?/gu, 'e$1')
    .replace(/[−–]/gu, '-')
    .replace(/\.$/u, '')
    .trim();
}

function choiceValue(raw: string, point?: Point) {
  const text = cleanOption(raw);
  const match = /^([+-]?\d[\d.,'’ \u00a0\u202f]*)(?:\s*\/\s*([+-]?\d[\d.,'’ \u00a0\u202f]*))?\s*(.*)$/u.exec(text);
  if (!match) return null;
  const [, first, second, tail] = match;
  const scientific = /^e([+-]?\d{1,2})(?:\s*([^\d].*)|$)/iu.exec(tail.trim());
  const exponent = scientific ? Number(scientific[1]) : 0;
  const suffix = scientific ? scientific[2] ?? '' : tail;
  const mixed = second && /^([+-]?\d+) +(\d{1,2})$/u.exec(first.trim());
  const amount = literalRational((mixed ? mixed[2] : first).trim(), point);
  if (!amount) return null;
  const divisor = second ? literalRational(second.trim(), point) : null;
  if (second && (!divisor || divisor.numerator === 0n)) return null;
  let numerator = amount.numerator * (divisor?.denominator ?? 1n);
  let denominator = amount.denominator * (divisor?.numerator ?? 1n);
  if (mixed) {
    const whole = BigInt(mixed[1]);
    numerator = whole * denominator + (mixed[1].startsWith('-') ? -numerator : numerator);
  }
  if (exponent > 0) numerator *= 10n ** BigInt(exponent);
  if (exponent < 0) denominator *= 10n ** BigInt(-exponent);
  return { numerator, denominator, suffix: suffix.trim(), form: scientific ? 'scientific' : second ? 'fraction' : suffix.trim() === '%' ? 'percentage' : 'decimal' };
}

export function equivalentNumericChoices(options: string[], stem: string) {
  const formats = [...options, stem].flatMap(text => [...cleanOption(text).matchAll(NUMBER_TOKEN)].map(match => parseDecimal(match[0])));
  const point = explicitPoint(formats);
  const formMatters = /(?:viết|biểu diễn).{0,30}(?:dạng|đơn vị)|(?:đổi|quy đổi|chuyển).{0,24}(?:sang|ra|về)|(?:convert|express|write).{0,32}\b(?:in|as|to)\b/iu.test(stem);
  const seen = new Set<string>();
  for (const option of options) {
    const value = choiceValue(option, point);
    if (!value) continue;
    let { numerator, denominator } = value;
    let category = value.suffix.replace(/\s+/gu, '');
    const unit = unitFactor(value.suffix);
    if (!formMatters && unit) {
      numerator *= unit.factor;
      denominator *= unit.denominator;
      category = unit.dimension;
    } else if (!formMatters && category === '%') {
      denominator *= 100n;
      category = '';
    }
    if (denominator < 0n) {
      numerator = -numerator;
      denominator = -denominator;
    }
    const divisor = gcd(numerator, denominator);
    const key = JSON.stringify([category, formMatters ? value.form : '', String(numerator / divisor), String(denominator / divisor)]);
    if (seen.has(key)) return true;
    seen.add(key);
  }
  return false;
}
