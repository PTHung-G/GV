-- Proactive Admin Alerting System: Incident Inbox + External Push Channels (Telegram / Discord / Slack / Webhook).
-- Strictly additive and idempotent.

create table if not exists ai_alert_incidents (
  id uuid primary key default gen_random_uuid(),
  endpoint_id uuid references ai_model_endpoints(id) on delete set null,
  endpoint_name text not null,
  model_id text not null,
  severity text not null check (severity in ('critical', 'warning', 'info')),
  kind text not null check (kind in ('circuit_open', 'all_models_down', 'failover', 'recovered')),
  title text not null,
  message text not null,
  fallback_model text,
  status text not null default 'open' check (status in ('open', 'acknowledged', 'resolved')),
  acknowledged_at timestamptz,
  acknowledged_by uuid references users(id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists ai_alert_incidents_status_created_idx
  on ai_alert_incidents (status, created_at desc);

create index if not exists ai_alert_incidents_endpoint_status_idx
  on ai_alert_incidents (endpoint_id, status);

create table if not exists ai_alert_channels (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  channel_type text not null check (channel_type in ('telegram', 'discord', 'slack', 'webhook')),
  enabled boolean not null default true,
  target_enc text not null,
  target_hint text not null default '',
  notify_on text[] not null default array['circuit_open', 'all_models_down', 'recovered']::text[],
  min_interval_seconds integer not null default 120,
  last_sent_at timestamptz,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_alert_channels_enabled_idx
  on ai_alert_channels (enabled, created_at asc);
