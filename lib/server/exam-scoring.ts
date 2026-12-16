import { parseFragment, serialize, type DefaultTreeAdapterMap } from 'parse5';
import type { ExamDraft } from '@/lib/exam-markdown';
import { parsePoints } from '@/lib/grading/rubric';

type Node = DefaultTreeAdapterMap['childNode'];
type Text = DefaultTreeAdapterMap['textNode'];
type Span = { start: number; end: number };
type Slot = { key: string; label: string; points?: number; span?: Span; insertAt: number };
type Section = { slot?: Slot; number?: string; kind?: string; questions: Slot[]; rates: Slot[] };
type ReferenceSection = { number?: string; kind?: string; points: Set<number>; rates: Set<number>; questions: Map<string, Set<number>> };
type Entry = { key: string; points: number };

export type ExamScoreInput = { sources: string[]; fullExam: boolean; requested: boolean; request?: string };

const NUMBER = /\d+(?:[.,]\d{1,4})?/u;
const UNIT = '(?:điểm|đ|points?|pts?|marks?)';
const POINT = new RegExp('(' + NUMBER.source + ')\\s*' + UNIT + '(?=$|[\\s).,;|])', 'iu');
const QUESTION = /^\s*(?:câu|bài|question)\s+(?:số\s+)?(\d+)(?![.,]\d|[\d\p{L}])/iu;
const SOURCE_QUESTIONS = /^(?:các\s+)?(?:câu|bài|questions?)\s+(?:số\s+)?(\d+(?:\s*(?:,|và|and)\s*\d+)*)(?=\s|[:.)|–—-]|$)/iu;
const SECTION = /^(?:phần|mục|part|section)\s+([ivxlcdm]+|\d+)(?=\s|[.:)–—-]|$)/iu;
const SECTION_LETTER = /^(?:PART|Part|SECTION|Section)\s+([A-Z])(?=[.:)–—-]|\s+[A-Z0-9]|$)/u;
const SECTION_NAME = /^(?:(?:câu hỏi|câu|bài tập|phần)\s+)?(?:trắc nghiệm|tự luận|đúng\s*[/–-]?\s*sai|trả lời ngắn|multiple\s+choice|true\s*[/–-]?\s*false|short\s+answer|writing|essay)(?=\s|[(:.]|$)/iu;
const TOTAL_LABEL = /^(?:tổng(?:\s+số)?\s+điểm(?:\s+toàn\s+(?:đề|bài)(?:\s+thi)?)?|điểm\s+toàn\s+(?:đề|bài)(?:\s+thi)?|thang\s+điểm|total\s+(?:score|points?|marks?))\s*[:=]?\s*/iu;
const RATE_LABEL = /(?:^|[.:;]\s*)(?:mỗi\s+câu(?:\s+đúng)?\s*(?:được|tính)?|each\s+question(?:\s+(?:is\s+worth|carries))?)\s*[:=]?\s*/iu;
const MAX_POINT_UNITS = 1000 * 10_000;

function units(value: unknown): number | undefined {
  if (typeof value === 'string' && !new RegExp('^' + NUMBER.source + '$', 'u').test(value.trim())) return;
  const parsed = parsePoints(value);
  if (parsed === null || parsed < 0 || parsed > MAX_POINT_UNITS / 10_000) return;
  const scaled = Math.round(parsed * 10_000);
  return Math.abs(parsed - scaled / 10_000) < 1e-9 ? scaled : undefined;
}

const format = (points: number) => String(points / 10_000).replace('.', ',');
const labelNumber = (value: string) => value.replace(/^0+(?=\d)/u, '');

function sectionIdentity(text: string) {
  const match = SECTION.exec(text) ?? SECTION_LETTER.exec(text);
  const title = match ? text.slice(match[0].length).replace(/^[\s.:)–—-]+/u, '') : text;
  if (!match && !SECTION_NAME.test(text)) return;
  const value = match?.[1]?.toLowerCase();
  const roman: Record<string, string> = { i: '1', ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' };
  const kind = /đúng\s*[/–-]?\s*sai|true\s*[/–-]?\s*false/iu.test(title) ? 'tf'
    : /trả lời ngắn|short\s+answer/iu.test(title) ? 'short'
    : /tự luận|writing|essay/iu.test(title) ? 'essay'
    : /trắc nghiệm|multiple\s+choice/iu.test(title) ? 'mc' : undefined;
  return { number: value && (roman[value] ?? labelNumber(value)), kind };
}

function textNodes(nodes: Node[]): Text[] {
  return nodes.flatMap(node => 'value' in node ? [node] : 'tagName' in node &&
    !['svg', 'math', 'figure', 'script', 'style'].includes(node.tagName) ? textNodes(node.childNodes) : []);
}

function readBlock(html: string) {
  const fragment = parseFragment(html);
  const nodes = textNodes(fragment.childNodes);
  return { fragment, nodes, text: nodes.map(node => node.value).join('') };
}

function readSlot(key: string, label: string, insertAt: number, tail: RegExpMatchArray | null): Slot {
  const number = tail?.groups?.number;
  const start = number === undefined || tail?.index === undefined ? undefined : tail.index + tail[0].lastIndexOf(number);
  return { key, label, insertAt, points: units(number), span: start === undefined ? undefined : { start, end: start + number!.length } };
}

const pointAnnotation = `(?:\\(\\s*)?(?<number>${NUMBER.source})\\s*${UNIT}(?=$|[\\s).,;|])`;
const questionPoint = new RegExp('^\\s*(?:[.:：–—-]\\s*)?' + pointAnnotation, 'iu');
const headingPoint = new RegExp('(?:^|[\\s(])' + pointAnnotation + '\\s*\\)?\\s*$', 'iu');
const totalPoint = new RegExp('^\\s*' + TOTAL_LABEL.source.slice(1) + '(?<number>' + NUMBER.source + ')(?:\\s*' + UNIT + ')?\\s*\\.?\\s*$', 'iu');
const rateAnnotation = new RegExp('^' + pointAnnotation, 'iu');
const compactTableRow = new RegExp('^(?:(?:câu|bài|question)\\s+)?(\\d+)\\s+(' + NUMBER.source + ')(?:\\s*' + UNIT + ')?$', 'iu');

function inventory(draft: ExamDraft) {
  const byLead = new Map(draft.questions.map(question => [question.bodyKeys[0], question]));
  const sections: Section[] = [{ questions: [], rates: [] }];
  const totals: Slot[] = [];
  let current = sections[0];
  for (const block of draft.blocks) {
    const { text } = readBlock(block.html);
    const lead = QUESTION.exec(text);
    if (byLead.has(block.key) && lead) {
      const tail = questionPoint.exec(text.slice(lead[0].length));
      if (tail) tail.index = (tail.index ?? 0) + lead[0].length;
      current.questions.push(readSlot(block.key, lead[0].trim(), lead[0].length, tail));
      continue;
    }
    const label = text.trim();
    const identity = sectionIdentity(label);
    if (identity && (/^<h[2-6]\b/iu.test(block.html.trim()) || SECTION.test(label) || SECTION_LETTER.test(label))) {
      current = { ...identity, slot: readSlot(block.key, label.replace(headingPoint, '').trim(), text.trimEnd().length, headingPoint.exec(text)), questions: [], rates: [] };
      sections.push(current);
    } else if (TOTAL_LABEL.test(label)) {
      totals.push(readSlot(block.key, 'Tổng điểm đề', text.trimEnd().length, totalPoint.exec(text) ?? headingPoint.exec(text)));
    } else if (current.questions.length === 0) {
      const rate = RATE_LABEL.exec(text.trimStart());
      if (rate) {
        const offset = text.length - text.trimStart().length + rate.index + rate[0].length;
        const annotation = rateAnnotation.exec(text.slice(offset));
        if (annotation) {
          annotation.index += offset;
          current.rates.push(readSlot(block.key, 'Điểm mỗi câu', offset, annotation));
        }
      }
    }
  }
  return { sections: sections.filter(section => section.slot || section.questions.length), totals };
}

function mergeValue<K>(map: Map<K, Set<number>>, key: K, value: number) {
  const saved = map.get(key) ?? new Set<number>();
  saved.add(value);
  map.set(key, saved);
}

function readReferences(sources: string[]) {
  const sections: ReferenceSection[] = [];
  const totals = new Set<number>();
  function startSection(identity: { number?: string; kind?: string } = {}) {
    const section: ReferenceSection = { ...identity, points: new Set(), rates: new Set(), questions: new Map() };
    sections.push(section);
    return section;
  }
  for (const source of sources) {
    let current = startSection();
    let columns: { question: number; points: number } | undefined;
    let compactTable = false;
    for (const raw of source.normalize('NFC').split(/[\n;]/u)) {
      const line = raw.trim().replace(/^#{1,6}\s+/u, '').replace(/\*\*/gu, '');
      if (!line) continue;
      const leadingTotal = TOTAL_LABEL.exec(line);
      if (leadingTotal) {
        const value = units(new RegExp('^(' + NUMBER.source + ')(?=$|[\\s).,;|])', 'u').exec(line.slice(leadingTotal[0].length))?.[1]);
        if (value !== undefined && ((!current.number && !current.kind) || /toàn\s+(?:đề|bài)|thang\s+điểm/iu.test(leadingTotal[0]))) totals.add(value);
        continue;
      }
      const heading = sectionIdentity(line);
      if (heading) {
        columns = undefined;
        compactTable = false;
        current = startSection(heading);
        const value = units(POINT.exec(line)?.[1]);
        if (value !== undefined && !RATE_LABEL.test(line)) current.points.add(value);
      }
      const rate = RATE_LABEL.exec(line);
      if (rate) {
        const value = units(rateAnnotation.exec(line.slice(rate.index + rate[0].length))?.groups?.number);
        if (value !== undefined) current.rates.add(value);
      }
      // Some text-layer PDFs preserve only spaces between two table columns.
      if (/^(?:câu(?: hỏi)?|số câu)\s+(?:điểm(?: mỗi câu)?|số điểm)$/iu.test(line)) {
        compactTable = true;
        continue;
      }
      if (compactTable) {
        const row = compactTableRow.exec(line);
        const points = units(row?.[2]);
        if (row && points !== undefined) {
          mergeValue(current.questions, labelNumber(row[1]), points);
          continue;
        }
        compactTable = false;
      }
      const cells = line.includes('|') || line.includes('\t')
        ? line.replace(/^\||\|$/gu, '').split(/[|\t]/u).map(value => value.trim()) : [];
      if (cells.length) {
        const question = cells.findIndex(value => /^(?:câu(?: hỏi)?|số câu)$/iu.test(value));
        const points = cells.findIndex(value => /^(?:điểm(?: mỗi câu)?|số điểm)$/iu.test(value));
        if (question >= 0 && points >= 0) {
          columns = { question, points };
          continue;
        }
        if (columns) {
          const label = /^(?:(?:câu|bài|question)\s+)?(\d+)$/iu.exec(cells[columns.question] ?? '');
          const cell = cells[columns.points] ?? '';
            const value = units(cell.replace(new RegExp('\\s*' + UNIT + '$', 'iu'), ''));
          if (label && value !== undefined) mergeValue(current.questions, labelNumber(label[1]), value);
          if (label || cells.every(value => /^:?-+:?$/u.test(value))) continue;
        }
      }
      const row = SOURCE_QUESTIONS.exec(line.replace(/^\|+\s*/u, ''));
      if (!row) continue;
      const detail = line.replace(/^\|+\s*/u, '').slice(row[0].length);
      const value = units(new RegExp('^[\\s(|:.)–—-]*(?:(?:điểm|mỗi\\s+câu)\\s*[:=]?\\s*)?' + POINT.source, 'iu').exec(detail)?.[1]);
      if (value !== undefined) for (const label of row[1].match(/\d+/gu) ?? []) mergeValue(current.questions, labelNumber(label), value);
    }
  }
  return { sections, totals };
}

function slotNumber(slot: Slot) {
  return labelNumber(QUESTION.exec(slot.label)?.[1] ?? '');
}

function referencesFor(section: Section, all: Section[], references: ReferenceSection[]) {
  return references.filter(reference => {
    if (reference.number && section.number) {
      const matches = all.filter(item => item.number === reference.number && (!reference.kind || !item.kind || item.kind === reference.kind));
      return matches.length === 1 && matches[0] === section;
    }
    if (reference.kind) return section.kind === reference.kind && all.filter(item => item.kind === reference.kind).length === 1;
    if (reference.number) return false;
    return all.length === 1;
  });
}

function updateSlot(html: string, slot: Slot, points: number) {
  const { fragment, nodes } = readBlock(html);
  const { start, end } = slot.span ?? { start: slot.insertAt, end: slot.insertAt };
  const replacement = slot.span ? format(points) : ' (' + format(points) + ' điểm)';
  let offset = 0;
  let inserted = false;
  for (const node of nodes) {
    const next = offset + node.value.length;
    if (end > start ? next > start && offset < end : next >= start && offset < start) {
      node.value = node.value.slice(0, Math.max(0, start - offset)) + (inserted ? '' : replacement) + node.value.slice(Math.max(0, end - offset));
      inserted = true;
    }
    offset = next;
  }
  if (!inserted) throw new Error('Không định vị được chỗ ghi điểm trong khối ' + slot.key + '.');
  return serialize(fragment);
}

export function createExamScoreReview(initial: ExamDraft, input: ExamScoreInput) {
  const reference = readReferences(input.sources);
  const scale = new RegExp('(?:thang\\s+điểm|tổng(?:\\s+số)?\\s+điểm(?:\\s+toàn\\s+(?:đề|bài))?)\\s*(?:là\\s+|[:=]\\s*)?(' + NUMBER.source + ')(?!\\d|[.,]\\d)', 'giu');
  for (const match of (input.request ?? '').matchAll(scale)) {
    const value = units(match[1]);
    if (value !== undefined) reference.totals.add(value);
  }
  const targets = new Map<string, Set<number>>();
  const first = inventory(initial);
  for (const section of first.sections) {
    const printed = section.questions.map(slot => Number(slotNumber(slot)));
    for (const source of referencesFor(section, first.sections, reference.sections)) {
      if (section.slot) for (const point of source.points) mergeValue(targets, section.slot.key, point);
      for (const rate of section.rates) for (const point of source.rates) mergeValue(targets, rate.key, point);
      const ordinal = Boolean(source.kind || source.number) && section.questions.length > 0 &&
        section.questions.length === source.questions.size && printed[0] > 0 &&
        printed.every((number, index) => number === printed[0] + index && source.questions.has(String(index + 1)));
      section.questions.forEach((slot, index) => {
        const choices = ordinal || printed.filter(number => number === printed[index]).length === 1
          ? source.questions.get(ordinal ? String(index + 1) : slotNumber(slot)) : undefined;
        for (const point of choices?.size ? choices : source.rates) mergeValue(targets, slot.key, point);
      });
    }
  }
  // A source without a section label is safe for a question number only when that label occurs once.
  const questions = first.sections.flatMap(section => section.questions);
  if (first.sections.length > 1) for (const slot of questions) {
    if (questions.filter(question => slotNumber(question) === slotNumber(slot)).length !== 1) continue;
    for (const source of reference.sections) if (!source.number && !source.kind) {
      for (const point of source.questions.get(slotNumber(slot)) ?? []) mergeValue(targets, slot.key, point);
    }
  }
  const referenceConflicts: string[] = [];
  const sectionRequirements = first.sections.map(section => {
    const questionPoints = section.questions.map(slot => targets.get(slot.key));
    const hasCompleteScores = questionPoints.length > 0 && questionPoints.every(points => points?.size === 1);
    const subtotal = hasCompleteScores ? questionPoints.reduce((sum, points) => sum + [...points!][0], 0) : undefined;
    if (!section.slot) return subtotal;
    const declared = targets.get(section.slot.key);
    if (!declared?.size && subtotal !== undefined) mergeValue(targets, section.slot.key, subtotal);
    if (declared?.size === 1 && subtotal !== undefined && !declared.has(subtotal)) {
      referenceConflicts.push('Bản đặc tả của ' + section.slot.label + ' có tổng điểm câu khác điểm của phần. Cần xác nhận trước khi sửa.');
    }
    return declared?.size === 1 ? [...declared][0] : subtotal;
  });
  const expectedTotal = reference.totals.size === 1 ? [...reference.totals][0] : input.fullExam && reference.totals.size === 0 ? 100_000 : undefined;
  if (input.fullExam && expectedTotal !== undefined && sectionRequirements.length > 0 &&
      sectionRequirements.every(points => points !== undefined) &&
      sectionRequirements.reduce<number>((sum, points) => sum + (points ?? 0), 0) !== expectedTotal) {
    referenceConflicts.push('Cộng điểm các phần trong bản đặc tả chưa khớp thang điểm toàn đề. Cần xác nhận trước khi sửa.');
  }
  if (input.fullExam && reference.totals.size) for (const total of first.totals) targets.set(total.key, reference.totals);

  function inspect(draft: ExamDraft) {
    const { sections, totals } = inventory(draft);
    const issues = [...referenceConflicts];
    const balances: string[] = [];
    const slots = sections.flatMap(section => [...(section.slot ? [section.slot] : []), ...section.rates, ...section.questions]).concat(totals);
    const known = new Map<string, { label: string; current?: number; expected?: number }>();
    const sum = (list: Array<number | undefined>) => list.length > 0 && list.every(value => value !== undefined)
      ? list.reduce<number>((total, value) => total + (value ?? 0), 0) : undefined;
    function check(slot: Slot, label: string, current = slot.points, required = false) {
      const values = targets.get(slot.key);
      const expected = values?.size === 1 ? [...values][0] : undefined;
      known.set(slot.key, { label, current, expected });
      if (values && values.size > 1) issues.push(label + ' có nhiều mức điểm trong bản đặc tả. Cần xác nhận.');
      else if (expected !== undefined && current !== expected) issues.push(label + (current === undefined ? ' chưa ghi điểm' : ' đang ghi ' + format(current) + ' điểm') + ', bản đặc tả yêu cầu ' + format(expected) + ' điểm.');
      else if (required && expected === undefined) issues.push(label + ' chưa xác định được điểm từ bản đặc tả. Cần xác nhận.');
    }
    const sectionTotals = sections.map(section => {
      const sectionLabel = section.slot?.label;
      if (section.slot) check(section.slot, section.slot.label);
      const rates = new Set(section.rates.flatMap(rate => rate.points === undefined ? [] : [rate.points]));
      const rate = rates.size === 1 ? [...rates][0] : undefined;
      if (rates.size > 1) balances.push((sectionLabel ?? 'Phần đề') + ' có nhiều mức điểm ghi trong hướng dẫn mỗi câu.');
      for (const slot of section.rates) check(slot, (sectionLabel ? sectionLabel + ' · ' : '') + slot.label);
      const questionPoints = section.questions.map(question => {
        const current = question.points ?? rate;
        const label = (sectionLabel ? sectionLabel + ' · ' : '') + question.label;
        check(question, label, current, input.requested);
        if (question.points !== undefined && rate !== undefined && question.points !== rate) {
          balances.push(label + ' ghi ' + format(question.points) + ' điểm, khác hướng dẫn ' + format(rate) + ' điểm mỗi câu.');
        }
        return current;
      });
      const questionSum = sum(questionPoints);
      const subtotal = section.slot?.points;
      const knownSubtotal = questionPoints.reduce<number>((total, value) => total + (value ?? 0), 0);
      if (subtotal !== undefined && (questionSum !== undefined && questionSum !== subtotal || knownSubtotal > subtotal)) {
        balances.push((sectionLabel ?? 'Phần đề') + ' ghi ' + format(subtotal) + ' điểm, ' +
          (questionSum === undefined ? 'riêng các câu đã ghi điểm là ' : 'cộng điểm các câu được ') + format(questionSum ?? knownSubtotal) + ' điểm.');
      }
      return subtotal ?? questionSum;
    });
    totals.forEach(total => check(total, total.label));
    const computed = sum(sectionTotals);
    if (input.fullExam) {
      const partialSum = sectionTotals.reduce<number>((total, value) => total + (value ?? 0), 0);
      if (reference.totals.size > 1) issues.push('Bản đặc tả có nhiều mức tổng điểm. Cần xác nhận tổng điểm toàn đề.');
      if (expectedTotal !== undefined && (computed !== undefined && computed !== expectedTotal || partialSum > expectedTotal)) {
        balances.push((computed === undefined ? 'Các phần đã ghi điểm cộng được ' : 'Tổng điểm các phần là ') + format(computed ?? partialSum) + ' điểm, thang điểm yêu cầu ' + format(expectedTotal) + ' điểm.');
      }
      for (const total of totals) if (total.points !== undefined &&
        (computed !== undefined && computed !== total.points || expectedTotal !== undefined && total.points !== expectedTotal)) {
        balances.push('Đề ghi tổng ' + format(total.points) + ' điểm, cần đối chiếu với ' +
          format(computed !== undefined && computed !== total.points ? computed : expectedTotal!) + ' điểm.');
      }
      if (input.requested && computed === undefined) issues.push('Chưa đủ điểm từng phần để đối chiếu tổng điểm toàn đề.');
    }
    return { slots, known, issues: [...balances, ...issues], balances, computed };
  }

  function apply(draft: ExamDraft, entries: unknown) {
    if (!Array.isArray(entries) || !entries.length || entries.length > 220) throw new Error('Gửi từ 1 đến 220 mức điểm trong cùng một lần sửa.');
    if (referenceConflicts.length || reference.totals.size > 1) throw new Error('Bản đặc tả có điểm chưa thống nhất. Cần xác nhận trước khi sửa.');
    const before = inspect(draft);
    const edits = new Map<string, { slot: Slot; points: number }>();
    for (const entry of entries) {
      const key = entry?.key;
      const points = units(entry?.points);
      const slot = before.slots.find(item => item.key === key);
      if (!slot || edits.has(key) || points === undefined || before.known.get(key)?.expected !== points) {
        throw new Error('Chỉ sửa điểm đã xác định được từ bản đặc tả. Kiểm tra lại khối ' + (typeof key === 'string' ? key : 'được chọn') + '.');
      }
      if (slot.points !== points) edits.set(key, { slot, points });
    }
    if (!edits.size) throw new Error('Các mức điểm đã khớp.');
    const candidate = { ...draft, blocks: draft.blocks.map(block => {
      const edit = edits.get(block.key);
      return edit ? { ...block, html: updateSlot(block.html, edit.slot, edit.points) } : block;
    }) };
    const after = inspect(candidate);
    if (after.balances.length) throw new Error('Điểm chưa cân. Sửa các câu và phần liên quan trong cùng lượt. ' + after.balances.join(' '));
    if (input.fullExam && after.computed === undefined) throw new Error('Chưa đủ điểm từng phần để kiểm tra tổng điểm sau khi sửa.');
    for (const [key, { points }] of edits) if (after.known.get(key)?.current !== points) throw new Error('Không xác nhận được điểm sau khi sửa khối ' + key + '.');
    return candidate;
  }

  function supportedEdits(draft: ExamDraft): Entry[] {
    const { known } = inspect(draft);
    const coveredByRate = new Set<string>();
    for (const section of inventory(draft).sections) {
      const rate = section.rates[0] && known.get(section.rates[0].key)?.expected;
      if (rate === undefined || !section.rates.every(slot => known.get(slot.key)?.expected === rate)) continue;
      for (const question of section.questions) {
        if (question.points === undefined && known.get(question.key)?.expected === rate) coveredByRate.add(question.key);
      }
    }
    return [...known].flatMap(([key, { current, expected }]) =>
      expected !== undefined && current !== expected && !coveredByRate.has(key) ? [{ key, points: expected / 10_000 }] : []);
  }

  return { inspect, apply, supportedEdits };
}

export function mentionsExamScoreSpecification(value: string) {
  const plain = value.normalize('NFD').replace(/\p{M}/gu, '').replace(/[đĐ]/gu, 'd').replace(/[-_]/gu, ' ');
  return /\b(?:ma\s+tran|(?:ban\s+)?dac\s+ta|phan\s+bo\s+diem)\b/iu.test(plain);
}
