-- Planning Center: put each reader on the church's reading plan email list.
-- An add-on, run after setup.sql. The function in functions/planning-center does the work, and
-- planning-center-schedule.sql calls it when someone joins and every night.
-- Run this file again to change it: it replaces what it made.

-- One row per reader: when they reached Planning Center, as which person, and how.
create table if not exists public.planning_center (
  member_id  uuid primary key references public.members on delete cascade,
  person_id  text,                                       -- the person in Planning Center People
  how        text check (how in ('matched', 'added')),   -- found by email, or added as someone new
  synced_at  timestamptz,                                -- empty until done
  claimed_at timestamptz,                                -- a run is working on it
  tries      int not null default 0,
  error      text
);
alter table public.planning_center enable row level security;   -- no policies: only the service role reaches it
revoke all on public.planning_center from public, anon, authenticated;

-- The readers to send next, with their emails. Marks them as taken so two runs never send the same person.
-- With p_look, it only shows who is waiting, and changes nothing.
create or replace function public.planning_center_take(p_limit int default 50, p_look boolean default false)
returns table (member_id uuid, name text, email text)
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.planning_center (member_id) select m.id from public.members m on conflict do nothing;
  if p_look then
    return query select p.member_id, m.name, u.email::text from public.planning_center p
      join public.members m on m.id = p.member_id join auth.users u on u.id = p.member_id
     where p.synced_at is null and p.tries < 5 order by m.joined_at limit p_limit;
    return;
  end if;
  return query with c as (
      select p.member_id from public.planning_center p
       where p.synced_at is null and p.tries < 5 and (p.claimed_at is null or p.claimed_at < now() - interval '10 minutes')
       order by p.member_id limit p_limit for update skip locked),
    t as (update public.planning_center p set claimed_at = now(), tries = p.tries + 1 from c where p.member_id = c.member_id returning p.member_id)
    select t.member_id, m.name, u.email::text from t join public.members m on m.id = t.member_id join auth.users u on u.id = t.member_id;
end $$;

-- Record how it went. A reader with an error is tried again on the next run, up to five times in all.
create or replace function public.planning_center_done(p_member uuid, p_person text, p_how text, p_error text default null)
returns void language sql security definer set search_path = '' as $$
  update public.planning_center set
    person_id = coalesce(p_person, person_id), how = coalesce(p_how, how), error = p_error, claimed_at = null,
    synced_at = case when p_error is null then now() end
  where member_id = p_member;
$$;

-- Only the nightly job and the join trigger may start a run. They carry this key, kept in the vault.
create or replace function public.planning_center_key_ok(p_key text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from vault.decrypted_secrets where name = 'planning_center_key' and decrypted_secret = p_key);
$$;

revoke execute on function public.planning_center_take(int, boolean), public.planning_center_done(uuid, text, text, text),
  public.planning_center_key_ok(text) from public, anon, authenticated;
grant execute on function public.planning_center_take(int, boolean), public.planning_center_done(uuid, text, text, text),
  public.planning_center_key_ok(text) to service_role;
