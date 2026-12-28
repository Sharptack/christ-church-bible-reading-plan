-- One-time change for the live project (28 December 2026): no more invite code.
-- Anyone who confirms their email can join. Run after 2026-12-simplify.sql; afterwards the database matches setup.sql.

create or replace function public.join_church(p_name text, p_tracks text[], p_code text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then raise exception 'Please sign in first.'; end if;
  insert into public.members (id, name, tracks) values (auth.uid(), trim(p_name), p_tracks) on conflict (id) do nothing;
end $$;

drop table public.settings;
