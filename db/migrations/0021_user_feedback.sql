-- User Feedback & Survey Rewards System (500 - 1000 credits reviewed by Admin).
-- Strictly additive and idempotent.

create table if not exists user_feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references users(id) on delete cascade,
  category text not null default 'survey' check (category in ('survey', 'improvement', 'bug')),
  rating integer not null default 5 check (rating >= 1 and rating <= 5),
  favorite_feature text not null default '',
  improvement_note text not null default '',
  detail text not null default '',
  page_path text not null default '/',
  status text not null default 'pending' check (status in ('pending', 'reviewed')),
  credits_awarded integer not null default 0 check (credits_awarded >= 0),
  admin_reply text not null default '',
  reviewed_by uuid references users(id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists user_feedback_user_created_idx
  on user_feedback (user_id, created_at desc);

create index if not exists user_feedback_status_created_idx
  on user_feedback (status, created_at desc);
