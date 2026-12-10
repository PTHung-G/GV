import { test, expect } from '@playwright/test';

test.skip(
  process.env.FIGURE_LIVE_AI !== '1',
  'Opt-in to live generation on a disposable local database',
);
const samples = [
  {
    title: 'Tam giác vuông',
    question:
      'Cho tam giác MNP vuông tại M, MN = 9 mm, MP = 12 mm. Tính độ dài NP.',
    labels: [/9\s*mm/, /12\s*mm/],
    vertices: ['M', 'N', 'P'],
  },
  {
    title: 'Hình thang',
    question:
      'Cho hình thang ABCD với AB song song CD, AB = 3,5 m và CD = 7 m. Tính độ dài đường trung bình.',
    labels: [/3[.,]5\s*m/, /7\s*m/],
    vertices: ['A', 'B', 'C', 'D'],
  },
  {
    title: 'Hình quạt tròn',
    question:
      'Cho hình quạt tâm O, bán kính OA = 4 cm, góc AOB bằng 60°. Tính diện tích hình quạt.',
    labels: [/4\s*cm/, /60\s*°/],
    vertices: ['O', 'A', 'B'],
  },
];
for (const s of samples)
  test('live canvas draws ' + s.title, async ({ page, baseURL }, info) => {
    test.setTimeout(210000);
    expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
    const id = crypto.randomUUID(),
      now = new Date().toISOString();
    const reg = await page.request.post('/api/auth/register', {
      data: {
        name: 'Giáo viên',
        email: id + '@example.test',
        password: 'TestFixture123!',
      },
    });
    expect(reg.ok()).toBe(true);
    const save = await page.request.put('/api/documents/' + id, {
      data: {
        ownerId: (await reg.json()).user.id,
        document: {
          id,
          title: s.title,
          subject: 'toan',
          grade: 9,
          createdAt: now,
          updatedAt: now,
          content: '<h2>Đề Toán</h2><p>Câu 1. ' + s.question + '</p>',
        },
      },
    });
    expect(save.ok()).toBe(true);
    await page.goto('/doc/' + id);
    const surface = page.locator('#doc-surface');
    await expect(surface).toContainText(s.question);
    await expect(surface.locator('svg')).toHaveCount(0);
    const chat = page.getByRole('complementary', { name: 'Trợ lý AI' });
    await chat
      .getByRole('textbox')
      .last()
      .fill(
        'Giữ nguyên Câu 1 và vẽ hình mới ngay dưới câu để học sinh làm bài. Ghi tên từng đỉnh, từng số đo kèm đơn vị từ đề ngay trên hình, cạnh đúng đoạn hoặc góc tương ứng. Không thêm đáp án.',
      );
    await chat.getByRole('button', { name: /^Gửi(?: yêu cầu)?$/ }).click();
    await chat
      .getByRole('button', {
        name: /^(Áp dụng chỉnh sửa|Thay vào đề|Đưa vào đề)$/,
      })
      .last()
      .click({ timeout: 165000 });
    const svg = surface.locator('svg');
    await expect(svg).toHaveCount(1);
    for (const label of s.labels) await expect(svg).toContainText(label);
    for (const name of s.vertices)
      await expect(
        svg
          .locator('text')
          .filter({ hasText: new RegExp('^' + name + '$') })
          .first(),
      ).toBeVisible();
    expect(
      await svg.locator('path,line,polyline,polygon,circle').count(),
    ).toBeGreaterThan(1);
    await expect(surface.locator('[data-figure-error]')).toHaveCount(0);
    await expect(surface).toContainText(s.question);
    await expect
      .poll(
        async () =>
          (await (await page.request.get('/api/documents/' + id)).json())
            .document.content,
      )
      .toContain('<svg');
    await page.reload();
    await expect(svg).toHaveCount(1);
    await info.attach('Hình sau khi lưu', {
      body: await svg.screenshot({path: info.outputPath('figure.png')}),
      contentType: 'image/png',
    });
  });
