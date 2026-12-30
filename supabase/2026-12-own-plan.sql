-- One-time change for the live project (December 2026): readers may follow a plan of their own.
-- Their check marks still light the church's window. Run after 2026-12-no-invite.sql; afterwards the database matches setup.sql.
-- Run this before the new reading-plan.js goes live: the new page asks for the members.plan column.
begin;
alter table public.members add column plan text not null default 'church' check (plan in ('church', 'own'));
alter table public.progress drop constraint progress_track_check, add constraint progress_track_check check (track in ('ot', 'ps', 'nt', 'own'));
create table public.own_days (
  member_id uuid not null references public.members on delete cascade,
  day date not null check (day between '2000-01-01' and '2100-12-31'),
  reading text not null check (length(reading) between 1 and 300),
  chapters smallint not null default 1 check (chapters between 1 and 150),
  primary key (member_id, day)
);
alter table public.own_days enable row level security;
create policy "my own plan" on public.own_days for select to authenticated using (member_id = (select auth.uid()));
revoke all on public.own_days from anon, authenticated;
grant select on public.own_days to authenticated;
grant select (plan) on public.members to authenticated;
grant update (plan) on public.members to authenticated;

-- A plan of one's own: replaces the whole plan at once, and starts following it.
create function public.save_own_plan(p_days jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member() then raise exception 'Please sign in first.'; end if;
  if jsonb_typeof(p_days) is distinct from 'array' or jsonb_array_length(p_days) not between 1 and 400 then raise exception 'A plan needs between 1 and 400 days.'; end if;
  delete from public.own_days where member_id = auth.uid();
  insert into public.own_days (member_id, day, reading, chapters)
    select auth.uid(), (x->>'day')::date, trim(x->>'reading'), coalesce((x->>'chapters')::smallint, 1) from jsonb_array_elements(p_days) x;
  update public.members set plan = 'own' where id = auth.uid();
end $$;

-- The church's window: totals only. No names, and nothing about any one person.
-- People on their own plan light the pane of the church's day they read on, or the one before it (a Saturday lights Friday's).
create or replace function public.church_progress() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_member() and coalesce(auth.role(), '') <> 'service_role' then raise exception 'Members only.'; end if;
  return (with marks as (       -- only marks that belong to the current plan and to what the person is reading
      select g.member_id, g.day, g.track from public.progress g join public.members m on m.id = g.member_id join public.plan_days d on d.day = g.day
       where m.plan = 'church' and g.track = any (m.tracks) and case g.track when 'ot' then d.ot when 'ps' then d.ps when 'nt' then d.nt else '' end <> ''),
    own as (
      select o.chapters, g.member_id is not null done, (select max(d.day) from public.plan_days d where d.day <= o.day and d.day > o.day - 7) pane
        from public.own_days o join public.members m on m.id = o.member_id and m.plan = 'own'
        left join public.progress g on g.member_id = o.member_id and g.day = o.day and g.track = 'own')
    select jsonb_build_object(
      'members', (select count(*) from public.members),
      'readers', (select jsonb_build_object('ot', count(*) filter (where 'ot' = any (tracks)), 'ps', count(*) filter (where 'ps' = any (tracks)), 'nt', count(*) filter (where 'nt' = any (tracks))) from public.members where plan = 'church'),
      'perDay', coalesce((select jsonb_object_agg(x.day, x.c) from (select y.day, jsonb_object_agg(y.track, y.n) c from (select day, track, count(*) n from marks group by day, track) y group by y.day) x), '{}'),
      'own', jsonb_build_object(   -- per pane: [days read, days planned]
        'chapters', (select coalesce(sum(chapters), 0) from own where done and pane is not null),
        'perDay', coalesce((select jsonb_object_agg(pane, jsonb_build_array(n, due)) from (select pane, count(*) filter (where done) n, count(*) due from own where pane is not null group by pane) x), '{}'))));
end $$;

revoke execute on function public.save_own_plan(jsonb) from public, anon, authenticated;
grant execute on function public.save_own_plan(jsonb) to authenticated;
commit;
