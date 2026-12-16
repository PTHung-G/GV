import { parseFragment, serializeOuter, type DefaultTreeAdapterMap } from 'parse5';
/** Legacy HTML import & multi-format key parser. All imported keys require teacher review; no points are invented. */
import { formatTfStatements, parseTfStatements, type AnswerKeyQuestion } from './rubric';

function text(html: string): string {
  // Preserve the original LaTeX instead of KaTeX's duplicated display text.
  return html
    .replace(/<span\b[^>]*data-latex="([^"]*)"[^>]*>[\s\S]*?<\/span>/gi, '$1')
    .replace(/<annotation\b[^>]*>[\s\S]*?<\/annotation>/gi, '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, ' ')
    .trim();
}

function points(value: string): string | undefined {
  const match = /^\s*\(?(\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|pts?|marks?)?\)?\s*$/i.exec(value);
  return match?.[1].replace('.', ',');
}

function number(label: string): number {
  return Number(/(?:(?:Câu|Bài|Question)\s*)?(\d+)/i.exec(label)?.[1]);
}

function readCell(html: string) {
  const meta: Pick<AnswerKeyQuestion, 'sectionNo' | 'reviewNotes'> & { answer?: string } = {};
  if (!/data-key-(?:meta|section|final)/i.test(html)) return { value: text(html), meta };
  const section = /\bdata-key-section="(\d+)"/i.exec(html);
  if (section) meta.sectionNo = Number(section[1]);
  const fragment = parseFragment(html.replace(/^<t[dh]\b[^>]*>|<\/t[dh]>$/gi, ''));
  const kept: string[] = [];
  function visit(node: DefaultTreeAdapterMap['childNode'], annotation = false) {
    if ('tagName' in node) {
      if (node.attrs.some(a => a.name === 'data-key-final')) {
        meta.answer = text(serializeOuter(node));
        return;
      }
      if (node.attrs.some(a => a.name === 'data-key-note')) {
        (meta.reviewNotes ??= []).push(text(serializeOuter(node)));
        return;
      }
      if (annotation || node.attrs.some(a => a.name === 'data-key-meta')) {
        node.childNodes.forEach(child => visit(child, true));
        return;
      }
    }
    if (!annotation) kept.push(serializeOuter(node));
  }
  fragment.childNodes.forEach(child => visit(child));
  return { value: text(kept.join('')), meta };
}

export function parseAnswerKeyHtml(html: string): AnswerKeyQuestion[] {
  const result: AnswerKeyQuestion[] = [];
  const seenKeys = new Set<string>();

  function put(q: AnswerKeyQuestion, allowDuplicateNoAcrossSections = false) {
    const no = number(q.label);
    if (!Number.isInteger(no) || no <= 0) return;
    const key = q.sectionNo ? `section:${q.sectionNo}:${no}` : allowDuplicateNoAcrossSections ? `${q.type ?? 'mc'}:${no}` : String(no);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      result.push(q);
    }
  }

  for (const table of html.match(/<table\b[\s\S]*?<\/table>/gi) ?? []) {
    const rawRows = (table.match(/<tr\b[\s\S]*?<\/tr>/gi) ?? []).map((row) =>
      (row.match(/<t[dh]\b[\s\S]*?<\/t[dh]>/gi) ?? []).map(readCell),
    );

    const rows = rawRows.map(row => row.map(cell => cell.value));
    const metadata = (row: string[], column = 0) => {
      const meta = rawRows[rows.indexOf(row)]?.[column]?.meta ?? {};
      return meta.sectionNo ? { ...meta, displayNo: number(row[column]) } : meta;
    };
    if (/data-key-choices\b/i.test(table)) {
      for (const cells of rows) {
        if (!Number.isInteger(number(cells[0])) || !/^[A-D]$/.test(cells[1] ?? '')) continue;
        put({ type: 'mc', label: cells[0], answer: cells[1], points: points(cells[2] ?? ''), ...metadata(cells) });
      }
      continue;
    }
    if (/data-tf-grid\b/i.test(table)) {
      for (const cells of rows) {
        if (!/^(?:(?:Câu|Bài|Question)\s*)?\d+$/i.test(cells[0] ?? '') || cells.length < 5) continue;
        const st = parseTfStatements(`${cells[1] ?? ''}${cells[2] ?? ''}${cells[3] ?? ''}${cells[4] ?? ''}`);
        if (!st) continue;
        const pts = points(cells[5] ?? '');
        put(
          {
            ...metadata(cells),
            type: 'tf',
            label: `Câu ${number(cells[0])}`,
            answer: formatTfStatements(st),
            statements: st,
            ...(pts ? { points: pts } : {}),
          },
          true,
        );
      }
      continue;
    }

    if (/data-short-grid\b/i.test(table)) {
      for (const cells of rows) {
        if (!/^(?:(?:Câu|Bài|Question)\s*)?\d+$/i.test(cells[0] ?? '') || !cells[1]?.trim()) continue;
        const pts = points(cells[2] ?? '');
        put(
          {
            ...metadata(cells),
            type: 'short',
            label: `Câu ${number(cells[0])}`,
            answer: cells[1].trim(),
            ...(pts ? { points: pts } : {}),
          },
          true,
        );
      }
      continue;
    }

    const header = rows.findIndex((row) => /^Câu$/i.test(row[0] ?? '') && row.slice(1).some((cell) => /^\d+$/.test(cell)));
    if (header >= 0) {
      const labels = rows[header];
      const answers = rows.slice(header + 1).find((row) => /^Đáp án$/i.test(row[0] ?? ''));
      const scores = rows.slice(header + 1).find((row) => /^Điểm$/i.test(row[0] ?? ''));
      if (answers) {
        labels.slice(1).forEach((label, index) => {
          if (/^[A-D]$/i.test(answers[index + 1] ?? '')) {
            put({
              ...metadata(labels, index + 1),
              label: `Câu ${label}`,
              answer: answers[index + 1].toUpperCase(),
              ...(points(scores?.[index + 1] ?? '') ? { points: points(scores![index + 1]) } : {}),
            });
          }
        });
      }
      continue;
    }

    if (/data-rubric\b/i.test(table)) {
      let current: AnswerKeyQuestion | undefined;
      for (const cells of rows) {
        if (cells.length < 4 || /^(?:Câu|Question)$/i.test(cells[0])) continue;
        if (/(?:Câu|Bài|Question)\s*\d+/i.test(cells[0])) {
          const total = /\((\d+(?:[.,]\d+)?)\s*(?:điểm|đ|points?|pts?|marks?)\)/i.exec(cells[0])?.[1];
          current = {
            label: `Câu ${number(cells[0])}`,
            type: 'essay',
            answer: '',
            ...metadata(cells),
            ...(total ? { points: total.replace('.', ',') } : {}),
            steps: [],
          };
          put(current, true);
        }
        if (current && cells[2]) {
          current.steps!.push({ text: [cells[1], cells[2]].filter(Boolean).join(' '), ...(points(cells[3]) ? { points: points(cells[3]) } : {}) });
        }
      }
      continue;
    }

    for (const cells of rows) {
      if (!/^(?:(?:Câu|Bài|Question)\s*)?\d+$/i.test(cells[0] ?? '') || !/^[A-D]$/i.test(cells[1] ?? '')) continue;
      put({
        label: `Câu ${number(cells[0])}`,
        answer: cells[1].toUpperCase(),
        ...(points(cells[2] ?? '') ? { points: points(cells[2]) } : {}),
      });
    }
  }

  // Parse plain lines outside tables as well, without treating numeric point cells as answers.
  const plain = html.replace(/<table\b[\s\S]*?<\/table>/gi, '');
  for (const block of plain.split(/<\/(?:p|div|li|h\d)>|<br\s*\/?>/i)) {
    const line = text(block);
    const pattern = /(?:(?:Câu|Bài|Question)\s*)?(\d{1,3})\s*[.:)\-–]\s*([A-D])(?!\p{L})/giu;
    for (let match = pattern.exec(line); match; match = pattern.exec(line)) {
      put({ label: `Câu ${match[1]}`, answer: match[2].toUpperCase() });
    }
  }

  if (result.some(q => q.sectionNo)) return result.sort((a, b) => (a.sectionNo ?? 0) - (b.sectionNo ?? 0) || number(a.label) - number(b.label));
  const hasTypedSections = result.some((q) => q.type === 'tf' || q.type === 'short');
  return hasTypedSections
    ? result
    : [...result].sort((a, b) => number(a.label) - number(b.label));
}
