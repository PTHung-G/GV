create table if not exists exam_matrices (
  owner_id uuid not null references users(id) on delete cascade,
  id uuid not null,
  matrix jsonb not null,
  revision integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (owner_id, id)
);
alter table documents add column if not exists matrix_binding jsonb;
