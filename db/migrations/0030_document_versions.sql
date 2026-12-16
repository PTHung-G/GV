-- Persistent document version snapshots for teacher exam authoring.
-- Strictly additive & idempotent for both PGlite and PostgreSQL 16.

create table if not exists document_versions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users(id) on delete cascade,
  doc_id text not null,
  title text not null,
  content text not null,
  label text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists document_versions_owner_doc_idx
  on document_versions (owner_id, doc_id, created_at desc);
