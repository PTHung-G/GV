import { test, expect } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile, rmdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { signInWithDocuments } from './document-fixture';

test.beforeEach(async ({ page }) => { await signInWithDocuments(page); });

test('direct editor export captures live content and produces a separate printable exam and blank sheet', async ({ page }) => {
  await page.goto('/doc/demo-de-giua-ky-toan-9');
  const editor = page.locator('[contenteditable="true"]').first();
  await expect(editor).toBeVisible();
  await editor.press('Control+End');
  await editor.press('Enter');
  await editor.pressSequentially('Ban in noi dung vua sua');
  await page.getByRole('button', { name: 'Xem trước & tải PDF', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const frame = page.frameLocator('iframe[title="Xem trước bản in"]');
  await expect(frame.locator('body')).toContainText('Ban in noi dung vua sua');
  await expect(frame.locator('body')).not.toContainText('HƯỚNG DẪN CHẤM');
  await expect(dialog.getByRole('button', { name: 'Tải PDF', exact: true })).toBeEnabled();
  await dialog.getByRole('button', { name: /Phiếu tô OMR/ }).click();
  await expect(frame.locator('.bubble').first()).toBeVisible();
  await dialog.getByLabel('Số câu A–D').fill('20');
  await dialog.getByRole('button', { name: 'Cập nhật phiếu' }).click();
  await expect(frame.locator('.bubble')).toHaveCount(140); // 80 answer bubbles + 60 candidate-number bubbles
  await expect(frame.locator('body')).not.toContainText('Căn bậc hai');
  await expect(dialog.getByRole('button', { name: 'Tải PDF', exact: true })).toBeEnabled();
  await expect(page).toHaveURL(/\/doc\//);
});

test('legacy key is previewed separately from the student exam', async ({ page }) => {
  await page.goto('/doc/mau-de-toan-9-20-cau');
  await page.getByRole('button', { name: 'Xem trước & tải PDF', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: /Đáp án & Barem/ }).click();
  const frame = page.frameLocator('iframe[title="Xem trước bản in"]');
  await expect(frame.locator('body')).toContainText('HƯỚNG DẪN CHẤM');
});

test('blank sheet endpoint is private and validates question counts', async ({ page, playwright }) => {
  const anonymous = await playwright.request.newContext({ baseURL: 'http://127.0.0.1:3100' });
  expect((await anonymous.post('/api/editor/export-sheet', { data: { title: 'Phiếu', numbers: [1] } })).status()).toBe(401);
  await anonymous.dispose();
  const invalid = await page.request.post('/api/editor/export-sheet', { data: { title: 'Phiếu', numbers: [1, 1] } });
  expect(invalid.status()).toBe(400);
});

test('PDF includes local illustrations and makes no requests to an external image server', async ({ page }) => {
  const png = await readFile('public/brand/icon-32.png');
  const figures = path.join('.data', 'curated-bank', 'figures');
  await mkdir(figures, { recursive: true });
  const fixtureFolder = await mkdtemp(path.join(figures, 'pdf-e2e-'));
  const fixtureFile = path.join(fixtureFolder, 'figure.png');
  const figureUrl = `/api/curated-bank/assets/${path.basename(fixtureFolder)}/figure.png`;
  let externalRequests = 0;
  const imageServer = createServer((_req, res) => {
    externalRequests += 1;
    res.writeHead(200, { 'content-type': 'image/png' }).end(png);
  });
  await new Promise<void>((resolve) => imageServer.listen(0, '127.0.0.1', resolve));
  try {
    await writeFile(fixtureFile, await readFile('public/brand/icon-180.png'));
    const address = imageServer.address();
    if (!address || typeof address === 'string') throw new Error('Missing test HTTP address');

    const response = await page.request.post('/api/editor/export-pdf', {
      headers: { origin: 'https://teacher.example.test' },
      data: {
        title: 'Đề Toán có hình',
        html: `<h1>Đề Toán có hình</h1>
          <img src="https://teacher.example.test${figureUrl}" width="150" loading="lazy" />
          <img src="data:image/png;base64,${png.toString('base64')}" width="32" />
          <img src="/brand/icon-180.png" />
          <img src="http://127.0.0.1:${address.port}/illustration.png" />`,
      },
    });
    expect(response.ok()).toBe(true);
    expect(response.headers()['content-type']).toBe('application/pdf');
    const { getDocument, OPS } = await import('pdfjs-dist/legacy/build/pdf.mjs');
    const pdf = getDocument({ data: new Uint8Array(await response.body()), verbosity: 0 });
    try {
      const firstPage = await (await pdf.promise).getPage(1);
      const operators = await firstPage.getOperatorList();
      const images = operators.fnArray.filter((op) => op === OPS.paintImageXObject || op === OPS.paintInlineImageXObject);
      expect(images).toHaveLength(2);
    } finally {
      await pdf.destroy();
    }
    expect(externalRequests).toBe(0);
  } finally {
    await new Promise<void>((resolve, reject) => imageServer.close((error) => error ? reject(error) : resolve()));
    await unlink(fixtureFile);
    await rmdir(fixtureFolder);
  }
});
