-- Afterimage: initial schema.
-- Accessed only from Next.js route handlers with the service-role key.
-- RLS is enabled with NO policies, so anon/authenticated clients can read or write nothing.
-- Constraint/index names are referenced by src/lib/store/supabase-store.ts (unique-violation mapping).

-- ---------------------------------------------------------------- runs
create table public.runs (
  id             uuid        primary key default gen_random_uuid(),
  game           text        not null check (game in ('color', 'sound', 'time', 'shape')),
  mode           text        not null check (mode in ('easy', 'hard', 'brutal')),
  kind           text        not null check (kind in ('solo', 'daily', 'challenge')),
  seed           text        not null check (char_length(seed) between 1 and 128),
  token_hash     text        not null check (token_hash ~ '^[0-9a-f]{64}$'),
  device_id      text        not null check (char_length(device_id) between 1 and 64),
  initials       text        not null check (initials ~ '^[A-Z]{1,3}$'),
  picks          jsonb       not null check (jsonb_typeof(picks) = 'array'),
  round_scores   numeric[]   not null check (cardinality(round_scores) between 1 and 20),
  total          numeric(5, 2) not null check (total between 0 and 50),
  daily_date     date,
  challenge_code text,
  created_at     timestamptz not null default now(),

  constraint runs_token_hash_key unique (token_hash),
  -- daily_date is set exactly for daily runs, challenge_code exactly for challenge runs
  constraint runs_daily_date_kind_check check ((kind = 'daily') = (daily_date is not null)),
  constraint runs_challenge_code_kind_check check ((kind = 'challenge') = (challenge_code is not null))
);

-- ---------------------------------------------------------------- challenges
create table public.challenges (
  code             text        primary key check (code ~ '^[A-Z0-9]{6}$'),
  game             text        not null check (game in ('color', 'sound', 'time', 'shape')),
  mode             text        not null check (mode in ('easy', 'hard', 'brutal')),
  seed             text        not null check (char_length(seed) between 1 and 128),
  creator_run_id   uuid        not null references public.runs (id) on delete cascade,
  creator_initials text        not null check (creator_initials ~ '^[A-Z]{1,3}$'),
  created_at       timestamptz not null default now(),

  -- one challenge per creator run (makes POST /api/challenge idempotent under races)
  constraint challenges_creator_run_id_key unique (creator_run_id)
);

alter table public.runs
  add constraint runs_challenge_code_fkey
  foreign key (challenge_code) references public.challenges (code) on delete cascade;

-- ---------------------------------------------------------------- indexes
-- mode board: game + mode, kind in (solo, challenge), ordered by total
create index runs_game_mode_kind_total_idx on public.runs (game, mode, kind, total desc);
-- daily board
create index runs_game_daily_total_idx on public.runs (game, daily_date, total desc);
-- challenge board
create index runs_challenge_total_idx on public.runs (challenge_code, total desc);
-- per-device history (/stats)
create index runs_device_created_idx on public.runs (device_id, created_at desc);
-- one daily per device per game per date
create unique index runs_daily_device_key on public.runs (game, daily_date, device_id)
  where kind = 'daily';

-- ---------------------------------------------------------------- security
alter table public.runs enable row level security;
alter table public.challenges enable row level security;
-- No policies on purpose: only the service role (which bypasses RLS) may touch these tables.
revoke all on table public.runs from anon, authenticated;
revoke all on table public.challenges from anon, authenticated;
