alter table classroom_games
  add column if not exists public_activity jsonb,
  add column if not exists published_at timestamptz;

update classroom_games
set public_activity = activity - 'source',
    published_at = updated_at
where published and public_activity is null;

create index if not exists classroom_games_public_snapshot
  on classroom_games (published_at desc, id)
  where published;
