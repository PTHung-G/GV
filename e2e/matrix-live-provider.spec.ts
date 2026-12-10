import { test, expect } from '@playwright/test';
import type { ExamMatrix } from '../lib/exam-matrix';

test.skip(
  process.env.MATRIX_LIVE_AI !== '1',
  'Explicit opt-in; uses real AI credits on a local disposable database.',
);
for (const subject of ['Toán', 'Tiếng Anh'])
  for (const via of ['chat', 'đổi câu', 'sửa tại câu', 'thay từ kho']) {
    test(
      subject + ' · ' + via + ' · đối chiếu nội dung thật',
      async ({ page, baseURL }) => {
        test.setTimeout(240000);
        expect(new URL(baseURL!).hostname).toBe('127.0.0.1');
        const math = subject === 'Toán',
          id = crypto.randomUUID(),
          now = new Date().toISOString();
        const setup = await page.request.post('/api/auth/register', {
          data: {
            name: 'GV kiểm thử',
            email: id + '@example.test',
            password: 'TestFixture123!',
          },
        });
        expect(setup.ok()).toBeTruthy();
        const ownerId = (await setup.json()).user.id;
        const topic = math ? 'Hình học tam giác' : 'Reading comprehension';
        const outcome = math
          ? 'Tính diện tích tam giác vuông từ dữ kiện cạnh trong hình.'
          : 'Infer why Mia chose to walk, using evidence from the passage.';
        const ref = math
          ? '<figure class="doc-figure"><svg viewBox="0 0 200 120" width="200" height="120"><title>Tam giác ABC vuông tại A, AB = 6 cm, AC = 8 cm</title><path d="M20 100 L160 100 L20 15 Z" fill="none" stroke="black"/><text x="66" y="115">AB = 6 cm</text><text x="26" y="55">AC = 8 cm</text></svg><figcaption>Tam giác ABC vuông tại A, AB = 6 cm và AC = 8 cm.</figcaption></figure>'
          : '<p>Read the following passage. Mia left her bike at the station and walked home. Her tyre was flat, and the shop had already closed for the day.</p>';
        const original = math
          ? 'Nêu tên một cạnh của tam giác trong hình.'
          : 'What object did Mia leave at the station?';
        const matrix: ExamMatrix = {
          title: 'Mẫu ' + subject,
          subject,
          grade: '9',
          rows: [
            {
              section: 1,
              first: 1,
              last: 1,
              topic,
              outcome,
              form: 'Tự luận',
              level: math ? 'Vận dụng' : 'Thông hiểu',
              points: 2,
            },
          ],
        };
        const templateResp = await page.request.put('/api/exam-matrices', {
          data: { ownerId, id: crypto.randomUUID(), revision: 0, matrix },
        });
        expect(templateResp.ok()).toBeTruthy();
        const template = await templateResp.json();
        const doc = {
          id,
          title: subject,
          subject: math ? 'toan' : 'tieng-anh',
          grade: 9,
          createdAt: now,
          updatedAt: now,
          content:
            '<h2>Phần I. Tự luận</h2>' +
            ref +
            '<p><b>Câu 1.</b> (1 điểm) ' +
            original +
            '</p>',
          matrixBinding: { template, approved: {} },
        };
        expect(
          (
            await page.request.put('/api/documents', {
              data: { ownerId, revision: 0, documents: [doc] },
            })
          ).ok(),
        ).toBeTruthy();
        page.on('response', (r) => {
          if (/chat-exam|inline-ai|exam-matrices\/review/.test(r.url()))
            console.log(subject, via, new URL(r.url()).pathname, r.status());
        });
        await page.goto('/doc/' + id);
        const prompt =
          'Sửa riêng Câu 1 theo ma trận thành một câu tự luận ' +
          (math
            ? 'tính diện tích tam giác ABC dùng hình hiện có'
            : 'bằng tiếng Anh yêu cầu suy luận lý do Mia đi bộ từ bài đọc') +
          '. Ghi rõ (2 điểm) ngay sau nhãn Câu 1. Giữ nguyên phần đầu và toàn bộ ngữ liệu minh họa, không thêm lời giải.';
        const reviewed = page.waitForResponse(
          (r) => r.url().endsWith('/api/exam-matrices/review'),
          { timeout: 190000 },
        );
        reviewed.catch(() => {});
        if (via === 'thay từ kho') {
          await page.locator('#doc-surface > p').last().hover();
          await page
            .getByRole('button', { name: 'Đổi câu tương tự tức thì' })
            .click();
          await page
            .getByRole('button', { name: 'Thay câu này' })
            .first()
            .click();
        } else if (via === 'chat') {
          const ai = page.getByRole('complementary', { name: 'Trợ lý AI' });
          await ai.getByRole('textbox').last().fill(prompt);
          await ai.getByRole('button', { name: /^Gửi(?: yêu cầu)?$/ }).click();
          await ai
            .getByRole('button', {
              name: /^(Áp dụng chỉnh sửa|Thay vào đề|Đưa vào đề)$/,
            })
            .last()
            .click({ timeout: 165000 });
        } else {
          if (via === 'sửa tại câu') {
            await page
              .getByRole('button', {
                name: 'Đối chiếu Phần 1 · Câu 1',
                exact: true,
              })
              .click();
            await expect(
              page.getByText('Đề 1 điểm · ma trận 2 điểm · lệch −1 điểm.', {
                exact: true,
              }),
            ).toBeVisible();
            await page
              .getByRole('button', { name: 'Sửa theo ma trận' })
              .click();
          } else {
            await page.locator('#doc-surface > p').last().hover();
            await page
              .getByRole('button', { name: 'Đổi câu tương tự tức thì' })
              .click();
            await page
              .getByRole('button', { name: 'Biến đổi bằng AI' })
              .click();
            await page.getByLabel('Yêu cầu AI sửa đoạn chọn').fill(prompt);
          }
          await page.getByRole('button', { name: 'Thực hiện lệnh AI' }).click();
          await page
            .getByRole('button', { name: 'Thay thế đoạn chọn' })
            .click({ timeout: 135000 });
        }
        const review = await reviewed;
        expect(review.status(), await review.text()).toBe(200);
        const verdict = await review.json();
        console.log(
          subject,
          via,
          'AI:',
          verdict[0]?.status,
          verdict[0]?.reason,
        );
        expect(verdict[0]?.key).toBe('1:1');
        const surface = page.locator('#doc-surface');
        await expect(surface).not.toContainText(original);
        if (via === 'thay từ kho') {
          expect(['match', 'mismatch', 'unknown']).toContain(
            verdict[0]?.status,
          );
          if (verdict[0]?.status !== 'match') {
            await page
              .getByRole('button', {
                name: 'Đối chiếu Phần 1 · Câu 1',
                exact: true,
              })
              .click();
            await expect(
              page.getByText(verdict[0].reason, { exact: false }).last(),
            ).toBeVisible();
          }
          if (math)
            await expect(surface.locator('figure').first()).toContainText(
              'AC = 8 cm',
            );
          else await expect(surface).toContainText('Her tyre was flat');
          return;
        }
        await expect(surface).toContainText(/2\s*(điểm|đ)/);
        if (math) {
          await expect(surface.locator('figure svg')).toHaveCount(1);
          await expect(surface).toContainText('AB = 6 cm');
        } else await expect(surface).toContainText('Her tyre was flat');
        expect(verdict[0]?.status).toBe('match');
        if (via === 'chat') {
          const negative = await page.request.post(
            '/api/exam-matrices/review',
            {
              data: [
                {
                  key: '1:1',
                  ...matrix.rows[0],
                  text: math
                    ? 'Tam giác vuông ABC có AB=6, AC=8. Câu 1 (2 điểm). Nêu tên ba đỉnh tam giác.'
                    : 'Mia walked because her tyre was flat. Question 1 (2 points). Copy the word immediately after "her".',
                },
              ],
            },
          );
          expect(negative.ok()).toBeTruthy();
          const [bad] = await negative.json();
          console.log(
            subject,
            'đúng điểm, sai kỹ năng:',
            bad.status,
            bad.reason,
          );
          expect(bad.status).toBe('mismatch');
        }
      },
    );
  }
