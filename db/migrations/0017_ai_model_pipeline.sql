-- Dynamic AI Model Registry, Fallback Pipeline, Circuit Breaker Health State, and Failover Events.
-- Strictly additive and idempotent.

create table if not exists ai_model_endpoints (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  provider text not null default 'openai-compatible',
  base_url text not null,
  model_id text not null,
  api_key_enc text not null default '',
  api_key_hint text not null default '',
  enabled boolean not null default true,
  priority integer not null default 100,
  capabilities text[] not null default array['chat', 'fast', 'deep', 'vision']::text[],
  timeout_ms integer not null default 120000,
  max_retries integer not null default 1,
  cooldown_seconds integer not null default 180,
  failure_threshold integer not null default 2,
  input_cost_per_1m numeric(10, 4) not null default 0.28,
  cached_cost_per_1m numeric(10, 4) not null default 0.028,
  output_cost_per_1m numeric(10, 4) not null default 0.42,
  health_status text not null default 'healthy'
    check (health_status in ('healthy', 'degraded', 'open')),
  consecutive_failures integer not null default 0,
  total_successes integer not null default 0,
  total_failures integer not null default 0,
  last_error text,
  last_error_at timestamptz,
  last_success_at timestamptz,
  last_latency_ms integer,
  circuit_open_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists ai_model_endpoints_priority_idx
  on ai_model_endpoints (enabled desc, priority asc, created_at asc);

create table if not exists ai_pipeline_events (
  id uuid primary key default gen_random_uuid(),
  endpoint_id uuid references ai_model_endpoints(id) on delete set null,
  endpoint_name text not null,
  model_id text not null,
  event_type text not null
    check (event_type in (
      'failover',
      'circuit_open',
      'half_open_probe',
      'recovered',
      'health_check_ok',
      'health_check_fail',
      'manual_reset'
    )),
  from_model text,
  to_model text,
  reason text,
  latency_ms integer,
  created_at timestamptz not null default now()
);

create index if not exists ai_pipeline_events_created_idx
  on ai_pipeline_events (created_at desc);
