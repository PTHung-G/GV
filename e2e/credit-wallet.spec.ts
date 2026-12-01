import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { query, queryOne } from '../lib/server/db';
import { adjustUserCredits, finishAiUsage, markAiUsageFailed, recordAiUsage, withAiUsageContext } from '../lib/server/credits';

const endpoint = '/api/figures/generate';
const usage = { promptTokens: 0, completionTokens: 3000, cachedTokens: 0, thinkingTokens: 0, totalTokens: 3000, latencyMs: 10 };

function isolatedDatabase() {
  const port = process.env.EXAM_SYNC_TEST_PORT;
  return Boolean(port && process.env.DATABASE_URL?.startsWith(`postgresql://postgres@127.0.0.1:${port}/postgres`));
}

test('welcome credit is claimed once and the monthly allowance refreshes without expiring the bonus', async ({ page }) => {
  test.skip(!isolatedDatabase(), 'Run against scripts/with-pglite.mjs.');
  await query(`insert into users(email, name, role) values ($1,'Fixture admin','admin')`, [`credit-admin-${randomUUID()}@example.test`]);
  const opened = await page.request.post('/api/auth/register', { data: {
    name: 'Giáo viên thử ví', email: `credit-${randomUUID()}@example.test`, password: 'SecurePass123!',
  } });
  expect(opened.status()).toBe(201);
  const { user } = await opened.json();
  expect(user).toMatchObject({ plan: 'free', credits: 500, monthlyCreditsRemaining: 500, welcomeCreditsAvailable: true });
  await page.goto('/hub');
  const claimed = page.waitForResponse(response => response.url().endsWith('/api/account/welcome-credits'));
  await page.getByRole('button', { name: 'Nhận 500 credit', exact: true }).click();
  expect(await (await claimed).json()).toEqual({ credits: 1000, granted: 500 });
  const duplicates = await Promise.all([1, 2].map(() => page.request.post('/api/account/welcome-credits', { data: {} })));
  for (const res of duplicates) expect(await res.json()).toEqual({ credits: 1000, granted: 0 });
  expect((await page.request.post('/api/account/welcome-credits', { headers: { origin: 'https://other.example' }, data: {} })).status()).toBe(403);
  await expect(page.getByRole('button', { name: 'Nhận 500 credit', exact: true })).toHaveCount(0);

  await query(`update users set credits = 700, monthly_credits_remaining = 200, credit_month = credit_month - interval '1 month' where id = $1`, [user.id]);
  const renewed = await Promise.all([1, 2].map(() => page.request.get('/api/auth/me')));
  for (const res of renewed) expect((await res.json()).user).toMatchObject({ credits: 1000, monthlyCreditsRemaining: 500, welcomeCreditsAvailable: false });
  const { ledger } = await (await page.request.get('/api/account/overview')).json();
  expect(ledger.filter((entry: { feature: string }) => entry.feature === 'welcome_bonus')).toHaveLength(1);
  expect(ledger.filter((entry: { feature: string }) => entry.feature === 'monthly_free').map((entry: { delta: number }) => entry.delta).sort()).toEqual([300, 500]);
});

test('parallel reservations cannot overspend and failed work leaves the ledger unchanged', async () => {
  test.skip(!isolatedDatabase(), 'Run against scripts/with-pglite.mjs.');
  const old = { offline: process.env.AI_FORCE_OFFLINE, key: process.env.AI_API_KEY, base: process.env.AI_BASE_URL };
  process.env.AI_FORCE_OFFLINE = '0';
  process.env.AI_API_KEY = 'fixture-credit-tests';
  process.env.AI_BASE_URL = 'http://127.0.0.1:9/v1';
  try {
    const userId = randomUUID();
    await query(`insert into users(id, email, name, credits) values($1,$2,'Credit fixture',2)`, [userId, `${userId}@example.test`]);
    const ctx = { userId, feature: 'figure-gen' as const, endpoint };
    const record = () => recordAiUsage({ ...ctx, model: 'fixture', status: 'success', usage });
    await withAiUsageContext(ctx, async () => {
      await expect(withAiUsageContext(ctx, record)).rejects.toMatchObject({ status: 402 });
      await record();
      markAiUsageFailed();
    });
    await withAiUsageContext(ctx, async () => {
      await record();
      await finishAiUsage();
      await finishAiUsage();
    });
    expect(await queryOne('select credits, credits_used_total from users where id = $1', [userId])).toEqual({ credits: 0, credits_used_total: 2 });
    expect(await query('select delta, balance_after from credit_ledger where user_id = $1', [userId])).toEqual([{ delta: -2, balance_after: 0 }]);
    expect(await queryOne('select sum(credits_charged)::int total from ai_usage_events where user_id = $1', [userId])).toEqual({ total: 2 });
    expect(await query('select id from credit_reservations where user_id = $1', [userId])).toEqual([]);

    await query('update users set credits = 3 where id = $1', [userId]);
    await expect(adjustUserCredits({ userId, actorId: userId, delta: -20, kind: 'admin_deduct', note: 'Fixture' })).resolves.toEqual({ credits: 0, delta: -3 });

    await query('update users set credits = 50 where id = $1', [userId]);
    const imageEndpoint = await queryOne<{ id: string }>(`insert into ai_model_endpoints
      (name, provider, base_url, model_id, api_key_enc, enabled, priority, capabilities)
      values ('Fixture image', 'openai-compatible', 'http://127.0.0.1:9/v1/images', 'fixture-image', 'fixture-credentials', true, 9999, array['image'])
      returning id`);
    const { invalidateRouterCache } = await import('../lib/server/ai-router');
    invalidateRouterCache();
    const image = { userId, feature: 'image-gen' as const, endpoint: '/api/images/generate' };
    const parent = { userId, feature: 'chat-exam-patch' as const, endpoint: '/api/chat-exam/canvas' };
    try {
      await withAiUsageContext(parent, async () => {
        await withAiUsageContext(image, () => recordAiUsage({ ...image, model: 'fixture-image', status: 'success', usage }));
        await recordAiUsage({ ...parent, model: 'fixture-text', status: 'success', usage: { ...usage, completionTokens: 500 } });
      });
      expect(await queryOne('select credits from users where id = $1', [userId])).toEqual({ credits: 36 });
      expect(await query(`select feature, delta from credit_ledger where user_id = $1 and feature in ('image-gen','chat-exam-patch') order by feature`, [userId]))
        .toEqual([{ feature: 'chat-exam-patch', delta: -2 }, { feature: 'image-gen', delta: -12 }]);
    } finally {
      await query('delete from ai_model_endpoints where id = $1', [imageEndpoint!.id]);
      invalidateRouterCache();
    }
  } finally {
    for (const [name, value] of [['AI_FORCE_OFFLINE', old.offline], ['AI_API_KEY', old.key], ['AI_BASE_URL', old.base]] as const) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
