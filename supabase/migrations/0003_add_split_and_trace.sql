-- Extend the game checks for existing databases before deploying the new routes.
begin;

alter table public.runs
  drop constraint runs_game_check,
  add constraint runs_game_check check (game in ('color', 'sound', 'time', 'shape', 'split', 'trace'));

alter table public.challenges
  drop constraint challenges_game_check,
  add constraint challenges_game_check check (game in ('color', 'sound', 'time', 'shape', 'split', 'trace'));

commit;
