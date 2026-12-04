-- Private department share links and per-question colleague review comments.
-- Strictly additive & idempotent for both PGlite and PostgreSQL 16.

create table if not exists document_shares (
  token text primary key check (length(token) between 12 and 64),
  owner_id uuid not null references users(id) on delete cascade,
  doc_id text not null,
  title text not null,
  subject text not null default '',
  grade integer,
  author_name text not null default '',
  allow_clone boolean not null default true,
  include_answer_key boolean not null default false,
  views integer not null default 0,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists document_shares_owner_doc_idx
  on document_shares (owner_id, doc_id)
  where revoked_at is null;

create table if not exists document_share_comments (
  id uuid primary key default gen_random_uuid(),
  token text not null references document_shares(token) on delete cascade,
  author_name text not null,
  question_ref text not null default '',
  body text not null,
  created_at timestamptz not null default now()
);

create index if not exists document_share_comments_token_idx
  on document_share_comments (token, created_at asc);
