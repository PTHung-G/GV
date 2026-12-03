import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import type { FirstExamReport } from '../lib/admin/first-exam-report';
import { createSession, SESSION_COOKIE } from '../lib/server/auth';
import { query, queryOne } from '../lib/server/db';

const endpoint = '/api/admin/first-exam';
const migration = '0024_first_exam_events.sql';

test('admin first-exam report filters the signup cohort and counts independent milestones', async ({ page, context, baseURL }) => {
  const port = process.env.EXAM_SYNC_TEST_PORT;
  test.skip(
    !port || !process.env.DATABASE_URL?.startsWith(`postgresql://postgres@127.0.0.1:${port}/postgres`),
    'Run against scripts/with-pglite.mjs --migrate.',
  );

  expect((await page.request.get(endpoint)).status()).toBe(401);

  const baseline = await queryOne<{ applied_at: string }>(
    'select applied_at::text from schema_migrations where name = $1', [migration],
  );
  if (!baseline) throw new Error(`Missing migration fixture: ${migration}`);

  const userIds: string[] = [];
  async function user(role: 'admin' | 'teacher', hoursAgo: number) {
    const id = randomUUID();
    userIds.push(id);
    await query(`insert into users (id, name, email, role, created_at)
      values ($1, 'Report fixture', $2, $3, now() - $4::int * interval '1 hour')`,
    [id, `${id}@example.test`, role, hoursAgo]);
    return id;
  }
  async function event(id: string, stage: keyof FirstExamReport['milestones'], hoursAgo: number) {
    await query(`insert into first_exam_events (user_id, stage, created_at)
      values ($1, $2, now() - $3::int * interval '1 hour')`, [id, stage, hoursAgo]);
  }
  async function signIn(id: string) {
    await context.addCookies([{ name: SESSION_COOKIE, value: await createSession(id), url: baseURL! }]);
  }

  try {
    const admin = await user('admin', 3);
    const pending = await user('teacher', 3);
    await signIn(pending);
    expect((await page.request.get(endpoint)).status()).toBe(403);
    await signIn(admin);

    await query("update schema_migrations set applied_at = now() - interval '20 days' where name = $1", [migration]);
    const originalResponse = await page.request.get(endpoint);
    expect(originalResponse.ok(), await originalResponse.text()).toBe(true);
    const original: FirstExamReport = await originalResponse.json();
    const originalRecent: FirstExamReport = await (await page.request.get(`${endpoint}?days=7`)).json();

    const stale = await user('teacher', 50);
    const ready = await user('teacher', 50);
    const manual = await user('teacher', 8 * 24);
    const beforeInstrumentation = await user('teacher', 21 * 24);
    await user('teacher', 2); // No activity still counts toward the signup denominator.

    await event(pending, 'request_submitted', 2);
    await event(stale, 'request_submitted', 40);
    await event(ready, 'editor_opened', 47);
    await event(ready, 'request_submitted', 46);
    await event(ready, 'draft_ready', 45);
    await event(ready, 'draft_applied', 44);
    await event(manual, 'exam_downloaded', 8 * 24 - 1);
    await event(beforeInstrumentation, 'exam_downloaded', 1);
    await event(admin, 'exam_downloaded', 1);

    const response = await page.request.get(endpoint);
    expect(response.ok(), await response.text()).toBe(true);
    expect(response.headers()['cache-control']).toContain('no-store');
    const report = await response.json();
    const expected = {
      days: 30,
      asOf: expect.any(String),
      cohortStartedAt: original.instrumentationStartedAt,
      instrumentationStartedAt: original.instrumentationStartedAt,
      teacherSignups: original.teacherSignups + 4,
      milestones: {
        editor_opened: original.milestones.editor_opened + 1,
        request_submitted: original.milestones.request_submitted + 3,
        draft_ready: original.milestones.draft_ready + 1,
        draft_applied: original.milestones.draft_applied + 1,
        exam_downloaded: original.milestones.exam_downloaded + 1,
      },
      requestsWithoutDraft: {
        staleAfterHours: 24,
        pending: original.requestsWithoutDraft.pending + 1,
        stale: original.requestsWithoutDraft.stale + 1,
      },
    };
    expect(report).toEqual(expected); // No per-account data or content.

    await page.goto('/admin?tab=first-exam');
    await expect(page.getByRole('heading', { name: 'Đề thi đầu tiên' })).toBeVisible();
    const downloaded = page.getByRole('row', { name: /Đã tải đề/ }).getByRole('cell').first();
    await expect(downloaded).toHaveText(expected.milestones.exam_downloaded.toLocaleString('vi-VN'));
    await page.getByLabel('Khoảng đăng ký').selectOption('7');
    await expect(downloaded).toHaveText(originalRecent.milestones.exam_downloaded.toLocaleString('vi-VN'));
  } finally {
    await query('update schema_migrations set applied_at = $2 where name = $1', [migration, baseline.applied_at]);
    await query('delete from users where id = any($1::uuid[])', [userIds]);
  }
});
