-- Extend the game checks before deploying Flight, Dots, Rod, and Angle.
begin;

alter table public.runs
  drop constraint runs_game_check,
  add constraint runs_game_check check (game in ('color', 'sound', 'time', 'shape', 'split', 'trace', 'flight', 'dots', 'rod', 'angle'));

alter table public.challenges
  drop constraint challenges_game_check,
  add constraint challenges_game_check check (game in ('color', 'sound', 'time', 'shape', 'split', 'trace', 'flight', 'dots', 'rod', 'angle'));

commit;
