alter table users add column monthly_credits_remaining integer not null default 0;
alter table users add column credit_month date not null default (date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh')::date);
alter table users add column welcome_bonus_claimed_at timestamptz;
alter table users add constraint users_monthly_credits_check
  check (monthly_credits_remaining >= 0 and monthly_credits_remaining <= credits);

create table credit_reservations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  amount integer not null check (amount > 0),
  expires_at timestamptz not null default (now() + interval '30 minutes')
);
create index credit_reservations_user_expiry_idx on credit_reservations (user_id, expires_at);
