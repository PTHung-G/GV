-- Add DB-synced folders/categories and pinned status to teacher documents.
-- Strictly additive & idempotent for both PGlite and PostgreSQL 16.

alter table documents
  add column if not exists folder text not null default '',
  add column if not exists pinned boolean not null default false;

create index if not exists documents_owner_folder_idx
  on documents (owner_id, folder)
  where folder <> '';
