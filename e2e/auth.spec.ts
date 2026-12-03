import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test('registration creates a real account; login never creates one; logout revokes session', async ({ request }) => {
  const email = `auth-${randomUUID()}@example.test`, password = 'SecurePass123!';
  expect((await request.post('/api/auth/login', { data: { email, password } })).status()).toBe(401);
  const registered = await request.post('/api/auth/register', { data: { name: 'Nguyễn Giáo Viên', email: email.toUpperCase(), password } });
  expect(registered.status()).toBe(201);
  const { user } = await registered.json();
  expect(user.email).toBe(email); expect(user.name).toBe('Nguyễn Giáo Viên'); expect(user.password_hash).toBeUndefined();
  const cookie = registered.headers()['set-cookie']; expect(cookie).toContain('HttpOnly'); expect(cookie).toContain('SameSite=lax');
  expect((await (await request.get('/api/auth/me')).json()).user.id).toBe(user.id);
  expect((await request.post('/api/auth/register', { data: { name: 'Khác', email, password } })).status()).toBe(409);
  await request.post('/api/auth/logout');
  expect((await (await request.get('/api/auth/me')).json()).user).toBeNull();
  expect((await request.get('/api/memory')).status()).toBe(401);
  expect((await request.post('/api/auth/login', { data: { email, password: 'WrongPass123!' } })).status()).toBe(401);
  expect((await request.post('/api/auth/login', { data: { email, password } })).status()).toBe(200);
  expect((await (await request.get('/api/auth/me')).json()).user.id).toBe(user.id);
  expect((await request.post('/api/auth/demo')).status()).toBe(403);
});

test('registration rejects invalid input and cross-origin requests; concurrent duplicate is safe', async ({ request }) => {
  const email = `auth-validation-${randomUUID()}@example.test`;
  for (const data of [{ name: 'GV', email, password: 'short' }, { name: '', email, password: 'SecurePass123!' }, { name: 'GV', email: ['bad'], password: 'SecurePass123!' }]) {
    expect((await request.post('/api/auth/register', { data })).status()).toBe(400);
  }
  expect((await request.post('/api/auth/register', { headers: { origin: 'https://other.example' }, data: { name: 'GV', email, password: 'SecurePass123!' } })).status()).toBe(403);
  const responses = await Promise.all([1, 2].map(() => request.post('/api/auth/register', { data: { name: 'GV', email, password: 'SecurePass123!' } })));
  expect(responses.map(r => r.status()).sort()).toEqual([201, 409]);
});

test('repeated login attempts are throttled', async ({ request }) => {
  const email = `auth-rate-${randomUUID()}@example.test`;
  for (let i = 0; i < 10; i++) expect((await request.post('/api/auth/login', { data: { email, password: 'WrongPass123!' } })).status()).toBe(401);
  expect((await request.post('/api/auth/login', { data: { email, password: 'WrongPass123!' } })).status()).toBe(429);
});

test('user can register in the dialog and sign back into the same account', async ({ page }) => {
  const email = `auth-ui-${randomUUID()}@example.test`;
  await page.goto('/');
  await page.getByRole('button', { name: 'Đăng ký nhận 500 Credit' }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('tab', { name: 'Đăng ký' })).toHaveAttribute('aria-selected', 'true');
  await dialog.getByLabel('Họ và tên', { exact: true }).fill('Giáo viên thật');
  await dialog.getByLabel('Email', { exact: true }).fill(email);
  await dialog.getByLabel('Mật khẩu', { exact: true }).fill('SecurePass123!');
  await dialog.getByLabel(/Xác nhận mật khẩu|Nhập lại mật khẩu/).fill('SecurePass123!');
  await dialog.getByRole('button', { name: /Tạo tài khoản|Đăng ký/, exact: true }).click();
  await expect(page).toHaveURL(/\/hub$/);
  const welcome = page.getByRole('dialog', { name: 'Chào mừng bạn!' });
  await expect(welcome.getByRole('button', { name: 'Tạo đề đầu tiên' })).toBeVisible();
  const bonus = page.getByRole('complementary', { name: 'Quà chào mừng' });
  await expect(bonus).toHaveCount(0);
  await welcome.getByRole('button', { name: 'Để sau' }).click();
  await expect(welcome).toHaveCount(0);
  await expect(bonus.getByRole('button', { name: 'Nhận 500 credit' })).toBeVisible();
  expect((await page.request.post('/api/auth/logout')).ok()).toBeTruthy();
  expect((await page.request.post('/api/auth/login', { data: { email, password: 'SecurePass123!' } })).ok()).toBeTruthy();
  await page.reload();
  await expect(page.getByRole('button', { name: /Giáo viên thật/ }).first()).toBeVisible();
  await expect(welcome).toHaveCount(0);
});

test('the first exam CTA opens an editable unsent sample on a narrow screen', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const automaticActions: string[] = [];
  page.on('request', request => {
    const pathname = new URL(request.url()).pathname;
    if (request.method() === 'POST' && /\/api\/(?:account\/welcome-credits|conversations\/[^/]+\/turns|chat-exam)(?:\/|$)/.test(pathname)) {
      automaticActions.push(pathname);
    }
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Đăng ký nhận 500 Credit' }).click();
  const auth = page.getByRole('dialog');
  await auth.locator('#auth-name').fill('Giáo viên tạo đề');
  await auth.locator('#auth-email').fill(`first-exam-${randomUUID()}@example.test`);
  await auth.locator('#auth-password').fill('SecurePass123!');
  await auth.locator('#auth-confirmation').fill('SecurePass123!');
  await auth.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  const onboard = page.getByRole('dialog', { name: 'Chào mừng bạn!' });
  await expect(onboard).toBeVisible();
  const { user: before } = await (await page.request.get('/api/auth/me')).json();
  await onboard.getByRole('button', { name: 'Tạo đề đầu tiên' }).click();
  await expect(page).toHaveURL(/\/doc\/[^/?]+$/);
  const docId = new URL(page.url()).pathname.split('/').pop();
  const composer = page.getByRole('textbox', { name: 'Nhập yêu cầu cho trợ lý AI' });
  await expect(composer).toBeVisible();
  await expect(composer).toHaveValue(/Soạn đề kiểm tra 15 phút môn Toán lớp 9/);
  await composer.fill('Soạn 3 câu kiểm tra Hóa học lớp 8');
  await expect(composer).toHaveValue('Soạn 3 câu kiểm tra Hóa học lớp 8');
  await expect(page.getByRole('button', { name: 'Gửi', exact: true })).toBeEnabled();
  await expect.poll(async () => {
    const { documents } = await (await page.request.get('/api/documents')).json();
    return documents?.find((doc: { id: string }) => doc.id === docId)?.content ?? null;
  }).toBe('');
  const { user: after } = await (await page.request.get('/api/auth/me')).json();
  expect(after).toMatchObject({ credits: before.credits, creditsUsedTotal: before.creditsUsedTotal, welcomeCreditsAvailable: true });
  expect(automaticActions).toEqual([]);

  await page.reload();
  await page.getByRole('button', { name: 'Hiện trợ lý AI' }).click();
  await expect(composer).toHaveValue('');
});

test('registering from a community exam resumes copying that exam', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Xem một đề mẫu' }).first().click();
  await page.locator('a[href*="/exams/"]').first().click();
  await expect(page).toHaveURL(/\/exams\/[^/]+$/);
  const sourceId = new URL(page.url()).pathname.split('/').pop();
  await page.getByRole('button', { name: 'Sao về trình soạn' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('tab', { name: 'Đăng ký' }).click();
  await dialog.locator('#auth-name').fill('Giáo viên thử đề mẫu');
  await dialog.locator('#auth-email').fill(`copy-${randomUUID()}@example.test`);
  await dialog.locator('#auth-password').fill('SecurePass123!');
  await dialog.locator('#auth-confirmation').fill('SecurePass123!');
  await dialog.getByRole('button', { name: 'Tạo tài khoản', exact: true }).click();
  await expect(page).toHaveURL(/\/doc\/[^/]+$/);
  await expect(page.getByRole('dialog', { name: 'Chào mừng bạn!' })).toHaveCount(0);
  const copiedId = new URL(page.url()).pathname.split('/').pop();
  await expect.poll(async () => {
    const { documents } = await (await page.request.get('/api/documents')).json();
    return documents?.filter((doc: { id: string; sourceId?: string }) => doc.id === copiedId && doc.sourceId === sourceId).length;
  }).toBe(1);
});
