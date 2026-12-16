/**
 * Official MOET CV 7991 & Thông tư 27 Matrix + Specification Word (.docx) exporter.
 *
 * Page 1 (A4 Landscape): Multi-row nested-header Matrix table grouped by
 *   `Mức độ đánh giá` -> `TNKQ (Nhiều lựa chọn | Đúng - Sai | Trả lời ngắn)` + `Tự luận`
 *   each subdivided into cognitive levels (`Biết | Hiểu | VD` [| `VDC`] or `Mức 1 | Mức 2 | Mức 3`),
 *   followed by `Tổng` and `Tỉ lệ % điểm`, plus 3 official summary footer rows:
 *   `Tổng số câu`, `Tổng số điểm`, and `Tỉ lệ %`.
 *
 * Page 2 (A4 Landscape): Bản đặc tả đề kiểm tra with merged `rowSpan` for consecutive topics.
 */
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  PageOrientation,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
  type ITableCellOptions,
} from 'docx';
import {
  numberLabel,
  rowLabel,
  totals,
  type ExamMatrix,
  type SpecRow,
} from './exam-matrix';

const FONT = 'Times New Roman';

const CELL_BORDERS = {
  top: { style: BorderStyle.SINGLE, size: 4, color: '222222' },
  bottom: { style: BorderStyle.SINGLE, size: 4, color: '222222' },
  left: { style: BorderStyle.SINGLE, size: 4, color: '222222' },
  right: { style: BorderStyle.SINGLE, size: 4, color: '222222' },
};

const HEADER_SHADE = { type: ShadingType.CLEAR, color: 'auto', fill: 'E4EDF6' };
const SUBHEADER_SHADE = { type: ShadingType.CLEAR, color: 'auto', fill: 'F1F5F9' };
const TOTAL_SHADE = { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' };

type LevelSpec = { key: SpecRow['level']; short: string };

const PRIMARY_LEVELS: LevelSpec[] = [
  { key: 'Mức 1', short: 'M1' },
  { key: 'Mức 2', short: 'M2' },
  { key: 'Mức 3', short: 'M3' },
];

const STANDARD_LEVELS: LevelSpec[] = [
  { key: 'Nhận biết', short: 'Biết' },
  { key: 'Thông hiểu', short: 'Hiểu' },
  { key: 'Vận dụng', short: 'VD' },
  { key: 'Vận dụng cao', short: 'VDC' },
];

function resolveLevels(m: ExamMatrix): { isPrimary: boolean; isMixed: boolean; levels: LevelSpec[] } {
  const hasPrimary = m.rows.some((r) => r.level.startsWith('Mức '));
  const hasStandard = m.rows.some((r) => !r.level.startsWith('Mức '));
  if (hasPrimary && !hasStandard) {
    return { isPrimary: true, isMixed: false, levels: PRIMARY_LEVELS };
  }
  const hasVdc = m.rows.some((r) => r.level === 'Vận dụng cao');
  const standard = hasVdc ? STANDARD_LEVELS : STANDARD_LEVELS.slice(0, 3);
  if (hasPrimary && hasStandard) {
    const usedPrimary = PRIMARY_LEVELS.filter((p) => m.rows.some((r) => r.level === p.key));
    return { isPrimary: false, isMixed: true, levels: [...standard, ...usedPrimary] };
  }
  return { isPrimary: false, isMixed: false, levels: standard };
}

function makeCell(
  text: string,
  opts: {
    bold?: boolean;
    italics?: boolean;
    size?: number;
    align?: (typeof AlignmentType)[keyof typeof AlignmentType];
    colSpan?: number;
    rowSpan?: number;
    shade?: ITableCellOptions['shading'];
    widthPct?: number;
  } = {},
): TableCell {
  return new TableCell({
    borders: CELL_BORDERS,
    verticalAlign: VerticalAlign.CENTER,
    columnSpan: opts.colSpan && opts.colSpan > 1 ? opts.colSpan : undefined,
    rowSpan: opts.rowSpan && opts.rowSpan > 1 ? opts.rowSpan : undefined,
    shading: opts.shade,
    width: opts.widthPct ? { size: opts.widthPct, type: WidthType.PERCENTAGE } : undefined,
    margins: { top: 60, bottom: 60, left: 70, right: 70 },
    children: [
      new Paragraph({
        alignment: opts.align ?? AlignmentType.CENTER,
        spacing: { before: 0, after: 0, line: 240 },
        children: [
          new TextRun({
            text,
            font: FONT,
            size: opts.size ?? 20, // 10pt
            bold: opts.bold,
            italics: opts.italics,
          }),
        ],
      }),
    ],
  });
}

function fmtPct(part: number, whole: number): string {
  if (!whole || !part) return '0%';
  const val = Math.round((part / whole) * 1000) / 10;
  return `${numberLabel(val)}%`;
}

function buildOfficialMatrixTable(m: ExamMatrix): Table {
  const { levels } = resolveLevels(m);
  const L = levels.length;
  const allTnkqForms: Array<{ key: SpecRow['form']; label: string }> = [
    { key: 'Trắc nghiệm', label: 'Nhiều lựa chọn' },
    { key: 'Đúng/sai', label: 'Đúng – Sai' },
    { key: 'Trả lời ngắn', label: 'Trả lời ngắn' },
  ];
  const usedForms = new Set(m.rows.map((r) => r.form));
  const tnkqForms = usedForms.size > 0
    ? allTnkqForms.filter((f) => usedForms.has(f.key))
    : allTnkqForms;
  const hasEssay = usedForms.size === 0 || usedForms.has('Tự luận');
  const allForms: SpecRow['form'][] = [...tnkqForms.map((f) => f.key), ...(hasEssay ? (['Tự luận'] as const) : [])];
  if (allForms.length === 0) allForms.push('Trắc nghiệm');
  const total = totals(m);
  const topics = Array.from(new Set(m.rows.map((r) => r.topic)));

  const hasTnkq = tnkqForms.length > 0;
  const headerDepth = hasTnkq ? 4 : 3;

  // A4 landscape usable width = 16838 - 1440 = 15398 twips
  const USABLE_TWIPS = 15398;
  const ttW = 540;
  const topicW = 2800;
  const pctW = 1100;
  const numericCols = allForms.length * L + L;
  const colW = Math.max(420, Math.floor((USABLE_TWIPS - ttW - topicW - pctW) / Math.max(1, numericCols)));
  const columnWidths = [ttW, topicW, ...new Array<number>(numericCols).fill(colW), pctW];

  const headerRow1 = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      makeCell('TT', { bold: true, rowSpan: headerDepth, shade: HEADER_SHADE, size: 19 }),
      makeCell('Chương / Chủ đề', { bold: true, rowSpan: headerDepth, shade: HEADER_SHADE, size: 19 }),
      makeCell('Mức độ đánh giá', { bold: true, colSpan: allForms.length * L, shade: HEADER_SHADE, size: 19 }),
      makeCell('Tổng', { bold: true, colSpan: L, shade: HEADER_SHADE, size: 19 }),
      makeCell('Tỉ lệ % điểm', { bold: true, rowSpan: headerDepth, shade: HEADER_SHADE, size: 19 }),
    ],
  });

  const headerRow2 = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      ...(hasTnkq ? [makeCell('TNKQ', { bold: true, colSpan: tnkqForms.length * L, shade: HEADER_SHADE, size: 19 })] : []),
      ...(hasEssay ? [makeCell('Tự luận', { bold: true, colSpan: L, rowSpan: hasTnkq ? 2 : 1, shade: HEADER_SHADE, size: 19 })] : []),
      ...levels.map((lv) =>
        makeCell(lv.short, { bold: true, rowSpan: headerDepth - 1, shade: SUBHEADER_SHADE, size: 18 }),
      ),
    ],
  });

  const headerRows: TableRow[] = [headerRow1, headerRow2];
  if (hasTnkq) {
    headerRows.push(
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: tnkqForms.map((f) =>
          makeCell(f.label, { bold: true, colSpan: L, shade: SUBHEADER_SHADE, size: 18 }),
        ),
      }),
    );
  }
  headerRows.push(
    new TableRow({
      tableHeader: true,
      cantSplit: true,
      children: allForms.flatMap(() =>
        levels.map((lv) => makeCell(lv.short, { bold: true, shade: SUBHEADER_SHADE, size: 17 })),
      ),
    }),
  );

  const sumRows = (rows: SpecRow[]) =>
    rows.reduce(
      (acc, r) => {
        const c = Math.max(0, r.last - r.first + 1);
        return { count: acc.count + c, points: acc.points + c * r.points };
      },
      { count: 0, points: 0 },
    );

  // Body rows grouped by topic
  const bodyRows = topics.map((topic, idx) => {
    const tRows = m.rows.filter((r) => r.topic === topic);
    const tTotal = sumRows(tRows);
    const formCells = allForms.flatMap((form) =>
      levels.map((lv) => {
        const c = sumRows(tRows.filter((r) => r.form === form && r.level === lv.key)).count;
        return makeCell(c > 0 ? String(c) : '', { size: 19 });
      }),
    );
    const totalLevelCells = levels.map((lv) => {
      const c = sumRows(tRows.filter((r) => r.level === lv.key)).count;
      return makeCell(c > 0 ? String(c) : '0', { bold: true, size: 19, shade: TOTAL_SHADE });
    });

    return new TableRow({
      cantSplit: true,
      children: [
        makeCell(String(idx + 1), { size: 19 }),
        makeCell(topic, { align: AlignmentType.START, bold: true, size: 19 }),
        ...formCells,
        ...totalLevelCells,
        makeCell(fmtPct(tTotal.points, total.points), { bold: true, size: 19 }),
      ],
    });
  });

  // Footer 1: Tổng số câu
  const footerCount = new TableRow({
    cantSplit: true,
    children: [
      makeCell('Tổng số câu', { bold: true, colSpan: 2, shade: TOTAL_SHADE, size: 19 }),
      ...allForms.flatMap((form) =>
        levels.map((lv) => {
          const c = sumRows(m.rows.filter((r) => r.form === form && r.level === lv.key)).count;
          return makeCell(c > 0 ? String(c) : '0', { bold: true, shade: TOTAL_SHADE, size: 18 });
        }),
      ),
      ...levels.map((lv) => {
        const c = sumRows(m.rows.filter((r) => r.level === lv.key)).count;
        return makeCell(String(c), { bold: true, shade: TOTAL_SHADE, size: 19 });
      }),
      makeCell(String(total.count), { bold: true, shade: HEADER_SHADE, size: 19 }),
    ],
  });

  // Footer 2: Tổng số điểm (grouped per form + per level)
  const footerPoints = new TableRow({
    cantSplit: true,
    children: [
      makeCell('Tổng số điểm', { bold: true, colSpan: 2, shade: TOTAL_SHADE, size: 19 }),
      ...allForms.map((form) => {
        const pts = sumRows(m.rows.filter((r) => r.form === form)).points;
        return makeCell(numberLabel(pts), { bold: true, colSpan: L, shade: TOTAL_SHADE, size: 19 });
      }),
      ...levels.map((lv) => {
        const pts = sumRows(m.rows.filter((r) => r.level === lv.key)).points;
        return makeCell(numberLabel(pts), { bold: true, shade: TOTAL_SHADE, size: 18 });
      }),
      makeCell(numberLabel(total.points), { bold: true, shade: HEADER_SHADE, size: 19 }),
    ],
  });

  // Footer 3: Tỉ lệ %
  const footerPct = new TableRow({
    cantSplit: true,
    children: [
      makeCell('Tỉ lệ %', { bold: true, colSpan: 2, shade: TOTAL_SHADE, size: 19 }),
      ...allForms.map((form) => {
        const pts = sumRows(m.rows.filter((r) => r.form === form)).points;
        return makeCell(fmtPct(pts, total.points), { bold: true, colSpan: L, shade: TOTAL_SHADE, size: 19 });
      }),
      ...levels.map((lv) => {
        const pts = sumRows(m.rows.filter((r) => r.level === lv.key)).points;
        return makeCell(fmtPct(pts, total.points), { bold: true, shade: TOTAL_SHADE, size: 18 });
      }),
      makeCell(total.points ? '100%' : '—', { bold: true, shade: HEADER_SHADE, size: 19 }),
    ],
  });

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    columnWidths,
    rows: [...headerRows, ...bodyRows, footerCount, footerPoints, footerPct],
  });
}

function buildSpecificationTable(m: ExamMatrix): Table {
  // Sort gently by topic appearance so consecutive identical topics can merge via rowSpan.
  const topicOrder = Array.from(new Set(m.rows.map((r) => r.topic)));
  const grouped = topicOrder.flatMap((topic) =>
    m.rows
      .filter((r) => r.topic === topic)
      .sort((a, b) => a.section - b.section || a.first - b.first),
  );

  const header = new TableRow({
    tableHeader: true,
    cantSplit: true,
    children: [
      makeCell('TT', { bold: true, shade: HEADER_SHADE, size: 19 }),
      makeCell('Chương / Chủ đề', { bold: true, shade: HEADER_SHADE, size: 19 }),
      makeCell('Yêu cầu cần đạt', { bold: true, shade: HEADER_SHADE, size: 19 }),
      makeCell('Mức độ', { bold: true, shade: HEADER_SHADE, size: 19 }),
      makeCell('Dạng câu', { bold: true, shade: HEADER_SHADE, size: 19 }),
      makeCell('Vị trí câu', { bold: true, shade: HEADER_SHADE, size: 19 }),
      makeCell('Điểm/câu', { bold: true, shade: HEADER_SHADE, size: 19 }),
      makeCell('Tổng điểm', { bold: true, shade: HEADER_SHADE, size: 19 }),
    ],
  });

  const rows: TableRow[] = [];
  let i = 0;
  let topicNum = 0;
  while (i < grouped.length) {
    const topic = grouped[i].topic;
    let span = 1;
    while (i + span < grouped.length && grouped[i + span].topic === topic) span += 1;
    topicNum += 1;

    for (let k = 0; k < span; k += 1) {
      const r = grouped[i + k];
      const count = Math.max(0, r.last - r.first + 1);
      const cells: TableCell[] = [];
      if (k === 0) {
        cells.push(makeCell(String(topicNum), { rowSpan: span, size: 19 }));
        cells.push(makeCell(topic, { rowSpan: span, align: AlignmentType.START, bold: true, size: 19 }));
      }
      cells.push(
        makeCell(r.outcome, { align: AlignmentType.START, size: 19 }),
        makeCell(r.level, { size: 18 }),
        makeCell(r.form, { size: 18 }),
        makeCell(rowLabel(r), { size: 18 }),
        makeCell(numberLabel(r.points), { size: 19 }),
        makeCell(numberLabel(count * r.points), { bold: true, size: 19 }),
      );
      rows.push(new TableRow({ cantSplit: true, children: cells }));
    }
    i += span;
  }

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [header, ...rows],
  });
}

export function matrixWord(m: ExamMatrix) {
  const total = totals(m);
  const { isPrimary, isMixed } = resolveLevels(m);

  const heading = (text: string, pageBreakBefore = false) =>
    new Paragraph({
      alignment: AlignmentType.CENTER,
      pageBreakBefore,
      spacing: { before: 60, after: 80 },
      children: [new TextRun({ text: text.toUpperCase(), font: FONT, size: 28, bold: true })],
    });

  const subtitle = () =>
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      children: [
        new TextRun({
          text: `${m.title} — Môn: ${m.subject} — Lớp: ${m.grade}`,
          font: FONT,
          size: 22,
          italics: true,
        }),
      ],
    });

  return new Document({
    title: m.title,
    creator: 'Hỗ trợ giáo viên',
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: PageOrientation.LANDSCAPE,
              width: 11906,
              height: 16838,
            },
            margin: { top: 720, bottom: 720, left: 720, right: 720 },
          },
        },
        children: [
          heading(
            isPrimary
              ? 'Ma trận đề kiểm tra (Thông tư 27)'
              : isMixed
                ? 'Khung ma trận đề kiểm tra'
                : 'Khung ma trận đề kiểm tra định kỳ',
          ),
          subtitle(),
          buildOfficialMatrixTable(m),
          new Paragraph({
            spacing: { before: 120 },
            children: [
              new TextRun({
                text: `Tổng cộng: ${total.count} câu · Tổng điểm: ${numberLabel(total.points)} điểm.`,
                font: FONT,
                size: 20,
                italics: true,
              }),
            ],
          }),
          heading('Bản đặc tả đề kiểm tra', true),
          subtitle(),
          buildSpecificationTable(m),
          new Paragraph({
            spacing: { before: 160 },
            children: [
              new TextRun({
                text: `Tổng cộng: ${total.count} câu · ${numberLabel(total.points)} điểm`,
                font: FONT,
                size: 20,
                bold: true,
              }),
            ],
          }),
        ],
      },
    ],
  });
}

export async function downloadMatrix(m: ExamMatrix) {
  const blob = await Packer.toBlob(matrixWord(m));
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download =
    (m.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').trim() || 'Ma trận') +
    '.docx';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
