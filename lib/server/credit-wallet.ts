import type { PoolClient } from 'pg';
import { queryOne, withTransaction } from './db';
import { HttpError } from './http';

export const FREE_MONTHLY_CREDITS = 500;
export const WELCOME_BONUS_CREDITS = 500;
const MONTH = "(date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh')::date)";
type Wallet = {
  id: string;
  plan: string;
  status: string;
  credits: number;
  monthly_credits_remaining: number;
  welcome_bonus_claimed_at: Date | null;
  stale_month: boolean;
};

export async function lockCreditWallet(client: PoolClient, userId: string) {
  const { rows: [wallet] } = await client.query<Wallet>(
    `select id, plan, status, credits, monthly_credits_remaining, welcome_bonus_claimed_at,
            credit_month < ${MONTH} as stale_month
       from users where id = $1 for update`, [userId],
  );
  if (!wallet) throw new HttpError(404, 'Không tìm thấy tài khoản.', 'user_not_found');
  if (!wallet.stale_month || wallet.plan !== 'free' || wallet.status !== 'active') return wallet;
  const delta = FREE_MONTHLY_CREDITS - wallet.monthly_credits_remaining;
  wallet.credits += delta;
  wallet.monthly_credits_remaining = FREE_MONTHLY_CREDITS;
  await client.query(
    `update users set credits = $2, monthly_credits_remaining = $3, credit_month = ${MONTH},
            updated_at = now() where id = $1`,
    [userId, wallet.credits, FREE_MONTHLY_CREDITS],
  );
  if (delta > 0) await client.query(
    `insert into credit_ledger (user_id, delta, balance_after, kind, feature, note)
     values ($1, $2, $3, 'plan_grant', 'monthly_free', 'Làm mới 500 credit miễn phí trong tháng')`,
    [userId, delta, wallet.credits],
  );
  return wallet;
}

export async function refreshMonthlyCredits(userId: string) {
  const stale = await queryOne(
    `select id from users where id = $1 and plan = 'free' and status = 'active' and credit_month < ${MONTH}`, [userId],
  );
  if (stale) await withTransaction(client => lockCreditWallet(client, userId));
  return Boolean(stale);
}

export async function claimWelcomeCredits(userId: string) {
  return withTransaction(async client => {
    const wallet = await lockCreditWallet(client, userId);
    if (wallet.status !== 'active') throw new HttpError(403, 'Tài khoản đang bị tạm khóa.', 'account_suspended');
    if (wallet.plan !== 'free') throw new HttpError(409, 'Quà chào mừng áp dụng cho tài khoản miễn phí.', 'bonus_not_available');
    if (wallet.welcome_bonus_claimed_at) return { credits: wallet.credits, granted: 0 };
    const credits = wallet.credits + WELCOME_BONUS_CREDITS;
    await client.query('update users set credits = $2, welcome_bonus_claimed_at = now(), updated_at = now() where id = $1', [userId, credits]);
    await client.query(
      `insert into credit_ledger (user_id, delta, balance_after, kind, feature, note)
       values ($1, $2, $3, 'welcome', 'welcome_bonus', 'Nhận quà chào mừng')`,
      [userId, WELCOME_BONUS_CREDITS, credits],
    );
    return { credits, granted: WELCOME_BONUS_CREDITS };
  });
}

export async function activeReservedCredits(client: PoolClient, userId: string) {
  const { rows: [row] } = await client.query<{ reserved: number }>(
    `select coalesce(sum(amount), 0)::int reserved
       from credit_reservations where user_id = $1 and expires_at > now()`, [userId],
  );
  return row.reserved;
}
