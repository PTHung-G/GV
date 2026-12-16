import { expect, test } from '@playwright/test';
import { inflateRawSync } from 'node:zlib';
import { Packer } from 'docx';
import {
  exportDocxBuffer,
  preprocessLatexForDocx,
  readRasterDimensions,
} from '../../lib/docx-export';
import {
  groupVerticalChoiceBlocks,
  isWordToggleOn,
  splitHorizontalChoicesHtml,
} from '../../lib/docx-import';
import { DEFAULT_DOC_SETTINGS } from '../../lib/doc-settings';
import { exportPrintHtml } from '../../lib/editor-export';
import { sanitizeExamHtml } from '../../lib/html-sanitize';
import { buildReleaseVariants } from '../../lib/exam-release/engine';
import { matrixError, totals } from '../../lib/exam-matrix';
import { levelBreakdown, MATRIX_PRESETS } from '../../lib/matrix-presets';
import { matrixWord } from '../../lib/matrix-word';
import {
  BBT_PRESETS,
  compileMathExpr,
  GRAPH_PRESETS,
  renderFunctionGraphSvg,
  renderSolid3dSvg,
  renderVariationTableSvg,
  SOLID_3D_OPTIONS,
} from '../../lib/math-svg-builders';
import { exportExamToLatex, exportExamToMarkdown } from '../../lib/exam-text-export';
import { slugifyVietnamese } from '../../lib/server/community-exams-store';

function readZipXml(buf: Uint8Array): Map<string, string> {
  const view = Buffer.from(buf);
  const files = new Map<string, string>();
  let offset = 0;
  while (offset + 30 <= view.length) {
    if (view.readUInt32LE(offset) !== 0x04034b50) break;
    const method = view.readUInt16LE(offset + 8);
    const compSize = view.readUInt32LE(offset + 18);
    const nameLen = view.readUInt16LE(offset + 26);
    const extraLen = view.readUInt16LE(offset + 28);
    const name = view.subarray(offset + 30, offset + 30 + nameLen).toString('utf8');
    const dataStart = offset + 30 + nameLen + extraLen;
    const payload = view.subarray(dataStart, dataStart + compSize);
    if (name.endsWith('.xml') || name.endsWith('.rels')) {
      files.set(name, (method === 8 ? inflateRawSync(payload) : payload).toString('utf8'));
    }
    offset = dataStart + compSize;
  }
  return files;
}

function makeFakePngHeader(width: number, height: number): Uint8Array {
  const buf = new Uint8Array(24);
  buf.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  const dv = new DataView(buf.buffer);
  dv.setUint32(16, width, false);
  dv.setUint32(20, height, false);
  return buf;
}

test('preprocessLatexForDocx converts \\ce chemistry and strips aligned & tabs', async () => {
  const chem = preprocessLatexForDocx(String.raw`\ce{H2SO4 + 2NaOH -> Na2SO4 + 2H2O}`);
  expect(chem).not.toContain('\\ce{');
  expect(chem).toContain('\\to');
  expect(chem).toContain('\\mathrm{H}_{2}');

  const aligned = preprocessLatexForDocx(String.raw`\begin{aligned} x &= 1 \\ y &= 2 \end{aligned}`);
  expect(aligned).not.toContain('&');

  const docx = await exportDocxBuffer({
    title: 'Math test',
    html: '<p>$\\ce{N2 + 3H2 <=> 2NH3}$</p><p>$$\\begin{aligned} x &= 1 \\\\ y &= 2 \\end{aligned}$$</p>',
  });
  const xml = readZipXml(docx).get('word/document.xml') ?? '';
  expect(xml).toContain('<m:oMath');
  expect(xml).not.toContain('\\ce{');
  expect(xml).not.toContain('&amp;');
});

test('exportDocxBuffer honors DocSettings, inline doc-boxed, highlight, dotted lines, watermark, page numbers, latex mode & aspect ratio', async () => {
  const png400x100 = makeFakePngHeader(400, 100);
  expect(readRasterDimensions(png400x100, 'png')).toEqual({ width: 400, height: 100 });
  const dataUrl = `data:image/png;base64,${Buffer.from(png400x100).toString('base64')}`;

  const html = [
    '<p><span class="doc-boxed">Mã đề: 101</span> và <mark>tô sáng</mark> cùng <span style="background-color:#fef08a">vàng</span>.</p>',
    '<p><span class="doc-math"><math><semantics><mrow><mn>1</mn></mrow><annotation encoding="application/x-tex">\\frac{1}{2}</annotation></semantics></math></span></p>',
    `<figure class="doc-figure"><img src="${dataUrl}" alt="Wide" /></figure>`,
    '<div class="doc-dotted-lines" data-lines="3"><div class="doc-dotted-line">&nbsp;</div><div class="doc-dotted-line">&nbsp;</div><div class="doc-dotted-line">&nbsp;</div></div>',
  ].join('');

  const bytes = await exportDocxBuffer({
    title: 'Đề kiểm tra',
    html,
    settings: {
      ...DEFAULT_DOC_SETTINGS,
      font: 'serif',
      fontSize: '14',
      orientation: 'landscape',
      margins: { top: 12, right: 12, bottom: 14, left: 12 },
      watermark: 'DỰ THẢO',
      footerPrefix: 'Mã đề 101',
      showPageNumbers: true,
    },
  });

  const files = readZipXml(bytes);
  const docXml = files.get('word/document.xml') ?? '';
  expect(docXml).toContain('Georgia');
  expect(docXml).toContain('w:orient="landscape"');
  expect(docXml).toContain('<w:bdr ');
  expect(docXml).toContain('FEF08A');
  expect(docXml).toContain('w:val="dotted"');
  // 400x100 image -> cx should be ~4x cy (NOT 320x220!)
  const extMatch = /<wp:extent cx="(\d+)" cy="(\d+)"/.exec(docXml);
  expect(extMatch).not.toBeNull();
  if (extMatch) {
    const ratio = Number(extMatch[1]) / Number(extMatch[2]);
    expect(ratio).toBeGreaterThan(3.5);
    expect(ratio).toBeLessThan(4.5);
  }
  // Header watermark & footer page numbers
  const headerXml = [...files.entries()].find(([k]) => k.startsWith('word/header'))?.[1] ?? '';
  const footerXml = [...files.entries()].find(([k]) => k.startsWith('word/footer'))?.[1] ?? '';
  expect(headerXml).toContain('DỰ THẢO');
  expect(footerXml).toContain('Mã đề 101');
  expect(footerXml).toContain('PAGE');
  expect(footerXml).toContain('NUMPAGES');

  // MathType Toggle TeX mode
  const latexBytes = await exportDocxBuffer({
    title: 'LaTeX mode',
    html: '<p>Tính $x^2 + 1$.</p>',
    mathMode: 'latex',
  });
  const latexXml = readZipXml(latexBytes).get('word/document.xml') ?? '';
  expect(latexXml).toContain('$x^2 + 1$');
  expect(latexXml).not.toContain('<m:oMath');
});

test('exportPrintHtml applies DocSettings & preserves data-latex in sanitizeExamHtml', () => {
  const sanitized = sanitizeExamHtml('<p>Tính $x^2$.</p>');
  expect(sanitized).toContain('data-latex="');

  const printed = exportPrintHtml('Đề mẫu', '<p>Nội dung</p>', {
    settings: {
      ...DEFAULT_DOC_SETTINGS,
      orientation: 'landscape',
      margins: { top: 15, right: 12, bottom: 16, left: 22 },
      watermark: 'NHÁP',
    },
  });
  expect(printed).toContain('@page{size:A4 landscape;margin:15mm 12mm 16mm 22mm}');
  expect(printed).toContain('doc-watermark');
  expect(printed).toContain('NHÁP');
});

test('docx-import helpers handle w:val=0 toggles, horizontal choices with tags/entities, and vertical grouping', () => {
  expect(isWordToggleOn('')).toBe(true);
  expect(isWordToggleOn('1')).toBe(true);
  expect(isWordToggleOn('0')).toBe(false);
  expect(isWordToggleOn('false')).toBe(false);
  expect(isWordToggleOn('none', true)).toBe(false);

  const split = splitHorizontalChoicesHtml(
    '<b>A.</b> <i>x</i> &lt; 2   <b>B.</b> x<sup>2</sup>   <b>C.</b> $a &lt; b$   <b>D.</b> 0',
    ['A', 'B', 'C', 'D'],
  );
  expect(split).not.toBeNull();
  expect(split![0]).toContain('<i>x</i> &lt; 2');
  expect(split![0]).not.toContain('&amp;lt;');
  expect(split![1]).toContain('x<sup>2</sup>');

  const grouped = groupVerticalChoiceBlocks([
    '<p><b>Câu 1.</b> Chọn:</p>',
    '<p>A. Một</p>',
    '<p>B. Hai</p>',
    '<p>C. Ba</p>',
    '<p>D. Bốn</p>',
  ]);
  expect(grouped).toHaveLength(2);
  expect(grouped[1]).toContain('class="doc-grid"');
  expect(grouped[1]).toContain('data-columns="4"');
});

test('shuffle engine stops false-locking "tất cả" & lowercase variables, pins only D for generic anchor, and allows up to 30 codes', () => {
  const content = [
    '<p><b>Câu 1.</b> Tìm tất cả các giá trị thực của tham số m.</p>',
    '<div class="doc-grid" data-columns="4"><div class="doc-grid-cell"><p>A. $m &gt; 0$</p></div><div class="doc-grid-cell"><p>B. $m &lt; 0$</p></div><div class="doc-grid-cell"><p>C. $m = 1$</p></div><div class="doc-grid-cell"><p>D. $m = 2$</p></div></div>',
    '<p><b>Câu 2.</b> Cho hai số thực.</p>',
    '<div class="doc-grid" data-columns="2"><div class="doc-grid-cell"><p>A. Hai số a, b cùng dương</p></div><div class="doc-grid-cell"><p>B. Hai số a và b trái dấu</p></div><div class="doc-grid-cell"><p>C. $a = 0$</p></div><div class="doc-grid-cell"><p>D. $b = 0$</p></div></div>',
    '<p><b>Câu 3.</b> Chọn câu đúng.</p>',
    '<div class="doc-grid" data-columns="2"><div class="doc-grid-cell"><p>A. Ý một</p></div><div class="doc-grid-cell"><p>B. Ý hai</p></div><div class="doc-grid-cell"><p>C. Ý ba</p></div><div class="doc-grid-cell"><p>D. Tất cả các đáp án trên đều đúng</p></div></div>',
    '<p><b>Câu 4.</b> Chọn câu đúng.</p>',
    '<div class="doc-grid" data-columns="2"><div class="doc-grid-cell"><p>A. Ý một</p></div><div class="doc-grid-cell"><p>B. Ý hai</p></div><div class="doc-grid-cell"><p>C. Ý ba</p></div><div class="doc-grid-cell"><p>D. Cả A và B đều đúng</p></div></div>',
  ].join('\n');

  const codes24 = Array.from({ length: 24 }, (_, i) => String(101 + i));
  const built = buildReleaseVariants({
    sourceExamId: 'ex-1',
    title: 'Đề test',
    content,
    answerKey: [
      { type: 'mc', label: 'Câu 1', answer: 'A', points: '2,5' },
      { type: 'mc', label: 'Câu 2', answer: 'B', points: '2,5' },
      { type: 'mc', label: 'Câu 3', answer: 'D', points: '2,5' },
      { type: 'mc', label: 'Câu 4', answer: 'D', points: '2,5' },
    ],
    reviewed: true,
    codes: codes24,
    seed: 'seed-123',
    shuffleQuestions: false,
    shuffleOptions: true,
  });

  expect(built.variants).toHaveLength(24);
  expect(built.questions[0].canShuffleOptions).toBe(true); // "tất cả" in stem NOT locked
  expect(built.questions[1].canShuffleOptions).toBe(true); // lowercase "a, b" NOT locked
  expect(built.questions[2].canShuffleOptions).toBe(true); // generic "Tất cả..." keeps D pinned while shuffling A-C
  expect(built.questions[3].canShuffleOptions).toBe(false); // "Cả A và B đều đúng" stays locked

  // Across all 24 variants, Câu 3's option D stays at slot D (index 3) and answer stays D!
  for (const v of built.variants) {
    const q3Map = v.mapping.find((m) => m.sourceNo === 3);
    expect(q3Map?.optionOrder?.[3]).toBe('D');
    expect(v.answerKey[2].answer).toBe('D');
  }

  // Rejects 31 codes
  const codes31 = Array.from({ length: 31 }, (_, i) => String(101 + i));
  expect(() =>
    buildReleaseVariants({
      sourceExamId: 'ex-1',
      title: 'Đề test',
      content,
      answerKey: [],
      reviewed: true,
      codes: codes31,
      seed: 'seed',
      shuffleQuestions: false,
      shuffleOptions: false,
    }),
  ).toThrow(/1–30/);
});

test('all MOET matrix presets validate to 10 points (40/30/30) and export official CV 7991 nested-header Word table', async () => {
  for (const preset of MATRIX_PRESETS) {
    const m = preset.build('Toán', '9');
    expect(matrixError(m), preset.id).toBe('');
    expect(totals(m).points, preset.id).toBeCloseTo(10, 5);
    const pcts = levelBreakdown(m).map((b) => b.pct).sort((a, b) => b - a);
    expect(pcts.reduce((a, b) => a + b, 0), preset.id).toBeCloseTo(100, 1);
    if (preset.id !== 'cv3175-lit') {
      expect(pcts, preset.id).toEqual([40, 30, 30]);
    }
  }

  const cv = MATRIX_PRESETS[0].build('Toán', '9');
  const buf = await Packer.toBuffer(matrixWord(cv));
  const xml = readZipXml(new Uint8Array(buf)).get('word/document.xml') ?? '';
  expect(xml).toContain('Mức độ đánh giá');
  expect(xml).toContain('TNKQ');
  expect(xml).toContain('Nhiều lựa chọn');
  expect(xml).toContain('Đúng – Sai');
  expect(xml).toContain('Trả lời ngắn');
  expect(xml).toContain('Tự luận');
  expect(xml).toContain('Tổng số câu');
  expect(xml).toContain('Tổng số điểm');
  expect(xml).toContain('Tỉ lệ %');
});

test('math SVG builders evaluate safely without eval and produce unique valid SVGs', () => {
  const f = compileMathExpr('2x^2 - 3x + 1');
  expect(f).not.toBeNull();
  expect(f!(2)).toBe(3);

  const g = compileMathExpr('(2x - 1)/(x - 1)');
  expect(g!(1)).toBeNaN();
  expect(g!(2)).toBe(3);

  const s = compileMathExpr('sin(pi/2) + sqrt(9)');
  expect(s!(0)).toBeCloseTo(4, 6);

  // Unsafe payloads are safely rejected
  const unsafe = compileMathExpr('process.exit(1)');
  expect(unsafe === null || Number.isNaN(unsafe(0))).toBe(true);

  const svg1 = renderFunctionGraphSvg(GRAPH_PRESETS[0].spec);
  const svg2 = renderFunctionGraphSvg(GRAPH_PRESETS[2].spec);
  expect(svg1).toContain('<svg ');
  expect(svg2).toContain('stroke-dasharray');
  const id1 = /id="(gclip-[^"]+)"/.exec(svg1)?.[1];
  const id2 = /id="(gclip-[^"]+)"/.exec(svg2)?.[1];
  expect(id1).toBeTruthy();
  expect(id2).toBeTruthy();
  expect(id1).not.toBe(id2);

  const bbtSvg = renderVariationTableSvg(BBT_PRESETS[3].spec);
  expect(bbtSvg).toContain('<svg ');
  expect(bbtSvg).toContain('marker-end="url(#bbtarr-');

  for (const opt of SOLID_3D_OPTIONS) {
    const solidSvg = renderSolid3dSvg({ kind: opt.id });
    expect(solidSvg, opt.id).toContain('<svg ');
  }
});

test('exam text exporters produce compilable LaTeX & clean Markdown and slugifyVietnamese strips accents', () => {
  const html = '<h1>ĐỀ TOÁN</h1><p><b>Câu 1.</b> Tính $x^2$.</p><div class="doc-dotted-lines" data-lines="2"><div class="doc-dotted-line">&nbsp;</div><div class="doc-dotted-line">&nbsp;</div></div>';
  const tex = exportExamToLatex('Đề Toán', html);
  expect(tex).toContain('\\documentclass[12pt,a4paper]{article}');
  expect(tex).toContain('\\usepackage[version=4]{mhchem}');
  expect(tex).toContain('$x^2$');
  expect(tex).toContain('\\dotfill');

  const md = exportExamToMarkdown('Đề Toán', html);
  expect(md).toContain('# ĐỀ TOÁN');
  expect(md).toContain('**Câu 1.**');
  expect(md).toContain('$x^2$');

  expect(slugifyVietnamese('Đề thi Toán lớp 12 giữa kỳ')).toMatch(/^de-thi-toan-lop-12-giua-ky-[a-z0-9]+$/);
});

test('standalone pages /chuyen-doi, /ma-tran, /library, SEO routes, sitemap and PDF footer export work end-to-end', async ({ page, request }) => {
  // 1. /chuyen-doi
  await page.goto('/chuyen-doi');
  await expect(page.getByRole('heading', { name: /Chuyển đổi PDF/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Chọn tệp từ máy/ })).toBeVisible();

  // 2. /ma-tran with CV 7991 preset & AI generator panel
  await page.goto('/ma-tran');
  await expect(page.getByRole('heading', { name: 'Ma trận và bản đặc tả' })).toBeVisible();
  await page.getByRole('button', { name: /CV 7991 · 45 phút/ }).click();
  await expect(page.getByText(/10 điểm/).first()).toBeVisible();
  await expect(page.getByText(/40%/)).toBeVisible();
  await page.getByRole('button', { name: /AI tự sinh ma trận/ }).click();
  await expect(page.getByRole('button', { name: 'Tạo ma trận bằng AI' })).toBeVisible();

  // 3. /library
  await page.goto('/library');
  await expect(page.getByText(/Kho tài liệu/i).first()).toBeVisible();

  // 4. SEO routes /exams/mon/toan and /exams/mon/toan/lop-12 + 404 on invalid grade
  await page.goto('/exams/mon/toan');
  await expect(page.getByRole('heading', { name: 'Đề thi môn Toán' })).toBeVisible();
  await page.goto('/exams/mon/toan/lop-12');
  await expect(page.getByRole('heading', { name: 'Đề thi Toán lớp 12' })).toBeVisible();
  const badRes = await request.get('/exams/mon/toan/lop-99');
  expect(badRes.status()).toBe(404);

  // 5. ExamDetail bookmark & download dropdown
  await page.goto('/exams/de-thi-thu-tn-thpt-2025-mon-toan-12-4-phan-chuan-gdpt-2018-a1111111-1111-4111-8111-111111111101');
  const bm = page.getByRole('button', { name: 'Lưu đề' });
  await expect(bm).toBeVisible();
  await bm.click();
  await expect(page.getByRole('button', { name: 'Đã lưu' })).toBeVisible();
  await page.getByRole('button', { name: 'Tải xuống' }).click();
  await expect(page.getByRole('button', { name: /Word \(\.docx · Equation\)/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Word cho MathType/ })).toBeVisible();

  // 6. Sitemap contains new routes
  const sitemapXml = await (await request.get('/sitemap.xml')).text();
  expect(sitemapXml).toContain('/chuyen-doi');
  expect(sitemapXml).toContain('/ma-tran');
  expect(sitemapXml).toContain('/exams/mon/toan</loc>');
  expect(sitemapXml).toContain('/exams/mon/toan/lop-12</loc>');

  // 7. PDF export with showPageNumbers & footerPrefix returns a valid PDF
  const pdfRes = await request.post('/api/editor/export-pdf', {
    data: {
      title: 'Đề mẫu test PDF',
      html: '<!doctype html><html><body><h1>ĐỀ TEST</h1><p>Câu 1. Nội dung mẫu.</p></body></html>',
      showPageNumbers: true,
      footerPrefix: 'Mã đề 101',
    },
  });
  expect(pdfRes.status()).toBe(200);
  expect(pdfRes.headers()['content-type']).toContain('application/pdf');
  const pdfBuf = await pdfRes.body();
  expect(pdfBuf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
});

test('/doc/[id] editor exposes Find/Replace (Ctrl+H), DocSettings margins/ruler/watermark, Math SVG builder, and Version History', async ({ page }) => {
  const mockUser = {
    id: 'u-1',
    name: 'Cô Lan',
    email: 'lan@school.edu.vn',
    role: 'teacher',
    status: 'active',
    plan: 'free',
    credits: 500,
    monthlyCreditsRemaining: 500,
    creditsUsedTotal: 10,
    avatarColor: '#2383e2',
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const sampleDoc = {
    id: 'doc-audit-1',
    title: 'Đề Toán 12',
    subject: 'toan',
    grade: 12,
    content: '<p><b>Câu 1.</b> Giải phương trình cũ $x^2 - 1 = 0$ trong đề cũ.</p>',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-02T00:00:00.000Z',
  };
  await page.route('**/api/auth/me', (r) => r.fulfill({ json: { user: mockUser } }));
  await page.route('**/api/documents', (r) => r.fulfill({ json: { documents: [sampleDoc], revision: 1 } }));
  await page.route('**/api/documents/doc-audit-1', (r) => r.fulfill({ json: { document: sampleDoc, docRevision: 2 } }));
  await page.route('**/api/documents/doc-audit-1/versions', (r) => r.fulfill({ json: { versions: [] } }));
  await page.route('**/api/doc-settings**', (r) => r.fulfill({ json: { settings: null, source: 'empty' } }));
  await page.route('**/api/exam-releases**', (r) => r.fulfill({ json: { releases: [] } }));
  await page.route('**/api/classes**', (r) => r.fulfill({ json: { classes: [] } }));
  await page.route('**/api/conversations**', (r) => r.fulfill({ json: { conversation: { id: 'c1', messages: [], revision: 1 }, conversations: [] } }));
  await page.route('**/api/libraries', (r) => r.fulfill({ json: { files: [] } }));
  await page.route('**/api/question-bank/auto-sync', (r) => r.fulfill({ json: { ok: true } }));

  await page.goto('/doc/doc-audit-1');
  await expect(page.locator('#doc-surface')).toContainText('phương trình cũ');

  // 1. Ctrl+H Find & Replace (preserves rendered .doc-math)
  await page.keyboard.press('Control+h');
  const searchBox = page.getByRole('search', { name: 'Tìm và thay thế' });
  await expect(searchBox).toBeVisible();
  await searchBox.getByPlaceholder('Tìm trong đề…').fill('cũ');
  await searchBox.getByPlaceholder('Thay thế bằng…').fill('mới');
  await searchBox.getByRole('button', { name: 'Tất cả' }).click();
  await expect(page.locator('#doc-surface')).toContainText('phương trình mới');
  await expect(page.locator('#doc-surface .doc-math')).toHaveCount(1);
  await page.keyboard.press('Escape');

  // 2. FigureDialog direct Math SVG builder (Graph / BBT / 3D)
  await page.getByRole('button', { name: 'Chèn hình & Đồ thị' }).click();
  await page.getByRole('button', { name: /Đồ thị · BBT · 3D/ }).click();
  await expect(page.locator('svg[aria-label="Đồ thị hàm số"]')).toBeVisible();
  await page.getByRole('button', { name: 'Bảng biến thiên (BBT)' }).click();
  await expect(page.locator('svg[aria-label="Bảng biến thiên"]')).toBeVisible();
  await page.getByRole('button', { name: 'Hình học không gian 3D' }).click();
  await expect(page.locator('svg[aria-label="Hình học không gian 3D"]')).toBeVisible();
  await page.getByRole('button', { name: 'Chèn vào đề' }).click();
  await expect(page.locator('#doc-surface svg[aria-label="Hình học không gian 3D"]')).toHaveCount(1);

  // 3. ExportDialog extra formats (MathType Toggle TeX, .tex, .md) & ReleaseDialog 30-code selector
  await page.getByRole('button', { name: 'Tải đề' }).click();
  await page.getByRole('button', { name: 'Chọn định dạng xuất khác' }).click();
  await expect(page.getByRole('button', { name: /Word cho MathType/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /LaTeX \(\.tex\)/ })).toBeVisible();
  await page.getByRole('button', { name: 'Tạo bộ mã đề', exact: true }).click();
  await expect(page.locator('#release-code-count option[value="30"]')).toHaveText('30 mã');
  await page.keyboard.press('Escape');
});
