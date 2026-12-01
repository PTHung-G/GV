import { expect, test } from '@playwright/test';

test.describe('Curated 15k Question Bank & 0ms Swap Similar', () => {
  test('curated bank APIs serve 24 subjects, trees, figures, and O(1) + local semantic similarity', async ({
    request,
  }) => {
    const catRes = await request.get('/api/curated-bank/catalog');
    expect(catRes.ok()).toBe(true);
    const catalog = (await catRes.json()) as {
      available: boolean;
      stats: { subjectCount: number; questionCount: number; l3NodeCount: number; figureCount: number };
      subjects: Array<{ slug: string; questionCount: number }>;
    };
    expect(catalog.available).toBe(true);
    expect(catalog.stats.subjectCount).toBeGreaterThanOrEqual(24);
    expect(catalog.stats.questionCount).toBeGreaterThanOrEqual(15000);
    expect(catalog.stats.l3NodeCount).toBeGreaterThanOrEqual(700);

    const qRes = await request.get('/api/curated-bank/questions?subject=toan9&includeTree=1&pageSize=10');
    expect(qRes.ok()).toBe(true);
    const qJson = (await qRes.json()) as {
      total: number;
      items: Array<{ uid: string; similarCount: number; figureUrl: string | null }>;
      tree: { nodes: Array<{ id: string }> } | null;
    };
    expect(qJson.total).toBeGreaterThan(2000);
    expect(qJson.items.length).toBe(10);
    expect(qJson.tree?.nodes.length ?? 0).toBeGreaterThan(30);

    const sampleWithSim = qJson.items.find((i) => i.similarCount > 0) ?? qJson.items[0]!;
    const idxRes = await request.post('/api/curated-bank/similar', {
      data: { uid: sampleWithSim.uid, difficultyMode: 'same', limit: 6 },
    });
    expect(idxRes.ok()).toBe(true);
    const idxJson = (await idxRes.json()) as {
      mode: string;
      candidates: Array<{ uid: string }>;
    };
    expect(idxJson.mode).toBe('index');
    expect(idxJson.candidates.length).toBeGreaterThan(0);
    expect(idxJson.candidates.every((c) => c.uid !== sampleWithSim.uid)).toBe(true);

    // Free-text local BM25/token similarity (0ms, no LLM)
    const localRes = await request.post('/api/curated-bank/similar', {
      data: {
        text: 'Giải hệ phương trình bậc nhất hai ẩn 2x + y = 5 và x - y = 1',
        subjectHint: 'toan',
        gradeHint: 9,
        limit: 5,
      },
    });
    expect(localRes.ok()).toBe(true);
    const localJson = (await localRes.json()) as {
      mode: string;
      candidates: Array<{ uid: string; stem: string }>;
    };
    expect(localJson.mode).toBe('semantic-local');
    expect(localJson.candidates.length).toBeGreaterThan(0);

    // Figure asset endpoint
    const figRes = await request.get('/api/curated-bank/questions?subject=toan9&hasFigure=1&pageSize=1');
    expect(figRes.ok()).toBe(true);
    const figJson = (await figRes.json()) as { items: Array<{ figureUrl: string | null }> };
    const figUrl = figJson.items[0]?.figureUrl;
    expect(figUrl).toBeTruthy();
    if (figUrl) {
      const imgRes = await request.get(figUrl);
      expect(imgRes.ok()).toBe(true);
      expect(imgRes.headers()['content-type'] ?? '').toContain('image/');
    }
  });

  test('Matrix Generator creates exam and Editor performs instant 0ms Swap Similar + 15k sidebar insert', async ({
    page,
  }) => {
    const email = `curated-${crypto.randomUUID()}@example.test`;
    const reg = await page.request.post('/api/auth/register', {
      data: { name: 'Giáo viên Kho 15k', email, password: 'TestPassword123!' },
    });
    expect(reg.ok(), await reg.text()).toBe(true);

    // 1. Open System Bank Explorer tab directly
    await page.goto('/question-bank?tab=system');
    await expect(page.getByRole('button', { name: /Tạo đề theo Ma trận/ })).toBeVisible({
      timeout: 15000,
    });

    // 2. Open Matrix Generator dialog and generate an exam immediately
    await page.getByRole('button', { name: /Tạo đề theo Ma trận/ }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: /Tạo đề ngay/ }).click();

    await page.waitForURL(/\/doc\/[a-z0-9-]+$/i, { timeout: 20000 });
    const surface = page.locator('#doc-surface');
    const firstQ = surface.locator('[data-bank-uid]').first();
    await expect(firstQ).toBeVisible({ timeout: 15000 });

    const initialCount = await surface.locator('[data-bank-uid]').count();
    expect(initialCount).toBeGreaterThanOrEqual(4);
    const beforeUid = await firstQ.getAttribute('data-bank-uid');
    expect(beforeUid).toBeTruthy();

    const toolbar = page.getByRole('toolbar', { name: 'Công cụ soạn thảo' });
    await expect(toolbar.getByRole('button', { name: /Đổi câu|Thêm câu/ })).toHaveCount(0);
    await firstQ.hover();
    await page.getByRole('button', { name: 'Đổi câu tương tự tức thì' }).click();

    const popover = page.locator('[data-similar-swap-popover]');
    await expect(popover).toBeVisible();
    await expect(popover.getByText('Câu hiện tại', { exact: true })).toBeVisible();
    const replaceBtn = popover.getByRole('button', { name: 'Thay câu này' }).first();
    await expect(replaceBtn).toBeVisible({ timeout: 8000 });

    const handle = popover.getByTitle('Kéo để di chuyển hộp thoại');
    const initialBox = (await popover.boundingBox())!;
    const handleBox = (await handle.boundingBox())!;
    const pointerX = handleBox.x + 48;
    const pointerY = handleBox.y + 16;
    await page.mouse.move(pointerX, pointerY);
    await page.mouse.down();
    await page.mouse.move(pointerX - 180, pointerY - 24, { steps: 8 });
    await expect.poll(async () => Math.round((await popover.boundingBox())!.x - initialBox.x)).toBe(-180);
    await expect.poll(async () => Math.round((await popover.boundingBox())!.y - initialBox.y)).toBe(-24);
    await page.mouse.up();

    await page.mouse.move(pointerX - 180, pointerY - 24);
    await page.mouse.down();
    await page.mouse.move(1, 1, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => Math.round((await popover.boundingBox())!.x)).toBe(0);
    await expect.poll(async () => Math.round((await popover.boundingBox())!.y)).toBe(0);
    await replaceBtn.click();

    await expect(popover).toBeHidden();
    const afterUid = await surface.locator('[data-bank-uid]').first().getAttribute('data-bank-uid');
    expect(afterUid).toBeTruthy();
    expect(afterUid).not.toBe(beforeUid);
    await expect(surface.locator('[data-bank-uid]').first()).toContainText(/Câu 1/);
    await expect(page.getByRole('status').filter({ hasText: /Đã thay Câu 1/ })).toBeVisible();
    await page.getByRole('button', { name: 'Hoàn tác', exact: true }).click();
    await expect(firstQ).toHaveAttribute('data-bank-uid', beforeUid!);

    // 3b. Auto-sync a private question into the user's personal bank, then switch Swap Similar -> Kho cá nhân
    const syncRes = await page.request.post('/api/question-bank/auto-sync', {
      data: {
        docId: 'private-doc-1',
        title: 'Đề riêng của tôi',
        rawHtml: '<p><b>Câu 1.</b> Tìm $x$ biết $3x + 6 = 0$ (câu từ kho cá nhân).</p>',
      },
    });
    expect(syncRes.ok(), await syncRes.text()).toBe(true);
    expect(((await syncRes.json()) as { syncedCount?: number }).syncedCount).toBeGreaterThanOrEqual(1);

    await surface.locator('[data-bank-uid]').first().hover();
    await page.locator('[data-swap-similar-btn]').click();
    const swapPop = page.locator('[data-similar-swap-popover]');
    await expect(swapPop).toBeVisible();
    await expect.poll(async () => (await swapPop.boundingBox())!.x).toBe(initialBox.x);
    await swapPop.getByRole('tab', { name: 'Kho cá nhân' }).click();
    await expect(swapPop).toContainText('câu từ kho cá nhân', { timeout: 8000 });
    await swapPop.getByRole('button', { name: 'Thay câu này' }).first().click();
    await expect(surface).toContainText('câu từ kho cá nhân');

    // 4. Insert a curated question from Editor left sidebar ("Kho câu" -> "Kho hệ thống")
    const countBeforeInsert = await surface.locator('[data-bank-uid]').count();
    await page.getByLabel('Kho câu', { exact: true }).click();
    await page.getByRole('button', { name: 'Kho hệ thống', exact: true }).click();
    const insertBtn = page.getByRole('button', { name: /Chèn vào đề/ }).first();
    await expect(insertBtn).toBeVisible({ timeout: 10000 });
    await insertBtn.click();

    await expect
      .poll(async () => surface.locator('[data-bank-uid]').count(), { timeout: 8000 })
      .toBeGreaterThan(countBeforeInsert);
  });
});
