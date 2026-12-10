import { expect, test } from '@playwright/test';
import { signInWithDocuments } from './document-fixture';
import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
test('teacher saves a matrix, exports both tables, edits a version and reuses it in a new exam', async ({
  page,
}) => {
  await signInWithDocuments(page);
  const docId = 'demo-de-giua-ky-toan-9';
  await page.goto('/doc/' + docId);
  const open = () =>
    page.getByRole('button', { name: /^Ma trận và bản đặc tả/ }).click();
  await open();
  const dialog = page.getByRole('dialog', { name: 'Ma trận và bản đặc tả' });
  await dialog.getByLabel('Tên ma trận').fill('Kiểm tra cuối kỳ');
  await dialog.getByLabel('Chủ đề', { exact: true }).fill('Căn bậc hai');
  await dialog.getByLabel('Yêu cầu cần đạt').fill('Tính căn bậc hai số học');
  await dialog.getByRole('button', { name: 'Lưu mẫu' }).click();
  await expect(dialog.getByRole('status')).toContainText('Đã lưu');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    dialog.getByRole('button', { name: 'Xuất Word' }).click(),
  ]);
  expect(download.suggestedFilename()).toBe('Kiểm tra cuối kỳ.docx');
  const zip = await readFile((await download.path())!);
  let xml = '';
  for (
    let i = 0;
    i + 30 <= zip.length && zip.readUInt32LE(i) === 0x04034b50;

  ) {
    const size = zip.readUInt32LE(i + 18),
      nameLength = zip.readUInt16LE(i + 26);
    const start = i + 30 + nameLength + zip.readUInt16LE(i + 28);
    if (
      zip.toString('utf8', i + 30, i + 30 + nameLength) === 'word/document.xml'
    ) {
      const payload = zip.subarray(start, start + size);
      xml = (
        zip.readUInt16LE(i + 8) === 8 ? inflateRawSync(payload) : payload
      ).toString();
      break;
    }
    i = start + size;
  }
  expect(xml).toContain('Bản đặc tả đề kiểm tra');
  expect(xml).toContain('landscape');
  expect(xml.match(/<w:tbl>/g)).toHaveLength(2);
  await dialog.getByRole('button', { name: 'Áp dụng cho đề này' }).click();
  await expect(
    dialog.getByText('Phần 2 · Câu 3', { exact: true }),
  ).toBeVisible();
  await expect
    .poll(
      async () =>
        (await (await page.request.get('/api/documents/' + docId)).json())
          .document.matrixBinding?.template.revision,
    )
    .toBe(1);
  await page.reload();
  await open();
  await dialog
    .getByRole('button', { name: 'Soạn ma trận', exact: true })
    .click();
  await dialog.getByLabel('Điểm/câu').fill('2');
  await dialog.getByRole('button', { name: 'Lưu mẫu' }).click();
  await expect(dialog.getByRole('status')).toContainText('Đã lưu');
  const [template] = await (
    await page.request.get('/api/exam-matrices')
  ).json();
  expect(template.revision).toBe(2);
  const me = await (await page.request.get('/api/auth/me')).json();
  const stale = await page.request.put('/api/exam-matrices', {
    data: { ...template, ownerId: me.user.id, revision: 1 },
  });
  expect(stale.status()).toBe(409);
  const old = await (await page.request.get('/api/documents/' + docId)).json();
  expect(old.document.matrixBinding.template.matrix.rows[0].points).toBe(1);
  const planning = page.waitForRequest(
    (r) => r.url().includes('/api/chat-exam/plan') && r.method() === 'POST',
  );
  await page.route('**/api/chat-exam/plan', (r) =>
    r.fulfill({
      json: {
        decision: 'proceed',
        tool: 'generate_exam',
        action: 'replace',
        steps: ['Soạn câu'],
      },
    }),
  );
  await page.route('**/api/chat-exam', (r) =>
    r.fulfill({
      contentType: 'text/event-stream',
      body:
        'event: result\ndata: ' +
        JSON.stringify({
          success: true,
          action: 'replace',
          reply: 'Đã soạn.',
          exam: {
            content:
              '<h2>PHẦN I. Trắc nghiệm</h2><p>Câu 1 (3 điểm). Thủ đô Nhật Bản ở đâu?</p>',
          },
        }) +
        '\n\n',
    }),
  );
  await page.route('**/api/chat-exam/verify', (r) =>
    r.fulfill({ json: { issues: [] } }),
  );
  await page.route('**/api/exam-matrices/review', (r) => {
    const items = r.request().postDataJSON();
    expect(items.map((x: { key: string }) => x.key)).toEqual(['1:1']);
    return r.fulfill({
      json: [
        {
          key: '1:1',
          status: 'mismatch',
          reason: 'Câu hỏi địa lí thay cho căn bậc hai.',
        },
      ],
    });
  });
  await dialog.getByRole('button', { name: 'Soạn đề mới từ ma trận' }).click();
  const req = await planning;
  expect(req.postDataJSON().contextNotes.join(' ')).toContain('2 điểm/câu');
  await expect(page).not.toHaveURL(new RegExp(docId));
  await expect(page.locator('#doc-surface')).toContainText('Thủ đô Nhật Bản');
  await open();
  await expect(
    dialog.getByText(/AI nhận thấy lệch đặc tả: Câu hỏi địa lí/),
  ).toBeVisible();
  await expect(
    dialog.getByText(/Đề 3 điểm · ma trận 2 điểm · lệch \+1 điểm/).first(),
  ).toBeVisible();
});

test('matrix library is private and rejects invalid or conflicting writes', async ({
  page,
  playwright,
  baseURL,
}) => {
  await signInWithDocuments(page);
  const user = (await (await page.request.get('/api/auth/me')).json()).user;
  const template = {
    id: crypto.randomUUID(),
    ownerId: user.id,
    revision: 0,
    matrix: {
      title: 'Ma trận riêng',
      subject: 'Toán',
      grade: '9',
      rows: [
        {
          section: 1,
          first: 1,
          last: 2,
          points: 2.5,
          form: 'Tự luận',
          topic: 'Góc',
          outcome: 'Tính góc',
          level: 'Vận dụng',
        },
      ],
    },
  };
  expect(
    (await page.request.put('/api/exam-matrices', { data: template })).ok(),
  ).toBe(true);
  const other = await playwright.request.newContext({ baseURL });
  try {
    expect((await other.get('/api/exam-matrices')).status()).toBe(401);
    const login = await other.post('/api/auth/register', {
      data: {
        name: 'Second teacher',
        email: crypto.randomUUID() + '@example.test',
        password: 'TestFixture123!',
      },
    });
    expect(login.ok()).toBe(true);
    const ownerId = (await login.json()).user.id;
    expect(await (await other.get('/api/exam-matrices')).json()).toEqual([]);
    expect(
      (
        await other.put('/api/exam-matrices', {
          data: { ...template, ownerId, revision: 1 },
        })
      ).status(),
    ).toBe(409);
    expect(
      (
        await other.put('/api/exam-matrices', {
          data: {
            ...template,
            ownerId,
            matrix: { ...template.matrix, rows: [] },
          },
        })
      ).status(),
    ).toBe(400);
    expect(
      (await other.post('/api/exam-matrices/review', { data: [] })).status(),
    ).toBe(400);
  } finally {
    await other.dispose();
  }
});
