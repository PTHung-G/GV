import { unzipSync, strFromU8 } from 'fflate';
import { matrixForms, matrixLevels, type SpecRow } from './exam-matrix';

export type MatrixTable = {
  name: string;
  rows: string[][];
  mergedCopies?: Set<string>;
};
const elements = (root: Element | Document, name: string) =>
  Array.from(root.getElementsByTagNameNS('*', name));
const children = (e: Element, name: string) =>
  Array.from(e.children).filter((n) => n.localName === name);
const clean = (s: string) =>
  s
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9]/g, '');
export async function readMatrixTables(file: File): Promise<MatrixTable[]> {
  if (file.size > 15 * 1024 * 1024) throw Error('Chọn tệp nhỏ hơn 15 MB.');
  let size = 0;
  const zip = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter: (f) => {
      if (
        !/^(word\/document\.xml|xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|worksheets\/[^/]+\.xml|sharedStrings\.xml))$/.test(
          f.name,
        )
      )
        return false;
      size += f.originalSize;
      if (size > 24 * 1024 * 1024)
        throw Error('Tệp có quá nhiều dữ liệu để nhập.');
      return true;
    },
  });
  function xml(path: string) {
    if (!zip[path]) throw Error('Thiếu dữ liệu bảng trong tệp.');
    const d = new DOMParser().parseFromString(
      strFromU8(zip[path]),
      'application/xml',
    );
    if (d.getElementsByTagName('parsererror').length)
      throw Error('Không đọc được bảng trong tệp.');
    return d;
  }
  const tables: MatrixTable[] = [];
  if (zip['word/document.xml']) {
    for (const [i, t] of elements(xml('word/document.xml'), 'tbl').entries()) {
      const vertical: string[] = [];
      const mergedCopies = new Set<string>();
      const rows = children(t, 'tr').map((tr, r) => {
        const values: string[] = [];
        for (const tc of children(tr, 'tc')) {
          const text = elements(tc, 'p')
            .map((p) =>
              elements(p, 't')
                .map((x) => x.textContent)
                .join(''),
            )
            .join(' ')
            .trim();
          const span = Number(
            elements(tc, 'gridSpan')[0]?.getAttributeNS(
              tc.namespaceURI,
              'val',
            ) ?? 1,
          );
          if (!Number.isInteger(span) || span < 1 || values.length + span > 256)
            throw Error('Bảng Word quá rộng.');
          const merge = elements(tc, 'vMerge')[0];
          const v =
            merge && merge.getAttributeNS(tc.namespaceURI, 'val') !== 'restart'
              ? (vertical[values.length] ?? text)
              : text;
          for (let n = 0; n < span; n++) {
            if (
              n > 0 ||
              (merge &&
                merge.getAttributeNS(tc.namespaceURI, 'val') !== 'restart')
            )
              mergedCopies.add(r + ':' + values.length);
            vertical[values.length] = merge ? v : '';
            values.push(v);
          }
        }
        return values;
      });
      tables.push({ name: 'Bảng ' + (i + 1), rows, mergedCopies });
    }
  } else if (zip['xl/workbook.xml']) {
    const strings = zip['xl/sharedStrings.xml']
      ? elements(xml('xl/sharedStrings.xml'), 'si').map((s) =>
          elements(s, 't')
            .map((n) => n.textContent)
            .join(''),
        )
      : [];
    const rels = elements(xml('xl/_rels/workbook.xml.rels'), 'Relationship');
    for (const sheet of elements(xml('xl/workbook.xml'), 'sheet')) {
      const id = Array.from(sheet.attributes).find(
        (a) => a.localName === 'id',
      )?.value;
      const rel =
        rels.find((r) => r.getAttribute('Id') === id)?.getAttribute('Target') ??
        '';
      const path = rel.startsWith('/')
        ? rel.slice(1)
        : 'xl/' + rel.replace(/^\.\//, '');
      if (!zip[path]) continue;
      const d = xml(path),
        rows: string[][] = [];
      const coord = (ref: string) => {
        const m = /^([A-Z]+)(\d+)$/.exec(ref);
        if (!m) return null;
        const c =
          Array.from(m[1]).reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) -
          1;
        return [Number(m[2]) - 1, c];
      };
      for (const cell of elements(d, 'c')) {
        const p = coord(cell.getAttribute('r') ?? '');
        if (!p) continue;
        const val = elements(cell, 'v')[0]?.textContent ?? '';
        const v =
          cell.getAttribute('t') === 's'
            ? strings[Number(val)]
            : cell.getAttribute('t') === 'inlineStr'
              ? elements(cell, 't')
                  .map((t) => t.textContent)
                  .join('')
              : val;
        if (!v) continue;
        if (p[0] >= 3000 || p[1] >= 256)
          throw Error('Trang tính vượt quá 3.000 dòng hoặc 256 cột.');
        (rows[p[0]] ??= [])[p[1]] = v;
      }
      const mergedCopies = new Set<string>();
      for (const merge of elements(d, 'mergeCell')) {
        const [a, b] = (merge.getAttribute('ref') ?? '').split(':').map(coord);
        if (!a || !b || b[0] >= 3000 || b[1] >= 256 || !rows[a[0]]?.[a[1]])
          continue;
        for (let r = a[0]; r <= b[0]; r++)
          for (let c = a[1]; c <= b[1]; c++) {
            (rows[r] ??= [])[c] = rows[a[0]][a[1]];
            if (r !== a[0] || c !== a[1]) mergedCopies.add(r + ':' + c);
          }
      }
      tables.push({
        name: sheet.getAttribute('name') ?? 'Trang tính',
        rows: Array.from(rows, (r) => r ?? []),
        mergedCopies,
      });
    }
  }
  if (!tables.some((t) => t.rows.length >= 2))
    throw Error(
      'Không tìm thấy bảng có tiêu đề và dữ liệu. Chọn tệp Word (.docx) hoặc Excel (.xlsx).',
    );
  return tables.filter((t) => t.rows.length >= 2);
}

export const fields = {
  position: 'Vị trí',
  section: 'Phần',
  first: 'Từ câu',
  last: 'Đến câu',
  topic: 'Chủ đề',
  outcome: 'Yêu cầu cần đạt',
  level: 'Mức độ',
  form: 'Dạng câu',
  points: 'Điểm/câu',
};
type Field = keyof typeof fields;
export type Mapping = Record<Field, number>;
const aliases: Record<Field, string[]> = {
  position: ['câu', 'vị trí câu', 'số thứ tự câu'],
  section: ['phần số'],
  first: ['câu đầu'],
  last: ['câu cuối'],
  topic: [
    'chủ đề/chương',
    'chương/chủ đề',
    'chủ đề/nội dung',
    'chương',
    'nội dung',
    'đơn vị kiến thức',
  ],
  outcome: ['yccđ', 'yêu cầu', 'đặc tả'],
  level: ['mức độ nhận thức', 'cấp độ'],
  form: ['hình thức', 'loại câu', 'dạng câu hỏi'],
  points: ['điểm mỗi câu', 'điểm từng câu'],
};
export function mapColumns(cells: string[]): Mapping {
  return Object.fromEntries(
    Object.entries(fields).map(([k, label]) => [
      k,
      cells.findIndex((c) =>
        [label, ...aliases[k as Field]].some(
          (x) => clean(x) === clean(c ?? ''),
        ),
      ),
    ]),
  ) as Mapping;
}
export function bestHeader(t: MatrixTable) {
  let score = -1,
    index = 0;
  t.rows.slice(0, 25).forEach((r, i) => {
    // A body row never becomes a header just because the previous row was a heading.
    const heading =
      r.filter((v) => v && (columnLevel(v) || headerForm(v))).length >= 2;
    const n =
      Object.values(mapColumns(r)).filter((v) => v >= 0).length +
      (heading && hasLevelColumns(t, i)
        ? 4 +
          headerTree(t, i).filter(
            (path) => path.some(columnLevel) && path.some(headerForm),
          ).length
        : 0);
    if (n > score) {
      score = n;
      index = i;
    }
  });
  return { score, index };
}
function columnLevel(label: string) {
  const k = clean(label);
  return (
    matrixLevels.find((l) => clean(l) === k) ??
    (
      {
        biet: 'Nhận biết',
        hieu: 'Thông hiểu',
        nb: 'Nhận biết',
        th: 'Thông hiểu',
        vd: 'Vận dụng',
        vdc: 'Vận dụng cao',
      } as Record<string, SpecRow['level']>
    )[k]
  );
}
function headerForm(s: string): SpecRow['form'] | undefined {
  const name = clean(s.replace(/\s*(?:\([ivx]+\)|\s+[ivx]+)$/iu, ''));
  if (/^(dungsai|tracnghiemdungsai|ds)$/.test(name)) return 'Đúng/sai';
  if (/^(traloingan|tracnghiemtraloingan|tln)$/.test(name))
    return 'Trả lời ngắn';
  if (/^(tuluan|tl)$/.test(name)) return 'Tự luận';
  if (/^(nhieuluachon|nhieuphuonganluachon|tracnghiem|tnkq|tn|mcq)$/.test(name))
    return 'Trắc nghiệm';
}
export function headerTree(t: MatrixTable, end: number) {
  let start = end;
  while (start > 0 && end - start < 8) {
    const prev = t.rows[start - 1];
    if (
      !prev.some(
        (v) =>
          columnLevel(v ?? '') ||
          headerForm(v ?? '') ||
          /^(tong|mucdodanhgia|chuongchude|chudechuong)$/.test(clean(v ?? '')),
      )
    )
      break;
    start--;
  }
  const group = t.rows.slice(start, end + 1);
  const width = Math.max(...group.map((r) => r.length));
  return Array.from({ length: width }, (_, c) =>
    group.map((r) => r[c]?.trim()).filter((v): v is string => !!v),
  );
}
export function tableMapping(t: MatrixTable, h: number) {
  const cols = headerTree(t, h),
    mapping = mapColumns(t.rows[h]);
  for (const k of Object.keys(fields) as Field[])
    if (mapping[k] < 0)
      mapping[k] = cols.findIndex((col) =>
        col.some((v) => mapColumns([v])[k] === 0),
      );
  return mapping;
}
export function hasLevelColumns(t: MatrixTable, h: number) {
  return (
    h >= 0 &&
    h < t.rows.length &&
    headerTree(t, h).filter((path) => path.some(columnLevel)).length >= 2
  );
}
export function convertTable(
  table: MatrixTable,
  header: number,
  mapping: Mapping,
): SpecRow[] {
  const rows: SpecRow[] = [];
  const headers = headerTree(table, header);
  const wide =
    hasLevelColumns(table, header) &&
    mapping.level < 0 &&
    mapping.first < 0 &&
    mapping.position < 0;
  const topicCol = mapping.topic;
  const topicCols = headers.flatMap((path, c) =>
    c === topicCol ||
    (topicCol >= 0 && path.join('/') === headers[topicCol]?.join('/'))
      ? [c]
      : [],
  );
  const topicAt = (r: number) =>
    [
      ...new Set(
        topicCols.map((c) => table.rows[r][c]?.trim()).filter(Boolean),
      ),
    ].join(' ');
  for (let r = header + 1; r < table.rows.length; r++) {
    const cells = table.rows[r];
    const get = (k: Field) => (cells[mapping[k]] ?? '').trim();
    if (
      !cells.some((c) => c?.trim()) ||
      cells.some((v) =>
        /^(?:tổng số (?:câu|điểm)|t[ỉỷ] lệ\s*%|total (?:questions?|marks?|points?))\s*$/iu.test(
          v?.trim() ?? '',
        ),
      ) ||
      /^(?:(?:tổng|cộng)(?:\s+(?:số câu|số điểm|cộng|điểm|toàn bài))?|t[ỉỷ] lệ\s*%?)(?:\s*[:.]|$)/iu.test(
        cells.find((x) => x?.trim())?.trim() ?? '',
      )
    )
      continue;
    const position = get('position').match(
      /^\s*(?:(?:phần|part|section)\s*(\d+)\s*[·.:,-]?\s*)?(?:(?:câu|question)\s*)?(\d+)(?:\s*[-–—]\s*(?:(?:câu|question)\s*)?(\d+))?\s*$/iu,
    );
    const num = (s: string) =>
      s && /^\d+(?:[.,]\d+)?$/.test(s) ? Number(s.replace(',', '.')) : NaN;
    const first = num(get('first') || position?.[2] || '');
    const form =
      matrixForms.find((x) => clean(x) === clean(get('form'))) ??
      (
        {
          tn: 'Trắc nghiệm',
          tnkq: 'Trắc nghiệm',
          tl: 'Tự luận',
          ds: 'Đúng/sai',
          tln: 'Trả lời ngắn',
        } as Record<string, SpecRow['form']>
      )[clean(get('form'))];
    const level =
      matrixLevels.find((x) => clean(x) === clean(get('level'))) ??
      (
        {
          biet: 'Nhận biết',
          hieu: 'Thông hiểu',
          nb: 'Nhận biết',
          th: 'Thông hiểu',
          vd: 'Vận dụng',
          vdc: 'Vận dụng cao',
        } as Record<string, SpecRow['level']>
      )[clean(get('level'))];
    const record: SpecRow = {
      section: num(get('section') || position?.[1] || '0'),
      first,
      last:
        get('last') || position?.[3] ? num(get('last') || position![3]) : first,
      topic: get('topic'),
      outcome: get('outcome'),
      points: num(get('points').replace(/\s*(?:điểm|đ)$/iu, '')),
      level: level ?? ('' as SpecRow['level']),
      form: form ?? ('' as SpecRow['form']),
    };
    if (wide) {
      for (const [c, path] of headers.entries()) {
        if (table.mergedCopies?.has(r + ':' + c)) continue;
        if (path.some((v) => /^(tong|cong|total|tile|tyle)/.test(clean(v))))
          continue;
        const column = path.map(columnLevel).filter(Boolean).at(-1);
        const form = path.map(headerForm).filter(Boolean).at(-1) ?? record.form;
        if (!column) continue;
        const value = (cells[c] ?? '').trim();
        if (!value || /^[-–—0]$/.test(value)) continue;
        const explicit =
          /^(?:câu|bài|question|q|c|tl|tn)\s*(\d+)(?:\s*[-–]\s*(\d+))?$/iu.exec(value);
        const count = /^\d+$/.test(value) ? Number(value) : NaN;
        const ambiguous =
          !explicit &&
          (!Number.isSafeInteger(count) || count > 500 || form === 'Đúng/sai');
        const n = explicit
          ? Number(explicit[2] ?? explicit[1]) - Number(explicit[1]) + 1
          : count;
        const previous = Math.max(
          0,
          ...rows
            .filter(
              (r) => r.section === record.section && Number.isFinite(r.last),
            )
            .map((r) => r.last),
        );
        const topics = new Set([topicAt(r)]);
        for (
          let next = r + 1;
          next < table.rows.length &&
          table.mergedCopies?.has(next + ':' + c) &&
          table.rows[next][c] === cells[c];
          next++
        ) {
          topics.add(topicAt(next));
        }
        rows.push({
          ...record,
          topic: [...topics].filter(Boolean).join(' '),
          first: ambiguous
            ? NaN
            : explicit
              ? Number(explicit[1])
              : previous + 1,
          last: ambiguous
            ? NaN
            : explicit
              ? Number(explicit[2] ?? explicit[1])
              : previous + n,
          ...(ambiguous
            ? {
                importNote:
                  'Ô gốc “' +
                  value.slice(0, 150) +
                  '” (' +
                  path.join(' / ').slice(0, 180) +
                  '). Kiểm tra số câu hoặc số ý trước khi lưu.',
              }
            : {}),
          level: column!,
          form,
        });
      }
    } else rows.push(record);
    if (rows.length > 120) throw Error('Chọn bảng đặc tả tối đa 120 dòng.');
  }
  return rows;
}
