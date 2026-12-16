-- Teacher-submitted community exams (with moderation) and user bookmarks.
-- Strictly additive & idempotent for both PGlite and PostgreSQL 16.

create table if not exists community_exams (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null check (length(slug) between 3 and 160),
  owner_id uuid not null references users(id) on delete cascade,
  source_doc_id text not null default '',
  author_name text not null,
  author_color text not null default '#2383e2',
  title text not null,
  subject text not null default 'khac',
  grade integer not null default 0,
  question_count integer not null default 0,
  duration_minutes integer not null default 45,
  exam_standard text not null default '',
  preview jsonb not null default '[]'::jsonb,
  content text not null,
  answer_key_content text,
  answer_key_questions jsonb,
  copies integer not null default 0,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reject_reason text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists community_exams_status_idx
  on community_exams (status, created_at desc);

create index if not exists community_exams_owner_idx
  on community_exams (owner_id, updated_at desc);

create index if not exists community_exams_subject_grade_idx
  on community_exams (subject, grade)
  where status = 'approved';

create table if not exists community_exam_bookmarks (
  owner_id uuid not null references users(id) on delete cascade,
  exam_slug text not null,
  created_at timestamptz not null default now(),
  primary key (owner_id, exam_slug)
);
