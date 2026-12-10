import { parsePoints, type AnswerKeyQuestion } from './grading/rubric';
import { readScorePlan, slotKey } from './exam-score-plan';
import {
  numberLabel,
  slotLabel,
  totals,
  type MatrixBinding,
  type SpecRow,
} from './exam-matrix';

export type MatrixFinding = {
  label: string;
  message: string;
  key?: string;
  signature?: string;
  excerpt?: string;
};
const delta = (actual: number, target: number) =>
  (actual >= target ? '+' : '−') + numberLabel(Math.abs(actual - target));
export function auditMatrix(
  html: string,
  binding: MatrixBinding,
  rubric?: AnswerKeyQuestion[],
): MatrixFinding[] {
  const plan = readScorePlan(html, true);
  const findings: MatrixFinding[] = [];
  const seen = new Set<string>();
  const expected = new Map<string, SpecRow>();
  const sectionTotals = new Map<number, number>();
  const matrix = binding.template.matrix;
  for (const r of matrix.rows) {
    for (let n = r.first; n <= r.last; n++)
      expected.set(r.section + ':' + n, r);
    sectionTotals.set(
      r.section,
      (sectionTotals.get(r.section) ?? 0) + (r.last - r.first + 1) * r.points,
    );
  }
  const mismatch = (label: string, actual: number, target: number) => {
    if (Math.abs(actual - target) > 0.00001)
      findings.push({
        label,
        message: `Đề ${numberLabel(actual)} điểm · ma trận ${numberLabel(target)} điểm · lệch ${delta(actual, target)} điểm.`,
      });
  };
  for (const q of plan.questions) {
    const key = slotKey(q),
      label = slotLabel(q.sectionNo, q.displayNo);
    if (seen.has(key)) {
      findings.push({
        label,
        message: 'Trùng số câu trong cùng phần, cần kiểm tra lại vị trí.',
      });
      continue;
    }
    seen.add(key);
    const row = expected.get(key);
    if (!row) {
      findings.push({ label, message: 'Thừa 1 câu so với ma trận.' });
      continue;
    }
    if (q.points === undefined)
      findings.push({
        label,
        message: `Chưa xác định được điểm trong đề. Ma trận yêu cầu ${numberLabel(row.points)} điểm.`,
      });
    else mismatch(label, q.points, row.points);
    if (q.subpoints && q.sublabels?.length) {
      // Roman subitems under a labelled part are allocations of that part, not extra exam points.
      const parts = q.parts ?? [];
      const nested =
        parts.some((p) => /^(ii|iii|iv|vi|vii|viii|ix)$/u.test(p.id)) &&
        parts.some((p) => /^[a-h]$|^\d+$/u.test(p.id));
      const roots: {
        id: string;
        points?: number;
        children: { id: string; points?: number }[];
      }[] = [];
      for (const p of parts) {
        if (nested && roots.length && /^[ivx]+$/.test(p.id))
          roots[roots.length - 1].children.push(p);
        else roots.push({ ...p, children: [] });
      }
      for (const root of roots) {
        if (!root.children.length) continue;
        if (
          new Set(root.children.map((c) => c.id)).size !== root.children.length
        ) {
          findings.push({
            label,
            message:
              'Trùng nhãn ý nhỏ trong ý ' + root.id + '. Cần duyệt biểu điểm.',
          });
          continue;
        }
        const missing = root.children.some((c) => c.points === undefined);
        const subtotal = root.children.reduce((n, c) => n + (c.points ?? 0), 0);
        if (
          root.points !== undefined &&
          (subtotal > root.points + 0.00001 ||
            (!missing && Math.abs(subtotal - root.points) > 0.00001))
        )
          findings.push({
            label,
            message: `Các ý nhỏ của ${root.id} cộng ${numberLabel(subtotal)} điểm · điểm ý ${numberLabel(root.points)} · lệch ${delta(subtotal, root.points)} điểm.`,
          });
        if (missing && root.children.some((c) => c.points !== undefined))
          findings.push({
            label,
            message: 'Thiếu điểm cho ý nhỏ trong ý ' + root.id + '.',
          });
        if (root.points === undefined && !missing) root.points = subtotal;
      }
      const amounts = roots.map((p) => p.points ?? 0);
      const sum = amounts.reduce((a, b) => a + b, 0);
      const target = q.points ?? row.points;
      const complete = roots.every((p) => p.points !== undefined);
      if (new Set(roots.map((p) => p.id)).size !== roots.length)
        findings.push({
          label,
          message: 'Nhãn ý trùng hoặc có nhiều cấp. Cần duyệt cách cộng điểm.',
        });
      else if (
        sum > target + 0.00001 ||
        (complete && Math.abs(sum - target) > 0.00001)
      )
        findings.push({
          label,
          message: `Các ý cộng được ${numberLabel(sum)} điểm · điểm câu ${numberLabel(target)} · lệch ${delta(sum, target)} điểm.`,
        });
      else if (!complete)
        findings.push({
          label,
          message:
            'Thiếu điểm ở ý ' +
            roots
              .filter((p) => p.points === undefined)
              .map((p) => p.id)
              .join(', ') +
            '.',
        });
    }
    const heading = q.sectionTitle ?? '';
    const form = q.choiceList
      ? 'Trắc nghiệm'
      : /đúng\s*[/–-]?\s*sai/iu.test(heading)
        ? 'Đúng/sai'
        : /trả lời ngắn/iu.test(heading)
          ? 'Trả lời ngắn'
          : /tự luận/iu.test(heading)
            ? 'Tự luận'
            : /trắc nghiệm/iu.test(heading)
              ? 'Trắc nghiệm'
              : undefined;
    if (form && form !== row.form)
      findings.push({
        label,
        message: `Nhận diện trong đề: ${form}. Ma trận yêu cầu: ${row.form}.`,
      });
    if (q.signature && q.signature !== binding.approved[key]) {
      const check = binding.checks?.[key];
      if (check?.signature === q.signature && check.status === 'match')
        continue;
      if (check?.signature === q.signature) {
        findings.push({
          label,
          key,
          signature: q.signature,
          excerpt: q.excerpt,
          message:
            (check.status === 'mismatch'
              ? 'AI nhận thấy lệch đặc tả: '
              : 'AI chưa đủ dữ kiện: ') + check.reason,
        });
        continue;
      }
      findings.push({
        label,
        key,
        signature: q.signature,
        excerpt: q.excerpt,
        message:
          (q.excerpt && q.excerpt.length > 18000
            ? 'Ngữ liệu dài, cần giáo viên đối chiếu. '
            : '') +
          (binding.approved[key]
            ? 'Nội dung đã đổi. '
            : 'Chưa duyệt nội dung. ') +
          `Đối chiếu ${row.topic} · ${row.level} · ${row.form}: ${row.outcome}`,
      });
    }
  }
  for (const [key, row] of expected)
    if (!seen.has(key))
      findings.push({
        label: slotLabel(row.section, Number(key.split(':')[1])),
        message: `Thiếu 1 câu · ${row.topic} · ${numberLabel(row.points)} điểm.`,
      });
  for (const s of plan.sections)
    if (s.points !== undefined)
      mismatch(
        'Tổng ghi ở phần ' + s.no,
        s.points,
        sectionTotals.get(s.no) ?? 0,
      );
  for (const [section, target] of sectionTotals) {
    const qs = plan.questions.filter((q) => q.sectionNo === section);
    if (section && qs.length && qs.every((q) => q.points !== undefined))
      mismatch(
        'Cộng điểm câu ở phần ' + section,
        qs.reduce((sum, q) => sum + q.points!, 0),
        target,
      );
  }
  const total = totals(matrix);
  if (plan.total !== undefined)
    mismatch('Tổng điểm ghi trên đề', plan.total, total.points);
  if (
    plan.questions.length &&
    plan.questions.every((q) => q.points !== undefined)
  )
    mismatch(
      'Cộng điểm từng câu',
      plan.questions.reduce((n, q) => n + q.points!, 0),
      total.points,
    );
  if (rubric) {
    const matched = new Set<string>();
    for (const q of rubric) {
      const n = q.displayNo ?? Number(/\d+/.exec(q.label)?.[0]);
      const cells = matrix.rows.filter(
        (r) =>
          r.first <= n &&
          r.last >= n &&
          (q.sectionNo === undefined ||
            r.section === q.sectionNo ||
            (r.section === 0 &&
              q.sectionNo === 1 &&
              !matrix.rows.some((row) => row.section !== 0))),
      );
      if (cells.length !== 1) {
        findings.push({
          label: 'Barem · ' + q.label,
          message: cells.length
            ? 'Chưa rõ câu này thuộc phần nào trong ma trận.'
            : 'Câu trong barem nằm ngoài ma trận.',
        });
        continue;
      }
      const r = cells[0],
        key = r.section + ':' + n,
        label = 'Barem · ' + slotLabel(r.section, n);
      if (matched.has(key)) {
        findings.push({ label, message: 'Trùng vị trí trong barem.' });
        continue;
      }
      matched.add(key);
      const points = parsePoints(q.points);
      if (
        q.steps?.length &&
        q.steps.some((step) => parsePoints(step.points) !== null)
      ) {
        const marks = q.steps.map((step) => parsePoints(step.points));
        const sum = marks.reduce<number>((s, p) => s + (p ?? 0), 0),
          target = points ?? r.points;
        if (
          sum > target + 0.00001 ||
          (marks.every((p) => p !== null) && Math.abs(sum - target) > 0.00001)
        )
          findings.push({
            label,
            message: `Các bước chấm cộng ${numberLabel(sum)} điểm · điểm câu ${numberLabel(target)} · lệch ${delta(sum, target)} điểm.`,
          });
        const source = plan.questions.filter((item) => slotKey(item) === key);
        if (source.length === 1 && source[0].subpoints) {
          const allocations = new Map<string, number>();
          // Compare allocations only when every step names its part explicitly.
          const labelled = q.steps.every((step, index) => {
            const prefix =
              /^\s*(?:ý\s+)?(?:\(([a-z]|\d+|[ivx]+)\)|([a-z]|\d+|[ivx]+)[.)])\s*/u.exec(
                step.text,
              );
            const id = prefix?.[1] ?? prefix?.[2];
            const mark = marks[index];
            if (
              !id ||
              mark === null ||
              source[0].sublabels?.filter((label) => label === id).length !== 1
            )
              return false;
            allocations.set(id, (allocations.get(id) ?? 0) + mark);
            return true;
          });
          if (labelled)
            for (const [id, mark] of allocations) {
              const printed = source[0].subpoints[id];
              if (printed !== undefined && Math.abs(mark - printed) > 0.00001)
                findings.push({
                  label,
                  message: `Ý ${id}: barem ${numberLabel(mark)} điểm · đề ${numberLabel(printed)} điểm · lệch ${delta(mark, printed)} điểm.`,
                });
            }
        }
        if (marks.includes(null))
          findings.push({
            label,
            message: 'Barem có bước chấm chưa ghi điểm.',
          });
      }
      if (points === null)
        findings.push({
          label,
          message:
            'Barem chưa ghi điểm, ma trận yêu cầu ' +
            numberLabel(r.points) +
            ' điểm.',
        });
      else if (Math.abs(points - r.points) > 0.00001)
        findings.push({
          label,
          message: `Barem ${numberLabel(points)} điểm · ma trận ${numberLabel(r.points)} điểm · lệch ${delta(points, r.points)} điểm.`,
        });
    }
    for (const [key, r] of expected)
      if (!matched.has(key))
        findings.push({
          label: 'Barem · ' + slotLabel(r.section, Number(key.split(':')[1])),
          message: 'Chưa ghép được mục chấm điểm cho câu này.',
        });
  }
  return findings;
}
