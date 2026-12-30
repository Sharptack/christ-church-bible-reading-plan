-- When the Planning Center function runs: a moment after someone joins, and overnight for anything that failed.
-- Run after planning-center.sql, on the live project only (it needs Supabase's pg_net, pg_cron and vault).

create extension if not exists pg_net;
create extension if not exists pg_cron;

-- The key the function checks. Made once, at random; nobody needs to know it.
do $$ begin
  if not exists (select 1 from vault.secrets where name = 'planning_center_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(24), 'hex'), 'planning_center_key', 'Starts the planning-center function');
  end if;
end $$;

-- Ask the function to run. It returns at once; the function does its work on its own.
-- select public.planning_center_run(true) only looks: its answer lands in net._http_response.
drop function if exists public.planning_center_run();
create or replace function public.planning_center_run(p_look boolean default false) returns bigint
language plpgsql security definer set search_path = '' as $$
begin
  return net.http_post(
    url := 'https://hgcamlffnlldilhpizqb.supabase.co/functions/v1/planning-center',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-run-key', (select decrypted_secret from vault.decrypted_secrets where name = 'planning_center_key')),
    body := jsonb_build_object('look', p_look), timeout_milliseconds := 120000);
end $$;
revoke execute on function public.planning_center_run(boolean) from public, anon, authenticated;
grant execute on function public.planning_center_run(boolean) to service_role;   -- the function starts itself again when more are waiting

create or replace function public.planning_center_joined() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.planning_center_run(); return null;
exception when others then return null;   -- joining must never fail because of this; the nightly run catches up
end $$;
revoke execute on function public.planning_center_joined() from public, anon, authenticated;

drop trigger if exists planning_center_joined on public.members;
create trigger planning_center_joined after insert on public.members for each statement execute function public.planning_center_joined();

-- 09:00 UTC is overnight in Tennessee. It only calls the function when someone is waiting.
select cron.schedule('planning-center', '0 9 * * *', $$
  select public.planning_center_run() where exists (
    select 1 from public.members m left join public.planning_center p on p.member_id = m.id where p.synced_at is null and coalesce(p.tries, 0) < 5)
$$);
