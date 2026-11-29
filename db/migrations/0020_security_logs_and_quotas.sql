-- Security Activity Logs (30-day retention), Persistent Daily Query Quotas, and Admin Anomaly Alerts.
-- Strictly additive and idempotent.

create table if not exists user_activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references users(id) on delete set null,
  ip text not null default 'unknown',
  user_agent text not null default '',
  action text not null,
  method text not null default 'GET',
  path text not null,
  status_code integer not null default 200,
  detail jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists user_activity_logs_created_idx
  on user_activity_logs (created_at desc);

create index if not exists user_activity_logs_ip_created_idx
  on user_activity_logs (ip, created_at desc);

create index if not exists user_activity_logs_user_created_idx
  on user_activity_logs (user_id, created_at desc);

create index if not exists user_activity_logs_action_created_idx
  on user_activity_logs (action, created_at desc);

create table if not exists daily_usage_quotas (
  day_key text not null,
  scope text not null,
  actor_key text not null,
  count integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key (day_key, scope, actor_key)
);

create index if not exists daily_usage_quotas_day_idx
  on daily_usage_quotas (day_key);

create table if not exists security_anomaly_alerts (
  id uuid primary key default gen_random_uuid(),
  kind text not null,
  severity text not null check (severity in ('critical', 'warning', 'info')),
  ip text not null default 'unknown',
  user_id uuid references users(id) on delete set null,
  actor_label text not null default '',
  title text not null,
  message text not null,
  meta jsonb not null default '{}'::jsonb,
  hit_count integer not null default 1,
  status text not null default 'open' check (status in ('open', 'acknowledged', 'resolved')),
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  last_seen_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists security_anomaly_alerts_status_created_idx
  on security_anomaly_alerts (status, last_seen_at desc);

create index if not exists security_anomaly_alerts_dedup_idx
  on security_anomaly_alerts (kind, ip, status);
