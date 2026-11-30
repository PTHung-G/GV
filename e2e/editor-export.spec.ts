import { test, expect } from '@playwright/test';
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
