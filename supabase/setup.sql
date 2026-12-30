-- Church reading plan: database setup for Supabase.
-- Run the whole file once on a new project.

create table public.members (
  id uuid primary key references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  tracks text[] not null default '{ot,ps,nt}' check (tracks <@ '{ot,ps,nt}' and cardinality(tracks) between 1 and 3),
  plan text not null default 'church' check (plan in ('church', 'own')),   -- 'own': reading a plan of their own, in own_days
  joined_at timestamptz not null default now()
);
create table public.plan_days (
  day date primary key,
  ot text not null default '' check (length(ot) <= 200),
  ps text not null default '' check (length(ps) <= 200),
  nt text not null default '' check (length(nt) <= 200),
  note text not null default '' check (length(note) <= 500),
  check (ot || ps || nt <> '')
);
create table public.intros (                            -- 'Welcome' is the welcome letter. Room for book introductions later.
  book text primary key check (length(book) between 1 and 60),
  body text not null check (length(body) <= 8000),
  reviewed boolean not null default false               -- readers only see it once this is true
);
create table public.own_days (                          -- the plan of someone not following the church's
  member_id uuid not null references public.members on delete cascade,
  day date not null check (day between '2000-01-01' and '2100-12-31'),
  reading text not null check (length(reading) between 1 and 300),
  chapters smallint not null default 1 check (chapters between 1 and 150),   -- for the church's chapter count
  primary key (member_id, day)
);
create table public.progress (
  member_id uuid not null default auth.uid() references public.members on delete cascade,
  day date not null,
  track text not null check (track in ('ot', 'ps', 'nt', 'own')),   -- 'own' is a day of the person's own plan
  done_at timestamptz not null default now(),
  primary key (member_id, day, track)
);
create index on public.progress (day);

-- Who is asking?
create function public.is_member() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.members where id = (select auth.uid())) $$;

-- Joining is the only way to become a member. Anyone who has confirmed their email can join.
-- p_code is left over from the invite code and is ignored, so pages already open keep working.
create function public.join_church(p_name text, p_tracks text[], p_code text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from auth.users where id = auth.uid() and email_confirmed_at is not null) then raise exception 'Please sign in first.'; end if;
  insert into public.members (id, name, tracks) values (auth.uid(), trim(p_name), p_tracks) on conflict (id) do nothing;
end $$;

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
create function public.church_progress() returns jsonb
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

-- Row level security: nothing is readable without being a member, and nobody sees anyone else.
alter table public.members   enable row level security;
alter table public.plan_days enable row level security;
alter table public.progress  enable row level security;
alter table public.intros    enable row level security;
alter table public.own_days  enable row level security;

create policy "see myself"           on public.members   for select to authenticated using (id = (select auth.uid()));
create policy "edit myself"          on public.members   for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "members see the plan" on public.plan_days for select to authenticated using ((select public.is_member()));
create policy "read intros"          on public.intros    for select to authenticated using (reviewed and (select public.is_member()));
create policy "my own plan"          on public.own_days  for select to authenticated using (member_id = (select auth.uid()));
create policy "my own check marks"   on public.progress  for all    to authenticated
  using (member_id = (select auth.uid())) with check (member_id = (select auth.uid()) and (select public.is_member()));

-- Only signed-in people reach any of this, and only in these ways.
revoke all on all tables in schema public from anon, authenticated;
grant select (id, name, tracks, plan) on public.members to authenticated;
grant update (name, tracks, plan) on public.members to authenticated;
grant select on public.plan_days, public.intros, public.own_days to authenticated;
grant select, insert, update, delete on public.progress to authenticated;
revoke execute on function public.is_member(), public.join_church(text, text[], text), public.church_progress(), public.save_own_plan(jsonb) from public, anon, authenticated;
grant execute on function public.is_member(), public.join_church(text, text[], text), public.church_progress(), public.save_own_plan(jsonb) to authenticated;
