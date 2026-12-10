import {
  Document,
  HeadingLevel,
  Packer,
  PageOrientation,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import {
  matrixLevels,
  numberLabel,
  rowLabel,
  totals,
  type ExamMatrix,
} from './exam-matrix';

function table(headers: string[], data: string[][]) {
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headers, ...data].map(
      (row, i) =>
        new TableRow({
          tableHeader: i === 0,
          cantSplit: true,
          children: row.map(
            (text) =>
              new TableCell({
                shading: i === 0 ? { fill: 'E4EDF6' } : undefined,
                children: [
                  new Paragraph({
                    children: [new TextRun({ text, bold: i === 0 })],
                  }),
                ],
              }),
          ),
        }),
    ),
  });
}
export function matrixWord(m: ExamMatrix) {
  const total = totals(m);
  const levels = matrixLevels.filter((l) => m.rows.some((r) => r.level === l));
  const topics = Array.from(new Set(m.rows.map((r) => r.topic)));
  const summary = topics.map((topic) => {
    const rows = m.rows.filter((r) => r.topic === topic);
    const t = totals({ ...m, rows });
    return [
      topic,
      ...levels.map((level) =>
        String(
          totals({ ...m, rows: rows.filter((r) => r.level === level) }).count,
        ),
      ),
      String(t.count),
      numberLabel(t.points),
      total.points ? numberLabel((100 * t.points) / total.points) + '%' : '—',
    ];
  });
  summary.push([
    'Tổng',
    ...levels.map((level) =>
      String(
        totals({ ...m, rows: m.rows.filter((r) => r.level === level) }).count,
      ),
    ),
    String(total.count),
    numberLabel(total.points),
    total.points ? '100%' : '—',
  ]);
  const title = (text: string, pageBreakBefore = false) =>
    new Paragraph({ text, heading: HeadingLevel.HEADING_1, pageBreakBefore });
  const meta = () =>
    new Paragraph({
      text: `${m.title} · ${m.subject} · Lớp ${m.grade}`,
      spacing: { after: 200 },
    });
  return new Document({
    sections: [
      {
        properties: {
          page: {
            size: {
              orientation: PageOrientation.LANDSCAPE,
              width: 11906,
              height: 16838,
            },
          },
        },
        children: [
          title('Ma trận đề kiểm tra'),
          meta(),
          table(['Chủ đề', ...levels, 'Số câu', 'Điểm', 'Tỷ lệ điểm'], summary),
          title('Bản đặc tả đề kiểm tra', true),
          meta(),
          table(
            [
              'Vị trí',
              'Chủ đề',
              'Yêu cầu cần đạt',
              'Mức độ',
              'Dạng câu',
              'Điểm/câu',
            ],
            m.rows.map((r) => [
              rowLabel(r),
              r.topic,
              r.outcome,
              r.level,
              r.form,
              numberLabel(r.points),
            ]),
          ),
          new Paragraph({
            text: `Tổng cộng: ${total.count} câu · ${numberLabel(total.points)} điểm`,
            spacing: { before: 160 },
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
