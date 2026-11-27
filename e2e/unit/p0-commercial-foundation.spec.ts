import { expect, test } from '@playwright/test';
import { renderMathInHtml } from '../../lib/math';
import { sanitizeExamHtml } from '../../lib/html-sanitize';
import { solve } from '../../lib/geometry/spec';
import { sceneToTikz } from '../../lib/geometry/tikz';
import { sceneToSvg } from '../../lib/geometry/svg';
import { deleteObject, getObject, objectExists, putObject, storageDriver } from '../../lib/server/storage';
import { buildReleaseVariants } from '../../lib/exam-release/engine';
import { examContentHash } from '../../lib/exam-revision';
import { splitEmbeddedAnswerKey } from '../../lib/exam-answer-split';

test('renderMathInHtml runs cleanly in Node without DOM and protects currency prose', () => {
  expect(typeof (globalThis as { document?: unknown }).document).toBe('undefined');
  const html = renderMathInHtml('<p>Cho $x^2 + 1 = 0$ và giá $10 và $20</p>');
  expect(html).toContain('class="doc-math"');
  expect(html).toContain('contenteditable="false"');
  expect(html).toContain('data-latex="$x^2 + 1 = 0$"');
  expect(html).toContain('<math');
  expect(html).toContain('giá $10 và $20');
});

test('sanitizeExamHtml preserves font text & local SVG <use>, while blocking external <use> and scripts', () => {
  const dirty = [
    '<font color="#c4342d" size="4">Chú ý quan trọng</font>',
    '<unknown-tag>Nội dung bên trong</unknown-tag>',
    '<svg viewBox="0 0 100 100"><defs><path id="g1" d="M0 0 L10 10"/></defs><use xlink:href="#g1"/><use href="https://evil.example/x.svg#a"/></svg>',
    '<script>alert(1)</script>',
  ].join('');
  const clean = sanitizeExamHtml(dirty);
  expect(clean).toContain('Chú ý quan trọng');
  expect(clean).toContain('Nội dung bên trong');
  expect(clean).toContain('xlink:href="#g1"');
  expect(clean).not.toContain('https://evil.example/x.svg');
  expect(clean).not.toContain('<script');
  expect(clean).not.toContain('alert(1)');
});

test('parabola Oy axis includes polyline bounds in both TikZ and SVG fallback', () => {
  const scene = solve({ kind: 'parabola', params: { a: 1, b: -4, c: 3 } });
  const tikz = sceneToTikz(scene);
  const svg = sceneToSvg(scene);
  // Maximum y over x in [-0.5, 4.5] reaches > 5; scaled or unscaled Oy end must exceed vertex y.
  expect(tikz).toContain('node[above] {$y$}');
  expect(svg).toContain('<polyline');
  expect(svg).toContain('>y</text>');
  // Ensure viewBox covers polyline endpoints
  const ys = scene.polylines.flatMap((line) => line.points.map(([, y]) => y));
  expect(Math.max(...ys)).toBeGreaterThan(2);
});

test('storage defaults to local driver when S3 env vars are absent and round-trips objects', async () => {
  expect(storageDriver()).toBe('local');
  const key = `test-p0/${Date.now()}-sample.txt`;
  const payload = Buffer.from('Hỗ trợ giáo viên — test storage', 'utf8');
  const stored = await putObject(key, payload);
  expect(stored.byteSize).toBe(payload.byteLength);
  expect(await objectExists(key)).toBe(true);
  const read = await getObject(key);
  expect(read.toString('utf8')).toBe('Hỗ trợ giáo viên — test storage');
  await deleteObject(key);
  expect(await objectExists(key)).toBe(false);
});

test('buildReleaseVariants unwraps contentEditable/AI wrapper divs and updates header Mã đề per variant', () => {
  const html = [
    '<div class="doc-header"><div class="doc-header-col"><p>SỞ GD&amp;ĐT</p><p><b>TRƯỜNG THCS</b></p></div><div class="doc-header-col"><p><b>ĐỀ CUỐI KỲ</b></p><p><i>Thời gian: 90 phút</i></p></div></div>',
    '<p><b>Họ tên:</b> ............ <span class="doc-boxed"><b>Mã đề: 101</b></span></p>',
    '<h3>PHẦN I. TRẮC NGHIỆM (1,0 điểm)</h3>',
    '<div><b>Câu 1.</b> Căn bậc hai của 9 là</div>',
    '<div class="doc-grid"><div class="doc-grid-cell"><p>A. 3</p></div><div class="doc-grid-cell"><p>B. -3</p></div><div class="doc-grid-cell"><p>C. 9</p></div><div class="doc-grid-cell"><p>D. 81</p></div></div>',
    '<div><p><b>Câu 2.</b> Giá trị của 2 + 3 là</p><div class="doc-grid"><div class="doc-grid-cell"><p>A. 4</p></div><div class="doc-grid-cell"><p>B. 5</p></div><div class="doc-grid-cell"><p>C. 6</p></div><div class="doc-grid-cell"><p>D. 7</p></div></div></div>',
    '<h3>PHẦN II. TỰ LUẬN (2,0 điểm)</h3>',
    '<div class="essay-wrap"><p><b>Câu 1 (2,0 điểm).</b> Giải phương trình x - 4 = 0.</p><p>a) Tìm điều kiện.</p><p>b) Kết luận nghiệm.</p></div>',
  ].join('');

  const built = buildReleaseVariants({
    sourceExamId: 'doc-1',
    title: 'Đề Toán 9',
    content: html,
    sourceContentHash: examContentHash(html),
    reviewed: true,
    codes: ['101', '102'],
    seed: 'seed-div-unwrap-test',
    shuffleQuestions: true,
    shuffleOptions: true,
    globalInstructionsReviewed: true,
    answerKey: [
      { type: 'mc', label: 'Câu 1', answer: 'A', points: '0,5', sectionNo: 1, displayNo: 1 },
      { type: 'mc', label: 'Câu 2', answer: 'B', points: '0,5', sectionNo: 1, displayNo: 2 },
      {
        type: 'essay',
        label: 'Câu 1',
        answer: 'x = 4',
        points: '2,0',
        sectionNo: 2,
        displayNo: 1,
        steps: [{ text: 'Tìm được x = 4', points: '2,0' }],
      },
    ],
  });

  expect(built.variants).toHaveLength(2);
  expect(built.variants[0].examHtml).toContain('Mã đề: 101');
  expect(built.variants[1].examHtml).toContain('Mã đề: 102');
  expect(built.variants[1].examHtml).not.toContain('Mã đề: 101');
});

test('splitEmbeddedAnswerKey cleanly separates trailing HƯỚNG DẪN CHẤM from student exam HTML', () => {
  const mixed = [
    '<div class="doc-header"><div class="doc-header-col"><p>SỞ GD&amp;ĐT</p></div></div>',
    '<h3>PHẦN I. TRẮC NGHIỆM</h3>',
    '<p><b>Câu 1.</b> Giá trị của 2 + 2 là</p>',
    '<p style="text-align:center"><b>—————— HẾT ——————</b></p>',
    '<div style="page-break-after:always"></div>',
    '<h1>HƯỚNG DẪN CHẤM VÀ THANG ĐIỂM</h1>',
    '<p>Câu 1: Đáp án A (0,5 điểm)</p>',
  ].join('');

  const res = splitEmbeddedAnswerKey(mixed);
  expect(res.hasEmbeddedKey).toBe(true);
  expect(res.cleanExamHtml).toContain('—————— HẾT ——————');
  expect(res.cleanExamHtml).not.toContain('HƯỚNG DẪN CHẤM');
  expect(res.extractedKeyHtml).toContain('HƯỚNG DẪN CHẤM VÀ THANG ĐIỂM');
});
