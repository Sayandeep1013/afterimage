-- Afterimage: three more games (spot, size, tempo) and the daily hub.
-- Apply this before deploying code that serves the new games or /api/daily.
-- src/games/migrations.test.ts keeps the game lists in step with GAME_IDS.
begin;

alter table public.runs
  drop constraint runs_game_check,
  add constraint runs_game_check check (game in (
    'color', 'sound', 'time', 'shape', 'split', 'trace', 'flight', 'dots', 'rod', 'angle', 'spot', 'size', 'tempo'
  ));

alter table public.challenges
  drop constraint challenges_game_check,
  add constraint challenges_game_check check (game in (
    'color', 'sound', 'time', 'shape', 'split', 'trace', 'flight', 'dots', 'rod', 'angle', 'spot', 'size', 'tempo'
  ));

-- /api/daily reads every daily run of one device (streaks, today's results, daily totals).
-- Daily scores are the runs themselves; streaks and stats are derived from them on read,
-- so there is no second copy to drift out of step.
create index if not exists runs_device_daily_idx
  on public.runs (device_id, daily_date desc)
  where kind = 'daily';

commit;
