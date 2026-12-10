export const matrixForms = [
  'Trắc nghiệm',
  'Đúng/sai',
  'Trả lời ngắn',
  'Tự luận',
] as const;
export const matrixLevels = [
  'Nhận biết',
  'Thông hiểu',
  'Vận dụng',
  'Vận dụng cao',
  'Mức 1',
  'Mức 2',
  'Mức 3',
] as const;
export type SpecRow = {
  importNote?:string;
  section: number;
  first: number;
  last: number;
  points: number;
  topic: string;
  outcome: string;
  level: (typeof matrixLevels)[number];
  form: (typeof matrixForms)[number];
};
export type ExamMatrix = {
  title: string;
  subject: string;
  grade: string;
  rows: SpecRow[];
};
export type MatrixTemplate = {
  id: string;
  revision: number;
  matrix: ExamMatrix;
};
export type SemanticCheck = {
  signature: string;
  status: 'match' | 'mismatch' | 'unknown';
  reason: string;
};
export type MatrixBinding = {
  template: MatrixTemplate;
  approved: Record<string, string>;
  checks?: Record<string, SemanticCheck>;
};

export const slotLabel = (section: number, n: number) =>
  (section ? `Phần ${section} · ` : '') + `Câu ${n}`;
export const numberLabel = (n: number) =>
  n.toLocaleString('vi', { maximumFractionDigits: 3 });
export function rowLabel(r: SpecRow) {
  return (
    slotLabel(r.section, r.first) + (r.first === r.last ? '' : `–${r.last}`)
  );
}
export function totals(m: ExamMatrix) {
  return m.rows.reduce(
    (sum, row) => {
      const count = row.last - row.first + 1;
      return {
        count: sum.count + count,
        points: sum.points + count * row.points,
      };
    },
    { count: 0, points: 0 },
  );
}

export function matrixError(value: unknown): string {
  const m = value as ExamMatrix | undefined;
  const text = (v: unknown, max: number) =>
    typeof v === 'string' && !!v.trim() && v.length <= max;
  if (!m || !text(m.title, 180) || !text(m.subject, 80) || !text(m.grade, 40))
    return 'Điền tên ma trận, môn và lớp.';
  if (!Array.isArray(m.rows) || !m.rows.length || m.rows.length > 120)
    return 'Ma trận cần từ 1 đến 120 dòng.';
  const slots = new Set<string>();
  for (const [i, r] of m.rows.entries()) {
    if (
      !r ||
      (r.importNote!==undefined && !text(r.importNote,500)) ||
      !text(r.topic, 200) ||
      !text(r.outcome, 800) ||
      !matrixForms.includes(r.form) ||
      !matrixLevels.includes(r.level)
    )
      return `Dòng ${i + 1}: điền chủ đề, yêu cầu cần đạt, dạng câu và mức độ.`;
    if (
      ![r.section, r.first, r.last].every(Number.isInteger) ||
      r.section < 0 ||
      r.section > 100 ||
      r.first < 1 ||
      r.last < r.first ||
      r.last > 500 ||
      !Number.isFinite(r.points) ||
      r.points < 0 ||
      r.points > 100 ||
      Math.abs(r.points * 1000 - Math.round(r.points * 1000)) > 1e-7
    )
      return `Dòng ${i + 1}: kiểm tra lại phần, khoảng câu và điểm mỗi câu (tối đa 3 chữ số thập phân).`;
    for (let n = r.first; n <= r.last; n++) {
      const k = r.section + ':' + n;
      if (slots.has(k))
        return rowLabel({ ...r, first: n, last: n }) + ' được gán hai lần.';
      slots.add(k);
      if (slots.size > 500) return 'Ma trận vượt quá 500 câu.';
    }
  }
  return '';
}
export const validTemplate = (t: MatrixTemplate | undefined) =>
  !!t &&
  typeof t.id === 'string' &&
  /^[a-zA-Z0-9-]{1,64}$/.test(t.id) &&
  Number.isSafeInteger(t.revision) &&
  t.revision > 0 &&
  !matrixError(t.matrix);
export function validBinding(b: MatrixBinding | undefined) {
  return (
    !!b &&
    (b.checks === undefined ||
      (!!b.checks &&
        typeof b.checks === 'object' &&
        !Array.isArray(b.checks) &&
        Object.keys(b.checks).length <= 500 &&
        Object.entries(b.checks).every(
          ([k, c]) =>
            /^\d{1,3}:\d{1,3}$/.test(k) &&
            c &&
            typeof c.signature === 'string' &&
            /^v1-\d+-[0-9a-f]+$/.test(c.signature) &&
            ['match', 'mismatch', 'unknown'].includes(c.status) &&
            typeof c.reason === 'string' &&
            c.reason.length <= 500,
        ))) &&
    validTemplate(b.template) &&
    !!b.approved &&
    typeof b.approved === 'object' &&
    !Array.isArray(b.approved) &&
    Object.keys(b.approved).length <= 500 &&
    Object.entries(b.approved).every(
      ([k, v]) =>
        /^\d{1,3}:\d{1,3}$/.test(k) &&
        typeof v === 'string' &&
        /^v1-\d+-[0-9a-f]+$/.test(v),
    )
  );
}
export function matrixInstructions(m: ExamMatrix) {
  const scores = [`Tổng điểm toàn đề: ${numberLabel(totals(m).points)}`];
  for (const section of [...new Set(m.rows.map((r) => r.section))].sort(
    (a, b) => a - b,
  )) {
    const rows = m.rows.filter((r) => r.section === section);
    if (section)
      scores.push(
        `Phần ${section} (${numberLabel(totals({ ...m, rows }).points)} điểm)`,
      );
    for (const r of rows)
      for (let n = r.first; n <= r.last; n++)
        scores.push(`Câu ${n}: ${numberLabel(r.points)} điểm`);
  }
  return [
    `Ma trận và bản đặc tả: ${m.title} · ${m.subject} · lớp ${m.grade}. Phần đánh số theo thứ tự. Ghi rõ (x điểm) ở đầu mỗi câu. Giữ yêu cầu của từng vị trí khi chỉnh sửa.`,
    ...scores,
    ...m.rows.map(
      (r) =>
        `Yêu cầu cho ${rowLabel(r)}: ${r.points} điểm/câu; ${r.form}; ${r.level}; ${r.topic}; yêu cầu: ${r.outcome}`,
    ),
  ].join('\n');
}
