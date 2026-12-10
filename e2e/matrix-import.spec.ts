import { test, expect } from '@playwright/test';
import { Packer } from 'docx';
import { zipSync, strToU8 } from 'fflate';
import { matrixWord } from '../lib/matrix-word';
import { signInWithDocuments } from './document-fixture';
import { bestHeader, convertTable, mapColumns } from '../lib/matrix-import';
import type { ExamMatrix } from '../lib/exam-matrix';
const source: ExamMatrix = {
  title: 'Cuối học kỳ',
  subject: 'Toán',
  grade: '9',
  rows: [
    {
      section: 2,
      first: 3,
      last: 4,
      points: 1.25,
      topic: 'Tam giác',
      form: 'Tự luận',
      level: 'Vận dụng',
      outcome: 'Tính diện tích tam giác.',
    },
  ],
};
function workbook() {
  const rows = [
    ['Ma trận học kỳ'],
    [
      'Vị trí',
      'Chủ đề',
      'Dạng câu',
      'Mức độ',
      'Điểm mỗi câu',
      'Yêu cầu cần đạt',
    ],
    [
      'Phần 2 · Câu 3–4',
      'Tam giác',
      'TL',
      'VD',
      '1,25',
      'Tính diện tích tam giác.',
    ],
  ];
  const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
    rels = 'http://schemas.openxmlformats.org/package/2006/relationships',
    office =
      'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
  const ws =
    '<worksheet xmlns="' +
    ns +
    '"><sheetData>' +
    rows
      .map(
        (r, i) =>
          '<row r="' +
          (i + 1) +
          '">' +
          r
            .map(
              (v, j) =>
                '<c r="' +
                String.fromCharCode(65 + j) +
                (i + 1) +
                '" t="inlineStr"><is><t>' +
                v +
                '</t></is></c>',
            )
            .join('') +
          '</row>',
      )
      .join('') +
    '</sheetData></worksheet>';
  return Buffer.from(
    zipSync(
      Object.fromEntries(
        Object.entries({
          '[Content_Types].xml':
            '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
          '_rels/.rels':
            '<Relationships xmlns="' +
            rels +
            '"><Relationship Id="rId1" Type="' +
            office +
            '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
          'xl/workbook.xml':
            '<workbook xmlns="' +
            ns +
            '" xmlns:r="' +
            office +
            '"><sheets><sheet name="Đặc tả" sheetId="1" r:id="s1"/></sheets></workbook>',
          'xl/_rels/workbook.xml.rels':
            '<Relationships xmlns="' +
            rels +
            '"><Relationship Id="s1" Type="' +
            office +
            '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
          'xl/worksheets/sheet1.xml': ws,
        }).map(([k, v]) => [k, strToU8(v)]),
      ),
    ),
  );
}
for (const ext of ['docx', 'xlsx'])
  test(
    'teacher previews and edits ' + ext + ' before saving',
    async ({ page }) => {
      await signInWithDocuments(page);
      await page.goto('/doc/demo-de-giua-ky-toan-9');
      await page.getByRole('button', { name: /Ma trận và bản đặc tả/ }).click();
      const dialog = page.getByRole('dialog', {
        name: 'Ma trận và bản đặc tả',
      });
      const buffer =
        ext === 'docx' ? await Packer.toBuffer(matrixWord(source)) : workbook();
      await dialog
        .getByLabel('Nhập ma trận từ Word hoặc Excel')
        .setInputFiles({
          name: 'Nguồn.' + ext,
          mimeType: 'application/octet-stream',
          buffer,
        });
      await expect(dialog.getByText(/Xem trước dữ liệu gốc/)).toBeVisible();
      await dialog.getByRole('button', { name: 'Đưa vào bản nháp' }).click();
      await expect(
        dialog.getByLabel('Yêu cầu cần đạt', { exact: true }),
      ).toHaveValue(source.rows[0].outcome);
      expect(
        await (await page.request.get('/api/exam-matrices')).json(),
      ).toEqual([]);
      await dialog.getByLabel('Tên ma trận').fill('Đã kiểm tra');
      await dialog.getByRole('button', { name: 'Lưu mẫu' }).click();
      await expect(dialog.getByText('Đã lưu vào kho ma trận.')).toBeVisible();
      const [stored] = await (
        await page.request.get('/api/exam-matrices')
      ).json();
      expect(stored.matrix.rows).toEqual(source.rows);
      expect(stored.matrix.title).toBe('Đã kiểm tra');
    },
  );
test('matrix with level counts proposes consecutive slots and leaves unknown points unset', () => {
  const t = {
    name: 'Ma trận',
    rows: [
      ['Chủ đề', 'Nhận biết', 'Thông hiểu', 'Vận dụng'],
      ['Tam giác', '2', '', '1'],
    ],
  };
  const h = bestHeader(t).index;
  const rows = convertTable(t, h, mapColumns(t.rows[h]));
  expect(rows.map((r) => [r.first, r.last, r.level])).toEqual([
    [1, 2, 'Nhận biết'],
    [3, 3, 'Vận dụng'],
  ]);
  expect(rows.every((r) => Number.isNaN(r.points))).toBeTruthy();
});
