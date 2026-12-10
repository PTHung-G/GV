import { createServer } from 'node:http';
import { expect, test } from '@playwright/test';
import { materializeGeneration, reconcileStructure } from '../../lib/structured-exam';
import { createCanvasDraft, editExamCanvas } from '../../lib/server/canvas-edit';

test('canvas agent observes rejected batches, refuses premature completion and distinguishes verified no-ops', async () => {
  const read = { action: 'read_canvas', args: { id: 'b1' } };
  const final = { action: 'final', result: { reply: 'Đã kiểm tra.', outcome: 'edited' } };
  const unchanged = { ...final, result: { ...final.result, outcome: 'unchanged' } };
  const edit = { op: 'replace_text', start: 'b1', find: 'năm', replacement: 'tháng' };
  const rejected = { action: 'edit_canvas', args: { edits: [edit] } };
  const accepted = { action: 'edit_canvas', args: { edits: [{ ...edit, occurrence: 2 }] } };
  const responses = [
    read, rejected, unchanged, accepted, final,
    read, rejected, ...Array(6).fill(unchanged),
    unchanged, read, unchanged,
    ...Array(7).fill(read), accepted, final,
  ];
  const observations: string[] = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    observations.push(JSON.parse(body).messages.at(-1).content);
    const response = responses.shift();
    res.writeHead(response ? 200 : 500, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(response) } }] }));
  });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing fixture address');
  const env = { DATABASE_URL: '', AI_FORCE_OFFLINE: '0', AI_API_KEY: 'fixture', AI_BASE_URL: `http://127.0.0.1:${address.port}/v1`, AI_MODEL: 'test-canvas-model' };
  const previous = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]));
  Object.assign(process.env, env);
  try {
    const input = { html: '<p>năm trước, năm sau</p>', goal: 'Sửa chữ thứ hai', ownerId: 'system', reasoning: 'fast' as const, signal: AbortSignal.timeout(15000), onProgress: () => {} };
    const recovered = await editExamCanvas(input);
    expect(recovered.draft?.html).toBe('<p>năm trước, tháng sau</p>');
    expect(observations[2]).toContain('2 vị trí');
    expect(observations[3]).toContain('Cần khắc phục');
    await expect(editExamCanvas(input)).rejects.toMatchObject({ code: 'canvas_edit_incomplete', message: expect.stringContaining('Đề chưa thay đổi') });
    expect((await editExamCanvas({ ...input, goal: 'Giữ chữ năm nếu đã đúng' })).draft).toBeUndefined();
    const assessed = await editExamCanvas(input);
    expect(assessed.reply).toBe(final.result.reply);
    expect(assessed.draft?.html).toBe(recovered.draft?.html);
    expect(observations.at(-1)).toContain('Đã hết lượt dùng công cụ');
    expect(responses).toHaveLength(0);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
    server.closeAllConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
  }
});

test('visible text spans inline marks and collapsed spaces while unchanged letters retain formatting', async () => {
  const draft = createCanvasDraft('<p><b>Điều</b>&nbsp; <i>12</i>: giá <span>ban</span> đầu.</p>');
  draft.apply([
    { op: 'replace_text', start: 'b1', find: 'Điều 12', replacement: 'Điều 13' },
    { op: 'replace_text', start: 'b1', find: 'giá ban đầu', replacement: 'mức <mới>' },
  ]);
  const { html } = await draft.finish('system', new AbortController().signal);
  expect(html).toContain('<i>13</i>');
  expect(html).toContain('<b>Điều</b>');
  expect(html).toContain('mức &lt;mới&gt;');
  expect(html).not.toContain('ban');
});

test('ambiguous text reports candidates and a rejected batch can be retried with an occurrence', async () => {
  const draft = createCanvasDraft('<table><tr><td>mục A</td><td><b>mục</b> B</td></tr></table>');
  const insert = { op: 'insert', at: 'start', html: '<h2>Bảng</h2>' };
  const replace = { op: 'replace_text', start: 'b1', find: 'mục', replacement: 'nhóm' };
  expect(() => draft.apply([insert, replace])).toThrow(/2\/2.*2 vị trí.*#1.*mục A.*#2.*mục B/);
  expect(draft.changed()).toBe(false);
  expect(() => draft.apply([{ ...replace, find: 'A mục' }])).toThrow(/0 vị trí/);
  expect(() => draft.apply([{ ...replace, occurrence: 3 }])).toThrow(/1 đến 2/);
  draft.apply([insert, { ...replace, occurrence: 2 }]);
  expect(draft.read().blocks.map(b => b.id)).toEqual(['b2', 'b1']);
  expect((await draft.finish('system', new AbortController().signal)).html).toContain('<td>mục A</td><td><b>nhóm</b> B</td>');
});

test('formatting preserves figure, math, tables and inline markup without replacing the content', async () => {
  const draft = createCanvasDraft('<p><i>Phụ lục</i></p><figure><img src="/sample.png"><figcaption>Hình A</figcaption></figure><p>Đo<br>góc <math><mi>x</mi></math></p>');
  expect(() => draft.apply([{ op: 'replace_text', start: 'b3', find: 'Đo góc', replacement: 'a' }])).toThrow(/0 vị trí/);
  expect(() => draft.apply([{ op: 'replace_text', start: 'b3', find: 'x', replacement: 'a' }])).toThrow(/0 vị trí/);
  draft.apply([{ op: 'format_block', start: 'b1', tag: 'h2' }, { op: 'format_block', start: 'b1', end: 'b2', align: 'center' }]);
  const { html } = await draft.finish('system', new AbortController().signal);
  expect(html).toContain('<h2 style="text-align:center"><i>Phụ lục</i></h2>');
  expect(html).toContain('<figure style="text-align:center"><img src="/sample.png"><figcaption>Hình A</figcaption></figure>');
  expect(html).toContain('<math><mi>x</mi></math>');
  expect(draft.read(1, 2, undefined, true).nextStart).toBe(3);
});

test('canvas edits can change a table, move a question, insert a heading and remove a passage', async () => {
  const source = materializeGeneration({
    blocks: [
      { key: 'head', html: '<h1>Đề cũ</h1>' },
      { key: 'reading', html: '<p>Ngữ liệu cần bỏ.</p>' },
      { key: 'table', html: '<table><tbody><tr><td>10 học sinh</td><td>11 học sinh</td></tr></tbody></table>' },
      { key: 'one', html: '<p><b>Câu 1.</b> Tính tổng.</p>' },
      { key: 'two', html: '<p><b>Câu 2.</b> Nêu nhận xét.</p>' },
    ],
    questions: [
      { key: 'q1', label: 'Câu 1', bodyKeys: ['one'], contextKeys: ['table'] },
      { key: 'q2', label: 'Câu 2', bodyKeys: ['two'], contextKeys: [] },
    ],
  });
  const draft = createCanvasDraft(source.html, source.structure);
  const [heading, reading, table, , question] = draft.read().blocks;
  expect(draft.readBlock(table.id, 0).html).toContain('10 học sinh');
  expect(draft.read(1, 4, 'ngữ liệu').blocks.map(({ id }) => id)).toEqual([reading.id]);
  draft.apply([
    { op: 'replace_text', start: table.id, find: '10 học sinh', replacement: '12 học sinh' },
    { op: 'move', start: question.id, at: 'after', target: heading.id },
    { op: 'delete', start: reading.id },
    { op: 'insert', at: 'start', markdown: '### Phụ lục số liệu' },
  ]);
  const next = await draft.finish('system', new AbortController().signal);
  expect(next.html).toContain('Phụ lục số liệu');
  expect(next.html).toContain('<td>12 học sinh</td><td>11 học sinh</td>');
  expect(next.html.indexOf('Câu 2.')).toBeLessThan(next.html.indexOf('Câu 1.'));
  expect(next.html).not.toContain('Ngữ liệu cần bỏ');
  expect(next.structure?.questions.map(q => q.id)).toEqual([source.structure.questions[1].id, source.structure.questions[0].id]);
  expect(reconcileStructure(next.html, next.structure)).toEqual(next.structure);
});

test('canvas batches are atomic and an empty replacement remains a valid draft', async () => {
  const draft = createCanvasDraft('<h1>Đề cũ</h1><p>Ngữ liệu ban đầu.</p>');
  expect(() => draft.apply([{ op: 'delete', start: 'b1' }, { op: 'move', start: 'missing', at: 'end' }])).toThrow('Không tìm thấy');
  expect(draft.changed()).toBe(false);
  draft.apply([{ op: 'replace_all', html: '<h2>Đề mới</h2><script>bad()</script><p onclick="bad()">Nội dung mới.</p>' }]);
  const replaced = await draft.finish('system', new AbortController().signal);
  expect(replaced.html).toContain('<h2>Đề mới</h2>');
  expect(replaced.html).not.toMatch(/script|onclick|Ngữ liệu ban đầu/);
  draft.apply([{ op: 'clear' }]);
  expect(await draft.finish('system', new AbortController().signal)).toEqual({ html: '', structure: undefined, warnings: [] });
});

test('a figure insertion validates before committing and preserves the question on rejection', async () => {
  const html = '<p>Câu 1. Tính độ dài.</p>';
  const draft = createCanvasDraft(html);
  const insert = {op:'insert', at:'after', target:'b1'};
  expect(() => draft.apply([{...insert,figure:{kind:'script',code:"pt('A',0,0); label('α','above')"}}])).toThrow(/thiếu vị trí/);
  expect(draft.changed()).toBe(false);
  const spec = {kind:'script',code:"pt('A',0,0,'left');pt('B',2,0,'right');seg('A','B');segmentLabel('A','B','√2 km','above')"};
  for (const input of [{figure:spec},{markdown:':::figure'+JSON.stringify(spec)+'\n:::'}]) {
    const d=createCanvasDraft(html);
    d.apply([{...insert,...input}]);
    const final=await d.finish('test',new AbortController().signal);
    expect(final.warnings).toEqual([]);
    expect(final.html).toContain('>√2 km</text>');
    expect(final.html).not.toContain(':::figure');
  }
});
