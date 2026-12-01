import { expect, test } from '@playwright/test';
import { signInWithDocuments } from './document-fixture';

test.describe('Jenni-grade workspace & in-place AI', () => {
  test('switches Light / Paper / Dark themes, persists on reload, and preserves white A4 print', async ({ page }) => {
    await signInWithDocuments(page);
    await page.goto('/doc/demo-de-giua-ky-toan-9');
    await expect(page.locator('#doc-surface')).toContainText('ĐỀ KIỂM TRA GIỮA HỌC KÌ I');

    await page.locator('[data-theme-option="paper"]').first().click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('paper');

    await page.locator('[data-theme-option="dark"]').first().click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');
    await expect.poll(() => page.evaluate(() => document.documentElement.classList.contains('dark'))).toBe(true);

    await page.reload();
    await expect(page.locator('#doc-surface')).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('dark');

    await page.emulateMedia({ media: 'print' });
    const printStyles = await page.evaluate(() => {
      const surface = document.querySelector('#doc-surface') as HTMLElement;
      const cs = getComputedStyle(surface);
      return { color: cs.color, paddingLeft: cs.paddingLeft };
    });
    await page.emulateMedia({ media: 'screen' });
    expect(printStyles.color).toBe('rgb(0, 0, 0)');
    expect(printStyles.paddingLeft).toBe('0px');

    await page.locator('[data-theme-option="light"]').first().click();
    await expect.poll(() => page.evaluate(() => document.documentElement.dataset.theme)).toBe('light');
  });

  test('blank exam uses the assistant composer and preserves the template and Focus canvas', async ({ page }) => {
    await signInWithDocuments(page);
    const me = await (await page.request.get('/api/auth/me')).json();
    const current = await (await page.request.get('/api/documents')).json();
    const now = new Date().toISOString();
    const blankRes = await page.request.put('/api/documents', {
      data: {
        ownerId: me.user.id,
        revision: current.revision,
        documents: [
          ...(current.documents ?? []),
          {
            id: 'jenni-blank-doc',
            title: 'Đề mới thử nghiệm',
            content: '',
            subject: 'toan',
            grade: 12,
            createdAt: now,
            updatedAt: now,
          },
        ],
      },
    });
    expect(blankRes.ok()).toBe(true);

    await page.goto('/doc/jenni-blank-doc');
    const promptCard = page.locator('[data-empty-doc-prompt]');
    await expect(promptCard).toBeVisible();
    await expect(promptCard.getByRole('textbox')).toHaveCount(0);
    const composer = page.getByRole('textbox', { name: 'Nhập yêu cầu cho trợ lý AI' });
    await expect(composer).toBeVisible();
    const sheet = page.locator('.doc-sheet');
    const surface = page.getByRole('textbox', { name: 'Nội dung đề' });
    const sheetTop = await sheet.evaluate((el) => el.getBoundingClientRect().top);
    expect(await promptCard.evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThan(sheetTop);
    await expect(surface).toBeEmpty();
    await promptCard.getByRole('button', { name: 'Tự soạn trên trang trắng' }).click();
    await expect(promptCard).toBeHidden();
    await expect(surface).toBeFocused();
    expect(await sheet.evaluate((el) => el.getBoundingClientRect().top)).toBe(sheetTop);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    const start = promptCard.getByRole('button', { name: 'Soạn đề với AI' });
    expect((await start.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await start.click();
    await expect(composer).toBeFocused();
    const send = page.getByRole('button', { name: 'Gửi', exact: true });
    expect((await send.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    await page.getByRole('button', { name: 'Ẩn trợ lý AI' }).click();
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.reload();

    await promptCard.getByRole('button', { name: /Khung THPT 2025/ }).click();
    await expect(promptCard).toBeHidden();
    await expect(page.locator('#doc-surface')).toContainText('PHẦN II. Câu trắc nghiệm đúng sai');

    await page.locator('[data-canvas-toggle="focus"]').click();
    await expect(page.locator('.doc-sheet')).toHaveAttribute('data-canvas-mode', 'focus');
    await page.locator('[data-canvas-toggle="a4"]').click();
    await expect(page.locator('.doc-sheet')).toHaveAttribute('data-canvas-mode', 'a4');
  });

  test('Ghost-text autocomplete stays outside #doc-surface until Tab acceptance and supports Undo', async ({ page }) => {
    await signInWithDocuments(page);
    await page.goto('/doc/demo-de-giua-ky-toan-9');
    const surface = page.locator('#doc-surface');
    await expect(surface).toContainText('ĐỀ KIỂM TRA GIỮA HỌC KÌ I');

    await surface.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await surface.pressSequentially('Câu 99. Tìm tham số m để hàm số đồng biến');

    const ghost = page.locator('[data-ghost-autocomplete]');
    await expect(ghost).toBeVisible({ timeout: 6000 });
    await expect(ghost).toContainText('AI gợi ý');

    const firstText = await ghost.textContent();
    // Ensure ghost overlay did not mutate #doc-surface before accept
    await expect(surface).not.toContainText('cực đại');
    await expect(surface).not.toContainText('biến thiên');

    await ghost.getByRole('button', { name: 'Đổi gợi ý' }).click();
    await expect.poll(async () => await ghost.textContent()).not.toBe(firstText);
    await expect(ghost).toContainText('cực đại');

    await surface.focus();
    await page.keyboard.press('Tab');
    await expect(ghost).toBeHidden();
    await expect(surface).toContainText('cực đại');

    await page.keyboard.press('Control+z');
    await expect(surface).not.toContainText('cực đại');
  });

  test('Gutter handle + Inline AI Edit preserves data-sdt-block identity and previews KaTeX', async ({ page }) => {
    await signInWithDocuments(page);
    const structure = {
      version: 1,
      blocks: [{ id: 'block-jenni-1' }],
      questions: [{ id: 'q-jenni-1', label: 'Câu 1', bodyBlockIds: ['block-jenni-1'], contextBlockIds: [] }],
    };
    const nativeHtml = '<p data-sdt-block="block-jenni-1"><b>Câu 1.</b> Giải phương trình $2x + 3 = 11$.</p>';

    await page.route('**/api/auth/me', (route) =>
      route.fulfill({
        json: { user: { id: 'jenni-u1', name: 'Teacher', email: 'jenni@example.test', points: 0, credits: 500, avatarColor: '#2557d6' } },
      }),
    );
    await page.route('**/api/documents', async (route) => {
      await route.fulfill({
        json: {
          documents: [
            {
              id: 'jenni-structured-doc',
              title: 'Đề cấu trúc',
              content: nativeHtml,
              structure,
              subject: 'toan',
              grade: 9,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
          revision: 1,
        },
      });
    });

    await page.goto('/doc/jenni-structured-doc');
    const block = page.locator('#doc-surface [data-sdt-block="block-jenni-1"]');
    await expect(block).toBeVisible();

    await block.hover();
    const gutter = page.locator('[data-block-gutter]');
    await expect(gutter).toBeVisible();

    await gutter.getByRole('button', { name: 'Sửa khối này với AI' }).click();
    const popover = page.locator('[data-inline-ai-popover]');
    await expect(popover).toBeVisible();

    await popover.getByRole('button', { name: 'Đổi số liệu tương đương' }).click();
    const preview = popover.locator('[data-inline-ai-preview]');
    await expect(preview).toBeVisible();
    await expect(preview).toContainText('13');

    await preview.getByRole('button', { name: 'Thay thế đoạn chọn' }).click();
    await expect(popover).toBeHidden();
    await expect(page.locator('#doc-surface [data-sdt-block="block-jenni-1"]')).toContainText('13');
  });

  test('3-pane workspace, clean formula cancel, @ Quick Bank Popover, and smart Floating Ask Bar', async ({ page }) => {
    await signInWithDocuments(page);
    await page.goto('/doc/demo-de-giua-ky-toan-9');
    const surface = page.locator('#doc-surface');
    const formula = surface.locator('span.doc-math').first();
    await expect(formula).toBeVisible();

    // 0. Half-baked H2O stub & legacy menubar are gone; clean (x) & ∑ formula tools exist
    await expect(page.getByRole('button', { name: 'Công thức hoá học' })).toHaveCount(0);
    const initialMathCount = await surface.locator('span.doc-math').count();
    await page.getByRole('button', { name: 'Công thức trong dòng' }).click();
    const newMathPop = page.locator('[data-math-popover]');
    await expect(newMathPop).toBeVisible();
    await newMathPop.getByRole('button', { name: 'Huỷ' }).click();
    await expect(newMathPop).toBeHidden();
    await expect(surface.locator('span.doc-math')).toHaveCount(initialMathCount);

    // 1. MathPopover Describe tab -> LaTeX + Geo/Chem palette
    await formula.click();
    const mathPop = page.locator('[data-math-popover]');
    await expect(mathPop).toBeVisible();
    await expect(mathPop.getByRole('button', { name: 'Hình học & Hoá học' })).toBeVisible();
    await mathPop.locator('[data-math-tab="describe"]').click();
    await mathPop.getByLabel('Mô tả công thức bằng tiếng Việt').fill('tích phân từ 0 đến 1');
    await mathPop.getByRole('button', { name: 'Tạo LaTeX' }).click();
    await expect.poll(async () => await mathPop.locator('annotation').textContent().catch(() => '')).toContain('int_');
    await mathPop.getByRole('button', { name: 'Lưu' }).click();
    await expect(formula).toHaveAttribute('data-latex', /\\int_/);

    // 2. Left 3-pane Workspace Sidebar switches between Outline, Saved Docs, and Question Bank
    const leftPane = page.getByRole('complementary', { name: 'Dàn ý và mẫu chèn' });
    await leftPane.getByRole('button', { name: 'Đề lưu' }).click();
    await expect(leftPane.getByLabel('Tìm đề của tôi')).toBeVisible();
    await leftPane.getByRole('button', { name: 'Kho câu' }).click();
    await expect(leftPane.getByLabel('Tìm câu trong kho')).toBeVisible();
    await leftPane.getByRole('button', { name: 'Mục lục' }).click();

    // 3. Quick Bank Popover (@)
    await page.getByRole('button', { name: 'Chèn nhanh từ kho (@)' }).click();
    const quickPop = page.locator('[data-quick-bank-popover]');
    await expect(quickPop).toBeVisible();
    await quickPop.getByRole('button', { name: /Khung THPT 2025/ }).click();
    await quickPop.getByRole('button', { name: /PHẦN III\. Câu trắc nghiệm trả lời ngắn/ }).click();
    await expect(surface).toContainText('PHẦN III. Câu trắc nghiệm trả lời ngắn');

    // 4. Floating Ask Bar stays hidden when AI Panel is open, and appears with `/` menu when AI Panel closes
    const askBar = page.locator('[data-floating-ask-bar]');
    await expect(askBar).toHaveCount(0);
    await page.getByRole('button', { name: 'Ẩn trợ lý AI' }).click();
    await expect(askBar).toBeVisible();
    await askBar.getByLabel('Hỏi nhanh AI về đề này').fill('/');
    const slashMenu = askBar.locator('[data-slash-menu]');
    await expect(slashMenu).toBeVisible();
    await expect(slashMenu).toContainText('/tao-de-thpt-2025');
  });

  test('In-canvas / slash commands, Question-unit duplicate & auto-renumber, Exam Review, and .docx roundtrip import', async ({ page }) => {
    await signInWithDocuments(page);
    await page.goto('/doc/demo-de-giua-ky-toan-9');
    const surface = page.locator('#doc-surface');
    await expect(surface).toContainText('ĐỀ KIỂM TRA GIỮA HỌC KÌ I');

    // 1. In-canvas `/` slash menu inserts auto-numbered question
    await surface.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await surface.pressSequentially('/tra-loi');
    const canvasSlash = page.locator('[data-canvas-slash-popover]');
    await expect(canvasSlash).toBeVisible();
    await page.keyboard.press('Enter');
    await expect(canvasSlash).toBeHidden();
    await expect(surface).toContainText('Câu 4.');

    // 2. Exam Review (`Soát đề`) detects placeholder & supports 1-click auto-renumbering when out of order
    await surface.evaluate((el) => {
      el.insertAdjacentHTML('beforeend', '<p class="doc-question"><b>Câu 99.</b> Câu kiểm tra đánh số lại.</p>');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.locator('[data-exam-review-trigger]').click();
    const reviewPop = page.locator('[data-exam-review-popover]');
    await expect(reviewPop).toBeVisible();
    await expect(reviewPop).toContainText('Thứ tự câu bị lệch');
    await reviewPop.getByRole('button', { name: /Đánh lại số Câu 1\.\.N ngay/ }).click();
    await expect(surface).toContainText('Câu 5. Câu kiểm tra đánh số lại.');
    await expect(surface).not.toContainText('Câu 99.');

    // 3. Question-unit gutter menu duplicates whole multi-block MC question (lead + .doc-grid) & renumbers
    const firstQuestion = surface.locator('p', { hasText: 'Câu 1.' }).first();
    await firstQuestion.hover();
    const gutter = page.locator('[data-block-gutter]');
    await expect(gutter).toBeVisible();
    await gutter.getByRole('button', { name: 'Thao tác khối câu hỏi' }).click();
    await gutter.getByRole('menuitem', { name: 'Nhân bản bên dưới' }).click();
    await expect(surface.locator('.doc-grid')).toHaveCount(3);

    // 4. Native .docx import with OMML fraction & 4-choice options
    const docxBytes = await page.evaluate(() => {
      // Construct a minimal valid .docx (stored ZIP with word/document.xml including OMML fraction)
      const enc = new TextEncoder();
      const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
        <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"
                    xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math">
          <w:body>
            <w:p><w:r><w:t>ĐỀ NHẬP TỪ WORD DOCX</w:t></w:r></w:p>
            <w:p>
              <w:r><w:t>Câu 1. Tính giá trị phân số </w:t></w:r>
              <m:oMath><m:f><m:num><m:r><m:t>x+1</m:t></m:r></m:num><m:den><m:r><m:t>x-1</m:t></m:r></m:den></m:f></m:oMath>
            </w:p>
            <w:p><w:r><w:t>A. 1   B. 2   C. 3   D. 4</w:t></w:r></w:p>
          </w:body>
        </w:document>`;
      const nameBytes = enc.encode('word/document.xml');
      const dataBytes = enc.encode(xml);
      const localHeader = new Uint8Array(30 + nameBytes.length);
      const dvL = new DataView(localHeader.buffer);
      dvL.setUint32(0, 0x04034b50, true);
      dvL.setUint16(4, 20, true);
      dvL.setUint16(8, 0, true); // stored (no compression)
      dvL.setUint32(18, dataBytes.length, true);
      dvL.setUint32(22, dataBytes.length, true);
      dvL.setUint16(26, nameBytes.length, true);
      localHeader.set(nameBytes, 30);

      const cdOffset = localHeader.length + dataBytes.length;
      const cdHeader = new Uint8Array(46 + nameBytes.length);
      const dvC = new DataView(cdHeader.buffer);
      dvC.setUint32(0, 0x02014b50, true);
      dvC.setUint16(4, 20, true);
      dvC.setUint16(6, 20, true);
      dvC.setUint16(10, 0, true);
      dvC.setUint32(20, dataBytes.length, true);
      dvC.setUint32(24, dataBytes.length, true);
      dvC.setUint16(28, nameBytes.length, true);
      dvC.setUint32(42, 0, true);
      cdHeader.set(nameBytes, 46);

      const eocd = new Uint8Array(22);
      const dvE = new DataView(eocd.buffer);
      dvE.setUint32(0, 0x06054b50, true);
      dvE.setUint16(8, 1, true);
      dvE.setUint16(10, 1, true);
      dvE.setUint32(12, cdHeader.length, true);
      dvE.setUint32(16, cdOffset, true);

      const out = new Uint8Array(localHeader.length + dataBytes.length + cdHeader.length + eocd.length);
      out.set(localHeader, 0);
      out.set(dataBytes, localHeader.length);
      out.set(cdHeader, cdOffset);
      out.set(eocd, cdOffset + cdHeader.length);
      return Array.from(out);
    });

    const leftPane = page.getByRole('complementary', { name: 'Dàn ý và mẫu chèn' });
    const fileChooserPromise = page.waitForEvent('filechooser');
    await leftPane.getByRole('button', { name: 'Nhập tệp Word (.docx)' }).click();
    const chooser = await fileChooserPromise;
    await chooser.setFiles({
      name: 'de-toan-word.docx',
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.from(docxBytes),
    });

    await expect(page.locator('#doc-surface')).toContainText('ĐỀ NHẬP TỪ WORD DOCX');
    await expect(page.locator('#doc-surface span.doc-math')).toHaveCount(1);
    await expect(page.locator('#doc-surface .doc-grid')).toHaveCount(1);
  });

  test('Ctrl+Right progressive ghost accept, Visual Diff + persistent highlight, Document Settings, Split Reference, and Ctrl+K custom / prompt', async ({ page }) => {
    await signInWithDocuments(page);
    await page.goto('/doc/demo-de-giua-ky-toan-9');
    const surface = page.locator('#doc-surface');
    await expect(surface).toContainText('ĐỀ KIỂM TRA GIỮA HỌC KÌ I');

    // 1. Progressive word-by-word Ghost Autocomplete via Ctrl+ArrowRight
    await surface.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await surface.pressSequentially('Câu 88. Tìm tham số m để hàm số đồng biến');
    const ghost = page.locator('[data-ghost-autocomplete]');
    await expect(ghost).toBeVisible({ timeout: 6000 });
    const fullSuggestion = (await ghost.textContent()) ?? '';
    await surface.focus();
    await page.keyboard.press('Control+ArrowRight');
    // Ghost overlay stays visible with remaining tail after accepting 1 word
    await expect(ghost).toBeVisible();
    expect((await ghost.textContent())?.length).toBeLessThan(fullSuggestion.length);
    await page.keyboard.press('Escape');

    // 2. Persistent Target Highlight + Visual Diff in Inline AI Edit
    const firstQ = surface.locator('p', { hasText: 'Câu 1.' }).first();
    await firstQ.hover();
    await page.locator('[data-block-gutter]').getByRole('button', { name: 'Sửa khối này với AI' }).click();
    await expect(page.locator('[data-inline-ai-highlight]')).toBeVisible();
    const inlinePop = page.locator('[data-inline-ai-popover]');
    await inlinePop.getByRole('button', { name: 'Đổi số liệu tương đương' }).click();
    await expect(inlinePop.locator('[data-inline-ai-preview]')).toBeVisible();
    await inlinePop.locator('[data-diff-toggle="diff"]').click();
    await expect(inlinePop.locator('[data-visual-diff-body]')).toBeVisible();
    await inlinePop.getByRole('button', { name: 'Thu gọn sửa với AI' }).click();
    await expect(page.locator('[data-inline-ai-highlight]')).toHaveCount(1);
    await page.getByRole('button', { name: 'Bỏ kết quả AI' }).click();
    await expect(page.locator('[data-inline-ai-highlight]')).toHaveCount(0);

    // 3. Document Settings: 2-column exam header builder + font switcher
    await page.getByRole('button', { name: 'Thiết lập đề thi' }).click();
    const settingsDlg = page.locator('[data-doc-settings-dialog]');
    await expect(settingsDlg).toBeVisible();
    await settingsDlg.locator('[data-font-choice="serif"]').click();
    await settingsDlg.getByRole('button', { name: 'Chèn / Cập nhật đầu đề' }).click();
    await expect(surface.locator('.doc-header')).toContainText('Mã đề: 101');

    // 4. Split-View Source Reference Viewer
    await page.getByRole('button', { name: 'Đối chiếu tài liệu gốc' }).click();
    const refPane = page.locator('[data-source-reference-pane]');
    await expect(refPane).toBeVisible();
    await refPane.getByRole('button', { name: 'Đóng đối chiếu tài liệu gốc' }).click();
    await expect(refPane).toHaveCount(0);

    // 5. Ctrl+K Command Palette -> create Saved Custom `/` Prompt -> appears in canvas `/` menu
    await page.keyboard.press('Control+k');
    const palette = page.locator('[data-command-palette]');
    await expect(palette).toBeVisible();
    await palette.getByRole('button', { name: /Lưu lệnh \/ mới/ }).click();
    await palette.getByLabel('Tên lệnh cá nhân').fill('Chuỗi phản ứng Hóa');
    await palette.getByLabel('Từ khoá lệnh /').fill('/chuoi-pu');
    await palette.getByLabel('Nội dung chỉ dẫn cho AI').fill('Tạo câu chuỗi phản ứng hoá học hữu cơ.');
    await palette.getByRole('button', { name: 'Lưu lệnh cá nhân' }).click();
    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();

    await surface.click();
    await page.keyboard.press('Control+End');
    await page.keyboard.press('Enter');
    await surface.pressSequentially('/chuoi');
    const slashPop = page.locator('[data-canvas-slash-popover]');
    await expect(slashPop).toBeVisible();
    await expect(slashPop).toContainText('Chuỗi phản ứng Hóa');

    // 6. Screenshot / window blur-focus lifecycle never blanks #doc-surface, and gutter stays visible across left margin
    await page.keyboard.press('Escape');
    await page.evaluate(() => {
      window.dispatchEvent(new Event('blur'));
      window.dispatchEvent(new Event('focus'));
    });
    await page.waitForTimeout(250);
    await expect(surface).toContainText('ĐỀ KIỂM TRA GIỮA HỌC KÌ I');
    await expect(surface).toContainText('Câu 1.');

    const q1Box = await firstQ.boundingBox();
    expect(q1Box).not.toBeNull();
    if (q1Box) {
      const midY = q1Box.y + q1Box.height / 2;
      await page.mouse.move(q1Box.x + 40, midY);
      await expect(page.locator('[data-block-gutter]')).toBeVisible();
      // Sweep leftward across #doc-surface's 75.59px left padding toward the gutter pill
      for (const offsetX of [20, 4, -8, -22, -38]) {
        await page.mouse.move(q1Box.x + offsetX, midY);
        await expect(page.locator('[data-block-gutter]')).toBeVisible();
      }
    }
  });
});

test('a dropped text PDF appears in the assistant and stays in the document library', async ({ page, context }) => {
  await signInWithDocuments(page);
  const fixture = await context.newPage();
  await fixture.setContent('<h1>Ma trận đề kiểm tra Toán 9</h1><p>Đại số: 4 câu. Hình học: 6 câu.</p>');
  const bytes = await fixture.pdf();
  await fixture.close();

  await page.goto('/doc/demo-de-giua-ky-toan-9');
  const composer = page.getByRole('textbox', { name: 'Nhập yêu cầu cho trợ lý AI' });
  await expect(composer).toBeVisible();
  const upload = page.waitForResponse((res) => res.url().endsWith('/api/libraries') && res.request().method() === 'POST');
  const transfer = await page.evaluateHandle((content) => {
    const data = new DataTransfer();
    data.items.add(new File([new Uint8Array(content)], 'Ma tran Toan 9.pdf', { type: 'application/pdf' }));
    return data;
  }, Array.from(bytes));
  await composer.dispatchEvent('drop', { dataTransfer: transfer });
  const response = await upload;
  expect(response.ok(), await response.text()).toBe(true);
  const { file } = await response.json();
  await expect(page.getByText('Ma tran Toan 9.pdf', { exact: true })).toBeVisible();
  const detail = await page.request.get(`/api/libraries/${file.id}`);
  expect((await detail.json()).file.fullText).toContain('Đại số: 4 câu. Hình học: 6 câu.');
});
