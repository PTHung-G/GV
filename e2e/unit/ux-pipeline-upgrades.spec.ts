import { expect, test } from '@playwright/test';
import { plan } from '../../lib/server/planner';
import { validateDocuments } from '../../lib/document-library';

const MOCK_USER = {
  id: 'teacher-ux-1',
  name: 'Cô Kiểm Thử',
  email: 'ux@example.test',
  role: 'teacher',
  status: 'active',
  plan: 'free',
  credits: 500,
  monthlyCreditsRemaining: 500,
  creditsUsedTotal: 25,
  avatarColor: '#2563EB',
  createdAt: '2026-01-01T00:00:00.000Z',
};

const SAMPLE_EXAM_DOC = {
  id: 'ux-exam-1',
  title: 'Đề kiểm tra Toán 9',
  subject: 'toan',
  grade: 9,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
  content: [
    '<h1>ĐỀ KIỂM TRA GIỮA KỲ I</h1>',
    '<h3>PHẦN I. TRẮC NGHIỆM (4,0 điểm)</h3>',
    '<p><b>Câu 1.</b> Căn bậc hai số học của 81 là</p>',
    '<div class="doc-grid"><div class="doc-grid-cell"><p>A. 9.</p></div><div class="doc-grid-cell"><p>B. -9.</p></div><div class="doc-grid-cell"><p>C. 81.</p></div><div class="doc-grid-cell"><p>D. 18.</p></div></div>',
    '<p><b>Câu 2.</b> Giá trị của $2 + 3$ bằng</p>',
    '<div class="doc-grid"><div class="doc-grid-cell"><p>A. 4.</p></div><div class="doc-grid-cell"><p>B. 5.</p></div><div class="doc-grid-cell"><p>C. 6.</p></div><div class="doc-grid-cell"><p>D. 7.</p></div></div>',
  ].join('\n'),
};

const SAMPLE_KEY_DOC = {
  id: 'ux-key-1',
  kind: 'answer-key',
  parentId: 'ux-exam-1',
  title: 'Đáp án — Đề kiểm tra Toán 9',
  subject: 'toan',
  grade: 9,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-02T00:00:00.000Z',
  content: '<table><tbody><tr><td>Câu 1</td><td>A</td><td>2,0</td></tr><tr><td>Câu 2</td><td>B</td><td>2,0</td></tr></tbody></table>',
  answerKeyQuestions: [
    { label: 'Câu 1', type: 'mc', answer: 'A', points: '2,0', steps: [{ text: 'Vì $9^2 = 81$ và $9 > 0$.', points: '2,0' }] },
    { label: 'Câu 2', type: 'mc', answer: 'B', points: '2,0' },
  ],
};

test.describe('UX & AI pipeline upgrades', () => {
  test('planner fast-path routes unambiguous full exam generation without LLM round-trip', async () => {
    const res = await plan({
      pagePath: '/doc/test-doc',
      message: 'Soạn đề kiểm tra giữa kỳ 1 môn Toán lớp 9, 45 phút, gồm 8 câu trắc nghiệm và 3 câu tự luận kèm đáp án.',
      exam: { title: 'Đề mới', content: '' },
    });
    expect(res.model).toBe('local-exam-routing');
    expect(res.plan.decision).toBe('proceed');
    expect(res.plan.tool).toBe('generate_exam');
    expect(res.plan.action).toBe('replace');
    expect(res.plan.operations).toContain('chat');
  });

  test('planner fast-path routes explicit exam review and standalone answer-key commands on non-empty exam', async () => {
    const exam = { title: 'Đề Toán 9', content: '<p><b>Câu 1.</b> Tính $2+2$.</p>' };
    const review = await plan({
      pagePath: '/doc/test-doc',
      message: 'Đánh giá lại toàn bộ đề đang mở xem có lỗi gì không',
      exam,
    });
    expect(review.model).toBe('local-review-routing');
    expect(review.plan.tool).toBe('review_exam');
    expect(review.plan.taskKind).toBe('direct_reply');

    const key = await plan({
      pagePath: '/doc/test-doc',
      message: 'Tạo đáp án và barem chi tiết cho đề này',
      exam,
    });
    expect(key.model).toBe('local-answer-key-routing');
    expect(key.plan.tool).toBe('generate_answer_key');
    expect(key.plan.taskKind).toBe('ui_action');
  });

  test('validateDocuments accepts DB-synced folder and pinned fields and rejects invalid types', () => {
    const base = {
      id: 'doc-1',
      title: 'Đề Toán 9',
      content: '<p>Câu 1.</p>',
      subject: 'toan',
      grade: 9,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    const valid = validateDocuments([{ ...base, folder: 'Giữa kỳ 1', pinned: true }]);
    expect(valid[0].folder).toBe('Giữa kỳ 1');
    expect(valid[0].pinned).toBe(true);

    expect(() => validateDocuments([{ ...base, folder: 'x'.repeat(121) }])).toThrow();
    expect(() => validateDocuments([{ ...base, pinned: 'yes' }])).toThrow();
  });

  test('/account renders inside AppFrame with workspace sidebar when signed in', async ({ page }) => {
    await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: MOCK_USER } }));
    await page.route('**/api/documents', (route) => route.fulfill({ json: { documents: [SAMPLE_EXAM_DOC], revision: 1 } }));
    await page.route('**/api/account/overview', (route) =>
      route.fulfill({
        json: {
          user: MOCK_USER,
          stats: { documents: 1, bankQuestions: 4, aiCalls: 2, totalTokens: 1200, creditsSpent: 25, estimatedCostUsd: 0.01 },
          featureBreakdown: [],
          ledger: [],
          events: [],
          sessions: [],
          pricing: [],
        },
      }),
    );
    await page.route('**/api/feedback', (route) => route.fulfill({ json: { items: [] } }));

    await page.goto('/account');
    await expect(page.getByText('Tài khoản & Credit AI')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Đề thi của tôi' }).first()).toBeVisible();
    const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 2);
    expect(noOverflow).toBe(true);
  });

  test('/my-exams supports DB-synced pinning, folders, and per-document PUT /api/documents/[id]', async ({ page }) => {
    const singleDocPuts: Array<{ id: string; folder?: string; pinned?: boolean }> = [];
    await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: MOCK_USER } }));
    await page.route('**/api/documents/*', async (route) => {
      if (route.request().method() === 'PUT') {
        const body = route.request().postDataJSON() as { document?: { id: string; folder?: string; pinned?: boolean } };
        if (body?.document) singleDocPuts.push(body.document);
        return route.fulfill({ json: { document: body.document, docRevision: singleDocPuts.length + 1, revision: singleDocPuts.length + 1 } });
      }
      return route.continue();
    });
    await page.route('**/api/documents', async (route) => {
      return route.fulfill({ json: { documents: [SAMPLE_EXAM_DOC, SAMPLE_KEY_DOC], revision: 1 } });
    });

    await page.goto('/my-exams');
    await expect(page.getByRole('button', { name: 'Tất cả thư mục' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Thư mục mới' })).toBeVisible();

    // Pin the exam
    await page.getByRole('button', { name: `Ghim ${SAMPLE_EXAM_DOC.title}` }).click();
    // Move to folder "Giữa kỳ 1"
    await page.getByRole('button', { name: 'Thao tác khác' }).click();
    await page.getByRole('button', { name: 'Chuyển thư mục…' }).click();
    await page.getByRole('button', { name: 'Giữa kỳ 1' }).click();
    await page.getByRole('button', { name: 'Lưu thư mục' }).click();

    await expect(page.getByRole('button', { name: /Giữa kỳ 1/ })).toBeVisible();
    await expect
      .poll(() => {
        const latest = singleDocPuts.at(-1);
        return latest ? { id: latest.id, folder: latest.folder, pinned: latest.pinned } : null;
      })
      .toEqual({ id: SAMPLE_EXAM_DOC.id, folder: 'Giữa kỳ 1', pinned: true });
  });

  test('/classes renders cumulative class gradebook across multiple grading sessions', async ({ page }) => {
    await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: MOCK_USER } }));
    await page.route('**/api/documents', (route) => route.fulfill({ json: { documents: [], revision: 1 } }));
    await page.route('**/api/classes', (route) =>
      route.fulfill({
        json: {
          classes: [{ id: 'cls-9a', name: '9A1', subject: 'toan', grade: 9, studentCount: 2 }],
        },
      }),
    );
    await page.route('**/api/classes/cls-9a', (route) =>
      route.fulfill({
        json: {
          class: {
            id: 'cls-9a',
            name: '9A1',
            subject: 'toan',
            grade: 9,
            academicYear: '2026-2027',
            students: [
              { id: 'st-1', code: '001', name: 'Nguyễn Văn An', sort_index: 0 },
              { id: 'st-2', code: '002', name: 'Trần Minh Anh', sort_index: 1 },
            ],
          },
        },
      }),
    );
    await page.route('**/api/classes/cls-9a/gradebook', (route) =>
      route.fulfill({
        json: {
          sessions: [
            { id: 'ses-1', title: 'Kiểm tra 15p', status: 'finalized', createdAt: '2026-09-15T00:00:00.000Z', totalPoints: 10 },
            { id: 'ses-2', title: 'Giữa kỳ 1', status: 'finalized', createdAt: '2026-10-20T00:00:00.000Z', totalPoints: 10 },
          ],
          scores: [
            { sessionId: 'ses-1', studentId: 'st-1', studentCode: '001', studentName: 'Nguyễn Văn An', totalScore: 8, status: 'confirmed' },
            { sessionId: 'ses-2', studentId: 'st-1', studentCode: '001', studentName: 'Nguyễn Văn An', totalScore: 9, status: 'confirmed' },
            { sessionId: 'ses-1', studentId: 'st-2', studentCode: '002', studentName: 'Trần Minh Anh', totalScore: 7, status: 'confirmed' },
          ],
        },
      }),
    );

    await page.goto('/classes');
    await expect(page.getByRole('button', { name: /Sổ điểm lớp \(2 đợt\)/ })).toBeVisible();
    await page.getByRole('button', { name: /Sổ điểm lớp \(2 đợt\)/ }).click();
    await expect(page.getByRole('link', { name: 'Kiểm tra 15p' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Giữa kỳ 1' })).toBeVisible();
    await expect(page.getByText('8,5')).toBeVisible();
    await expect(page.getByRole('button', { name: /Xuất Sổ điểm/ })).toBeVisible();
  });

  test('/share/[token] displays shared exam, answer-key tab, and colleague review comments', async ({ page }) => {
    await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: MOCK_USER } }));
    await page.route('**/api/documents', (route) => route.fulfill({ json: { documents: [], revision: 1 } }));
    await page.route('**/api/share/demo-token-12345', (route) =>
      route.fulfill({
        json: {
          share: {
            token: 'demo-token-12345',
            title: 'Đề kiểm tra Toán 9',
            subject: 'toan',
            grade: 9,
            authorName: 'Thầy Hùng',
            allowClone: true,
            includeAnswerKey: true,
            views: 3,
            updatedAt: '2026-01-02T00:00:00.000Z',
            content: SAMPLE_EXAM_DOC.content,
            answerKeyContent: SAMPLE_KEY_DOC.content,
            comments: [],
          },
        },
      }),
    );
    await page.route('**/api/share/demo-token-12345/comments', async (route) => {
      const body = route.request().postDataJSON() as { authorName: string; questionRef: string; body: string };
      return route.fulfill({
        status: 201,
        json: {
          comment: {
            id: 'cmt-1',
            authorName: body.authorName,
            questionRef: body.questionRef,
            body: body.body,
            createdAt: '2026-01-03T08:00:00.000Z',
          },
        },
      });
    });

    await page.goto('/share/demo-token-12345');
    await expect(page.getByRole('heading', { name: 'Đề kiểm tra Toán 9' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Nhân bản về kho đề/ })).toBeVisible();
    await page.getByRole('button', { name: /Đáp án & Barem/ }).click();
    await expect(page.getByRole('cell', { name: 'Câu 1' })).toBeVisible();

    await page.getByLabel('Câu hỏi liên quan').fill('Câu 2');
    await page.getByLabel('Nội dung góp ý').fill('Nên nâng nhẹ mức độ vận dụng cho câu này.');
    await page.getByRole('button', { name: 'Gửi góp ý' }).click();
    await expect(page.getByText('Nên nâng nhẹ mức độ vận dụng cho câu này.')).toBeVisible();
    await expect(page.getByRole('listitem').getByText('Câu 2', { exact: true })).toBeVisible();
  });

  test('/api/health and /sitemap.xml respond cleanly', async ({ request }) => {
    const health = await request.get('/api/health');
    expect(health.status()).toBe(200);
    const healthJson = (await health.json()) as { ok: boolean; status: string };
    expect(healthJson.ok).toBe(true);

    const sitemap = await request.get('/sitemap.xml');
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    expect(xml).toContain('<urlset');
    expect(xml).toContain('/exams/');
  });

  test('/doc/[id] provides PresentationOverlay, Ctrl+V hint, and ExportDialog grading link', async ({ page }) => {
    await page.route('**/api/auth/me', (route) => route.fulfill({ json: { user: MOCK_USER } }));
    await page.route('**/api/documents', (route) =>
      route.fulfill({ json: { documents: [SAMPLE_EXAM_DOC, SAMPLE_KEY_DOC], revision: 1 } }),
    );
    await page.route('**/api/conversations**', (route) =>
      route.fulfill({ json: { conversation: { id: 'conv-1', messages: [], revision: 1 }, conversations: [] } }),
    );
    await page.route('**/api/libraries', (route) => route.fulfill({ json: { files: [] } }));
    await page.route('**/api/question-bank/auto-sync', (route) => route.fulfill({ json: { ok: true } }));

    await page.goto(`/doc/${SAMPLE_EXAM_DOC.id}`);

    // 1. AI composer advertises Ctrl+V image paste
    const composer = page.getByRole('textbox', { name: 'Nhập yêu cầu cho trợ lý AI' });
    await expect(composer).toHaveAttribute('placeholder', /Ctrl\+V/);

    // 2. Classroom Presentation Mode ("Chữa bài")
    await page.getByRole('button', { name: 'Chữa bài' }).click();
    const overlay = page.locator('[data-presentation-overlay]');
    await expect(overlay).toBeVisible();
    await expect(overlay.getByText('Câu 1 / 2')).toBeVisible();

    // Reveal answer & rubric for Câu 1
    await overlay.getByRole('button', { name: /Hiện đáp án & lời giải/ }).click();
    const answerBox = overlay.locator('[data-presentation-answer]');
    await expect(answerBox).toBeVisible();
    await expect(answerBox.getByText('Đáp án & Hướng dẫn chấm (Câu 1)')).toBeVisible();

    // Advance to Câu 2 and close
    await overlay.getByRole('button', { name: 'Câu tiếp' }).click();
    await expect(overlay.getByText('Câu 2 / 2')).toBeVisible();
    await overlay.getByRole('button', { name: 'Thoát' }).click();
    await expect(overlay).toHaveCount(0);

    // 3. ExportDialog shows 1-click "Chấm bài cho đề này →" + "Tải Word (.docx)" + "Tải PDF"
    await page.getByRole('button', { name: 'Tải đề' }).click();
    const gradeLink = page.getByRole('link', { name: /Chấm bài cho đề này/ });
    await expect(gradeLink).toBeVisible();
    await expect(gradeLink).toHaveAttribute('href', `/grading/new?examId=${SAMPLE_EXAM_DOC.id}`);
    await expect(page.getByRole('button', { name: 'Tải Word (.docx)' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tải PDF' })).toBeVisible();
  });
});
