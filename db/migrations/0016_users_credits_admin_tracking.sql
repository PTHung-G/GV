-- Complete user management, credit wallet & ledger, AI token usage tracking, and admin audit logs.
-- Strictly additive and idempotent.

-- ------------------------------------------------------ 1. Extend users table
alter table users add column if not exists role text not null default 'teacher';
alter table users add column if not exists plan text not null default 'free';
alter table users add column if not exists status text not null default 'active';
alter table users add column if not exists credits integer not null default 500;
alter table users add column if not exists credits_used_total integer not null default 0;
alter table users add column if not exists monthly_credit_quota integer not null default 500;
alter table users add column if not exists school text not null default '';
alter table users add column if not exists subject_focus text not null default '';
alter table users add column if not exists phone text not null default '';
alter table users add column if not exists last_login_at timestamptz;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'users_role_check') then
    alter table users add constraint users_role_check check (role in ('teacher', 'admin'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'users_plan_check') then
    alter table users add constraint users_plan_check check (plan in ('free', 'pro', 'school'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'users_status_check') then
    alter table users add constraint users_status_check check (status in ('active', 'suspended'));
  end if;
end $$;

create index if not exists users_role_status_idx on users (role, status);
create index if not exists users_created_at_idx on users (created_at desc);

-- Ensure the primary owner account is promoted to admin if present;
-- otherwise promote the earliest existing user if no admin exists yet.
update users
   set role = 'admin',
       plan = case when plan = 'free' then 'pro' else plan end,
       credits = greatest(credits, 5000),
       monthly_credit_quota = greatest(monthly_credit_quota, 5000)
 where lower(email) = 'pthung310106@gmail.com';

update users
   set role = 'admin'
 where id = (
   select id from users order by created_at asc limit 1
 )
   and not exists (select 1 from users where role = 'admin');

-- ---------------------------------------------------- 2. AI usage tracking
create table if not exists ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete set null,
  feature text not null,
  endpoint text not null,
  model text not null,
  reasoning text not null default 'balanced',
  prompt_tokens integer not null default 0,
  completion_tokens integer not null default 0,
  cached_tokens integer not null default 0,
  thinking_tokens integer not null default 0,
  total_tokens integer not null default 0,
  estimated_cost_usd numeric(12, 6) not null default 0,
  credits_charged integer not null default 0,
  latency_ms integer not null default 0,
  status text not null default 'success' check (status in ('success', 'error', 'blocked_credits')),
  error_code text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists ai_usage_events_created_idx on ai_usage_events (created_at desc);
create index if not exists ai_usage_events_user_created_idx on ai_usage_events (user_id, created_at desc);
create index if not exists ai_usage_events_feature_created_idx on ai_usage_events (feature, created_at desc);
create index if not exists ai_usage_events_status_idx on ai_usage_events (status, created_at desc);

-- ------------------------------------------------------- 3. Credit ledger
create table if not exists credit_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  delta integer not null,
  balance_after integer not null,
  kind text not null check (kind in ('welcome', 'ai_usage', 'admin_topup', 'admin_deduct', 'plan_grant', 'refund')),
  feature text not null default 'system',
  note text not null default '',
  usage_event_id uuid references ai_usage_events(id) on delete set null,
  actor_id uuid references users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists credit_ledger_user_created_idx on credit_ledger (user_id, created_at desc);
create index if not exists credit_ledger_created_idx on credit_ledger (created_at desc);

-- Seed initial welcome ledger row once for existing users who don't have any ledger row yet.
insert into credit_ledger (user_id, delta, balance_after, kind, feature, note, created_at)
select
  u.id,
  u.credits,
  u.credits,
  'welcome',
  'system',
  'Credit khởi tạo tài khoản',
  u.created_at
from users u
where not exists (select 1 from credit_ledger cl where cl.user_id = u.id);

-- --------------------------------------------------------- 4. Audit logs
create table if not exists audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete set null,
  actor_id uuid references users(id) on delete set null,
  action text not null,
  target_type text not null default 'user',
  target_id text,
  detail jsonb not null default '{}'::jsonb,
  ip text,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_created_idx on audit_logs (created_at desc);
create index if not exists audit_logs_user_idx on audit_logs (user_id, created_at desc);
create index if not exists audit_logs_action_idx on audit_logs (action, created_at desc);
