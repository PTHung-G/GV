-- Synced per-document and default exam layout/header/AI settings.
-- Strictly additive & idempotent for both PGlite and PostgreSQL 16.

create table if not exists user_doc_settings (
  owner_id uuid not null references users(id) on delete cascade,
  doc_id text not null,
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  primary key (owner_id, doc_id)
);

create index if not exists user_doc_settings_owner_updated_idx
  on user_doc_settings (owner_id, updated_at desc);
