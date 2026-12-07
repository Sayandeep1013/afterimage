-- Afterimage: six more games (split, trace, flight, dots, rod, angle).
-- Widens the game checks on runs and challenges. Existing rows keep their ids and data.
-- Apply this before deploying code that serves the new games: until it runs, saving a
-- run of a new game fails the check. src/games/migrations.test.ts keeps it in step with GAME_IDS.
begin;

alter table public.runs
  drop constraint runs_game_check,
  add constraint runs_game_check check (game in (
    'color', 'sound', 'time', 'shape', 'split', 'trace', 'flight', 'dots', 'rod', 'angle'
  ));

alter table public.challenges
  drop constraint challenges_game_check,
  add constraint challenges_game_check check (game in (
    'color', 'sound', 'time', 'shape', 'split', 'trace', 'flight', 'dots', 'rod', 'angle'
  ));

commit;
