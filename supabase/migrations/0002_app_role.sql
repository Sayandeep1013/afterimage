-- Afterimage: a least-privilege login for the app server.
--
-- The app connects as `afterimage_app` through Supabase's connection pooler (DATABASE_URL).
-- It can read and insert runs and challenges, and nothing else: no update, no delete,
-- no other tables. anon / authenticated still have no access at all (see 0001).
--
-- The role is created without a password. Set one out of band, never in a migration:
--   alter role afterimage_app with login password '<long random>';

do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'afterimage_app') then
    create role afterimage_app nologin noinherit;
  end if;
end
$$;

grant usage on schema public to afterimage_app;
grant select, insert on table public.runs to afterimage_app;
grant select, insert on table public.challenges to afterimage_app;

-- RLS stays on. These policies open the two tables to this role only.
create policy runs_app_select on public.runs for select to afterimage_app using (true);
create policy runs_app_insert on public.runs for insert to afterimage_app with check (true);
create policy challenges_app_select on public.challenges for select to afterimage_app using (true);
create policy challenges_app_insert on public.challenges for insert to afterimage_app with check (true);
