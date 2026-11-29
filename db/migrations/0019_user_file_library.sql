-- User-owned File Library (Jenni-style PDF/DOCX/TXT/Markdown sources & RAG chunks)
create table if not exists user_library_files (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users(id) on delete cascade,
  title text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes integer not null default 0,
  folder text not null default 'Chung',
  subject text not null default '',
  summary text not null default '',
  full_text text not null default '',
  chunks jsonb not null default '[]'::jsonb,
  chunk_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_user_library_files_owner
  on user_library_files(owner_id, created_at desc);
