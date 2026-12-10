import { normalizeShortValue, parsePoints, type AnswerKeyQuestion } from '@/lib/grading/rubric';
import { type ScorePlan, slotKey } from '@/lib/exam-score-plan';
export { type ScorePlan, slotKey, sourceLines, readScorePlan } from '@/lib/exam-score-plan';
export function indexAnswers(answers: AnswerKeyQuestion[], plan: ScorePlan, requireAll = true) {
  const slots = new Map(plan.questions.map((s) => [slotKey(s), s]));
  if (slots.size !== plan.questions.length)
    throw new Error('Đề có số câu trùng trong cùng phần. Hãy kiểm tra lại nhãn câu.');
  const result = new Map<string, AnswerKeyQuestion>();
  for (const q of answers) {
    const n = Number(/\d+/.exec(q.label)?.[0]);
    if (q.displayNo !== undefined && q.displayNo !== n)
      throw new Error(`displayNo không khớp nhãn ${q.label}.`);
    const candidates = plan.questions.filter((s) => s.displayNo === n);
    const sec = q.sectionNo ?? (candidates.length === 1 ? candidates[0].sectionNo : 0);
    // A standalone exam sometimes gets called section 1 by the model.
    const standalone = plan.questions.length > 0 && !plan.questions.some((s) => s.sectionNo) && sec === 1;
    const key = slotKey({ sectionNo: standalone ? 0 : sec, displayNo: n });
    if (result.has(key) || (plan.questions.length && !slots.has(key)))
      throw new Error(`Sai hoặc trùng vị trí ${q.label} (phần ${sec}).`);
    const slot = slots.get(key);
    result.set(key, slot ? { ...q, sectionNo: slot.sectionNo || undefined, displayNo: n } : q);
  }
  if (requireAll) {
    const missing = [...slots.keys()].filter((k) => !result.has(k));
    if (missing.length) throw new Error(`Thiếu đáp án ở các vị trí phần:câu ${missing.join(', ')}.`);
  }
  return result;
}

const fmt = (points: number) => Number(points.toFixed(2)).toLocaleString('vi');
const differs = (a: number, b: number) => Math.abs(a - b) > 0.005;

export function answerSignature(q: AnswerKeyQuestion) {
  const type = q.type ?? 'mc';
  const text = (s: string) =>
    s
      .normalize('NFC')
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/^\$(.*)\$$/s, '$1');
  const value = type === 'short' ? normalizeShortValue(text(q.answer)) : text(q.answer);
  return JSON.stringify([type, value, ...(type === 'essay' ? (q.steps ?? []).map((s) => text(s.text)) : [])]);
}

export function auditAnswerKey(
  plan: ScorePlan,
  primary: Map<string, AnswerKeyQuestion>,
  independent: Map<string, AnswerKeyQuestion>,
  essayVerdicts = new Map<string, string>(),
): AnswerKeyQuestion[] {
  const entries = plan.questions.length
    ? plan.questions.map((slot) => [slotKey(slot), primary.get(slotKey(slot))!] as const)
    : [...primary];
  const audited = entries.map(([key, q], i) => {
    const slot = plan.questions[i];
    const notes: string[] = [];
    const other = independent.get(key);
    if (!slot) notes.push('Chưa nhận diện được nhãn câu trong đề để kiểm tra đủ câu.');
    if (!other) notes.push('Chưa có lời giải độc lập để đối chiếu.');
    else if (answerSignature(q) !== answerSignature(other)) {
      const verdict = essayVerdicts.get(key);
      if (verdict !== '')
        notes.push(
          `Barem ghi “${q.answer.slice(0, 300)}”. Lượt giải độc lập ghi “${other.answer.slice(0, 300)}”. ${verdict ?? 'Cần đối chiếu hai kết quả.'}`,
        );
    }
    const points = parsePoints(q.points);
    if (slot?.points === undefined)
      notes.push(`AI phân bổ ${q.points} điểm. Chưa xác định được điểm riêng của câu trong đề.`);
    else if (points === null || differs(slot.points, points))
      notes.push(`Đề ghi ${fmt(slot.points)} điểm, barem ghi ${q.points} điểm.`);
    if (q.type === 'essay' && q.steps?.length && points !== null) {
      const stepsTotal = q.steps.reduce((total, s) => total + (parsePoints(s.points) ?? 0), 0);
      if (differs(stepsTotal, points))
        notes.push(`Các ý chấm cộng được ${fmt(stepsTotal)}/${fmt(points)} điểm của câu.`);
    }
    if (q.type === 'essay' && q.steps && q.steps.length > 1) {
      const marked = new Set<string>();
      const printed = q.steps.every((step) => {
        const id = /^(?:ý\s+)?([a-z]|\d+)[.)]/iu.exec(step.text.trim())?.[1].toLowerCase();
        if (
          !id ||
          marked.has(id) ||
          slot?.subpoints?.[id] === undefined ||
          differs(slot.subpoints[id], parsePoints(step.points) ?? 0)
        )
          return false;
        marked.add(id);
        return true;
      });
      if (!printed) notes.push('Điểm theo từng ý chấm do AI đề xuất, cần đối chiếu cách chia điểm.');
    }
    return { ...q, reviewNotes: notes };
  });
  const sum = (qs: AnswerKeyQuestion[]) => qs.reduce((n, q) => n + (parsePoints(q.points) ?? 0), 0);
  const sectionNos = [...new Set(plan.questions.map((q) => q.sectionNo))];
  let knownTotal = 0,
    allKnown = sectionNos.length > 0;
  for (const no of sectionNos) {
    const slots = plan.questions.filter((q) => q.sectionNo === no);
    const group = audited.filter((q) => (q.sectionNo ?? 0) === no);
    const expected =
      plan.sections.find((s) => s.no === no)?.points ??
      (slots.every((q) => q.points !== undefined) ? slots.reduce((n, q) => n + q.points!, 0) : undefined);
    const actual = sum(group);
    if (expected === undefined) {
      allKnown = false;
      if (no)
        group.forEach((q) =>
          q.reviewNotes.push(
            `Phần ${no} cộng được ${fmt(actual)} điểm. Đề chưa ghi đủ điểm để đối chiếu tổng phần.`,
          ),
        );
      continue;
    }
    knownTotal += expected;
    if (no && differs(actual, expected))
      group.forEach((q) =>
        q.reviewNotes.push(`Phần ${no} cộng được ${fmt(actual)}/${fmt(expected)} điểm theo đề.`),
      );
  }
  const anyDeclared =
    plan.sections.some((s) => s.points !== undefined) || plan.questions.some((q) => q.points !== undefined);
  const declaredTotal = plan.total;
  if (declaredTotal !== undefined && allKnown && differs(knownTotal, declaredTotal)) {
    audited.forEach((q) =>
      q.reviewNotes.push(
        `Các phần trong đề cộng được ${fmt(knownTotal)} điểm, khác tổng toàn đề ghi ${fmt(declaredTotal)} điểm.`,
      ),
    );
  }
  const expected = plan.total ?? (allKnown ? knownTotal : !anyDeclared ? 10 : undefined);
  const actual = sum(audited);
  if (expected !== undefined && differs(actual, expected)) {
    const reference = plan.total === undefined && !anyDeclared ? 'theo thang đề xuất' : 'theo đề';
    audited.forEach((q) =>
      q.reviewNotes.push(`Toàn đề cộng được ${fmt(actual)}/${fmt(expected)} điểm ${reference}.`),
    );
  }
  if (expected === undefined)
    audited
      .filter(
        (q) =>
          !plan.questions.find((s) => s.sectionNo === (q.sectionNo ?? 0) && s.displayNo === q.displayNo)
            ?.points,
      )
      .forEach((q) => q.reviewNotes.push('Đề thiếu mốc điểm để xác nhận tổng toàn bài.'));
  return audited.map(({ reviewNotes, ...q }) => (reviewNotes.length ? { ...q, reviewNotes } : q));
}
