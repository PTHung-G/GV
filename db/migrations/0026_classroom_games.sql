create table if not exists classroom_games (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references users(id) on delete cascade,
  activity jsonb not null,
  published boolean not null default false,
  request_id uuid,
  updated_at timestamptz not null default now()
);
create index if not exists classroom_games_owner on classroom_games(owner_id,updated_at desc);
create index if not exists classroom_games_public on classroom_games(updated_at desc) where published;
create unique index if not exists classroom_games_owner_request on classroom_games(owner_id,request_id);
create table if not exists game_rooms (
  code text primary key, owner_id uuid not null references users(id) on delete cascade,
  activity jsonb not null, round integer not null default -1, phase text not null default 'lobby',
  mode text not null default 'quiz' check (mode in ('quiz','poll','buzzer')),
  buzzer_name text,
  buzzer_open boolean not null default false,
  buzzer_used text[] not null default '{}',
  projection_token uuid not null default gen_random_uuid(),
  request_id uuid,
  deadline timestamptz,
  expires_at timestamptz not null default now() + interval '6 hours'
);
create index if not exists game_rooms_expiry on game_rooms(expires_at);
create unique index if not exists game_rooms_owner_request on game_rooms(owner_id,request_id);
create table if not exists game_players (
  token uuid primary key default gen_random_uuid(), code text not null references game_rooms on delete cascade,
  name text not null, score integer not null default 0, answered_round integer not null default -1,
  answers jsonb not null default '{}',
  unique(code,name)
);
create index if not exists game_players_room on game_players(code);
